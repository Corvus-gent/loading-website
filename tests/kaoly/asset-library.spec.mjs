import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import middleware from '../../middleware.js';

const pagePath = '/kaoly/assets/library/';
const host = 'kaoly.corvus.gent';
const name = 'hackathon-20-teams-selected.png';
const url = 'https://' + host + '/assets/' + name;

test('build emits the canonical original, dimensions and a small standalone page', async ({request}) => {
  const manifest = await (await request.get('/kaoly/assets/manifest.json')).json();
  const item = manifest.find(a => a.name === name);
  expect(item).toMatchObject({name,url,type:'image/png',w:1200,h:1500});
  expect(item.bytes).toBe((await (await request.get('/kaoly/assets/' + name)).body()).length);
  expect(manifest.some(a=>a.name.startsWith('library/') || a.name==='manifest.json')).toBe(false);
  const html = await (await request.get(pagePath)).text();
  expect(gzipSync(html).length).toBeLessThanOrEqual(8192);
  expect(gzipSync(html.match(/<script>([\s\S]*?)<\/script>/)[1]).length).toBeLessThanOrEqual(3072);
  expect(html).not.toContain('SITE_NAV');
});

test('both host paths pass middleware and precede the generic asset rewrite', async () => {
  const config = JSON.parse(await readFile(new URL('../../vercel.json',import.meta.url)));
  const scoped = r => r.has?.some(c=>c.type === 'host' && c.value === host);
  const rules = config.rewrites.filter(scoped);
  expect(config.redirects.filter(scoped)).toContainEqual(expect.objectContaining({source:'/',destination:'/assets/library',permanent:false}));
  for (const path of ['/', '/assets/library','/assets/library/']) {
    const reply = await middleware(new Request('https://' + host + path,{headers:{'user-agent':'curl/8'}}));
    expect(reply.headers.get('x-middleware-next')).toBe('1');
    if (path === '/') continue;
    const index = rules.findIndex(r=>r.source === path && r.destination === pagePath+'index.html');
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(rules.findIndex(r=>r.source === '/assets/:path*'));
  }
});

async function clipboardImage(page) {
  return page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    if (!item?.types.includes('image/png')) return [];
    const bitmap = await createImageBitmap(await item.getType('image/png'));
    const size = [bitmap.width,bitmap.height];
    bitmap.close();
    return size;
  });
}

test('one click copies a full-resolution PNG', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto(pagePath);
  const tile = page.locator('.tile').filter({hasText:name});
  await tile.click();
  await expect(tile.getByRole('status')).toHaveText('[ COPIED ]');
  expect(await clipboardImage(page)).toEqual([1200,1500]);
  await expect(tile.locator('.hint')).toBeHidden();
});

test('double-click downloads one byte-identical original and preserves the clipboard', async ({page,context,request}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto(pagePath);
  await page.evaluate(()=>navigator.clipboard.writeText('keep this'));
  const downloads = [];
  page.on('download',file=>downloads.push(file));
  const downloading = page.waitForEvent('download');
  await page.locator('.tile').filter({hasText:name}).dblclick();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe(name);
  expect(await readFile(await file.path())).toEqual(await (await request.get('/kaoly/assets/'+name)).body());
  await page.waitForTimeout(500);
  expect(downloads).toHaveLength(1);
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('keep this');
  await expect(page.getByRole('status')).toBeHidden();
});

test('one shared canvas covers the preview and reduced motion uses CSS', async ({page}) => {
  await page.goto(pagePath);
  const tile = page.locator('.tile').filter({hasText:name});
  const hint = tile.locator('.hint');
  await expect(page.locator('#copy-help .mouse-help')).toBeVisible();
  await expect(page.locator('#copy-help .touch-help')).toBeHidden();
  await page.locator('.buddy-guide img').evaluate(image=>image.decode());
  await expect(hint).toBeHidden();
  await tile.hover();
  await expect(hint).toBeVisible();
  await expect(hint.locator('.copy-label')).toHaveText('Copy image');
  const icon = await hint.locator('.copy-icon').boundingBox();
  const overlay = await hint.boundingBox();
  expect(icon.width).toBeGreaterThanOrEqual(60);
  expect(Math.abs(icon.x + icon.width/2 - overlay.x - overlay.width/2)).toBeLessThan(1);
  expect(await hint.locator('.copy-label').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(24);
  expect(await hint.evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
  const canvas = tile.locator('canvas');
  await expect(canvas).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(await tile.locator('img').boundingBox());
  expect(await page.locator('canvas').count()).toBe(1);
  await page.mouse.move(0,0);
  await expect(canvas).toBeHidden();
  await page.emulateMedia({reducedMotion:'reduce'});
  await tile.hover();
  await expect(tile.locator('.frame')).toHaveClass(/lowfx/);
  await expect(canvas).toBeHidden();
});

test('without GPU or image clipboard support, hover uses CSS and a click reports the link fallback', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.addInitScript(() => {
    Object.defineProperty(window,'ClipboardItem',{value:undefined});
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      return type === 'webgl' ? null : getContext.call(this,type,...args);
    };
  });
  await page.goto(pagePath);
  const tile = page.locator('.tile').filter({hasText:name});
  await tile.hover();
  await expect(tile.locator('.frame')).toHaveClass(/lowfx/);
  await expect(page.locator('canvas')).toBeHidden();
  await tile.click();
  await expect(page.getByRole('status')).toHaveText('[ LINK COPIED ]');
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(url);
});

test('the header dots follow real loading and the skeleton reserves the image space', async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  let releaseMedia, releaseStyle;
  const mediaGate = new Promise(resolve=>releaseMedia=resolve);
  const styleGate = new Promise(resolve=>releaseStyle=resolve);
  await page.route(/\/library\/previews\/.+\.avif$/, async route=>{await mediaGate;await route.continue();});
  await page.route('**/tokens.css', async route=>{await styleGate;await route.continue();});
  try {
    await page.goto(pagePath,{waitUntil:'commit'});
    const bar = page.getByRole('progressbar');
    await expect(bar).toHaveAttribute('aria-valuenow','33');
    expect((await bar.boundingBox()).width).toBeGreaterThanOrEqual(32);
    const frame = page.locator('.tile').filter({hasText:name}).locator('.frame');
    await expect(frame).toHaveClass(/pending/);
    const before = await frame.boundingBox();
    releaseStyle();
    await expect(bar).toHaveAttribute('aria-valuenow','67');
    await page.evaluate(()=>document.fonts.ready);
    releaseMedia();
    await expect(bar).toHaveAttribute('aria-valuenow','100');
    await expect(frame).not.toHaveClass(/pending/);
    expect(await frame.boundingBox()).toEqual(before);
  } finally {releaseStyle();releaseMedia();}
});

test('failed resources finish the indicator and leave the original link available', async ({page}) => {
  await page.route('**/tokens.css',route=>route.abort());
  await page.route(/\/library\/previews\/.+\.avif$/,route=>route.abort());
  await page.goto(pagePath);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow','100');
  const tile = page.locator('.tile').filter({hasText:name});
  await expect(tile).toHaveAttribute('href',url);
  await expect(tile.locator('.frame')).toHaveClass(/failed/);
});

test('keyboard focus shows the large copy cue and Enter confirms in the frame', async ({page,context}) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.goto(pagePath);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('switch',{name:'File info'})).toBeFocused();
  await page.keyboard.press('Tab');
  const tile = page.locator('.tile:focus-visible'), hint = tile.locator('.hint');
  await expect(hint).toBeVisible();
  await expect(hint.locator('.copy-icon')).toBeVisible();
  await expect(hint.locator('.copy-label')).toHaveText('Copy image');
  await page.keyboard.press('Enter');
  await expect(tile.getByRole('status')).toHaveText('[ COPIED ]');
  expect(await clipboardImage(page)).toEqual([1200,1500]);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'Download '+name})).toBeFocused();
});

test.describe('touch', () => {
  test.use({hasTouch:true, isMobile:true, viewport:{width:360,height:640}});
  test('shows the copy action before the first tap', async ({page,context}) => {
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await page.goto(pagePath);
    const tile = page.locator('.tile').filter({hasText:name}), hint = tile.locator('.hint');
    await expect(page.locator('#copy-help .touch-help')).toBeInViewport();
    await expect(page.locator('#copy-help .mouse-help')).toBeHidden();
    await expect(page.locator('.buddy-guide img')).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
    await expect(hint).toBeVisible();
    await expect(hint.locator('.copy-icon')).toBeHidden();
    await expect(hint.locator('.copy-label')).toHaveText('Copy image');
    expect(await hint.locator('.copy-label').evaluate(el=>getComputedStyle(el,'::before').content)).toContain('Tap to');
    await tile.tap();
    await expect(tile.getByRole('status')).toHaveText('[ COPIED ]');
    expect(await clipboardImage(page)).toEqual([1200,1500]);
  });
  test('two taps start a download of the original', async ({page,context}) => {
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await page.goto(pagePath);
    const tile = page.locator('.tile').filter({hasText:name});
    const box = await tile.boundingBox();
    const downloading = page.waitForEvent('download');
    await page.touchscreen.tap(box.x+20,box.y+20);
    await page.touchscreen.tap(box.x+20,box.y+20);
    expect((await downloading).suggestedFilename()).toBe(name);
  });
});


test('File info starts off and toggles metadata across the grid', async ({page}) => {
  await page.goto(pagePath);
  const control = page.getByRole('switch',{name:'File info'});
  const grid = page.locator('#asset-grid'), tile = grid.locator('.tile').filter({hasText:name});
  // Exercise several tiles even when the real manifest contains only the launch asset.
  await tile.evaluate(el=>el.after(el.cloneNode(true)));
  const captions = grid.locator('.caption'), details = grid.locator('.file-meta');
  const count = await captions.count();
  await expect(control).not.toBeChecked();
  await expect(tile.first().locator('.caption')).toHaveText(name.toUpperCase(),{useInnerText:true});
  await expect(details.filter({visible:true})).toHaveCount(0);
  await page.getByText('File info',{exact:true}).click();
  await expect(control).toBeChecked();
  await expect(details.filter({visible:true})).toHaveCount(count);
  await expect(tile.first().locator('.caption')).toHaveText(name.toUpperCase()+' · 1200×1500 · 122 KB',{useInnerText:true});
  await control.press('Space');
  await expect(control).not.toBeChecked();
  await expect(details.filter({visible:true})).toHaveCount(0);
  await expect(captions.filter({visible:true})).toHaveCount(count);
});
