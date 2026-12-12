// Centimetres are not inferred from the lookbook. Profiles are in photo coordinates
// on a 310 px square. Each ring wraps around the body, sleeves or hood.
const TAU=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
const torso={
 hoodie:[[76,24,17],[83,48,27],[95,63,34],[115,66,36],[163,61,34],[207,59,32],[245,59,32],[263,57,29],[277,55,26],[279,51,22]],
 tee:[[25,25,12],[32,46,19],[43,67,26],[63,73,28],[101,73,30],[153,74,28],[205,74,29],[269,74,28],[285,74,27],[288,71,25]]
};
const sleeve={
 hoodie:[[85,204,9,13,6],[97,216,17,18,8],[117,224,18,18,6],[144,229,18,17,5],[183,236,18,17,4],[223,243,19,17,3],[253,246,18,16,2],[269,247,16,14,1],[276,247,13,12,1],[293,247,12,10,1]],
 tee:[[36,205,10,12,10],[48,213,18,17,13],[71,225,20,19,12],[98,237,22,18,13],[127,249,24,18,12],[153,256,24,16,12],[155,255,23,15,12]]
};
const hood=[[8,1,1],[13,10,9],[26,22,20],[41,33,29],[57,39,34],[72,38,34],[87,31,29],[99,20,22],[101,15,16]];
function interpolate(rows,t){
 const i=Math.min(Math.floor(t),rows.length-2),f=t-i;
 return rows[i].map((v,j)=>mix(v,rows[i+1][j],f));
}
export function garmentMesh(kind, {segments = 64, steps = 4} = {}){
 const verts=[],indices=[];
 // Build separate fabric panels with their own hems. Front and back UVs both read upright.
 function panel(rows,at){
  const first=verts.length/11, rings=(rows.length-1)*steps+1;
  for(let j=0;j<rings;j++){
   const row=interpolate(rows,j/steps);
   for(let i=0;i<segments;i++){
    const a=TAU*i/segments,s=Math.sin(a),c=Math.cos(a);
    const [x,y,z,shade=1]=at(row,s,c,j/(rings-1));
    const bx=310-x+(kind==='hoodie'?-1:0);
    const by=kind==='hoodie'&&y<105?34+(y-8)*(105-34)/(105-8):y;
    verts.push((x-155)/150,(155-y)/150,z/150,0,0,0,x/310,y/310,bx/310,by/310,shade);
   }
  }
  for(let j=0;j<rings-1;j++)for(let i=0;i<segments;i++){
   const a=first+j*segments+i,b=first+j*segments+(i+1)%segments;
   indices.push(a,a+segments,b,b,a+segments,b+segments);
  }
  // Inset the end rings to form the inside of a cuff, collar or waistband.
  for(const [j,end] of [[0,-1],[rings-1,1]]){
   const start=first+j*segments;
   let cx=0,cy=0,cz=0;
   for(let i=0;i<segments;i++){const k=(start+i)*11;cx+=verts[k]/segments;cy+=verts[k+1]/segments;cz+=verts[k+2]/segments}
   const inner=verts.length/11;
   for(let i=0;i<segments;i++){
    const k=(start+i)*11,copy=verts.slice(k,k+11);
    copy[0]=mix(cx,copy[0],.70);copy[1]=mix(cy,copy[1],.70)+end*.035;copy[2]=mix(cz,copy[2],.70);copy[10]=.48;verts.push(...copy);
   }
   const center=verts.length/11;
   verts.push(cx,cy+end*.047,cz,0,0,0,...verts.slice(start*11+6,start*11+10),.28);
   for(let i=0;i<segments;i++){
    const n=(i+1)%segments;
    if(end===1)indices.push(start+i,inner+i,start+n,start+n,inner+i,inner+n,inner+i,center,inner+n);
    else indices.push(start+n,inner+i,start+i,inner+n,inner+i,start+n,inner+n,center,inner+i);
   }
  }
 }
 panel(torso[kind],([y,rx,rz],s,c,t)=>{
  const drape=(1+.024*Math.cos(14*s+.9*Math.cos(t*4))*Math.sin(Math.PI*t));
  const neckline=kind==='tee'?5:3;
  return [155+rx*s,y+neckline*c*(1-t)**8,rz*c*drape];
 });
 for(const sign of [-1,1]){
  panel(sleeve[kind],([y,cx,rx,rz,tilt],s,c,t)=>[
   155+sign*(cx-155)+rx*s,y-sign*tilt*s,(rz*c)*(1+.035*Math.sin(s*9+t*8))+(1-t)*1.5
  ]);
 }
 if(kind==='hoodie')panel(hood,([y,rx,rz],s,c,t)=>{
  const cavity=Math.max(0,c)**2.4*Math.sin(t*Math.PI)**1.2;
  return [155+rx*s,y,rz*c-21*cavity+1];
 });
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=indices.slice(i,i+3).map(n=>n*11);
  const ax=verts[b]-verts[a],ay=verts[b+1]-verts[a+1],az=verts[b+2]-verts[a+2];
  const bx=verts[c]-verts[a],by=verts[c+1]-verts[a+1],bz=verts[c+2]-verts[a+2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
  for(const k of [a,b,c]){verts[k+3]+=nx;verts[k+4]+=ny;verts[k+5]+=nz}
 }
 for(let i=0;i<verts.length;i+=11){
  const length=Math.hypot(verts[i+3],verts[i+4],verts[i+5])||1;
  for(let j=3;j<=5;j++)verts[i+j]/=length;
 }
 const data=Int16Array.from(verts,v=>Math.round(Math.max(-1,Math.min(1,v))*32767));
 return Buffer.concat([Buffer.from(Uint32Array.from([verts.length/11,indices.length]).buffer),Buffer.from(data.buffer),Buffer.from(Uint16Array.from(indices).buffer)]);
}
