import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {rainHash, rainMasks} from '../../js/site/lab6/door/rain-bits.js';

const bins = rainMasks();
const atlas = JSON.parse(await readFile(new URL('../../public/lab6/door/atlas.json', import.meta.url), 'utf8'));
assert.deepEqual(atlas.rainBins, Array.from(bins), 'The browser atlas uses the baked JS masks');
const mask = bin => Number.isInteger(bin) && bin >= 0 && bin < bins.length ? bins[bin] : 0;
const dropsAt = time => Array.from({length: 28}, (_, drop) => {
  const y = (rainHash(drop, 2) * 268 + time * 0.1 * (0.8 + rainHash(drop, 3) * 0.6)) % 268 - 16;
  const x = (rainHash(drop, 1) * 476 - y * 0.25) % 436 - 24;
  return {x:Math.round(x), y:Math.round(y)};
});

for (let frame = 0; frame < 720; frame++) {
  const positions = dropsAt(frame * 1000 / 12);
  for (const {x, y} of positions) {
    for (let row = y; row < y + 3; row++) {
      const match = position => position.x === x && position.y <= row && row < position.y + 3;
      const expected = positions.filter(match).length;
      const base = x + 24 + row / 4;
      let candidates = mask(Math.floor(base / 8)) | mask(Math.floor((base + 436) / 8));
      let found = 0;
      while (candidates) {
        const lowest = candidates & -candidates;
        if (match(positions[31 - Math.clz32(lowest)])) found++;
        candidates &= candidates - 1;
      }
      assert.equal(found, expected, `Rain mismatch at frame ${frame}, pixel ${x},${row}`);
    }
  }
}
console.log('Rain masks match all reference hits across 720 frames');
