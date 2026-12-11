import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {project, shade, viewFor} from '../js/site/lab6/door/lens.js';

for (const view of [viewFor(699, 1), viewFor(700, 2), viewFor(1200, 3)]) {
  assert.deepEqual(project(view.fx, view.fy, view), [436, 272]);
  assert.equal(shade(view.fx, view.fy, view), 256);
  const corners = [[0, 0], [view.width, 0], [0, view.height], [view.width, view.height]];
  for (const [x, y] of corners) {
    const [sx, sy] = project(x, y, view);
    assert.ok(sx >= 0 && sx < 872 && sy >= 0 && sy < 536);
    assert.ok(shade(x, y, view) < 256);
  }
  assert.equal(shade(10000, 10000, view), 141);
  const [left] = project(view.fx - 25, view.fy, view);
  const [right] = project(view.fx + 25, view.fy, view);
  assert.ok(Math.abs(left + right - 872) <= 1);
}
assert.equal(viewFor(699, 1).height, 236);
assert.equal(viewFor(700, 3).scale, 2);
assert.equal(viewFor(700, 1).scale, 1);
assert.equal(viewFor(700, 2).height, 180);
const samples = JSON.parse(await readFile(new URL('./lab6-lens-golden.json', import.meta.url), 'utf8'));
for (const [viewport, x, y, sx, sy, vignette] of samples) {
  const view = viewFor(viewport);
  assert.deepEqual(project(x, y, view), [sx, sy]);
  assert.equal(shade(x, y, view), vignette);
}
console.log('Lab 6 lens: centre, symmetry, clipping, vignette and viewport thresholds.');
