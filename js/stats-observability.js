// js: renders the Cloudflare totals in the browser DOM.
// Extra panel: Cloudflare Web Analytics totals. Stays hidden unless the server reports data.
const panel=document.querySelector('[data-observability]');
export function render(panel,body){
  const cf=body?.cloudflare;
  if(!panel||!cf?.enabled||!cf.ok||!Array.isArray(cf.days)){if(panel)panel.hidden=true;return false;}
  const n=v=>Number.isFinite(v)?v.toLocaleString('en'):'—';
  panel.querySelector('[data-obs-totals]').textContent=`${n(cf.visits)} visits · ${n(cf.pageviews)} page views (${cf.from} → ${cf.to})`;
  const max=Math.max(1,...cf.days.map(d=>d.pageviews));
  const rows=panel.querySelector('[data-obs-days]');rows.replaceChildren();
  for(const d of cf.days){const p=document.createElement('pre');p.textContent=`${d.day}  ${'█'.repeat(Math.round(d.pageviews/max*20)).padEnd(20,' ')} ${n(d.pageviews)}`;rows.append(p);}
  panel.querySelector('[data-obs-countries]').textContent=cf.countries?.length?'top countries: '+cf.countries.map(c=>`${c.country} ${n(c.pageviews)}`).join(' · '):'';
  panel.hidden=false;return true;
}
if(panel)fetch('/api/stats?observability=1',{credentials:'omit',signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).then(b=>render(panel,b)).catch(()=>{});
