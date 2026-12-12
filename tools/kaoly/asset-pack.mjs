import {kaolyTask} from './compiler.mjs';

export function writeAssetPack(directory, prefix, digits, {root, entries}) {
  let input;
  if (entries) {
    const fields = entries.map(([key, mime, bytes]) => [key, mime, bytes.length]);
    input = Buffer.concat([Buffer.from(JSON.stringify(fields) + '\n'), ...entries.map(entry => entry[2])]);
  }
  const output = kaolyTask('asset_pack', [root || '-', directory, prefix, String(digits)], input);
  return JSON.parse(output.toString('utf8'));
}
