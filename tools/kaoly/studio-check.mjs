import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {variants} from '../../kaoly/merch/mock/catalog.mjs';

const root=fileURLToPath(new URL('../../kaoly/merch/',import.meta.url));
const html=await readFile(join(root,'studio/h2.html'),'utf8');
const asset=html.match(/name="kaoly-pack" content="\/merch\/([^"]+)"/)[1];
const pack=await readFile(join(root,asset));
assert.equal(pack.toString('ascii',0,4),'KAP1');
const size=pack.readUInt32LE(4),start=8+size;
const index=JSON.parse(pack.toString('utf8',8,start));
function get(key){const [offset,length]=index[key];assert(start+offset+length<=pack.length);return pack.subarray(start+offset,start+offset+length)}
for(const kind of ['hoodie','tee']){
 const mesh=get(kind+'.mesh'),vertices=mesh.readUInt32LE(0),indices=mesh.readUInt32LE(4);
 assert.equal(mesh.length,8+vertices*22+indices*2);assert(indices>1000);
 for(let i=8+vertices*22;i<mesh.length;i+=2)assert(mesh.readUInt16LE(i)<vertices);
}
const models=JSON.parse(get('variants.json'));assert.equal(models.length,variants.length);
for(const model of models){
 for(const side of ['front','back'])assert.equal(get(model[side]).toString('ascii',8,12),'WEBP');
 for(const suffix of ['','-en']){
  const page=await readFile(join(root,'studio',model.id+suffix+'.html'),'utf8');
  assert(page.includes('data-initial="'+model.id+'"'));
  assert(page.includes(asset));assert(page.includes('/merch/review/'+model.id+'/'));
 }
}
console.log(models.length+' models; both meshes, both languages, photo fallback and binary asset windows verified.');

const fitting=await readFile(join(root,'studio/compare.html'),'utf8');
const fittingPath=fitting.match(/name="kaoly-pack" content="\/merch\/([^"]+)"/)[1];
const fittingPack=await readFile(join(root,fittingPath));
assert(fittingPack.length<250000,'Keep the shared two-edition pack below 250 kB');
const end=8+fittingPack.readUInt32LE(4);
const fittingIndex=JSON.parse(fittingPack.toString('utf8',8,end));
assert.equal(Object.keys(fittingIndex).length,6);
assert(fittingIndex['hoodie.mesh']);
for(const page of ['compare.html','compare-en.html','hoodie-studio.html','hoodie-studio-en.html','hoodie-hack.html','hoodie-hack-en.html']){
 const content=await readFile(join(root,'studio',page),'utf8');
 assert(Buffer.byteLength(content.match(/<script type="module">([\s\S]+?)<\/script>/)[1])<15000);
 assert(content.includes(fittingPath));
}
console.log('French and English fitting rooms share one pack under 250 kB and ship under 15 kB JS.');
