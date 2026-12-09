import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import handler from '../../api/middenstrook.js';

const require = createRequire(import.meta.url);
const pw = require(process.env.MIDDENSTROOK_PLAYWRIGHT || 'playwright');
const root = new URL('../../', import.meta.url);
const config = JSON.parse(await readFile(new URL('vercel.json', root)));
const gif = await readFile(new URL('public/middenstrook.gif', root));
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const route = config.rewrites.find(r => r.source === path &&
    (!r.has || r.has.every(c => new RegExp(c.value).test(req.headers[c.key] || ''))));
  if (!route) return res.writeHead(404).end();
  if (route.destination === '/api/middenstrook') return handler(req, res);
  res.setHeader('Content-Type', path.endsWith('.gif') ? 'image/gif' : 'text/html');
  res.end(await readFile(new URL(route.destination.slice(1), root)));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
try {
  assert.deepEqual(Buffer.from(await (await fetch(origin + '/middenstrook.gif')).arrayBuffer()), gif);
  for (const name of (process.env.MIDDENSTROOK_ENGINES || 'chromium,firefox,webkit').split(',')) {
    const browser = await pw[name].launch(process.env.MIDDENSTROOK_CHROMIUM && name === 'chromium'
      ? {executablePath: process.env.MIDDENSTROOK_CHROMIUM, args: ['--no-sandbox']} : {});
    try {
      for (const [width, height] of [[320,568],[390,844],[844,390],[768,1024],[1440,900],[3840,2160]]) {
        const page = await browser.newPage({viewport: {width, height}});
        await page.goto(origin + '/middenstrook');
        const image = page.locator('img');
        await image.evaluate(el => el.decode());
        assert.deepEqual(await image.evaluate(el => [el.naturalWidth, el.naturalHeight]), [484,269]);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const first = await image.screenshot();
        await page.waitForTimeout(650);
        assert(!first.equals(await image.screenshot()), 'GIF must advance');
        await page.getByRole('button', {name:'Copy', exact:true}).click();
        const feedback = page.locator('#copy');
        await page.waitForFunction(() => document.querySelector('#copy').textContent !== 'Copy');
        assert(['Copied','Copy selected text'].includes(await feedback.textContent()));
        assert.equal(await page.locator('#command').inputValue(), 'curl -sN https://corvus.gent/middenstrook');
        console.log(name, width, height, 'passed');
        await page.close();
      }
    } finally { await browser.close(); }
  }
} finally { server.close(); }
