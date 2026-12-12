// Asset keys are paths relative to /merch/. The index and payload share one response.
const pack = document.querySelector('meta[name="kaoly-pack"]')?.content;
const urls = new Map();
let library;

async function openPack() {
  const response = await fetch(pack);
  if (!response.ok) throw new Error('Merch library unavailable');
  const bytes = await response.arrayBuffer();
  const header = new DataView(bytes);
  if (header.getUint32(0) !== 0x4b415031) throw new Error('Invalid merch library');
  const size = header.getUint32(4, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, size)));
  return {index, payload: new Uint8Array(bytes, 8 + size)};
}

export async function assets() {
  if (library) return library;
  library = (async () => {
    const data = pack ? await openPack().catch(() => null) : null;
    const direct = key => '/merch/' + key;
    function windowFor(key, offset = 0, length) {
      const entry = data?.index[key];
      if (!entry) throw new Error('Missing asset: ' + key);
      const [start, size] = entry;
      const count = length ?? size - offset;
      if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(count) || offset < 0 ||
          count < 0 || offset + count > size || start + size > data.payload.length) {
        throw new RangeError('Outside asset: ' + key);
      }
      return data.payload.subarray(start + offset, start + offset + count);
    }
    function url(key) {
      if (!data) return direct(key);
      if (!urls.has(key)) {
        const blob = new Blob([windowFor(key)], {type:data.index[key][2]});
        urls.set(key, URL.createObjectURL(blob));
      }
      return urls.get(key);
    }
    async function json(key) {
      if (data) return JSON.parse(new TextDecoder().decode(windowFor(key)));
      const response = await fetch(direct(key));
      if (!response.ok) throw new Error('Missing JSON: ' + key);
      return response.json();
    }
    for (const img of document.querySelectorAll('img[data-merch-asset]')) {
      img.src = url(img.dataset.merchAsset);
    }
    if (pack && document.querySelector('style[data-merch-style]')) {
      for (const [family, file] of [['Geist','Geist'], ['Geist Mono','GeistMono']]) {
        const face = new FontFace(family, 'url("' + url('shop/fonts/' + file + '.woff2') + '")', {weight:'100 900',display:'swap'});
        document.fonts.add(face);
      }
    }
    return {url, json, windowFor};
  })();
  return library;
}
