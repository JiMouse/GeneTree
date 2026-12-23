// Trains the filter of js/hpo-suggest.js: is this passage a sign, or ordinary words? Writes data/hpo-suggest.json.
//
// It must learn from signs that the dictionary does NOT know, as in use. So half of data/hpo-expressions.txt is
// hidden from the dictionary and from the model, the texts of tests/tool-page/hpo-corpus/ are read, and what is
// proposed is compared with what is expected; then the other half. scripts/hpo-suggest-not-signs.txt adds
// sentences without any sign, scripts/hpo-suggest-passages.txt passages of hospital reports judged one by one
// ("+" the sign is right, "-" it is not; the shortest "-" are never proposed: `not` in the file written). The texts of hpo-corpus/nouveaux/ are never used: they are there to measure.
//
//   python3 scripts/train-hpo-suggest.py --half 0 --out DIR
//   python3 scripts/train-hpo-suggest.py --half 1 --out DIR
//   node scripts/train-hpo-suggest-filter.mjs DIR
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = new URL('../', import.meta.url), DIR = process.argv[2];
if (!DIR) { console.error('usage: node scripts/train-hpo-suggest-filter.mjs DIR'); process.exit(1); }
await import(new URL('js/phenotype-core.js', ROOT)); await import(new URL('js/hpo-suggest.js', ROOT));
const E = globalThis.GeneTreePhenotype, S = globalThis.GeneTreeHpoSuggest;
const file = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const cat = JSON.parse(file('data/phenotype-catalog.json')), expressions = file('data/hpo-expressions.txt');
const TREES = 120, DEPTH = 3, RATE = 0.08, LEAF = 10, THRESHOLD = 0.6;

// ---- 1. the examples
const byName = new Map(Object.entries(cat.hpo).map(([k, e]) => [e.en.toLowerCase(), k]));
const corpus = new URL('tests/tool-page/hpo-corpus/', ROOT);
const texts = readdirSync(corpus).filter((f) => /^\d+.*\.txt$/.test(f) && !/attendu/.test(f)).sort().map((f) => ({
  name: f, lang: /^\d+-en-/.test(f) ? 'en' : 'fr', text: readFileSync(new URL(f, corpus), 'utf8'),
  want: readFileSync(new URL(f.replace('.txt', '.attendu.txt'), corpus), 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
    const m = /^(~|p(?= [-+?r] ))?\s*([-+?r])?\s*(.+)$/.exec(l);
    return { opt: m[1] === '~', codes: m[3].split(' | ').map((n) => byName.get(n.trim().toLowerCase())) };
  }),
})).concat(file('scripts/hpo-suggest-not-signs.txt').split('\n').filter((l) => l && l[0] !== '#').map((l) => ({ name: l, lang: 'fr', text: l, want: [] })));
const without = (half) => expressions.split('\n').map((l) => {
  const m = /^(HP:\d{7} [^=]*= )(.+)$/.exec(l.trim());
  if (!m) return l;
  const kept = m[2].split(';').map((p) => p.trim()).filter((p) => p && (S.crc32(S.norm(p)) & 1) !== half);
  return kept.length ? m[1] + kept.join(' ; ') : '';
}).join('\n');
const passages = file('scripts/hpo-suggest-passages.txt').split('\n').map((l) => /^([+-]) (?:HP:(\d{7}) )?(.+)$/.exec(l)).filter(Boolean)
  .map((m, i) => ({ good: m[1] === '+', code: m[2], words: m[3].split(' '), text: texts.length + i }));
const docs = [], rows = [], judged = [];
for (const half of [0, 1]) {
  E.setCatalog(cat, without(half));
  S.init(E, new Int8Array(readFileSync(join(DIR, `hpo-suggest-${half}.bin`))), null);
  texts.forEach((t, i) => {
    const read = E.extractHpoFromText(t.text, { lang: t.lang }), doc = { text: i, want: t.want, got: new Set(read.terms.map((x) => x.code)), rows: [] };
    for (const c of S.candidates(t.text, read.spans)) {
      const hit = t.want.filter((w) => w.codes.includes(c.list[0].code));
      const r = { x: c.features, y: hit.length ? 1 : 0, skip: hit.some((w) => w.opt), c, doc };
      doc.rows.push(r); rows.push(r);
    }
    docs.push(doc);
  });
  for (const p of passages) {
    const near = S.look(p.words);
    if (near && (!p.good || near.list[0].code === p.code)) judged.push({ x: near.features, y: p.good ? 1 : 0, doc: { text: p.text } });
  }
}
console.log(texts.length, 'texts,', rows.length, 'passages, of which', rows.filter((r) => r.y).length, 'signs;', judged.length, 'judged passages');

// ---- 2. boosted decision trees (logistic loss)
function grow(list, depth) {
  const g = list.reduce((a, r) => a + r.y - r.p, 0), h = list.reduce((a, r) => a + r.p * (1 - r.p), 0) + 1;
  const leaf = +(RATE * g / h).toFixed(4);
  if (!depth || list.length < 2 * LEAF) return leaf;
  let best = null;
  for (let f = 0; f < list[0].x.length; f++) {
    const s = list.slice().sort((a, b) => a.x[f] - b.x[f]);
    let gl = 0, hl = 1;
    for (let i = 0; i < s.length - LEAF; i++) {
      gl += s[i].y - s[i].p; hl += s[i].p * (1 - s[i].p);
      if (i + 1 < LEAF || s[i].x[f] === s[i + 1].x[f]) continue;
      const gain = gl * gl / hl + (g - gl) ** 2 / (h - hl + 1);
      if (!best || gain > best.gain) best = { gain, f, at: +((s[i].x[f] + s[i + 1].x[f]) / 2).toFixed(4) };
    }
  }
  if (!best || best.gain <= g * g / h + 1e-6) return leaf;
  const left = list.filter((r) => r.x[best.f] <= best.at), right = list.filter((r) => r.x[best.f] > best.at);
  return left.length && right.length ? [best.f, best.at, grow(left, depth - 1), grow(right, depth - 1)] : leaf;
}
const value = (t, x) => { while (Array.isArray(t)) t = x[t[0]] <= t[1] ? t[2] : t[3]; return t; };
const sigmoid = (s) => 1 / (1 + Math.exp(-s));
function train(list) {
  const mean = list.reduce((a, r) => a + r.y, 0) / list.length, start = +Math.log(mean / (1 - mean)).toFixed(4), trees = [];
  list.forEach((r) => { r.s = start; });
  for (let k = 0; k < TREES; k++) {
    list.forEach((r) => { r.p = sigmoid(r.s); });
    const t = grow(list, DEPTH); trees.push(t);
    list.forEach((r) => { r.s += value(t, r.x); });
  }
  return { threshold: THRESHOLD, start, trees };
}
const judge = (f, x) => sigmoid(f.trees.reduce((a, t) => a + value(t, x), f.start));

// ---- 3. measured on texts the filter has not seen (five parts)
const usable = rows.filter((r) => !r.skip).concat(judged);
for (let k = 0; k < 5; k++) {
  const f = train(usable.filter((r) => r.doc.text % 5 !== k));
  rows.concat(judged).filter((r) => r.doc.text % 5 === k).forEach((r) => { r.score = judge(f, r.x); });
}
for (const th of [0.7, 0.65, 0.6, 0.5, 0.4, 0.3]) {
  let missed = 0, first = 0, among = 0, wrong = 0;
  for (const d of docs) {
    const kept = [];
    for (const r of d.rows.filter((x) => x.score >= th).sort((a, b) => b.score - a.score))
      if (!kept.some((o) => o.c.start < r.c.end && o.c.end > r.c.start)) kept.push(r);
    for (const w of d.want) if (!w.opt && !w.codes.some((c) => d.got.has(c))) {
      missed++;
      if (kept.some((r) => w.codes.includes(r.c.list[0].code))) first++;
      else if (kept.some((r) => r.c.list.slice(0, 3).some((x) => w.codes.includes(x.code)))) among++;
    }
    wrong += kept.filter((r) => !d.got.has(r.c.list[0].code) && !d.want.some((w) => r.c.list.slice(0, 3).some((x) => w.codes.includes(x.code)))).length;
  }
  const j = judged.filter((r) => r.score >= th), right = j.filter((r) => r.y).length;
  console.log(`threshold ${th}: judged passages kept: ${right}/${judged.filter((r) => r.y).length} right, ${j.length - right}/${judged.filter((r) => !r.y).length} wrong; of ${missed} signs the dictionary missed, ${first} proposed first, ${among} among the three; ${wrong} wrong proposals in ${docs.length} readings`);
}
const out = train(usable);

// ---- 4. everyday words that look like a mistyped word of HPO ("propose", "father"), from texts without signs
// and from the family histories (a word of three texts at least: a typing mistake is not repeated)
E.setCatalog(cat, expressions); S.init(E, new Int8Array(readFileSync(new URL('data/hpo-suggest.bin', ROOT))), null);
const top = (words) => { const n = S.look(words); return n ? n.list[0].code : ''; }, holds = (a, b) => (' ' + a.join(' ') + ' ').includes(' ' + b.join(' ') + ' ');
out.not = [];
for (const p of passages.filter((x) => !x.good).sort((a, b) => a.words.length - b.words.length)) {
  const code = top(p.words);
  if (!code || out.not.some((q) => holds(p.words, q.split(' ')) && top(q.split(' ')) === code)) continue;      // a shorter one says it
  if (passages.some((x) => x.good && x.words.length > p.words.length && holds(x.words, p.words) && x.code === code)) continue;
  out.not.push(p.words.join(' '));
}
out.not.sort(); console.log(out.not.length, 'passages never proposed');
const family = new URL('tests/tool-page/free-text-corpus/', ROOT), count = new Map();
const wordsOf = (t) => new Set(S.norm(t).split(' ').filter((w) => w.length >= 6));
for (const f of readdirSync(family).filter((f) => /^\d+.*\.txt$/.test(f) && !/expected/.test(f)))
  for (const w of wordsOf(readFileSync(new URL(f, family), 'utf8'))) count.set(w, (count.get(w) || 0) + 1);
for (const t of texts) if (!t.want.length) for (const w of wordsOf(t.text)) count.set(w, 3);
for (const l of readFileSync(new URL('scripts/hpo-suggest-everyday.txt', ROOT), 'utf8').split('\n')) if (l && l[0] !== '#') for (const w of l.split(' ')) count.set(w, 3);
out.words = [...count].filter(([w, n]) => n >= 3 && S.corrected(w)).map(([w]) => w).sort();
console.log(out.words.length, 'everyday words:', out.words.join(' '));
writeFileSync(new URL('data/hpo-suggest.json', ROOT), JSON.stringify(out) + '\n');
console.log('written data/hpo-suggest.json,', JSON.stringify(out).length, 'bytes');
