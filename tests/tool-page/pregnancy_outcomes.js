// Pregnancy outcomes in the table and in the letter's text, without a browser:
// the stillbirth (Option "MFIU" / "stillbirth", Bennett's "SB"), the miscarriage (FCS), the termination (IMG) and the
// ectopic pregnancy (GEU / "ectopic", Bennett's "ECT").
// usage: node pregnancy_outcomes.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

// js/main.js and lang/story.*.js need jQuery, the page and the table's columns only when they are used
function tool(code) {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
  const ctx = { console, window: any, document: any, $: any, jQuery: any, navigator: {}, localStorage: any, setTimeout() {}, alert() {}, d3: any,
    hot: any, family: any, gtHistory: any, colsDiseases: ['Disease1', 'Disease2', 'Disease3'], colsAges: ['Age1', 'Age2', 'Age3'] };
  vm.createContext(ctx);
  for (const f of [`lang/lang.${code}.js`, `lang/story.${code}.js`, 'js/gene-tests.js', 'js/oncology.js', 'js/biometry-core.js', 'js/measures.js', 'js/main.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}
const fr = tool('fr'), eng = tool('eng');

// the drawing's data: the index case, her partner, a son, a stillborn girl, a stillbirth of unknown sex, a miscarriage
const family = () => [
  { name: '1', display_name: 'Index', sex: 'F', proband: true, top_level: true }, { name: '2', display_name: 'Conjoint', sex: 'M', top_level: true },
  { name: '3', display_name: 'Fils', sex: 'M', father: '2', mother: '1', age: '10' },
  { name: '4', display_name: 'MFIU', sex: 'F', father: '2', mother: '1', stillbirth: true, status: '1', comment: '26 SA' },
  { name: '5', display_name: 'MFIU2', sex: 'U', father: '2', mother: '1', stillbirth: true, status: '1' },
  { name: '6', display_name: 'FCS', sex: 'U', father: '2', mother: '1', miscarriage: true },
];

test('table -> drawing: "MFIU" is a stillbirth, deceased (Bennett: struck through, "SB")', () => {
  const o = [{ Option: 'MFIU', Sex: 'F' }]; fr.UpdateOptions(o, 0);
  expect(o[0].stillbirth === true && o[0].status === '1' && !('Option' in o[0]), JSON.stringify(o[0]));
  const e = [{ Option: 'stillbirth', Sex: 'U' }]; eng.UpdateOptions(e, 0);
  expect(e[0].stillbirth === true && e[0].status === '1' && e[0].Sex === 'U', JSON.stringify(e[0]));
});
test('drawing -> table: a stillbirth is "MFIU", also of unknown sex (not "Grossesse")', () => {
  const back = fr.FormatToTable(family()).filter(r => /^MFIU/.test(r.Name)).map(r => r.Option + '/' + r.Sex + '/' + r.Deceased);
  expect(JSON.stringify(back) === '["MFIU/F/1","MFIU/U/1"]', JSON.stringify(back));
  const fcs = fr.FormatToTable(family()).find(r => r.Name === 'FCS');
  expect(fcs.Option === 'FCS', JSON.stringify(fcs));
});
test('an ongoing pregnancy (unknown sex, no loss) is still "Grossesse"', () => {
  const back = fr.FormatToTable([{ name: '1', display_name: 'Index', sex: 'F', proband: true, top_level: true }, { name: '2', display_name: 'Conjoint', sex: 'M', top_level: true },
    { name: '3', display_name: 'Grossesse', sex: 'U', father: '2', mother: '1' }]).find(r => r.Name === 'Grossesse');
  expect(back.Option === 'Grossesse', JSON.stringify(back));
});
test('unknown sex alone is not "Grossesse" (a child whose sex is not given); the key ongoing, or a term alone, is', () => {
  const kid = (more) => fr.FormatToTable([{ name: '1', display_name: 'Index', sex: 'F', proband: true, top_level: true }, { name: '2', display_name: 'Conjoint', sex: 'M', top_level: true },
    Object.assign({ name: '3', display_name: 'Enfant', sex: 'U', father: '2', mother: '1' }, more)])[2];
  expect(kid({}).Option === '' && kid({ age: '12', yob: '2014' }).Option === '' && kid({ comment: 'né à 34 SA' }).Option === '', JSON.stringify(kid({})));
  expect(kid({ ongoing: true }).Option === 'Grossesse' && !('ongoing' in kid({ ongoing: true })) && kid({ comment: '14 SA' }).Option === 'Grossesse', JSON.stringify(kid({ ongoing: true })));
  const o = [{ Option: 'Grossesse', Sex: 'U' }]; fr.UpdateOptions(o, 0);
  expect(o[0].ongoing === true && o[0].sex === 'U', JSON.stringify(o[0]));
});
test('the Option list has MFIU after IMG, then GEU; the miscarriage button still uses the first one (FCS)', () => {
  expect(JSON.stringify(fr.optionList().slice(0, 5)) === '["FCS","IMG","MFIU","GEU","Grossesse"]', fr.optionList().join());
  expect(eng.optionList()[2] === 'stillbirth' && eng.optionList()[3] === 'ectopic', eng.optionList().join());
});
test('GEU: an ectopic pregnancy in the table and the drawing, both ways, not an ongoing pregnancy, not deceased', () => {
  const o = [{ Option: 'GEU', Sex: 'U' }]; fr.UpdateOptions(o, 0);
  expect(o[0].ectopic === true && !('status' in o[0]) && !('Option' in o[0]), JSON.stringify(o[0]));
  const e = [{ Option: 'ectopic', Sex: 'U' }]; eng.UpdateOptions(e, 0);
  expect(e[0].ectopic === true, JSON.stringify(e[0]));
  const back = fr.FormatToTable([{ name: '1', display_name: 'Index', sex: 'F', proband: true, top_level: true }, { name: '2', display_name: 'Conjoint', sex: 'M', top_level: true },
    { name: '3', display_name: 'GEU', sex: 'U', father: '2', mother: '1', ectopic: true, comment: '7 SA' }]).find(r => r.Name === 'GEU');
  expect(back.Option === 'GEU' && back.Deceased === '0' && back.comment === '7 SA' && !('ectopic' in back), JSON.stringify(back));
});
test('GEU in the letter: "1 GEU" after the children; "Ses parents ont eu une GEU."; in English "one ectopic pregnancy"', () => {
  const f = family(); f.push({ name: '7', display_name: 'GEU', sex: 'U', father: '2', mother: '1', ectopic: true });
  const t = fr.getChildList(f, 0, "Pas d'enfant.", '');
  expect(t === 'Elle a un enfant : un fils (10 ans), 1 fausse-couche, 2 MFIU (dont 1 : 26 SA), 1 GEU', t);
  const e = eng.getChildList(f, 0, 'No child.', '');
  expect(/two stillbirths \(1 of them: 26 SA\), one ectopic pregnancy/.test(e), e);
  const sib = [{ name: '1', display_name: 'Index', sex: 'F', proband: true, father: '2', mother: '3' }, { name: '2', sex: 'M', top_level: true }, { name: '3', sex: 'F', top_level: true },
    { name: '4', display_name: 'GEU', sex: 'U', father: '2', mother: '3', ectopic: true }];
  const s = fr.getFratList(sib, 0, "Pas de frère ni de sœur.");
  expect(/Ses parents ont eu une GEU\./.test(s), s);
});
test('the letter: the children, then the pregnancy losses apart ("un fils (10 ans), 1 fausse-couche, 2 MFIU")', () => {
  const t = fr.getChildList(family(), 0, "Pas d'enfant.", '');
  expect(t === 'Elle a un enfant : un fils (10 ans), 1 fausse-couche, 2 MFIU (dont 1 : 26 SA)', t);
  const e = eng.getChildList(family(), 0, 'No child.', '');
  expect(e === 'She has a son (10 years old). Other pregnancies: one miscarriage, two stillbirths (1 of them: 26 SA)', e);
});
test('a loss after the first child of the same union is not a child (the FCS was already told as one)', () => {
  const f = family(); f.push(f.splice(2, 1)[0]);   // the son last
  const t = fr.getChildList(f, 0, "Pas d'enfant.", '');
  expect(/un enfant : un fils/.test(t) && /1 fausse-couche, 2 MFIU/.test(t), t);
});
test('losses without a child: "Elle n\'a pas d\'enfant. Grossesses : …" (it was "Elle a auc1 fausse-couche"); a sister; two partners', () => {
  const P = (name, sex, father, mother, more) => Object.assign({ name, display_name: 'P' + name, sex, yob: '', age: '' }, father ? { father, mother } : { top_level: true }, more);
  const f = [P('1', 'F', '2', '3', { proband: true }), P('2', 'M'), P('3', 'F'), P('4', 'M'), P('5', 'M'), P('6', 'U', '4', '1', { miscarriage: true }), P('7', 'U', '5', '1', { miscarriage: true }),
    P('8', 'U', '5', '1', { ectopic: true }), P('9', 'F', '2', '3', { age: '30' }), P('10', 'M'), P('11', 'U', '10', '9', { miscarriage: true })];
  const t = fr.buildStoryText(f).split('<br>');
  expect(t[2].trim() === "Elle n'a pas d'enfant. Grossesses : 2 fausses-couches, 1 GEU.", t[2]);
  expect(/une sœur \(30 ans, 1 fausse-couche\)\./.test(t[1]) && !/auc/.test(t.join()), t[1]);
  const one = fr.buildStoryText(f.filter(p => !/^(7|8)$/.test(p.name))).split('<br>')[2].trim();
  expect(one === "Elle n'a pas d'enfant. Grossesse : 1 fausse-couche.", one);
  // a son with the first partner, a loss with the second one
  const two = fr.getChildList([f[0], f[3], f[4], P('6', 'M', '4', '1', { age: '10' }), f[6]], 0, "Pas d'enfant.", '');
  expect(two === 'Elle a un enfant : un fils (10 ans), 1 fausse-couche', two);
});
test('the sibship: "Ses parents ont eu une mort fœtale in utero." (with its space)', () => {
  const f = [{ name: '1', display_name: 'Index', sex: 'F', proband: true, father: '6', mother: '7' }, { name: '6', display_name: 'Père', sex: 'M', top_level: true },
    { name: '7', display_name: 'Mère', sex: 'F', top_level: true }, { name: '8', display_name: 'Frère', sex: 'M', father: '6', mother: '7' },
    { name: '9', display_name: 'MFIU', sex: 'U', father: '6', mother: '7', stillbirth: true, status: '1' }];
  const t = fr.getFratList(f, 0, 'Pas de fratrie.');
  expect(/un frère\. Ses parents ont eu une mort fœtale in utero\./.test(t), t);
});

// the ages in the French letter
test('the ages: "Madame (35 ans) se présente", "Sa mère est âgée de 74 ans", "une fille (1 an)", "une leucémie à 1 an"', () => {
  const P = (name, sex, father, mother, more) => Object.assign({ name, display_name: 'P' + name, sex, yob: '', age: '' }, father ? { father, mother } : { top_level: true }, more);
  const told = (index, father, mother, ...others) => fr.buildStoryText([P('1', 'F', '2', '3', Object.assign({ proband: true, only_child: true }, index)), P('2', 'M', 0, 0, father), P('3', 'F', 0, 0, mother), ...others])
    .split('<br>').map(s => s.trim());
  let t = told({ age: '35' }, { age: '1', status: '1' }, { age: '74' }, P('4', 'M'), P('5', 'F', '4', '1', { age: '1', 'leucémie_diagnosis_age': '1' }), P('6', 'M', '4', '1', { age: '2' }));
  expect(/^Madame \(35 ans\) se présente en consultation/.test(t[0]), t[0]);
  expect(/une fille \(1 an\) ayant présenté une leucémie à 1 an, un fils \(2 ans\)/.test(t[2]), t[2]);
  expect(/^Son père est décédé à 1 an\./.test(t[4]) && /^Sa mère est âgée de 74 ans\. Ses antécédents ne sont pas renseignés/.test(t[5]), t[4] + '|' + t[5]);
  t = told({ yob: '1980', age: '46' }, { yob: '1950', age: '76', civil_name: 'DUPONT Jean' }, { age: '74', civil_name: 'MARTIN Anne' });
  expect(/^Madame est née en 1980 \(46 ans\) et se présente/.test(t[0]) && /^Son père, Monsieur DUPONT Jean, est né en 1950 \(76 ans\)\./.test(t[4])
    && /^Sa mère, Madame MARTIN Anne, est âgée de 74 ans\./.test(t[5]), t.join('|'));
  t = told({ dbirth: '12/03/1980', age: '46' });   // a date of birth without the year in the table
  expect(/^Madame est née le 12\/03\/1980 \(46 ans\) et se présente/.test(t[0]), t[0]);
  expect(/^Madame se présente/.test(told({})[0]), told({})[0]);
});

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
