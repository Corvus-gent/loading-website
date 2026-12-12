import {kaolyTask} from './compiler.mjs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {variants,ladder,comparisons,imageKey} from '../../kaoly/merch/mock/catalog.mjs';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const imgs='/merch/ladder/images/';
const local=path=>join(root,path.slice('/merch/'.length));
const shot=(v,side,small=false)=>imgs+imageKey(v,side)+(small?'-sm':'')+'.webp';
const crop=new Map();
for(const v of variants) {
  let box;
  if(v.id.includes('neck'))box=[137,v.garment==='tee'?31:101,36,19];
  else if(['h1','h1-tonal'].includes(v.id))box=[158,115,46,26];
  else if(v.id==='h3')box=[129,111,52,21];
  if(box){
    const path=imgs+v.id+'-detail.webp';
    const [left,top,width,height]=box.map(n=>Math.round(n*1600/310));
    await sharp(local(shot(v,v.focus))).extract({left,top,width,height}).resize(440).webp({quality:90}).toFile(local(path));
    crop.set(v.id,path);
  }
}
const catalog = {
  variants: variants.map(v => ({
    ...v,
    images: {front: imageKey(v, 'front'), back: imageKey(v, 'back')},
    crop: crop.get(v.id) || null
  })),
  ladder, comparisons
};
kaolyTask('review_pages', [root], JSON.stringify(catalog));
const cols=4,w=380,h=227,rows=Math.ceil(variants.length/cols);
const tiles=[];
for(const [i,v] of variants.entries()){
  const x=i%cols*w,y=Math.floor(i/cols)*h;
  for(const [j,side] of ['front','back'].entries()){
    const input=await sharp(local(shot(v,side,true))).resize(185).toBuffer();
    tiles.push({input,left:x+j*187,top:y});
  }
  const label='<svg width="378" height="36"><text x="4" y="23" font-size="15" font-family="Arial">'+v.id.toUpperCase()+' · '+v.fr+'</text></svg>';
  tiles.push({input:Buffer.from(label),left:x,top:y+185});
}
await sharp({create:{width:w*cols,height:h*rows,channels:3,background:'#f8f7f3'}}).composite(tiles).webp({quality:88}).toFile(join(root,'ladder/contact.webp'));
