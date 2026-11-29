# Corvus uptime and Grafana

`https://stats.corvus.gent/uptime` is the canonical service health page. Old `/status` and `/service` bookmarks redirect there, preserving language queries. Snapshot notices link to the visitor map, all stats and uptime; automatic retries remain bounded.

The realm homepage shows visitors for the measured Brussels day and all-time opted-in soldiers. These are different populations, labelled separately. Missing measurements remain unknown.

## Connect an owned Grafana workspace

Grafana Play is a public demo, not an owned workspace. The hosted connection is not configured by this change.

1. Set a dedicated random `GRAFANA_METRICS_TOKEN` of at least 32 characters in Vercel and redeploy. Keep it private; do not reuse another application credential.
2. In your Grafana Cloud workspace, configure the Metrics Endpoint integration to scrape `https://corvus.gent/api/metrics`, with bearer authentication using that token. A five-minute interval matches the monitor cadence.
3. Import `public/observability/corvus-grafana.json` and select the integration's Prometheus datasource.
4. Check sample age and missing data before interpreting reachability. Configure an alert for absent or stale samples.

The exporter reads the cached `health:last` result only. It does not fan out fresh service checks on each scrape. It exposes allowlisted service names, reachability, durations and measurement timestamps, never response bodies, emails or credentials. Missing configuration returns 503; unauthorized callers get 401; skipped services are omitted.

The website's coverage denominator includes expected five-minute slots. Gaps are unknown, never healthy. Average latency is an average of available sampled bucket means, not request-weighted end-user latency. Grafana reachability percentages describe scrape observations, not an SLA or independently verified time-based uptime.

Official setup: https://grafana.com/docs/grafana-cloud/observe-and-act/monitor-infrastructure/integrations/metrics-endpoint-reference-setups/

## T04 · Which free observability stack (research, 29 Nov 2026)

Note: the task asked for `docs/observability.md`. This file already exists as `docs/OBSERVABILITY.md`; a second file differing only in case breaks checkouts on macOS, so the research lives here.

Today: PostHog EU (cookieless, consent-gated) + Redis + `api/stats.js`, plus the Grafana scrape above. Budget: €0.

| Option | Free tier (checked Nov 2026) | Fit for corvus.gent |
|---|---|---|
| Cloudflare Web Analytics | Free, no DNS change or proxy needed (JS beacon). No cookies or browser storage. Readable via the GraphQL Analytics API (`rumPageloadEventsAdaptiveGroups`). Data is sampled after ~7 days; about 6 months of history. | **Yes.** Independent second count next to PostHog, works on Vercel Hobby. |
| Vercel Web Analytics | Hobby: 50,000 events/month, 1-month reporting window, no custom events. Collection pauses after the limit. No public read API on Hobby. | No. Short window, hard cap, can't feed `/stats`. |
| Grafana Cloud Free | "Free forever", no card: 10k metric series, 50 GB logs, 50 GB traces, 14-day retention, 3 users, 100k synthetic API checks/month. | **Yes**, for uptime and alerting. Already wired through `/api/metrics` scrape. |
| Vercel Drains → Grafana Loki | Drains are **Pro/Enterprise only** ($0.50/GB). Not available on Hobby. | No, as long as the site is on Hobby. |
| AWS (CloudWatch, S3) | Accounts made after 15 Jul 2025 get a credit-based free plan (up to $200, closes after 6 months) that needs a card. Some always-free items remain (CloudWatch 10 custom metrics, 5 GB logs). | No. Nothing Grafana doesn't already cover, it costs money after 6 months, and it adds a card plus one more account. |

### Pick: Cloudflare Web Analytics + Grafana Cloud Free (keep PostHog)

- Cloudflare gives a cookieless second opinion on visits and page views. It can't be bought or capped by our host, and it is readable server-side for the `/stats` panel.
- Grafana Cloud Free keeps uptime and service health with alerting. The scrape endpoint already exists, so this only needs the account.
- Skip Vercel Analytics (it duplicates PostHog with a 1-month window), Drains/Loki (needs Pro) and AWS (adds a card and cost risk for no new signal).

### What the code does (PR `night/t04-observability`)

Everything is off when its env vars are missing. No keys are in the code.

| Env var (Vercel → Production) | Used for |
|---|---|
| `CF_WEB_ANALYTICS_TOKEN` | Public beacon site token (32 hex characters). When it is set, `js/cf-beacon.js` loads `static.cloudflareinsights.com/beacon.min.js`, only after the same consent check as PostHog and only on corvus.gent hosts. |
| `CF_ACCOUNT_ID`, `CF_WEB_ANALYTICS_SITE_TAG`, `CF_ANALYTICS_API_TOKEN` | Server-side GraphQL read of 7-day visits, page views and top countries. Cached 10 min in Redis. Shown in the "cloudflare web analytics" panel on `stats.corvus.gent`, which stays hidden otherwise. |
| `GRAFANA_METRICS_TOKEN` | Unchanged (see above). `/api/stats?observability=1` reports only whether it is set, never its value. |

Endpoints: `/api/stats?observability=1` (summary) and `/api/stats?observability=beacon` (public token or `{enabled:false}`). Tests: `npm run test:observability`.

Before turning the beacon on, add Cloudflare Web Analytics to `/privacy`. The privacy browser test also expects PostHog as the only third party; that test is mocked and unaffected while the var is unset.

Sources: [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) · [Cloudflare GraphQL datasets](https://developers.cloudflare.com/analytics/graphql-api/features/data-sets/) · [Grafana Cloud free tier](https://grafana.com/products/cloud/free-tier/) · [Grafana pricing](https://grafana.com/products/cloud/pricing/) · [Vercel Drains](https://vercel.com/docs/drains) · [Vercel Web Analytics limits](https://vercel.com/docs/analytics/limits-and-pricing) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [AWS free tier change, Jul 2025](https://aws.amazon.com/about-aws/whats-new/2025/07/aws-free-tier-credits-month-free-plan)
