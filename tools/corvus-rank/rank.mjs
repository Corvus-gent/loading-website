import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const rules=JSON.parse(readFileSync(new URL("./criteria.json",import.meta.url)));
export function assess(input){
  if(!input.app || !input.date || !input.scope || !input.evidence)throw Error("Missing assessment metadata");
  const controls=rules.map(([id,title,criterion])=>{
    const e=input.evidence[id] ?? {state:"unmeasured",detail:""};
    if(!["pass","fail","partial","unmeasured"].includes(e.state) || (e.state!=="unmeasured" && !e.detail?.trim()))throw Error("Invalid evidence for "+id);
    return {id,title,criterion,...e};
  });
  for(const id of Object.keys(input.evidence))if(!controls.some(c=>c.id===id))throw Error("Unknown control "+id);
  const passed=controls.filter(c=>c.state==="pass").length;
  return {app:input.app,date:input.date,scope:input.scope,links:input.links||{},points:100*passed/controls.length,passed,total:controls.length,controls};
}
export function asText(r){
  return [r.app+" — CORVUS RANKING",r.scope,r.date,r.points+"/100 verified points · "+r.passed+"/"+r.total+" controls passed",
    ...r.controls.map(c=>[c.state.toUpperCase()+" | "+c.title,c.criterion,c.detail].filter(Boolean).join("\n")),
    ...Object.entries(r.links).map(([label,url])=>label+": "+url)].join("\n\n")+"\n";
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const r=assess(JSON.parse(readFileSync(process.argv[2],"utf8")));
  process.stdout.write(process.argv.includes("--json")?JSON.stringify(r,null,2)+"\n":asText(r));
}
