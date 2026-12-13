"""Small HTTPS probes for actual query-string navigation, separate from replay tests."""
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect

from social_base import SocialCase, ORIGIN, MODE


@unittest.skipUnless(MODE == "live", "requires published domains")
class Published(SocialCase):
    def public_page(self):
        context = self.browser.new_context(
            locale="nl-BE", service_workers="block", is_mobile=True, has_touch=True,
            reduced_motion="reduce", viewport={"width":390,"height":844},
        )
        self.addCleanup(context.close)
        page = context.new_page()
        page.set_default_timeout(12000)

        def guard(route):
            req = route.request
            parsed = urlsplit(req.url)
            if req.method == "GET" and parsed.scheme == "https" and parsed.netloc in {
                "ibc.corvus.gent", "ibc-bjj.com", "www.ibc-bjj.com"
            }:
                route.continue_()
            else:
                route.abort()

        context.route("**/*", guard)
        return page

    def test_domain_redirect_and_instagram_campaign(self):
        page = self.public_page()
        path = "/nl/ilias/?utm_campaign=ibc5-final&utm_content=video"
        for host in ("ibc-bjj.com", "www.ibc-bjj.com"):
            with self.subTest(host=host):
                result = page.goto("https://"+host+path, timeout=25000)
                self.assertEqual(result.status, 200)
                self.assertEqual(result.url, ORIGIN + path)
                expect(page.locator("html")).to_have_attribute("lang", "nl")
                expect(page.locator(".registration")).to_be_visible()

    def test_live_story_to_whatsapp(self):
        page = self.public_page()
        story = ORIGIN + "/nl/story/?via=ilias&utm_campaign=ibc5-final"
        result = page.goto(story, timeout=25000)
        self.assertEqual((result.status,result.url), (200,story))
        wa = page.locator('[data-share=whatsapp]')
        expect(wa).to_be_visible()
        dest = wa.evaluate("a=>new URL(a.href).searchParams.get('text').trim().split(/\\s+/).pop()")
        self.assertEqual(dest,ORIGIN + "/nl/wa/?via=story&utm_campaign=ibc5-final")
        result = page.goto(dest,timeout=25000)
        self.assertEqual((result.status,result.url), (200,dest))
        expect(page.locator("body")).to_have_attribute("data-source","whatsapp")

    def test_french_landing_and_story_assets(self):
        page = self.public_page()
        self.assertEqual(page.goto(ORIGIN + "/",timeout=25000).status,200)
        expect(page.locator("html")).to_have_attribute("lang","fr")
        for ext,signature in (("gif",b"GIF8"),("mp4",b"ftyp"),("jpg",b"\xff\xd8\xff")):
            url = ORIGIN + "/ibc-5-paris." + ext
            with self.subTest(extension=ext):
                status, prefix = page.evaluate("""async url => {
                    const response = await fetch(url, {redirect:'error', credentials:'omit'});
                    const bytes = new Uint8Array(await response.arrayBuffer());
                    return [response.status, Array.from(bytes.slice(0, 16))];
                }""",url)
                self.assertEqual(status,200)
                self.assertIn(signature,bytes(prefix))
