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
  for(const lang of ['fr','en']){
    const labels=[
      ...variants.map(v=>['review/'+v.id,lang==='fr'?'index.html':'en.html',v.id]),
      ...comparisons.map(c=>['ab',c.id==='ab1'?(lang==='fr'?'index.html':'en.html'):c.id+(lang==='fr'?'':'-en')+'.html',c.id])
    ];
    for(const [dir,src,id] of labels){
      await page.goto('https://print.invalid/merch/'+dir+'/'+src);
      await page.pdf({path:join(root,dir,id+'-'+lang+'.pdf'),format:'A4',preferCSSPageSize:true,printBackground:true});
    }
  }
}finally{await browser.close()}
