import {readdir, readFile, stat, writeFile} from 'node:fs/promises';
import {join, relative} from 'node:path';

const root = process.cwd();
const {tips, facts} = JSON.parse(await readFile(join(root, 'data/loading-tips.json'), 'utf8'));
const skip = new Set(['node_modules','target','test-results','playwright-report','tests','tools','coverage','output']);
async function* files(dir) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    if (entry.name.startsWith('.') || skip.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

// Embedded by the static build. A cached page that finishes before paint shows no tip.
function loadingTip(choices, facts) {
  if (document.readyState === 'complete') return;
  let notice;
  function remove() { notice?.remove(); }
  window.addEventListener('load', remove, {once:true});
  window.addEventListener('pagehide', remove, {once:true});
  requestAnimationFrame(() => {
    if (document.readyState === 'complete' || document.hidden) return;
    let last;
    try { last = sessionStorage.getItem('corvus.lastLoadingTip'); } catch {}
    const pool = choices.filter(([id]) => id !== last);
    const [id,text,url] = pool[Math.floor(Math.random()*pool.length)] || choices[0];
    notice = document.createElement('aside');
    notice.dataset.loadingTip = id;
    notice.setAttribute('role','status');
    notice.setAttribute('aria-live','polite');
    notice.style.cssText = 'position:fixed;inset:auto 0 0;z-index:9999;margin:0 auto;width:fit-content;max-width:100%;box-sizing:border-box;padding:.55rem .85rem calc(.55rem + env(safe-area-inset-bottom));background:#071019;color:#ddffe9;font:normal .85rem/1.45 ui-monospace,monospace;text-align:left;overflow-wrap:anywhere;animation:none;transition:none';
    document.body.append(notice);
    const lang = navigator.language.toLowerCase().split('-')[0];
    const message = (text[lang] || text.en).replace(/\{(\w+)\}/g, (_, key) =>
      typeof facts[key] === 'number' ? facts[key].toLocaleString(lang) : facts[key]);
    notice.lang = text[lang] ? lang : 'en';
    notice.append(message);
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = ({nl:'Bron',fr:'Source',de:'Quelle',es:'Fuente',pt:'Fonte',zh:'来源'})[lang] || 'Source';
      link.style.cssText = 'color:#8cf3ff;text-decoration:underline';
      notice.append(' ',link);
    }
    try { sessionStorage.setItem('corvus.lastLoadingTip',id); } catch {}
  });
}

const html = [];
let wasm = 0;
for await (const path of files(root)) {
  if (path.endsWith('.html')) html.push(path);
  if (path.endsWith('.wasm')) wasm++;
}
const ids = new Set(tips.map(t=>t.id));
facts.saving = Math.round(100 * (1 - facts.bytes / facts.old));
for (const tip of tips) {
  if (!tip.source || !['en','nl','fr','es','pt','de','zh'].every(lang =>
    tip.translations[lang] && [...tip.translations[lang].matchAll(/\{(\w+)\}/g)].every(m=>Object.hasOwn(facts,m[1]))))
    throw Error('Invalid loading tip ' + tip.id);
}
const {frames} = await import('../../lib/middenstrook/frames.mjs');
if (ids.size !== tips.length || facts.frames !== frames.length || facts.wasm !== wasm ||
    facts.bytes !== (await stat(join(root,'public/middenstrook.gif'))).size)
  throw Error('Loading tip facts disagree with build assets');
if (!process.argv.includes('--check')) {
  for (const path of html) {
    const source = await readFile(path,'utf8');
    if (!/^\s*(?:<!doctype\s+html|<html\b)/i.test(source) || !/<body\b/i.test(source)) continue;
    const name=relative(root,path).split('\\').join('/');
    const group = name === 'public/middenstrook.html' ? 'road' : name.startsWith('the6cube/') ? 'cube' : null;
    const local = group ? tips.filter(t=>t.group===group) : tips;
    const choices = (local.length ? local : tips).map(t=>[t.id,t.translations,t.source]);
    const tag = '<script data-corvus-loading-tip>(' + loadingTip.toString() + ')(' +
      [choices,facts].map(value=>JSON.stringify(value)).join(',').replaceAll('<','\\u003c') + ')</script>';
    const clean = source.replace(/<script data-corvus-loading-tip>[\s\S]*?<\/script>/g,'');
    const footer = '<footer data-corvus-shenzhen style="position:relative;text-align:center;padding:1rem;font:normal .8rem/1.5 monospace;background:#0a1013;color:#b5edce"><a href="/shenzhen" style="color:inherit">Served from my own box — work in progress. <span data-shenzhen-clock></span></a></footer><script type="module" src="/js/site/shenzhen.js"></script>';
    const withFooter = clean.includes('data-corvus-shenzhen') ? clean : clean.replace(/<\/body>/i,footer+'</body>');
    const result = withFooter.replace(/<body\b[^>]*>/i, match=>match+tag);
    if (result !== source) await writeFile(path,result);
  }
}
