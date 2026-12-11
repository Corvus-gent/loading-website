import {BW, OX, OY, M, Q, SW, SH, liveRects} from './art.js';
import {breakpoint, narrow, wide} from './views.generated.js';

export const S = 0.78, K = 0.42, U = 160;

export function viewFor(width, dpr = 2) {
  const scale = dpr >= 1.5 ? 2 : 1;
  const [viewWidth, height, fx, fy] = width >= breakpoint ? wide : narrow;
  return {width: viewWidth, height, fx, fy, scale};
}

export function project(x, y, {fx, fy}) {
  const dx = x - fx;
  const dy = y - fy;
  const m = S * (1 + K * (dx * dx + dy * dy) / (U * U));
  return [
    Math.min(SW * Q - 1, Math.max(0, Math.floor((BW / 2 + OX + dx * m) * Q))),
    Math.min(SH * Q - 1, Math.max(0, Math.floor((120 + OY + dy * m) * Q))),
  ];
}

export function shade(x, y, {fx, fy, width}) {
  const distance = Math.hypot(x - fx, y - fy) / (width / 2);
  const v = Math.max(0, Math.min(1, (distance - 0.65) / 0.7));
  return Math.round(256 * (1 - 0.45 * v * v * (3 - 2 * v)));
}

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D sky, mountains, city, foreground, live;
uniform vec4 view;
uniform vec2 farOff, mountainOff, cityOff;
out vec4 color;

vec4 over(vec4 bottom, vec4 top) {
  return top + bottom * (1.0 - top.a);
}

vec4 readPixel(sampler2D layer, ivec2 at) {
  if (any(lessThan(at, ivec2(0))) || any(greaterThanEqual(at, textureSize(layer, 0)))) return vec4(0);
  return texelFetch(layer, at, 0);
}

vec4 livePixel(ivec2 src, vec2 offset, int row) {
  ivec2 at = src / 2 + ivec2(${M}, 0) - ivec2(offset);
  const ivec3 rects[4] = ivec3[4](${liveRects.map(({top, height, offset}) => `ivec3(${top}, ${height}, ${offset})`).join(',')});
  ivec3 rect = rects[row];
  int y = at.y - rect.x;
  if (y < 0 || y >= rect.y) return vec4(0);
  return readPixel(live, ivec2(at.x, y + rect.z));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / view.w, view.y - gl_FragCoord.y / view.w);
  vec2 d = p - vec2(view.x * 0.5, view.z);
  float m = ${S} * (1.0 + ${K} * dot(d, d) / ${U * U}.0);
  ivec2 src = clamp(ivec2(floor((vec2(${BW / 2 + OX}.0, ${120 + OY}.0) + d * m) * 2.0)),
    ivec2(0), ivec2(${SW * Q - 1}, ${SH * Q - 1}));
  ivec2 margin = ivec2(${M * Q}, 0);
  vec4 rgb = readPixel(sky, src + margin - ivec2(farOff * 2.0));
  rgb = over(rgb, livePixel(src, farOff, 0));
  rgb = over(rgb, readPixel(mountains, src + margin - ivec2(mountainOff * 2.0)));
  rgb = over(rgb, livePixel(src, cityOff, 1));
  rgb = over(rgb, readPixel(city, src + margin - ivec2(cityOff * 2.0)));
  rgb = over(rgb, livePixel(src, cityOff, 2));
  rgb = over(rgb, readPixel(foreground, src));
  rgb = over(rgb, livePixel(src, vec2(0), 3));
  float v = smoothstep(0.65, 1.35, length(d) / (view.x * 0.5));
  float shade = floor(256.0 * (1.0 - 0.45 * v) + 0.5);
  color = vec4(floor(rgb.rgb * 255.0 * shade / 256.0) / 255.0, 1);
}`;

export function webglLens(gl, art) {
  const program = gl.createProgram();
  const shaders = [];
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    for (const shader of shaders) gl.deleteShader(shader);
  }

  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const textures = ['sky', 'mountains', 'city', 'foreground', 'live'].map((name, unit) => {
    const canvas = [art.sky, art.mtn, art.city, art.fg, art.live][unit];
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
    return texture;
  });
  const [dimensions, far, mountain, city] = ['view', 'farOff', 'mountainOff', 'cityOff']
    .map(name => gl.getUniformLocation(program, name));
  return {
    resize({width, height, fy, scale}) {
      gl.viewport(0, 0, width * scale, height * scale);
      gl.uniform4f(dimensions, width, height, fy, scale);
    },
    upload() {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, art.live);
    },
    frame(x, y) {
      gl.uniform2f(far, Math.round(x), Math.round(y));
      gl.uniform2f(mountain, Math.round(x * 0.8), Math.round(y * 0.8));
      gl.uniform2f(city, Math.round(x * 0.55), Math.round(y * 0.55));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      for (const texture of textures) gl.deleteTexture(texture);
      gl.deleteProgram(program);
    },
  };
}
