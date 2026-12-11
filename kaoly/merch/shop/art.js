const f1=n=>n.toFixed(1);
const TX=(x,y,s,w,f,t,ex='')=>`<text x="${x}" y="${y}" font-size="${s}" font-weight="${w}" fill="${f}" text-anchor="middle" font-family="Arial Black,Helvetica,Arial,sans-serif" ${ex}>${t}</text>`;
const MO=(x,y,s,f,t)=>`<text x="${x}" y="${y}" font-size="${s}" fill="${f}" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">${t}</text>`;
const TL=n=>`textLength="${n}" lengthAdjust="spacingAndGlyphs"`;
const BY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5],by=(i,j)=>(BY[(j%4)*4+(i%4)]+.5)/16;
let cid=0;
function km(x,y,s,c){const k=s/240;return [[0,36,140,32],[0,68,32,140],[0,208,204,32],[172,104,32,104],[156,0,84,32],[208,32,32,56]].map(r=>`<rect x="${f1(x+r[0]*k)}" y="${f1(y+r[1]*k)}" width="${f1(r[2]*k)}" height="${f1(r[3]*k)}" fill="${c}"/>`).join('')}
function star(cx,cy,r1,r2,n,f,op=1){const pts=[];for(let i=0;i<n*2;i++){const r=i%2?r2:r1,a=Math.PI*i/n-Math.PI/2;pts.push(f1(cx+r*Math.cos(a))+','+f1(cy+r*Math.sin(a)))}return `<polygon points="${pts.join(' ')}" fill="${f}" opacity="${op}"/>`}
function koala(p,op=1){return `<g opacity="${op}"><g style="filter:blur(5px)"><circle cx="150" cy="150" r="30" fill="${p.a3}" opacity=".8"/><circle cx="250" cy="150" r="30" fill="${p.a3}" opacity=".8"/><ellipse cx="200" cy="275" rx="72" ry="58" fill="${p.acc}"/><circle cx="200" cy="190" r="58" fill="${p.acc}" opacity=".92"/></g><g style="filter:blur(2.5px)"><circle cx="150" cy="150" r="13" fill="${p.ink}" opacity=".5"/><circle cx="250" cy="150" r="13" fill="${p.ink}" opacity=".5"/><ellipse cx="200" cy="200" rx="13" ry="17" fill="${p.ink}"/><circle cx="178" cy="178" r="5" fill="${p.ink}"/><circle cx="222" cy="178" r="5" fill="${p.ink}"/><circle cx="162" cy="326" r="11" fill="${p.ink}" opacity=".6"/><circle cx="238" cy="326" r="11" fill="${p.ink}" opacity=".6"/></g></g>`}
const inC=(x,y,cx,cy,r)=>(x-cx)**2+(y-cy)**2<r*r,inE=(x,y,cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<1;
function kmask(x,y){if(inE(x,y,200,200,13,17))return'ink';if(inC(x,y,200,190,58)||inE(x,y,200,275,72,58))return'acc';if(inC(x,y,150,150,30)||inC(x,y,250,150,30))return'a3';return null}
function m1(p,a=.5){const bx=300-a*200,id='c'+(++cid);let s=`<defs><clipPath id="${id}"><rect x="0" y="0" width="${bx+4}" height="440"/></clipPath></defs><g clip-path="url(#${id})">${koala(p)}</g>`;
for(let j=0;j<40;j++)for(let i=0;i<38;i++){const x=90+i*6,y=112+j*6;if(x<bx)continue;const k=kmask(x+3,y+3),t=by(i,j),fd=Math.max(0,1-(x-bx)/130);if((k&&t<fd*.95+.03)||(!k&&x<310&&t<.07*fd&&(i+j)%3===0))s+=`<rect x="${x}" y="${y}" width="6" height="6" fill="${k?p[k]:p.acc}"/>`}return s}
const front=p=>km(266,118,16,p.ink)+`<text x="287" y="131" font-size="15" font-weight="600" fill="${p.ink}" font-family="Helvetica,Arial,sans-serif">Kaoly</text>`;
const fBadge=p=>star(284,146,26,20,12,p.acc)+km(273,135,22,p.ink)+MO(284,188,9,p.ink,'HACK CLUB · 001');
const quote=p=>{const L=['NEED','MONEY','FOR','TOKENS'];return `<g style="filter:blur(5px)" opacity=".5">${L.map((w,i)=>TX(206,160+i*50,52,900,p.ink,w,TL(210))).join('')}</g><g style="filter:blur(1.4px)">${L.map((w,i)=>TX(200,160+i*50,52,900,p.ink,w,TL(210))).join('')}</g>`};
const D={
ink:{b:p=>koala(p)+MO(200,372,12,p.ink,'kaoly · paris')},
btype:{b:p=>MO(200,160,13,p.ink,'need money for')+`<g style="filter:blur(4px)" opacity=".55">${TX(208,222,64,900,p.ink,'TOKENS',TL(230))}</g><g style="filter:blur(1.2px)">${TX(200,222,64,900,p.ink,'TOKENS',TL(230))}</g>`+MO(200,262,12,p.acc,'001/100')},
sig:{b:(p,tc)=>[145,215,285].map(y=>star(200,y,40,15,9,p.acc)+`<ellipse cx="200" cy="${y}" rx="22" ry="10" fill="${tc}"/><circle cx="200" cy="${y}" r="6" fill="${p.ink}"/>`).join('')},
dith:{b:p=>{let s='';for(let j=0;j<36;j++)for(let i=0;i<36;i++){const x=110+i*5,y=120+j*5,dx=(x-200)/88,dy=(y-210)/88,r2=dx*dx+dy*dy;if(r2>=1)continue;const sh=.55+.45*(-.55*dx-.55*dy+.6*Math.sqrt(1-r2));if(1-sh>by(i,j))s+=`<rect x="${x}" y="${y}" width="5" height="5" fill="${p.ink}"/>`}return s+MO(200,330,12,p.ink,'1 bit at a time')}},
half:{b:p=>{let s='';const sg=(x,y,ax,ay,bx,bb)=>{const t=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(bb-ay))/((bx-ax)**2+(bb-ay)**2)));return Math.hypot(x-ax-t*(bx-ax),y-ay-t*(bb-ay))};for(let y=140;y<=280;y+=9)for(let x=104;x<=296;x+=9){const d=Math.min(sg(x,y,95,232,188,206),sg(x,y,305,180,212,204));const v=1-d/34;if(v>.15)s+=`<circle cx="${x}" cy="${y}" r="${(4.4*v).toFixed(2)}" fill="${p.ink}"/>`}return s+`<rect x="196" y="201" width="8" height="8" fill="${p.acc}"/>`+MO(200,320,12,p.ink,'human in the loop')}},
pix:{b:p=>km(130,105,140,p.acc)+TX(200,300,40,900,p.ink,'Kaoly',TL(150))+MO(200,325,12,p.ink,'HACK · PARIS · 001')},
stat:{b:p=>TX(200,170,52,900,p.ink,'CRACKED',TL(230))+`<rect x="112" y="186" width="176" height="50" fill="${p.acc}"/>`+TX(200,226,40,900,p.ink,'ENGINEER',TL(160))+MO(200,262,12,p.ink,'kaoly · paris 2026')},
meme:{b:p=>TX(200,190,70,900,p.ink,'ÇA VA,',TL(210))+`<text x="200" y="236" font-size="36" font-style="italic" fill="${p.acc}" text-anchor="middle" font-family="Georgia,serif">les tokens ?</text>`+MO(200,268,11,p.ink,'un hacker, 4h du matin')},
num:{b:p=>TX(200,236,130,900,p.ink,'001',TL(230))+TX(280,268,22,900,p.acc,'/100')+MO(200,296,12,p.ink,'PARIS · DÉC 2026')},
badge:{f:fBadge,b:p=>star(200,180,100,80,16,p.acc)+`<text x="200" y="196" font-size="48" font-weight="900" font-style="italic" fill="${p.ink}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" ${TL(170)}>Kaoly</text>`+TX(200,222,15,900,p.ink,'HACK CLUB','letter-spacing="4"')+[p.acc,p.ink,p.a3].map((c,i)=>`<rect x="100" y="${286+i*12}" width="200" height="8" fill="${c}"/>`).join('')+MO(200,340,12,p.ink,'PARIS · EST. 2026 · 001')},
surf:{f:fBadge,b:p=>{let r='';for(let i=0;i<12;i++){const a=Math.PI*i/6;r+=`<line x1="${f1(200+34*Math.cos(a))}" y1="${f1(172+34*Math.sin(a))}" x2="${f1(200+48*Math.cos(a))}" y2="${f1(172+48*Math.sin(a))}" stroke="${p.acc}" stroke-width="5" stroke-linecap="round"/>`}const wv=(y,c)=>`<path d="M135 ${y} q16.25 -10 32.5 0 t32.5 0 t32.5 0 t32.5 0" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;return `<circle cx="200" cy="200" r="88" fill="none" stroke="${p.ink}" stroke-width="3"/><circle cx="200" cy="172" r="26" fill="${p.acc}"/>`+r+wv(222,p.a3)+wv(240,p.ink)+wv(258,p.a3)+TX(200,318,17,900,p.ink,'HACK · ROLL · SURF','letter-spacing="2"')+MO(200,338,11,p.ink,'kaoly club · paris')}},
m1:{b:p=>m1(p)+MO(200,372,12,p.ink,'signal → noise')},
m2:{b:p=>quote(p)+MO(200,345,12,p.acc,'001/100 · paris')},
m3:{f:fBadge,b:p=>star(200,175,100,82,16,p.a3,.35)+`<g transform="translate(200 172) scale(.5) translate(-200 -230)">${koala(p)}</g>`+TX(200,300,22,900,p.ink,'KAOLY HACK CLUB',TL(200))+[p.acc,p.ink].map((c,i)=>`<rect x="110" y="${312+i*10}" width="180" height="6" fill="${c}"/>`).join('')+MO(200,350,11,p.ink,'paris · jiu-jitsu &amp; surf dept.')},
drop:{f:fBadge,b:p=>m1(p)+quote(p)+MO(200,362,12,p.acc,'001/100 · PARIS · DROP #1')}};
function tee(c,b,garment){const nk=b?'Q200 40 260 20':'Q200 72 260 20';const body=garment==='black-ls'?`M140 20 ${nk} L336 48 L394 408 L352 416 L318 170 L318 432 L82 432 L82 170 L48 416 L6 408 L64 48 Z`:`M140 20 ${nk} L336 48 L398 126 L346 166 L318 146 L318 432 L82 432 L82 146 L54 166 L2 126 L64 48 Z`;return `<path d="${body}" fill="${c}" stroke="#2a2a2a" stroke-width="1.5"/><path d="M140 20 ${nk}" fill="none" stroke="#dcdcdc" stroke-width="6"/>`}
export {D, km, koala, quote, m1};
export function luminance(hex) {
  const [r,g,b] = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
export function contrast(a,b) {
  const x=luminance(a)+.05,y=luminance(b)+.05;
  return Math.max(x,y)/Math.min(x,y);
}
export function garmentSVG(id,p,side='back',garment='white-tee',alpha) {
  const black=garment==='black-ls', body=black?'#111111':'#ffffff';
  if(black) {
    const light=p.swatches.reduce((a,b)=>luminance(a)>luminance(b)?a:b);
    p={...p,ink:({'#161616':'#EFEDE4','#13204A':'#C6CCA5','#36464F':'#A9CFE0','#5E4C28':'#F8ECB0'})[p.ink]||light};
    for(const k of ['acc','a2','a3']) if(contrast(p[k],body)<3) p[k]=light;
  }
  const back=side==='back', art=alpha!==undefined?m1(p,alpha):back?D[id].b(p,body):(D[id].f||front)(p,body);
  const sleeve=black&&!back?'<text transform="translate(347 218) rotate(81)" fill="'+p.ink+'" font-family="Geist Mono,monospace" font-size="8">ORGANISER · DROP #1</text>':'';
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 450" role="img" aria-label="'+side+' '+garment+'">'+tee(body,back,garment)+art+sleeve+'</svg>';
}
