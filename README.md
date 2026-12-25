# Corvus, from zero

One winter night, many rooms. Each subdomain is a room; `build.mjs` holds them all.

- `node build.mjs` writes `public/` and `vercel.json`
- `public/a/scene.js` draws the night, `app.js` holds the wifi test, the shell and the easter eggs
- Fonts: Jacquard 24 and Schibsted Grotesk, both SIL OFL

## LinkedIn on the CV

`api/linkedin.js` reads positions and education from LinkedIn's EU Member Data Portability API and caches them for 15 minutes. Set `LINKEDIN_TOKEN` (scope `r_dma_portability_self_serve`) in the Vercel project `corvus-zero`, then redeploy. Never commit the token.
