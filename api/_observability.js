// js: I/O-bound Cloudflare proxy shared by the existing Vercel Hobby stats function.
import {connected, redis} from './_redis.js';

const GRAPHQL = 'https://api.cloudflare.com/client/v4/graphql';
const HEX32 = /^[0-9a-f]{32}$/i;
const brusselsDate = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Brussels'});
// ISO 3166-1 alpha-2 assignments (the IANA tzdb iso3166.tab list).
const countries = new Set(`AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ
BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR
CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU
ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ
LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ
MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF
PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI
SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR
TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/));

export function cloudflareConfig(env = process.env) {
  const {CF_ACCOUNT_ID: account, CF_WEB_ANALYTICS_SITE_TAG: site, CF_ANALYTICS_API_TOKEN: token} = env;
  return HEX32.test(account) && HEX32.test(site) && typeof token === 'string' && token.length >= 20
    ? {account, site, token} : null;
}

export function beaconToken(env = process.env) {
  const token = env.CF_WEB_ANALYTICS_TOKEN;
  if (!HEX32.test(token) || [env.CF_ANALYTICS_API_TOKEN, env.GRAFANA_METRICS_TOKEN]
    .some(secret => secret?.toLowerCase() === token.toLowerCase())) return null;
  return token.toLowerCase();
}

export const QUERY=`query($account:String!,$site:String!,$from:Date!,$to:Date!){viewer{accounts(filter:{accountTag:$account}){
days:rumPageloadEventsAdaptiveGroups(limit:31,filter:{siteTag:$site,date_geq:$from,date_leq:$to},orderBy:[date_ASC]){count sum{visits} dimensions{date}}
countries:rumPageloadEventsAdaptiveGroups(limit:5,filter:{siteTag:$site,date_geq:$from,date_leq:$to},orderBy:[count_DESC]){count dimensions{countryName}}
}}}`;

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function count(value) {
  const rounded = Math.round(Number(value));
  return Number.isSafeInteger(rounded) && rounded >= 0 ? rounded : 0;
}

function publicSummary(rows, {from, to}) {
  if (!validDay(from) || !validDay(to) || from > to ||
      !Array.isArray(rows?.days) || !Array.isArray(rows.countries)) return null;

  const days = rows.days.filter(row => validDay(row?.day) && row.day >= from && row.day <= to)
    .map(row => ({day: row.day, pageviews: count(row.pageviews), visits: count(row.visits)}));
  const top = rows.countries.filter(row => countries.has(row?.country))
    .map(row => ({country: row.country, pageviews: count(row.pageviews)}));
  const total = key => days.reduce((n, day) => n + day[key], 0);
  return {from, to, days, countries: top, pageviews: total('pageviews'), visits: total('visits')};
}

export function summarize(json, range) {
  const account = json?.data?.viewer?.accounts?.[0];
  if (json?.errors?.length || !Array.isArray(account?.days) || !Array.isArray(account.countries)) return null;
  return publicSummary({
    days: account.days.map(row => ({day: row?.dimensions?.date, pageviews: row?.count, visits: row?.sum?.visits})),
    countries: account.countries.map(row => ({country: row?.dimensions?.countryName, pageviews: row?.count}))
  }, range);
}

async function fetchSummary(config, range, request) {
  const response = await request(GRAPHQL, {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: {Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json'},
    body: JSON.stringify({query: QUERY, variables: {account: config.account, site: config.site, ...range}})
  });
  return response.ok ? summarize(await response.json(), range) : null;
}

export function createObservabilityHandler({env = process.env, request = fetch, cache = redis,
  isConnected = connected, now = () => new Date()} = {}) {
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (req.query.observability === 'beacon') {
      const token = beaconToken(env);
      return res.status(200).json(token ? {enabled: true, token} : {enabled: false});
    }

    const grafana = {enabled: (env.GRAFANA_METRICS_TOKEN?.length ?? 0) >= 32};
    const config = cloudflareConfig(env);
    if (!config) return res.status(200).json({cloudflare: {enabled: false}, grafana});

    const to = brusselsDate.format(now());
    const from = new Date(Date.parse(to) - 6 * 86400000).toISOString().slice(0, 10);
    const range = {from, to};
    const key = `obs:cf:v2:${config.account}:${config.site}:${to}`;
    let summary;
    if (isConnected()) {
      try { summary = publicSummary(JSON.parse(await cache(['GET', key])), range); }
      catch { /* A bad cache entry or unavailable Redis is a miss. */ }
    }
    if (!summary) {
      summary = await fetchSummary(config, range, request).catch(() => null);
      if (summary && isConnected()) {
        await cache(['SET', key, JSON.stringify(summary), 'EX', '600']).catch(() => {});
      }
    }
    const cloudflare = summary ? {enabled: true, ok: true, source: 'cloudflare-web-analytics', ...summary}
      : {enabled: true, ok: false};
    return res.status(200).json({cloudflare, grafana});
  };
}

export default createObservabilityHandler();
