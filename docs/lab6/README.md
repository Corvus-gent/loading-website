# Lab 6 door

`lab6-door-scene.reference.js` is the approved art and audio reference. The build evaluates its still frame at 4000 ms with the pinned DotGothic16 subset, then runs OxiPNG. The live renderer preserves the drawing instructions and keeps the original depth order in four compact strips on a single upload texture. The WebGL path uses nearest-neighbour sampling and presents the poster if the graphics context fails. The Canvas 2D module is loaded only when a browser lacks WebGL2.

Run `node tools/site/lab6-door.mjs` to regenerate the posters, esbuild output and asset version. The browser test creates fixture-only screenshots and a Chromium performance trace in `test-results/lab6`. The perf test uses 4× CPU slowdown, 60 ms latency, 4 Mbps down and 1 Mbps up. It measures the CPU work in animation callbacks, including texture submission. The screenshots use mock email, overview, VIP content and owner authority. The Redis integration tests exercise eligibility, one-time pass consumption, the attempt cap and aggregate activity in a separate disposable Redis database.

The self-hosted fonts come from Google Fonts' OFL source families DotGothic16, IBM Plex Sans, IBM Plex Mono and Space Grotesk. Their licenses are in `public/lab6/fonts`. The DotGothic16 subset uses `pyftsubset --text='麻雀館研究室會員六大順發福LAB 6' --flavor=woff2`. Plex Sans uses the regular width and weight instance. Space Grotesk uses weight 600. The UI fonts use `pyftsubset --unicodes='U+0020-007E,U+00A0-00FF,U+2010-2027' --flavor=woff2`.

## Render sources

The Canvas 2D fallback remaps RGBA at 2× with a 217-byte Rust WebAssembly module. The JavaScript remapper handles 1× and browsers with WebAssembly disabled. Browser code uses the checked-in motion and viewport data. Tau Prolog checks that animation intervals fit their loops and that each laser window can fit its fades. Haskell emits the poster and viewport geometry and an independent projection fixture.

Regenerate the checked-in files before rebuilding the door:

```sh
node tools/site/lab6-motion.mjs
runghc tools/site/lab6/Views.hs views > js/site/lab6/door/views.generated.js
runghc tools/site/lab6/Views.hs goldens > tests/lab6-lens-golden.json
rustc +1.85.1 --target wasm32-unknown-unknown --crate-type cdylib \
  -C opt-level=3 -C panic=abort -C strip=symbols -o js/site/lab6/door/remap.wasm tools/site/lab6/remap.rs
node tools/site/lab6-door.mjs
node tests/lab6-remap.mjs --bench
```

## Deployment settings

Configure a complete Upstash REST credential pair for production using `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` or the Marketplace `KV_REST_API_URL` and `KV_REST_API_TOKEN` pair. Use the independent `RESEARCH_PREVIEW_KV_REST_API_URL` and `RESEARCH_PREVIEW_KV_REST_API_TOKEN` pair in preview. The Redis adapter retains TCP for local tests. The readiness check at `/api/stats?lab6Health=1` returns only a readiness boolean. Confirm the storage migration and the readiness check before moving production traffic.

Retain the existing gate secret and password to preserve full session signatures. Set the overview-code verifier through `RESEARCH_CODE_HASH`. A public entry link opens the door directly. The shared code, supplied separately, is validated before it is prefilled. The browser drops the query from the address bar. Lab 6 activity consists of aggregate daily event counts expiring after 90 days. The owner creates and revokes 48-hour single-use invitations. Redis stores random invite IDs, keyed verifiers and expiry scores. The owner sees the code once for manual sharing. Invitations do not require an address. The crew pass flow sends mail through the existing Resend configuration and keeps only expiring keyed delivery and pass records. Existing eligibility rules still work until the owner next saves domain-only rules.
