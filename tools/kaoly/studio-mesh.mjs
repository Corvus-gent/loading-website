import {kaolyTask} from './compiler.mjs';

export function garmentMesh(kind, {segments = 64, steps = 4} = {}) {
  return kaolyTask('mesh', [kind, String(segments), String(steps)]);
}
