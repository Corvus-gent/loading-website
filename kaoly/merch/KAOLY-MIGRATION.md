# Merch on Kaoly 1.2

The public store is a static Vercel storefront with Node functions and Redis. There is no payment step. Prices are null and checkout is disabled in the product configuration. Native HTML and enhanced forms reserve an item and redirect to the localized receipt.

## Build

Run `npm ci`, set `KAOLY_WHEEL` to the official local `kaoly-1.2.0-py3-none-any.whl`, then run `npm run build`. The build installs the digest-pinned wheel into a local build cache and compiles each entry to a fresh temporary Python module. It needs Python 3.9+ with pip. For CI and Vercel, configure the private HTTPS download as the secret `KAOLY_WHEEL_URL`. Its distribution endpoint is pending. The wheel is excluded from Git and public site assets.

## Runtime inventory

| Entry or module | Caller and execution | Migration |
|---|---|---|
| `asset_pack.kao` | Production design and shop builds, offline studio and fitting builds | Serializes and fingerprints KAP1 asset windows. The native Node image tools pass their prepared binary buffers to the same writer. |
| `design_pages.kao`, `library.kao` | Production build via `tools/site/pack-kaoly-merch.mjs` | Asset discovery, page composition, index windows and downloadable files. Node drives esbuild for browser modules. |
| `storefront.kao` | Same production build, and standalone storefront entry | Compiles both languages, collection, product/reservation forms and receipts. No Python on a shop request. |
| `mesh.kao`, `print_objects.kao` | Studio and fitting generators, printable object CLI | Build-time garment meshes, printable model and proof generation. CAD uses the calling Python environment’s NumPy and Pillow. |
| `shop/{storefront,product-preview,art,shop}.js`, merch lab, math and prints, design library/email, vote and studio JS | Static pages in the browser | DOM, native form enhancement, clipboard/files, GPU, gesture state and interactive calculations use browser APIs. Shared probability code also runs in the ballot function. |
| `api/kaoly-merch.js`, `api/kaoly-ballot.js`, `api/_redis.js` | Vercel Node handlers, shared Redis client | HTTP/CORS, storage and request validation still use the deployed Node runtime. Lua runs atomically inside Redis for stock, deduplication and votes. An alternative Python HTTP deployment has not been validated. |
| `middleware.js` | Vercel routing before static files and APIs | Edge routing uses Vercel functions. |
| `object_pages.kao`, `studio_pages.kao`, `fitting_pages.kao` | `node tools/kaoly/object-pages.mjs` and `node tools/kaoly/studio-pages.mjs` | Generate the printable-object catalogue, 40 studio variants and eight fitting-room pages in French and English. The variant pages read their image keys from the studio pack. Node supplies the WebP atlases and esbuild’s browser bundle. |
| `review_pages.kao` | `node tools/kaoly/pages.mjs` and `node tools/kaoly/print.mjs` | Generates the ladder, review sheets and A/B ballots. One filename rule supplies the HTML and A4 print jobs. Playwright prints each file. |
| `render.mjs`, `studio-pack.mjs`, `mock/catalog.mjs` and the remaining Node adapters | Offline rendering and shared catalog | Sharp handles image codecs and compositing. Pixel calculations and catalog assembly still use JavaScript. |

## Verification

The local release check compares 166 HTML and packaged outputs to a clean baseline build at `b3db228f`. Tests exercise the storefront on 360 and 1280 px, 3D interaction and fallback, email drafts, downloads and the binary windows. Both offline garment meshes and the lighter fitting mesh match their previous binary outputs. STL, previews and the uncompressed 3MF entries match the Python reference with identical dependencies. ZIP timestamps may differ.

Before the shared-link correction, all 181 compared offline HTML, WebP and binary files matched the reference build byte for byte. The two fitting-room landing pages now follow the selected edition’s actual link on short and long URLs. The other 179 outputs still match. All 62 A4 files matched after excluding the PDF creation and modification timestamps. The CI basic job regenerates the offline pages when merch sources change and validates their pack references and JavaScript size.

For API fixtures, point `KAOLY_TEST_REDIS_URL` at an empty disposable loopback Redis database and run `node tests/kaoly-reservations.mjs`. For the browser form test use a separate empty database and run `node tests/kaoly-store-browser.mjs` after the build with Playwright Chromium installed. Both exercise the real handler with synthetic records. No live payment or reservation is required.

## Own repository metric

Run `python3 tools/kaoly/source-bytes.py b3db228f HEAD`. It counts committed file bytes for the merch frontend, handwritten HTML/CSS and application JSON, dedicated generators, APIs, shared Redis adapter and the shared middleware file in full. It excludes dependencies, generated routes, media, docs, tests and measurement scripts. The remainder of the Corvus monorepo is outside the scope of this metric.
