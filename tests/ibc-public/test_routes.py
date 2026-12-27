"""Public IBC metadata, media and redirects. HTTPS GET and HEAD only, no JS or cookies."""
from datetime import datetime, timedelta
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
REFERRAL = "story/?via=ilias&utm_campaign=ibc5-final"

# The advertised deadline includes the entire last minute in Paris.
LAST_MINUTE = "2026-12-24T23:59:00+01:00"
CLOSES = (datetime.fromisoformat(LAST_MINUTE) + timedelta(minutes=1)).isoformat()
EVENT_DATE = "2026-12-27"
SCHEDULE = {"weighIn": "08:00", "publicDoors": "08:30", "firstMatches": "09:00"}


def smoothcomp_event(lang):
    # Smoothcomp uses the English event page for Dutch visitors.
    locale = "fr" if lang == "fr" else "en"
    return f"https://smoothcomp.com/{locale}/event/35553"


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
        self.closes = None
        self.story_bytes = None
        self.registrations = []
        self.section_links = set()
        self.dates = {}
        self.programme = []
        self.section = None
        self.time_text = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "html":
            self.lang = a.get("lang")
            self.closes = a.get("data-closes")
        if a.get("id") == "chrono":
            self.story_bytes = json.loads(a.get("data-story-bytes", "null"))
        if tag == "a":
            if "registration" in a.get("class", "").split():
                self.registrations.append(a)
            elif "href" in a:
                self.section_links.add((self.section, a["href"]))
        if tag == "section":
            self.section = a.get("id")
        if tag == "time":
            if self.section == "programme":
                self.time_text = ""
            if a.get("data-text") in ("date", "until"):
                self.dates[a["data-text"]] = a.get("datetime")
        if tag == "link" and a.get("rel") == "canonical":
            self.canonicals.append(a.get("href"))
        if tag == "link" and a.get("rel") == "alternate" and "hreflang" in a:
            self.alternates[a["hreflang"]] = a.get("href")
        if tag == "meta" and a.get("name") == "robots":
            self.robots.update(a.get("content", "").lower().replace(",", " ").split())
        if tag == "meta" and a.get("http-equiv", "").lower() == "refresh":
            self.refresh = True

    def handle_data(self, data):
        if self.time_text is not None:
            self.time_text += data

    def handle_endtag(self, tag):
        if tag == "time" and self.time_text is not None:
            self.programme.append(self.time_text.strip())
            self.time_text = None
        if tag == "section":
            self.section = None


class PublicIBC(unittest.TestCase):
    def fetch(self, path, *, legacy=False, method="GET"):
        url = (LEGACY if legacy else SITE) + path
        req = Request(url, method=method, headers={
            "Accept-Language": "nl-BE,nl;q=0.9,en;q=0.8",
            "User-Agent": "IBC public route check/1.0",
        })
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
            if method == "HEAD":
                self.assertEqual(response.headers.get_content_type(), "text/html", url)
                return
            return response.read().decode("utf-8")

    def check_story_video(self, lang, suffix, size):
        # The download checks the exact size. Probe the header without fetching the movie.
        self.assertIsInstance(size, int)
        self.assertGreater(size, 16)
        url = f"{SITE}/ice/share/{lang}/ibc-story{suffix}.mp4"
        req = Request(url, headers={"Range": "bytes=0-15", "Accept-Encoding": "identity"})
        with build_opener(NoRedirect).open(req, timeout=10) as response:
            self.assertEqual(response.status, 206)
            self.assertEqual(response.headers.get_content_type(), "video/mp4")
            self.assertEqual(response.headers.get("Content-Range"), f"bytes 0-15/{size}")
            prefix = response.read(17)
            self.assertEqual(len(prefix), 16)
            self.assertEqual(prefix[4:8], b"ftyp")

    def test_head_redirects(self):
        for root in LANGS.values():
            for path in (root, root + REFERRAL):
                with self.subTest(path=path):
                    self.fetch(path, legacy=True, method="HEAD")
                    self.fetch(path, method="HEAD")

    def test_one_hop_and_language(self):
        story_bytes = None
        for lang, root in LANGS.items():
            for campaign in ("", STORY, REFERRAL):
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
                    self.assertEqual(page.closes, CLOSES)
                    self.assertEqual(len(page.registrations), 1)
                    button = page.registrations[0]
                    self.assertEqual(button.get("data-closes"), CLOSES)
                    event = smoothcomp_event(lang)
                    self.assertEqual(button.get("data-event"), event)
                    # The static link may already point to the event after closing.
                    self.assertIn(button.get("href"), (event, event + "/register"))
                    if "data-signup" in button:
                        self.assertEqual(button["data-signup"], event + "/register")
                    self.assertIn(("divisions", event), page.section_links)
                    self.assertIn(("divisions", event + "/participants"), page.section_links)
                    self.assertIn(("faq", event), page.section_links)
                    self.assertEqual(page.dates.get("until"), LAST_MINUTE)
                    self.assertEqual(page.dates.get("date"), EVENT_DATE)
                    self.assertEqual(page.programme, list(SCHEDULE.values()))
                    self.assertIsInstance(page.story_bytes, dict)
                    if story_bytes is None:
                        story_bytes = page.story_bytes
                    self.assertEqual(page.story_bytes, story_bytes)
                    if not campaign:
                        for code, href in {**HOMES, "x-default": HOMES["fr"]}.items():
                            self.assertEqual(page.alternates.get(code), href)
                        sizes = page.story_bytes.get(lang)
                        self.assertIsInstance(sizes, dict)
                        for suffix in ("-lite", "", "-hq"):
                            with self.subTest(video=lang + suffix):
                                self.check_story_video(lang, suffix, sizes.get(suffix))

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
        self.assertEqual(event["registration"]["deadline"], LAST_MINUTE)
        official = smoothcomp_event("en")
        self.assertEqual(event["registration"]["url"], official + "/register")
        self.assertEqual(event["sources"]["officialEvent"], official)
        self.assertEqual(event["sources"]["participants"], official + "/participants")
        for name, time in SCHEDULE.items():
            self.assertEqual(event["schedule"][name], f"{EVENT_DATE}T{time}:00+01:00", name)
        self.assertEqual(event["venue"]["address"]["addressLocality"], "Bourg-la-Reine")
