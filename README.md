# Corvus, from zero

One winter night, many rooms. Each subdomain is a room; `build.mjs` holds them all.

- `node build.mjs` writes `public/` and `vercel.json`
- `public/a/scene.js` draws the night, `app.js` holds the wifi test, the shell and the easter eggs
- Fonts: Jacquard 24 and Schibsted Grotesk, both SIL OFL

## LinkedIn on the CV

`api/linkedin.js` in the main corvus.gent repo reads positions and education from LinkedIn's EU Member Data Portability API and caches them for 15 minutes. Set `LINKEDIN_TOKEN` (scope `r_dma_portability_self_serve`) in the Vercel project `loading-website`, then redeploy. Never commit the token.

## Publishing

This branch feeds the subdomains. `node build.mjs corvus <path to the main checkout>` copies the same rooms to `public/night/` for corvus.gent.
