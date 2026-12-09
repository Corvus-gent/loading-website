import {readdir, readFile, stat, writeFile} from 'node:fs/promises';
import {join, relative} from 'node:path';

const root = process.cwd();
const tips = JSON.parse(await readFile(join(root, 'data/loading-tips.json'), 'utf8'));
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
function loadingTip(choices) {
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
    notice.append('TIP: ' + text);
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = 'Source';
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
if (!tips.length || ids.size !== tips.length || tips.some(t=>!t.id || !t.text || !t.group ||
    (t.source && !/^(?:https:\/\/|\/(?!\/))/.test(t.source)))) throw Error('Invalid loading tip');
function check(id, fact) {
  if (!tips.find(t=>t.id===id)?.text.includes(fact)) throw Error('Stale loading tip: ' + id + ' expected ' + fact);
}
check('bytes', (await stat(join(root,'public/middenstrook.gif'))).size.toLocaleString('en-US') + ' bytes');
check('wasm-count', wasm + ' WebAssembly modules');
if (!process.argv.includes('--check')) {
  for (const path of html) {
    const source = await readFile(path,'utf8');
    if (!/^\s*(?:<!doctype\s+html|<html\b)/i.test(source) || !/<body\b/i.test(source)) continue;
    const name=relative(root,path).split('\\').join('/');
    const group = name === 'public/middenstrook.html' ? 'road' : name.startsWith('the6cube/') ? 'cube' : null;
    const local = group ? tips.filter(t=>t.group===group) : tips;
    const choices = (local.length ? local : tips).map(t=>[t.id,t.text,t.source]);
    const tag = '<script data-corvus-loading-tip>(' + loadingTip.toString() + ')(' +
      JSON.stringify(choices).replaceAll('<','\\u003c') + ')</script>';
    const clean = source.replace(/<script data-corvus-loading-tip>[\s\S]*?<\/script>/g,'');
    const result = clean.replace(/<body\b[^>]*>/i, match=>match+tag);
    if (result !== source) await writeFile(path,result);
  }
}
