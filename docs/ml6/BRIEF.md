# ML6 Gent page — build brief for Codex (and any agent)

Owner: F. Gabriel Van Langenhove A. · Route: **corvus.gent/6/ml** · Copy: [`COPY.md`](COPY.md) (source of truth, do not rewrite).
Start from the local worktree `ml6-gent` (`output/ml6/private-portfolio-preview.html`). Push it to a branch first so it is never only on one laptop.

## 0. Rules
- Never invent a result, number, link or quote. Unknown = "—" + `next`.
- Logo: only the current Corvus logo (crow with lantern in a circle, `public/logo/day-N.svg` via `js/site/logo-week.js`). Never the old root `logo.png`.
- Do not touch unrelated pages. Keep the Corvus look (dark #060509, gold #ffd76a, Georgia italic headings, monospace numbers).
- Commit as your own agent account. PR description lines start with `> ` (see `AGENTS.md`).
- **Not done until every test in §6 is green in GitHub Actions.** "Works on my machine" does not count.

## 1. Remove
- The knight's tour. All of it: board logic, highlights, counters, copy.

## 2. Keep / change
- 3D board in Corvus style with **10 cubes** (add **Crow code**). Each cube opens its card; Esc, close button and tap-outside close it.
- Headline number on every card: **bits per byte (bpb)**. Second number per card as listed in COPY.md.
- Intro, board line, cube sentences, profile: exactly COPY.md.
- Diogenes block under the board (COPY.md). Link to the live Diogenes chat.
- Banner: "Coming soon: Gent-1 on Hugging Face and Ollama." Greyed, no links yet.

## 3. Run log (one source of data)
- File: `data/ml6/runs.json`, schema in [`runs.schema.json`](runs.schema.json), example in [`runs.example.json`](runs.example.json).
- One entry per run: `id, date, cube, change (one thing), baseline_id, bpb, second_metric {name,value}, gpu, gpu_hours, tokens, params, kept (true/false), log_url, note`.
- Each card shows its last 5 runs: date · change · bpb · kept/dropped · log link.
- Empty cube: "No runs yet — next: <first experiment from COPY.md>".
- Validate `runs.json` against the schema in CI. Reject a run without `log_url` or with more than one change.

## 4. Mini-paper per cube
Click "Read" on a card → one screen: **Question · Setup · Result (chart) · Conclusion · Next**. Generated from `runs.json` + a short `data/ml6/papers/<cube>.md`. No result → the Result block says "pending" and shows nothing fake.

## 5. Live dashboard
- Training card shows the loss / bpb curve of the current run.
- Source: `data/ml6/live/<run-id>.json` (step, bpb, tokens/s, timestamp), pushed by a small script from the training box every N minutes (write `tools/ml6/push-live.mjs`; Gabriel runs nothing by hand — the agent sets it up).
- Stale > 30 min → show "paused" with the last timestamp. No fake animation.

## 6. Private deployments (behind the existing Lab 6 gate)
- Reuse `research-gate.js` (same cookie/password flow). Routes: `/6/research/gent-1` and `/6/research/speedrun`.
- **Gent-1:** in-browser inference (WebGPU, quantized weights from `runs.json` release entry). Until weights exist: gated page that says "weights not released yet".
- **Speedrun:** fixed held-out set + fixed target bpb; table of Gabriel's runs sorted by GPU-minutes, from `runs.json` entries tagged `speedrun`.
- Add both routes to the gate tests: without cookie → gate page (200, noindex); with cookie → content.

## 7. Tests — every user flow, every button (blocking)
Write `tests/e2e/ml6.spec.js` + `playwright.ml6.config.mjs` + `.github/workflows/ml6.yml` (on PR and on push to main, paths: the page, data/ml6, tests, the gate).
Projects: **iPhone 13, Pixel 7, iPad Mini, desktop Chrome 1440, desktop Safari (webkit)**. Also run once with reduced motion and once at 200 % zoom.

Flows to cover:
1. Page loads < 3 s on the CI runner, no console errors, no failed requests, no horizontal scroll on phones.
2. Intro + profile text match COPY.md exactly (spelling "Gent", "F. Gabriel Van Langenhove A.").
3. Each of the 10 cubes: tap/click → card opens with the right title and sentence → close by button, Esc, tap outside. Focus returns to the cube.
4. Keyboard only: Tab reaches every cube, Enter opens, Esc closes. Visible focus ring.
5. Touch: tap targets ≥ 44 px; pinch/rotate on the 3D board does not trap page scroll.
6. Every link on the page returns 2xx/3xx (HEAD/GET in the test). External links open in a new tab with `rel="noopener"`.
7. Mini-paper: opens and closes for every cube; "pending" state renders when there are no runs.
8. Run log: with `runs.example.json` the cards show the runs; with an empty file they show `next`. bpb formatted to 3 decimals.
9. Live dashboard: fresh file → curve; stale file → "paused".
10. Diogenes link works; coming-soon banner has no live links.
11. Gate: `/6/research/gent-1` and `/6/research/speedrun` without cookie show the gate; wrong password → 401; right password (test env hash) → content.
12. Accessibility: axe-core, zero serious/critical issues. Images have alt text, cubes have accessible names.
13. Screenshots per project uploaded as CI artifacts, so Gabriel can look at them on his phone.
14. No WebGL → a clean flat fallback grid of the 10 cards (test with WebGL disabled).

## 8. Definition of done
- PR green on `ml6.yml` and existing `ci.yml`. Screenshots attached.
- Preview URL checked on a real phone size in the PR.
- Merged → `https://corvus.gent/6/ml` verified live (curl 200 + one Playwright smoke run against production).
- Reply to Gabriel with: live link, PR link, screenshots link. Three lines, nothing more.
