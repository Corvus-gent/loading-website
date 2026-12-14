"""Run real Playwright interactions on the static build or published IBC resources.

There is no test server, login or third-party traffic. Browser requests for public
IBC GETs are replayed from dist/ by default. In live mode the browser loads the actual page
and its assets over HTTPS. All outbound navigations stop at the request boundary.
"""
import json
import mimetypes
import os
import sys
from pathlib import Path
import shutil
import unittest
from urllib.parse import urldefrag, urlsplit

from playwright.sync_api import sync_playwright

ORIGIN = "https://ibc-bjj.com"
WWW = "https://www.ibc-bjj.com"
LEGACY = "https://ibc.corvus.gent"
CREDIT = "https://corvus.gent/"
INGEST = "https://eu.i.posthog.com/i/v0/e/"
DIST = Path(__file__).resolve().parents[2] / "dist"
MODE = os.environ.get("IBC_MODE", "local")
ENGINE = os.environ.get("IBC_BROWSER", "chromium")
if MODE not in ("live", "local") or ENGINE not in ("chromium", "webkit"):
    raise ValueError("Invalid IBC_MODE or IBC_BROWSER")


class SocialCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if MODE == "local" and not (DIST / "index.html").is_file():
            raise RuntimeError("Missing IBC build. Run python3 build.py or use IBC_MODE=live.")
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        exe = os.getenv("IBC_WEBKIT_PATH") if ENGINE == "webkit" else (
            os.getenv("IBC_CHROMIUM_PATH") or shutil.which("chromium")
        )
        cls.browser = getattr(pw, ENGINE).launch(executable_path=exe)
        cls.addClassCleanup(cls.browser.close)
        cls.resources = {}
        cls.edge_posts = 0

    @classmethod
    def tearDownClass(cls):
        if cls.edge_posts:
            print(f"{cls.__name__}: blocked {cls.edge_posts} Cloudflare infrastructure POSTs (/cdn-cgi/).", file=sys.stderr)

    def _resource(self, route, path):
        # Let the browser handle hosting redirects and per-visitor cookies.
        # Only first-party GETs reach this branch, even on a production run.
        if MODE == "live":
            return route.continue_()
        if path not in self.resources:
            file = (DIST / path.lstrip("/")).resolve()
            if path.endswith("/"):
                file /= "index.html"
            if not file.is_relative_to(DIST) or not file.is_file():
                return route.fulfill(status=404, body="Not in build")
            mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
            self.resources[path] = (mime, file.read_bytes())
        mime, body = self.resources[path]
        route.fulfill(status=200, content_type=mime, body=body)

    def watch_domains(self, ctx, allowed_navigation=None):
        """Catch browser-visible hops, including redirects skipped by route handlers."""
        visits = []

        def watch(request):
            url = urldefrag(request.url).url
            host = (urlsplit(url).hostname or "").rstrip(".")
            if host in {"corvus.gent", "www.ibc-bjj.com"} or host.endswith(".corvus.gent"):
                visits.append((url, request.method, request.is_navigation_request(),
                               request.redirected_from is None))

        expected = [(allowed_navigation, "GET", True, True)] if allowed_navigation else []
        ctx.on("request", watch)
        self.addCleanup(self.assertEqual, visits, expected, "Unexpected browser-side domain hop")

    def open_page(self, path="/", width=390, height=844, init="", js=True, credit_tap=False):
        self.events, self.outgoing, self.errors, self.invalid = [], [], [], []
        ctx = self.browser.new_context(
            locale="nl-BE", timezone_id="Europe/Paris",
            viewport={"width": width, "height": height}, is_mobile=width<700,
            has_touch=True, reduced_motion="reduce", java_script_enabled=js,
            service_workers="block", accept_downloads=True,
        )
        self.addCleanup(self.assertFalse, self.invalid)
        self.addCleanup(self.assertFalse, self.errors)
        self.watch_domains(ctx, CREDIT if credit_tap else None)
        self.addCleanup(ctx.close)
        page = ctx.new_page()
        page.set_default_timeout(6000)
        page.on("pageerror", lambda e: self.errors.append(str(e)))

        def intercept(route):
            req = route.request
            # WebKit also intercepts locally generated Story JPEGs.
            if req.url.startswith("blob:" + ORIGIN + "/"):
                return route.continue_()
            if req.url == INGEST and req.method == "POST":
                self.events.append(json.loads(req.post_data))
                return route.fulfill(status=200, body="{}", headers={"Access-Control-Allow-Origin": "*"})
            if req.url.startswith(ORIGIN + "/") and req.method == "GET":
                return self._resource(route, urlsplit(req.url).path)
            if req.is_navigation_request() and req.method == "GET":
                self.outgoing.append(req.url)
                return route.fulfill(status=200, content_type="text/html", body="Test stop")
            # Some edge locations add a Cloudflare browser request on live pages.
            # Block it like all writes. Count it separately from application requests.
            if MODE == "live" and req.method == "POST" and req.url.startswith(ORIGIN + "/cdn-cgi/"):
                type(self).edge_posts += 1
                return route.abort()
            parsed = urlsplit(req.url)
            self.invalid.append((req.method, parsed.hostname, parsed.path.split("/")[1][:40], req.resource_type))
            route.abort()

        ctx.route("**/*", intercept)
        if init:
            page.add_init_script(init)
        response = page.goto(ORIGIN + path, wait_until="load", timeout=25000)
        self.assertEqual(response.status, 200, path)
        self.assertIsNone(response.request.redirected_from, path)
        self.assertEqual(page.url, ORIGIN + path)
        if js:
            page.evaluate("document.fonts.ready")
        return page
