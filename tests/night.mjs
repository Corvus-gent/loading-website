import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import middleware from '../middleware.js';
const go = (url, init) => middleware(new Request(url, {headers:{'user-agent':'Mozilla/5.0'}, ...init}));
const to = async url => (await go(url)).headers.get('x-middleware-rewrite') || '';
const rooms = {'/':'home','/gabe/':'gabe','/support':'support','/legion/':'legion','/map/':'map','/sf':'sf','/cv/':'cv','/call':'call','/music/':'music'};
for (const [path, room] of Object.entries(rooms)) {
  assert((await to('https://corvus.gent'+path)).includes(`/public/night/${room}.html`), path);
  assert((await to('https://corvus.gent'+path+'?utm_source=x')).includes(`/public/night/${room}.html`), path);
  for (const query of ['?old', '?paid=1', '?enter']) assert(!(await to('https://corvus.gent'+path+query)).includes('/night/'), path+query);
}
for (const room of ['work','lab','play','wifi','shop','dobronx','os','join','jane','google']) {
  assert((await to(`https://corvus.gent/${room}/`)).includes(`/public/night/${room}.html`), room);
  assert(existsSync(new URL(`../public/night/${room}.html`, import.meta.url)), room);
}
assert((await to('https://corvus.gent/jiu-jitsu/')).includes('/public/night/bjj.html'));
for (const url of ['https://corvus.gent/bjj','https://stats.corvus.gent/','https://admin.corvus.gent/','https://kaoly.corvus.gent/','https://corvus.gent/lab/logo/','https://corvus.gent/support/books/','https://corvus.gent/gabe/x','https://corvus.gent/call/admin/']) assert(!(await to(url)).includes('/night/'), url);
assert(!((await go('https://corvus.gent/support',{method:'POST'})).headers.get('x-middleware-rewrite')||'').includes('/night/'));
assert((await to('https://shop.corvus.gent/')).includes('/public/night/shop.html'));
assert((await to('https://corvus.gent/links/gabe')).includes('/public/night/links.html'));
for (const path of ['/links/gabe/bmc/coffee-bio','/links/gabe/insta','/links/corvus']) assert(!(await to('https://corvus.gent'+path)).includes('/night/'), path);
assert((await to('https://call.corvus.gent/')).includes('/public/night/call.html'));
assert((await to('https://music.corvus.gent/')).includes('/public/night/music.html'));
assert.equal((await go('https://music.corvus.gent/music')).headers.get('location'), 'https://music.corvus.gent/');
assert.equal((await go('https://call.corvus.gent/privacy/')).headers.get('location'), 'https://corvus.gent/privacy/');
const origin = async (host, from) => (await go(`https://${host}/api/support`, {method:'POST', headers:{origin:from,'user-agent':'x'}})).headers.get('x-middleware-request-origin');
assert.equal(await origin('call.corvus.gent', 'https://call.corvus.gent'), 'https://corvus.gent');
for (const from of ['https://example.com','https://music.corvus.gent']) assert.equal(await origin('call.corvus.gent', from), null);
assert.equal(await origin('corvus.gent', 'https://call.corvus.gent'), null);
console.log('Night rooms, functional queries and other hosts passed.');

const nightDirectory = new URL('../public/night/', import.meta.url);
for (const file of readdirSync(nightDirectory)) {
  if (!file.endsWith('.html') || file === 'home.html') continue;
  const html = readFileSync(new URL(file, nightDirectory), 'utf8');
  if (html.includes('<a class="back"')) {
    assert(html.includes('<a class="back" href="/"'), file + ' links back to the homepage');
  }
}
