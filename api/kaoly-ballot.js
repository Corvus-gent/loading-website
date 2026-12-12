import {randomUUID,timingSafeEqual} from 'node:crypto';
import {connected,redis,pipeline} from './_redis.js';
import {comparisons} from '../kaoly/merch/mock/catalog.mjs';
import {preferenceProbability} from '../kaoly/merch/math.js';

const roles=new Set(['Tom','Gabe','team','guest']);
const choices=new Set(['A','B','N']);
const prefix='kaoly:ladder:v1:';
const cast=`
local old=redis.call('HGET',KEYS[1],ARGV[1])
if old then redis.call('HINCRBY',KEYS[2],old,-1) end
redis.call('HSET',KEYS[1],ARGV[1],ARGV[2])
redis.call('HINCRBY',KEYS[2],ARGV[2],1)
if ARGV[1]=='tom' then redis.call('HSET',KEYS[2],'tom',ARGV[2]) end
return 1`;
function verifiedTom(code){
  const secret=process.env.KAOLY_TOM_CODE;
  if(!secret || typeof code!=='string')return false;
  const a=Buffer.from(secret), b=Buffer.from(code);
  return a.length===b.length && timingSafeEqual(a,b);
}
function tally(test,raw){
  const [a,b,n,tom]=raw;
  const A=Number(a||0),B=Number(b||0),N=Number(n||0);
  let winner=null;
  if(A+B)winner=A>B?'A':B>A?'B':choices.has(tom)&&tom!=='N'?tom:test.lower;
  return {A,B,N,winner,p:preferenceProbability(A,B)};
}
const gates={ab2:['ab1'],ab2b:['ab2'],ab3:['ab1','ab2'],ab4:['ab1','ab2','ab3'],ab6:['ab5'],ab7:['ab5','ab6']};
export default async function handle(req,res){
  res.setHeader('Cache-Control','private, no-store');
  const id=req.query?.test;
  const test=comparisons.find(item=>item.id===id);
  if(!test)return res.status(400).json({error:'test'});
  if(!['GET','POST'].includes(req.method)){res.setHeader('Allow','GET, POST');return res.status(405).end()}
  if(!connected())return res.status(503).json({error:'storage'});
  const cookie=(req.headers.cookie||'').match(/(?:^|; *)kaoly_ballot=([0-9a-f-]{36})(?:;|$)/)?.[1];
  const session=cookie||randomUUID();
  if(!cookie)res.setHeader('Set-Cookie','kaoly_ballot='+session+'; Path=/api/kaoly-ballot; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict');
  try{
    if(req.method==='POST'){
      const origin=req.headers.origin;
      if(!origin || (new URL(origin).host!==req.headers.host && origin!=='https://kaoly.corvus.gent') || !/^application\/json\b/.test(req.headers['content-type']||''))return res.status(403).json({error:'origin'});
      const {role,choice,code}=req.body||{};
      if(!roles.has(role)||!choices.has(choice))return res.status(400).json({error:'ballot'});
      if(role==='Tom'&&!verifiedTom(code))return res.status(403).json({error:'tom-code'});
      const voter=role==='Tom'?'tom':'v:'+session;
      await redis(['EVAL',cast,2,prefix+id+':voters',prefix+id+':counts',voter,choice]);
    }
    const ids=[id,...(gates[id]||[])];
    const raw=await pipeline(ids.map(key=>['HMGET',prefix+key+':counts','A','B','N','tom']));
    const results=ids.map((key,i)=>tally(comparisons.find(t=>t.id===key),raw[i]));
    return res.status(200).json({...results[0],awaiting:ids.filter((_,i)=>i>0&&!results[i].winner)});
  }catch{return res.status(503).json({error:'storage'})}
}
