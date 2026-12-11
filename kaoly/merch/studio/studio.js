import {assets} from '../assets.js';
import {engine} from './renderer.js';
const $=id=>document.getElementById(id);
const fr=document.documentElement.lang==='fr';
const copy=(a,b)=>fr?a:b;
const canvas=$('viewport'),stage=$('stage'),select=$('variant');
const state={yaw:-.34,pitch:.16,zoom:1,light:-.57,soft:true,wire:false,dpr:Math.min(2,window.devicePixelRatio||1)};
let frame=0,spin=false,last=0,drag=null,renderer,items,visible=true,revision=0;
function animate(now){
 frame=0;
 if(!visible||document.hidden||!renderer)return;
 if(spin&&last){const elapsed=now-last;state.yaw+=Math.min(50,elapsed)*.0004;if(elapsed>34)state.dpr=Math.max(1,state.dpr-.04)}
 last=now;renderer.draw(state);
 if(spin)requestDraw();
}
function requestDraw(){if(!frame)frame=requestAnimationFrame(animate)}
function spinning(value){spin=value;last=0;$('spin').setAttribute('aria-pressed',String(value));requestDraw()}
const url=(id,english=!fr)=>'/merch/studio/'+id+(english?'-en':'')+'.html';
function selected(){
 const path=location.pathname.split('/').pop()?.replace(/(?:-en)?\.html$/,'');
 return [...select.options].some(o=>o.value===path)?path:document.body.dataset.initial;
}
function fallback(){
 spinning(false);renderer=null;canvas.hidden=true;$('fallback').hidden=false;
 $('controls').hidden=true;$('help').hidden=true;
 $('status').textContent=copy('Vues photographiques du modèle.','Photographic views of the model.');
}
async function show(id){
 const v=items.find(v=>v.id===id);if(!v)return;
 const rev=++revision;select.value=id;
 $('name').textContent=fr?v.fr:v.en;$('code').textContent=v.id.toUpperCase();
 $('language').href=url(id,fr);$('review').href='/merch/review/'+id+'/'+(fr?'':'en.html');
 $('pdf').href='/merch/review/'+id+'/'+id+'-'+(fr?'fr':'en')+'.pdf';
 if(!renderer){location.assign(url(id));return}
 try{
  await renderer.load(v);
  if(rev!==revision)return;
  canvas.hidden=false;$('fallback').hidden=true;$('controls').hidden=false;$('help').hidden=false;
  stage.setAttribute('data-ready',id);$('status').textContent='';requestDraw();
 }catch{if(rev===revision){if(id!==document.body.dataset.initial)location.replace(url(id));else fallback()}}
}
select.onchange=()=>{
 const id=select.value;
 if(!renderer||!items){location.assign(url(id));return}
 history.pushState(null,'',url(id));show(id);
};
window.addEventListener('popstate',()=>{if(items)show(selected())});
$('wire').onclick=()=>{state.wire=!state.wire;$('wire').setAttribute('aria-pressed',String(state.wire));requestDraw()};
$('spin').onclick=()=>spinning(!spin);
$('soft').onclick=()=>{state.soft=!state.soft;$('soft').setAttribute('aria-pressed',String(state.soft));requestDraw()};
$('light').oninput=e=>{state.light=Number(e.target.value)*Math.PI/180;requestDraw()};
$('zoom').oninput=e=>{state.zoom=Number(e.target.value)/100;requestDraw()};
function direction(yaw){spinning(false);state.yaw=yaw;state.pitch=.13;requestDraw()}
for(const button of document.querySelectorAll('[data-yaw]'))button.onclick=()=>direction(Number(button.dataset.yaw));
canvas.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;spinning(false);drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(!drag||!e.isPrimary)return;state.yaw-=(e.clientX-drag[0])*.012;state.pitch=Math.min(.85,Math.max(-.35,state.pitch+(e.clientY-drag[1])*.007));drag=[e.clientX,e.clientY];requestDraw()};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
canvas.onkeydown=e=>{
 const move={ArrowLeft:[-.15,0],ArrowRight:[.15,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]}[e.key];if(!move)return;
 e.preventDefault();spinning(false);state.yaw+=move[0];state.pitch=Math.max(-.35,Math.min(.85,state.pitch+move[1]));requestDraw();
};
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(select.value!==document.body.dataset.initial){location.replace(url(select.value));return}fallback()});
document.addEventListener('visibilitychange',()=>{last=0;requestDraw()});
new ResizeObserver(requestDraw).observe(stage);
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;last=0;requestDraw()}).observe(stage);
try{
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});
 if(gl){
  const library=await assets();items=await library.json('variants.json');
  renderer=engine(canvas,gl,library);await show(selected());
 }else fallback();
}catch{fallback()}
