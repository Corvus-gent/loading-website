import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import assert from 'node:assert/strict';
import middleware from '../../middleware.js';

const remote = process.argv[2];
const browserType = process.env.KAOLY_WEBKIT ? webkit : chromium;
const root = new URL('../../kaoly/', import.meta.url);
const server = createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'https://kaoly.corvus.gent');
    const result = await middleware(new Request(url, {method:req.method}));
    const location = result.headers.get('location');
    if (location) {
      const target = new URL(location);
      if (target.origin !== url.origin) throw Error('Redirect outside fixture');
      res.writeHead(result.status,{Location:target.pathname+target.search+target.hash}).end();
      return;
    }
    const rewritten = result.headers.get('x-middleware-rewrite');
    let path = rewritten ? new URL(rewritten).pathname.replace(/^\/kaoly(?=\/)/,'') : url.pathname;
    if (path.endsWith('/')) path += 'index.html';
    const file = new URL('.'+path,root);
    if (!file.href.startsWith(root.href)) throw Error('Outside fixture');
    const body = await readFile(file);
    res.writeHead(200,{'Content-Type':extname(path)==='.html'?'text/html':'application/octet-stream'}).end(body);
  } catch { res.writeHead(404).end(); }
});
if (!remote) await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = remote || 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser = await browserType.launch(browserType === webkit ? {} : {
    executablePath:process.env.CHROMIUM_PATH,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  const errors = [];
  const shared = await browser.newPage();
  const failed = [];
  shared.on('response', r => { if (r.request().isNavigationRequest() && r.status() >= 400) failed.push(r.url()); });
  for (const [prefix, lang] of [['', 'fr'], ['/en', 'en']]) {
    for (const [edition, side] of [['studio', 'back'], ['hack', 'front'], ['both', 'front']]) {
      await shared.goto(origin + prefix + '/3d?edition=' + edition + '&side=' + side + '&utm_source=tom#photo');
      await shared.locator('body[data-edition="' + edition + '"]').waitFor();
      assert.equal(await shared.locator('html').getAttribute('lang'), lang);
      assert(await shared.locator('input[name=side][value=' + side + ']').isChecked());
      const url = new URL(shared.url());
      assert.equal(url.searchParams.get('utm_source'), 'tom');
      assert.equal(url.hash, '#photo');
    }
  }
  assert.deepEqual(failed, []);
  await shared.close();
  for (const width of [360,1280]) {
    const page = await browser.newPage({viewport:{width,height:800},reducedMotion:'reduce'});
    const packs = [];
    page.on('request',req=>{if(new URL(req.url()).pathname.endsWith('.bin')) packs.push(req.url());});
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await page.addInitScript(() => {
      window.drawCount=0;
      const draw = WebGL2RenderingContext.prototype.drawElements;
      WebGL2RenderingContext.prototype.drawElements=function(...args){window.drawCount++; return draw.apply(this,args);};
    });
    await page.goto(origin+'/merch/studio/compare.html');
    await page.locator('.stage[tabindex]').waitFor();
    assert.equal(packs.length,0);
    assert(await page.locator('[name=side][value=back]').isChecked());
    assert.equal(await page.locator('figure:visible').count(),2);
    const photos = await page.locator('.stage').screenshot();
    await page.locator('label:has([name=side][value=front])').click();
    assert(!photos.equals(await page.locator('.stage').screenshot()));
    await page.locator('label:has([name=side][value=back])').click();
    const timings = await page.evaluate(() => ({
      htmlMs:Math.round(performance.getEntriesByType('navigation')[0].responseEnd),
      firstPaintMs:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0)
    }));
    if(process.env.KAOLY_SCREEN_DIR) await page.screenshot({path:process.env.KAOLY_SCREEN_DIR+'/hoodies-'+width+'.png'});
    await page.evaluate(()=>performance.mark('activate'));
    await page.locator('.stage').press('Enter');
    await page.waitForFunction(()=>window.drawCount>=2);
    const first3DMs = await page.evaluate(()=>Math.round(performance.now()-performance.getEntriesByName('activate')[0].startTime));
    const canvas=page.locator('canvas');
    const frame=await canvas.screenshot();
    await page.locator('.stage').press('ArrowRight');
    assert(!frame.equals(await canvas.screenshot()));
    await page.locator('#detail').click();
    assert.equal(await page.locator('#detail').getAttribute('aria-pressed'),'true');
    await page.locator('label:has([name=edition][value=hack])').click();
    assert.equal(await page.locator('figure:visible').count(),1);
    const box=await canvas.boundingBox();
    await page.mouse.move(box.x+box.width*.25,box.y+box.height*.45);
    await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+box.height*.45,{steps:5});await page.mouse.up();
    assert(new URL(await page.locator('#language').evaluate(el=>el.href)).searchParams.get('edition')==='hack');
    await page.locator('label:has([name=side][value=back])').click();
    await page.locator('.stage').press('Enter');
    await page.locator('#detail').click();
    await page.locator('label:has([name=edition][value=both])').click();
    await canvas.screenshot();
    if(process.env.KAOLY_SCREEN_DIR) await page.screenshot({path:process.env.KAOLY_SCREEN_DIR+'/hoodies-3d-'+width+'.png'});
    const before = await page.evaluate(()=>window.drawCount);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>window.drawCount),before);
    await page.locator('.stage').press('Escape');assert.equal(await page.locator('.stage.live').count(),0);
    await page.locator('.stage').press('Enter');await canvas.waitFor();
    assert.equal(packs.length,1);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('#language').click();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    console.log(JSON.stringify({width,...timings,first3DMs,packRequests:packs.length,idleDraws:0}));
    await page.close();
  }
  for (const width of [360,1280]) {
    const page=await browser.newPage({viewport:{width,height:800}});
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    for (const [id,label,side] of [['studio','Studio','front'],['hack','Hack edition','back']]) {
      await page.goto(origin+'/merch/studio/');
      await page.locator('.edition-card').filter({hasText:label}).click();
      assert.equal(new URL(page.url()).pathname,'/merch/studio/hoodie-'+id+'.html');
      assert.equal(await page.locator('figure').count(),1);
      assert(await page.locator('[name=side][value='+side+']').isChecked());
      assert.equal((await page.request.get(await page.getByRole('link',{name:'Fiche A4'}).evaluate(el=>el.href))).status(),200);
      await page.locator('.stage').press('Enter');
      await page.locator('canvas:visible').waitFor();
      await page.locator('#detail').click();
      await page.locator('#language').click();
      assert.equal(await page.locator('html').getAttribute('lang'),'en');
      assert.equal(await page.locator('body').getAttribute('data-edition'),id);
    }
    await page.getByRole('link',{name:'3D objects'}).click();
    assert.equal(await page.locator('.status').textContent(),'On the 3D print waitlist');
    await page.getByRole('link',{name:'Français'}).click();
    assert.equal(await page.locator('html').getAttribute('lang'),'fr');
    assert.equal(await page.locator('article').count(),2);
    await page.evaluate(()=>Promise.all([...document.images].map(image=>image.decode())));
    assert(await page.evaluate(()=>[...document.images].every(image=>image.naturalWidth>0)));
    for(const a of await page.locator('a[download]').all()) {
      const file=await page.request.get(await a.evaluate(el=>el.href));
      assert.equal(file.status(),200);
      const data=await file.body();
      if(file.url().endsWith('.stl')) assert.equal(data.length,84+50*data.readUInt32LE(80));
      else assert.equal(data.readUInt32LE(0),0x04034b50);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.close();
  }
  console.log('Both standalone hoodie pages, edition-specific A4s, 3D, bilingual print queue and four CAD downloads verified.');
  assert.deepEqual(errors,[]);
  const nojs=await browser.newPage({javaScriptEnabled:false});
  await nojs.goto(origin+'/merch/studio/compare.html');
  await nojs.locator('label:has([name=edition][value=hack])').click();
  assert.equal(await nojs.locator('figure:visible').count(),1);
  assert(await nojs.locator('figure:visible').innerText()==='Hack edition');
  assert.equal(await nojs.locator('.stage[tabindex]').count(),0);
  await nojs.close();
  const nogpu=await browser.newPage();
  await nogpu.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await nogpu.goto(origin+'/merch/studio/compare.html');await nogpu.locator('.stage').press('Enter');
  assert.match(await nogpu.locator('#status').innerText(),/photo/);
  assert.equal(await nogpu.locator('figure:visible').count(),2);
  console.log('Photo selection with JS disabled and fallback with GPU disabled passed.');
} finally { await browser?.close(); if (!remote) await new Promise(resolve=>server.close(resolve)); }
