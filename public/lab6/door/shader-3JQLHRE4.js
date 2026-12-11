var i={width:936,height:1288,layers:{sky:[0,0,250],mountains:[250,132,124],city:[374,132,140],foreground:[514,0,536],windows:[1050,88,34],windowData:1084},rainBins:[0,5242880,67108864,67371008,512,16448,0,33554432,0,0,0,134219776,0,0,0,0,8388736,16777216,16777216,0,524288,0,8192,0,0,0,65568,0,0,2097152,2097152,0,136192,33792,0,0,0,0,0,2,0,0,0,0,0,1,0,0,0,256,8,8,16,0,0,0,0,0,4,0]};var{sky:t,mountains:a,city:o,foreground:c,windows:e,windowData:l}=i.layers,v=`#version 300 es
precision highp float;
precision highp int;
uniform sampler2D atlas;
uniform vec4 view;
uniform vec2 parallax;
uniform float time;
out vec4 color;

vec4 over(vec4 bottom, vec4 top) { return top + bottom * (1.0 - top.a); }
vec4 pixel(ivec2 p, int offset, int top, int height, int width) {
  if (p.x < 0 || p.x >= width || p.y < top || p.y >= top + height) return vec4(0);
  return texelFetch(atlas, ivec2(p.x, p.y - top + offset), 0);
}
vec4 solid(vec3 rgb) { return vec4(rgb / 255.0, 1); }
vec4 translucent(vec3 rgb, float alpha) { return vec4(rgb / 255.0 * alpha, alpha); }

float hash(int a, int b) {
  uint h = uint(a) * 374761393u + uint(b) * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
uint windowDigit(ivec2 p, int digit) {
  ivec2 at = p + ivec2((digit % 2) * 468, ${l-e[1]} + (digit / 2) * ${e[2]});
  return uint(texelFetch(atlas, at, 0).r * 15.0 + 0.5);
}
bool lit(ivec2 p, float t) {
  uint id = 0u, phase = 0u;
  for (int i = 0; i < 3; ++i) id = (id << 4) | windowDigit(p, i);
  for (int i = 3; i < 11; ++i) phase = (phase << 4) | windowDigit(p, i);
  return hash(int(id), int(t / 6000.0 + float(phase) * (7.0 / 4294967296.0))) < 0.85;
}
int rnd(float x) { return int(floor(x + 0.5)); }
bool inside(ivec2 p, int x, int y, int w, int h) {
  ivec2 d = p - ivec2(x, y);
  return d.x >= 0 && d.x < w && d.y >= 0 && d.y < h;
}
vec4 boats(ivec2 p, vec4 rgb, float t) {
  if (p.y < 93 || p.y > 112) return rgb;
  int x = rnd(mod(t * 0.004, 556.0) - 60.0);
  ivec2 q = p - ivec2(x, 0);
  vec4 red = solid(vec3(232, 49, 58)), edge = solid(vec3(158, 29, 38));
  vec4 wood = solid(vec3(74, 42, 26)), dark = solid(vec3(58, 34, 22));
  vec4 gold = solid(vec3(255, 204, 77)), cream = solid(vec3(244, 233, 200));
  if (inside(q,5,95,7,3) || inside(q,4,98,9,4) || inside(q,4,102,10,4) ||
      inside(q,13,98,5,3) || inside(q,13,101,6,5)) rgb = red;
  if (inside(q,4,98,9,1) || inside(q,4,102,9,1) || inside(q,13,101,6,1)) rgb = edge;
  if (inside(q,9,93,1,15) || inside(q,16,96,1,12) || inside(q,3,110,18,2)) rgb = dark;
  if (inside(q,1,108,22,2) || inside(q,20,105,4,3)) rgb = wood;
  if (q.y == 108 && (q.x == 6 || q.x == 12 || q.x == 18)) rgb = gold;
  q = p - ivec2(rnd(476.0 - mod(t * 0.0026, 536.0)), 0);
  if (inside(q,0,110,12,2)) rgb = solid(vec3(47, 212, 140));
  if (inside(q,1,107,10,3)) rgb = cream;
  if (q.y == 108 && (q.x == 3 || q.x == 6 || q.x == 9)) rgb = gold;
  q = p - ivec2(346, int(t / 1400.0) % 2);
  if (inside(q,0,110,18,2) || inside(q,18,110,3,1)) rgb = cream;
  if (inside(q,3,106,10,4)) rgb = solid(vec3(223, 227, 255));
  if (inside(q,8,100,1,6)) rgb = solid(vec3(155, 151, 201));
  if (inside(q,8,99,1,1)) rgb = gold;
  return rgb;
}
vec4 laser(vec4 rgb, ivec2 p, vec2 origin, float phase, vec3 tint, float t, float fade) {
  float angle = -1.570796327 + sin(t / 1600.0 + phase) * 0.8;
  vec2 step = vec2(cos(angle), sin(angle));
  int k = rnd((float(p.y) - origin.y) / step.y);
  for (int i = -1; i <= 1; ++i) {
    int s = k + i;
    if (s >= 0 && s < 90) {
      vec2 at = origin + step * float(s);
      if (at.y >= -16.0 && all(equal(ivec2(floor(at + 0.5)), p))) rgb = over(rgb, translucent(tint, fade));
    }
  }
  return rgb;
}
uint rainCandidates(int bin) {
  const uint bins[60] = uint[60](${i.rainBins.map(r=>r+"u").join(",")});
  if (bin < 0 || bin >= 60) return 0u;
  return bins[bin];
}
vec4 rain(vec4 rgb, ivec2 p, float t, uint candidates) {
  while (candidates != 0u) {
    // Clear the lowest set bit. The corresponding bit index is the drop ID.
    uint low = candidates & (0u - candidates);
    int i = int(round(log2(float(low))));
    candidates &= candidates - 1u;
    float y = mod(hash(i,2) * 268.0 + t * 0.1 * (0.8 + hash(i,3) * 0.6), 268.0) - 16.0;
    int iy = rnd(y);
    if (p.y >= iy && p.y < iy + 3) {
      float fx = hash(i,1) * 476.0 - y * 0.25;
      int x = rnd(fx - trunc(fx / 436.0) * 436.0 - 24.0);
      if (p.x == x) rgb = over(rgb, translucent(vec3(190,200,255), 0.22));
    }
  }
  return rgb;
}
void main() {
  vec2 point = vec2(gl_FragCoord.x / view.w, view.y - gl_FragCoord.y / view.w);
  vec2 d = point - vec2(view.x * 0.5, view.z);
  float magnification = 0.78 * (1.0 + 0.42 * dot(d, d) / 25600.0);
  ivec2 src = clamp(ivec2(floor((vec2(218, 136) + d * magnification) * 2.0)), ivec2(0), ivec2(871, 535));
  ivec2 origin = ivec2(32, 0);
  ivec2 far = src + origin - ivec2(floor(parallax + 0.5)) * 2;
  ivec2 mountain = src + origin - ivec2(floor(parallax * 0.8 + 0.5)) * 2;
  ivec2 city = src + origin - ivec2(floor(parallax * 0.55 + 0.5)) * 2;
  ivec2 p = (city - (city & 1)) / 2 - ivec2(40, 16);
  ivec2 near = src / 2 - ivec2(24, 16);
  vec4 rgb = pixel(ivec2(far.x, min(far.y, ${t[2]-1})), ${t.join(",")}, 936);

  float t = floor(time * 0.012) / 0.012;
  float plane = mod(t, 50000.0);
  if (plane < 30000.0) {
    ivec2 air = (far - (far & 1)) / 2 - ivec2(40, 16);
    int x = rnd(-20.0 + plane * 456.0 / 30000.0), y = rnd(18.0 + plane / 5000.0);
    if (inside(air,x,y,3,1)) rgb = solid(vec3(155, 151, 201));
    if (int(t / 450.0) % 2 == 1 && inside(air,x-1,y,1,1)) rgb = solid(vec3(232, 49, 58));
  }
  rgb = over(rgb, pixel(mountain, ${a.join(",")}, 936));
  float lt = mod(t, 40000.0);
  if (lt < 6000.0 && p.y <= 70) {
    float fade = 0.35 * min(1.0, min(lt, 6000.0 - lt) / 900.0);
    rgb = laser(rgb, p, vec2(303,55), 0.0, vec3(67,215,230), t, fade);
    rgb = laser(rgb, p, vec2(331,66), 1.3, vec3(47,212,140), t, fade);
    rgb = laser(rgb, p, vec2(54,70), 2.1, vec3(232,49,58), t, fade);
  }
  rgb = over(rgb, pixel(city, ${o.join(",")}, 936));
  ivec2 window = p + ivec2(40,16);
  vec4 light = pixel(window, ${e.join(",")}, 468);
  if (light.a > 0.0 && lit(window, t)) rgb = light;
  rgb = boats(p, rgb, t);
  if (p.y >= 107 && p.y < 119 && (p.x < 110 || p.x > 278)) {
    for (int i = 0; i < 12; ++i) {
      int x = int(hash(i,int(t/400.0))*388.0), y = 107 + int(hash(i+99,int(t/400.0))*12.0);
      if (all(equal(p, ivec2(x, y)))) rgb = solid(i % 2 == 1 ? vec3(255,204,77) : vec3(244,233,200));
    }
  }
  rgb = over(rgb, pixel(src, ${c.join(",")}, 872));
  int rise = 141 - near.y;
  if (rise >= 0 && rise < 18 && rise % 2 == 0 &&
      near.x == rnd(162.0 + sin(t / 700.0 + float(rise) * 0.45) * float(rise) / 6.0))
    rgb = over(rgb, translucent(vec3(207,202,240), 0.28));
  float flicker = mod(t, 9000.0);
  if (((flicker > 8300.0 && flicker < 8420.0) || (flicker > 8520.0 && flicker < 8580.0)) &&
      inside(near,90,56,20,56)) rgb = over(rgb, translucent(vec3(11,14,42), 0.6));
  float rainX = float(near.x + 24) + float(near.y) * 0.25;
  uint candidates = rainCandidates(int(floor(rainX / 8.0))) | rainCandidates(int(floor((rainX + 436.0) / 8.0)));
  rgb = rain(rgb, near, t, candidates);
  float v = smoothstep(0.65, 1.35, length(d) / (view.x * 0.5));
  float shade = floor(256.0 * (1.0 - 0.45 * v) + 0.5);
  color = vec4(floor(rgb.rgb * 255.0 * shade / 256.0) / 255.0, 1);
}
`;export{v as default};
