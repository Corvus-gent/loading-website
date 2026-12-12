import {scrollReveal} from './scroll-reveal.js';

// The same gestures drive the photo stage and the shop gallery. Vertical touch
// movement stays with the page; the viewer captures only a horizontal drag.
export function orbitGestures(stage,{activate,deactivate,rotate,commit=()=>{}}) {
  let drag, timer, pinned=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const control=e=>e.target.closest('label,input,button,a');
  const engage=()=>{pinned=true;return activate();};
  const scrollEntry=stage.hasAttribute('data-scroll-reveal');
  const stopReveal=scrollEntry?scrollReveal(stage,engage,rotate,()=>pinned):()=>{};
  const reset=()=>{clearTimeout(timer);stopReveal();pinned=false;deactivate();};
  stage.tabIndex=0;
  stage.addEventListener('pointerenter',e=>{
    if(!scrollEntry&&e.pointerType==='mouse'&&!reduced.matches)timer=setTimeout(activate,130);
  });
  stage.addEventListener('pointerleave',e=>{
    clearTimeout(timer);
    if(!scrollEntry&&!pinned&&!drag&&!e.relatedTarget?.closest?.('.actions'))reset();
  });
  stage.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||control(e)||scrollEntry&&(!pinned||Math.abs(e.deltaY)>=Math.abs(e.deltaX)))return;
    stopReveal();
    engage();
    const scale=e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    rotate(Math.max(-100,Math.min(100,delta*scale))*.005);
  },{passive:true});
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||control(e)||(scrollEntry&&!pinned))return;
    stopReveal();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  });
  stage.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved){
      if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
      if(e.pointerType==='touch'&&Math.abs(dy)>Math.abs(dx)){drag=null;return;}
      drag.moved=true;
      stage.setPointerCapture(e.pointerId);
      engage();
    }
    rotate(-dx*.013);drag.x=e.clientX;drag.y=e.clientY;
  });
  function release(e) {
    if(e.pointerId!==drag?.id)return;
    if(!drag.moved&&e.type==='pointerup')engage();
    drag=null;commit();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,release);
  stage.addEventListener('keydown',e=>{
    if(e.target!==stage)return;
    if(e.key==='Escape'){reset();return;}
    if(!['ArrowLeft','ArrowRight','Enter',' '].includes(e.key))return;
    e.preventDefault();stopReveal();engage();
    if(e.key.startsWith('Arrow'))rotate(e.key==='ArrowLeft'?-.18:.18);
    commit();
  });
  return {reset,pin:engage};
}
