import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {jsRemap, lensFixture, lookup, scratch} from './fixture.mjs';

const encode = view => Buffer.from(view.buffer, view.byteOffset, view.byteLength).toString('base64');

async function browserBench({width, height, input, lut, reference, wgsl}) {
  const decode = value => new Uint32Array(Uint8Array.from(atob(value), c => c.charCodeAt(0)).buffer);
  const source = decode(input), lookup = decode(lut), expected = decode(reference);
  const pixels = width * height, batch = 36;
  const waitUntil = async done => {
    const deadline = performance.now() + 10_000;
    while (!done()) {
      if (performance.now() > deadline) throw Error('Timed out waiting for WebGL');
      await new Promise(resolve => setTimeout(resolve, 2));
    }
  };
  const median = values => Number(values.sort((a, b) => a - b)[Math.floor(values.length / 2)].toFixed(3));
  const check = (actual, name) => {
    for (let i = 0; i < pixels; i++) {
      if (actual[i] !== expected[i]) throw Error(`${name} differs from JavaScript at pixel ${i}`);
    }
  };

  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw Error('WebGL2 unavailable');
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
    precision highp int;
    uniform highp usampler2D source;
    uniform highp usampler2D lens;
    out highp uvec4 color;
    void main() {
      uint entry = texelFetch(lens, ivec2(gl_FragCoord.xy), 0).r;
      uint at = entry & 0x7ffffu;
      uint p = texelFetch(source, ivec2(int(at % 872u), int(at / 872u)), 0).r;
      uint w = entry >> 19u;
      uint rb = (((p & 0x00ff00ffu) * w) >> 8u) & 0x00ff00ffu;
      uint green = (((p & 0x0000ff00u) * w) >> 8u) & 0x0000ff00u;
      color = uvec4(0xff000000u | rb | green, 0u, 0u, 1u);
    }`],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  function texture(unit, w, h, data) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, w, h, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, data);
    return t;
  }
  texture(0, 872, 536, source);
  texture(1, width, height, lookup);
  gl.uniform1i(gl.getUniformLocation(program, 'source'), 0);
  gl.uniform1i(gl.getUniformLocation(program, 'lens'), 1);
  const glOutput = texture(2, width, height, null);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, glOutput, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Integer framebuffer incomplete');
  gl.viewport(0, 0, width, height);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const rgba = new Uint32Array(pixels * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA_INTEGER, gl.UNSIGNED_INT, rgba);
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL integer readback failed');
  check(Uint32Array.from(expected, (_, i) => rgba[i * 4]), 'WebGL2');
  const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const glRenderer = rendererInfo && gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL);
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');

  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return {width, height, glRenderer, webgpu: 'unavailable', parity: ['WebGL2']};
  const timerAvailable = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({requiredFeatures: timerAvailable ? ['timestamp-query'] : []});
  const module = device.createShaderModule({code: wgsl});
  for (const msg of (await module.getCompilationInfo()).messages) {
    if (msg.type === 'error') throw Error(msg.message);
  }
  const bytes = pixels * 4;
  function buffer(data, usage) {
    const result = device.createBuffer({size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST});
    device.queue.writeBuffer(result, 0, data);
    return result;
  }
  const sourceBuffer = buffer(source, GPUBufferUsage.STORAGE);
  const lookupBuffer = buffer(lookup, GPUBufferUsage.STORAGE);
  const uniformBuffer = buffer(new Uint32Array([width, height]), GPUBufferUsage.UNIFORM);
  const output = device.createBuffer({size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC});
  const readback = device.createBuffer({size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
  const timestamps = timerAvailable && {
    querySet: device.createQuerySet({type:'timestamp', count:2}),
    resolve: device.createBuffer({size:16, usage:GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC}),
    read: device.createBuffer({size:16, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST}),
  };
  const configurations = [
    {x:8, y:8, block:1}, {x:16, y:8, block:1}, {x:32, y:4, block:1},
    {x:16, y:8, block:8}, {x:16, y:8, block:16},
  ];
  if (width % 4 === 0) configurations.push(
    {x:16, y:8, block:1, vector:true},
    {x:16, y:8, block:2, vector:true},
    {x:16, y:8, block:4, vector:true},
  );
  const layouts = await Promise.all(configurations.map(async ({x, y, block, vector}) => {
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto', compute: {module, entryPoint:vector ? 'remap4' : 'remap',
        constants:{TILE_X:x, TILE_Y:y, PIXELS_PER_LANE:block}},
    });
    const indexes = vector ? [0, 4, 5, 3] : [0, 1, 2, 3];
    const binding = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [sourceBuffer, lookupBuffer, output, uniformBuffer].map((buffer, i) => ({
        binding:indexes[i], resource:{buffer},
      })),
    });
    const span = block * (vector ? 4 : 1);
    const name = `${x}×${y} / ${span} px${vector ? ' vec4' : ''}`;
    return {x, y, span, name, pipeline, binding, wall: [], gpu: []};
  }));
  function encodeCompute(config, frames, capture, timing) {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass(timing ? {timestampWrites:{
      querySet:timestamps.querySet, beginningOfPassWriteIndex:0, endOfPassWriteIndex:1,
    }} : undefined);
    pass.setPipeline(config.pipeline);
    pass.setBindGroup(0, config.binding);
    for (let i = 0; i < frames; i++) pass.dispatchWorkgroups(Math.ceil(width / (config.x * config.span)), Math.ceil(height / config.y));
    pass.end();
    if (capture) encoder.copyBufferToBuffer(output, 0, readback, 0, bytes);
    if (timing) {
      encoder.resolveQuerySet(timestamps.querySet, 0, 2, timestamps.resolve, 0);
      encoder.copyBufferToBuffer(timestamps.resolve, 0, timestamps.read, 0, 16);
    }
    device.queue.submit([encoder.finish()]);
  }
  for (const config of layouts) {
    encodeCompute(config, 1, true, false);
    await readback.mapAsync(GPUMapMode.READ);
    check(new Uint32Array(readback.getMappedRange()), `WebGPU ${config.name}`);
    readback.unmap();
  }
  const glWall = [], glGpu = [];
  for (let run = 0; run < 8; run++) {
    // Cross-API A/B uses submit-to-completion time. Readbacks are measured separately.
    const q = timer && gl.createQuery();
    const start = performance.now();
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    for (let i = 0; i < batch; i++) gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    await waitUntil(() => {
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.WAIT_FAILED) throw Error('WebGL completion wait failed');
      return status !== gl.TIMEOUT_EXPIRED;
    });
    gl.deleteSync(fence);
    if (run > 0) glWall.push((performance.now() - start) / batch);
    if (q) {
      await waitUntil(() => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE));
      if (run > 0 && !gl.getParameter(timer.GPU_DISJOINT_EXT)) glGpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / batch);
      gl.deleteQuery(q);
    }
    for (const config of layouts) {
      const now = performance.now();
      encodeCompute(config, batch, false, Boolean(timestamps));
      await device.queue.onSubmittedWorkDone();
      if (run > 0) config.wall.push((performance.now() - now) / batch);
      if (timestamps) {
        await timestamps.read.mapAsync(GPUMapMode.READ);
        const [begin, end] = new BigUint64Array(timestamps.read.getMappedRange());
        if (run > 0 && end > begin) config.gpu.push(Number(end - begin) / 1e6 / batch);
        timestamps.read.unmap();
      }
    }
  }
  const info = adapter.info;
  device.destroy();
  return {
    width, height, glRenderer, webgpu: [info.vendor, info.architecture, info.description].filter(Boolean).join(' / '),
    parity: ['WebGL2', ...layouts.map(({name}) => `WebGPU ${name}`)],
    msPerFrame: {
      webgl: {completed:median(glWall), gpu:glGpu.length ? median(glGpu) : null},
      webgpu: Object.fromEntries(layouts.map(({name,wall,gpu}) => [name, {completed:median(wall), gpu:gpu.length ? median(gpu) : null}])),
    },
  };
}

await scratch(async dir => {
  const rgba = await lensFixture(dir);
  const source = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length / 4);
  const wgsl = await readFile(new URL('./fisheye.wgsl', import.meta.url), 'utf8');
  const browser = await chromium.launch({
    executablePath: process.env.LAB6_CHROMIUM || undefined,
    args: process.argv.includes('--software') ? ['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader'] : [],
  });
  try {
    for (const [containerWidth, scale] of [[699, 2], [700, 2]]) {
      const {width, height, map, weights} = lookup(containerWidth, scale, source);
      const lut = Uint32Array.from(map, (pixel, i) => pixel | (weights[i] << 19));
      const expected = new Uint32Array(map.length);
      jsRemap(source, map, weights, expected);
      const page = await browser.newPage();
      await page.route('http://localhost:9000/', r => r.fulfill({contentType:'text/html', body:'<!doctype html>'}));
      await page.goto('http://localhost:9000/');
      console.log(JSON.stringify(await page.evaluate(browserBench, {
        width, height, input:encode(source), lut:encode(lut), reference:encode(expected), wgsl,
      }), null, 2));
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
