"""Instagram Story flows. Only fixture clipboard and sharing APIs are called."""

import re

from playwright.sync_api import expect

from social_base import INGEST, ORIGIN, SocialCase


COVER = "/ibc-5-paris.jpg"
FILE = "IBC-5-Paris.jpg"

# No native share sheets or actual clipboard access, even if a browser adds support.
FIXTURES = """
(() => {
  const mock = (key, value) =>
    Object.defineProperty(navigator, key, {configurable: true, value});
  window.copied = [];
  window.shared = [];
  window.storyMock = mock;
  mock('clipboard', {writeText: async url => { window.copied.push(url); }});
  mock('canShare', data => data.files?.[0] instanceof File);
  mock('share', async data => {
    window.shared.push({
      keys: Object.keys(data),
      files: data.files.map(f => ({name: f.name, type: f.type, bytes: f.size}))
    });
  });
})();
"""


class StoryFlows(SocialCase):
    def story(self, path="/", init="", **viewport):
        page = self.open_page(path=path, init=FIXTURES + init, **viewport)
        # Observe action attempts synchronously, including failures where no
        # network request should fire. Keep the consent and event code intact.
        page.evaluate("""() => {
            const normal = window.ibcAction;
            window.attempts = [];
            window.ibcAction = (action, channel) => {
              window.attempts.push([action, channel]);
              return normal(action, channel);
            };
        }""")
        page.locator(".story-trigger").tap()
        expect(page.locator("#ibc-story[open]")).to_be_visible()
        return page

    def test_localized_poster_link_and_clipboard(self):
        for path, dest, date, cash in [
            ("/", "/story/", "27 DÉCEMBRE 2026", "21 000 €"),
            ("/nl/ilias/?utm_campaign=ibc5-final&igsh=drop",
             "/nl/story/?via=ilias&utm_campaign=ibc5-final", "27 DECEMBER 2026", "€ 21.000"),
            ("/en/ibc/?utm_campaign=unknown&email=drop",
             "/en/story/?via=ibc", "27 DECEMBER 2026", "€21,000"),
        ]:
            with self.subTest(path=path):
                page = self.story(path, init="""
                    window.drawn = [];
                    const original = CanvasRenderingContext2D.prototype.fillText;
                    CanvasRenderingContext2D.prototype.fillText = function(...args) {
                      window.drawn.push(args[0]);
                      return original.apply(this, args);
                    };
                """)
                art = page.locator(".story-art")
                expect(art).to_have_attribute("src", re.compile("^blob:"))
                self.assertEqual(
                    art.evaluate("""async img => {
                        await img.decode();
                        return [img.naturalWidth, img.naturalHeight];
                    }"""),
                    [1080, 1920],
                )
                labels = page.evaluate("window.drawn")
                for text in (date, "BOURG-LA-REINE", cash):
                    self.assertIn(text, labels)
                copy = page.locator(".story-copy")
                copy.tap()
                status = page.locator(".story-copy-status")
                expect(status).to_have_attribute("role", "status")
                expect(status).to_have_text(copy.get_attribute("data-ok"))
                self.assertEqual(page.evaluate("window.copied"), [ORIGIN + dest])
                expect(page.locator(".story-url")).to_be_hidden()
                self.assertIn(["story_copy", "story"], page.evaluate("window.attempts"))
                self.assertFalse(self.events)

    def test_denied_copy_manual_selection_and_reopen(self):
        page = self.story("/nl/club/", width=320, height=568, init="""
            storyMock('clipboard', {writeText: async () => {
              throw new DOMException('Denied', 'NotAllowedError');
            }});
        """)
        expect(page.locator(".story-save")).to_be_visible()
        copy = page.locator(".story-copy")
        copy.tap()
        field = page.locator(".story-url")
        status = page.locator(".story-copy-status")
        expect(field).to_be_visible()
        expect(field).to_have_value(ORIGIN + "/nl/story/?via=club")
        expect(status).to_have_text(copy.get_attribute("data-manual"))
        self.assertTrue(field.evaluate(
            "el => el.readOnly && el.selectionStart === 0 && el.selectionEnd === el.value.length"
        ))
        self.assertTrue(page.locator("#ibc-story").evaluate(
            "el => el.scrollWidth <= el.clientWidth + 1"
        ))
        self.assertNotIn(["story_copy", "story"], page.evaluate("window.attempts"))
        page.locator(".story-close").tap()
        trigger = page.locator(".story-trigger")
        expect(trigger).to_be_focused()
        trigger.press("Enter")
        expect(page.locator("#ibc-story")).to_be_visible()
        expect(field).to_be_hidden()
        expect(status).to_be_empty()
        page.keyboard.press("Escape")
        expect(page.locator("#ibc-story")).to_be_hidden()
        expect(trigger).to_be_focused()

    def test_late_clipboard_reply_does_not_change_reopened_dialog(self):
        page = self.story(init="""
            storyMock('clipboard', {writeText: () =>
              new Promise(resolve => { window.finishCopy = resolve; })
            });
        """)
        page.locator(".story-copy").tap()
        page.locator(".story-close").tap()
        page.locator(".story-trigger").tap()
        page.evaluate("finishCopy()")
        expect(page.locator(".story-copy-status")).to_be_empty()

    def test_full_size_jpg_download_and_motion_links(self):
        page = self.story()
        save = page.locator(".story-save")
        expect(save).to_have_attribute("href", re.compile("^blob:"))
        with page.expect_download() as download:
            save.click()
        self.assertEqual(download.value.suggested_filename, FILE)
        with download.value.path().open("rb") as image:
            self.assertEqual(image.read(3), b"\xff\xd8\xff")
        self.assertIn(["story_download", "story"], page.evaluate("window.attempts"))
        for ext in ("mp4", "gif"):
            link = page.locator(f".motion-links [data-motion={ext}]")
            expect(link).to_have_attribute("href", "/ibc-5-paris." + ext)
            self.assertTrue(link.evaluate("a => a.hasAttribute('download')"))
            link.evaluate("a => a.addEventListener('click', e => e.preventDefault(), {once:true})")
            link.tap()
            self.assertIn(["download", ext], page.evaluate("window.attempts"))

    def test_native_image_only_and_one_consented_share(self):
        page = self.story("/en/bio/", init="localStorage.setItem('ibc-stats-v1', 'yes');")
        with page.expect_request_finished(
            lambda r: r.url == INGEST
            and r.post_data_json["event"] == "ibc_story_share"
        ):
            page.locator(".story-share").tap()
        sent = page.evaluate("window.shared")
        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["keys"], ["files"])
        file, = sent[0]["files"]
        self.assertEqual((file["name"], file["type"]), (FILE, "image/jpeg"))
        self.assertGreater(file["bytes"], 0)
        events = [e for e in self.events if e["event"] == "ibc_story_share"]
        self.assertEqual(len(events), 1)
        props = events[0]["properties"]
        self.assertEqual((props["ibc_lang"], props["ibc_slug"], props["ibc_channel"]),
                         ("en", "bio", "story"))

    def test_cancel_and_rejection_are_not_successes(self):
        for error in ("AbortError", "NotAllowedError"):
            with self.subTest(error=error):
                page = self.story(init=f"""
                    storyMock('share', async () => {{
                      window.shared.push('called');
                      throw new DOMException('Rejected', '{error}');
                    }});
                """)
                share = page.locator(".story-share")
                share.tap()
                self.assertEqual(page.evaluate("window.shared"), ["called"])
                expect(share).to_be_enabled()
                info = page.locator(".story-info")
                if error == "AbortError":
                    expect(info).to_have_text("")
                else:
                    expect(info).to_have_text(info.get_attribute("data-fallback"))
                expect(page.locator(".story-save")).to_be_visible()
                self.assertNotIn(["story_share", "story"], page.evaluate("window.attempts"))

    def test_unsupported_native_sharing_preserves_download(self):
        for mock in (
            "storyMock('share', undefined);",
            "storyMock('canShare', undefined);",
            "storyMock('canShare', () => false);",
            "storyMock('canShare', () => { throw new TypeError('unsupported'); });",
        ):
            with self.subTest(mock=mock):
                page = self.story(init=mock)
                expect(page.locator(".story-save")).to_have_attribute("href", re.compile("^blob:"))
                expect(page.locator(".story-save")).to_be_visible()
                expect(page.locator(".story-share")).to_be_hidden()

    def test_export_failure_still_offers_cover_and_working_link(self):
        for failure in (
            "HTMLCanvasElement.prototype.toBlob = cb => cb(null);",
            "HTMLImageElement.prototype.decode = async () => { throw Error('decode'); };",
        ):
            with self.subTest(failure=failure):
                page = self.story("/en/qr/", init=failure)
                save = page.locator(".story-save")
                expect(save).to_have_attribute("href", COVER)
                expect(save).to_be_visible()
                art = page.locator(".story-art")
                expect(art).to_have_attribute("src", COVER)
                expect(art).to_have_js_property("naturalWidth", 1080)
                expect(page.locator(".story-share")).to_be_hidden()
                info = page.locator(".story-info")
                expect(info).to_have_text(info.get_attribute("data-retry"))
                page.locator(".story-copy").tap()
                self.assertEqual(page.evaluate("window.copied"), [ORIGIN + "/en/story/?via=qr"])

    def test_bad_image_retries_when_dialog_reopens(self):
        page = self.story(init="""
            const exportJpeg = HTMLCanvasElement.prototype.toBlob;
            HTMLCanvasElement.prototype.toBlob = callback => {
              HTMLCanvasElement.prototype.toBlob = exportJpeg;
              callback(new Blob(['invalid'], {type: 'text/plain'}));
            };
        """)
        save = page.locator(".story-save")
        expect(save).to_be_visible()
        expect(save).to_have_attribute("href", COVER)
        page.locator(".story-close").tap()
        page.locator(".story-trigger").tap()
        expect(save).to_have_attribute("href", re.compile("^blob:"))
        expect(page.locator(".story-share")).to_be_visible()
        expect(page.locator(".story-media-status")).to_be_empty()

    def test_pending_native_share_cannot_send_twice(self):
        page = self.story(init="""
            storyMock('share', () => new Promise(resolve => {
              window.shared.push('called');
              window.finishShare = resolve;
            }));
        """)
        button = page.locator(".story-share")
        button.tap()
        expect(button).to_be_disabled()
        # A second activation can still arrive from keyboard or assistive
        # technology on a control marked aria-disabled.
        button.evaluate("el => el.click()")
        self.assertEqual(page.evaluate("window.shared"), ["called"])
        page.evaluate("finishShare()")
        expect(button).to_be_enabled()
        reports = page.evaluate("window.attempts")
        self.assertEqual(reports.count(["story_share", "story"]), 1)

    def test_keyboard_loop_without_native_modal_support(self):
        page = self.story(init="HTMLDialogElement.prototype.showModal = undefined;")
        first = page.locator(".story-close")
        last = page.locator(".motion-links a").last
        expect(first).to_be_focused()
        page.keyboard.press("Shift+Tab")
        expect(last).to_be_focused()
        page.keyboard.press("Tab")
        expect(first).to_be_focused()
        page.keyboard.press("Escape")
        expect(page.locator("#ibc-story")).to_be_hidden()
        expect(page.locator(".story-trigger")).to_be_focused()
