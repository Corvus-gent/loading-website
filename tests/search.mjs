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
