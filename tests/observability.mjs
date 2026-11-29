// T04: Cloudflare Web Analytics stays off without env vars and never leaks tokens.
import assert from 'node:assert/strict';
import {cloudflareConfig,beaconToken,summarize,createObservabilityHandler} from '../api/_observability.js';

const A='a'.repeat(32),S='b'.repeat(32),SECRET='cf-test-only-not-a-real-token-xyz';
const full={CF_ACCOUNT_ID:A,CF_WEB_ANALYTICS_SITE_TAG:S,CF_ANALYTICS_API_TOKEN:SECRET,CF_WEB_ANALYTICS_TOKEN:'c'.repeat(32)};
const res=()=>{const r={headers:{},code:0,body:null,setHeader(k,v){r.headers[k]=v;},status(c){r.code=c;return r;},json(b){r.body=b;return r;}};return r;};
const run=async(h,query)=>{const r=res();await h({query,headers:{}},r);return r;};
const noCache={cache:async()=>null,isConnected:()=>false};

assert.equal(cloudflareConfig({}),null);
assert.equal(cloudflareConfig({...full,CF_ACCOUNT_ID:'nope'}),null);
assert.equal(beaconToken({}),null);
assert.equal(beaconToken({CF_WEB_ANALYTICS_TOKEN:'<script>'}),null);
assert.deepEqual(cloudflareConfig(full),{account:A,site:S,token:SECRET});

let called=0;
const off=createObservabilityHandler({env:{},request:async()=>{called++;},...noCache});
let r=await run(off,{observability:'1'});
assert.equal(r.code,200);assert.deepEqual(r.body,{cloudflare:{enabled:false},grafana:{enabled:false}});assert.equal(called,0);
r=await run(off,{observability:'beacon'});assert.deepEqual(r.body,{enabled:false});

const rows={data:{viewer:{accounts:[{days:[{count:5,sum:{visits:3},dimensions:{date:'2026-11-28'}},{count:'x',sum:{visits:-1},dimensions:{date:'bad'}}],countries:[{count:4,dimensions:{countryName:'BE'}},{count:1,dimensions:{countryName:'<b>'}}]}]}}};
assert.deepEqual(summarize(rows,{from:'f',to:'t'}),{from:'f',to:'t',days:[{day:'2026-11-28',pageviews:5,visits:3}],countries:[{country:'BE',pageviews:4}],pageviews:5,visits:3});
assert.equal(summarize({errors:[{message:'x'}],data:null},{}),null);

let sent;
const on=createObservabilityHandler({env:{...full,GRAFANA_METRICS_TOKEN:'g'.repeat(32)},request:async(url,opt)=>{sent={url,opt};return {ok:true,json:async()=>rows};},...noCache,now:()=>new Date('2026-11-29T01:00:00Z')});
r=await run(on,{observability:'1'});
assert.equal(sent.url,'https://api.cloudflare.com/client/v4/graphql');
assert.equal(sent.opt.headers.Authorization,'Bearer '+SECRET);
const vars=JSON.parse(sent.opt.body).variables;assert.deepEqual(vars,{account:A,site:S,from:'2026-11-23',to:'2026-11-29'});
assert.equal(r.body.cloudflare.ok,true);assert.equal(r.body.cloudflare.visits,3);assert.equal(r.body.grafana.enabled,true);
assert.ok(!JSON.stringify(r.body).includes(SECRET));
r=await run(on,{observability:'beacon'});assert.deepEqual(r.body,{enabled:true,token:'c'.repeat(32)});

const failing=createObservabilityHandler({env:full,request:async()=>{throw new Error('down');},...noCache});
r=await run(failing,{observability:'1'});assert.equal(r.code,200);assert.deepEqual(r.body.cloudflare,{enabled:true,ok:false});

console.log('observability: ok');
