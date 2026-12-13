"""Breadth-first, single-origin HTML crawler with HTTP and passage-level caching."""

from collections import deque
from contextlib import closing
from dataclasses import dataclass
import http.client
import json
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser

from .content import parse_page, web_url
from .index import SCHEMA, connect, store_page

AGENT = "KaolyCrawl"
USER_AGENT = AGENT + "/0.1"
PAGE_LIMIT = 2 * 1024 * 1024
REDIRECTS = {301, 302, 303, 307, 308}


class ManualRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass
class Response:
    status: int
    headers: object
    body: bytes


def fetch(opener, url, condition=None, limit=PAGE_LIMIT, html_only=False):
    request = Request(url, headers={"User-Agent": USER_AGENT, **(condition or {})})
    try:
        response = opener.open(request, timeout=15)
    except HTTPError as exc:
        response = exc
    with closing(response):
        # Skip bodies that cannot supply page content, including 304 and redirect responses.
        accepted = not html_only or response.headers.get_content_type() in {"text/html", "application/xhtml+xml"}
        content = response.read(limit+1) if response.status == 200 and accepted else b""
        if len(content) > limit:
            raise ValueError(f"response exceeds {limit} bytes")
        return Response(response.status, response.headers, content)


def robots(opener, origin, stats):
    url = urlunsplit((*origin, "/robots.txt", "", ""))
    parser = RobotFileParser(url)
    for _ in range(5):
        stats["robots_requests"] += 1
        response = fetch(opener, url, limit=512*1024)
        if response.status in REDIRECTS:
            target = web_url(response.headers.get("Location", ""), url)
            if not target or urlsplit(target)[:2] != origin:
                raise ValueError("robots.txt redirected off origin")
            url = target
            continue
        if response.status == 200:
            parser.parse(response.body.decode("utf-8-sig", "replace").splitlines())
        elif response.status in {404, 410}:
            parser.allow_all = True
        elif response.status in {401, 403}:
            parser.disallow_all = True
        else:
            raise ValueError(f"robots.txt returned HTTP {response.status}")
        return parser
    raise ValueError("too many robots.txt redirects")


def crawl(url, db_path, max_pages, delay, model, base):
    seed = web_url(url)
    if not seed:
        raise ValueError("Provide an absolute HTTP or HTTPS seed URL.")
    origin = urlsplit(seed)[:2]
    stats = dict(page_requests=0, robots_requests=0, downloaded_bytes=0, not_modified=0,
                 pages_indexed=0, new_passages=0, passages_embedded=0, errors=[])
    opener = build_opener(ManualRedirects)
    policy = robots(opener, origin, stats)
    pause = max(delay, policy.crawl_delay(AGENT) or 0)
    rate = policy.request_rate(AGENT)
    if rate and rate.requests > 0:
        pause = max(pause, rate.seconds / rate.requests)
    with closing(connect(db_path)) as db:
        db.executescript(SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        settings = dict(db.execute("SELECT key,value FROM settings"))
        if settings:
            if settings["seed"] != seed or (model is not None and settings["model"] != model):
                raise ValueError("This database belongs to another seed or embedding model. Use a fresh --db.")
            model = settings["model"]
        else:
            model = model or ""
            db.executemany("INSERT INTO settings VALUES(?,?)", [("seed", seed), ("model", model)])
        queue = deque([seed])
        queued = {seed}
        done = set()
        while queue and stats["page_requests"] < max_pages:
            current = queue.popleft()
            if not policy.can_fetch(AGENT, current):
                db.execute("DELETE FROM pages WHERE url=?", (current,))
                continue
            done.add(current)
            old = db.execute("SELECT * FROM pages WHERE url=?", (current,)).fetchone()
            condition = {}
            if old and old["etag"]:
                condition["If-None-Match"] = old["etag"]
            elif old and old["modified"]:
                condition["If-Modified-Since"] = old["modified"]
            if stats["page_requests"] or pause:
                time.sleep(pause)
            stats["page_requests"] += 1
            try:
                response = fetch(opener, current, condition, html_only=True)
            except (OSError, URLError, ValueError, http.client.HTTPException) as exc:
                stats["errors"].append({"url": current, "error": str(exc)})
                continue
            code, headers = response.status, response.headers
            stats["downloaded_bytes"] += len(response.body)
            if code == 304 and old:
                stats["not_modified"] += 1
                links = json.loads(old["links"])
            elif code in REDIRECTS:
                target = web_url(headers.get("Location") or "", current)
                links = [target] if target and target != current and urlsplit(target)[:2] == origin else []
                store_page(db, current, [], links, None, None, model, base, stats)
            elif code == 200 and headers.get_content_type() in {"text/html", "application/xhtml+xml"}:
                encoding = headers.get_content_charset() or "utf-8"
                try:
                    html = response.body.decode(encoding, "replace")
                except LookupError:
                    html = response.body.decode("utf-8", "replace")
                texts, links = parse_page(html, current, origin)
                store_page(db, current, texts, links, headers.get("ETag"),
                           headers.get("Last-Modified"), model, base, stats)
                stats["pages_indexed"] += 1
            elif code in {200, 401, 403, 404, 410}:
                db.execute("DELETE FROM pages WHERE url=?", (current,))
                links = []
            else:
                stats["errors"].append({"url": current, "error": f"HTTP {code}"})
                if code in {429, 503}:
                    break
                continue
            for link in links:
                if link not in queued:
                    queued.add(link)
                    queue.append(link)
        # Reconcile removed links only after a complete, successful traversal.
        if not queue and not stats["errors"]:
            known = {row[0] for row in db.execute("SELECT url FROM pages")}
            db.executemany("DELETE FROM pages WHERE url=?", [(u,) for u in known-done])
        db.execute("DELETE FROM passages WHERE NOT EXISTS (SELECT 1 FROM refs WHERE refs.id=passages.id)")
        db.commit()
    return stats
