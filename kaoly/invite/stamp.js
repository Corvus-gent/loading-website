import { makeGPU } from "./stamp-gpu.js";
import { paintParis } from "./paris.js";
import { LAYOUT as layout } from "./stamp-layout.js";

const W = 240, H = 300, WORLD = 480, TAU = Math.PI * 2;
const palette = ["#1A1214","#7F8D78","#A9C7D3","#EBE6E7","#DC0C07","#D6CFD1"];
const rgb = palette.map(hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
const bayer = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
const clamp = (v,lo,hi) => Math.min(hi,Math.max(lo,v));
function fnv(seed) {
  let h=2166136261;
  for(const byte of new TextEncoder().encode(String(seed))) h=Math.imul(h^byte,16777619);
  return h>>>0;
}
function mulberry32(s) {
  return () => {
    let n=s+=0x6D2B79F5;
    n=Math.imul(n^(n>>>15),n|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return ((n^(n>>>14))>>>0)/4294967296;
  };
}
function hash32(seed,x,y) {
  let h=seed^Math.imul(x+1,0x9e3779b1)^Math.imul(y+1,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}
const material = {sky:6,snow:7,shadow:8,horizon:9,hole:10};
function makeWorld(seed) {
  const key=fnv(seed), random=mulberry32(key);
  const phase=random()*TAU;
  const phases=[random()*TAU,random()*TAU,random()*TAU];
  const periods=[160,96,240].map(p=>p*(0.8+0.4*random()));
  const packed=new Uint8Array(WORLD*4);
  const rail=new Uint8Array(WORLD);
  const dunes=Array.from({length:3},()=>new Uint8Array(WORLD));
  const map=new Uint8Array(WORLD*H).fill(3);
  for(let x=0;x<WORLD;x++) {
    rail[x]=Math.round(207+6*Math.sin(TAU*x/WORLD+phase));
    [186,195,228].forEach((base,j)=>{dunes[j][x]=base+Math.round(3*Math.sin(TAU*x/periods[j]+phases[j]));});
    for(let y=72;y<240;y++) {
      const star=y<150 && hash32(key,x,y)%180===0;
      map[y*WORLD+x]=y<180 ? star?3:material.sky : y<=182?material.horizon:material.snow;
    }
    const dx=(x%12)+0.5-6;
    for(let y=0;y<3;y++) if(dx*dx+(y+.5)**2<=9){
      map[y*WORLD+x]=material.hole;map[(H-1-y)*WORLD+x]=material.hole;
    }
  }
  const int=(a,b)=>a+Math.floor(random()*(b-a+1));
  for(let start=0;start<WORLD;) {
    const width=int(14,30), top=180-int(6,18), chimney=random()<.5;
    const pot=chimney?{left:int(3,width-6),width:int(2,3),height:int(3,5)}:null;
    for(let i=0;i<width && start+i<WORLD;i++){
      const x=start+i;
      const slope=Math.max(0,2-i,i-(width-3));
      const y0=top+slope;
      const hasPot=pot && i>=pot.left && i<pot.left+pot.width;
      const col=x*4;
      packed[col]=hasPot?top-pot.height:y0;
      packed[col+1]=rail[x];
      packed[col+2]=(dunes[0][x]-183)|((dunes[1][x]-192)<<3);
      packed[col+3]=(dunes[2][x]-225)|((hasPot || y0===top)?128:0);
      for(let y=y0;y<180;y++) map[y*WORLD+x]=y===top ? 3 : 0;
      if(pot && i>=pot.left && i<pot.left+pot.width)
        for(let y=top-pot.height;y<=top;y++) map[y*WORLD+x]=y===top-pot.height?3:0;
    }
    start+=width;
  }
  return {map,rail,dunes,packed,key};
}
function threshold(v,x,y) {
  const s=clamp(v,0,1)*3, i=Math.min(Math.floor(s),2);
  return i+Number(s-i>(bayer[y&3][x&3]+.5)/16);
}
// Audit arrays optionally expose the pre-quantization tones to the browser selftest.
function raster(world,left,width,L,audit) {
  const img=new ImageData(width,H), bytes=img.data;
  for(let x=0;x<width;x++){
    const wx=left+x, dx=wx-L.x, r=world.rail[wx];
    const railDepth=1+Math.round(2*clamp(Math.abs(dx)/120,0,1));
    const duneDepth=1+Math.round(2*clamp(dx/100,0,1));
    for(let y=0;y<H;y++){
      let m=world.map[y*WORLD+wx], v=NaN;
      if(y>=180 && y<240){
        if(y===r || y===r+1 || (wx%8===0 && (y===r+2 || y===r+3))) m=4;
        else if(y>=r+4 && y<=r+4+railDepth) m=material.shadow;
        else for(const dune of world.dunes){
          const delta=y-dune[wx];
          if(delta===0){m=3;break;}
          if(delta>0 && delta<=duneDepth){m=material.shadow;break;}
        }
      }
      // Two adjacent rail-head columns always share a pixel when their height differs by one.
      if(m===material.sky || m===material.snow || m===material.shadow){
        const d=Math.sqrt(dx*dx+(y-L.y)**2);
        const g=Math.max(0,1-d/(m===material.sky?90:120))**2;
        if(m===material.sky){
          v=Math.min(.333,.02+.26*((y-72)/108)**1.5+.30*g);
          if(L.y>=72 && L.y<180 && world.map[Math.round(L.y)*WORLD+clamp(Math.round(L.x),0,WORLD-1)]===material.sky &&
            ((wx===Math.round(L.x) && Math.abs(y-Math.round(L.y))<=2) || (y===Math.round(L.y) && Math.abs(wx-Math.round(L.x))<=2))) {m=3;v=NaN;}
        } else v=m===material.shadow?.52+.10*g:.85+.08*(y-180)/59+.07*g;
      } else if(m===material.horizon) v=.45;
      const pixel=y*width+x;
      if(audit) audit[pixel]=v;
      if(Number.isFinite(v)) m=threshold(v,wx,y);
      if(m===material.hole) continue;
      const offset=pixel*4, color=rgb[m];
      bytes[offset]=color[0];bytes[offset+1]=color[1];bytes[offset+2]=color[2];bytes[offset+3]=255;
    }
  }
  return img;
}
function mount(tiles,seed,reducedMotion,rest){
  const world=makeWorld(seed), abort=new AbortController();
  const light={...rest}; let target={...rest}, last=-Infinity, returning, frame=0, first=true;
  const draw=now=>{
    frame=0;
    if(returning){
      const p=clamp((now-returning.start)/500,0,1), rem=(1-p)**3;
      light.x=rest.x+(returning.x-rest.x)*rem; light.y=rest.y+(returning.y-rest.y)*rem;
      if(p===1) returning=null;
    } else {
      light.x+=(target.x-light.x)*.35;light.y+=(target.y-light.y)*.35;
    }
    for(const tile of tiles){
      if(tile.gpu?.draw(light.x,light.y))tile.ctx.drawImage(tile.gpu.canvas,0,0);
      else tile.ctx.putImageData(raster(world,tile.side*W,W,light),0,0);
      tile.onFrame?.();
    }
    if(first){first=false;performance.mark("art-drawn");}
    if(!reducedMotion && (returning || now-last<300)) schedule();
  };
  function schedule(){if(!frame) frame=requestAnimationFrame(draw);}
  for(const tile of tiles){
    const {canvas,side}=tile;
    canvas.width=W;canvas.height=H;
    Object.assign(canvas.style,{width:"100%",imageRendering:"pixelated",touchAction:"pan-y"});
    tile.ctx=canvas.getContext("2d");
    tile.ctx.globalCompositeOperation="copy";
    tile.gpu=makeGPU(world,side,rgb,()=>{tile.gpu=null;schedule();});
    if(reducedMotion) continue;
    const move=e=>{
      const r=canvas.getBoundingClientRect(); if(!r.width || !r.height) return;
      target={x:side*W+clamp((e.clientX-r.left)/r.width*W,0,W-1),y:clamp((e.clientY-r.top)/r.height*H,72,239)};
      returning=null;last=performance.now();schedule();
    };
    const reset=()=>{target={...rest};last=-Infinity;returning={...light,start:performance.now()};schedule();};
    for(const type of ["pointermove","pointerdown"]) canvas.addEventListener(type,move,{signal:abort.signal,passive:true});
    for(const type of ["pointerup","pointercancel","pointerleave"]) canvas.addEventListener(type,reset,{signal:abort.signal});
  }
  schedule();
  return {destroy(){abort.abort();cancelAnimationFrame(frame);for(const t of tiles)t.gpu?.destroy();}};
}
export function mountStamp(canvas,{seed,side=0,reducedMotion=false,onFrame}){
  side=Number(side)===1?1:0;
  return mount([{canvas,side,onFrame}],seed,reducedMotion,{x:side*W+168,y:99});
}
export function mountDuo(canvasA,canvasB,{seed,reducedMotion=false}){
  return mount([{canvas:canvasA,side:0},{canvas:canvasB,side:1}],seed,reducedMotion,{x:240,y:99});
}
const px=p=>W*p/100, py=p=>H*p/100;
function surface(w,h){
  const c=document.createElement("canvas");c.width=w;c.height=h;return c;
}
const mono=(s)=>'500 '+s+'px "IBM Plex Mono", monospace';
const bodoni=(s,w=600)=>w+' '+s+'px "Bodoni Moda", serif';
function postmarkLayer(seed,scale){
  const spec=layout.postmark,w=px(spec.width),h=py(spec.height);
  const c=surface(Math.ceil((w+10)*scale),Math.ceil((h+12)*scale)),ctx=c.getContext("2d");
  ctx.translate(c.width/2,c.height/2);ctx.scale(scale,scale);ctx.rotate(spec.rotationDeg*Math.PI/180);
  ctx.strokeStyle=ctx.fillStyle=palette[4];
  for(const inset of [0,2]){
    ctx.lineWidth=inset?.65:1.4;ctx.beginPath();
    ctx.roundRect(-w/2+inset+.7,-h/2+inset+.7,w-2*inset-1.4,h-2*inset-1.4,2);
    ctx.stroke();
  }
  ctx.textAlign="center";ctx.font=mono(12);ctx.fillText("PARIS",0,0);
  ctx.font=mono(6.6);ctx.fillText("19 DÉC. 2026",0,9);
  const img=ctx.getImageData(0,0,c.width,c.height),s=fnv(seed);
  for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++){
    const a=4*(y*c.width+x)+3;
    img.data[a]*=hash32(s,x,y)/4294967296<spec.dropout?0:spec.opacity;
  }
  ctx.putImageData(img,0,0);return c;
}
export function mountPostmark(canvas,{seed}){
  const paint=()=>{
    const r=canvas.getBoundingClientRect(),d=window.devicePixelRatio || 1;
    const w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));
    canvas.width=w;canvas.height=h;
    const layer=postmarkLayer(seed,Math.min(w/(px(layout.postmark.width)+10),h/(py(layout.postmark.height)+12)));
    canvas.getContext("2d").drawImage(layer,(w-layer.width)/2,(h-layer.height)/2);
  };
  paint();void document.fonts.load(mono(12)).then(paint);
}
function vectors(ctx,pub,label,fallback){
  const {header:h,wordmark:logo,byline:b,name:n,tag,venue}=layout;
  ctx.fillStyle=palette[4];ctx.font=mono(px(h.fontW));ctx.textBaseline="top";
  ctx.letterSpacing=h.trackingEm+"em";
  const issue="KAOLY / HACKATHON / 001",date="19.12.2026 · PARIS";
  const leftWidth=ctx.measureText(issue).width,rightWidth=ctx.measureText(date).width;
  const fit=Math.min(1,(px(h.right-h.left)-4)/(leftWidth+rightWidth));
  ctx.fillText(issue,px(h.left),py(h.top),leftWidth*fit);
  ctx.textAlign="right";ctx.fillText(date,px(h.right),py(h.top),rightWidth*fit);
  ctx.letterSpacing="0px";
  ctx.textAlign="left";ctx.textBaseline="alphabetic";
  ctx.font=bodoni(40);const m=ctx.measureText("HACKATHON");
  ctx.save();ctx.translate(px(logo.left),py(logo.bottom));
  ctx.scale(px(logo.width)/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight),py(logo.capHeightH)/m.actualBoundingBoxAscent);
  ctx.fillText("HACKATHON",m.actualBoundingBoxLeft,0);ctx.restore();
  ctx.font=bodoni(px(b.fontW),500);ctx.fillText("by Kaoly",px(b.x),py(b.baseline));
  const x=px(n.left),y=py(n.top),width=px(n.right-n.left),height=py(n.bottom-n.top);
  ctx.fillStyle=palette[3];ctx.fillRect(x,y,width,height);ctx.lineWidth=n.borderPx;ctx.strokeStyle=palette[0];ctx.strokeRect(x,y,width,height);
  const handle=px(n.handleW);
  for(const cx of [x,x+width]) for(const cy of [y,y+height]){
    ctx.fillRect(cx-handle/2,cy-handle/2,handle,handle);ctx.strokeRect(cx-handle/2,cy-handle/2,handle,handle);
  }
  const available=width-2*px(n.paddingW),min=px(n.minFontW);
  let size=px(n.fontW);ctx.font=bodoni(size);
  while(size>min && ctx.measureText(label).width>available){size=Math.max(min,size-.25);ctx.font=bodoni(size);}
  if(ctx.measureText(label).width>available) label=fallback || label;
  ctx.fillStyle=palette[4];ctx.textBaseline="middle";
  ctx.fillText(label,x+px(n.paddingW),y+height/2,available);
  const tagText=pub.tn!=null?'[ '+String(pub.tn).padStart(2,"0")+' ] SELECTED':"SELECTED";
  ctx.font=mono(px(tag.fontW));ctx.fillStyle=palette[0];
  ctx.fillRect(px(tag.left),py(tag.top),ctx.measureText(tagText).width+px(2*tag.paddingW),py(tag.bottom-tag.top));
  ctx.fillStyle=palette[3];ctx.fillText(tagText,px(tag.left+tag.paddingW),py((tag.top+tag.bottom)/2));
  const scale=layout.raster.exportScale, layer=postmarkLayer(pub.seed,scale);
  ctx.drawImage(layer,px(layout.postmark.centerX)-layer.width/(2*scale),py(layout.postmark.centerY)-layer.height/(2*scale),layer.width/scale,layer.height/scale);
  ctx.fillStyle=palette[0];ctx.font=mono(px(venue.fontW));ctx.textBaseline="alphabetic";
  ctx.fillText("ALBERT SCHOOL · 18 RUE DE PARADIS",px(venue.left),py(venue.baseline));
  if(pub.rsvpConfirmed===true){ctx.textAlign="right";ctx.fillText("LUMA.COM/2IWA7IOO",px(venue.right),py(venue.baseline));}
}
export async function exportPNG({prenom="",nom="",mate="",tn,side=0,seed="",rsvpConfirmed=false},{duo=false}={}){
  await Promise.all([mono(12),bodoni(24),bodoni(12,500),'400 12px "Inter"'].map(f=>document.fonts.load(f)));
  const scale=layout.raster.exportScale, halves=duo?[0,1]:[Number(side)===1?1:0];
  const out=surface(W*scale*halves.length,H*scale),ctx=out.getContext("2d");
  const world=makeWorld(seed),tile=surface(W,H),src=tile.getContext("2d");
  const generic=tn!=null?'Équipe n° '+tn:'Kaoly Hackathon';
  ctx.scale(scale,scale);ctx.imageSmoothingEnabled=false;
  for(let j=0;j<halves.length;j++){
    const half=halves[j];ctx.save();ctx.translate(j*W,0);
    ctx.fillStyle=palette[5];ctx.fillRect(0,0,W,H);
    const light={x:duo?240:W*half+168,y:99},gpu=makeGPU(world,half,rgb);
    try{src.putImageData(gpu?.draw(light.x,light.y)?gpu.pixels():raster(world,W*half,W,light),0,0);}
    finally{gpu?.destroy();}
    ctx.drawImage(tile,0,0);
    paintParis(ctx);
    const isMate=duo && half!==(Number(side)===1?1:0);
    const label=isMate?mate:[prenom,nom].filter(Boolean).join(" ");
    vectors(ctx,{tn,seed,rsvpConfirmed},label || generic,isMate?mate:prenom);
    ctx.restore();
  }
  return new Promise((resolve,reject)=>out.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG encoding failed")),"image/png"));
}
function assert(ok,message){if(!ok) throw new Error(message);}
function same(a,b){return a.length===b.length && a.every((v,i)=>v===b[i]);}
function testDuo(){
  const seed="KAOLY-07",light={x:240,y:99},world=makeWorld(seed);
  const a=raster(makeWorld(seed),0,W,light),b=raster(makeWorld(seed),W,W,light);
  const all=raster(world,0,WORLD,light);
  for(let y=0;y<H;y++){
    const row=y*WORLD*4;
    for(const [side,img] of [a,b].entries())
      assert(same(img.data.subarray(y*W*4,(y+1)*W*4),all.data.subarray(row+side*W*4,row+(side+1)*W*4)),"Tile mismatch at row "+y);
  }
  const r=Math.max(world.rail[239],world.rail[240]);
  assert(Math.abs(world.rail[239]-world.rail[240])<=1,"Rail step");
  for(const x of [239,240]) assert(same(all.data.subarray((r*WORLD+x)*4,(r*WORLD+x)*4+3),rgb[4]),"Rail disconnected");
  for(const y of [0,H-1]) for(let x=0;x<WORLD;x++)
    assert((all.data[(y*WORLD+x)*4+3]===0)===(Math.abs(x%12+.5-6)<3),"Perforation phase");
}
function testDither(){
  const world=makeWorld("KAOLY-07");
  const frames=[40,200].map(x=>{
    const tone=new Float64Array(WORLD*H),img=raster(world,0,WORLD,{x,y:100},tone);
    return {tone,img};
  });
  const matrix=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  for(let y=0;y<H;y++) for(let x=0;x<WORLD;x++){
    const i=y*WORLD+x,p=i*4;
    for(const {tone,img} of frames){
      if(!Number.isFinite(tone[i])) continue;
      const s=clamp(tone[i],0,1)*3,lo=Math.min(2,Math.floor(s));
      const k=lo+Number(s-lo>(matrix[(y%4)*4+x%4]+.5)/16);
      assert(same(img.data.subarray(p,p+3),rgb[k]),"Wrong Bayer choice");
    }
    const fixed=world.map[i]===0 || y<72 || y>=240 || (y>=world.rail[x] && y<=world.rail[x]+1);
    if(fixed || frames[0].tone[i]===frames[1].tone[i])
      assert(same(frames[0].img.data.subarray(p,p+4),frames[1].img.data.subarray(p,p+4)),"Fixed pixel moved");
  }
}
async function testPNG(){
  const fn=CanvasRenderingContext2D.prototype.fillText,words=[];
  CanvasRenderingContext2D.prototype.fillText=function(s,...args){words.push(s);return fn.call(this,s,...args);};
  const pub={prenom:"Camille",nom:"Roy",mate:"Sam",seed:"KAOLY-07",tn:7,rsvpConfirmed:false};
  const c=surface(W,H);c.style.cssText="position:fixed;left:-6000px;top:0;width:240px";document.body.append(c);
  const mounted=mountStamp(c,{seed:pub.seed,side:0,reducedMotion:false});
  const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  try{
    await next();
    const before=c.getContext("2d").getImageData(0,0,W,H).data;
    const a=await exportPNG(pub);
    c.dispatchEvent(new PointerEvent("pointermove",{clientX:c.getBoundingClientRect().left+10,clientY:100}));
    await next();
    assert(!same(before,c.getContext("2d").getImageData(0,0,W,H).data),"Live light did not move");
    const b=await exportPNG(pub);
    assert(same(new Uint8Array(await a.arrayBuffer()),new Uint8Array(await b.arrayBuffer())),"Export depends on live light");
    const image=await createImageBitmap(a);
    assert(image.width===1200 && image.height===1500,"PNG dimensions");image.close();
    const allowed=["PARIS 10e","RUE DE PARADIS","KAOLY / HACKATHON / 001","19.12.2026 · PARIS","HACKATHON","by Kaoly","Camille Roy","[ 07 ] SELECTED","PARIS","19 DÉC. 2026","ALBERT SCHOOL · 18 RUE DE PARADIS"];
    assert(words.every(w=>allowed.includes(w)) && allowed.every(w=>words.includes(w)),"Unexpected or missing export text");
    assert(!words.some(w=>w.includes("LUMA.COM")),"Unconfirmed venue link");
  }finally{mounted.destroy();c.remove();CanvasRenderingContext2D.prototype.fillText=fn;}
}
async function testRM(){
  const orig=window.requestAnimationFrame, c=surface(W,H);let count=0,instance;
  window.requestAnimationFrame=cb=>orig.call(window,t=>{count++;cb(t);});
  try{
    instance=mountStamp(c,{seed:7,side:0,reducedMotion:true});
    await new Promise(resolve=>orig.call(window,resolve));
    for(const t of ["pointerdown","pointermove","pointerup","pointerleave","pointercancel"]) c.dispatchEvent(new PointerEvent(t));
    await new Promise(resolve=>setTimeout(resolve,350));assert(count===1,"Reduced-motion frames: "+count);
  }finally{instance?.destroy();window.requestAnimationFrame=orig;}
}
export async function selftest(mode="all"){
  function testGPU(){
    for(const seed of ["KAOLY-07","winter","Paris"])for(const side of [0,1]){
      const world=makeWorld(seed),gpu=makeGPU(world,side,rgb);
      assert(gpu,"WebGL2 unavailable");
      try{for(const light of [{x:40,y:100},{x:240,y:99},{x:399.25,y:217.75}]){
        assert(gpu.draw(light.x,light.y),"GPU context lost");
        const a=gpu.pixels().data,b=raster(world,side*W,W,light).data;
        const i=a.findIndex((v,i)=>v!==b[i]);
        assert(i===-1,"Pixel mismatch "+JSON.stringify({seed,side,light,x:Math.floor(i/4)%W,y:Math.floor(i/4/W),actual:a[i],expected:b[i]}));
      }}finally{gpu.destroy();}
    }
  }
  const tests={gpu:testGPU,duo:testDuo,dither:testDither,png:testPNG,rm:testRM};
  if(mode!=="all" && !Object.hasOwn(tests,mode)) throw new Error("Unknown selftest: "+mode);
  const result={};
  for(const [name,test] of Object.entries(tests)){
    if(mode!=="all" && mode!==name) continue;
    try{await test();result[name]="PASS";console.info("PASS",name);}
    catch(e){result[name]="FAIL "+e.message;console.error(name,result[name]);}
  }
  return result;
}
