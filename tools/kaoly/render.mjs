import sharp from 'sharp';
import {mkdir, readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {variants, imageKey} from '../../kaoly/merch/mock/catalog.mjs';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const dir=join(root,'ladder','images');
const size=1600;
await mkdir(dir,{recursive:true});
const seen=new Set();
for (const variant of variants) {
  for (const side of ['front','back']) {
    const key=imageKey(variant,side);
    if(seen.has(key)) continue;
    seen.add(key);
    const base=join(root,'mock','base',variant.garment+'-'+side);
    const photo=sharp(base+'.webp').resize(size,size);
    const layers=await Promise.all(variant[side].map(async name=>({input:await readFile(join(root,'mock','layers',name+'.svg'))})));
    if(layers.length) {
      const blank={create:{width:size,height:size,channels:4,background:{r:0,g:0,b:0,alpha:0}}};
      const ink=await sharp(blank).composite(layers).raw().toBuffer();
      const fold=await sharp(base+'-folds.png').resize(size,size).greyscale().raw().toBuffer();
      const warped=Buffer.alloc(ink.length);
      for(let y=1;y<size-1;y++) for(let x=1;x<size-1;x++) {
        const pos=y*size+x;
        const dx=Math.round((fold[pos+1]-fold[pos-1])*.7);
        const dy=Math.round((fold[pos+size]-fold[pos-size])*.7);
        const target=pos*4, sample=(Math.max(0,Math.min(size-1,y+dy))*size+Math.max(0,Math.min(size-1,x+dx)))*4;
        if(!ink[sample+3]) continue;
        const shade=.78+.22*Math.min(1,fold[pos]/(variant.garment==='hoodie'?60:225));
        for(let c=0;c<3;c++) warped[target+c]=Math.round(ink[sample+c]*shade);
        warped[target+3]=ink[sample+3];
      }
      photo.composite([{input:warped,raw:{width:size,height:size,channels:4}}]);
    }
    await photo.webp({quality:83}).toFile(join(dir,key+'.webp'));
    await sharp(join(dir,key+'.webp')).resize(450).webp({quality:77}).toFile(join(dir,key+'-sm.webp'));
  }
}
console.log(seen.size+' unique faces rendered at 1600 px');
