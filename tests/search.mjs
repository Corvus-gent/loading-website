// Run from the repository root after npm run build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import middleware from '../middleware.js';
import { tierPath } from '../js/site/page-tiers.js';

const read = file => readFileSync(file, 'utf8');
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
const home = 'https://corvus.gent/';
assert(urls.includes(home) && urls.includes(home+'bjj/gabe'));
assert.equal(new Set(urls).size,urls.length);
const guide=read('llms.txt');
for (const url of urls) {
  const {pathname,origin,search,hash}=new URL(url);
  assert.equal(origin+'/',home);
  assert(!tierPath(pathname) && !search && !hash);
  assert(guide.includes('('+url+')'));
  const files=pathname==='/' ? ['public/realm-entry.html','index.html'] : [pathname.slice(1).replace(/\/$/,'')+'/index.html'];
  for (const file of files) {
    const html = read(file);
    const head=html.split('</head>')[0];
    assert(!/noindex/i.test(head),file);
    assert.equal((head.match(/<title>/g)||[]).length,1,file);
    assert.equal((head.match(/name="description"/g)||[]).length,1,file);
    assert(head.includes('rel="canonical" href="'+url+'"'),file);
    assert(head.includes('property="og:url" content="'+url+'"'),file);
    const entities=JSON.parse(head.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
    assert.equal(entities[0]['@type'],'WebSite');
    assert.equal(entities[1].url,url);
    for(const crumb of entities[2]?.itemListElement||[])assert(urls.includes(crumb.item));
  }
}
assert(read('bjj/gabe/index.html').includes('href="https://ibc.corvus.gent/en/"'));
const request = (host,path) => middleware(new Request('https://'+host+'.corvus.gent/'+path));
for(const host of ['admin','stats']){
  assert(!/Sitemap:/i.test(await request(host,'robots.txt').text()));
  for(const path of ['sitemap.xml','llms.txt'])assert.equal(request(host,path).status,404);
}
for(const host of ['shop','kaoly','wiki']){
  for(const path of ['robots.txt','sitemap.xml','llms.txt'])assert.equal(request(host,path).headers.get('location'),home+path);
}
console.log('Verified',urls.length,'search entries, both entrances, public aliases and dashboard policies.');
for(const file of ['stats/index.html','stats/status/index.html','stats/private/index.html']){
  assert.match(read(file), /<meta name="robots" content="noindex/,file);
}
const index = JSON.parse(read('site-index.json'));
assert.equal(index.numberOfItems,urls.length);
assert.deepEqual(index.itemListElement.map(x=>x.item.url),urls);
assert(guide.includes(home+'site-index.json') && guide.includes('https://ibc.corvus.gent/event.json'));
for (const {item} of index.itemListElement) {
  const page = read(item.url===home?'public/realm-entry.html':new URL(item.url).pathname.slice(1).replace(/\/$/,'')+'/index.html');
  assert(page.includes('href="'+home+'llms.txt"') && page.includes('href="'+home+'site-index.json"'));
  const ld=JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'][1];
  for (const key of ['@id','url','name','description','@type']) assert.equal(item[key],ld[key]);
}
const policy=read('robots.txt');
const groups=policy.split(/\n\s*\n/).filter(g=>/User-agent:/i.test(g));
assert.equal(groups.length,1,'Search agents must share all existing exclusions');
for(const agent of ['*','OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','Perplexity-User','Googlebot','bingbot']){
  assert(groups[0].includes('User-agent: '+agent+'\n'));
}
for(const path of ['/admin/','/api/_leads','/scraper/fiverr-leads','/6/research','/project-cto','/api/project-cto','/api/_openrisk']){
  assert(groups[0].includes('Disallow: '+path));
}
for(const host of ['admin','stats']) assert.equal(request(host,'site-index.json').status,404);
for(const host of ['shop','kaoly','wiki']) assert.equal(request(host,'site-index.json').headers.get('location'),home+'site-index.json');
const fetchBefore=globalThis.fetch;
try{
  globalThis.fetch=async()=>new Response(null,{status:204});
  for(const user of ['OAI-SearchBot','PerplexityBot','Claude-SearchBot','python-requests/2.0','undici','curl/8.0']){
    const response=middleware(new Request(home,{headers:{'user-agent':user,accept:'text/html'}}));
    assert.equal(response.headers.get('x-middleware-rewrite'), home+'public/realm-entry.html');
  }
  assert((await middleware(new Request(home,{headers:{'user-agent':'curl/8.0'}})).text()).includes(home+'llms.txt'));
} finally { globalThis.fetch=fetchBefore; }
console.log('Public data catalog, shared crawler policy, HTML and command-line access verified.');
