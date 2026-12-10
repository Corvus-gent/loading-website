import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';
import {PHILOSOPHY_ROUTES,renderPhilosophyPage} from '../lib/philosophy/page.mjs';
import {decoratePage} from '../lib/site/page.js';
const copy=JSON.parse(await fs.readFile('cv/filosofie/content.json','utf8'));
for(const [lang,path]of Object.entries(PHILOSOPHY_ROUTES)){
 assert.equal(copy[lang].sections.length,7);assert(!JSON.stringify(copy[lang]).includes('undefined'));const html=renderPhilosophyPage(lang,copy);assert(html.includes('src="/public/gabe.jpg"'));for(const route of Object.values(PHILOSOPHY_ROUTES))assert(html.includes(route));const saved=await fs.readFile(path.slice(1)+'/index.html','utf8');assert.equal(saved,saved===html?html:decoratePage(html));assert(html.includes(`<html lang="${lang}"`));assert(html.includes(`rel="canonical" href="https://corvus.gent${path}"`));for(const [other,route]of Object.entries(PHILOSOPHY_ROUTES))assert(html.includes(`hreflang="${other}" href="https://corvus.gent${route}"`));assert(html.includes('src="/js/philosophy-page.js"'));assert.equal((html.match(/<main>/g)||[]).length,1);
}
const config=JSON.parse(await fs.readFile('vercel.json','utf8'));for(const route of Object.values(PHILOSOPHY_ROUTES))assert(config.rewrites.some(r=>r.source===route&&r.destination===route+'/index.html'));assert(config.redirects.some(r=>r.source==='/filosofie'&&r.destination===PHILOSOPHY_ROUTES.nl));assert(config.redirects.some(r=>r.source==='/cv/filosofie/en'&&r.destination===PHILOSOPHY_ROUTES.en));
assert((await fs.readFile('js/philosophy-page.js','utf8')).includes("import './i18n/bar.js'"));assert((await fs.readFile('js/site/shell.js','utf8')).includes("import '../i18n/bar.js'"));for(const css of ['css/site/shell.css','cv/filosofie/reading.css'])assert((await fs.readFile(css,'utf8')).includes("@import url('/css/site/languages.css')"));
const source=await fs.readFile('js/i18n/language.js','utf8');
// The browser import loader is covered through an explicit VM dynamic-import hook.
for(const [lang,path]of Object.entries(PHILOSOPHY_ROUTES)){
 const box={innerHTML:'',children:[],appendChild(a){this.children.push(a)}};const context=vm.createContext({URL,URLSearchParams,location:{pathname:path,search:'',href:'https://corvus.gent'+path,hostname:'corvus.gent'},navigator:{language:'en-US'},document:{getElementById:()=>box,createElement:()=>({setAttribute(){},addEventListener(){}}),documentElement:{dataset:{languageRoutes:JSON.stringify(PHILOSOPHY_ROUTES)}}}});
 const locale=new vm.SyntheticModule(['default'],function(){this.setExport('default',{});},{context});await locale.link(()=>{});await locale.evaluate();
 const module=new vm.SourceTextModule(source,{context,importModuleDynamically:async()=>locale});
 await module.link((specifier)=>{
  if (specifier.startsWith('./site-copy.js?')) {
   return new vm.SyntheticModule(['siteStrings'],function(){this.setExport('siteStrings',()=>({}));},{context});
  }
  assert.equal(specifier,'../storage.js');
  return new vm.SyntheticModule(['readLanguagePreference','saveLanguagePreference'],function(){this.setExport('readLanguagePreference',()=>lang==='nl'?'en':'nl');this.setExport('saveLanguagePreference',()=>{});},{context});
 });
 await module.evaluate();assert.equal(module.namespace.getLang(),lang,'route beats stale preference');assert.equal(module.namespace.LANGS.length,7);module.namespace.renderSwitcher();for(const [code,route] of Object.entries(PHILOSOPHY_ROUTES))assert.equal(box.children.find(a=>a.hreflang===code).href,'https://corvus.gent'+route,'header links stay on translated CV');
}
console.log('PASS: shared seven-language rendering, route language precedence, canonicals, hreflang, redirects, shared seven-language header and shared styles.');
