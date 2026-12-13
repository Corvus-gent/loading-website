"""Small public-policy fixture and deterministic local test embedding service."""
from collections import Counter
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from threading import Thread
from urllib.parse import urlsplit


POLICIES = {
    "/battery": ("Battery returns", "Battery recharge fees apply when the vehicle is returned below 70 percent charge."),
    "/keys": ("Replacement keys", "A replacement key costs 90 euros when the original key is lost."),
    "/mileage": ("Included mileage", "Mileage includes 150 kilometres per day before the distance allowance runs out."),
    "/pickup": ("Pickup documents", "At pickup, the driver must present a passport and a valid driving licence."),
}
QUESTIONS = [
    ("What battery charge triggers a recharge fee?", "/battery", "70 percent"),
    ("How much does a replacement key cost?", "/keys", "90 euros"),
    ("How many kilometres are included per day?", "/mileage", "150 kilometres"),
    ("Which documents must the driver present at pickup?", "/pickup", "a passport"),
    ("What percentage of charge is required at battery return?", "/battery", "70 percent"),
    ("What happens if the original key is lost?", "/keys", "90 euros"),
    ("What is the daily mileage allowance?", "/mileage", "150 kilometres"),
    ("Is a passport required at pickup?", "/pickup", "driving licence"),
]
MODEL = "fixture-feature-hash-256"
STOP = set("a an and at be by do does for how i if in is it must of per the to what when which with".split())


def embed(text):
    """256-D count vectors over case-folded words, with stable feature hashing."""
    vector = [0] * 256
    for word in re.findall(r"\w+", text.casefold()):
        if word not in STOP:
            bucket = hashlib.blake2s(word.encode(), digest_size=1).digest()[0]
            vector[bucket] += 1
    return vector


def make_pages():
    links = "".join(f'<a href="{path}">Section {n}.</a> ' for n, path in enumerate(POLICIES, 1))
    pages = {"/": f"<html><body><main><p>Rental guide directory.</p>{links}</main></body></html>"}
    for path, (title, clause) in POLICIES.items():
        pages[path] = f"<html><body><main><h1>{title}</h1><p>{clause}</p></main></body></html>"
    return pages


class Fixture:
    def __init__(self):
        self.pages = make_pages()
        self.counts = Counter()
        site = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, fmt, *args):
                pass

            def write_response(self, status, data, mime, etag=None):
                self.send_response(status)
                self.send_header("Content-Type", mime)
                if etag:
                    self.send_header("ETag", etag)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                path = urlsplit(self.path).path
                if path == "/robots.txt":
                    site.counts["robots_requests"] += 1
                    return self.write_response(200, b"User-agent: *\nAllow: /\n", "text/plain")
                if path not in site.pages:
                    return self.write_response(404, b"Missing", "text/plain")
                data = site.pages[path].encode()
                etag = '"' + hashlib.sha256(data).hexdigest() + '"'
                site.counts["page_requests"] += 1
                if self.headers.get("If-None-Match") == etag:
                    site.counts["not_modified"] += 1
                    return self.write_response(304, b"", "text/html", etag)
                site.counts["page_body_bytes"] += len(data)
                self.write_response(200, data, "text/html; charset=utf-8", etag)

            def do_POST(self):
                if self.path != "/api/embed":
                    return self.write_response(404, b"Missing", "text/plain")
                payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if payload["model"] != MODEL or not isinstance(payload["input"], list):
                    return self.write_response(400, b"Unknown model or invalid input", "text/plain")
                site.counts["vectors_computed"] += len(payload["input"])
                result = {"embeddings": [embed(text) for text in payload["input"]]}
                self.write_response(200, json.dumps(result).encode(), "application/json")

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = Thread(target=self.server.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
