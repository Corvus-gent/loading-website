import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
const base=process.argv[2]||'https://kaoly.corvus.gent', screenshots=process.argv[3];
if(screenshots)await mkdir(screenshots,{recursive:true});
const browser=await chromium.launch();
const errors=[];
try {
 for(const [width,en] of [[360,true],[1280,false]]){
  const suffix=en?'-en':'';
  const context=await browser.newContext({viewport:{width,height:820},permissions:['clipboard-read','clipboard-write']});
  const page=await context.newPage(), requests=[];
  page.on('pageerror',err=>errors.push(String(err)));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.on('request',r=>{if(r.url().startsWith(base))requests.push(new URL(r.url()).pathname)});
  const url=base+'/merch/designs/'+(en?'en.html':'');
  assert.equal((await page.goto(url)).status(),200);
  const card=page.locator('.file-card').first();
  await card.locator('.share').waitFor();
  await page.waitForFunction(()=>document.querySelector('.file-card img').naturalWidth>0);
  assert.equal(await page.locator('.file-card').count(),32);
  assert.equal(requests.filter(p=>p.endsWith('.bin')).length,1);
  assert.equal(requests.filter(p=>/\.(webp|svg|css)$/.test(p)).length,0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await card.locator('.share button').last().click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),base+'/merch/designs/long-way-front.svg');
  const pending=page.waitForEvent('download');await card.locator('button[data-file]').click();const draft=await pending;
  assert.equal(draft.suggestedFilename(),'kaoly-long-way-front.eml');
  const mime=(await readFile(await draft.path())).toString();assert.equal((mime.match(/Content-Disposition: attachment/g)||[]).length,2);
  assert(mime.includes('.webp"')&&mime.includes('.svg"'));
  if(screenshots)await page.locator('.file-body').first().scrollIntoViewIfNeeded();
  if(screenshots)await page.screenshot({path:screenshots+'/downloads-'+width+'.png'});
  await page.locator('.archive summary').click();assert(await page.locator('.archive .share').first().isVisible());
  await page.locator('header a[href$="library'+suffix+'.html"]').click();
  for(const [slug,count] of [['library',4],['design-files',81]]){
    if(slug!=='library')await page.locator('.library-tabs a[href$="design-files'+suffix+'.html"]').click();
    assert.equal(await page.locator('.files li').count(),count);
    await page.waitForFunction(()=>[...document.querySelectorAll('img[data-merch-asset]')].every(i=>i.naturalWidth>0));
    const packPath=await page.locator('meta[name=kaoly-pack]').getAttribute('content');
    assert.equal(requests.filter(p=>p===packPath).length>=1,true);
    const ref=await page.request.get(base+packPath);assert.equal(ref.status(),200);
    const pack=await ref.body(),start=8+pack.readUInt32LE(4),index=JSON.parse(pack.toString('utf8',8,start));
    assert.equal(Object.keys(index).length,count);
    if(slug==='library'&&screenshots)await page.locator('.tiles').screenshot({path:screenshots+'/assets-'+width+'.png'});
    const manifest=page.locator('.manifest');if(!await manifest.evaluate(el=>el.open))await manifest.locator('summary').click();
    const search=page.getByRole('searchbox');await search.fill('no-matching-file');assert(await page.locator('.empty').isVisible());await search.fill('');
    const row=page.locator('.files a').first();
    const key=await row.getAttribute('data-file-key');
    const pendingFile=page.waitForEvent('download');await row.click();const dl=await pendingFile;
    const [offset,bytes]=index[key];assert((await readFile(await dl.path())).equals(pack.subarray(start+offset,start+offset+bytes)));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===1280){
      const links=await page.locator('.files a').evaluateAll(as=>as.map(a=>[a.dataset.fileKey,a.href]));
      for(let i=0;i<links.length;i+=8){
       await Promise.all(links.slice(i,i+8).map(async([key,href])=>{
         const file=await page.request.get(href);assert.equal(file.status(),200,key);
         const [offset,size]=index[key];assert((await file.body()).equals(pack.subarray(start+offset,start+offset+size)),key);
       }));
      }
    }
  }
  console.log(width,en?'en':'fr','design actions + MIME, 4 collection assets and 81 design assets checked');
  await context.close();
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:360,height:800}});
 await nojs.goto(base+'/merch/designs/library.html');
 assert(await nojs.locator('.tile noscript img').first().evaluate(i=>i.naturalWidth>0));
 assert.equal(await nojs.locator('.pack-head a').getAttribute('download'),'');
 assert.deepEqual(errors,[]);
 console.log('Direct bytes match both manifests. No browser errors. HTML fallback OK.');
} finally {await browser.close();}
