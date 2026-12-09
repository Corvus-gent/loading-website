# corvus.gent loading tips

One tip per page load, like a game loading screen. Every tip is checked against the repo (main @ 342d67c, Dec 6) or against Codex's middenstrook report (PR #238).

## The tips

1. TIP: The middenstrook animation is 69 frames. The same frames feed both the GIF and the curl stream.
2. TIP: Rust compresses the middenstrook GIF. The build went from 0.842 s to 0.454 s, 46% faster, and the output is byte-identical.
3. TIP: The middenstrook GIF weighs 30,242 bytes. That is 66% smaller than the first version.
4. TIP: The car in middenstrook does 139 km/h. Only in ASCII.
5. TIP: Middenstrook was born at table 14 on a Friday at 11:46, and built from a phone on the train from Aalst to Gent.
6. TIP: Codex built middenstrook in 4′20″. The only message it got mid-run: "eta".
7. TIP: Try `curl https://corvus.gent`. The homepage answers terminals too.
8. TIP: The server recognises curl, wget, HTTPie, Python, Go, Node, Postman, Insomnia and PowerShell.
9. TIP: The 6 Cube engine is Rust compiled to WebAssembly, bit-identical to its JavaScript twin.
10. TIP: This site ships 7 WebAssembly modules.
11. TIP: The 6 Cube oracle reasons in Prolog, running inside your browser through Tau Prolog.
12. TIP: The error bars on The 6 Cube come from C++ compiled to WebAssembly. Wilson score interval, no standard library.
13. TIP: Some stats are double-checked in BQN, an array language from the APL family.
14. TIP: Every request is served from Frankfurt (Vercel fra1).
15. TIP: Analytics here are cookieless: no cookies, no localStorage, EU ingestion only.
16. TIP: Diogenes, the site's chatbot, runs on a Flyweight budget: 4 messages of context and 96 tokens per answer.
17. TIP: The whole site gets at most 50 model calls per 24 hours. Redis keeps count.
18. TIP: Without a model, Diogenes answers from a script. Zero model calls, zero cost.
19. TIP: Link previews are drawn by code. Satori and Sharp render the share images.
20. TIP: 8 Playwright configurations and 121 files in the test folder guard this site.
21. TIP: The repo holds 2,105 files, including 223 HTML pages.
22. TIP: Visit /nevermore. Quoth the crow.

## Basics (must have)

- Show the tip only while something actually loads. Never add fake delay.
- Pick at random, but never the same tip twice in a row (sessionStorage, wrapped in try/catch).
- Text only, readable at 320 px, `aria-live="polite"`, respects `prefers-reduced-motion`.
- One JSON source (`data/loading-tips.json`) so tips can be added without touching code.

## Nice to have

- Tips per page: on /middenstrook show middenstrook tips first, on /the6cube the cube ones.
- Each tip links to where the fact lives (the file, the page or the PR).
- A build check that fails when a number in a tip no longer matches the repo (GIF bytes, number of wasm modules).
