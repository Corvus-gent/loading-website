// Same Three.js release as The Cube. This module is fetched only on explicit entry.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

export function openSpace(container,seats,onLost) {
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Rotatable council graph. Use left and right arrow keys. '+seats.map(s=>s.name).join(', '));
  container.append(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-200,200,150,-150,.1,800);
  camera.position.z=400;
  const world = new THREE.Group();
  scene.add(world);
  const geo = new THREE.SphereGeometry(3,12,8);
  const seatMaterial = new THREE.MeshBasicMaterial({color:0xcab1e3});
  const gold = new THREE.MeshBasicMaterial({color:0xffd166});
  const lineMaterial = new THREE.LineBasicMaterial({color:0x806399});
  const disposable = new Set([geo,seatMaterial,gold,lineMaterial]);
  const pulses = [];
  function label(text,position,size) {
    const c=document.createElement('canvas');
    c.width=384; c.height=64;
    const ctx=c.getContext('2d');
    ctx.font='500 36px monospace'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.lineWidth=5; ctx.strokeStyle='#17111e'; ctx.strokeText(text,192,32);
    ctx.fillStyle='#ede5f5'; ctx.fillText(text,192,32);
    const texture=new THREE.CanvasTexture(c);
    texture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false});
    disposable.add(texture); disposable.add(material);
    const s=new THREE.Sprite(material);
    s.position.copy(position); s.scale.set(size*6,size,1);
    world.add(s);
  }
  const hub=new THREE.Mesh(geo,gold); hub.scale.setScalar(2.4); world.add(hub);
  label('Orchestrator',new THREE.Vector3(0,13,0),14);
  label('ntfy bus',new THREE.Vector3(0,-13,0),13);
  const ringGeo=new THREE.RingGeometry(24,25,60);
  const ringMaterial=new THREE.MeshBasicMaterial({color:0x9f7956,side:THREE.DoubleSide});
  disposable.add(ringGeo); disposable.add(ringMaterial);
  world.add(new THREE.Mesh(ringGeo,ringMaterial));
  for (const [i,seat] of seats.entries()) {
    const end=new THREE.Vector3(seat.x*1.12,-seat.y,Math.sin(i*1.9)*42);
    const start=end.clone().normalize().multiplyScalar(25);
    const node=new THREE.Mesh(geo,seatMaterial);
    node.position.copy(end); world.add(node);
    label(seat.name,end.clone().add(new THREE.Vector3(0,11,0)),13);
    const path=new THREE.BufferGeometry().setFromPoints([start,end]);
    disposable.add(path); world.add(new THREE.Line(path,lineMaterial));
    const pulse=new THREE.Mesh(geo,gold);
    pulse.scale.setScalar(.55); world.add(pulse);
    pulses.push({pulse,start,end});
  }
  let frame=0, running=false, pointer=null;
  function render() { renderer.render(scene,camera); }
  function tick(now) {
    pulses.forEach(({pulse,start,end},i)=>pulse.position.lerpVectors(start,end,(now/3000+i/seats.length)%1));
    render();
    frame=requestAnimationFrame(tick);
  }
  function resize() {
    const {width,height}=canvas.getBoundingClientRect();
    if (!width || !height) return;
    const half=Math.max(151,170*height/width);
    camera.top=half; camera.bottom=-half;
    camera.left=-half*width/height; camera.right=-camera.left;
    camera.updateProjectionMatrix(); renderer.setSize(width,height,false); render();
  }
  const observer=new ResizeObserver(resize); observer.observe(canvas);
  canvas.onpointerdown=e=>{pointer=e.clientX; canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(pointer!==null){world.rotation.y+=(e.clientX-pointer)*.012;pointer=e.clientX;render();}};
  canvas.onpointerup=canvas.onpointercancel=()=>{pointer=null;};
  canvas.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();world.rotation.y+=e.key==='ArrowLeft'?-.12:.12;render();
    }
  };
  canvas.addEventListener('webglcontextlost',onLost,{once:true});
  pulses.forEach(({pulse})=>{pulse.visible=false;});
  resize();
  return {
    animate(on) {
      if(running===on) return;
      running=on;
      pulses.forEach(({pulse})=>{pulse.visible=on;});
      cancelAnimationFrame(frame);
      if(on) frame=requestAnimationFrame(tick); else render();
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost',onLost);
      cancelAnimationFrame(frame); observer.disconnect();
      disposable.forEach(resource=>resource.dispose());
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    }
  };
}
