import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,devices,webkit} from 'playwright';
import middleware from '../middleware.js';
import ratesHandler from '../api/_support-rates.js';
import {estimate,localCurrency} from '../support/estimates.mjs';
import {REVOLUT_REFERRAL_PERSONAL,REVOLUT_REFERRAL_BUSINESS} from '../support/support.config.mjs';

const base = new URL('/support/',process.env.SUPPORT_URL || 'http://127.0.0.1:4761');
const evidence = '.github/review/support-tiers';
const snapshot = {base:'EUR',date:'2026-11-27',rates:{USD:1.0957,GBP:0.83504,JPY:174.81,INR:101.904}};
const origFetch = globalThis.fetch;
async function requestRates(ok) {
  const headers = {};
  const res = {setHeader:(k,v) => {headers[k]=v;},status(v){this.code=v;return this;},json(v){this.body=v;}};
  try {
    globalThis.fetch = async url => { assert.equal(url,'https://api.frankfurter.app/latest?from=EUR'); return ok ? Response.json(snapshot) : new Response('',{status:502}); };
    await ratesHandler({method:'GET'},res);
  } finally { globalThis.fetch = origFetch; }
  return {...res,headers};
}
const success = await requestRates(true);
const failed = await requestRates(false);
assert.equal(success.headers['Vercel-CDN-Cache-Control'],'public, s-maxage=43200');
assert.equal(failed.code,503);
assert.equal(failed.headers['Cache-Control'],'no-store');
assert.equal(localCurrency(null,'en-IN'),'INR');
assert.equal(localCurrency('BE','en-US'),null);
assert.equal(estimate('0.01','GBP',snapshot.rates.GBP),'');
assert.equal(estimate('0.06','JPY',snapshot.rates.JPY),'');
assert.match(estimate('0.01','JPY',snapshot.rates.JPY,'en-US'),/1$/);
assert.equal(estimate('0.29','USD',1,'en-US'),'≈ $0.29');

await mkdir(evidence,{recursive:true});
for (const [name,engine,config] of [['desktop',chromium,{viewport:{width:1280,height:850}}],['mobile',webkit,devices['iPhone 13']]]) {
  const browser = await engine.launch(name === 'desktop' ? {channel:'chrome'} : {});
  try {
    const context = await browser.newContext({...config,locale:'en-US',reducedMotion:'reduce'});
    const tracking = [];
    context.on('request', request => {
      if (/posthog|\/js\/(?:analytics\.js|outbound\.js)|\/api\/(?:hit|outbound)(?:[/?]|$)/i.test(request.url())) tracking.push(request.url());
    });
    let country = 'BE', unavailable = false;
    await context.route('**/support/region',async route => {
      const resp = await middleware(new Request(base.origin+'/support/region',{headers:{'x-vercel-ip-country':country}}));
      assert.equal(resp.headers.get('cache-control'),'private, no-store');
      await route.fulfill({contentType:'application/json',body:await resp.text()});
    });
    await context.route('**/support/rates',route => route.fulfill({status:unavailable ? 503 : 200,json:unavailable ? failed.body : success.body}));
    const page = await context.newPage();
    const dollarGift = page.locator('.gift-tiers [data-estimate="1"]');
    const selector = '.gift-tiers [data-estimate="0.06"]';
    for (const [region,expected] of [['BE',''],['US','≈ $1.09'],['GB','≈ £0.83'],['JP','≈ ¥174'],['IN','≈ ₹101.90']]) {
      country = region;
      await page.goto(base.href,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#custom-gift:visible');
      await page.waitForFunction(([s,e]) => document.querySelector(s).textContent === e,['.gift-tiers [data-estimate="1"]',expected]);
      assert.equal(await dollarGift.textContent(),expected);
      if (country === 'JP') assert.equal(await page.locator(selector).textContent(),'');
      assert.equal(await page.locator('.gift-tiers li').count(),6);
      assert.equal(await page.locator('.gift-tiers a:has-text("Pay by card")').count(),4);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('.donate').screenshot({path:evidence+'/'+region+'-'+name+'.png',animations:'disabled'});
      console.log(name,region,expected || 'EUR only');
    }
    const input = page.locator('#gift-eur');
    const customReferral = page.locator('#custom-referral');
    const tierReferrals = page.locator('.gift-tiers li:has(a[rel~=sponsored])');
    assert.deepEqual(await tierReferrals.locator('strong').allTextContents(),['A shiny thing','Caw.']);
    assert.equal(await page.getByText("The crow's cheapest trick: 6 cents, zero fees.",{exact:true}).count(),1);
    assert.equal(await customReferral.isVisible(),false);
    await input.fill('0.01');
    assert.equal(await customReferral.isVisible(),true);
    await input.fill('2.99');
    assert.equal(await customReferral.isVisible(),true);
    assert.equal(await page.locator('#custom-card').isVisible(),false);
    await input.blur();
    await page.evaluate(() => window.scrollTo({top:0,behavior:'instant'}));
    await page.screenshot({path:evidence+'/referrals-'+name+'.png',fullPage:true,animations:'disabled'});
    const referrals = page.locator('a[rel~=sponsored]');
    assert.equal(await referrals.count(),4);
    const destinations = [REVOLUT_REFERRAL_PERSONAL,REVOLUT_REFERRAL_PERSONAL,REVOLUT_REFERRAL_PERSONAL,REVOLUT_REFERRAL_BUSINESS];
    for (const destination of new Set(destinations)) {
      await context.route(url => url.href === destination, route => route.fulfill({contentType:'text/plain',body:'Referral destination verified'}));
    }
    for (const [i,destination] of destinations.entries()) {
      await input.fill('2.99');
      const link = referrals.nth(i);
      assert.equal(await link.getAttribute('href'),destination);
      assert.equal(await link.getAttribute('rel'),'sponsored noopener');
      assert.ok(await link.getByText('(referral link)',{exact:true}).isVisible());
      await link.click();
      await page.waitForURL(url => url.href === destination);
      await page.goBack();
    }
    await page.waitForFunction(() => document.querySelector('.gift-tiers [data-estimate="1"]').textContent === '≈ ₹101.90');
    await input.fill('3');
    assert.equal(await page.locator('#custom-card').isVisible(),true);
    assert.equal(await customReferral.isVisible(),false);
    assert.equal(await page.locator('#custom-estimate').textContent(),'≈ ₹305.71');
    for (const n of ['','0','0.001']) {
      await input.fill(n);
      assert.equal(await input.evaluate(i=>i.checkValidity()),false);
      assert.equal(await customReferral.isVisible(),false);
    }
    await input.fill('4.25');
    await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:{writeText:async s => {window.lastAmount=s;}}}));
    await context.route('https://revolut.me/**',route => route.fulfill({body:'Provider boundary'}));
    const windowOpened = context.waitForEvent('page');
    await page.getByRole('button',{name:'Send via Revolut'}).click();
    const checkout = await windowOpened;
    await checkout.waitForURL('https://revolut.me/gabe6maxxing');
    assert.equal(await page.evaluate(() => window.lastAmount),'4.25');
    assert.equal(await page.locator('#gift-status').innerText(),'Amount copied, paste it in Revolut');
    await checkout.close();
    unavailable = true;
    await page.reload({waitUntil:'load'});
    assert.equal(await dollarGift.textContent(),'');
    assert.deepEqual(tracking,[]);
    await context.close();
    const plain = await browser.newContext({...config,javaScriptEnabled:false});
    const plainPage = await plain.newPage();
    await plainPage.goto(base.href);
    assert.equal(await plainPage.locator('#custom-fallback').isVisible(),true);
    assert.equal(await plainPage.locator('#custom-fallback').getAttribute('href'),'https://revolut.me/gabe6maxxing');
    assert.equal(await plainPage.locator('a[rel~=sponsored]:visible').count(),3);
    assert.equal(await plainPage.locator('.referral-label:visible').count(),3);
    console.log(name,'four referral destinations, labels, custom threshold, JS-off links and no tracking passed');
    await plain.close();
  } finally { await browser.close(); }
}
