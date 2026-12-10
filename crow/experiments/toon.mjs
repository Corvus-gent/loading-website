import {readFileSync} from 'node:fs';
import {encode, decode} from '@toon-format/toon';
import assert from 'node:assert/strict';

const data = JSON.parse(readFileSync(0, 'utf8'));
const toon = encode(data);
assert.deepEqual(decode(toon), data);
process.stdout.write(toon);
