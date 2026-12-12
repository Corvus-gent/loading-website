import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const runner = fileURLToPath(new URL('./run.py', import.meta.url));

export function kaolyTask(name, args, input) {
  const result = spawnSync(process.env.PYTHON || 'python3', [runner, name, ...args],
    {input, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 8 * 1024 * 1024});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Kaoly build failed for ' + name);
  return result.stdout;
}
