import wasm from '../../../../tools/site/lab6/remap.wasm';

export async function makeRasterizer(sourceBytes) {
  try {
    const {instance} = await WebAssembly.instantiate(Uint8Array.from(atob(wasm), byte => byte.charCodeAt(0)));
    const {memory, remap, __heap_base: heap} = instance.exports;
    return (map, vignette, image) => {
      const sourceAt = heap.value;
      const mapAt = sourceAt + sourceBytes;
      const shadeAt = mapAt + map.byteLength;
      const outputAt = Math.ceil((shadeAt + vignette.byteLength) / 4) * 4;
      const pages = Math.ceil((outputAt + image.data.byteLength - memory.buffer.byteLength) / 65536);
      if (pages > 0) memory.grow(pages);
      new Uint32Array(memory.buffer, mapAt, map.length).set(map);
      new Uint16Array(memory.buffer, shadeAt, vignette.length).set(vignette);
      const source = new Uint8Array(memory.buffer, sourceAt, sourceBytes);
      const output = new Uint8Array(memory.buffer, outputAt, image.data.byteLength);
      return data => {
        source.set(data);
        remap(sourceAt, mapAt, shadeAt, outputAt, map.length);
        image.data.set(output);
      };
    };
  } catch {
    // Older browsers and policies can disable WebAssembly.
    return undefined;
  }
}

export function remapJs(data, map, vignette, output) {
  for (let i = 0, p = 0; i < map.length; i++, p += 4) {
    const s = map[i], v = vignette[i];
    output[p] = data[s] * v >> 8;
    output[p + 1] = data[s + 1] * v >> 8;
    output[p + 2] = data[s + 2] * v >> 8;
    output[p + 3] = 255;
  }
}
