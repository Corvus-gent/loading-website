import { GIFEncoder,quantize,applyPalette } from "./vendor/gifenc.esm.js";

// Keep the personalized type and artwork intact. Animate the night train on the red rail.
self.onmessage = ({data:{poster,team,seed}}) => {
  try {
    const w=480,h=600,canvas=new OffscreenCanvas(w,h),ctx=canvas.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(poster,0,0,w,h);poster.close();
    if(team){
      ctx.fillStyle="#1A1214";ctx.font="bold 14px monospace";ctx.fillText(team.toLocaleUpperCase(),132,555,184);
    }
    const source=ctx.getImageData(0,0,w,h), palette=quantize(source.data,96);
    const base=applyPalette(source.data,palette), gif=GIFEncoder();
    const ink=palette.push([26,18,20])-1, light=palette.push([235,230,231])-1, red=palette.push([220,12,7])-1;
    let key=2166136261;
    for(const byte of new TextEncoder().encode(seed))key=Math.imul(key^byte,16777619);
    let n=(key>>>0)+0x6D2B79F5;n=Math.imul(n^(n>>>15),n|1);n^=n+Math.imul(n^(n>>>7),n|61);
    const phase=((n^(n>>>14))>>>0)/4294967296*Math.PI*2;
    const rect=(frame,x,y,width,height,color)=>{
      for(let j=0;j<height;j++) for(let i=0;i<width;i++) if(x+i>=0 && x+i<w) frame[(y+j)*w+x+i]=color;
    };
    for(let i=0;i<36;i++){
      const frame=base.slice(),lead=Math.round(-4+i*(w+68)/36);
      for(let car=0;car<3;car++){
        const x=lead-car*22,y=2*Math.round(207+6*Math.sin(Math.PI*(x+10)/480+phase))-12;
        rect(frame,x,y,20,11,ink);rect(frame,x,y+8,20,2,red);
        for(let window=0;window<3;window++)rect(frame,x+3+window*5,y+2,3,3,light);
      }
      gif.writeFrame(frame,w,h,{palette:i===0?palette:undefined,repeat:0,delay:90});
    }
    gif.finish();const bytes=gif.bytes();self.postMessage(bytes,[bytes.buffer]);
  } catch(error){self.postMessage({error:String(error)});}
};
