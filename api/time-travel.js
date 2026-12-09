import {redis} from './_redis.js';
// Reviewed public HTML only. Approve a path again for each immutable revision.
const approved = {
  '26de252a1ccbd163de6ac284d7df5fec2271fa06':{
    paths:['/middenstrook'], host:'loading-website-puu2b17gr-corvus11.vercel.app', created:1796817875336
  }
};
const cutoff = Date.parse('2026-12-09T00:00:00+01:00');
const denied = /^\/(?:people|pidgy|admin|week|recap|api|6|the6cube|cv|project-cto|data)(?:\/|$)/i;
const lost='<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>This moment is lost</title><body style="background:#080e12;color:#c4efdc;padding:8vw;font:1rem system-ui"><h1>This moment is lost.</h1><p>This revision is unavailable for public viewing.</p><a style="color:inherit" href="/">Return to Corvus</a></body></html>';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'");
  const {sha,path} = req.query || {};
  const revision = typeof sha==='string' && Object.hasOwn(approved,sha) && approved[sha];
  if(req.method!=='GET'||!revision||revision.created<cutoff||typeof path!=='string'||denied.test(path)||!revision.paths.includes(path)) return res.status(404).send(lost);
  try {
    const key='archive:v1:'+sha;
    let host=await redis(['GET',key]).catch(()=>null);
    if(host!==revision.host) {
      host=revision.host;
      if(process.env.CORVUS_VERCEL_READ_TOKEN) {
        const params=new URLSearchParams({sha,projectId:process.env.VERCEL_PROJECT_ID,teamId:process.env.VERCEL_TEAM_ID,state:'READY'});
        const r=await fetch('https://api.vercel.com/v6/deployments?'+params,{headers:{Authorization:'Bearer '+process.env.CORVUS_VERCEL_READ_TOKEN},signal:AbortSignal.timeout(3000),redirect:'error'});
        if(!r.ok||!(await r.json()).deployments?.some(d=>d.url===host&&d.meta?.githubCommitSha===sha&&d.created>=cutoff)) return res.status(404).send(lost);
      }
      await redis(['SET',key,host,'EX','900']).catch(()=>{});
    }
    const archived=await fetch('https://'+host+path,{redirect:'manual',signal:AbortSignal.timeout(4000),headers:{Accept:'text/html'}});
    if(archived.status!==200||!archived.headers.get('content-type')?.includes('text/html')) return res.status(404).send(lost);
    const html=await archived.text();
    if(!html.includes('id="road-gif"')&&!html.includes('alt="Gabriel drives his BYD')) return res.status(404).send(lost);
    // Browsers render the reviewed markup with no script, forms, storage or remote assets.
    return res.status(200).send(html);
  } catch {return res.status(404).send(lost);}
}
