// Corpus of clinical texts (invented) for the reading of HPO signs, js/phenotype-core.js.
// NN-name.txt + NN-name.attendu.txt: one sign per line, by its English HPO label:
//   "+" present, "-" excluded, "?" to check, "r" of a relative; "a | b" either; "~" in front: optional;
// "p + Ptosis": a typing mistake, read by js/hpo-suggest.js and shown "à vérifier" only.
// A text named NN-en-name.txt is read as on the English page, the others as on the French one.
// usage: node run.mjs [-v] [--nouveaux] [--propositions] [NN]
//   --nouveaux   the texts of nouveaux/: written before any correction, to measure (not run by GitHub)
//   --propositions   also what js/hpo-suggest.js proposes "à vérifier": the missing signs it finds, the wrong ones
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url), HERE = new URL(process.argv.includes('--nouveaux') ? './nouveaux/' : './', import.meta.url);
await import(new URL('js/phenotype-core.js', ROOT));
const E = globalThis.GeneTreePhenotype, cat = JSON.parse(readFileSync(new URL('data/phenotype-catalog.json', ROOT)));
const words = new URL('data/hpo-expressions.txt', ROOT);
E.setCatalog(cat, existsSync(words) ? readFileSync(words, 'utf8') : '');
await import(new URL('js/hpo-suggest.js', ROOT));
const S = globalThis.GeneTreeHpoSuggest, SHOW = process.argv.includes('--propositions');
S.init(E, SHOW ? new Int8Array(readFileSync(new URL('data/hpo-suggest.bin', ROOT))) : null, JSON.parse(readFileSync(new URL('data/hpo-suggest.json', ROOT))));
const P = { first: 0, among: 0, wrong: 0, status: 0 };
const byName = new Map(Object.entries(cat.hpo).map(([k, e]) => [e.en.toLowerCase(), k]));
const args = process.argv.slice(2), v = args.includes('-v'), only = args.find((a) => /^\d+$/.test(a));
let T = { want: 0, ok: 0, status: 0, miss: 0, extra: 0 };
if (!existsSync(HERE)) { console.log('no new text'); process.exit(0); }
for (const f of readdirSync(HERE).filter((f) => /^\d+.*\.txt$/.test(f) && !/attendu/.test(f) && (!only || f.startsWith(only))).sort()) {
  const text = readFileSync(new URL(f, HERE), 'utf8');
  const want = readFileSync(new URL(f.replace('.txt', '.attendu.txt'), HERE), 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
    const m = /^(~|p(?= [-+?r] ))?\s*([-+?r])?\s*(.+)$/.exec(l);
    return { opt: m[1] === '~', typo: m[1] === 'p', st: m[2], line: l, codes: m[3].split(' | ').map((n) => { const c = byName.get(n.trim().toLowerCase()); if (!c) { if (m[1] !== '~') throw new Error(f + ': unknown label ' + n); } return c; }) };
  });
  const got = E.extractHpoFromText(text, { lang: /^\d+-en-/.test(f) ? 'en' : 'fr' }).terms.map((t) => ({ code: t.code, st: t.isRelative ? 'r' : t.uncertain ? '?' : t.status === 'excluded' ? '-' : '+', name: t.labelEn, ev: t.evidence }));
  const proposed = S.suggest(text, { lang: /^\d+-en-/.test(f) ? 'en' : 'fr' });
  const out = [], used = new Set(), n = { ok: 0, status: 0, miss: 0, extra: 0 };
  for (const w of want) {
    if (w.typo) {      // read by the rules or proposed: both are right
      const x = got.find((y) => w.codes.includes(y.code)) || proposed.find((y) => y.kind === 'typo' && w.codes.includes(y.options[0].code));
      if (!x) { n.miss++; out.push('  manque   ' + w.line); }
      else if (x.options && (x.isRelative ? 'r' : x.status === 'excluded' ? '-' : '+') !== w.st) { n.status++; out.push('  statut   ' + w.line); }
      else n.ok++;
      if (!x || x.options) continue;
      used.add(x); continue;
    }
    const g = got.find((x) => w.codes.includes(x.code) && !used.has(x));
    if (g) used.add(g);
    if (w.opt) continue;
    if (!g) { n.miss++; out.push('  manque   ' + w.line); }
    else if (g.st !== w.st) { n.status++; out.push(`  statut   ${w.line}   lu « ${g.st} » (${g.ev})`); }
    else n.ok++;
  }
  for (const g of got) if (!used.has(g)) { n.extra++; out.push(`  en trop  ${g.st} ${g.name}   (${g.ev})`); }
  if (SHOW) for (const x of proposed) {
    const codes = x.options.map((o) => o.code), w = want.find((y) => y.codes.includes(codes[0])) || want.find((y) => y.codes.some((c) => codes.includes(c)));
    const first = w && w.codes.includes(codes[0]), st = x.isRelative ? 'r' : x.status === 'excluded' ? '-' : '+';
    if (!w || (w.opt && !first)) P.wrong++; else if (!w.opt) { P[first ? 'first' : 'among']++; if (w.st !== st) P.status++; }
    out.push(`  proposé  ${w ? (first ? 'juste ' : 'parmi 3') : 'FAUX  '} ${st} ${x.options[0].labelEn}   (${x.evidence}, ${x.kind} ${x.score.toFixed(2)})`);
  }
  const req = want.filter((w) => !w.opt).length; T.want += req; for (const k in n) T[k] += n[k];
  console.log(`${n.status + n.miss + n.extra ? '✗' : '✓'} ${f.padEnd(38)} ${n.ok}/${req}  statut faux ${n.status}  manque ${n.miss}  en trop ${n.extra}`);
  if (v && out.length) console.log(out.join('\n'));
}
console.log(`\nTotal : ${T.ok}/${T.want} justes, ${T.status} statut faux, ${T.miss} manquants, ${T.extra} en trop`);
if (SHOW) console.log(`Propositions : ${P.first} justes, ${P.among} justes parmi les trois choix, ${P.wrong} fausses ; ${P.status} avec un statut faux`);
process.exitCode = T.status + T.miss + T.extra ? 1 : 0;
