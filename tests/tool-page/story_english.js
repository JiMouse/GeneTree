// The clinical history in English (lang/story.eng.js), without a browser: whole sentences, for families of all kinds.
// usage: node story_english.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };
const same = (got, want) => { if (got !== want) throw new Error('\n     got  ' + got + '\n     want ' + want); };

// js/main.js and lang/*.js need jQuery, the page and the table's columns only when they are used
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
const eng = { console, window: any, document: any, $: any, jQuery: any, navigator: {}, localStorage: any, setTimeout() {}, alert() {}, d3: any,
  hot: any, family: any, gtHistory: any, colsDiseases: ['Disease1', 'Disease2', 'Disease3'], colsAges: ['Age1', 'Age2', 'Age3'] };
vm.createContext(eng);
for (const f of ['lang/lang.eng.js', 'lang/story.eng.js', 'js/gene-tests.js', 'js/oncology.js', 'js/biometry-core.js', 'js/measures.js', 'js/main.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), eng, { filename: f });

// the drawing's data; every person invented
const P = (name, sex, father, mother, more) => Object.assign({ name: String(name), display_name: 'P' + name, sex, yob: '', age: '' },
  father ? { father: String(father), mother: String(mother) } : { top_level: true }, more);
const dead = { status: '1' };
const ONLY = { only_child: true };      // the box "Only child" of the person's sheet: not written without it
const parents = [P(2, 'M'), P(3, 'F')];
const lines = (family) => { const seen = eng.buildStoryText(family); all.push(seen); return seen.split('<br>').map(s => s.trim()); };
const all = [];
const INDEX = 'was seen for a genetic consultation to assess a possible familial predisposition';

test('the index case: a name the English way round, the year, the age, the diseases without an article', () => {
  same(lines([P(1, 'F', 2, 3, { proband: true, yob: '1980', age: '46', civil_name: 'DUPONT Marie', breast_cancer_diagnosis_age: '44', ovarian_cancer_diagnosis_age: '', melanoma_diagnosis_age: '30' }), ...parents])[0],
    'Ms Marie DUPONT, born in 1980 (46 years old), ' + INDEX + ' in the context of a personal history of breast cancer diagnosed at the age of 44, ovarian cancer and melanoma diagnosed at the age of 30.');
});
test('without a name: "The patient"; a year old; no disease; a comment', () => {
  same(lines([P(1, 'M', 2, 3, { proband: true, age: '1', comment: 'seen with his parents' }), ...parents])[0],
    'The patient (1 year old) ' + INDEX + '. On the day of the consultation, he had no personal history of cancer (seen with his parents).');
});
test('nothing known of the parents, no brother or sister, no child', () => {
  const s = lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), ...parents]);
  same(s.slice(1).join('|'), 'She is an only child.|She has no children.||Her father: medical history not documented.|Her mother: medical history not documented.');
});
test('the parents: born, aged, deceased, with their name; the same disease twice', () => {
  const s = lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), P(2, 'M', 0, 0, { yob: '1956', age: '70', prostate_cancer_diagnosis_age: '66' }),
    P(3, 'F', 0, 0, { ...dead, yob: '1950', age: '70', civil_name: 'MARTIN Anne', breast_cancer_diagnosis_age: '51, 62' })]);
  same(s[4], 'Her father was born in 1956 (70 years old). He has a history of prostate cancer diagnosed at the age of 66.');
  same(s[5], 'Her mother, Ms Anne MARTIN, born in 1950, died at the age of 70. She had a history of two breast cancers diagnosed at the ages of 51 and 62.');
  const t = lines([P(1, 'M', 2, 3, { proband: true, ...ONLY }), P(2, 'M', 0, 0, { age: '70' }), P(3, 'F', 0, 0, { ...dead })]);
  same(t[4] + '|' + t[5], 'His father is 70 years old. His medical history is not documented.|His mother died. Her medical history is not documented.');
});
test('the brothers and sisters: those with nothing to tell are counted after the others; the children of a sister', () => {
  same(lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), ...parents, P(4, 'M', 2, 3), P(5, 'F', 2, 3, { age: '50', breast_cancer_diagnosis_age: '40' }),
    P(6, 'M', 2, 3), P(7, 'M', 2, 3, { ...dead, age: '45', 'gastric cancer_diagnosis_age': '44' }), P(8, 'F', 2, 3), P(9, 'M'), P(10, 'M', 9, 5, { age: '20' }), P(11, 'M', 2, 3, { ...dead })])[1],
    'She is one of seven children: a sister (50 years old) with a history of breast cancer diagnosed at the age of 40 (mother of a son (20 years old)), '
    + 'a brother who died at the age of 45, with a history of gastric cancer diagnosed at the age of 44, a brother (deceased), two other brothers, another sister.');
});
test('half-brothers and half-sisters: "on her father\'s side", not "an only child"', () => {
  same(lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), ...parents, P(4, 'F'), P(5, 'M', 2, 4, { age: '30' }), P(6, 'M'), P(7, 'F', 6, 3)])[1],
    "She has no full siblings. She has a half-brother on her father's side (30 years old). She has a half-sister on her mother's side.");
});
test('the children: one, several, none; two sons with nothing to tell', () => {
  const kids = (...k) => lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), ...parents, P(4, 'M'), ...k])[2];
  same(kids(P(5, 'F', 4, 1, { yob: '2014', age: '12' })), 'She has a daughter born in 2014 (12 years old).');
  same(kids(P(5, 'F', 4, 1, { age: '1' }), P(6, 'M', 4, 1)), 'She has two children: a daughter (1 year old), a son.');
  same(kids(P(5, 'M', 4, 1), P(6, 'M', 4, 1)), 'She has two sons.');
});
test('the pregnancy losses: apart from the children, also without a child; those of the parents', () => {
  const s = lines([P(1, 'F', 2, 3, { proband: true, ...ONLY }), ...parents, P(4, 'M'), P(5, 'U', 4, 1, { miscarriage: true }), P(6, 'U', 4, 1, { miscarriage: true }), P(7, 'U', 4, 1, { ectopic: true }),
    P(8, 'U', 2, 3, { stillbirth: true, ...dead }), P(9, 'U', 2, 3, { miscarriage: true })]);
  same(s[1], 'She is an only child. Her parents had one miscarriage and one stillbirth.');
  same(s[2], 'She has no children. Pregnancies: two miscarriages, one ectopic pregnancy.');
});
test('a deceased index case: in the past', () => {
  const s = lines([P(1, 'M', 2, 3, { proband: true, ...dead, yob: '2002', age: '20' }), ...parents, P(4, 'F', 2, 3)]);
  same(s[0].slice(0, 58) + '|' + s[1] + '|' + s[2], 'The patient, born in 2002 (deceased at the age of 20), was|He was one of two children: a sister.|He had no children.');
});
test('an only child: only when it is said', () => {
  const s = lines([P(1, 'F', 2, 3, { proband: true, yob: '1980', age: '46' }), ...parents]);
  same(s.slice(1).join('|'), 'She has no children.||Her father: medical history not documented.|Her mother: medical history not documented.');
});
test('a child: neither "Ms" nor "no children"; under two, the age in months; an age of 0', () => {
  const born = new Date(); born.setMonth(born.getMonth() - 8, 1);
  const date = '01/' + String(born.getMonth() + 1).padStart(2, '0') + '/' + born.getFullYear();
  let s = lines([P(1, 'F', 2, 3, { proband: true, age: '7', civil_name: 'DUPONT Marie', leukaemia_diagnosis_age: '0' }), ...parents]);
  same(s[0], 'Marie DUPONT (7 years old) ' + INDEX + ' in the context of a personal history of leukaemia diagnosed before the age of 1.');
  same(s.length, 4);
  s = lines([P(1, 'F', 2, 3, { proband: true, age: '35' }), ...parents, P(4, 'M'), P(5, 'M', 4, 1, { dbirth: date, yob: String(born.getFullYear()), age: '0' }), P(6, 'F', 4, 1, { age: '0' }), P(7, 'F', 4, 1, { age: '0', ...dead })]);
  same(s[1], 'She has three children: a son born on ' + date + ' (8 months old), a daughter (under one year old), a daughter (deceased before the age of 1).');
});
test('twins; ongoing pregnancies; a person of unknown sex is not a pregnancy', () => {
  let s = lines([P(1, 'F', 2, 3, { proband: true, mztwin: '1' }), ...parents, P(4, 'F', 2, 3, { mztwin: '1' }), P(5, 'M', 2, 3), P(6, 'M'), P(7, 'U', 6, 1, { ongoing: true, comment: '12 SA' }), P(8, 'U', 2, 3, { ongoing: false })]);
  same(s[1], 'She is one of four children: a monozygotic twin sister, a brother, a sibling.');
  same(s[2], 'She has no children. Ongoing pregnancy (12 weeks).');
  s = lines([P(1, 'M', 2, 3, { proband: true, dztwin: '1' }), ...parents, P(4, 'F', 2, 3, { dztwin: '1', age: '30' }), P(5, 'M'), P(6, 'U', 5, 4, { ongoing: true })]);
  same(s[1], 'He is one of two children: a dizygotic twin sister (30 years old, ongoing pregnancy).');
});
test('what is not an age or a year of birth is not told; a year of diagnosis without the year of birth', () => {
  const s = lines([P(1, 'F', 2, 3, { proband: true, yob: '2090', age: '-64' }), P(2, 'M', 0, 0, { age: '72 years', prostate_cancer_diagnosis_age: '2001' }), P(3, 'F', 0, 0, { age: '2015', breast_cancer_diagnosis_age: 'around 50' })]);
  same(s[0].slice(0, 15), 'The patient was');
  same(s[3], 'Her father is 72 years old. He has a history of prostate cancer diagnosed in 2001.');
  same(s[4], 'Her mother has a history of breast cancer diagnosed (age: around 50).');
});
test('none of the old wordings in all these texts', () => {
  const bad = all.join('\n').match(/year old(?!\))|years old\w| a [aeiou]\w+ cancer|\b(He|She) (a|have)\b|\bis born\b|Miss\b|Mister|from (Her|His)| [:;] | {2}|\(\)|undefined|null/);
  if (bad) throw new Error(JSON.stringify(bad[0]) + ' in ' + bad.input.slice(Math.max(0, bad.index - 60), bad.index + 60));
});

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
