#!/usr/bin/env node
// Plain-words crawler: flags copy that reads like AI wrote it.
// Feedback that started it: "die page gebruikt veel AI-woorden".
//   node tools/site/plain-words.mjs            changed .html vs origin/main (CI default)
//   node tools/site/plain-words.mjs --all      every page
//   node tools/site/plain-words.mjs --fix      apply the safe swaps in place
//   node tools/site/plain-words.mjs a.html b.html
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

// Words and phrases people now read as "a model wrote this".
const WORDS = [
  'delve','tapestry','testament','seamless(?:ly)?','unlock(?:s|ing)?','elevate[sd]?','empower(?:s|ing)?',
  'leverag(?:e|es|ing)','robust','cutting-edge','game[- ]changer','revolutioni[sz]e[sd]?','synerg(?:y|ies)',
  'paradigm','holistic','journey','landscape','navigate[sd]?','embark','foster(?:s|ing)?','realm of',
  'in today[’\']s','ever-evolving','fast-paced','dive (?:in|into)','deep dive','harness(?:es|ing)?',
  'supercharge[sd]?','transformative','bespoke','meticulous(?:ly)?','vibrant','crucial','pivotal',
  'it[’\']s worth noting','at its core','whether you[’\']re','look no further','the power of','next[- ]level',
];
const PATTERNS = [
  [/\b(?:isn[’']t|is not|not just|not only)\b[^.?!]{1,60}[.,;—–-]\s*(?:it[’']s|but)\b/gi, '"not X, it’s Y" construction'],
  [/[^.?!]{2,40}\.\s+Not\s+[^.?!]{1,30}\.\s+[A-Z][^.?!]{1,30}\./g, 'staccato "Not X. Y." fragments'],
  [/\s[—–]\s|\w—\w/g, 'em dash (use a comma, colon or full stop)'],
  [/(?:(?:^|[.!?]\s+)[A-Z][^.!?]{0,22}[.!?]){3,}/g, 'three or more tiny sentences in a row'],
  [/\bhere[’']s (?:why|how|the thing)\b/gi, '"here’s why" opener'],
  [/\b(?:\w+, ){2}(?:and )?\w+\.\s*$/g, 'rule-of-three list ending a line'],
];
// Safe automatic swaps for --fix. Anything else needs a human (or Codex) rewrite.
const SWAPS = [
  [/\butili[sz]e\b/gi,'use'],[/\bleverage\b/gi,'use'],[/\bseamlessly\b/gi,'smoothly'],
  [/\s—\s/g,', '],[/(\w)—(\w)/g,'$1, $2'],[/\bin order to\b/gi,'to'],
];
const wordRe = new RegExp(`\\b(?:${WORDS.join('|')})\\b`, 'gi');

const args = process.argv.slice(2), fix = args.includes('--fix'), all = args.includes('--all');
let files = args.filter(a => a.endsWith('.html'));
const skip = f => /(^|\/)(node_modules|tests|test-results|playwright-report|\.git)\//.test(f) || /\.generated\.html$/.test(f);
if (!files.length) {
  if (all) files = execFileSync('git', ['ls-files', '*.html'], {encoding: 'utf8'}).split('\n');
  else {
    const base = process.env.BASE_REF || 'origin/main';
    try { files = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`, '--', '*.html'], {encoding: 'utf8'}).split('\n'); }
    catch { files = execFileSync('git', ['diff', '--name-only', 'HEAD~1', '--', '*.html'], {encoding: 'utf8'}).split('\n'); }
  }
}
files = files.filter(f => f && !skip(f) && fs.existsSync(f));

// Visible copy only: drop scripts, styles, comments and tags, keep line numbers.
const visible = html => html
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, m => m.replace(/[^\n]/g, ' '))
  .replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '))
  .replace(/<[^>]+>/g, m => m.replace(/[^\n]/g, ' '))
  .replace(/&mdash;/g, '—').replace(/&rsquo;/g, '’').replace(/&amp;/g, '&');

let hits = 0;
for (const f of files) {
  let html = fs.readFileSync(f, 'utf8');
  if (fix) {
    // Only swap inside text between tags, never in attributes or code.
    const fixed = html.replace(/(<(script|style)\b[\s\S]*?<\/\2>)|>([^<]+)</gi, (m, block, _t, text) =>
      block ? m : '>' + SWAPS.reduce((s, [re, to]) => s.replace(re, to), text) + '<');
    if (fixed !== html) { fs.writeFileSync(f, fixed); html = fixed; console.log(`fixed  ${f}`); }
  }
  const text = visible(html), lines = text.split('\n');
  lines.forEach((line, i) => {
    const found = [...line.matchAll(wordRe)].map(m => `"${m[0]}"`);
    for (const [re, label] of PATTERNS) if (line.match(re)) found.push(label);
    if (found.length) { hits += found.length; console.log(`${f}:${i + 1}  ${[...new Set(found)].join(', ')}\n    ${line.trim().slice(0, 140)}`); }
  });
}
console.log(`\nplain-words: ${files.length} page(s) checked, ${hits} hit(s).`);
if (hits && !fix) {
  console.log('Rewrite flagged lines in plain, spoken English. Short sentences, concrete nouns, your own voice.');
  process.exit(process.env.PLAIN_WORDS_WARN ? 0 : 1);
}
