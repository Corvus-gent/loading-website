const seatNames = ['Codex','Claude Code','Claude chat','Grok','ChatGPT Go','DeepSeek','Qwen','Kimi','GLM','Ollama'];
const seats = seatNames.map((name,i) => {
  const angle = i * 2 * Math.PI / seatNames.length - Math.PI / 2;
  return {name,x:100*Math.cos(angle),y:112*Math.sin(angle)};
});

function svg(parent,type,attrs,text) {
  const element = document.createElementNS('http://www.w3.org/2000/svg',type);
  for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
  if (text) element.textContent = text;
  parent.append(element);
  return element;
}

export function initBrain(motion) {
  const scene = document.querySelector('#brain-scene');
  const map = document.querySelector('#brain-map');
  const pause = document.querySelector('#brain-pause');
  const toggle = document.querySelector('#brain-3d');
  const status = document.querySelector('#brain-status');
  svg(map,'desc',{},'The orchestrator uses the ntfy bus to reach ' + seatNames.join(', ') + '.');
  let active=false, paused=false, space;
  function sync() {
    const running = active && !paused && !motion.matches && !document.hidden;
    map.classList.toggle('running',running && !space);
    pause.hidden = motion.matches;
    pause.textContent = paused ? 'Resume pulses' : 'Pause pulses';
    space?.animate(running);
  }
  for (const [i,{name,x,y}] of seats.entries()) {
    const group = svg(map,'g',{},null);
    const angle = Math.atan2(y,x), hubX=29*Math.cos(angle), hubY=29*Math.sin(angle);
    svg(group,'line',{x1:hubX,y1:hubY,x2:x,y2:y,class:'seat-edge'});
    const pulse = svg(group,'circle',{cx:hubX,cy:hubY,r:1.9,class:'pulse'});
    pulse.style.setProperty('--dx',(x-hubX)+'px');
    pulse.style.setProperty('--dy',(y-hubY)+'px');
    pulse.style.setProperty('--delay',(-i*.31)+'s');
    svg(group,'circle',{cx:x,cy:y,r:4,fill:'#d2b8ed'});
    const side = Math.abs(x)<1 ? 0 : Math.sign(x);
    svg(group,'text',{x:x+side*9,y:y+(side?3:Math.sign(y)*11+2),'text-anchor':side===0?'middle':side>0?'start':'end'},name);
  }
  svg(map,'circle',{cx:0,cy:0,r:29,fill:'#241a32',stroke:'#ffd166'});
  svg(map,'circle',{cx:0,cy:0,r:3,fill:'#ffd166'});
  svg(map,'text',{x:0,y:-8,'text-anchor':'middle'},'Orchestrator');
  svg(map,'text',{x:0,y:15,'text-anchor':'middle'},'ntfy bus');
  pause.onclick = () => { paused=!paused; sync(); };
  motion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting;sync();}).observe(scene);
  sync();

  function flat(message='') {
    space?.dispose();
    space=null;
    map.style.display='';
    toggle.textContent='Explore in 3D';
    toggle.setAttribute('aria-pressed','false');
    status.textContent=message;
    sync();
  }
  toggle.onclick = async () => {
    if (space) { flat(); return; }
    toggle.disabled=true;
    status.textContent='Loading 3D view…';
    try {
      const {openSpace} = await import('./space.js');
      space = await openSpace(scene,seats,()=>flat('3D context lost. The seat map is available.'));
      map.style.display='none';
      toggle.textContent='Flat view';
      toggle.setAttribute('aria-pressed','true');
      status.textContent='Drag sideways or use the arrow keys to rotate the seats.';
      sync();
    } catch {
      flat('3D is unavailable on this device. The seat map is available.');
    } finally { toggle.disabled=false; }
  };
}
