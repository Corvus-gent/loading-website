"""Run real Playwright interactions on the static build or published IBC resources.

There is no test server, login or third-party traffic. Browser requests for public
IBC GETs are replayed from dist/ by default. In live mode we fetch a given asset
once per test class. All outbound navigations stop at the request boundary.
"""
import json
import mimetypes
import os
from pathlib import Path
import shutil
import unittest
from urllib.request import HTTPRedirectHandler, build_opener
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ORIGIN = "https://ibc.corvus.gent"
INGEST = "https://eu.i.posthog.com/i/v0/e/"
DIST = Path(__file__).resolve().parents[2] / "dist"
MODE = os.environ.get("IBC_MODE", "local")
ENGINE = os.environ.get("IBC_BROWSER", "chromium")
if MODE not in ("live", "local") or ENGINE not in ("chromium", "webkit"):
    raise ValueError("Invalid IBC_MODE or IBC_BROWSER")


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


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

    def _resource(self, route, path):
        if path not in self.resources:
            if MODE == "live":
                # Never forward a test query string, POST, header or cookie.
                with build_opener(_NoRedirect()).open(ORIGIN + path, timeout=16) as resp:
                    status = resp.status
                    mime = resp.headers.get("content-type", "")
                    body = resp.read()
            else:
                file = (DIST / path.lstrip("/")).resolve()
                if path.endswith("/"):
                    file /= "index.html"
                if not file.is_relative_to(DIST) or not file.is_file():
                    return route.fulfill(status=404, body="Not in build")
                status = 200
                mime = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
                body = file.read_bytes()
            if status != 200:
                return route.fulfill(status=status, body="Unexpected IBC response")
            self.resources[path] = (mime, body)
        mime, body = self.resources[path]
        route.fulfill(status=200, content_type=mime, body=body)

    def open_page(self, path="/", width=390, height=844, init="", js=True):
        self.events, self.outgoing, self.errors, self.invalid = [], [], [], []
        ctx = self.browser.new_context(
            locale="nl-BE", timezone_id="Europe/Paris",
            viewport={"width": width, "height": height}, is_mobile=width<700,
            has_touch=True, reduced_motion="reduce", java_script_enabled=js,
            service_workers="block", accept_downloads=True,
        )
        self.addCleanup(self.assertFalse, self.invalid)
        self.addCleanup(self.assertFalse, self.errors)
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
            self.invalid.append((req.method, urlsplit(req.url).hostname))
            route.abort()

        ctx.route("**/*", intercept)
        if init:
            page.add_init_script(init)
        response = page.goto(ORIGIN + path, wait_until="load", timeout=25000)
        self.assertEqual(response.status, 200, path)
        self.assertEqual(page.url, ORIGIN + path)
        if js:
            page.evaluate("document.fonts.ready")
        return page
