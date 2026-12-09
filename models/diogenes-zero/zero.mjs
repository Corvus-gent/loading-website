// Diogenes Zero runner: the head reads the tape left to right, one symbol per step, then halts.
// Usage: node zero.mjs "What is Corvus?"
import { readFileSync } from 'node:fs';

const M = JSON.parse(readFileSync(new URL('./diogenes-zero.json', import.meta.url)));

export function ask(question) {
  const tape = ' ' + question.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') + ' ';
  let state = 0, best = null, steps = 0;
  for (const symbol of tape) {
    while (state && !(symbol in M.goto[state])) state = M.fail[state];
    state = M.goto[state][symbol] ?? 0;
    const o = M.out[state];
    if (o && (!best || o[1] > best[1])) best = o;
    steps++;
  }
  let answer = M.default;
  if (best) {
    answer = best[0] === M.fact
      ? 'A fact for your lantern: ' + M.tips[[...question].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % M.tips.length]
      : M.answers[best[0]];
  }
  return { answer, steps };
}

if (process.argv[2]) {
  const { answer, steps } = ask(process.argv.slice(2).join(' '));
  console.log(answer + `\n[halted after ${steps} steps]`);
}
