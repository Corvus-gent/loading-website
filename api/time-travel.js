import {redis} from './_redis.js';
// Reviewed public HTML only. Approve a path again for each immutable revision.
const approved = {
  '26de252a1ccbd163de6ac284d7df5fec2271fa06':{
    paths:['/middenstrook'], host:'loading-website-puu2b17gr-corvus11.vercel.app', created:1796817875336
  }
};
const cutoff = Date.parse('2026-12-09T00:00:00+01:00');
const denied = /^\/(?:people|pidgy|admin|week|recap|api|6|the6cube|cv|project-cto|data|private|leadhunter|court|stats|legion|music|research)(?:\/|$)/i;
const lost='<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>This moment is lost</title><body style="background:#080e12;color:#c4efdc;padding:8vw;font:1rem system-ui"><h1>This moment is lost.</h1><p>This revision is unavailable for public viewing.</p><a style="color:inherit" href="/">Return to Corvus</a></body></html>';
const publicPath = /^\/(?:[a-z0-9][a-z0-9_-]*\/?)*$/;
const project = 'prj_lMs6LG5fIdeSfIfD0XupJyfEijOb';
const team = 'team_82MZuXn3ohtjMdoSZmw99vai';
const hostOK = host => /^loading-website-[a-z0-9]+-corvus11\.vercel\.app$/.test(host);
async function lookup(sha) {
  const key='archive:v2:'+sha;
  const cached=await redis(['GET',key]).catch(()=>null);
  if(cached && hostOK(cached)) return cached;
  const pinned=approved[sha];
  if (!pinned && process.env.VERCEL_GIT_COMMIT_SHA===sha && hostOK(process.env.VERCEL_URL)) {
    // Current deployment is independently identified by Vercel system metadata.
    const git=await fetch('https://api.github.com/repos/Corvus-gent/loading-website/commits/'+sha,{headers:{'User-Agent':'CorvusArchive'},redirect:'error',signal:AbortSignal.timeout(2500)});
    if(git.ok) {
      const commit=await git.json();
      if(commit.sha===sha && Date.parse(commit.commit?.committer?.date)>=cutoff) {
        await redis(['SET',key,process.env.VERCEL_URL,'EX','900']).catch(()=>{});
        return process.env.VERCEL_URL;
      }
    }
  }
  let host=pinned?.created>=cutoff ? pinned.host : null;
  if (!host && process.env.CORVUS_VERCEL_READ_TOKEN) {
    const git=await fetch('https://api.github.com/repos/Corvus-gent/loading-website/commits/'+sha,{headers:{'User-Agent':'CorvusArchive'},redirect:'error',signal:AbortSignal.timeout(2500)});
    if (!git.ok) return null;
    const commit=await git.json();
    if(commit.sha!==sha || !(Date.parse(commit.commit?.committer?.date)>=cutoff)) return null;
    const params=new URLSearchParams({sha,projectId:project,teamId:team,state:'READY'});
    const response=await fetch('https://api.vercel.com/v6/deployments?'+params,{headers:{Authorization:'Bearer '+process.env.CORVUS_VERCEL_READ_TOKEN},signal:AbortSignal.timeout(3500),redirect:'error'});
    if (response.ok) host=(await response.json()).deployments?.find(d=>d.created>=cutoff && d.meta?.githubCommitSha===sha && hostOK(d.url))?.url;
  }
  if(host) await redis(['SET',key,host,'EX','900']).catch(()=>{});
  return host;
}
async function publicHTML(host,path) {
  const r=await fetch('https://'+host+path,{redirect:'manual',signal:AbortSignal.timeout(4000),headers:{Accept:'text/html','User-Agent':'CorvusArchive/1.0'}});
  if(r.status!==200 || !r.headers.get('content-type')?.includes('text/html') || r.headers.has('set-cookie') || /private|no-store/i.test(r.headers.get('cache-control')||'')) return null;
  const html=await r.text();
  return html.length<=500000 && !/<input[^>]+(?:password|hidden)/i.test(html) ? html : null;
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'");
  const {sha,path} = req.query || {};
  if(req.method!=='GET'||typeof sha!=='string'||!/^[a-f0-9]{40}$/.test(sha)||typeof path!=='string'||!publicPath.test(path)||denied.test(path)||/pidgy|people|private/i.test(path)) return res.status(404).send(lost);
  try {
    const host=await lookup(sha);
    if (!host) return res.status(404).send(lost);
    const current=await publicHTML('corvus.gent',path);
    if (!current) return res.status(404).send(lost);
    const html=await publicHTML(host,path);
    if (!html) return res.status(404).send(lost);
    if (html!==current && !(approved[sha]?.paths.includes(path) && html.includes('alt="Gabriel drives his BYD'))) return res.status(404).send(lost);
    // Browsers render the reviewed markup with no script, forms, storage or remote assets.
    return res.status(200).send(html);
  } catch {return res.status(404).send(lost);}
}
