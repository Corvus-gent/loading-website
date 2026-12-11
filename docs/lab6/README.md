# Lab 6 door

`lab6-door-scene.reference.js` is the approved art and audio reference. The Rust baker invokes the reference's Canvas rasterizer at build time with the pinned DotGothic16 subset, packs the static layers into one indexed PNG, and checks its own fisheye and vignette against both reference poster rasters. OxiPNG compresses the posters. The Lab 6 workflow rebuilds and compares the atlas, posters and font byte for byte.

WebGL2 samples the atlas with nearest-neighbour filtering and composites the parallax, lens, vignette and live effects in one fragment shader. The poster paints first and stays visible when WebGL2 is absent, the context is lost, or reduced motion is enabled. Harbour FM loads on click. The Vercel build consumes the checked-in assets with Node.

The Prolog source in `tools/lab6-policy/rules.pl` verifies the compiled default policy used by the Node API. The internal crew toggle and owner-managed rules continue to apply at runtime. The historical verifier stays in the server module.

Run `node tools/site/lab6-door.mjs` to refresh esbuild output and the asset version. The browser test creates fixture-only screenshots and a Chromium performance trace in `test-results/lab6`. Its 4× CPU slowdown, 60 ms latency and 4 Mbps down / 1 Mbps up trace measures main-thread animation callbacks. Use WebGL disjoint timer queries on a physical Android device for GPU time. The Redis integration tests exercise eligibility, one-time pass consumption, the attempt cap and aggregate activity in a separate disposable Redis database.

To regenerate checked-in art assets, use the toolchain and pinned source in the Lab 6 workflow:

```sh
cargo +1.85.1 run --locked --release --manifest-path tools/lab6-bake/Cargo.toml -- "$bake_dir" "$bake_dir/DotGothic16.ttf"
cp "$bake_dir"/atlas.{png,json} public/lab6/door/
cp "$bake_dir"/door-{wide,narrow}.png public/lab6/
cp "$bake_dir"/dotgothic16.woff2 public/lab6/fonts/
node tools/site/lab6-door.mjs
```

The self-hosted fonts come from Google Fonts' OFL source families DotGothic16, IBM Plex Sans, IBM Plex Mono and Space Grotesk. Their licenses are in `public/lab6/fonts`. The DotGothic16 subset uses `pyftsubset --text='麻雀館研究室會員六大順發福LAB 6' --flavor=woff2`. Plex Sans uses the regular width and weight instance. Space Grotesk uses weight 600. The UI fonts use `pyftsubset --unicodes='U+0020-007E,U+00A0-00FF,U+2010-2027' --flavor=woff2`.

## Kernel experiments

The rain baker uses one 32-bit mask per horizontal bin. Each set bit identifies one of the 28 reference drops. The door shader merges the two wraparound candidates and visits set bits only. The test compares rain hit counts across 720 reference ticks.

Run the experiments from the repository root:

```sh
rustup target add wasm32-unknown-unknown
node tools/lab6-kernel-lab/wasm.mjs
node tools/lab6-kernel-lab/rain.mjs
node tools/lab6-kernel-lab/gpu.mjs
```

Set `RUSTC` or `LAB6_CHROMIUM` to use a specific compiler or browser. Add `--software` to the GPU command to reproduce the SwiftShader comparison. The Wasm timings include input and output copies at each iteration. The GPU command compares the lookup-based fisheye on a baked reference frame and checks every output pixel. It reports device timestamps when each API exposes them, plus batch completion time. The timed workload is kernel dispatch on resident buffers. Both experimental backends are local tools.

## Deployment settings

Configure a complete Upstash REST credential pair for production using `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` or the Marketplace `KV_REST_API_URL` and `KV_REST_API_TOKEN` pair. Use the independent `RESEARCH_PREVIEW_KV_REST_API_URL` and `RESEARCH_PREVIEW_KV_REST_API_TOKEN` pair in preview. The Redis adapter retains TCP for local tests. The readiness check at `/api/stats?lab6Health=1` returns only a readiness boolean. Confirm the storage migration and the readiness check before moving production traffic.

Retain the existing gate secret and password to preserve full session signatures. Set the overview-code verifier through `RESEARCH_CODE_HASH`. Enter the full password on `/research`. The public `/6/research/` entry shows the login and membership options. A validated overview link fills its read-only access code and offers a reveal button. The browser removes the query from the address bar. Lab 6 activity consists of aggregate daily event counts expiring after 90 days. The owner creates and revokes 48-hour single-use invitations. Redis stores random invite IDs, keyed verifiers and expiry scores. The owner sees the code once for manual sharing. Invitations do not require an address. The crew pass flow sends mail through the existing Resend configuration and keeps only expiring keyed delivery and pass records. Existing eligibility rules still work until the owner next saves domain-only rules.
