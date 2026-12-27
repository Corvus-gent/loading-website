"""Additional browser probes for the public IBC site."""
import json
import unittest
from urllib.parse import urldefrag

from playwright.sync_api import expect

from social_base import LEGACY, MODE, ORIGIN, WWW, SocialCase


@unittest.skipUnless(MODE == "live", "requires published domains")
class Published(SocialCase):
    def public_page(self, entrance=None):
        context = self.browser.new_context(
            locale="nl-BE", service_workers="block", is_mobile=True, has_touch=True,
            reduced_motion="reduce", viewport={"width":390,"height":844},
        )
        self.watch_domains(context, entrance)
        self.addCleanup(context.close)
        page = context.new_page()
        page.set_default_timeout(12000)

        def guard(route):
            req = route.request
            explicit_entry = (req.is_navigation_request() and req.redirected_from is None
                              and urldefrag(req.url).url == entrance)
            if req.method == "GET" and (req.url.startswith(ORIGIN + "/") or explicit_entry):
                route.continue_()
            else:
                route.abort()

        context.route("**/*", guard)
        return page

    def test_domain_redirect_and_instagram_campaign(self):
        path = "/nl/ilias/?utm_campaign=ibc5-final&utm_content=video"
        for origin in (ORIGIN, WWW, LEGACY):
            with self.subTest(origin=origin):
                entry = origin + path
                page = self.public_page(entry if origin != ORIGIN else None)
                result = page.goto(entry + "#divisions", timeout=25000)
                self.assertEqual(result.status, 200)
                self.assertEqual(urldefrag(result.url).url, ORIGIN + path)
                self.assertEqual(page.url, ORIGIN + path + "#divisions")
                previous = result.request.redirected_from
                if origin == ORIGIN:
                    self.assertIsNone(previous)
                else:
                    self.assertIsNotNone(previous)
                    self.assertEqual(urldefrag(previous.url).url, entry)
                    self.assertIsNone(previous.redirected_from)
                    self.assertIn(previous.response().status, (307, 308))
                expect(page.locator("link[rel=canonical]")).to_have_attribute("href", ORIGIN + "/nl/")
                expect(page.locator("html")).to_have_attribute("lang", "nl")
                expect(page.locator(".registration")).to_be_visible()
                expect(page.locator("#divisions")).to_be_in_viewport()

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

    def test_adaptive_media_and_archive_motion(self):
        def expect_image(image, filename):
            expect(image).to_be_visible()
            expect(image).to_have_js_property("currentSrc", ORIGIN + "/ice/b2/" + filename)
            expect(image).to_have_js_property("complete", True)
            self.assertGreater(image.evaluate("img => img.naturalWidth"), 0, filename)

        for lang, path, width, quality, hero, suffix in [
            ("fr", "/", 390, "standard", "arena.webp", ""),
            ("nl", "/nl/", 390, "lite", "arena-lite.webp", "-lite"),
            ("en", "/en/", 1366, "hd", "arena-hd.webp", "-hq"),
        ]:
            with self.subTest(lang=lang, quality=quality):
                # A fast connection with Save-Data must still use the light assets.
                profile = json.dumps({
                    "saveData": quality == "lite", "downlink": 3 if quality == "standard" else 10,
                    "effectiveType": "4g", "rtt": 80,
                })
                init = f"""Object.defineProperty(navigator, "connection", {{
                    value: Object.assign(new EventTarget(), {profile})
                }});"""
                page = self.open_page(path, width=width, init=init)
                expect(page.locator("html")).to_have_attribute("data-quality", quality)
                expect_image(page.locator(".photo img.action"), hero)
                video = f"{ORIGIN}/ice/share/{lang}/ibc-story{suffix}.mp4"
                expect(page.locator(".repost-action")).to_have_attribute("href", video)

                # With Save-Data, allow motion before the lazy image enters the viewport.
                archive = page.locator("#pixels picture > img")
                if quality == "lite":
                    page.emulate_media(reduced_motion="no-preference")
                archive.scroll_into_view_if_needed()
                if quality == "lite":
                    expect_image(archive, "ibc3-lite.webp")
                    continue

                # open_page starts with reduced motion. Exercise both changes in the same tab.
                expect_image(archive, "ibc3-real.jpg")
                page.emulate_media(reduced_motion="no-preference")
                expect_image(archive, "ibc3-loop.gif")
                page.emulate_media(reduced_motion="reduce")
                expect_image(archive, "ibc3-real.jpg")
