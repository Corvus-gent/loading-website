import sharp from 'sharp';
import {writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {garmentMesh} from './studio-mesh.mjs';
import {variants,imageKey} from '../../kaoly/merch/mock/catalog.mjs';
export async function packStudio(){
  const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
  const dir=join(root,'studio');
  const size=768;
  const index={},chunks=[];
  let offset=0;
  function add(key,bytes,type){
   index[key]=[offset,bytes.length,type];chunks.push(bytes);offset+=bytes.length;
  }
  async function raw(file){return sharp(file).resize(size,size).removeAlpha().raw().toBuffer()}
  function nearestFabric(base,kind){
   const count=size*size,nearest=new Int32Array(count).fill(-1),dist=new Uint16Array(count).fill(65535);
   // Extend fabric past the image silhouette so oblique UVs never pick up the photographic backdrop.
   for(let i=0;i<count;i++){
    const r=base[i*3],b=base[i*3+2];
    if(kind==='hoodie'?r<104&&b<136:r>207 && r-b>7){nearest[i]=i;dist[i]=0}
   }
   function step(p,q,cost){
    const next=dist[q]+cost;
    if(next<dist[p]){dist[p]=next;nearest[p]=nearest[q]}
   }
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const p=y*size+x;
    if(x)step(p,p-1,3);
    if(y){step(p,p-size,3);if(x)step(p,p-size-1,4);if(x+1<size)step(p,p-size+1,4)}
   }
   for(let y=size-1;y>=0;y--)for(let x=size-1;x>=0;x--){
    const p=y*size+x;
    if(x+1<size)step(p,p+1,3);
    if(y+1<size){step(p,p+size,3);if(x)step(p,p+size-1,4);if(x+1<size)step(p,p+size+1,4)}
   }
   return nearest;
  }
  await mkdir(dir,{recursive:true});
  for(const kind of ['hoodie','tee']){
   add(kind+'.mesh',garmentMesh(kind),'application/octet-stream');
   for(const side of ['front','back']){
    const base=await raw(join(root,'mock/base',kind+'-'+side+'.webp'));
    const nearest=nearestFabric(base,kind);
    for(const key of new Set(variants.filter(v=>v.garment===kind).map(v=>imageKey(v,side)))){
     const source=await raw(join(root,'ladder/images',key+'.webp'));
     const padded=Buffer.alloc(source.length);
     for(let p=0;p<nearest.length;p++){
      const q=nearest[p]*3;
      for(let k=0;k<3;k++)padded[3*p+k]=source[q+k];
     }
     const bytes=await sharp(padded,{raw:{width:size,height:size,channels:3}}).webp({quality:82}).toBuffer();
     add(key+'.webp',bytes,'image/webp');
    }
   }
  }
  const meta=variants.map(v=>({id:v.id,fr:v.fr,en:v.en,kind:v.garment,front:imageKey(v,'front')+'.webp',back:imageKey(v,'back')+'.webp'}));
  add('variants.json',Buffer.from(JSON.stringify(meta)),'application/json');
  const manifest=Buffer.from(JSON.stringify(index)),header=Buffer.from('KAP1....');
  header.writeUInt32LE(manifest.length,4);
  const pack=Buffer.concat([header,manifest,...chunks]);
  const hash=createHash('sha256').update(pack).digest('hex').slice(0,16);
  await mkdir(join(dir,'immutable'),{recursive:true});
  await writeFile(join(dir,'immutable','studio.'+hash+'.bin'),pack);
  console.log('studio.'+hash+'.bin',pack.length+' bytes');
  return 'studio.'+hash+'.bin';
}
