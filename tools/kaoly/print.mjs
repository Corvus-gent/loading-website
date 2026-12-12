import {kaolyTask} from './compiler.mjs';
import sharp from 'sharp';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,extname} from 'node:path';
import {variants,comparisons} from '../../kaoly/merch/mock/catalog.mjs';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
  const page=await browser.newPage({javaScriptEnabled:false});
  const mime={'.html':'text/html','.css':'text/css','.webp':'image/webp'};
  await page.route('https://print.invalid/**',async route=>{
    const url=new URL(route.request().url());
    const path=join(root,url.pathname.replace(/^\/merch\//,''));
    if(extname(path)==='.webp'){
      const body=await sharp(path).resize({width:1100,withoutEnlargement:true}).jpeg({quality:86}).toBuffer();
      return route.fulfill({body,contentType:'image/jpeg'});
    }
    await route.fulfill({body:await readFile(path),contentType:mime[extname(path)]});
  });
  const plan = kaolyTask('review_pages', ['print-plan'], JSON.stringify({variants, comparisons}));
  for (const [dir, source, filename] of JSON.parse(plan)) {
    await page.goto('https://print.invalid/merch/' + dir + '/' + source);
    await page.pdf({path:join(root,dir,filename),format:'A4',preferCSSPageSize:true,printBackground:true});
  }
}finally{await browser.close()}
