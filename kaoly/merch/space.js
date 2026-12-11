import {angle,distance,scale,unit,sub,mix,mobius,slerp,geodesic,norm,hyperDistance} from './math.js';
export const colors={soft:'#fc762f',dig:'#a79ff5',loud:'#ff6fb5',club:'#3fcb9f',merge:'#ffcc33'};
const average=rows=>rows[0].map((_,j)=>rows.reduce((s,p)=>s+p[j],0)/rows.length);
export function createSpace(canvas,data,result,onPick){
  const ctx=canvas.getContext('2d'),nodes=[],edges=[],byId=new Map(),zero=[0,0,0];
  const factor=.95/Math.max(...result.points.map(p=>norm(p.pos)));
  function add(id,name,kind,group,pos,parent,design,f){
    const e=scale(pos,factor),dir=unit(pos),s=norm(dir)?dir:[0,1,0];
    const outward=parent?unit(mix(unit(sub(e,parent.loc[0])),s,.3)):s;
    const h=!parent?zero:kind==='super'?scale(s,Math.tanh(.8)):mobius(parent.loc[2],scale(outward,Math.tanh(kind==='cluster'?.55:.45)));
    const n={id,name,kind,group,design,f,loc:[e,s,h]};
    nodes.push(n);byId.set(id,n);
    if(parent)edges.push({a:parent,b:n,group});
    return n;
  }
  const root=add('drop','Drop #1 · Paris','merge','merge',zero,null,'drop');
  Object.entries(data.supers).forEach(([id,name])=>{
    const cs=result.clusters.filter(c=>c.super===id),pts=result.points.filter(p=>cs.some(c=>c.id===p.cluster));
    const s=add(id,name,'super',id,average(pts.map(p=>p.pos)),root,cs[0].id,average(pts.map(p=>p.f)));
    cs.forEach(c=>{
      const members=pts.filter(p=>p.cluster===c.id);
      const n=add(c.id,c.name,'cluster',id,c.pos,s,c.id,average(members.map(p=>p.f)));
      members.forEach((p,i)=>add(c.id+i,p.name,'point',id,p.pos,n,c.id,p.f));
    });
  });
  data.merges.filter(m=>m.id!=='drop').forEach(m=>{
    const [a,b]=m.parents.map(k=>byId.get(k)),n=add(m.id,m.name,'merge','merge',zero,null,m.id,mix(a.f,b.f,.5));
    n.loc=[mix(a.loc[0],b.loc[0],.5),slerp(a.loc[1],b.loc[1],.5),geodesic(a.loc[2],b.loc[2],.5)];
    for(const parent of [a,b])edges.push({a:parent,b:n,group:parent.group});
  });
  root.f=average(result.points.map(p=>p.f));
  let geometry=0,from=[],to=[],started=0,yaw=.65,pitch=.27,selected=root,drag,hover,trails=false,last=0;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  edges.forEach(({a,b,group})=>{
    for(let i=0;i<=12;i++){
      const t=i/12;
      to.push([mix(a.loc[0],b.loc[0],t),slerp(a.loc[1],b.loc[1],t),geodesic(a.loc[2],b.loc[2],t)]);
    }
  });
  const samples=[...nodes.map(n=>n.loc),...to];from=samples.map(p=>p[0]);
  const geometries=[0,1,2].map(g=>samples.map(p=>p[g]));
  const fraction=time=>motion.matches?1:Math.max(0,Math.min(1,(time-started)/800));
  function coords(time){const t=fraction(time),u=t*t*(3-2*t);return (t===1?geometries[geometry]:samples.map((p,i)=>mix(from[i],p[geometry],u)))}
  let w,h;
  function project(p){
    const x=p[0]*Math.cos(yaw)+p[2]*Math.sin(yaw),z=p[2]*Math.cos(yaw)-p[0]*Math.sin(yaw),y=p[1]*Math.cos(pitch)-z*Math.sin(pitch);
    const k=Math.min(w,h)*.43;
    return [w/2+x*k,h/2-y*k];
  }
  function shell(r){
    ctx.strokeStyle='#78867e';ctx.globalAlpha=.32;ctx.lineWidth=.6;
    for(let axis=0;axis<6;axis++){
      ctx.beginPath();
      for(let i=0;i<=60;i++){const t=i*Math.PI/30,a=axis*Math.PI/6;const p=project([r*Math.cos(t)*Math.cos(a),r*Math.sin(t),r*Math.cos(t)*Math.sin(a)]);i?ctx.lineTo(...p):ctx.moveTo(...p)}
      ctx.stroke();
    }
  }
  const glow=new Map(Object.entries(colors).map(([group,color])=>{
    const sprite=document.createElement('canvas');sprite.width=sprite.height=32;
    const g=sprite.getContext('2d'),fill=g.createRadialGradient(16,16,0,16,16,16);
    fill.addColorStop(0,color+'c0');fill.addColorStop(.4,color+'30');fill.addColorStop(1,color+'00');
    g.fillStyle=fill;g.fillRect(0,0,32,32);return [group,sprite];
  }));
  function draw(time){
    if(!w||!h)return;
    const positions=coords(time).map(project);
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=trails&&!motion.matches?.21:1;ctx.fillStyle='#171c19';ctx.fillRect(0,0,w,h);
    if(geometry) shell(1);
    if(geometry===2)[1,2,3].forEach(d=>shell(Math.tanh(d/2)));
    ctx.globalCompositeOperation='lighter';
    edges.forEach((e,j)=>{
      const start=nodes.length+j*13;
      const hue={soft:21,dig:249,loud:331,club:161,merge:45}[e.group];
      ctx.globalAlpha=.4;ctx.strokeStyle='hsl('+(hue+(motion.matches?0:30*Math.sin(time/1300+j)))+' 75% 65%)';ctx.lineWidth=1;ctx.beginPath();
      for(let i=0;i<13;i++)i?ctx.lineTo(...positions[start+i]):ctx.moveTo(...positions[start]);
      ctx.stroke();
    });
    ctx.globalAlpha=1;
    nodes.forEach((n,i)=>{
      const [x,y]=positions[i];n.screen=[x,y];ctx.fillStyle=colors[n.group];const radius=n.kind==='point'?6:12;ctx.drawImage(glow.get(n.group),x-radius,y-radius,2*radius,2*radius);
      ctx.beginPath();if(n.kind==='merge'){ctx.moveTo(x,y-6);ctx.lineTo(x+6,y);ctx.lineTo(x,y+6);ctx.lineTo(x-6,y);ctx.closePath()}else ctx.arc(x,y,n.kind==='point'?2.8:5,0,Math.PI*2);ctx.fill();
      if(n===selected){ctx.strokeStyle='white';ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.stroke()}
    });
    ctx.globalCompositeOperation='source-over';
  }
  let visible=false, animation=0;
  function schedule(){
    cancelAnimationFrame(animation);
    if(visible && !document.hidden && !motion.matches) animation=requestAnimationFrame(frame);
  }
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(canvas);
  document.addEventListener('visibilitychange',schedule);
  function frame(t){
    if(t-last<32){animation=requestAnimationFrame(frame);return}
    if(!motion.matches&&!drag&&!hover)yaw+=Math.min(t-last,50)*.00014;
    draw(t);
    last=t;animation=requestAnimationFrame(frame);
  }
  new ResizeObserver(()=>{
    w=canvas.clientWidth;h=canvas.clientHeight;
    const d=Math.min(devicePixelRatio,2);canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0);draw(performance.now());
  }).observe(canvas);
  function near(e){
    const rect=canvas.getBoundingClientRect(),p=[e.clientX-rect.left,e.clientY-rect.top];
    return nodes.filter(n=>n.screen&&distance(p,n.screen)<=16).sort((a,b)=>distance(a.screen,p)-distance(b.screen,p))[0];
  }
  function pick(n){selected=n;onPick(n);draw(performance.now())}
  canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(drag){yaw+=(e.clientX-drag.x)*.009;pitch+=(e.clientY-drag.y)*.009;drag.moved||=Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>4;drag.x=e.clientX;drag.y=e.clientY;draw(performance.now())}
    else {hover=near(e);document.querySelector('#hover').textContent=hover?.name||''}
  };
  canvas.onpointerleave=()=>{hover=null;document.querySelector('#hover').textContent=''};
  canvas.onpointerup=e=>{if(drag&&!drag.moved){const n=near(e);if(n)pick(n)}drag=null};
  canvas.onpointercancel=()=>{drag=null};
  motion.addEventListener('change',()=>{draw(performance.now());schedule()});
  const a=byId.get('soft'),b=byId.get('dig');
  return {nodes,distances:[distance(a.loc[0],b.loc[0])/factor,angle(a.loc[1],b.loc[1]),hyperDistance(a.loc[2],b.loc[2])],
    pick:id=>pick(byId.get(id)),setGeometry:i=>{const t=performance.now();from=coords(t);geometry=i;started=t;draw(t)},setTrails:b=>{trails=b}};
}
