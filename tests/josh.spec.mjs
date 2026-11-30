import {test,expect} from '@playwright/test';
// The unlock code is read from the JOSH_CODE repository secret, never stored in the repo.
const CODE=process.env.JOSH_CODE;
const PATHS=['/corgi/josh/','/research/corgi/josh/'];

for(const path of PATHS){
 test.describe(`user flow ${path}`,()=>{
  test('gate → prank → unlock → crow → Archie call → repo shot',async({page})=>{
   test.skip(!CODE,'Set the JOSH_CODE repository secret to run the unlocked flow.');
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(path);
   await expect(page.locator('#code')).toBeVisible();
   await expect(page.locator('#harrie')).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal scroll').toBeTruthy();
   // first attempt always fails with a prank line
   await page.fill('#code',CODE);await page.press('#code','Enter');
   await expect(page.locator('#err')).not.toHaveText('');
   await expect(page.locator('#main')).toBeHidden();
   // second attempt unlocks
   await page.fill('#code',CODE);await page.press('#code','Enter');
   await expect(page.getByRole('heading',{name:'For Josh.'})).toBeVisible({timeout:20000});
   expect(await page.locator('details.fn').evaluate(d=>d.open),'field notes folded').toBeFalsy();
   // crow flies when section 02 hits mid-screen, then Archie calls ~6 s later
   await page.evaluate(()=>document.getElementById('s-short').scrollIntoView({block:'center'}));
   await expect(page.locator('.crowfly')).toHaveCount(1,{timeout:6000});
   await expect(page.locator('#ring')).toHaveClass(/on/,{timeout:12000});
   await page.click('#accept');
   await expect(page.locator('#ft')).toHaveClass(/on/);
   await expect(page.locator('#say')).toContainText('walking',{timeout:6000});
   await page.click('#hang');
   await expect(page.locator('#ft')).not.toHaveClass(/on/);
   // starting gun hits the GitHub field
   await page.evaluate(()=>document.querySelector('section.repo').scrollIntoView({block:'center'}));
   await expect(page.locator('#ghlogin')).toHaveAttribute('placeholder',/GitHub username/,{timeout:6000});
   // ROI calculator responds
   await page.locator('#r1').fill('100000');
   await expect(page.locator('#rout')).not.toHaveText('€0');
   expect(errors,errors.join('\n')).toEqual([]);
  });
 });
}

test('wrong codes never unlock',async({page})=>{
 await page.goto('/corgi/josh/');
 for(const c of['nope','corgi','archie']){await page.fill('#code',c);await page.press('#code','Enter');await page.waitForTimeout(500)}
 await expect(page.locator('#main')).toBeHidden();
});
