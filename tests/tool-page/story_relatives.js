// The relatives of the clinical history (lang/story.*.js, distantRelatives in js/main.js), without a browser, in French
// and in English: the grandparents told only when there is something to tell, the more distant relatives with a disease.
// usage: node story_relatives.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '../..');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };
const same = (got, want) => { got = [].concat(got).join('\n     '); want = [].concat(want).join('\n     '); if (got !== want) throw new Error('\n     got  ' + got + '\n     want ' + want); };

// js/main.js and lang/*.js need jQuery, the page and the table's columns only when they are used
function tool(code) {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
  const ctx = { console, window: any, document: any, $: any, jQuery: any, navigator: {}, localStorage: any, setTimeout() {}, alert() {}, d3: any,
    hot: any, family: any, gtHistory: any, colsDiseases: ['Disease1', 'Disease2', 'Disease3'], colsAges: ['Age1', 'Age2', 'Age3'] };
  vm.createContext(ctx);
  for (const f of [`lang/lang.${code}.js`, `lang/story.${code}.js`, 'js/gene-tests.js', 'js/oncology.js', 'js/biometry-core.js', 'js/measures.js', 'js/main.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}
const fr = tool('fr'), eng = tool('eng');

// the drawing's data; every person invented. 1 the index case, 2-3 the parents, 4-7 the grandparents, 8-15 the great-grandparents
const P = (name, sex, father, mother, more) => Object.assign({ name: String(name), sex, yob: '', age: '' }, father ? { father: String(father), mother: String(mother) } : { top_level: true }, more);
const K = (age) => ({ cancer_colon_diagnosis_age: age }), KE = (age) => ({ colorectal_cancer_diagnosis_age: age });
const ONLY = { only_child: true };   // "enfant unique": the box of the person's sheet
const family = (changes, ...others) => [P(1, 'F', 2, 3, { proband: true, ...ONLY }), P(2, 'M', 4, 5, ONLY), P(3, 'F', 6, 7, ONLY), P(4, 'M', 8, 9), P(5, 'F', 10, 11), P(6, 'M', 12, 13), P(7, 'F', 14, 15),
  ...[8, 9, 10, 11, 12, 13, 14, 15].map(n => P(n, n % 2 ? 'F' : 'M'))].map(p => Object.assign(p, changes[p.name])).concat(others);
const lines = (t, f) => t.buildStoryText(f).split('<br>').map(s => s.trim());
const after = (t, f) => lines(t, f).slice(6);   // after the index case, her sibship, her children, a blank line, her father, her mother

test('grandparents with nothing to tell: no line; the parents keep theirs', () => {
  same(after(fr, family({})), []); same(after(eng, family({})), []);
  same(lines(fr, family({}))[4], 'Son père : antécédents non renseignés. Il est enfant unique.');
  same(lines(eng, family({}))[4], 'Her father: medical history not documented. He is an only child.');
});
test('the absence of a disease is told only when it was entered; a normal work-up; the same in English', () => {
  const said = (t, more) => lines(t, family({ 2: more }))[4];
  same(said(fr, { no_cancer: true }), 'Son père ne présente pas de pathologie cancéreuse. Il est enfant unique.');
  same(said(fr, { no_disease: true, age: '70' }), 'Son père est âgé de 70 ans. Il ne présente pas de pathologie cancéreuse. Il est enfant unique.');
  same(said(eng, { no_cancer: true }), 'Her father has no history of cancer. He is an only child.');
  same(said(fr, { age: '70' }), 'Son père est âgé de 70 ans. Ses antécédents ne sont pas renseignés. Il est enfant unique.');
  same(said(fr, { normal_workup: true, normal_workup_age: '45', normal_workup_type: 'cardiologique' }), 'Son père : bilan normal à 45 ans (cardiologique). Il est enfant unique.');
  // a baby, a child of one
  for (const [age, told] of [['0', 'bilan normal avant 1 an'], ['1', 'bilan normal à 1 an'], ['2', 'bilan normal à 2 ans']]) {
    const text = said(fr, { normal_workup: true, normal_workup_age: age });
    if (!text.startsWith('Son père : ' + told + '.')) throw new Error(text);
  }
  same(said(eng, { age: '70', normal_workup: true, normal_workup_age: '45' }), 'Her father is 70 years old (normal work-up at 45). He is an only child.');
  same(said(fr, K('50')), 'Son père a présenté un cancer du côlon à 50 ans. Il est enfant unique.');
});
test('the marks of the questionnaire and the words of the patient: not in the text, listed apart', () => {
  const people = family({ 1: { comment: 'ma tante avait peur, enfants : sans réponse', patient_note: 'ma tante avait peur' }, 2: { comment: 'AVC, cancer : ne sait pas' }, 3: { comment: 'cancer : sans réponse, à vérifier, tel que saisi : âge 210' } });
  const s = lines(fr, people);
  same([s[1], s[3], s[4]], ['Elle est enfant unique.', 'Son père : AVC. Il est enfant unique.', 'Sa mère : antécédents non renseignés. Elle est enfant unique.']);
  if (/sans réponse|ne sait pas|peur|210/.test(s.join(' '))) throw new Error(s.join('\n'));
  same(JSON.stringify(fr.storyToAsk(people).map(x => x.text + '|' + x.names.join())), JSON.stringify(['Mot du patient|ma tante avait peur', 'enfants : sans réponse|1', 'cancer : ne sait pas|2', 'cancer : sans réponse|3', 'à vérifier, tel que saisi : âge 210|3']));
});
test('grandparents without a cancer: what is known of them, not the absence of a cancer', () => {
  const f = () => family({ 4: { yob: '1930', age: '80', status: '1' }, 5: { comment: 'AVC' }, 6: { civil_name: 'DUPONT Jean' }, 7: { age: '78', comment: 'BRCA2-' } });
  same(after(fr, f()), ['Son grand-père paternel, né en 1930, est décédé à 80 ans.', 'Sa grand-mère paternelle : AVC.', 'Son grand-père maternel est Monsieur DUPONT Jean.', 'Sa grand-mère maternelle est âgée de 78 ans (BRCA2-).']);
  same(after(eng, f()), ['Her paternal grandfather, born in 1930, died at the age of 80.', 'Her paternal grandmother: AVC.', 'Her maternal grandfather is Mr Jean DUPONT.', 'Her maternal grandmother is 78 years old (BRCA2-).']);
});
test('a grandparent with a cancer, and the brother of another one', () => {
  same(after(fr, family({ 4: { ...K('60'), ...ONLY } }, P(20, 'M', 14, 15, K('55')))), ["Son grand-père paternel a présenté un cancer du côlon à 60 ans. Il est enfant unique.",
    "Sa grand-mère maternelle est issue d'une fratrie de deux enfants : un frère ayant présenté un cancer du côlon à 55 ans."]);
  same(after(eng, family({}, P(20, 'M', 14, 15)))[0], 'Her maternal grandmother is one of two children: a brother.');
});
test('the great-grandparents with a disease, by which grandparent', () => {
  const f = (k) => family({ 14: k('52'), 9: { status: '1', age: '70', ...k('') }, 12: { status: '1', age: '80' } });
  same(after(fr, f(K)), ["Son arrière-grand-mère paternelle (mère de son grand-père paternel) est décédée à 70 ans. Elle avait présenté un cancer du côlon.",
    "Son arrière-grand-père maternel (père de sa grand-mère maternelle) a présenté un cancer du côlon à 52 ans."]);
  same(after(eng, f(KE))[1].replace(/ has .*/, ''), 'Her maternal great-grandfather (father of her maternal grandmother)');
});
// one of each: [the French words, the English words]; `alone` gives nobody else a disease
const distant = (k) => family({ 14: { father: '30', mother: '31' }, 30: {} }, P(30, 'M', 0, 0, k('')), P(31, 'F'), P(32, 'F', 30, 31, k('')),
  P(40, 'M'), P(41, 'F', 40, 1), P(42, 'M'), P(43, 'F', 42, 41, k('')), P(44, 'M'), P(45, 'M', 44, 43, k('')),
  P(50, 'M', 2, 3), P(51, 'F'), P(52, 'F', 50, 51), P(53, 'M'), P(54, 'M', 53, 52, k('')),
  P(60, 'M', 4, 5), P(61, 'F'), P(62, 'F', 60, 61), P(63, 'M'), P(64, 'F', 63, 62, k('')),
  P(70, 'M', 14, 15), P(71, 'F'), P(72, 'M', 70, 71), P(73, 'F'), P(74, 'F', 72, 73, k('')), P(75, 'M'), P(76, 'M', 75, 74, k('')));
test('grandchildren, great-nephews, children of cousins, second cousins and beyond', () => {
  const who = (t, f, cut) => after(t, f).map(l => l.replace(cut, '')).filter(l => !/fratrie|one of/.test(l));
  same(who(fr, distant(K), / a présenté .*/), ['Une petite-fille', 'Un arrière-petit-fils', 'Un petit-neveu', "Une fille d'une cousine germaine paternelle",
    'Son arrière-arrière-grand-père maternel (branche de sa grand-mère maternelle)', 'Une arrière-grand-tante maternelle (branche de sa grand-mère maternelle)',
    'Une petite-cousine maternelle (branche de sa grand-mère maternelle)', 'Un apparenté éloigné maternel (branche de sa grand-mère maternelle)']);
  same(who(eng, distant(KE), / has a .*/), ['A granddaughter', 'A great-grandson', 'A great-nephew', 'A daughter of a paternal first cousin',
    'Her maternal great-great-grandfather (through her maternal grandmother)', 'A maternal great-great-aunt (through her maternal grandmother)',
    'A maternal second cousin (through her maternal grandmother)', 'A distant maternal relative (through her maternal grandmother)']);
});
test('each cancer of the blood relatives told once; a relative by marriage and a distant relative without a disease are not', () => {
  const f = distant(K).map(p => (p.name === '1' || p.name === '40' || p.name === '51' ? p : Object.assign({}, p, K(String(20 + Number(p.name))))));
  const text = fr.buildStoryText(f), married = ['31', '42', '44', '53', '61', '63', '71', '73', '75'];
  f.forEach((p) => {
    if (['1', '40', '51'].includes(p.name)) return;
    const n = text.split(" à " + (20 + Number(p.name)) + ' ans').length - 1, blood = !married.includes(p.name) || p.name === '31';   // 31: a great-great-grandmother
    if (n !== (blood ? 1 : 0)) throw new Error('person ' + p.name + ' told ' + n + ' times\n' + text.replace(/<br>/g, '\n'));
  });
});
test('a relative of unknown sex with a cancer is told; an ongoing pregnancy is not', () => {
  const f = () => family({}, P(20, 'U', 2, 3, K('20')), P(21, 'U', 2, 3, { pregnancy: true }), P(22, 'U', 14, 15, { pregnancy: true }), P(23, 'M', 8, 9), P(24, 'F'), P(25, 'M', 23, 24), P(26, 'F'), P(27, 'U', 25, 26, K('9')));
  same(lines(fr, f())[1], "Elle est issue d'une fratrie de deux enfants : un frère ou une sœur ayant présenté un cancer du côlon à 20 ans.");
  same(after(fr, f()).slice(-1), "Un(e) petit(e)-cousin(e) du côté paternel (branche de son grand-père paternel) a présenté un cancer du côlon à 9 ans.");
});
test('unknown sex, not a pregnancy: brothers, sisters and children counted and told', () => {
  const kid = (n, more) => P(n, 'U', 30, 1, { ongoing: false, ...more }), sib = (n) => P(n, 'U', 2, 3, { ongoing: false }), him = P(30, 'M');
  const told = (t, ...others) => lines(t, family({}, ...others)).slice(1, 3);
  same(told(fr, him, kid(31), kid(32)), ['Elle est enfant unique.', 'Elle a deux enfants.']);
  same(told(fr, him, kid(31)), ['Elle est enfant unique.', 'Elle a un enfant.']);
  same(told(fr, sib(20), him, kid(31, { yob: '2014', age: '12' }), kid(32)), ["Elle est issue d'une fratrie de deux enfants : un frère ou une sœur.", 'Elle a deux enfants : un enfant né(e) en 2014 (12 ans), un autre enfant.']);
  same(told(fr, sib(20), sib(21), P(22, 'F', 2, 3), P(23, 'M', 2, 3), him, P(33, 'M', 30, 1), kid(31), kid(32)),
    ["Elle est issue d'une fratrie de cinq enfants : deux frères ou sœurs, un frère, une sœur.", 'Elle a trois enfants : deux enfants, un fils.']);
  same(told(eng, sib(20), him, kid(31), kid(32)), ['She is one of two children: a sibling.', 'She has two children.']);
});
test('the cause of a death: only when it is written, or found at the age of death', () => {
  const father = (t, p) => lines(t, family({ 2: Object.assign({ status: '1' }, p) }))[4].replace(/ (Il était enfant unique|He was an only child)\./, '');
  same(father(fr, { age: '86', yob: '1930', polypes_diagnosis_age: '50' }), 'Son père, né en 1930, est décédé à 86 ans. Il avait présenté des polypes à 50 ans.');
  same(father(fr, { age: '86', yob: '1930', polypes_diagnosis_age: '50', polypes_diagnosis_year: '1980' }), 'Son père, né en 1930, est décédé à 86 ans. Il avait présenté des polypes en 1980, à 50 ans.');
  same(father(fr, { age: '80', infarctus_diagnosis_age: '80', cancer_prostate_diagnosis_age: '70' }), "Son père est décédé à 80 ans d'un infarctus. Il avait présenté un cancer de la prostate à 70 ans.");
  same(father(fr, { ...K(''), death_cause: 'cancer_colon' }), "Son père est décédé d'un cancer du côlon.");
  same(father(fr, { age: '50', ...K('48'), death_cause: 'cancer_colon', comment: 'non opéré' }), "Son père est décédé à 50 ans d'un cancer du côlon diagnostiqué à 48 ans (non opéré).");
  same(father(eng, { age: '80', stroke_diagnosis_age: '80', prostate_cancer_diagnosis_age: '70' }), 'Her father died at the age of 80 of stroke. He had a history of prostate cancer diagnosed at the age of 70.');
  same(lines(fr, family({}, P(20, 'F', 2, 3, { status: '1', age: '57', yob: '1963', ...K('54') })))[1], "Elle est issue d'une fratrie de deux enfants : une sœur née en 1963, décédée à 57 ans, ayant présenté un cancer du côlon à 54 ans.");
});
test('parents who are related (a loop in the family): each told once', () => {
  const f = family({ 6: { father: '8', mother: '9' }, 8: K('66') });
  same(fr.buildStoryText(f).split('66 ans').length - 1, 1);
});

test('French: a cancer or an accident in the past, another disease in the present; the year, two ages, both kinds, the deceased', () => {
  const mother = (d, more) => lines(fr, family({ 3: Object.assign({}, more, ...Object.keys(d).map(k => ({ [k + '_diagnosis_age']: d[k] }))) }))[5].replace(/ Elle est enfant unique\.| Elle était enfant unique\./, '');
  same(mother({ cancer_sein: '48' }, { yob: '1950', age: '76' }), 'Sa mère est née en 1950 (76 ans). Elle a présenté un cancer du sein à 48 ans.');
  same(mother({ 'mélanome': '56, 62' }), 'Sa mère a présenté deux mélanomes à 56 et 62 ans.');
  same(mother({ 'épilepsie': '3' }), 'Sa mère présente une épilepsie diagnostiquée à 3 ans.');
  same(mother({ 'épilepsie': '3', cancer_colon: '60', AVC: '70' }, { age: '74' }), 'Sa mère est âgée de 74 ans. Elle a présenté un cancer du côlon à 60 ans et un AVC à 70 ans et présente une épilepsie diagnostiquée à 3 ans.');
  same(mother({ cancer_colon: '68', diabète: '' }, { age: '70', status: '1' }), "Sa mère est décédée à 70 ans. Elle avait présenté un cancer du côlon à 68 ans et un diabète.");
  same(lines(fr, family({}, P(20, 'M', 2, 3, { age: '30', 'épilepsie_diagnosis_age': '3', ...K('25') })))[1], "Elle est issue d'une fratrie de deux enfants : un frère (30 ans) ayant présenté un cancer du côlon à 25 ans et présentant une épilepsie diagnostiquée à 3 ans.");
});
test('without the mode Onco: "pathologie notable", "notable medical history"', () => {
  const box = { checked: false }, told = (t) => { const was = t.document; t.document = { getElementById: () => box }; try { return lines(t, family({ 2: { no_disease: true }, 3: { no_cancer: true }, 4: { age: '80' } })); } finally { t.document = was; } };
  const f = told(fr), e = told(eng);
  same([f[0].replace(/.*consultation de génétique\. /, ''), f[4], f[5], f[6]], ['Elle ne présente pas, au jour de la consultation, de pathologie notable.', 'Son père ne présente pas de pathologie notable. Il est enfant unique.',
    "Sa mère n'a pas eu de cancer. Elle est enfant unique.", 'Son grand-père paternel est âgé de 80 ans.']);
  same([e[0].replace(/.*genetic consultation\. /, ''), e[4]], ['On the day of the consultation, she had no notable medical history.', 'Her father has no notable medical history. He is an only child.']);
  // the mode Onco, but the diseases of the family are not cancers: not "pathologie cancéreuse"
  box.checked = true;
  const hd = (t, more) => { const was = t.document; t.document = { getElementById: () => box }; try { return lines(t, family({ 2: Object.assign({ 'maladie de Huntington_diagnosis_age': '45' }, more) })); } finally { t.document = was; } };
  same(hd(fr)[0], 'Madame se présente en consultation de génétique. Elle ne présente pas, au jour de la consultation, de pathologie notable.');
  same(hd(fr, K('50'))[0], "Madame se présente en consultation de génétique pour évaluation d'une éventuelle prédisposition familiale. Elle ne présente pas, au jour de la consultation, de pathologie cancéreuse.");
  same(told(fr)[4], 'Son père ne présente pas de pathologie cancéreuse. Il est enfant unique.');
});


const T = (gene, result) => ({ [gene + '_gene_test']: { type: 'S', result } });
test('the genetic tests of the relatives: parents, sibship, grandparents, more distant (a positive one only); not twice when the comment has it', () => {
  const f = family({ 1: T('brca1', 'N'), 3: Object.assign({ yob: '1958', age: '68' }, T('brca1', 'P'), T('brca2', 'N')), 7: T('brca1', 'P'), 15: T('brca1', 'P'), 9: T('brca1', 'N') },
    P(20, 'F', 2, 3, Object.assign({ yob: '1988', age: '38' }, T('brca1', 'N'))), P(21, 'M', 2, 3, Object.assign({ comment: 'BRCA1+' }, T('brca1', 'P'))), P(22, 'M', 2, 3));
  const l = lines(fr, f), e = lines(eng, f);
  same(l[0].match(/ Test génétique.*$/)[0], ' Test génétique : négatif pour BRCA1.');
  same(l[1], "Elle est issue d'une fratrie de quatre enfants : une sœur née en 1988 (38 ans, négatif pour BRCA1), un frère (BRCA1+), un autre frère.");
  same(l.filter(x => /^(Sa|Son) .*Test génétique|: test génétique/.test(x)), [
    'Sa mère est née en 1958 (68 ans). Test génétique : BRCA1+, négatif pour BRCA2. Elle est enfant unique.',
    'Sa grand-mère maternelle : test génétique, BRCA1+.',
    'Son arrière-grand-mère maternelle (mère de sa grand-mère maternelle) : test génétique, BRCA1+.']);
  same(e[0].match(/ Genetic test.*$/)[0], ' Genetic test: negative for BRCA1.');
  same(e[1], 'She is one of four children: a sister born in 1988 (38 years old, negative for BRCA1), a brother (BRCA1+), another brother.');
  same(e.filter(x => /^Her mother/.test(x)), 'Her mother was born in 1958 (68 years old). Genetic test: BRCA1+, negative for BRCA2. She is an only child.');
});
test('the year of a diagnosis written in the letter, when it agrees with the age; never year of birth + age, which can be a year off', () => {
  const at = more => lines(fr, family({ 1: Object.assign({ yob: '1981', age: '45', cancer_sein_diagnosis_age: '44' }, more) }))[0].match(/diagnostiqué.*$/)[0];
  same([at({ cancer_sein_diagnosis_year: '2026' }), at({}), at({ cancer_sein_diagnosis_year: '2019' })], ['diagnostiqué en 2026, à 44 ans.', 'diagnostiqué à 44 ans.', 'diagnostiqué à 44 ans.']);
});

test('an only child: only when it is said (the box of the sheet), also for a grandparent', () => {
  const f = [P(1, 'F', 2, 3, { proband: true }), P(2, 'M', 4, 5), P(3, 'F', 6, 7), P(4, 'M', 8, 9, ONLY), P(5, 'F'), P(6, 'M'), P(7, 'F'), P(8, 'M'), P(9, 'F')];
  same(lines(fr, f).slice(1), ["Elle n'a pas d'enfant.", '', 'Son père : antécédents non renseignés.', 'Sa mère : antécédents non renseignés.', 'Son grand-père paternel est enfant unique.']);
});
test('a child: neither "Madame" nor "n\'a pas d\'enfant"; under two, the age in months; an age of 0', () => {
  const born = new Date(); born.setMonth(born.getMonth() - 8, 1);
  const date = '01/' + String(born.getMonth() + 1).padStart(2, '0') + '/' + born.getFullYear();
  let s = lines(fr, family({ 1: { age: '7', civil_name: 'DUPONT Marie', leucémie_diagnosis_age: '0' } }));
  same(s[0], "L'enfant DUPONT Marie (7 ans) se présente en consultation de génétique pour évaluation d'une éventuelle prédisposition familiale dans le cadre d'une leucémie diagnostiquée avant 1 an.");
  same(s.slice(1, 3), ['Elle est enfant unique.', '']);
  s = lines(fr, family({ 1: { age: '35' } }, P(20, 'M'), P(21, 'M', 20, 1, { dbirth: date, yob: String(born.getFullYear()), age: '0' }), P(22, 'F', 20, 1, { age: '0' }), P(23, 'F', 20, 1, { age: '0', status: '1' })));
  same(s[2], 'Elle a trois enfants : un fils né le ' + date + " (8 mois), une fille (moins d'un an), une fille (décédée avant 1 an).");
});
test('twins of the person; ongoing pregnancies; a person of unknown sex is not a pregnancy', () => {
  let s = lines(fr, family({ 1: { mztwin: '1' }, 2: { dztwin: '1' } }, P(20, 'F', 2, 3, { mztwin: '1' }), P(21, 'M', 2, 3), P(22, 'M'), P(23, 'U', 22, 1, { ongoing: true, comment: '12 SA' }), P(24, 'U', 2, 3, { ongoing: false }), P(25, 'F', 4, 5, { dztwin: '1' })));
  same(s.slice(1, 3), ["Elle est issue d'une fratrie de quatre enfants : une sœur jumelle monozygote, un frère ou une sœur, un frère.", "Elle n'a pas d'enfant. Grossesse en cours (12 SA)."]);
  same(s[4], "Son père : antécédents non renseignés. Il est issu d'une fratrie de deux enfants : une sœur jumelle dizygote.");
  s = lines(fr, family({}, P(20, 'F', 2, 3, { age: '30' }), P(21, 'M'), P(22, 'F', 21, 20, { age: '4' }), P(23, 'U', 21, 20, { ongoing: true }), P(24, 'U', 2, 3, { ongoing: true })));
  same(s[1], "Elle est issue d'une fratrie de deux enfants : une sœur (30 ans, une fille (4 ans), grossesse en cours). Sa mère est enceinte.");
});
test('what is not an age or a year of birth is not told; a year of diagnosis without the year of birth', () => {
  const s = lines(fr, family({ 1: { yob: '2090', age: '-64' }, 2: { age: '72 ans', cancer_prostate_diagnosis_age: '2001' }, 3: { age: '2015', cancer_sein_diagnosis_age: 'vers 50' }, 4: { ...K('je ne sais pas') } }));
  same(s[0].slice(0, 19), 'Madame se présente ');
  same(s.slice(4), ['Son père est âgé de 72 ans. Il a présenté un cancer de la prostate en 2001. Il est enfant unique.', 'Sa mère a présenté un cancer du sein vers 50 ans. Elle est enfant unique.', 'Son grand-père paternel a présenté un cancer du côlon.']);
});

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
