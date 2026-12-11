const assert=require("node:assert/strict");
const { chromium }=require(process.env.CORVUS_PLAYWRIGHT || "@playwright/test");
(async()=>{
  const base=process.argv[2],browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined});
  try {
    const page=await browser.newPage({viewport:{width:360,height:800}});
    await page.goto(base+"/kaoly/preview/index.html");
    assert.equal(await page.title(),"KAOLY · Studio preview");
    await page.getByText("Read the 20 controls").click();
    await page.waitForFunction(()=>document.querySelectorAll("#controls li").length===20);
    const btn=page.getByRole("link",{name:"Open Tom’s invite"});
    await btn.focus();await page.keyboard.press("j");
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute("href")),"#ranking");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    for(const [name,signature] of [["organisers.gif","GIF89a"],["travel.zip","PK"]]){
      const res=await page.request.get(base+"/kaoly/preview/"+name);assert.equal(res.status(),200);
      assert((await res.body()).subarray(0,signature.length).toString()===signature);
    }
    await page.locator("video").evaluate(async v=>{v.muted=true;await v.play();});
    assert.equal(await page.locator("video").evaluate(v=>v.duration),25.5);
    console.log("PASS mobile layout, keyboard focus, 20 controls, playable film, GIF and offline ZIP");
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
