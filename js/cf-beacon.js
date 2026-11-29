// js: browser loader that checks analytics preferences and inserts the beacon into the DOM.
// Cloudflare Web Analytics beacon: cookieless, no storage. Loaded only after the
// same consent check as PostHog, and only when the server has a beacon token set.
import {analyticsAllowed} from '/js/analytics-consent.js';
let loaded=false;
export async function load(){
  if(loaded||!analyticsAllowed()||!['corvus.gent','www.corvus.gent','stats.corvus.gent'].includes(location.hostname))return false;
  const r=await fetch('/api/stats?observability=beacon',{credentials:'omit',signal:AbortSignal.timeout(3000)}).catch(()=>null);
  const cfg=r?.ok?await r.json().catch(()=>null):null;
  if(!cfg?.enabled||!/^[0-9a-f]{32}$/.test(cfg.token||'')||!analyticsAllowed()||loaded)return false;
  loaded=true;
  const s=document.createElement('script');
  s.type='module';s.src='https://static.cloudflareinsights.com/beacon.min.js';
  s.referrerPolicy='no-referrer';
  s.setAttribute('data-cf-beacon',JSON.stringify({token:cfg.token,spa:false}));
  document.body.appendChild(s);
  return true;
}
