"""Public IBC metadata and redirect contracts. HTTPS GET only, no JS or cookies."""
from html.parser import HTMLParser
import json
import unittest
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

LEGACY = "https://ibc.corvus.gent"
SITE = "https://ibc-bjj.com"
LANGS = {"fr": "/", "nl": "/nl/", "en": "/en/"}
HOMES = {lang: SITE + path for lang, path in LANGS.items()}
STORY = "story/?utm_source=instagram&utm_medium=story&utm_campaign=ibc5"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lang = None
        self.canonicals = []
        self.alternates = {}
        self.robots = set()
        self.refresh = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonicals.append(a.get("href"))
        if tag == "link" and a.get("rel") == "alternate" and "hreflang" in a:
            self.alternates[a["hreflang"]] = a.get("href")
        if tag == "meta" and a.get("name") == "robots":
            self.robots.update(a.get("content", "").lower().replace(",", " ").split())
        if tag == "meta" and a.get("http-equiv", "").lower() == "refresh":
            self.refresh = True


class PublicIBC(unittest.TestCase):
    def fetch(self, path, *, legacy=False):
        url = (LEGACY if legacy else SITE) + path
        req = Request(url, headers={"Accept-Language": "nl-BE,nl;q=0.9,en;q=0.8",
                                    "User-Agent": "IBC public route check/1.0"})
        try:
            response = build_opener(NoRedirect).open(req, timeout=10)
        except HTTPError as err:
            response = err
        with response:
            if legacy:
                self.assertIn(response.status, (307, 308), url)
                self.assertEqual(response.headers.get("Location"), SITE + path)
                return
            self.assertEqual(response.status, 200, url)
            return response.read().decode("utf-8")

    def test_one_hop_and_language(self):
        for lang, root in LANGS.items():
            for campaign in ("", STORY):
                path = root + campaign
                with self.subTest(path=path):
                    self.fetch(path, legacy=True)
                    # Never follow the returned Location. Probe the expected host directly.
                    page = Metadata()
                    page.feed(self.fetch(path))
                    self.assertFalse(page.refresh)
                    self.assertEqual(page.lang, lang)
                    self.assertEqual(page.canonicals, [HOMES[lang]])
                    self.assertEqual("noindex" in page.robots, bool(campaign))
                    if not campaign:
                        for code, href in {**HOMES, "x-default": HOMES["fr"]}.items():
                            self.assertEqual(page.alternates.get(code), href)

    def test_crawler_routes(self):
        rules = RobotFileParser()
        rules.parse(self.fetch("/robots.txt").splitlines())
        self.assertIn(SITE + "/sitemap.xml", rules.site_maps() or [])
        for bot in ("*", "Googlebot", "OAI-SearchBot"):
            for path in (*LANGS.values(), "/event.json"):
                with self.subTest(bot=bot, path=path):
                    self.assertTrue(rules.can_fetch(bot, SITE + path))
        xml = ElementTree.fromstring(self.fetch("/sitemap.xml"))
        urls = [loc.text for loc in xml.findall("{*}url/{*}loc")]
        for home in HOMES.values():
            self.assertEqual(urls.count(home), 1, home)
            self.assertNotIn(home + "story/", urls)
        for url in urls:
            self.assertTrue(url.startswith(SITE + "/"), url)
            self.assertNotIn("utm_", url)

    def test_event_feed(self):
        event = json.loads(self.fetch("/event.json"))
        self.assertEqual(event["canonical"], HOMES["fr"])
        self.assertEqual(event["languages"], HOMES)
        self.assertEqual(event["name"], "IBC 5 Paris")
        self.assertEqual(event["timeZone"], "Europe/Paris")
        self.assertEqual(event["schedule"]["firstMatches"], "2026-12-27T09:00:00+01:00")
        self.assertEqual(event["venue"]["address"]["addressLocality"], "Bourg-la-Reine")
