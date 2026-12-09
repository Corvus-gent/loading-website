// Diogenes Zero: builds the automaton from a language pack, then reads the question
// left to right, one character per step, and halts in an answer state.
// Usage: node zero.mjs <lang> "question"     e.g. node zero.mjs nl "Wat is Corvus?"
import { readFileSync } from 'node:fs';

export function build(pack) {
  const goto = [new Map()], fail = [0], out = [null];
  for (const [id, kw] of pack.keys) {
    let s = 0;
    for (const ch of kw) {
      if (!goto[s].has(ch)) { goto.push(new Map()); fail.push(0); out.push(null); goto[s].set(ch, goto.length - 1); }
      s = goto[s].get(ch);
    }
    if (!out[s] || kw.length > out[s][1]) out[s] = [id, [...kw].length];
  }
  const queue = [...goto[0].values()];
  while (queue.length) {
    const r = queue.shift();
    for (const [ch, s] of goto[r]) {
      queue.push(s);
      let f = fail[r];
      while (f && !goto[f].has(ch)) f = fail[f];
      const t = goto[f].get(ch);
      fail[s] = t !== undefined && t !== s ? t : 0;
      if (out[fail[s]] && (!out[s] || out[fail[s]][1] > out[s][1])) out[s] = out[fail[s]];
    }
  }
  return { goto, fail, out, pack, states: goto.length };
}

const fold = (q) => ' ' + q.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC') + ' ';

export function ask(M, question) {
  let state = 0, best = null, steps = 0;
  for (const symbol of fold(question)) {
    while (state && !M.goto[state].has(symbol)) state = M.fail[state];
    state = M.goto[state].get(symbol) ?? 0;
    const o = M.out[state];
    if (o && (!best || o[1] > best[1])) best = o;
    steps++;
  }
  const P = M.pack;
  if (!best) return { answer: P.default, steps };
  if (best[0] === P.fact) {
    const h = [...question].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
    return { answer: P.fact_prefix + P.tips[h % P.tips.length], steps };
  }
  return { answer: P.answers[best[0]], steps };
}

if (process.argv[3]) {
  const pack = JSON.parse(readFileSync(new URL(`./zero-${process.argv[2]}.json`, import.meta.url)));
  const M = build(pack);
  const { answer, steps } = ask(M, process.argv.slice(3).join(' '));
  console.log(answer + `\n[${M.states} states · halted after ${steps} steps]`);
}
