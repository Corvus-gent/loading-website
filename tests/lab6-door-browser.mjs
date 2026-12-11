import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {once} from 'node:events';
import {chromium, devices} from 'playwright';
import {createCanvas, loadImage} from '@napi-rs/canvas';

const out = resolve(process.env.LAB6_REVIEW_DIR || 'test-results/lab6');
await mkdir(out, {recursive: true});
const password = 'local-vip-fixture';
const code = 'local-overview-fixture';
process.env.RESEARCH_GATE_SESSION_SECRET = 'local-lab6-fixture';
process.env.RESEARCH_GATE_PASSWORD = password;
process.env.RESEARCH_CODE_HASH = createHash('sha256').update('lab6code:' + code).digest('hex');
const {mintSession, researchGate} = await import('../research-gate.js');
const mime = {css:'text/css', js:'text/javascript', png:'image/png', woff2:'font/woff2', html:'text/html'};
const requests = [];
const pass = '131337';
const address = 'fixture@corvus.gent';
const invitation = 'fixture-invite';

function json(res, status, data, headers = {}) {
  res.writeHead(status, {'Content-Type':'application/json', 'Cache-Control':'no-store', ...headers});
  res.end(JSON.stringify(data));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + req.headers.host);
    const path = url.pathname;
    requests.push(path);
    const bytes = [];
    for await (const chunk of req) bytes.push(chunk);
    const body = bytes.length ? Buffer.concat(bytes) : undefined;
    if (path === '/api/access') {
      assert.equal(req.headers.origin, url.origin);
      const input = JSON.parse(body);
      if (input.step === 'invite') {
        if (input.code !== invitation) return json(res, 400, {error:'wrong'});
        return json(res, 200, {ok:true}, {'Set-Cookie':await mintSession('full')});
      }
      assert.equal(input.email, address);
      if (input.step !== 'verify') return json(res, 200, {ok:true});
      if (input.code !== pass) return json(res, 400, {error:'wrong'});
      return json(res, 200, {ok:true}, {'Set-Cookie':await mintSession('full')});
    }
    if (path === '/api/recap-auth') {
      assert.equal(JSON.parse(body).secret, 'local-owner-fixture');
      return json(res, 200, {ok:true}, {'Set-Cookie':'fixture-owner=1; Path=/; HttpOnly; SameSite=Strict'});
    }
    if (path === '/api/stats' && url.searchParams.has('researchAccess')) {
      if (!req.headers.cookie?.includes('fixture-owner=1')) return json(res, 401, {error:'sign in'});
      return json(res, 200, {
        invites: [{id:'mock-id', expires:Date.now()+3600000}], crew: true, rules:'@corvus.gent', activity:[{date:'2026-12-10',counts:{'pass-request':4,opened:2}}],
      });
    }
    if (path === '/research' || /^\/6\/research(?:\/|$)/.test(path)) {
      const result = await researchGate(new Request(url, {method:req.method, headers:req.headers, body}));
      if (result.headers.get('x-middleware-next') !== '1') {
        res.writeHead(result.status, Object.fromEntries(result.headers));
        return res.end(await result.text());
      }
      const heading = path === '/6/research/cv/' ? 'Lab 6 overview fixture' : 'Lab 6 VIP fixture';
      res.writeHead(200, {
        'Content-Type':'text/html',
        'Cache-Control':'private, no-store',
        'X-Robots-Tag':'noindex,nofollow',
      });
      return res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/lab6/door.css"><main><h1>${heading}</h1><p>Mock content for browser evidence.</p></main>`);
    }
    const file = path === '/admin/research' ? 'public/research-admin/index.html' :
      path.startsWith('/lab6/') ? 'public' + path :
        path === '/js/site/lab6/admin.js' || path === '/6/lab6-door-sw.js' ? '.' + path : null;
    if (!file) { res.writeHead(404); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type':mime[file.split('.').at(-1)]});
    res.end(data);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500);
    res.end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.LAB6_CHROMIUM || undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'],
});
const viewports = [[390,844],[834,1194],[1440,1000]];
const gate = '/6/research/';
const nav = (page, path = gate) => page.goto(origin + path);
const shot = (page, name) => page.screenshot({path: resolve(out, name + '.png'), fullPage:true});
const errors = page => {
  const found = [];
  page.on('pageerror', error => found.push(error.message));
  return found;
};

try {
  if (!process.env.LAB6_PERF_ONLY) {
    for (const [width, height] of viewports) {
      const context = await browser.newContext(width === 390
        ? {...devices['Pixel 7'], viewport:{width,height}, deviceScaleFactor:2}
        : {viewport:{width,height}, deviceScaleFactor:2});
      const page = await context.newPage();
      const found = errors(page);
      const response = await nav(page);
      assert.ok(response.headers()['content-security-policy'].includes("'strict-dynamic'"));
      await page.locator('[data-renderer=webgl2][data-ready=true]').waitFor();
      assert.equal(await page.locator('canvas').evaluate(canvas => canvas.width), width < 724 ? 400 : 640);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(requests.some(p => /\/fm-/.test(p)), false, 'FM must not load before click');
      await shot(page, 'door-' + width);
      assert.equal(await page.locator('#word').count(), 0);
      await page.getByRole('link', {name:'Enter a password'}).click();
      const passwordField = page.getByLabel('Password', {exact:true});
      await passwordField.focus();
      await shot(page, 'login-' + width);
      await passwordField.fill('wrong');
      await passwordField.press('Enter');
      await page.getByText('The door stayed closed.', {exact:false}).waitFor();
      await nav(page, gate + '?code=' + code);
      await page.waitForURL(origin + gate);
      const word = page.getByLabel('Access code', {exact:true});
      const eye = page.getByRole('button', {name:'Show access code'});
      assert.equal(await word.inputValue(), code);
      assert.equal(await word.getAttribute('type'), 'password');
      assert.equal(await word.getAttribute('readonly'), '');
      assert.equal(await eye.locator('span').evaluate(icon => getComputedStyle(icon).animationDelay), '3s');
      await eye.press('Enter');
      assert.equal(await word.getAttribute('type'), 'text');
      await eye.press('Enter');
      assert.equal(await word.getAttribute('type'), 'password');
      assert.equal(await word.evaluate(input => new FormData(input.form).get('key')), code);
      const submittedCode = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/6/research'));
      await page.getByRole('button', {name:'Enter',exact:true}).press('Enter');
      assert.equal((await submittedCode).status(), 303);
      await page.getByRole('heading', {name:'Lab 6 overview fixture'}).waitFor();
      await shot(page, 'overview-' + width);
      await context.clearCookies();
      await nav(page);
      const tab = page.getByRole('tab', {name:'Internal'});
      await tab.focus();
      await tab.press('ArrowRight');
      assert.equal(await page.getByRole('tab', {name:'External'}).getAttribute('aria-selected'), 'true');
      const invite = page.getByLabel('Invite code');
      await invite.fill('wrong');
      await invite.press('Enter');
      await page.getByText('Wrong or expired invite.', {exact:false}).waitFor();
      await invite.fill(invitation);
      await invite.press('Enter');
      await page.getByRole('heading', {name:'Lab 6 VIP fixture'}).waitFor();
      await context.clearCookies();
      await nav(page);
      const email = page.locator('#panel-internal').getByLabel('Email');
      await email.fill(address);
      await email.press('Enter');
      const otp = page.locator('#panel-internal').getByLabel('Six-digit pass');
      await otp.waitFor();
      assert.ok(await otp.evaluate(element => document.activeElement === element));
      await otp.fill('000000');
      await otp.press('Enter');
      await page.getByText('Wrong or expired pass.', {exact:false}).waitFor();
      await otp.fill(pass);
      await otp.press('Enter');
      await page.getByRole('heading', {name:'Lab 6 VIP fixture'}).waitFor();
      await shot(page, 'vip-' + width);
      await nav(page, '/admin/research');
      await page.getByLabel('Owner password').fill('local-owner-fixture');
      await page.getByLabel('Owner password').press('Enter');
      await page.getByRole('heading',{name:'Guest invites'}).waitFor();
      await page.getByText('mock-id',{exact:false}).waitFor();
      await shot(page, 'admin-' + width);
      assert.deepEqual(found, []);
      await context.close();
    }

    const reduced = await browser.newPage({reducedMotion:'reduce', viewport:{width:390,height:844}});
    await nav(reduced);
    await reduced.locator('picture img').evaluate(img => img.decode());
    assert.equal(await reduced.locator('canvas').count(), 0);
    await shot(reduced, 'reduced-motion');
    await reduced.close();

    const keyboard = await browser.newPage({viewport:{width:834,height:960}});
    await nav(keyboard, '/research');
    await keyboard.keyboard.press('Tab');
    assert.equal(await keyboard.evaluate(() => document.activeElement.textContent), 'Corvus');
    await keyboard.keyboard.press('Tab');
    assert.equal(await keyboard.evaluate(() => document.activeElement.textContent), 'Harbour FM');
    await keyboard.keyboard.press('Enter');
    await keyboard.waitForFunction(() => document.activeElement?.getAttribute('aria-pressed') === 'true');
    assert.ok(requests.some(path => /\/fm-/.test(path)), 'FM loaded from its own chunk');
    await keyboard.keyboard.press('Enter');
    await keyboard.keyboard.press('Tab');
    assert.equal(await keyboard.evaluate(() => document.activeElement.id), 'word');
    await keyboard.keyboard.type(password);
    await keyboard.keyboard.press('Enter');
    await keyboard.getByRole('heading', {name:'Lab 6 VIP fixture'}).waitFor();
    await shot(keyboard, 'keyboard-only');
    await keyboard.close();

    const comparison = await browser.newPage({viewport:{width:1440, height:900}, deviceScaleFactor:2});
    await comparison.addInitScript(() => {
      const draw = WebGL2RenderingContext.prototype.drawArrays;
      WebGL2RenderingContext.prototype.drawArrays = function(...args) {
        draw.apply(this, args);
        if (window.firstDoorFrame) return;
        const {drawingBufferWidth: width, drawingBufferHeight: height} = this;
        const pixels = new Uint8Array(width * height * 4);
        this.readPixels(0, 0, width, height, this.RGBA, this.UNSIGNED_BYTE, pixels);
        window.firstDoorFrame = {width, height, pixels: Array.from(pixels)};
      };
    });
    await nav(comparison);
    await comparison.waitForFunction(() => window.firstDoorFrame);
    const {width, height, pixels} = await comparison.evaluate(() => window.firstDoorFrame);
    const reference = await loadImage('public/lab6/door-wide.png');
    assert.equal(width, reference.width);
    assert.equal(height, reference.height);
    const referenceCanvas = createCanvas(width, height);
    const referenceContext = referenceCanvas.getContext('2d');
    referenceContext.drawImage(reference, 0, 0);
    const expected = referenceContext.getImageData(0, 0, width, height).data;
    let changed = 0, beyondRounding = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const a = (y * width + x) * 4, b = ((height - 1 - y) * width + x) * 4;
        const delta = Math.max(...[0, 1, 2].map(channel => Math.abs(expected[a+channel] - pixels[b+channel])));
        if (delta > 0) changed++;
        if (delta > 2) beyondRounding++;
      }
    }
    const match = 1 - changed / (width * height);
    console.log(`Lab 6 first GPU frame vs reference: ${(match * 100).toFixed(2)}% exact, ${beyondRounding} pixels differ by more than two levels.`);
    assert.ok(match > 0.99 && beyondRounding < width * height * 0.001, 'GPU first frame retains the reference composition');
    await comparison.close();

    const fallback = await browser.newPage();
    await fallback.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
      };
    });
    await nav(fallback);
    const poster = fallback.locator('[data-lab6-scene] picture img');
    await poster.waitFor({state:'visible'});
    assert.ok(await poster.evaluate(img => img.complete && img.naturalWidth > 0));
    assert.equal(await fallback.locator('[data-lab6-scene] canvas').count(), 0);
    await fallback.close();

    const offline = await browser.newPage({reducedMotion:'reduce'});
    await nav(offline);
    await offline.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await offline.reload();
    await offline.waitForFunction(async () => (await Promise.all((await caches.keys()).map(async key =>
      (await caches.open(key)).keys()))).flat().some(request => request.url.includes('door-wide.png')));
    assert.equal(await offline.evaluate(async () => {
      const keys = await caches.keys();
      const entries = (await Promise.all(keys.map(async key => (await caches.open(key)).keys()))).flat();
      return entries.every(request => new URL(request.url).pathname.startsWith('/lab6/'));
    }), true, 'Worker must never cache HTML or private requests');
    await offline.close();

  }

  const perf = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  const cdp = await perf.context().newCDPSession(perf);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline:false, latency:60, downloadThroughput:4_000_000/8, uploadThroughput:1_000_000/8,
    connectionType:'cellular4g',
  });
  await cdp.send('Emulation.setCPUThrottlingRate', {rate:4});
  await perf.addInitScript(() => {
    window.lab6Metrics = {lcp:0, cls:0, frames:[], shifts:[]};
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) window.lab6Metrics.lcp = entry.startTime;
    }).observe({type:'largest-contentful-paint', buffered:true});
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) {
        window.lab6Metrics.cls += entry.value;
        window.lab6Metrics.shifts.push({
          value:entry.value,
          at:entry.startTime,
          nodes:entry.sources.map(source => ({
            name:source.node?.nodeName,
            id:source.node?.id,
            className:source.node?.className,
            from:source.previousRect.toJSON(),
            to:source.currentRect.toJSON()
          }))
        });
      }
    }).observe({type:'layout-shift', buffered:true});
    const next = requestAnimationFrame;
    window.requestAnimationFrame = callback => next(timestamp => {
      const start = performance.now();
      callback(timestamp);
      if (document.querySelector('[data-ready=true]')) window.lab6Metrics.frames.push(performance.now()-start);
    });
  });
  const done = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.start', {categories:'devtools.timeline,blink.user_timing',transferMode:'ReturnAsStream'});
  await nav(perf);
  await perf.locator('[data-renderer=webgl2][data-ready=true]').waitFor();
  await perf.waitForFunction(() => window.lab6Metrics.frames.length >= 180);
  await cdp.send('Tracing.end');
  const {stream} = await done;
  let trace = '';
  for (;;) {
    const part = await cdp.send('IO.read', {handle:stream});
    trace += part.data;
    if (part.eof) break;
  }
  await cdp.send('IO.close', {handle:stream});
  await writeFile(resolve(out,'lab6-trace.json'),trace);
  const {lcp, cls, frames, shifts} = await perf.evaluate(() => window.lab6Metrics);
  frames.sort((a,b) => a-b);
  const summary = {lcpMs:lcp, cls, cpuFrameP95Ms:frames[Math.floor(frames.length*.95)], maxCpuFrameMs:frames.at(-1), samples:frames.length};
  assert.ok(lcp > 0);
  if (cls) console.log('Unexpected layout shifts:', JSON.stringify(shifts));
  await writeFile(resolve(out,'metrics.json'),JSON.stringify(summary,null,2));
  console.log('Lab 6 4× CPU, 60 ms RTT, 4 Mbps down:', summary);
  assert.equal(cls, 0);
  assert.ok(lcp < 1500, `LCP exceeded 1500 ms: ${lcp}`);
  assert.ok(summary.cpuFrameP95Ms < 4, `Frame CPU p95 exceeded 4 ms: ${summary.cpuFrameP95Ms}`);
  console.log('Lab 6 desktop/mobile, keyboard, reduced motion, fallback and on-demand FM checks passed.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
