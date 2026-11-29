import {test, expect} from '@playwright/test';

test('crow benchmark shows measured lanes, token boundaries and the seat map',async ({page})=>{
  const heavy=[];
  page.on('request',r=>{if(r.url().includes('three@')||r.url().endsWith('/space.js'))heavy.push(r.url());});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/crow-code');
  const race=page.locator('#token-race');
  await race.scrollIntoViewIfNeeded();
  await expect(race).toHaveClass(/go/);
  await expect(race.locator('.lane')).toHaveCount(8);
  await expect(race.locator('.lowest')).toHaveText('Crow code19');
  await expect(page.locator('#rain-count')).toHaveText('19 tokens');
  await page.locator('[data-model="cl100k_base"]').first().click();
  await expect(race.locator('.lowest')).toHaveText('Terse English23');
  await expect(page.locator('[data-model="cl100k_base"]').last()).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#token-rain button')).toHaveCount(27);
  const table=page.locator('table[aria-labelledby="results"] tbody tr');
  for(const [option,base] of [['o200k_base',2],['cl100k_base',3]]){
    await page.locator('[data-model="'+option+'"]').last().click();
    for(const row of await table.all()){
      await page.locator('#encoding').selectOption(await row.locator('th').innerText());
      await expect(page.locator('#token-rain button')).toHaveCount(Number(await row.locator('td').nth(base-1).textContent()));
    }
  }
  await page.locator('#encoding').selectOption('Braille');
  const tiles=page.locator('#token-rain button');
  await tiles.first().focus();
  await page.keyboard.press('End');
  await expect(tiles.last()).toBeFocused();
  await expect(page.locator('#token-detail')).toContainText('Token 104 · ID');
  await expect(page.locator('#brain-map .seat-edge')).toHaveCount(10);
  await expect(page.locator('#brain-map')).toContainText('Ollama');
  await page.locator('#brain-map').scrollIntoViewIfNeeded();
  if (await page.evaluate(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    await expect(page.locator('#brain-map')).toHaveClass(/running/);
    await page.getByRole('button',{name:'Pause pulses'}).click();
  }
  await expect(page.locator('#brain-map')).not.toHaveClass(/running/);
  await expect(page.locator('.planned-tiles small')).toHaveText(Array(4).fill('Coming soon'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(heavy).toEqual([]);
  await page.route('**/three@*/**',route=>route.abort());
  await page.getByRole('button',{name:'Explore in 3D'}).click();
  await expect(page.locator('#brain-status')).toContainText('3D is unavailable');
  await expect(page.locator('#brain-map')).toBeVisible();
  expect(errors).toEqual([]);
});

test('crow benchmark respects reduced motion and can replay the handoff',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/crow-code');
  await expect(page.locator('#token-race .lane')).toHaveCount(8);
  await expect(page.locator('#zip-count')).toHaveText('19');
  await expect(page.locator('#replay')).toBeHidden();
  await expect(page.locator('#brain-pause')).toBeHidden();
  expect(await page.locator('.packet-core').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#replay').click();
  await expect(page.locator('.transmission')).toHaveClass(/wire-running/);
  await expect(page.locator('#zip-count')).toHaveText('19');
  await expect(page.locator('.briefs .lang b')).toHaveText(['Codex','Grok','DeepSeek']);
});
test.describe('crow benchmark plain HTML',()=>{
  test.use({javaScriptEnabled:false});
  test('the ungated paper retains the full table',async ({page})=>{
    expect((await page.goto('/crow-code')).status()).toBe(200);
    await page.getByRole('link',{name:'Read the full benchmark table'}).click();
    const rows=page.locator('table[aria-labelledby="results"] tbody tr');
    await expect(rows).toHaveCount(10);
    await expect(rows.filter({hasText:'Crow code (zh)'}).locator('td')).toHaveText(['32','19','27']);
    await expect(page.locator('.explorer')).toBeHidden();
  });
});
