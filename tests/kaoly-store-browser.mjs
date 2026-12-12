import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join, extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {createClient} from 'redis';

const url = new URL(process.env.KAOLY_TEST_REDIS_URL);
assert.equal(url.protocol, 'redis:');
assert(['localhost','127.0.0.1'].includes(url.hostname));
assert.match(url.pathname, /^\/(?:[1-9]|1[0-5])$/);
process.env.REDIS_URL = url.href;
delete process.env.REDIS_TLS_URL;
const db = createClient({url:url.href});
await db.connect();
assert.equal(await db.dbSize(), 0, 'Use an empty Redis test database');
const {default: reserve} = await import('../api/kaoly-merch.js');
const root = fileURLToPath(new URL('../kaoly/', import.meta.url));
const mimes = {'.html':'text/html;charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.js':'application/javascript','.css':'text/css'};
const server = createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  try {
    if (path === '/api/kaoly-merch') {
      let body = '';
      for await (const chunk of req) body += chunk;
      req.body = body;
      res.status = code => {res.statusCode = code; return res;};
      res.json = value => {res.setHeader('content-type','application/json'); res.end(JSON.stringify(value));};
      res.redirect = (status, target) => res.writeHead(status,{location:target}).end();
      res.send = value => res.end(value);
      return await reserve(req,res);
    }
    const filename = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
    if (!filename.startsWith(join(root,'merch') + sep)) return res.writeHead(404).end();
    const data = await readFile(filename);
    res.writeHead(200,{'content-type':mimes[extname(filename)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
try {
  for (const [en,js,width] of [[false,true,360],[true,false,1280]]) {
    const page = await browser.newPage({javaScriptEnabled:js,viewport:{width,height:800}});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    const resources = [];
    page.on('request', req => resources.push(new URL(req.url()).pathname));
    await page.goto(origin+'/merch/shop/'+(en?'en.html':''));
    assert.equal(await page.locator('script[type="module"]').count(), 0, 'Collection photos work in HTML');
    assert(!resources.some(url => url.endsWith('.bin')), 'Browsing the collection needs no binary pack');
    const sheets = resources.filter(url => url.includes('/immutable/collection-'));
    if (await page.locator('.sheet-tile').count()) {
      assert.equal(sheets.length, 1, 'All four previews share one native image');
      assert(await page.locator('.sheet-tile img').evaluateAll(imgs => imgs.every(i => i.complete && i.naturalWidth > 0)));
    }
    await page.locator('a.card[href*="hoodie-studio"]').click();
    await page.locator('label[for="size-M"]').click();
    if (js) {
      await page.locator('.edition-options a').click();
      assert.equal(await page.locator('[name=product]').inputValue(), 'hoodie-hack');
      assert(await page.locator('#size-M').isChecked());
      await page.locator('a[hreflang][data-keep-size]').click();
      assert.equal(await page.locator('html').getAttribute('lang'), 'en');
      assert(await page.locator('#size-M').isChecked());
      await page.locator('.edition-options a').click();
      await page.locator('a[hreflang][data-keep-size]').click();
      assert(await page.locator('#size-M').isChecked());
    }
    await page.locator('[name=name]').fill('Local fixture');
    await page.locator('[name=email]').fill((en?'en':'fr')+'@example.test');
    await page.locator('[name=pickup]').selectOption('paris');
    await page.locator('[name=consent]').check();
    await Promise.all([page.waitForURL('**/'+(en?'received-en':'recu')+'.html'),
      page.locator('form button[type=submit]').click()]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  assert.equal(Number(await db.hGet('kaoly:drop1:counts','used:hoodie-studio')),2);
  console.log('FR/JS and EN/native form passed from collection through reservation confirmation.');
} finally {
  await browser.close();
  await new Promise(r=>server.close(r));
  await db.quit();
}
process.exit(0);
