import {assets} from '../assets.js';
import {engine} from '../studio/renderer.js';
import {orbitGestures} from '../studio/orbit-gestures.js';

export function productPreview(stage) {
  const canvas=stage.querySelector('canvas'), sides=stage.querySelectorAll('input[name="side"]');
  const selected=()=>sides[0].checked?0:Math.PI;
  const state={yaw:selected(),pitch:.09,zoom:1,soft:true,wire:false,light:-.57,dpr:Math.min(devicePixelRatio,1.75)};
  let init, renderer, model, active=false, wanted=false, unavailable=false, frame=0;
  async function prepare(){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});
    if(!gl)throw Error('GPU unavailable');
    const library = await assets();
    let meshBuffer;
    if (stage.dataset.mesh) {
      const response = await fetch(stage.dataset.mesh);
      if (!response.ok) throw Error('Mesh unavailable');
      meshBuffer = await response.arrayBuffer();
    }
    renderer=engine(canvas,gl,library);
    model=await renderer.prepare({kind:stage.dataset.kind,meshBuffer,front:stage.dataset.front,back:stage.dataset.back});
  }
  function draw(){
    if(!active||frame||document.hidden)return;
    frame=requestAnimationFrame(()=>{frame=0;if(active)renderer.draw(state,[model]);});
  }
  function restore(){
    wanted=active=false;stage.classList.remove('live');state.yaw=selected();
  }
  async function start(){
    if(unavailable||wanted)return;
    wanted=true;
    try{
      init ||= prepare();await init;
      if(!wanted||unavailable||active)return;
      renderer.draw(state,[model]);active=true;stage.classList.add('live');
    }catch{unavailable=true;restore();}
  }
  const gestures=orbitGestures(stage,{activate:start,deactivate:restore,rotate:delta=>{state.yaw+=delta;draw();}});
  for(const input of sides)input.addEventListener('click',gestures.reset);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();unavailable=true;restore();});
  new ResizeObserver(draw).observe(stage);
}
