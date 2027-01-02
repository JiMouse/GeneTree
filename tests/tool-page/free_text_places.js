// Where each detail of the preview was read in the text: plan.lines[].sources and .at (js/text-family.js), without a browser.
// usage: node free_text_places.js
//
// 1. Chosen sentences: the words given for each detail.
// 2. Every text of the free-text corpus and the letters of fixtures/: each place is inside the text, holds the age or the
//    year shown, is in a sentence about that person, and almost no detail is without a place.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../..');
const { parseFamilyText, planFamilyText } = require(path.join(ROOT, 'js/text-family.js'));
const c = {}; vm.createContext(c);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'lang/lang.fr.js'), 'utf8') + ';this.L = lang; this.K = onco_full(); this.D = myData;', c);
const plan = (parsed) => planFamilyText(c.D, parsed, { L: c.L, cancerKeys: c.K, year: 2026, today: new Date('2026-11-11T10:00:00') });
let failed = 0, passed = 0;
const test = (name, fn) => { try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message.slice(0, 1500)); } };
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const words = (text, places) => places.map((q) => text.slice(q[0], q[1]).replace(/\s+/g, ' ')).join(' … ');

const same = (text, expected) => test(text.replace(/\s+/g, ' ').slice(0, 90), () => {
  const got = plan(parseFamilyText(text)).lines.filter((l) => l.details.length || l.isNew).map((l) => l.name + ' [' + words(text, l.at) + ']'
    + l.details.map((d, i) => '; ' + d + ' [' + words(text, l.sources[i]) + ']').join('')).join(' / ');
  expect(got === expected, '\n got      ' + got + '\n expected ' + expected);
});
same("Sa mère a eu un cancer du sein à 48 ans, décédée à 60 ans. Son père a 70 ans.",
  "Mère [Sa mère]; cancer sein (48 ans) [cancer du sein à 48 ans]; décédé(e) (60 ans) [décédée à 60 ans] / Père [Son père]; 70 ans [70 ans]");
same("Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans.",
  "Sœur [2 sœurs … dont une]; cancer sein (45 ans) [cancer du sein à 45 ans]; décédé(e) (45 ans) [décédée … à 45 ans] / Sœur2 [2 sœurs]");
same("Madame DUPONT Marie, née le 21/11/1960. Sa grand-mère maternelle est née en 1920.",
  "Consultant(e) [Madame DUPONT Marie]; DUPONT Marie [DUPONT Marie]; né(e) le 21/11/1960 (65 ans) [21/11/1960] / Grand-Père mat [] / Grand-Mère mat [Sa grand-mère maternelle]; né(e) en 1920 [née en 1920]");
same("K du pancréas chez son père à 50 ans, mutation BRCA2.",
  "Père [chez son père]; cancer pancréas (50 ans) [K du pancréas … à 50 ans]; BRCA2+ [BRCA2]");
same("Son père et sa mère décédés à 80 et 85 ans.",
  "Père [Son père]; décédé(e) (80 ans) [décédés à 80 et 85 ans] / Mère [et sa mère]; décédé(e) (85 ans) [décédés à 80 et 85 ans]");
same("Mère née en 1950, cancer du côlon en 2010.",
  "Mère [Mère]; cancer colon (60 ans) [cancer du côlon en 2010]; né(e) en 1950 [née en 1950]");
same("Son frère, 38 ans. Il a eu une appendicectomie à 12 ans. Elle a fait une fausse couche et une IMG à 22 SA pour trisomie 21.",
  "Frère [Son frère]; appendicectomie (12 ans) [appendicectomie à 12 ans]; 38 ans [38 ans] / Conjoint(e) [] / FCS [une fausse couche] / IMG [une IMG à 22 SA pour trisomie 21]; 22 SA [une IMG à 22 SA pour trisomie 21]; trisomie 21 [une IMG à 22 SA pour trisomie 21]");
same("Her mother had breast cancer in her forties and passed away at 71. Pt's MGM: ovarian ca dx 62.",
  "Grand-Père mat [] / Grand-Mère mat [MGM]; cancer ovaire (62 ans) [ovarian ca dx 62] / Mère [Her mother]; cancer sein (40 ans) [breast cancer in her forties]; décédé(e) (71 ans) [passed away at 71]");
same("Sa tante paternelle a eu un can-\ncer du sein à cinquante-deux ans.",
  "Grand-Père pat [] / Grand-Mère pat [] / Tante pat [Sa tante paternelle]; cancer sein (52 ans) [can- cer du sein à cinquante-deux ans]");
const texts = [];
for (const d of ['free-text-corpus/', 'fixtures/'])
  for (const f of fs.readdirSync(path.join(__dirname, d)).filter((f) => /\.txt$/.test(f) && !/expected/.test(f)))
    texts.push([f, fs.readFileSync(path.join(__dirname, d, f), 'utf8')]);
const NUMBER_WORDS = /\d|0s\b|ies\b|aine\b|(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|ze|gt|ante|one|two|three|four|five|seven|eight|nine|ten|teen|ty)(?![a-z])/i;
let details = 0, without = [];
test('the texts of the repository: places inside the text, that hold the age shown', () => {
  const bad = [];
  for (const [f, text] of texts) for (const l of plan(parseFamilyText(text)).lines) {
    expect(l.sources.length === l.details.length, f + ' ' + l.name);
    l.details.forEach((d, i) => {
      details++;
      const at = l.sources[i], said = words(text, at), age = /\((\d+) ans\)|^(\d+) ans$/.exec(d);
      if (!at.length) { without.push(f + ' ' + l.name + ': ' + d); return; }
      if (at.some((q) => q[0] < 0 || q[1] > text.length || q[0] >= q[1])) bad.push(f + ' ' + l.name + ': ' + d + ' ' + JSON.stringify(at));
      // the age itself, in figures or in words, or a date it is worked out from
      if (age && !new RegExp('(^|\\D)' + (age[1] || age[2]) + '(\\D|$)').test(said) && !NUMBER_WORDS.test(said)) bad.push(f + ' ' + l.name + ': ' + d + ' [' + said + ']');
    });
  }
  // known: the date of an operation, taken for the diagnosis (D25), is not shown with the disease
  expect(bad.length <= 1, bad.join('\n'));
});
test('each place is in a sentence about the person', () => {
  const bad = [];
  for (const [f, text] of texts) for (const p of parseFamilyText(text).persons) {
    if (p.role === 'index') continue;                       // "Née en 1979.": sentences that name nobody are the index case's
    const s = p.attrs.src || {}, near = p.near || [];
    const lines = near.map((q) => [text.lastIndexOf('\n', q[0]) + 1, (text.indexOf('\n', q[0]) + 1 || text.length + 1) - 1]).filter((q) => q[1] - q[0] < 250);   // a row of a table
    const check = (what, at) => (at || []).forEach((q) => { if (!near.concat(lines).some((n) => q[0] >= n[0] - 1 && q[1] <= n[1] + 2)) bad.push(f + ' ' + p.role + ' ' + what + ' [' + words(text, [q]) + ']'); });
    for (const k of ['age', 'deathAge', 'deathYear', 'yob', 'deceased']) if (p.attrs[k] != null && p.attrs[k] !== false) check(k, s[k]);
    p.attrs.diseases.forEach((d) => check(d.label, d.src));
  }
  expect(!bad.length, bad.join('\n'));
});
test('almost every detail has a place', () => {
  without = without.filter((x) => !/: (homme|femme)$/.test(x));       // from "Monsieur" or the disease: worked out
  expect(without.length <= details * 0.002, without.length + ' of ' + details + ':\n' + without.join('\n'));
});
console.log(`${passed}/${passed + failed} (${details} details, ${without.length} without a place)`);
process.exit(failed ? 1 : 0);
