import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import pl from 'tau-prolog';

const plane = new URL('../../middenstrook/plane/', import.meta.url);
const solver = process.env.ECLIPSE_SOLVER;
const haskell = execFileSync(solver || 'runghc', solver ? ['--table'] : [
  fileURLToPath(new URL('Eclipse.hs', import.meta.url)), '--table',
], {encoding: 'utf8'}).trim();
assert.match(haskell, /^[01]{256}$/);

async function prover(file) {
  const session = pl.create(2000);
  const rules = await readFile(new URL(file, plane), 'utf8');
  await new Promise((success, error) => session.consult(rules, {success, error}));
  return async goal => {
    await new Promise((success, error) => session.query(goal, {success, error}));
    return new Promise((resolve, reject) => session.answer({
      success: () => resolve('1'), fail: () => resolve('0'), error: reject, limit: reject,
    }));
  };
}

const [rules, lookup] = await Promise.all([prover('camo.pl'), prover('camo-lookup.pl')]);
const beacons = ['crow', 'moon', 'sun', 'cloud'];
const guesses = beacons.flatMap(a => beacons.flatMap(b => beacons.flatMap(c =>
  beacons.map(d => [a, b, c, d].join(',')))));
for (const [index, guess] of guesses.entries()) {
  const [expected, compiled] = await Promise.all([
    rules('eclipse([' + guess + ']).'), lookup('eclipse_lookup(' + guess + ').'),
  ]);
  assert.equal(compiled, expected, 'Prolog fact: ' + guess);
  assert.equal(haskell[index], expected, 'Haskell bitset: ' + guess);
}
assert.equal(haskell.split('1').length - 1, 1);
console.log('CAMO: all 256 inputs agree across the clues, Prolog lookup and Haskell bitset. One solution.');
