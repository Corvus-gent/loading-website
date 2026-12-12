const projection=`
uniform vec2 orbit;
uniform vec3 camera;
mat3 viewRotation(){
 float c=cos(orbit.x),s=sin(orbit.x),p=cos(orbit.y),q=sin(orbit.y);
 return mat3(c,-q*s,p*s, 0.,p,q, -s,-q*c,p*c);
}
vec4 project(vec3 position){
 vec3 v=viewRotation()*position;
 float d=camera.z-v.z;
 return vec4(v.x*camera.y/camera.x,(v.y+.02)*camera.y,1.01*d-.20,d);
}`;
const modelVertex='#version 300 es\n'+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uvFront;
layout(location=3) in vec2 uvBack;
layout(location=4) in float lining;
out vec3 N;out vec3 P;out vec2 F;out vec2 B;out float side;out float inside;
`+projection+`
void main(){
 P=(viewRotation()*position);N=viewRotation()*normal;
 F=uvFront;B=uvBack;side=smoothstep(-.25,.25,normal.z);inside=lining;
 gl_Position=project(position);
}`;
const modelFragment=`#version 300 es
precision highp float;
uniform sampler2D frontImage,backImage;
uniform float angle,wire,soft;
in vec3 N;in vec3 P;in vec2 F;in vec2 B;in float side;in float inside;
out vec4 color;
void main(){
 vec3 n=normalize(N), light=normalize(vec3(sin(angle),.63,cos(angle)));
 vec3 view=normalize(vec3(0.,0.,3.6)-P);
 float rim=pow(1.-abs(dot(n,view)),2.);
 if(wire>.5){color=vec4(mix(vec3(.18,.48,.9),vec3(.69,.85,.98),rim),1.);return;}
 vec3 ink=mix(texture(backImage,B).rgb,texture(frontImage,F).rgb,side);
 float lambert=max(dot(n,light),0.);
 float diffuse=mix(.56,.76,soft)+mix(.60,.33,soft)*lambert;
 vec3 rimLight=vec3(.22,.31,.48)*rim*(.37+.63*max(dot(n,normalize(vec3(-.72,.24,-.58))),0.));
 color=vec4(ink*diffuse*inside+rimLight*inside,1.);
}`;
const floorVertex='#version 300 es\n'+projection+`
out vec2 ground;
void main(){
 vec2 corners[4]=vec2[4](vec2(-7.,-7.),vec2(7.,-7.),vec2(-7.,7.),vec2(7.,7.));
 ground=corners[gl_VertexID];gl_Position=project(vec3(ground.x,-1.03,ground.y));
}`;
const floorFragment=`#version 300 es
precision highp float;
in vec2 ground;out vec4 color;
void main(){
 float r=length(ground), edge=fwidth(r);
 float disc=1.-smoothstep(1.13,1.13+edge,r);
 float ring=1.-smoothstep(.0,edge+.004,abs(r-1.11));
 float shadow=exp(-4.*dot(ground*vec2(1.2,2.1),ground*vec2(1.2,2.1)));
 vec3 floor=mix(vec3(.073,.080,.092),vec3(.145,.158,.18),disc);
 floor-=shadow*vec3(.075,.078,.082);
 floor+=ring*vec3(.17,.21,.31);
 color=vec4(floor,1.-smoothstep(2.,6.,r));
}`;
function program(gl,vert,frag){
 const p=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(p,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 return p;
}
export function engine(canvas,gl,library){
 const model=program(gl,modelVertex,modelFragment),floor=program(gl,floorVertex,floorFragment);
 const uniforms=new Map();
 function uniform(p,name){const key=(p===model?'m':'f')+name;if(!uniforms.has(key))uniforms.set(key,gl.getUniformLocation(p,name));return uniforms.get(key)}
 const meshes=new Map(),textures=new Map();let ticket=0,active;
 function mesh(kind, meshBuffer){
  if(meshes.has(kind))return meshes.get(kind);
  const buffer=meshBuffer ?? library.windowFor(kind+'.mesh').slice().buffer;
  const [vertices,count]=new Uint32Array(buffer,0,2);
  const indices=new Uint16Array(buffer,8+vertices*22,count);
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,new Int16Array(buffer,8,vertices*11),gl.STATIC_DRAW);
  let byte=0;
  [3,3,2,2,1].forEach((size,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.SHORT,true,22,byte);byte+=size*2});
  function element(data){const b=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data,gl.STATIC_DRAW);return b}
  const value={vao,faces:element(indices),indices,count};
  meshes.set(kind,value);gl.bindVertexArray(null);return value;
 }
 // Only the optional wireframe inspector needs an additional index buffer.
 function wireBuffer(m){
  if(m.lines)return m.lines;
  const lines=new Uint16Array(m.count*2);
  for(let i=0;i<m.count;i+=3){
   const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];
   lines.set([a,b,b,c,c,a],i*2);
  }
  m.lines=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.lines);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,lines,gl.STATIC_DRAW);return m.lines;
 }
 async function texture(key){
  if(!textures.has(key)){
   const promise=(async()=>{
    const img=new Image();img.src=library.url(key);await img.decode();
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    return tex;
   })();textures.set(key,promise);
  }
  return textures.get(key);
 }
 async function prepare(v){
  const [front,back]=await Promise.all([texture(v.front),texture(v.back)]);
  return {mesh:mesh(v.kind,v.meshBuffer),front,back};
 }
 async function load(v){
  const id=++ticket, prepared=await prepare(v);
  if(ticket===id)active=prepared;
 }
 gl.useProgram(model);gl.uniform1i(uniform(model,'frontImage'),0);gl.uniform1i(uniform(model,'backImage'),1);
 gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 function draw(state,views=[active]){
  if(!views[0])return;
  const {width,height}=canvas.getBoundingClientRect();
  if(!width||!height)return;
  const dpr=Math.min(window.devicePixelRatio||1,state.dpr,Math.sqrt(1500000/(width*height)));
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  for(let slot=0;slot<views.length;slot++){
   const left=Math.round(w*slot/views.length),right=Math.round(w*(slot+1)/views.length);
   gl.viewport(left,0,right-left,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(left,0,right-left,h);
   drawView(state,views[slot],(right-left)/h);
  }
  gl.disable(gl.SCISSOR_TEST);
 }
 function drawView(state,modelView,aspect){
  const zoom=state.zoom*Math.min(1,aspect/.9);
  function bind(p){gl.useProgram(p);gl.uniform2f(uniform(p,'orbit'),state.yaw,state.pitch);gl.uniform3f(uniform(p,'camera'),aspect,2.95*zoom,3.54)}
  bind(floor);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  bind(model);
  gl.uniform1f(uniform(model,'angle'),state.light);gl.uniform1f(uniform(model,'soft'),state.soft?1:0);
  gl.uniform1f(uniform(model,'wire'),0);
  for(const [i,image] of [modelView.front,modelView.back].entries()){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,image)}
  const m=modelView.mesh;gl.bindVertexArray(m.vao);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.faces);
  if(state.wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
  gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
  if(state.wire){
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.uniform1f(uniform(model,'wire'),1);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wireBuffer(m));
   gl.drawElements(gl.LINES,m.count*2,gl.UNSIGNED_SHORT,0);
  }
 }
 return {load,prepare,draw};
}
