import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {chromium, devices, webkit} from 'playwright';

const start = new URL('/support/', process.env.SUPPORT_URL || 'http://127.0.0.1:4761');
const evidence = process.env.SUPPORT_EVIDENCE || '.github/review/support-fix';
const destinations = new Set(['https://buymeacoffee.com/gabe.maxxing','https://revolut.me/gabe6maxxing']);
const routes = JSON.parse(await readFile('vercel.json', 'utf8')).redirects;
for (const path of ['/donate', '/donate/']) {
  assert.ok(routes.some(r => r.source === path && r.destination === '/support' && r.statusCode === 301));
}
await mkdir(evidence, {recursive:true});
for (const [name,engine,options] of [
  ['desktop',chromium,{viewport:{width:1280,height:900}}],
  ['iphone-webkit',webkit,devices['iPhone 13']]
]) {
  const browser = await engine.launch(name === 'desktop' ? {channel:'chrome'} : {});
  try {
    for (const javaScriptEnabled of [false,true]) {
      const context = await browser.newContext({...options,javaScriptEnabled,locale:'en-GB',reducedMotion:'reduce'});
      const page = await context.newPage();
      await context.route(url => destinations.has(url.href), route => route.fulfill({contentType:'text/plain',body:'Checkout destination verified'}));
      await page.goto(start.href);
      if (!javaScriptEnabled) await page.screenshot({path:evidence+'/'+name+'.png',fullPage:true,animations:'disabled'});
      const panel = page.locator('.donate');
      const links = panel.locator(':scope > a, :scope > p a, .donate-tools a');
      const count = await links.count();
      assert.equal((await panel.innerText()).includes('web checkout needs JavaScript'), !javaScriptEnabled);
      assert.equal(await panel.locator('button:disabled').count(), 0);
      for (const amount of ['€5','€20','€50']) {
        assert.equal(await panel.getByRole('link',{name:amount+' suggestion, open Buy Me a Coffee',exact:true}).getAttribute('href'),'https://buymeacoffee.com/gabe.maxxing');
      }
      for (let i=0;i<count;i++) {
        const link = links.nth(i);
        const url = await link.getAttribute('href');
        assert.ok(destinations.has(url),url);
        await link.click();
        await page.waitForURL(url);
        await page.goBack();
      }
      console.log(name, javaScriptEnabled ? 'JS on' : 'JS off', count, 'payment links opened expected destinations');
      await context.close();
    }
  } finally { await browser.close(); }
}
