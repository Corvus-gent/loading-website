"""Tap the real IBC controls. Playwright fulfills every external request locally."""

from contextlib import nullcontext
from urllib.parse import urlencode

from playwright.sync_api import expect

from social_base import CREDIT, INGEST, SocialCase


ILIAS = "https://www.instagram.com/iliasbjj/"
IBC = "https://www.instagram.com/ibcompetition/"
FR = "https://smoothcomp.com/fr/event/35553"
EN = "https://smoothcomp.com/en/event/35553"
OPT_IN = "localStorage.setItem('ibc-stats-v1', 'yes');"
BEFORE = "Date.now = () => Date.parse('2026-12-24T23:59:30+01:00');"
CLOSED = "Date.now = () => Date.parse('2026-12-25T00:00:00+01:00');"


class Destinations(SocialCase):
    def tap_to(self, page, selector, expected, channel=None):
        metric = (
            page.expect_request(lambda r: r.url == INGEST and r.post_data_json["event"] == "ibc_outbound")
            if channel else nullcontext()
        )
        with metric, page.expect_request(expected) as outgoing:
            page.locator(selector).tap()
        self.assertEqual(outgoing.value.method, "GET")
        page.wait_for_url(expected)
        self.assertEqual(self.outgoing, [expected])
        if channel:
            self.assertEqual([e["event"] for e in self.events], ["ibc_view", "ibc_outbound"])
            self.assertEqual(self.events[-1]["properties"]["ibc_channel"], channel)
        else:
            self.assertEqual(self.events, [])

    def test_spectator_ticket_opens_ilias_not_registration(self):
        page = self.open_page("/nl/story/?via=ibc", width=320, height=568, init=OPT_IN)
        self.tap_to(page, ".venue .inline", ILIAS, "ilias")
        props = self.events[-1]["properties"]
        self.assertEqual((props["ibc_lang"], props["ibc_slug"], props["ibc_via"]),
                         ("nl", "story", "ibc"))

    def test_instagram_profile_labels_lead_to_matching_accounts(self):
        for handle, target, channel in [
            ("@iliasbjj", ILIAS, "ilias"),
            ("@ibcompetition", IBC, "ibc"),
        ]:
            with self.subTest(handle=handle):
                page = self.open_page("/ilias/", init=OPT_IN)
                self.tap_to(page, f'.socials strong:text-is("{handle}")', target, channel)

    def test_faq_announcement_link_goes_to_organizer(self):
        page = self.open_page("/en/story/")
        self.tap_to(page, '#faq .sources a[href*="instagram"]', IBC)

    def test_route_targets_exact_gym_and_street_without_campaign_data(self):
        page = self.open_page("/nl/qr/?utm_campaign=ibc5-final&igsh=discard", init=OPT_IN)
        address = "Gymnase des Bas Coquarts 8 avenue de Montrouge 92340 Bourg-la-Reine"
        expected = "https://www.google.com/maps/dir/?" + urlencode({"api": 1, "destination": address})
        self.tap_to(page, ".venue .btn", expected, "directions")

    def test_youtube_store_and_all_profiles(self):
        for host, url, channel in [
            ("youtube.com", "https://www.youtube.com/@ILIASBJJ_", "youtube"),
            ("cawoofficial.com", "https://cawoofficial.com/", "cawo"),
            ("linktr.ee", "https://linktr.ee/iliasbjj", "socials"),
        ]:
            with self.subTest(host=host):
                page = self.open_page("/en/club/", init=OPT_IN)
                self.tap_to(page, f'.socials a[href*="{host}"]', url, channel)

    def test_participant_roster_is_available_after_registration_closes(self):
        for path, event in [("/ibc/", FR), ("/nl/", EN), ("/en/", EN)]:
            with self.subTest(path=path):
                page = self.open_page(path, init=OPT_IN + CLOSED)
                self.tap_to(page, '.detail-grid a[href$="/participants"]',
                            event + "/participants", "participants")

    def test_official_information_links_without_javascript(self):
        for path, selector, target in [
            ("/", '.sources a[href*="smoothcomp"]', FR),
            ("/nl/", '.detail-grid a[href$="/35553"]', EN),
            ("/en/", 'footer a[href="https://corvus.gent"]', CREDIT),
        ]:
            with self.subTest(path=path):
                self.tap_to(self.open_page(path, js=False, credit_tap=target == CREDIT), selector, target)

    def test_last_minute_of_registration(self):
        page = self.open_page("/ilias/", init=BEFORE + OPT_IN)
        self.tap_to(page, ".registration", FR + "/register", "register")

    def test_exact_paris_midnight_switches_to_event(self):
        page = self.open_page("/nl/club/", init=CLOSED + OPT_IN)
        button = page.locator(".registration")
        expect(button).to_have_text(button.get_attribute("data-closed"))
        self.tap_to(page, ".registration", EN, "event")

    def test_timer_switches_open_tab_without_reloading(self):
        page = self.open_page("/en/")
        page.clock.install(time="2026-12-24T22:58:00Z")
        page.clock.pause_at("2026-12-24T22:59:00Z")
        page.reload()
        button = page.locator(".registration")
        deadline = page.locator("#deadline")
        board = page.locator(".board")
        digits = board.locator("[data-n]:visible")
        # Count lit LEDs per row for the four digits used around closing time.
        lit_rows = {"0": "3222223", "1": "1211113", "5": "5114114", "9": "3224113"}

        def expect_countdown(expected):
            expect(digits).to_have_count(len(expected))
            self.assertEqual(digits.evaluate_all("tiles => tiles.map(t => t.dataset.n).join('')"), expected)
            # Correct data-n can hide a blank canvas. Sample each dot's centre
            # at the canvas resolution, separating lit dots from dim ones by opacity.
            painted = digits.evaluate_all("""tiles => tiles.map(tile => {
                const {width, height} = tile;
                const pixels = tile.getContext("2d").getImageData(0, 0, width, height).data;
                return Array.from({length: 7}, (_, row) => {
                    const y = Math.floor((row + 0.5) * height / 7);
                    let lit = 0;
                    for (let col = 0; col < 5; col++) {
                        const x = Math.floor((col + 0.5) * width / 5);
                        if (pixels[4 * (y * width + x) + 3] > 127) lit++;
                    }
                    return lit;
                }).join("");
            })""")
            self.assertEqual(painted, [lit_rows[d] for d in expected], f"Painted LED rows for {expected}")

        expect(button).to_have_attribute("href", EN + "/register")
        # Reduced motion rounds up to minutes. Restore seconds in the same tab.
        expect_countdown("000001")
        page.clock.fast_forward(1_000)
        page.emulate_media(reduced_motion="no-preference")
        expect_countdown("00000059")
        page.clock.fast_forward(58_999)
        expect_countdown("00000001")
        expect(deadline).to_be_visible()
        expect(button).to_have_attribute("href", EN + "/register")
        page.clock.fast_forward(1)
        expect(button).to_have_attribute("href", EN)
        expect(button).to_have_text(button.get_attribute("data-closed"))
        expect(deadline).to_be_hidden()
        expect(board).to_be_hidden()

    def test_stale_tab_rechecks_deadline_at_tap(self):
        page = self.open_page("/en/qr/", init=BEFORE + OPT_IN)
        expect(page.locator(".registration")).to_have_attribute("href", EN + "/register")
        # A browser can suspend the tab's timer while the device is locked.
        page.evaluate(CLOSED)
        self.tap_to(page, ".registration", EN, "event")
