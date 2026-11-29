import fs from 'node:fs';import crypto from 'node:crypto';import sharp from 'sharp';import{redis,pipeline}from'./_redis.js';
import { readRecord, writeRecord } from './_week-store.js';
const seed=JSON.parse(fs.readFileSync(new URL('../build/seed.json',import.meta.url),'utf8'));
const latest='stats:build:latest';
export function validSnapshot(s){return s?.version===1&&Number.isSafeInteger(s.total)&&s.total>=0&&Number.isFinite(Date.parse(s.updated))&&Array.isArray(s.commits)&&s.commits.length<20000&&s.commits.every(c=>/^[a-f0-9]{40}$/.test(c.sha)&&Number.isFinite(Date.parse(c.date))&&[c.added,c.removed].every(n=>Number.isSafeInteger(n)&&n>=0)&&Array.isArray(c.files)&&c.files.length<30000&&c.files.every(f=>typeof f==='string'))&&Array.isArray(s.history)&&s.history.length===s.commits.length&&s.history.every(h=>Number.isSafeInteger(h.lines)&&h.lines>=0&&Number.isFinite(Date.parse(h.date)));}
function authorized(req){const expected=process.env.BUILD_INGEST_TOKEN||'',given=String(req.headers.authorization||'').replace(/^Bearer /,'');return expected.length>=32&&Buffer.byteLength(given)===Buffer.byteLength(expected)&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(expected));}
export async function publish(s,{store=redis,batch=pipeline}={}) {
 if(!validSnapshot(s))throw Error('invalid snapshot');
 const hour=d=>new Date(d).toISOString().slice(0,13).replace('T','-'),buckets=new Map();
 for(const h of s.history)buckets.set(hour(h.date),{updated:h.date,lines:h.lines,kind:'git-backfill'});
 const entries=[...buckets],deployments=s.deployments||[];
 // Re-publishing unchanged Git history used to issue hundreds of failed NX
 // writes on every heartbeat. Read the existing indexes once, then write only
 // missing records. NX still protects concurrent publishers and webhook data.
 const commands=[];
 for(let i=0;i<entries.length;i+=200){
  const chunk=entries.slice(i,i+200),existing=await store(['MGET',...chunk.map(([h])=>'stats:build:'+h)]);
  chunk.forEach(([h,v],j)=>{if(!existing[j])commands.push(['SET','stats:build:'+h,JSON.stringify(v),'NX']);});
 }
 if(deployments.length){
  const known=new Set(await store(['HKEYS','stats:build:deployments']));
  for(const d of deployments)if(!known.has(d.id))commands.push(['HSETNX','stats:build:deployments',d.id,JSON.stringify(d)]);
 }
 commands.push(['SET','stats:build:'+hour(s.updated),JSON.stringify({updated:s.updated,lines:s.total,commits:s.commits.length,prs:s.prs?.length??null,deploys:s.deployments?.length??null,kind:'snapshot'})]);
 for(let i=0;i<commands.length;i+=100)await batch(commands.slice(i,i+100));
 await store(['EVAL',"local old=redis.call('GET',KEYS[1]);if old and cjson.decode(old).updated>ARGV[2] then return 0 end;redis.call('SET',KEYS[1],ARGV[1]);return 1",1,latest,JSON.stringify(s),s.updated]);
}
// The existing recap Blob store keeps verified GitHub snapshots available when Redis is offline.
const blobKey = 'public-build-ledger';
export async function persistSnapshot(snapshot, {
  publishRedis = publish, blobEnabled = Boolean(process.env.WEEK_BLOB_READ_WRITE_TOKEN),
  load = readRecord, save = writeRecord,
} = {}) {
  try {
    await publishRedis(snapshot);
    return;
  } catch (error) {
    if (!blobEnabled || !validSnapshot(snapshot)) throw error;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, etag } = await load(blobKey);
    if (data && data.updated >= snapshot.updated) return;
    if (await save(blobKey, snapshot, etag)) return;
  }
  throw Error('Snapshot changed during publish');
}

async function redisSnapshot() {
  let timer;
  try {
    const [raw, events] = await Promise.race([
      pipeline([['GET', latest], ['HVALS', 'stats:build:deployments']]),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('timeout')), 1600); }),
    ]);
    return { saved: JSON.parse(raw), events: (events || []).map(row => JSON.parse(row)) };
  } finally {
    clearTimeout(timer);
  }
}
export async function read() {
  const [redisData, blob] = await Promise.all([
    redisSnapshot().catch(() => null),
    process.env.WEEK_BLOB_READ_WRITE_TOKEN ? readRecord(blobKey, { forUpdate: false }).catch(() => null) : null,
  ]);
  const data = [redisData?.saved, blob?.data].reduce((best, row) => row?.updated > best.updated ? row : best, seed);
  const deployments = [...new Map([...(data.deployments || []), ...(redisData?.events || [])].map(d => [d.id, d])).values()];
  return { ...data, deployments };
}
export default async function handler(req,res){
 if(req.query.tick==='1'){res.setHeader('Cache-Control','no-store');const cron=process.env.CRON_SECRET;if(!authorized(req)&&(!cron||req.headers.authorization!=='Bearer '+cron))return res.status(401).json({error:'unauthorized'});try{return res.status(200).json(await heartbeat());}catch{return res.status(503).json({error:'snapshot heartbeat unavailable'});}}
 if(req.method==='POST'){res.setHeader('Cache-Control','no-store');if(!authorized(req))return res.status(401).json({error:'unauthorized'});try{const s=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!validSnapshot(s))return res.status(400).json({error:'invalid snapshot'});await persistSnapshot(s);return res.status(200).json({ok:true});}catch{return res.status(503).json({error:'snapshot not saved; retry'});}}
 if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD, POST');return res.status(405).end();}
 const data=await read();res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=3600');
 if(req.query.shipping==='1'){
  if(data.config?.ref!=='main'||!Array.isArray(data.ripples)){
   res.setHeader('Cache-Control','no-store');
   return res.status(503).json({error:'waiting for the public main branch snapshot'});
  }
  const { shippingCard } = await import('../build/shipping-card.mjs');
  res.setHeader('Content-Type','image/png');
  return res.status(200).send(await sharp(Buffer.from(shippingCard(data))).png().toBuffer());
 }
 if(req.query.image==='1'){const added=data.commits.filter(c=>Date.parse(c.date)>Date.parse(data.updated)-86400000).reduce((n,c)=>n+c.added,0);const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="black"/><rect x="30" y="30" width="1140" height="570" fill="none" stroke="#ffd76a"/><text x="600" y="120" fill="#ffd76a" text-anchor="middle" font-family="serif" font-size="30" letter-spacing="10">CORVUS</text><text x="600" y="235" fill="#e0e0e0" text-anchor="middle" font-family="serif" font-size="65">ONE MAN. ONE ARMY.</text><text x="600" y="380" fill="#ffd76a" text-anchor="middle" font-family="serif" font-size="106">${data.total.toLocaleString('en-US')} lines</text><text x="600" y="455" fill="#e0e0e0" text-anchor="middle" font-family="serif" font-size="35">+${added.toLocaleString('en-US')} source lines added in 24h</text><text x="600" y="550" fill="#ffd76a" text-anchor="middle" font-family="serif" font-size="25">corvus.gent/build</text></svg>`;res.setHeader('Content-Type','image/png');return res.status(200).send(await sharp(Buffer.from(svg)).png().toBuffer());}
 return res.status(200).json({...data,stale:Date.now()-Date.parse(data.updated)>75*60000});
}

export async function deploymentWebhook(request){
 const secret=process.env.BUILD_VERCEL_WEBHOOK_SECRET;if(!secret)return Response.json({error:'not configured'},{status:503});
 const raw=Buffer.from(await request.arrayBuffer());if(raw.length>128000)return Response.json({error:'size'},{status:413});
 const expected=crypto.createHmac('sha1',secret).update(raw).digest('hex'),given=request.headers.get('x-vercel-signature')||'';
 if(!/^[a-f0-9]{40}$/.test(given)||!crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(given)))return Response.json({error:'signature'},{status:401});
 let e;try{e=JSON.parse(raw);}catch{return Response.json({error:'payload'},{status:400});}
 if(e.type!=='deployment.succeeded'||e.payload?.project?.id!=='prj_lMs6LG5fIdeSfIfD0XupJyfEijOb')return Response.json({ok:true,ignored:true});
 const id=e.payload.deployment?.id,date=new Date(e.createdAt).toISOString();if(typeof id!=='string'||!id.startsWith('dpl_'))return Response.json({error:'payload'},{status:400});
 try{await redis(['HSETNX','stats:build:deployments',id,JSON.stringify({id,date,target:e.payload.target||'preview'})]);return Response.json({ok:true});}catch{return Response.json({error:'retry'},{status:503});}
}
async function heartbeat(){const data=await read();let fresh=false;try{const r=await fetch('https://api.github.com/repos/'+data.config.repo+'/commits/'+encodeURIComponent(data.config.ref),{headers:{Accept:'application/vnd.github+json',...(process.env.GITHUB_TOKEN?{Authorization:'Bearer '+process.env.GITHUB_TOKEN}:{})},signal:AbortSignal.timeout(7000)});if(r.ok)fresh=(await r.json()).sha===data.sha;}catch{}
 const next={...data,updated:fresh?new Date().toISOString():data.updated,warnings:fresh?(data.warnings||[]):[...(data.warnings||[]).filter(w=>!w.startsWith('source refresh')),'source refresh pending; showing last verified Git snapshot']};
 await publish(next);const hour=new Date().toISOString().slice(0,13).replace('T','-');await redis(['SET','stats:build:'+hour,JSON.stringify({updated:new Date().toISOString(),sourceUpdated:next.updated,lines:next.total,commits:next.commits.length,prs:next.prs?.length??null,deploys:next.deployments?.length??null,kind:'hourly',fresh})]);return {ok:true,sourceFresh:fresh};}
