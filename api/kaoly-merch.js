import {createHash,randomUUID} from 'node:crypto';
import config from '../kaoly/merch/shop/config.json' with {type:'json'};
import {redis} from './_redis.js';

const products=config.products.filter(p=>config.flags[p.id]!==false);
const digest=s=>createHash('sha256').update(s).digest('hex');
const tally='kaoly:drop1:counts';
const field=(p)=>'used:'+p.id;
const script=`
local assigned='collection'
if ARGV[12] ~= 'collection' then
  assigned=redis.call('HGET',KEYS[1],'variant')
  if not assigned then
    assigned=ARGV[1]
    redis.call('HSET',KEYS[1],'variant',assigned)
    redis.call('EXPIRE',KEYS[1],2592000)
    redis.call('HINCRBY',KEYS[2],assigned..':views',1)
  end
end
if ARGV[2]=='view' then return {200,'view'} end
local prior=redis.call('GET',KEYS[3])
if prior then
  if prior ~= '1' and prior ~= ARGV[11] then return {409,'already-requested'} end
  return {200,'received'}
end
local used=tonumber(redis.call('HGET',KEYS[2],ARGV[3]) or '0')
if ARGV[4]~='' and used>=tonumber(ARGV[4]) then return {409,'sold-out'} end
redis.call('HINCRBY',KEYS[2],ARGV[3],1)
redis.call('HSET',KEYS[4],'product',ARGV[5],'name',ARGV[6],'email',ARGV[7],'size',ARGV[8],'pickup',ARGV[9],'variant',assigned,'created',ARGV[10])
redis.call('EXPIRE',KEYS[4],7776000)
redis.call('SET',KEYS[3],ARGV[11],'EX',7776000)
if assigned~='collection' and ARGV[5]=='tee' and redis.call('HSETNX',KEYS[1],'converted','1')==1 then redis.call('HINCRBY',KEYS[2],assigned..':reservations',1) end
return {201,'received'}
`;
const rate=`local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],600) end;return n`;
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  const origin=req.headers.origin;
  let sameOrigin=false;
  try{sameOrigin=origin&&new URL(origin).host===req.headers.host}catch{}
  const collectionOrigin=origin==='https://kaoly.corvus.gent';
  if(origin&&!sameOrigin&&!collectionOrigin&&!config.allowedOrigins.includes(origin))return res.status(403).json({error:'origin'});
  if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin')}
  if(req.method==='OPTIONS'){
    res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');return res.status(204).end();
  }
  try{
    if(req.method==='GET'){
      const fields=[...products.map(field),'A:views','A:reservations','B:views','B:reservations'];
      const counts=await redis(['HMGET',tally,...fields]),c=Object.fromEntries(fields.map((f,i)=>[f,Number(counts[i]||0)]));
      return res.status(200).json({stock:Object.fromEntries(products.map(p=>[p.id,p.stock==null?null:Math.max(0,p.stock-c[field(p)])])),...Object.fromEntries(['A','B'].map(v=>[v,{views:c[v+':views'],reservations:c[v+':reservations']}]))});
    }
    if(req.method!=='POST'){res.setHeader('Allow','GET,POST,OPTIONS');return res.status(405).end()}
    const type=req.headers['content-type']?.split(';')[0];
    const nativeForm=type==='application/x-www-form-urlencoded';
    if(nativeForm&&!sameOrigin&&!collectionOrigin)return res.status(403).end();
    if(!nativeForm&&type!=='application/json')return res.status(415).end();
    if(nativeForm){
      const values=typeof req.body==='string'?Object.fromEntries(new URLSearchParams(req.body)):req.body;
      const language=values?.language==='en'?'en':'fr';
      if(!values||values.consent!=='yes')return res.status(400).end();
      req.body={...values,surface:'collection',event:'reserve',visitor:randomUUID(),variant:'A'};
      res.setHeader('Content-Language',language);
    }
    let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body}catch{}
    if(!b||!['view','reserve'].includes(b.event)||!['A','B'].includes(b.variant)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.visitor))return res.status(400).json({error:'event'});
    const reserve=b.event==='reserve',p=products.find(p=>p.id===b.product),name=typeof b.name==='string'?b.name.trim():'',email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
    if(reserve&&(b.surface==='collection'&&b.consent!=='yes'||!p||!name||name.length>100||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!['paris','eu'].includes(b.pickup)||(p.sizes.length&&!p.sizes.includes(b.size))))return res.status(400).json({error:'details'});
    const ip=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
    if(Number(await redis(['EVAL',rate,1,'kaoly:rate:'+b.event+':'+digest(ip)]))>(reserve?12:180))return res.status(429).json({error:'rate-limit'});
    const id=randomUUID();
    const [status,reason]=await redis(['EVAL',script,4,'kaoly:visitor:'+digest(b.visitor),tally,'kaoly:dedup:'+digest(email+'|'+p?.id),'kaoly:res:'+id,b.variant,b.event,p?field(p):'',p?.stock??'',p?.id||'',name,email,p?.sizes.length?b.size:'',b.pickup||'',new Date().toISOString(),digest(JSON.stringify([b.size||'',b.pickup||''])),b.surface==='collection'?'collection':'legacy']);
    if(nativeForm){
      const en=b.language==='en';
      const root='/merch/shop/';
      const page=root+(en?'en.html':'');
      if(Number(status)<300)return res.redirect(303,root+(en?'received-en.html':'recu.html'));
      const message=reason==='already-requested'
        ?(en?'A request already exists for this item with different details.':'Une demande existe déjà pour cette pièce avec d’autres détails.')
        :(en?'This item is sold out.':'Cette pièce est épuisée.');
      return res.status(Number(status)).send('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>'+message+'</p><a href="'+page+'">'+(en?'Back to shop':'Retour à la boutique')+'</a>');
    }
    return res.status(Number(status)).json(Number(status)===409?{error:reason}:{received:true});
  }catch{return res.status(503).json({error:'storage-unavailable'})}
}
