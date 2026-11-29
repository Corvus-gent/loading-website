// Cloudflare Web Analytics (cookieless RUM) read via the GraphQL Analytics API.
// Everything is off unless the env vars are set. No token ever reaches the browser
// except the public beacon site token, which Cloudflare designs to be public.
import {redis,connected} from './_redis.js';

const GRAPHQL='https://api.cloudflare.com/client/v4/graphql';
const HEX32=/^[0-9a-f]{32}$/i;
const tzDay=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Brussels'}).format(d);

export function cloudflareConfig(env=process.env){
 const account=env.CF_ACCOUNT_ID,site=env.CF_WEB_ANALYTICS_SITE_TAG,token=env.CF_ANALYTICS_API_TOKEN;
 return HEX32.test(account||'')&&HEX32.test(site||'')&&typeof token==='string'&&token.length>=20?{account,site,token}:null;
}
export function beaconToken(env=process.env){
 const t=env.CF_WEB_ANALYTICS_TOKEN;return HEX32.test(t||'')?t.toLowerCase():null;
}

export const QUERY=`query($account:String!,$site:String!,$from:Date!,$to:Date!){viewer{accounts(filter:{accountTag:$account}){
days:rumPageloadEventsAdaptiveGroups(limit:31,filter:{siteTag:$site,date_geq:$from,date_leq:$to},orderBy:[date_ASC]){count sum{visits} dimensions{date}}
countries:rumPageloadEventsAdaptiveGroups(limit:5,filter:{siteTag:$site,date_geq:$from,date_leq:$to},orderBy:[count_DESC]){count dimensions{countryName}}
}}}`;

const int=v=>Number.isFinite(Number(v))&&Number(v)>=0?Math.round(Number(v)):0;
// Shape provider output into a small allowlisted summary; never pass raw rows through.
export function summarize(json,{from,to}){
 const acct=json?.data?.viewer?.accounts?.[0];
 if(!acct||json?.errors?.length)return null;
 const days=(acct.days||[]).filter(r=>/^\d{4}-\d{2}-\d{2}$/.test(r?.dimensions?.date||'')).map(r=>({day:r.dimensions.date,pageviews:int(r.count),visits:int(r.sum?.visits)}));
 const countries=(acct.countries||[]).filter(r=>/^[A-Z]{2}$/.test(r?.dimensions?.countryName||'')).map(r=>({country:r.dimensions.countryName,pageviews:int(r.count)}));
 const total=k=>days.reduce((n,d)=>n+d[k],0);
 return {from,to,days,countries,pageviews:total('pageviews'),visits:total('visits')};
}

export async function cloudflareSummary({env=process.env,request=fetch,now=new Date()}={}){
 const cfg=cloudflareConfig(env);if(!cfg)return {enabled:false};
 const to=tzDay(now),from=tzDay(new Date(now.getTime()-6*86400000));
 const r=await request(GRAPHQL,{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},body:JSON.stringify({query:QUERY,variables:{account:cfg.account,site:cfg.site,from,to}})});
 if(!r.ok)return {enabled:true,ok:false};
 const s=summarize(await r.json(),{from,to});
 return s?{enabled:true,ok:true,source:'cloudflare-web-analytics',...s}:{enabled:true,ok:false};
}

export function createObservabilityHandler({env=process.env,request=fetch,cache=redis,isConnected=connected,now=()=>new Date()}={}){
 return async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.query.observability==='beacon'){
   res.setHeader('Cache-Control','public, max-age=300');
   const token=beaconToken(env);return res.status(200).json(token?{enabled:true,token}:{enabled:false});
  }
  const grafana=typeof env.GRAFANA_METRICS_TOKEN==='string'&&env.GRAFANA_METRICS_TOKEN.length>=32;
  if(!cloudflareConfig(env)){res.setHeader('Cache-Control','public, max-age=300');return res.status(200).json({cloudflare:{enabled:false},grafana:{enabled:grafana}});}
  res.setHeader('Cache-Control','public, max-age=300');
  const key='obs:cf:v1:'+tzDay(now());
  try{
   if(isConnected()){const hit=await cache(['GET',key]);if(hit)return res.status(200).json({cloudflare:JSON.parse(hit),grafana:{enabled:grafana}});}
   const cloudflare=await cloudflareSummary({env,request,now:now()});
   if(cloudflare.ok&&isConnected())await cache(['SET',key,JSON.stringify(cloudflare),'EX','600']).catch(()=>{});
   return res.status(200).json({cloudflare,grafana:{enabled:grafana}});
  }catch{return res.status(200).json({cloudflare:{enabled:true,ok:false},grafana:{enabled:grafana}});}
 };
}
export default createObservabilityHandler();
