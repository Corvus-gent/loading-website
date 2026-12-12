import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin=process.argv[2]||'https://kaoly.corvus.gent';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
try {
 for(const path of ['/merch/studio/hoodie-studio.html','/merch/studio/hoodie-hack-en.html','/merch/shop/hoodie-hack.html','/merch/shop/long-way-home.html']){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const failures=[];page.on('pageerror',err=>errors.push(String(err)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('response',r=>{if(r.status()>=400)failures.push([r.status(),r.url()])});
  await page.addInitScript(()=>{window.draws=0;const gl=WebGL2RenderingContext.prototype,draw=gl.drawElements;gl.drawElements=function(...a){window.draws++;return draw.apply(this,a)};});
  await page.goto(origin+path);const stage=page.locator('.stage,.gallery[data-kind]').first();
  assert.equal(await page.getByText('Tourner en 3D',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>window.draws),0);
  await stage.hover({position:{x:50,y:50}});
  await page.waitForFunction(()=>window.draws>0);await page.locator('.live').waitFor();
  await page.waitForTimeout(330);const before=await page.locator('canvas').screenshot();
  const box=await stage.boundingBox(),x=box.x+box.width*.3,y=box.y+55;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+80,y+2,{steps:5});await page.mouse.up();
  assert(!before.equals(await page.locator('canvas').screenshot()));
  const count=await page.evaluate(()=>window.draws);await page.mouse.wheel(70,0);await page.waitForFunction(c=>window.draws>c,count);
  await stage.press('Escape');await page.waitForFunction(()=>!document.querySelector('.live'));await stage.press('ArrowRight');await page.locator('.live').waitFor();
  await page.waitForTimeout(250);const idle=await page.evaluate(()=>window.draws);await page.waitForTimeout(170);assert.equal(await page.evaluate(()=>window.draws),idle);
  assert.deepEqual(failures,[]);await page.close();console.log(path,'hover, drag, scroll, keyboard, idle');
 }
 const mobile=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:360,height:720},reducedMotion:'reduce'});
 await mobile.goto(origin+'/merch/studio/hoodie-studio.html');
 const stage=mobile.locator('.stage');await stage.scrollIntoViewIfNeeded();
 const cdp=await mobile.context().newCDPSession(mobile);
 async function swipe(dx,dy){const box=await stage.boundingBox(),x=box.x+box.width*.42,y=box.y+box.height*.52;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/8,y:y+dy*i/8}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await swipe(0,-80);assert.equal(await mobile.locator('.live').count(),0);await swipe(100,0);await mobile.locator('.live').waitFor();
 assert.equal(await mobile.locator('canvas').evaluate(x=>getComputedStyle(x).transitionDuration),'0s');
 const nogpu=await browser.newPage();await nogpu.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
 await nogpu.goto(origin+'/merch/studio/hoodie-studio.html');await nogpu.locator('.stage').press('Enter');await nogpu.getByRole('status').filter({hasText:'photo'}).waitFor();
 assert.deepEqual(errors,[]);console.log('360 touch, reduced motion and GPU fallback OK');
} finally {await browser.close();}
