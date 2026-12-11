// Each column stores the roof/stack top and snow cap, rail and three dune offsets.
const vertex = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uWorld;
uniform int uSide;
uniform vec2 uLight;
uniform vec3 uPalette[4];
uniform uint uSeedPhase;
out vec4 color;
const int B[16]=int[](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
uint hash(ivec2 p){
  uint h=uSeedPhase^uint(p.x+1)*0x9e3779b1u^uint(p.y+1)*0x85ebca77u;
  h=(h^(h>>16))*0x7feb352du;h=(h^(h>>15))*0x846ca68bu;return h^(h>>16);
}
ivec4 column(int x){return ivec4(texelFetch(uWorld,ivec2(x,0),0)*255.+.5);}
bool skyAt(ivec2 p){return p.y>=72 && p.y<column(p.x).r && !(p.y<150 && hash(p)%180u==0u);}
void main(){
  ivec2 p=ivec2(int(gl_FragCoord.x)+240*uSide,299-int(gl_FragCoord.y));
  int x=p.x,y=p.y;ivec4 col=column(x);
  color=vec4(uPalette[3],1);
  if(y<72 || y>=240){
    vec2 gap=vec2(float(x%12)-5.5,float(min(y,299-y))+.5);
    if(dot(gap,gap)<=9.)color=vec4(0);
    return;
  }
  float d=distance(vec2(p),uLight),dx=float(x)-uLight.x,v;
  if(y<180){
    if(y>=col.r){if(y!=col.r || (col.a&128)==0)color.rgb=uPalette[0];return;}
    if(y<150 && hash(p)%180u==0u)return;
    ivec2 lp=ivec2(floor(uLight+.5));ivec2 delta=abs(p-lp);
    if((delta.x==0 && delta.y<=2 || delta.y==0 && delta.x<=2) && uLight.y>=72. && uLight.y<180. && skyAt(lp))return;
    float g=max(0.,1.-d/90.);
    v=min(.333,.02+.26*pow(float(y-72)/108.,1.5)+.30*g*g);
  } else {
    int r=col.g;
    if(y==r || y==r+1 || ((x&7)==0 && (y==r+2 || y==r+3))){color.rgb=vec3(220,12,7)/255.;return;}
    bool shadow=y>=r+4 && y<=r+5+int(floor(.5+2.*clamp(abs(dx)/120.,0.,1.)));
    if(!shadow){
      int dunes[3]=int[](183+(col.b&7),192+((col.b>>3)&7),225+(col.a&7));
      int depth=1+int(floor(.5+2.*clamp(dx/100.,0.,1.)));
      for(int i=0;i<3;i++){int delta=y-dunes[i];if(delta==0)return;if(delta>0 && delta<=depth){shadow=true;break;}}
    }
    float g=max(0.,1.-d/120.);
    v=shadow?.52+.1*g*g:y<=182?.45:.85+.08*float(y-180)/59.+.07*g*g;
  }
  float s=clamp(v,0.,1.)*3.;int lo=min(int(floor(s)),2);
  float threshold=(float(B[(y&3)*4+(x&3)])+.5)/16.;
  color.rgb=uPalette[lo+int(s-float(lo)>threshold)];
}`;
export function makeGPU(world, side, palette, lost=()=>{}){
  const c=document.createElement("canvas");c.width=240;c.height=300;
  const gl=c.getContext("webgl2",{antialias:false,depth:false,stencil:false,premultipliedAlpha:false});
  if(!gl)return null;
  const program=gl.createProgram(),shaders=[],textures=[];
  const fb=gl.createFramebuffer();
  let active=true;
  const destroy=()=>{
    if(!active)return;active=false;
    c.removeEventListener("webglcontextlost",onLoss);
    gl.deleteFramebuffer(fb);textures.forEach(t=>gl.deleteTexture(t));gl.deleteProgram(program);shaders.forEach(s=>gl.deleteShader(s));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  function onLoss(e){e.preventDefault();active=false;lost();}
  try{
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);shaders.push(shader);gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    function texture(w,h,data){
      const t=gl.createTexture();textures.push(t);gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t;
    }
    const target=texture(240,300,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Incomplete tile framebuffer");
    texture(480,1,world.packed);
    gl.uniform1i(gl.getUniformLocation(program,"uWorld"),0);
    gl.uniform1i(gl.getUniformLocation(program,"uSide"),side);
    gl.uniform3fv(gl.getUniformLocation(program,"uPalette[0]"),palette.slice(0,4).flat().map(x=>x/255));
    gl.uniform1ui(gl.getUniformLocation(program,"uSeedPhase"),world.key);
    const light=gl.getUniformLocation(program,"uLight");
    gl.disable(gl.DITHER);gl.viewport(0,0,240,300);
    c.addEventListener("webglcontextlost",onLoss);
    return {canvas:c,destroy,draw(x,y){
      if(!active||gl.isContextLost())return false;
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);gl.uniform2f(light,x,y);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null);
      gl.blitFramebuffer(0,0,240,300,0,0,240,300,gl.COLOR_BUFFER_BIT,gl.NEAREST);return true;
    },pixels(){
      const bytes=new Uint8Array(240*300*4),image=new ImageData(240,300);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);gl.readPixels(0,0,240,300,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      for(let y=0;y<300;y++)image.data.set(bytes.subarray((299-y)*960,(300-y)*960),y*960);
      return image;
    }};
  }catch(error){console.warn("KAOLY GPU",error.message);destroy();return null;}
}
