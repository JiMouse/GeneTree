// Free-text corpus: invented family histories, each scored against what a clinician expects.
// Not a pass/fail regression suite (that is ../free_text.js): a measure to iterate on.
//
//   node run.js                 score every text, write results.md
//   node run.js 03 19           only these texts, with the details of each
//   node run.js --show 03       what the parser gives for a text, nothing else
//   node run.js --nouveaux      the texts of nouveaux/: written before any correction, to measure (writes nouveaux/mesure.md)
//
// NN-name.txt           the text, as it would be pasted
// NN-name.expected.txt  one line per person, as in the preview of the tool:
//   +Tante pat: cancer sein (50 ans), né(e) en 1968    a new relative ("+") or a change ("~")
//   a|b                 either detail is accepted (a choice not settled yet, see PLAN.md)
//   ?+Arrière-grand-père mat   optional: not counted, missing or present
//   = Index: Chirurgie : mastectomie bilatérale à 36 ans.   what goes in the operations, the tumours and the polyps of the
//                       person above it, as the clinical history says it ('|': either; nothing after ':' when nothing does)
//   ! début du passage [side]  a passage the tool must list as "not added" ([*]: any reason)
// Partners created to hold children ("Conjoint(e)…", "Autre conjoint…") are not scored.
// Names are compared without their number ("Oncle pat2" = "Oncle pat").
// ../free_text.js requires every text of the corpus to be read right: require('./run.js').all().
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../../..');
const onco = require(path.join(ROOT, 'js/oncology.js'));
const { parseFamilyText, planFamilyText } = require(path.join(ROOT, 'js/text-family.js'));

function language(code) {
  const c = {};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(ROOT, `lang/lang.${code}.js`), 'utf8') + ';this.L = lang; this.K = onco_full(); this.D = myData;', c);
  return c;
}
const fr = language('fr');
global.lang = fr.L;      // the words of js/oncology.js
// same date as ../free_text.js, so that ages stay the same from one year to the next
const plan = (text) => planFamilyText(fr.D, parseFamilyText(text), { L: fr.L, cancerKeys: fr.K, year: 2026, today: new Date('2026-11-11T10:00:00') });

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim();
// "Index" in the expected files: the person seen, whatever the table calls him or her (lang.index)
const base = (name) => (name === fr.L.index ? 'Index' : name.replace(/\d+$/, '').trim());
const isPartner = (name) => /^(conjoint|autre conjoint)/i.test(name);

function parseLine(line) {
  const m = line.match(/^(\?)?([+~])(.+?)(?::\s*(.*))?$/);
  if (!m) return null;
  return { optional: !!m[1], sign: m[2], name: m[3].trim(), details: m[4] ? m[4].split(/,\s+(?![^()]*\))/).map(d => d.split('|').map(norm)) : [] };
}
function readExpected(file) {
  const people = [], warnings = [];
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.match(/^=\s*[^:]+:\s*(.*)$/);
    if (eq) { if (people.length) people[people.length - 1].onco = eq[1].split(/(?<=\.)\|/).map(norm); continue; }
    const w = line.match(/^!\s*(.*?)\s*\[(.+)\]$/);
    if (w) warnings.push({ text: norm(w[1]), reason: w[2] });
    else { const p = parseLine(line); if (p) people.push(p); }
  }
  return { people, warnings };
}

function score(text, expected) {
  const p = plan(text);
  const actual = p.lines.map(l => ({ sign: l.isNew ? '+' : '~', name: l.name, details: l.details.map(String).map(norm), raw: l }));
  const used = new Set();
  const res = { people: 0, peopleOk: 0, details: 0, detailsOk: 0, missing: [], wrong: [], extra: [], warnings: 0, warningsOk: 0, missingWarnings: [] };
  // the expected people with the most details first, so that "Oncle pat: cancer estomac (48 ans)" finds its uncle
  const order = expected.people.slice().sort((a, b) => b.details.length - a.details.length);
  for (const e of order) {
    let best = -1, bestHits = -1;
    actual.forEach((a, i) => {
      if (used.has(i) || a.sign !== e.sign || norm(base(a.name)) !== norm(base(e.name))) return;
      const hits = e.details.filter(alts => alts.some(d => a.details.includes(d))).length;
      if (hits > bestHits) { best = i; bestHits = hits; }
    });
    if (e.optional) { if (best >= 0) used.add(best); continue; }
    res.people++; res.details += e.details.length;
    if (best < 0) { res.missing.push(e); continue; }
    used.add(best); res.peopleOk++; res.detailsOk += bestHits;
    const a = actual[best];
    const lacking = e.details.filter(alts => !alts.some(d => a.details.includes(d)));
    const surplus = a.details.filter(d => !e.details.some(alts => alts.includes(d)));
    // the operations, the MMR and the polyps recorded, not only read: one detail more
    if (e.onco) {
      const row = p.rows.find(x => x.Name === a.name), said = norm(row ? onco.sentences(row).join(' ') : '?');
      res.details++;
      if (e.onco.includes(said)) res.detailsOk++; else { lacking.push(['= ' + (e.onco[0] || '(rien)')]); surplus.push('= ' + (said || '(rien)')); }
    }
    if (lacking.length || surplus.length) res.wrong.push({ name: e.name, lacking: lacking.map(x => x.join(' | ')), surplus });
  }
  actual.forEach((a, i) => { if (!used.has(i) && !isPartner(a.name)) res.extra.push(a); });
  for (const w of expected.warnings) {
    res.warnings++;
    const hit = p.unhandled.some(u => norm(u.text).includes(w.text) && (w.reason === '*' || u.reason === w.reason));
    if (hit) res.warningsOk++; else res.missingWarnings.push(w);
  }
  res.unhandled = p.unhandled;
  res.lines = p.lines;
  res.pass = !res.missing.length && !res.wrong.length && !res.extra.length && !res.missingWarnings.length;
  return res;
}

const show = (r) => r.lines.map(l => '      ' + (l.isNew ? '+' : '~') + l.name + (l.details.length ? ': ' + l.details.join(', ') : ''))
  .concat(r.unhandled.map(u => '      ! ' + u.text + ' [' + u.reason + ']')).join('\n');

// every text of the corpus, scored (used by ../free_text.js)
function all() {
  return fs.readdirSync(__dirname).filter(f => /^\d+-.*\.txt$/.test(f) && !f.endsWith('.expected.txt')).map(f => f.replace(/\.txt$/, ''))
    .filter(c => fs.existsSync(path.join(__dirname, c + '.expected.txt')))
    .map(c => ({ name: c, result: score(fs.readFileSync(path.join(__dirname, c + '.txt'), 'utf8'), readExpected(path.join(__dirname, c + '.expected.txt'))) }));
}
module.exports = { all, score, readExpected };
if (require.main !== module) return;

const args = process.argv.slice(2);
// --nouveaux: the texts written but not yet worked on (nouveaux/), to measure before correcting
const DIR = args.includes('--nouveaux') ? path.join(__dirname, 'nouveaux') : __dirname;
const showOnly = args[0] === '--show';
const wanted = args.filter(a => /^\d+$/.test(a));
const cases = fs.readdirSync(DIR).filter(f => /^\d+-.*\.txt$/.test(f) && !f.endsWith('.expected.txt'))
  .map(f => f.replace(/\.txt$/, '')).filter(c => !wanted.length || wanted.some(w => c.startsWith(w.padStart(2, '0'))));

const rows = [];
const totals = { people: 0, peopleOk: 0, details: 0, detailsOk: 0, extra: 0, warnings: 0, warningsOk: 0, pass: 0 };
for (const c of cases) {
  const text = fs.readFileSync(path.join(DIR, c + '.txt'), 'utf8');
  if (showOnly) { console.log('== ' + c + '\n' + show(score(text, { people: [], warnings: [] }))); continue; }
  const exp = path.join(DIR, c + '.expected.txt');
  if (!fs.existsSync(exp)) { console.log('-- ' + c + ': no .expected.txt'); continue; }
  const r = score(text, readExpected(exp));
  for (const k of ['people', 'peopleOk', 'details', 'detailsOk', 'warnings', 'warningsOk']) totals[k] += r[k];
  totals.extra += r.extra.length; totals.pass += r.pass ? 1 : 0;
  rows.push({ c, r });
  console.log(`${r.pass ? 'OK  ' : 'FAIL'} ${c}  personnes ${r.peopleOk}/${r.people}  détails ${r.detailsOk}/${r.details}  en trop ${r.extra.length}` + (r.warnings ? `  signalés ${r.warningsOk}/${r.warnings}` : ''));
  if (!r.pass && (wanted.length || args.includes('-v'))) {
    for (const m of r.missing) console.log('      manque    ' + m.sign + m.name + (m.details.length ? ': ' + m.details.map(d => d.join(' | ')).join(', ') : ''));
    for (const w of r.wrong) console.log('      inexact   ' + w.name + (w.lacking.length ? '  attendu: ' + w.lacking.join(', ') : '') + (w.surplus.length ? '  obtenu en plus: ' + w.surplus.join(', ') : ''));
    for (const x of r.extra) console.log('      en trop   ' + x.sign + x.name + (x.details.length ? ': ' + x.details.join(', ') : ''));
    for (const w of r.missingWarnings) console.log('      non signalé  ' + w.text + ' [' + w.reason + ']');
    if (wanted.length) console.log('    obtenu :\n' + show(r));
  }
}
if (!showOnly && rows.length) {
  const pct = (a, b) => b ? Math.round(100 * a / b) + ' %' : '–';
  const line = `${totals.pass}/${rows.length} textes justes · personnes ${totals.peopleOk}/${totals.people} (${pct(totals.peopleOk, totals.people)}) · détails ${totals.detailsOk}/${totals.details} (${pct(totals.detailsOk, totals.details)}) · en trop ${totals.extra} · signalés ${totals.warningsOk}/${totals.warnings}`;
  console.log('\n' + line);
  if (!wanted.length) {
    const md = ['# Résultats du corpus texte libre', '', `\`js/text-family.js\` du ${require(path.join(ROOT, 'js/text-family.js')).updated}. ${line}.`, '',
      '| Texte | | Personnes | Détails | En trop | Signalés |', '|---|---|---|---|---|---|']
      .concat(rows.map(({ c, r }) => `| ${c} | ${r.pass ? 'OK' : '**FAIL**'} | ${r.peopleOk}/${r.people} | ${r.detailsOk}/${r.details} | ${r.extra.length} | ${r.warnings ? r.warningsOk + '/' + r.warnings : ''} |`));
    fs.writeFileSync(path.join(DIR, DIR === __dirname ? 'results.md' : 'mesure.md'), md.join('\n') + '\n');
  }
}
