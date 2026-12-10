import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import os from 'node:os';
import {encode as o200k} from 'gpt-tokenizer/encoding/o200k_base';
import {encode as cl100k} from 'gpt-tokenizer/encoding/cl100k_base';
import {createHandler} from '../../api/diogenes.js';
import {subjects, packQuestion} from '../../js/site/flyweight-crow.js';

const root = new URL('../../', import.meta.url);
const baselineCommit = '7882036d4c2d84cff832e92474bc2af85cc0ddb4';
const old = execFileSync('git',['show',baselineCommit + ':api/diogenes.js'],{cwd:root,encoding:'utf8'});
const absolute = old.replace(/from '(\.[^']+)'/g, (_,path) =>
  "from '" + new URL(path,new URL('api/diogenes.js',root)).href + "'");
const {createHandler: previous} = await import('data:text/javascript;base64,' + Buffer.from(absolute).toString('base64'));
const offline = {key:()=>'', ip:()=>'benchmark', limit:async()=>true};
const handlers = {previous:previous(offline), plain:createHandler(offline), crow:createHandler(offline)};
const expected = {
  S:/139 km\/(h|u)/, L:/(lane 1.*lane 2|rijstrook 1.*rijstrook 2)/i,
  T:/5[.,]75/, C:/curl -sN https:\/\/corvus\.gent\/middenstrook/, B:/96/, H:/Vercel.*Frankfurt/i,
};
const payload = content => ({persona:'diogenes',tier:'flyweight',messages:[{role:'user',content}]});
async function dispatch(handler,content) {
  const res={setHeader(){},status(s){this.code=s;return this;},json(body){this.body=body;return this;}};
  await handler({method:'POST',headers:{origin:'https://corvus.gent','content-type':'application/json'},body:payload(content)},res);
  assert.equal(res.code,200);return res.body;
}

const rows=[];
for(const [subject,en,nl] of subjects) for(const [language,question] of [['en',en],['nl',nl]]) {
  const code=packQuestion(question);
  const successful={};
  for(const [variant,handler] of Object.entries(handlers)) {
    const {reply}=await dispatch(handler,variant==='crow'?code:question);
    successful[variant]=expected[subject].test(reply);
  }
  assert(successful.plain && successful.crow);
  rows.push({subject,language,question,code,successful});
}
const controls=['What if the car slowed to 40 km/h?','Welke rijstrook is veilig bij regen?',
  'Translate “问 S” into English.','问 X','Hoeveel weegt deze auto?','What are two arguments for changing lanes?'];
for(const s of controls){
  assert.equal(packQuestion(s),s);
  assert.deepEqual(await dispatch(handlers.crow,s),await dispatch(handlers.previous,s));
}
const tokenCounts={};
for(const [name,encode] of Object.entries({o200k,cl100k})){
  const sum=f=>rows.reduce((n,r)=>n+encode(f(r)).length,0);
  tokenCounts[name]={plain_content:sum(r=>r.question),crow_content:sum(r=>r.code),
    plain_full_json:sum(r=>JSON.stringify(payload(r.question))),crow_full_json:sum(r=>JSON.stringify(payload(r.code)))};
}
const timings={previous:[],plain:[],crow:[]};
for(let round=0;round<61;round++){
  for(let offset=0;offset<3;offset++){
    const name=Object.keys(handlers)[(round+offset)%3];
    const start=performance.now();
    for(let i=0;i<20;i++)for(const r of rows)await dispatch(handlers[name],name==='crow'?packQuestion(r.question):r.question);
    if(round)timings[name].push((performance.now()-start)*1000/(20*rows.length));
  }
}
const latency={};
for(const [name,values] of Object.entries(timings)){
  values.sort((a,b)=>a-b);
  latency[name]={median_us:values[29],p95_batch_mean_us:values[56],correct:rows.filter(r=>r.successful[name]).length};
}
const bytes=r=>Buffer.byteLength(JSON.stringify(payload(r)));
const transportSaved=rows.reduce((s,r)=>s+bytes(r.question)-bytes(r.code),0);
const dictionaryBytes=(await readFile(new URL('js/site/flyweight-crow.js',root))).length;
const report={baselineCommit,sample:'12 registered single-turn questions (6 subjects × EN/NL); 6 unsupported controls. Synthetic, offline, zero model calls in all arms.',
  methodology:'Same endpoint harness, no network/Redis/provider; 60 rotating batches per arm after warmup, 240 calls per batch. p95 describes batch means. Plain uses the new dispatcher with ordinary text.',
  environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model,tokenizer:'gpt-tokenizer@3.4.0'},
  tokenCounts,model_tokens_billed_all_arms:0,model_decoder_prompt_tokens:0,
  leverage:{subjects:6,language_variants:2,unsupported_preserved:controls.length,
    saved_request_bytes_across_suite:transportSaved,client_codebook_bytes_uncompressed:dictionaryBytes,
    raw_byte_break_even_questions:Math.ceil(dictionaryBytes/(transportSaved/rows.length))},
  handler:latency,rows,controls};
await writeFile(new URL('public/middenstrook-crow-benchmark.json',root),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({tokenCounts,leverage:report.leverage,latency},null,2));
