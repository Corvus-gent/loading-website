import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { columns, fps, frames, rows } from '../lib/middenstrook/frames.mjs';

const root = new URL('../', import.meta.url);
const result = spawnSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [
  '-B',
  fileURLToPath(new URL('tools/render-middenstrook-gif.py', root)),
  fileURLToPath(new URL('public/middenstrook.gif', root)),
], {
  input: JSON.stringify({ columns, fps, frames, rows }),
  stdio: ['pipe', 'inherit', 'inherit'],
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
