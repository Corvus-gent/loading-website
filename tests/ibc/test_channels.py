"""Social links are public URLs. Navigation and metrics stop inside Playwright."""
import json
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect

from social_base import SocialCase, ORIGIN, INGEST

LOCALES = {"fr": "/", "nl": "/nl/", "en": "/en/"}
CHANNELS = {
    "": ("direct", "none", "none"),
    "ilias": ("instagram", "story", "iliasbjj"),
    "ibc": ("instagram", "story", "ibcompetition"),
    "story": ("instagram", "story", "community"),
    "bio": ("instagram", "profile", "bio"),
    "qr": ("poster", "qr", "poster"),
    "wa": ("whatsapp", "share", "community"),
    "share": ("native", "share", "community"),
    "copy": ("clipboard", "share", "community"),
    "club": ("club", "referral", "team"),
}
WA = '[data-share="whatsapp"]'
COPY = '[data-share="copy"]'
NATIVE = '[data-share="native"]'
MANUAL = '[data-share-manual]'
DENIED = """Object.defineProperty(navigator,'clipboard',{value:{
  writeText: async () => { throw new DOMException('Denied','NotAllowedError'); }
}});"""
ACCEPT = "localStorage.setItem('ibc-stats-v1','yes');"


def message(url):
    u = urlsplit(url)
    assert (u.scheme, u.netloc, u.path, u.fragment) == ("https", "wa.me", "/", ""), url
    params = parse_qs(u.query, strict_parsing=True)
    assert set(params) == {"text"} and len(params["text"]) == 1, url
    return params["text"][0]


class Routes(SocialCase):
    """Cover all 30 entry points with independent expectations."""


def channel_case(lang, home, slug):
    def scenario(self):
        suffix = slug + "/" if slug else ""
        route = home + suffix
        page = self.open_page(route + "?utm_campaign=ibc5-final&fbclid=discard&via=unknown")
        expect(page.locator("html")).to_have_attribute("lang", lang)
        data = page.locator("body").evaluate("e => ({...e.dataset})")
        self.assertEqual(data["slug"], slug)
        self.assertEqual((data["source"], data["medium"], data["content"]), CHANNELS[slug])
        self.assertEqual(page.locator('[rel=canonical]').get_attribute("href"), ORIGIN + home)
        self.assertEqual(page.locator('meta[property="og:url"]').get_attribute("content"), ORIGIN + home)
        event = json.loads(page.locator('script[type="application/ld+json"]').text_content())
        self.assertEqual(event["@id"], ORIGIN + "/#ibc-5-paris")
        self.assertEqual(event["url"], ORIGIN + home)
        self.assertEqual(event["mainEntityOfPage"]["url"], ORIGIN + home)
        alternates = page.locator("link[hreflang]").evaluate_all(
            "links => Object.fromEntries(links.map(a => [a.hreflang, a.href]))"
        )
        self.assertEqual(alternates, {
            code: ORIGIN + path for code, path in {**LOCALES, "x-default": "/"}.items()
        })
        for code, path in LOCALES.items():
            dest = page.locator(f".langs a[lang={code}]").evaluate("a=>a.href")
            self.assertEqual(dest, ORIGIN + path + suffix + "?utm_campaign=ibc5-final")
        wa_url = page.locator(WA).get_attribute("href")
        expected = ORIGIN + home + "wa/?" + ("via=" + slug + "&" if slug else "") + "utm_campaign=ibc5-final"
        text = message(wa_url)
        self.assertIn("IBC 5 Paris", text)
        self.assertEqual(text.split()[-1], expected)
        self.assertNotIn("discard", text)
        self.assertEqual(self.events, [])
        self.assertFalse(page.evaluate("document.documentElement.scrollWidth > innerWidth"))
    return scenario


for language, base in LOCALES.items():
    for channel in CHANNELS:
        setattr(Routes, f"test_{language}_{channel or 'direct'}", channel_case(language, base, channel))


class Sharing(SocialCase):
    def test_ilias_whatsapp_recipient_then_registration(self):
        page = self.open_page("/nl/ilias/?utm_campaign=ibc5-early&utm_content=photo&fbclid=skip")
        href = page.locator(WA).get_attribute("href")
        body = message(href)
        self.assertIn("Bourg-la-Reine", body)
        self.assertIn("27 december 2026", body)
        with page.expect_response(href):
            page.locator(WA).tap()
        page.wait_for_url(href)
        self.assertEqual(self.outgoing, [href])
        dest = body.split()[-1]
        self.assertEqual(dest, ORIGIN + "/nl/wa/?via=ilias&utm_campaign=ibc5-early")
        page = self.open_page(dest.removeprefix(ORIGIN))
        expect(page.locator("html")).to_have_attribute("lang", "nl")
        self.assertEqual(page.locator("body").get_attribute("data-source"), "whatsapp")
        self.assertEqual(self.events, [])
        with page.expect_response("https://smoothcomp.com/**"):
            page.locator(".registration").tap()
        self.assertRegex(self.outgoing[-1], r"^https://smoothcomp\.com/en/event/35553(/register)?$")

    def test_no_js_whatsapp_link(self):
        page = self.open_page("/en/ibc/", js=False)
        link = page.locator('a[href^="https://wa.me/"]:visible')
        expect(link).to_have_count(1)
        self.assertEqual(message(link.get_attribute("href")).split()[-1], ORIGIN + "/en/wa/?via=ibc")
        expect(page.locator(".registration")).to_be_visible()

    def test_switch_at_divisions_preserves_clean_channel_and_hash(self):
        page = self.open_page("/ilias/?utm_campaign=IBC5-LIVE&utm_content=video&via=story&untrusted=drop#divisions")
        page.locator(".langs a[lang=nl]").tap()
        expect(page).to_have_url(ORIGIN + "/nl/ilias/?utm_campaign=ibc5-live&utm_content=video&via=story#divisions")
        expect(page.locator("#divisions")).to_be_in_viewport()
        page.evaluate("location.hash='untrusted'")
        expect(page.locator(".langs a[lang=en]")).to_have_attribute(
            "href", "/en/ilias/?utm_campaign=ibc5-live&utm_content=video&via=story"
        )

    def test_switch_after_anchor_click(self):
        page = self.open_page("/club/", width=1200)
        page.locator('nav a[href="#programme"]').click()
        page.locator(".langs a[lang=en]").click()
        expect(page).to_have_url(ORIGIN + "/en/club/#programme")

    def test_manual_copy_on_denial(self):
        page = self.open_page("/nl/ilias/?utm_campaign=ibc5-final&fbclid=ignored", width=320, init=DENIED)
        page.locator(COPY).tap()
        manual = page.locator(MANUAL)
        expect(manual).to_be_visible()
        expect(manual).to_have_value(ORIGIN + "/nl/copy/?via=ilias&utm_campaign=ibc5-final")
        self.assertTrue(manual.evaluate("e=>e.readOnly && e.selectionStart===0 && e.selectionEnd===e.value.length"))
        self.assertFalse(page.evaluate("document.documentElement.scrollWidth > innerWidth"))
        self.assertEqual(self.events, [])

    def test_retry_after_clipboard_denial(self):
        page = self.open_page("/en/bio/", init="""window.writes=[];
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{
              if (window.writes.push(url)===1) throw new DOMException('denied','NotAllowedError');
          }}});""")
        page.locator(COPY).tap()
        expect(page.locator(MANUAL)).to_be_visible()
        page.locator(COPY).tap()
        expect(page.locator(MANUAL)).to_be_hidden()
        self.assertEqual(page.evaluate("writes"), [ORIGIN + "/en/copy/?via=bio"] * 2)
        expect(page.locator("[data-share-status]")).to_have_text(
            page.locator("[data-share-status]").get_attribute("data-copied")
        )

    def test_native_share_rejected_keeps_selected_link(self):
        page = self.open_page("/qr/", init="""
          Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('blocked','NotAllowedError')}});
        """)
        page.locator(NATIVE).tap()
        expect(page.locator(MANUAL)).to_have_value(ORIGIN + "/share/?via=qr")
        expect(page.locator(MANUAL)).to_be_visible()
        self.assertEqual(self.events, [])

    def test_native_share_cancel_does_not_count_or_show_stale_success(self):
        page = self.open_page("/en/club/", init=ACCEPT + """
          Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{}}});
          Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('cancel','AbortError')}});
        """)
        with page.expect_request(INGEST):
            page.locator(COPY).tap()
        expect(page.locator("[data-share-status]")).not_to_be_empty()
        page.locator(NATIVE).tap()
        expect(page.locator("[data-share-status]")).to_be_empty()
        self.assertEqual([x["event"] for x in self.events], ["ibc_view","ibc_share"])

    def test_native_share_payload_and_intent(self):
        page = self.open_page("/en/story/?via=ilias&utm_campaign=ibc5-live", init=ACCEPT + """
          Object.defineProperty(navigator,'share',{value:async d=>{window.sent=d}});
        """)
        with page.expect_request(INGEST):
            page.locator(NATIVE).tap()
        self.assertEqual(page.evaluate("sent"), {"title":page.title(), "url":ORIGIN+"/en/share/?via=story&utm_campaign=ibc5-live"})
        props = self.events[-1]["properties"]
        self.assertEqual(props["$host"], urlsplit(ORIGIN).hostname)
        self.assertEqual((self.events[-1]["event"],props["ibc_channel"],props["ibc_via"]),("ibc_share","native","ilias"))

    def test_whatsapp_intent_only_with_opt_in(self):
        page = self.open_page("/ilias/", init=ACCEPT)
        page.evaluate('document.querySelector("[data-share=whatsapp]").addEventListener("click", e=>e.preventDefault())')
        with page.expect_request(INGEST):
            page.locator(WA).tap()
        self.assertEqual([x["event"] for x in self.events], ["ibc_view", "ibc_share_intent"])
        self.assertEqual(self.events[-1]["properties"]["ibc_channel"], "whatsapp")
        page.locator(".ibc-consent summary").tap()
        page.locator("[data-consent=no]").tap()
        page.locator(WA).tap()
        self.assertEqual(len(self.events), 2)
