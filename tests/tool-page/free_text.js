// Free-text family history (js/text-family.js): relatives, half-siblings, diseases, deaths, ages.
// usage: node free_text.js <tool url>
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium, openTool } = require('./harness');
const { parseFamilyText, planFamilyText } = require(path.join(__dirname, '../../js/text-family.js'));
const { unread, children } = require(path.join(__dirname, '../../js/free-text-check.js'));
const [url] = process.argv.slice(2);
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

// ---- 1. Without a browser: the text, the plan on the default family (index, father, mother).
function language(code) {
  const c = {};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, `../../lang/lang.${code}.js`), 'utf8') + ';this.L = lang; this.K = onco_full(); this.D = myData;', c);
  return c;
}
const fr = language('fr'), eng = language('eng');
function plan(text, l = fr, rows = l.D) { return planFamilyText(rows, parseFamilyText(text), { L: l.L, cancerKeys: l.K, year: 2026, today: new Date('2026-11-11T10:00:00') }); }
// "+Sœur: cancer sein (45 ans), décédé(e) / ~Mère: …" ; unhandled after " ! "
function summary(p) {
  const lines = p.lines.map(l => (l.isNew ? '+' : '~') + l.name + (l.details.length ? ': ' + l.details.join(', ') : '')).join(' / ');
  return lines + (p.unhandled.length ? ' ! ' + p.unhandled.map(u => u.text + ' [' + u.reason + ']').join(' | ') : '');
}
const row = (p, name) => p.rows.find(r => r.Name === name);

const units = [];
const unit = (name, fn) => units.push({ name, fn });
const short = (text) => { const t = text.replace(/\s+/g, ' ').trim(); return t.length > 110 ? t.slice(0, 107) + '…' : t; };
const same = (text, expected, l) => unit(short(text), () => { const s = summary(plan(text, l)); expect(s === expected, '\n       got      ' + s + '\n       expected ' + expected); });

// relatives
same('il a 3 frères et soeurs', '+Frère/sœur / +Frère/sœur2 / +Frère/sœur3');
same('Elle a deux frères et une sœur. Elle a 3 enfants dont 2 filles.', '+Frère / +Frère2 / +Sœur / +Conjoint(e) / +Fille / +Fille2 / +Enfant');
same('Elle a un grand frère et une petite sœur.', '+Frère / +Sœur');
same('Son père a 2 frères et une sœur, sa mère a trois sœurs.',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat / +Oncle pat2 / +Tante pat / +Grand-Père mat / +Grand-Mère mat / +Tante mat / +Tante mat2 / +Tante mat3');
same('côté paternel : 2 oncles. Côté maternel, une tante.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat / +Oncle pat2 / +Grand-Père mat / +Grand-Mère mat / +Tante mat');
same('fils unique, pas d\'enfant', '');
// the header of a form (invented names): the index case's identity, then a disease written right after
same('Nom : MARVELIN  \t\tPrénom :   Lucas   \t\tDDN :   07/07/1978\tSexe    masculin carcinome rénal à cellules claires de grade III de 33 mm de stade pT1a R0',
  '~Consultant(e): homme, MARVELIN Lucas, né(e) le 07/07/1978 (48 ans), cancer rein, carcinome rénal à cellules claires de grade III de 33 mm de stade pT1a R0');
same('Nom : MARVELIN\nPrénom : Lucie\nDDN : 07/07/1978\nSexe : F\nCommentaire : cancer du sein à 41 ans\nMère : cancer ovaire 60 ans',
  '~Consultant(e): MARVELIN Lucie, né(e) le 07/07/1978 (48 ans), cancer sein (41 ans) / ~Mère: cancer ovaire (60 ans)');
same('Nom de naissance : MARVELIN\tNom usuel : DURANT\tPrénom : Lucie\tNé(e) le : 7/7/1978\tSexe : Féminin\nCancer du sein en 2019',
  '~Consultant(e): DURANT Lucie, né(e) le 07/07/1978 (48 ans), cancer sein (41 ans)');
same('Nom et prénom : MARVELIN Lucas\nDate de naissance : 3 mars 1960', '~Consultant(e): MARVELIN Lucas, né(e) le 03/03/1960 (66 ans)');
same('Nom : MARVELIN Prénom : Lucas DDN : 31/02/1978 Sexe : M', '~Consultant(e): homme, MARVELIN Lucas ! DDN : 31/02/1978 [date]');
same('Nom : MARVELIN Prénom : Lucie DDN : 07/07/1978\nAntécédents familiaux : cancer du sein',
  '~Consultant(e): MARVELIN Lucie, né(e) le 07/07/1978 (48 ans) ! Antécédents familiaux : cancer du sein [orphan]');
same('Mère\nNom : MARVELIN Prénom : Lucie DDN : 07/07/1948\nCancer du sein', ' ! Cancer du sein [orphan]');   // the form of a relative: not the index case's
same('Elle a eu un carcinome rénal à cellules claires à 45 ans.', '~Consultant(e): cancer rein (45 ans)');
unit('a form header applied twice (D4): nothing more', () => {
  const t = 'Nom : MARVELIN Prénom : Lucas DDN : 07/07/1978 Sexe : M carcinome rénal à cellules claires à 45 ans, grade III, pT1a';
  const a = plan(t), b = plan(t, fr, a.rows);
  expect(a.rows[0].comment === 'carcinome rénal à cellules claires à 45 ans, grade III, pT1a' && a.rows[0].Age1 === '45', JSON.stringify(a.rows[0]));
  expect(JSON.stringify(a.rows) === JSON.stringify(b.rows) && !b.lines.length, summary(b));
});
// notes of a consultation: a cousin and her mother, children by their ages, "n fois", an age said before the cancer
same('Cousine germaine maternelle à 47 ans néo sein BRC1, la mère de sa cousine 3 fois néo du sein',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein, cancer sein2, cancer sein / +Conjoint(e) de Tante mat / +Cousine: cancer sein (47 ans), BRCA1');
same('Cousin germain, cancer de la prostate à 50 ans, le père de son cousin (côté paternel) cancer du côlon à 70 ans',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer colon (70 ans) / +Conjoint(e) d\'Oncle pat / +Cousin: cancer prostate (50 ans)');
same('Cousine germaine à 47 ans néo sein, la mère de sa cousine 3 fois néo du sein', ' ! Cousine germaine à 47 ans néo sein, [side] | la mère de sa cousine 3 fois néo du sein [side]');   // no side said: listed (D2)
same('S\'inquiète pour ses enfants de 29 et 33 ans.', '+Conjoint(e) / +Enfant: 29 ans / +Enfant2: 33 ans');
same('Elle a 2 enfants. Ses enfants de 29 et 33 ans vont bien.', '+Conjoint(e) / +Enfant: 29 ans / +Enfant2: 33 ans');   // counted once
same('Sa sœur a des filles de 3 et 5 ans.', '+Sœur / +Conjoint(e) de Sœur / +Nièce: 3 ans / +Nièce2: 5 ans');
same('Sa mère a eu 2 fois un cancer du sein.', '~Mère: cancer sein, cancer sein2');
same('Sa mère, à 50 ans, cancer du sein, décédée à 60 ans', '~Mère: cancer sein (50 ans), décédé(e) (60 ans)');
same('Cancer de la prostate à 64 ans chez le patient', '~Consultant(e): homme, cancer prostate (64 ans)');
same('Antécédent personnel : cancer de la prostate à 64 ans', '~Consultant(e): homme, cancer prostate (64 ans)');   // the default family's index is a woman
unit('the cousin and her mother applied twice (D4): no one added, no disease twice', () => {
  const t = fs.readFileSync(path.join(__dirname, 'free-text-corpus/81-atcd-cousine-maternelle.txt'), 'utf8');
  const a = plan(t), b = plan(t, fr, a.rows);
  expect(b.rows.length === a.rows.length + 2, a.rows.length + ' then ' + b.rows.length + ': ' + summary(b));   // the two children, counted: added again
  expect(['Consultant(e)', 'Père', 'Tante mat', 'Cousine'].every(n => JSON.stringify(row(a, n)) === JSON.stringify(row(b, n))), summary(b));
});
// half-siblings
same('Il a un demi-frère paternel et 2 demi-sœurs du côté de sa mère.',
  '+Autre conjointe du père / +Demi-frère pat / +Autre conjoint de la mère / +Demi-sœur mat / +Demi-sœur mat2');
same('Son père a 2 autres enfants d\'une autre union.', '+Autre conjointe du père / +Demi-frère/sœur pat / +Demi-frère/sœur pat2');
same('Un demi-frère.', ' ! Un demi-frère [side]');
unit('half-siblings share the father, not the mother; one new partner for all', () => {
  const p = plan('Il a 2 demi-frères paternels.');
  const a = row(p, 'Demi-frère pat'), b = row(p, 'Demi-frère pat2'), partner = row(p, 'Autre conjointe du père');
  expect(a.FathID === '2' && b.FathID === '2' && a.MothID === partner.IndivID && b.MothID === partner.IndivID && partner.Sex === 'F', JSON.stringify([a, b, partner]));
});
// diseases, deaths, ages
same('Elle a 2 sœurs dont une décédée d\'un cancer du sein à 45 ans. Sa mère a eu un cancer de l\'ovaire à 52 ans, elle est décédée à 60 ans.',
  '+Sœur: cancer sein (45 ans), décédé(e) (45 ans) / +Sœur2 / ~Mère: cancer ovaire (52 ans), décédé(e) (60 ans)');
same('Père : K prostate (65), DCD 72 ans. Mère : cancer du sein bilatéral à 40 et 55 ans.',
  '~Père: cancer prostate (65 ans), décédé(e) (72 ans) / ~Mère: cancer sein (40 ans), cancer sein2 (55 ans)');
same('Cancer du sein chez sa mère à 48 ans. Son frère, 40 ans, a eu un mélanome à 35 ans.', '+Frère: mélanome (35 ans), 40 ans / ~Mère: cancer sein (48 ans)');
same('Côté maternel : grand-père DCD d\'un infarctus à 60 ans, une tante atteinte d\'un cancer de l\'endomètre à 50 ans.',
  '+Grand-Père mat: infarctus (60 ans), décédé(e) (60 ans) / +Grand-Mère mat / +Tante mat: cancer utérus (50 ans)');
same('Sa tante maternelle a un diabète de type 2 et un cancer du col de l\'utérus.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: diabète de type 2, cancer du col de l\'utérus');
same('Sa mère n\'a pas eu de cancer. Pas de cancer dans la famille. Son père est en bonne santé, 70 ans.', '~Père: 70 ans');
same('Il a 45 ans. Ses grands-parents paternels sont décédés. Sa grand-mère a eu un cancer du pancréas.',
  '+Grand-Père pat: décédé(e) / +Grand-Mère pat: cancer pancréas, décédé(e) / ~Consultant(e): 45 ans');
// nephews, cousins, grandchildren through a named relative
same('Son petit frère a 3 enfants, dont un fils atteint de leucémie.', '+Frère / +Conjoint(e) de Frère / +Neveu: leucémie / +Neveu/nièce / +Neveu/nièce2');
same('Sa tante paternelle a une fille, décédée d\'un sarcome à 20 ans.', '+Grand-Père pat / +Grand-Mère pat / +Tante pat / +Conjoint(e) de Tante pat / +Cousine: sarcome (20 ans), décédé(e) (20 ans)');
// enumerations, a long anamnesis
same('Elle a 2 enfants, un fils de 15 ans et une fille de 12 ans.', '+Conjoint(e) / +Fils: 15 ans / +Fille: 12 ans');
same('Il a 3 frères et sœurs : 2 frères et une sœur.', '+Frère / +Frère2 / +Sœur');
same('Madame X, 42 ans, consulte pour un cancer du sein diagnostiqué à 38 ans. Elle a un frère de 45 ans en bonne santé et une sœur décédée d\'un cancer de l\'ovaire à 41 ans. '
   + 'Elle a également un demi-frère paternel. Sa mère, 68 ans, a été traitée pour un cancer du sein à 55 ans. Son père est décédé à 70 ans d\'un infarctus. '
   + 'Côté maternel, la grand-mère est décédée d\'un cancer du sein à 60 ans ; une tante maternelle a eu un cancer du pancréas à 58 ans. Pas d\'autre antécédent.',
  '+Frère: 45 ans / +Sœur: cancer ovaire (41 ans), décédé(e) (41 ans) / +Autre conjointe du père / +Demi-frère pat / +Grand-Père mat / +Grand-Mère mat: cancer sein (60 ans), décédé(e) (60 ans) / '
  + '+Tante mat: cancer pancréas (58 ans) / ~Consultant(e): cancer sein (38 ans), 42 ans / ~Mère: cancer sein (55 ans), 68 ans / ~Père: infarctus (70 ans), décédé(e) (70 ans)');
// what is left to the user
same('Un oncle a eu un cancer du poumon. Sa cousine a eu une leucémie. Antécédent de cancer du pancréas.',
  ' ! Un oncle a eu un cancer du poumon [side] | Sa cousine a eu une leucémie [relative] | Antécédent de cancer du pancréas [orphan]');
// English
same('She has two brothers and a sister. Her mother had breast cancer at 45 and died at 60. Her father\'s brother had colon cancer at age 50.',
  '+Brother / +Brother2 / +Sister / +GrandFather pat / +GrandMother pat / +Uncle pat: colon cancer (50 y) / ~Mother: breast cancer (45 y), deceased (60 y)', eng);
same('He has a paternal half-brother. His maternal grandmother died of ovarian cancer.',
  '~Consultand: male / +Father\'s other partner / +Half-brother pat / +GrandFather mat / +GrandMother mat: ovarian cancer, deceased', eng);
// the table
unit('table: disease columns, death, age and year of birth', () => {
  const p = plan('Sa mère a eu un cancer du sein à 45 ans et un cancer de l\'ovaire à 50 ans, décédée à 60 ans. Il a 40 ans.');
  const m = row(p, 'Mère'), i = row(p, 'Consultant(e)');
  expect(m.Disease1 === 'cancer_sein' && m.Age1 === '45' && m.Disease2 === 'cancer_ovaire' && m.Age2 === '50' && m.Deceased === '1' && m.Age === '60', JSON.stringify(m));
  expect(i.Age === '40' && i.Yob === '1986', JSON.stringify(i));
});
unit('English page: English cancer keys', () => {
  const m = row(plan('Her mother had breast cancer.', eng), 'Mother');
  expect(m.Disease1 === 'breast_cancer', JSON.stringify(m));
});
unit('a fourth disease goes to the comment', () => {
  const m = row(plan('Sa mère a eu un cancer du sein, un cancer du côlon, un mélanome et un cancer du rein.'), 'Mère');
  expect(m.Disease3 === 'mélanome' && /cancer du rein/.test(m.comment || ''), JSON.stringify(m));
});
unit('the same text twice: "son frère" is the brother already in the table, no disease twice', () => {
  const once = plan('Son frère a eu un cancer du côlon à 50 ans.');
  const twice = plan('Son frère a eu un cancer du côlon à 50 ans.', fr, once.rows);
  expect(twice.rows.length === once.rows.length, 'rows ' + once.rows.length + ' -> ' + twice.rows.length);
  expect(row(twice, 'Frère').Disease2 === '', JSON.stringify(row(twice, 'Frère')));
});
unit('existing half-brother and uncle are reused', () => {
  const first = plan('Il a un demi-frère paternel. Son père a un frère.');
  const p = plan('Son demi-frère paternel a eu un cancer du rein. Son oncle paternel est décédé.', fr, first.rows);
  expect(p.rows.length === first.rows.length, 'rows ' + first.rows.length + ' -> ' + p.rows.length);
  expect(row(p, 'Demi-frère pat').Disease1 === 'cancer_rein' && row(p, 'Oncle pat').Deceased === '1', summary(p));
});

// a letter pasted from a PDF (fixtures/courrier-oncogenetique.txt, invented identity): lines cut
// in the middle of a sentence, "Il est décédé." after "son père…", "pour l'un… pour l'autre…",
// "deux mélanomes, le premier… le second en 2022"
const COURRIER = fs.readFileSync(path.join(__dirname, 'fixtures/courrier-oncogenetique.txt'), 'utf8');
same(COURRIER, '~Consultant(e): DUPONT Marie, né(e) le 21/11/1960 (65 ans), mélanome (56 ans), mélanome (62 ans), carcinome basocellulaire de l\'épaule / '
  + '+Frère: cancer colon (45 ans) / +Grand-Père pat / +Grand-Mère pat: cancer estomac, décédé(e) (49 ans) / +Oncle pat: cancer estomac, décédé(e) / '
  + '+Oncle pat2: cancer pancréas, décédé(e) / ~Père: lymphome, décédé(e) / ~Mère: cancer colon, tumeur cérébrale');
unit('the letter gives exactly the family of fixtures/courrier-oncogenetique.json', () => {
  const want = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/courrier-oncogenetique.json'), 'utf8'));
  const got = plan(COURRIER).rows;
  const clean = (rows) => rows.map(r => JSON.stringify(Object.keys(r).sort().filter(k => r[k] !== '' && r[k] != null).map(k => [k, String(r[k])])));
  const a = clean(got), b = clean(want);
  const diff = a.filter((x, i) => x !== b[i]).map((x, i) => x + '\n         want ' + b[a.indexOf(x)]);
  expect(a.length === b.length && !diff.length, '\n         ' + (a.length !== b.length ? a.length + ' rows for ' + b.length : diff.join('\n         ')));
});
unit('the same letter copied double spaced (a blank line after each line) gives the same family', () => {
  const spaced = fs.readFileSync(path.join(__dirname, 'fixtures/courrier-oncogenetique-interligne.txt'), 'utf8');
  expect(summary(plan(spaced)) === summary(plan(COURRIER)), '\n         ' + summary(plan(spaced)));
});
same('Père : cancer du côlon\n\nmère : cancer du sein', '~Père: cancer colon / ~Mère: cancer sein');
same('Son frère a eu un\ncancer du côlon à 50 ans.', '+Frère: cancer colon (50 ans)');
same('Père : cancer du côlon\nMère : cancer du sein', '~Père: cancer colon / ~Mère: cancer sein');
same('Madame X. Son père a eu un lymphome. Il est décédé.', '~Père: lymphome, décédé(e)');
// "Monsieur" on the default family (index a woman): the index becomes a man, said in the preview
same('Monsieur Y. Son père a eu un cancer du côlon. Il est décédé à 70 ans.', '~Consultant(e): homme / ~Père: cancer colon, décédé(e) (70 ans)');
same('Deux de ses oncles paternels ont eu pour l’un un cancer de l’estomac et pour l’autre un cancer du pancréas, également décédés.',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer estomac, décédé(e) / +Oncle pat2: cancer pancréas, décédé(e)');
same('Il a deux frères, l\'un a eu un mélanome, l\'autre un cancer du rein.', '+Frère: mélanome / +Frère2: cancer rein');
same('Elle a eu deux cancers du sein à 40 et 55 ans.', '~Consultant(e): cancer sein (40 ans), cancer sein2 (55 ans)');
same('Elle a 60 ans. Elle a eu deux mélanomes, le premier en 2016 à l\'âge de 50 ans et le second en 2022.', '~Consultant(e): mélanome (50 ans), mélanome (56 ans), 60 ans');
same('Elle a 50 ans. Elle a eu un cancer du sein en 2016.', '~Consultant(e): cancer sein (40 ans), 50 ans');
same('Sa mère a eu deux mélanomes.', '~Mère: mélanome, mélanome');
same('Her father had two melanomas, the first at 50 and the second at 61.', '~Father: melanoma (50 y), melanoma (61 y)', eng);
// a telegraphic family history, one relative per line (fixtures/histoire-familiale-telegraphique.txt,
// invented names): "Fratrie de N :" is the sibship of the relative the line is about, "Mère" in a
// grandparent's line is his or her mother, a year of birth and a bracket for each sister
const TELEGRAPHIC = fs.readFileSync(path.join(__dirname, 'fixtures/histoire-familiale-telegraphique.txt'), 'utf8');
same(TELEGRAPHIC, '~Consultant(e): MORO Lina / +Grand-Père pat: décédé(e) (41 ans) / +Grand-Mère pat: né(e) en 1935 / '
  + '+Tante pat: cancer sein (50 ans), né(e) en 1968 / +Tante pat2: né(e) en 1956 / +Tante pat3: né(e) en 1963 / '
  + '+Conjoint(e) de Tante pat / +Cousin(e) / +Cousin(e)2 / +Conjoint(e) de Tante pat2 / +Cousin / +Conjoint(e) de Tante pat3 / +Cousin2 / '
  + '+Autre conjoint(e) de Grand-Mère pat / +Demi-tante pat: né(e) en 1976 / +Conjoint(e) de Demi-tante pat / +Cousine / '
  + '+Grand-Père mat: décédé(e) (92 ans) / +Grand-Mère mat: cancer sein (75 ans), cancer sein2 (75 ans), décédé(e) (78 ans) / '
  + '+Tante mat: cancer sein (46 ans), né(e) en 1969 / +Arrière-grand-père mat / +Arrière-grand-mère mat: cancer gynécologique (40 ans), décédé(e) (40 ans) en 1950 / '
  + '+Grand-oncle mat: 80 ans / +Grand-oncle mat2: 80 ans / +Arrière-grand-père mat2 / +Arrière-grand-mère mat2 / +Grand-oncle mat3: décédé(e) / +Grand-oncle mat4: décédé(e) / '
  + '+Grand-tante mat: cancer sein (60 ans), cancer sein2 (85 ans) / +Grand-tante mat2: cancer de la vessie / +Frère: né(e) en 2001 / '
  + '+Sœur: cancer sein (24 ans), MORO Zoé / ~Père: né(e) en 1972 / ~Mère: thyroïdectomie, né(e) en 1966');
unit('telegraphic history: the cousins are the children of the right aunt, the great-grandmother is the grandfather\'s mother', () => {
  const p = plan(TELEGRAPHIC), r = (n) => row(p, n), id = (n) => r(n).IndivID;
  expect(r('Cousin(e)').MothID === id('Tante pat') && r('Cousin').MothID === id('Tante pat2') && r('Cousin2').MothID === id('Tante pat3') && r('Cousine').MothID === id('Demi-tante pat'), 'cousins');
  expect(r('Demi-tante pat').MothID === id('Grand-Mère pat') && r('Demi-tante pat').FathID !== id('Grand-Père pat'), 'half-aunt');
  expect(r('Grand-Père mat').MothID === id('Arrière-grand-mère mat') && r('Grand-oncle mat').MothID === id('Arrière-grand-mère mat') && r('Grand-tante mat').MothID === r('Grand-Mère mat').MothID, 'great-uncles');
  expect(r('Père').Yob === '1972' && r('Tante pat2').Yob === '1956' && r('Arrière-grand-mère mat').Yob === '1910' && r('Sœur').civil_name === 'MORO Zoé', 'years, name');
});
same('Père né en 1970. Fratrie de 3 : 2 sœurs.', '+Grand-Père pat / +Grand-Mère pat / +Tante pat / +Tante pat2 / ~Père: né(e) en 1970');
same('GPM décédé à 90 ans. Fratrie de 2 : 1 frère. Mère décédée vers 40 ans d\'un cancer de l\'ovaire.',
  '+Grand-Père mat: décédé(e) (90 ans) / +Grand-Mère mat / +Arrière-grand-père mat / +Arrière-grand-mère mat: cancer ovaire (40 ans), décédé(e) (40 ans) / +Grand-oncle mat');
same('Père : cancer du côlon. Mère : cancer du sein.', '~Père: cancer colon / ~Mère: cancer sein');
same('Elle a 2 sœurs nées en 1980 (1 fils) et 1985 (pas d\'enfant).', '+Sœur: né(e) en 1980 / +Sœur2: né(e) en 1985 / +Conjoint(e) de Sœur / +Neveu');
same('Il a un frère (2 enfants).', '+Frère / +Conjoint(e) de Frère / +Neveu/nièce / +Neveu/nièce2');
same('D\'une deuxième union maternelle : une sœur née en 1990.', '+Autre conjoint de la mère / +Demi-sœur mat: né(e) en 1990');
same('Sa tante maternelle a eu un cancer du sein à 60 et 85 ans.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein (60 ans), cancer sein2 (85 ans)');

// the index case's identity: "Nom Prénom" (surname in capitals first), date of birth, age today
same('Monsieur Jean MARTIN, né le 3 mars 1955, consulte.', '~Consultant(e): homme, MARTIN Jean, né(e) le 03/03/1955 (71 ans)');
same('Madame LE GALL Anne-Sophie, née le 1er janvier 1980.', '~Consultant(e): LE GALL Anne-Sophie, né(e) le 01/01/1980 (46 ans)');
same('Je vois Madame DUPONT Marie (née le 21.11.1960) pour un cancer du sein à 50 ans.', '~Consultant(e): DUPONT Marie, né(e) le 21/11/1960 (65 ans), cancer sein (50 ans)');
same('Mme DURAND, 42 ans, consulte.', '~Consultant(e): DURAND, 42 ans');
same('Madame Martin consulte pour un cancer du sein.', '~Consultant(e): cancer sein');
same('Son père, Monsieur DUPONT Jean, est décédé.', '~Père: DUPONT Jean, décédé(e)');
same('Mrs Jane SMITH, born on 02/05/1970, has a brother.', '~Consultand: SMITH Jane, born 02/05/1970 (56 y) / +Brother ! born on 02/05/1970 [dateOrder]', eng);
unit('identity: a "Nom Prénom" or a date of birth already in the table is kept', () => {
  const rows = JSON.parse(JSON.stringify(fr.D));
  Object.assign(rows[0], { civil_name: 'DUPONT Marie-Claire', dbirth: '01/02/1961', Yob: '1961', Age: '65' });
  const i = row(plan('Madame DUPONT Marie, née le 21/11/1960.', fr, rows), 'Consultant(e)');
  expect(i.civil_name === 'DUPONT Marie-Claire' && i.dbirth === '01/02/1961' && i.Yob === '1961', JSON.stringify(i));
});
// twins: the Option column, zygosity unknown unless it is said or they are of two sexes; identical twins have the same sex
same('Elle a une sœur jumelle.', '+Sœur: jumeau/jumelle de zygotie inconnue / ~Consultant(e): jumeau/jumelle de zygotie inconnue');
same('Elle a une sœur jumelle monozygote, décédée à 40 ans.', '+Sœur: décédé(e) (40 ans), jumeau/jumelle monozygote / ~Consultant(e): jumeau/jumelle monozygote');
same('Elle a une sœur jumelle, de vraies jumelles.', '+Sœur: jumeau/jumelle monozygote / ~Consultant(e): jumeau/jumelle monozygote');
same('Sa sœur a une jumelle.', '+Sœur: jumeau/jumelle de zygotie inconnue / +Sœur2: jumeau/jumelle de zygotie inconnue');
same('Elle et sa sœur sont jumelles.', '+Sœur: jumeau/jumelle de zygotie inconnue / ~Consultant(e): jumeau/jumelle de zygotie inconnue');
same('Elle est jumelle.', '+Frère/sœur: jumeau/jumelle de zygotie inconnue / ~Consultant(e): jumeau/jumelle de zygotie inconnue');
same('Elle a deux frères jumeaux et une sœur.', '+Frère: jumeau/jumelle de zygotie inconnue / +Frère2: jumeau/jumelle de zygotie inconnue / +Sœur');
same('Il a deux frères, de vrais jumeaux.', '+Frère: jumeau/jumelle monozygote / +Frère2: jumeau/jumelle monozygote');
same('Elle a des jumeaux de 5 ans.', '+Conjoint(e) / +Enfant: 5 ans, jumeau/jumelle de zygotie inconnue / +Enfant2: 5 ans, jumeau/jumelle de zygotie inconnue');
same('Ses deux fils sont jumeaux monozygotes.', '+Conjoint(e) / +Fils: jumeau/jumelle monozygote / +Fils2: jumeau/jumelle monozygote');
same('Elle a un fils et une fille jumeaux.', '+Conjoint(e) / +Fils: jumeau/jumelle dizygote / +Fille: jumeau/jumelle dizygote');
same('Son père a un frère jumeau.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: jumeau/jumelle de zygotie inconnue / ~Père: jumeau/jumelle de zygotie inconnue');
same('Elle a un frère jumeau monozygote.', '+Frère: jumeau/jumelle dizygote / ~Consultant(e): jumeau/jumelle dizygote ! Frère : jumeau/jumelle monozygote [sex]');
same('She has an identical twin sister.', '+Sister: identical twin / ~Consultand: identical twin', eng);
same('She has twin daughters.', '+Partner / +Daughter: twin of unknown zygosity / +Daughter2: twin of unknown zygosity', eng);
unit('twins: "Jum?" / "JumMZ" in the Option column', () => {
  const p = plan('Elle a une sœur jumelle. Elle a deux fils, de vrais jumeaux.');
  expect(row(p, 'Consultant(e)').Option === 'Jum?' && row(p, 'Sœur').Option === 'Jum?' && row(p, 'Fils').Option === 'JumMZ' && row(p, 'Fils2').Option === 'JumMZ',
    JSON.stringify(p.rows.map(r => [r.Name, r.Option])));
});

// sibship: "fratrie de N" counts the person; the brothers and sisters named next are taken from it
same('Il est issu d\'une fratrie de quatre enfants.', '+Frère/sœur / +Frère/sœur2 / +Frère/sœur3');
same('Fratrie de 4 : 2 sœurs.', '+Sœur / +Sœur2 / +Frère/sœur');
same('Elle est la cadette d\'une fratrie de 3 : un frère et une sœur décédée à 50 ans.', '+Frère / +Sœur: décédé(e) (50 ans)');
same('Sa mère est issue d\'une fratrie de 3 : deux frères.', '+Grand-Père mat / +Grand-Mère mat / +Oncle mat / +Oncle mat2');
same('Son père est issu d\'une fratrie de 5 enfants dont 2 sœurs.', '+Grand-Père pat / +Grand-Mère pat / +Tante pat / +Tante pat2 / +Oncle/tante pat / +Oncle/tante pat2');
same('Fratrie de 3 : 2 sœurs dont une décédée d\'un cancer du sein.', '+Sœur: cancer sein, décédé(e) / +Sœur2');
same('She is one of three children: a brother and a sister.', '+Brother / +Sister', eng);
// genetic results: in the comment
same('Sa sœur est porteuse d\'une mutation BRCA1. Pas de mutation BRCA2 chez sa mère.', '+Sœur: BRCA1+ / ~Mère: BRCA2-');
same('Son frère est PALB2+, sa sœur MLH1 négative.', '+Frère: PALB2+ / +Sœur: MLH1-');
same('Recherche de mutation BRCA chez sa mère.', '');
same('Her sister is a BRCA2 mutation carrier. Her mother had breast cancer.', '+Sister: BRCA2+ / ~Mother: breast cancer', eng);
// a relative's date of birth; a negation after "présente"
same('Son frère, né le 14/03/1960, a un diabète.', '+Frère: diabète, né(e) le 14/03/1960 (66 ans)');
same('Monsieur ne présente pas de pathologie cancéreuse. Il a une fille.', '~Consultant(e): homme / +Conjoint(e) / +Fille');
unit('index sex: "Madame" on a male index; not changed when the index already has a child', () => {
  const m = JSON.parse(JSON.stringify(fr.D)); m[0].Sex = 'M';
  const p = plan('Madame X a deux fils.', fr, m);
  expect(row(p, 'Consultant(e)').Sex === 'F' && row(p, 'Conjoint(e)').Sex === 'M' && row(p, 'Fils').MothID === '1', JSON.stringify(p.rows));
  const c = JSON.parse(JSON.stringify(fr.D));
  c.push({ FamID: '1', Name: 'Conjoint', IndivID: '4', FathID: '0', MothID: '0', Sex: 'M' }, { FamID: '1', Name: 'Fils', IndivID: '5', FathID: '4', MothID: '1', Sex: 'M' });
  const q = plan('Monsieur X.', fr, c);
  expect(row(q, 'Consultant(e)').Sex === 'F' && !q.lines.length, JSON.stringify(q.lines));
});
// fixtures/courrier-fratrie.txt: "fratrie de quatre enfants", the niece in brackets, lines cut before a bracket
const FRATRIE = fs.readFileSync(path.join(__dirname, 'fixtures/courrier-fratrie.txt'), 'utf8');
same(FRATRIE, '~Consultant(e): homme / +Sœur: cancer sein, décédé(e) / +Frère: né(e) le 14/05/1962, 64 ans / +Sœur2 / +Conjoint(e) de Sœur / +Nièce: BRCA2+ / '
  + '+Conjoint(e) / +Fille: né(e) en 2005, 21 ans / +Fille2: né(e) en 1995, 31 ans / +Fils: né(e) en 1998, 28 ans / ~Père: cancer poumon / ~Mère: polypes');
unit('courrier-fratrie: a man with 3 siblings, a niece BRCA2+ daughter of the deceased sister, 3 children', () => {
  const p = plan(FRATRIE), r = (n) => row(p, n);
  expect(r('Consultant(e)').Sex === 'M' && r('Conjoint(e)').Sex === 'F', 'sex ' + JSON.stringify([r('Consultant(e)'), r('Conjoint(e)')]));
  expect(['Sœur', 'Frère', 'Sœur2'].every(n => r(n).FathID === '2' && r(n).MothID === '3') && p.rows.length === 12, 'siblings ' + JSON.stringify(p.rows.map(x => x.Name)));
  expect(r('Sœur').Deceased === '1' && r('Sœur').Disease1 === 'cancer_sein', 'sister ' + JSON.stringify(r('Sœur')));
  expect(r('Nièce').MothID === r('Sœur').IndivID && r('Nièce').comment === 'BRCA2+', 'niece ' + JSON.stringify(r('Nièce')));
  expect(r('Frère').dbirth === '14/05/1962' && r('Frère').Yob === '1962' && r('Frère').Age === '64', 'brother ' + JSON.stringify(r('Frère')));
  expect(['Fille', 'Fille2', 'Fils'].every(n => r(n).FathID === '1') && r('Fille').Yob === '2005' && r('Fils').Age === '28', 'children');
  expect(row(p, 'Père').Disease1 === 'cancer_poumon' && row(p, 'Mère').Disease1 === 'polypes' && !p.unhandled.length, 'parents');
});

// a group listed after ":" — "2 frères : 1 décédé…, 1 frère…"; the children in brackets are each one's
same('Il a 2 frères : 1 décédé à 82 ans (AVC, 2 fils) et 1 frère né en 1948 (1 fille).', '+Frère: AVC, décédé(e) (82 ans) / +Frère2: né(e) en 1948 / +Conjoint(e) de Frère / +Neveu / +Neveu2 / +Conjoint(e) de Frère2 / +Nièce');
same('Elle a 3 sœurs : une décédée à 60 ans, une née en 1950 et une vivante.', '+Sœur: décédé(e) (60 ans) / +Sœur2: né(e) en 1950 / +Sœur3');
same('Sa sœur née en 1968 (1 fille née en 1991 et 1 fils né en 1994).', '+Sœur: né(e) en 1968 / +Conjoint(e) de Sœur / +Nièce: né(e) en 1991 / +Neveu: né(e) en 1994');
// first names in a sibship; one more than counted: the index case is perhaps one of them
same('Fratrie de 3 : Claire née en 1963 et Thomas né en 1966.', '+Sœur: Claire, né(e) en 1963 / +Frère: Thomas, né(e) en 1966');
unit('"Fratrie de 2" with two names: said in what was not read', () => {
  const p = plan('Fratrie de 2 : Claire née en 1963 et Thomas né en 1966.');
  expect(p.rows.length === 5 && p.unhandled.length === 1 && p.unhandled[0].reason === 'sibship' && p.unhandled[0].text === 'Fratrie de 2', JSON.stringify(p.unhandled));
});
same('Sa sœur Lucienne, cancer du sein.', '+Sœur: cancer sein, Lucienne');
same('Son père, Cancer du côlon à 60 ans.', '~Père: cancer colon (60 ans)');
same('Mère née en 1950. Fratrie de 2 : une sœur.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat / ~Mère: né(e) en 1950');
// diseases that are not cancers, without a verb; notes in the comment; a date after a maiden name
same('Son père a eu un AVC à 70 ans. Sa mère, maladie de Parkinson, décédée à 80 ans.', '~Père: AVC (70 ans) / ~Mère: maladie de Parkinson, décédé(e) (80 ans)');
same('His brother had a stroke at 60. Her sister, Alzheimer\'s disease.', '+Brother: stroke (60 y) / +Sister: Alzheimer\'s disease', eng);
same('Son frère est décédé à 30 ans (AVP).', '+Frère: AVP, décédé(e) (30 ans)');
same('Sa mère, Mme Marthe DURAND née VIGNAL le 12/09/1944, cancer du sein.', '~Mère: cancer sein, DURAND Marthe, né(e) le 12/09/1944 (82 ans)');
same('Sa sœur a un cancer du sein à 50 ans, récidive à 2 cm de la première tumeur.', '+Sœur: cancer sein (50 ans)');
// fixtures/histoire-parents-fratries.txt (invented names and dates): both sides, sibships listed with ":", first names
const PARENTS = fs.readFileSync(path.join(__dirname, 'fixtures/histoire-parents-fratries.txt'), 'utf8');
unit('histoire-parents-fratries: every relative in the right place', () => {
  const p = plan(PARENTS), r = (n) => row(p, n), kids = (n) => p.rows.filter(x => x.FathID === r(n).IndivID || x.MothID === r(n).IndivID).map(x => x.Name);
  expect(p.rows.length === 56, 'rows ' + p.rows.length);
  // father's side: one aunt (1 daughter), two uncles (4 sons, 2 sons)
  expect(r('Père').Disease1 === 'cancer_foie' && /cirrhose alcoolique/.test(r('Père').Disease2) && /sigmoïdectomie pour inflammation, 52 ans \(1991\)/.test(r('Père').comment) && r('Père').Age === '80', 'father ' + JSON.stringify(r('Père')));
  expect(kids('Tante pat').join() === 'Cousine' && kids('Oncle pat').length === 4 && kids('Oncle pat2').length === 2, 'paternal cousins');
  expect(r('Oncle pat').Disease1 === 'AVC' && r('Oncle pat2').Yob === '1948' && r('Oncle pat2').Disease1 === 'polypes', 'paternal uncles');
  // mother: civil name, date of birth after the maiden name, three breast cancers and Alzheimer
  expect(r('Mère').civil_name === 'DURAND Marthe' && r('Mère').dbirth === '12/09/1944' && r('Mère').Deceased === '1' && r('Mère').Disease1 === 'cancer_sein' && r('Mère').Age1 === '58', 'mother ' + JSON.stringify(r('Mère')));
  // mother's side: four uncles, each his children; the great-uncle's daughter; the great-grandmother
  expect(['Oncle mat', 'Oncle mat2', 'Oncle mat3', 'Oncle mat4'].map(n => kids(n).length).join() === '3,0,1,2', 'maternal cousins ' + ['Oncle mat', 'Oncle mat2', 'Oncle mat3', 'Oncle mat4'].map(kids).join(' | '));
  expect(r('Oncle mat2').comment === 'AVP' && r('Oncle mat3').Disease2 === 'problème cardiaque' && r('Grand-Père mat').Disease1 === 'cancer_orl', 'maternal uncles');
  expect(r('Fille de Grand-oncle mat').civil_name === 'Lucienne' && r('Fille de Grand-oncle mat').Disease1 === 'cancer_sein' && r('Grand-oncle mat').FathID === r('Grand-Père mat').FathID, 'great-uncle\'s daughter');
  expect(r('Arrière-grand-mère mat2').Disease1 === 'cancer_sein' && kids('Arrière-grand-mère mat2').length === 5, 'great-grandmother');
  // the index case's sibship: three first names, children in brackets
  expect(r('Sœur').civil_name === 'Claire' && r('Sœur2').civil_name === 'Agnès' && r('Frère').civil_name === 'Thomas' && r('Frère').Sex === 'M', 'siblings');
  expect(kids('Sœur').join() === 'Nièce,Nièce2' && kids('Sœur2').join() === 'Nièce3,Neveu' && kids('Frère').join() === 'Nièce4' && r('Neveu').Yob === '1994', 'nephews and nieces');
  expect(p.unhandled.length === 1 && p.unhandled[0].reason === 'sibship', JSON.stringify(p.unhandled));
});

unit('the same text twice: the two melanomas are not added again', () => {
  const t = 'Elle a 60 ans. Elle a eu deux mélanomes, le premier à 50 ans et le second à 56 ans. Sa mère a eu deux mélanomes.';
  const once = plan(t), twice = plan(t, fr, once.rows), i = row(twice, 'Consultant(e)'), m = row(twice, 'Mère');
  expect(i.Disease1 === 'mélanome' && i.Age1 === '50' && i.Disease2 === 'mélanome' && i.Age2 === '56' && i.Disease3 === '', JSON.stringify(i));
  expect(m.Disease1 === 'mélanome' && m.Disease2 === 'mélanome' && m.Disease3 === '', JSON.stringify(m));
});

// D1: "décédé(e) d'un X à N ans", "décédé(e) à N ans d'un X": N is the age at death and at diagnosis
same('Son père est décédé d\'un cancer du côlon à 52 ans.', '~Père: cancer colon (52 ans), décédé(e) (52 ans)');
same('Sa mère est décédée à 60 ans d\'un cancer de l\'ovaire.', '~Mère: cancer ovaire (60 ans), décédé(e) (60 ans)');
same('Son père, né en 1948, est décédé en 2010 d\'un cancer du pancréas.', '~Père: cancer pancréas (62 ans), né(e) en 1948, décédé(e) (62 ans) en 2010');
same('Son frère est décédé d\'un AVC à 50 ans.', '+Frère: AVC (50 ans), décédé(e) (50 ans)');
// D4: the same text applied twice: the mother keeps one breast cancer, "une sœur" is one more sister
unit('the same text twice (D4): fields of a unique relative updated, a counted relative added', () => {
  const T = 'Elle a une sœur. Sa mère a eu un cancer du sein bilatéral à 40 et 55 ans. Son père est décédé à 70 ans d\'un cancer du poumon.';
  const p1 = plan(T), p2 = plan(T, fr, p1.rows), m = row(p2, 'Mère');
  expect(summary(p2) === '+Sœur2', summary(p2));
  expect([1, 2, 3].map(i => m['Disease' + i] + ':' + m['Age' + i]).join(' ') === 'cancer_sein:40 cancer_sein2:55 :', JSON.stringify(m));
});
// ages: "chez X à N ans", a list of ages for a group, years turned into ages
same('K du pancréas chez son père à 52 ans et chez sa GMP à 81 ans.', '+Grand-Père pat / +Grand-Mère pat: cancer pancréas (81 ans) / ~Père: cancer pancréas (52 ans)');
same('K gastrique chez 2 oncles paternels à 48 et 55 ans.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer estomac (48 ans) / +Oncle pat2: cancer estomac (55 ans)');
same('Elle a deux filles de 30 et 27 ans.', '+Conjoint(e) / +Fille: 30 ans / +Fille2: 27 ans');
same('2 tantes mat : K sein 50 et 58 ans.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein (50 ans) / +Tante mat2: cancer sein (58 ans)');
same('Sa mère, née en 1950, a eu un cancer du sein en 1998. Elle est décédée en 2015.', '~Mère: cancer sein (48 ans), né(e) en 1950, décédé(e) (65 ans) en 2015');
// abbreviations, a word cut at the end of a line, other diseases, an operation, adoption
same('Mère K sein 45a. GMM ca ovaire 62a. Oncle mat : CCR 40 ans.', '+Grand-Père mat / +Grand-Mère mat: cancer ovaire (62 ans) / +Oncle mat: cancer colon (40 ans) / ~Mère: cancer sein (45 ans)');
same('Sa mère est décédée d\'un can-\ncer de l\'ovaire.', '~Mère: cancer ovaire, décédé(e)');
same('Mère née en 1953, hypothyroïdie.', '~Mère: hypothyroïdie, né(e) en 1953');
same('Sa sœur a eu une hystérectomie à 45 ans pour fibrome.', '+Sœur: fibrome, hystérectomie (45 ans)');
same('Son frère a été adopté.', '+Frère: adopté(e)');
// who: the index case's year of birth alone, "Father: healthy, 70", "elle" after a semicolon, the father's brother
same('Née en 1979. Sa mère a eu un cancer du sein.', '~Consultant(e): né(e) en 1979 / ~Mère: cancer sein');
same('Father: healthy, 70. One brother, 40.', '+Frère: 40 ans / ~Père: 70 ans');
same('Sa sœur a eu un cancer du sein à 44 ans ; elle a deux filles.', '+Sœur: cancer sein (44 ans) / +Conjoint(e) de Sœur / +Nièce / +Nièce2');
same('Le père a une sœur décédée d\'un cancer de l\'ovaire à 56 ans et un frère en bonne santé.', '+Grand-Père pat / +Grand-Mère pat / +Tante pat: cancer ovaire (56 ans), décédé(e) (56 ans) / +Oncle pat');
// D6: an uncertain history ("aurait eu", "peut-être", "? à confirmer") is entered as certain
same('Sa mère a eu un cancer du sein ? à confirmer.', '~Mère: cancer sein');
same('Son père aurait eu un cancer du côlon vers 60 ans.', '~Père: cancer colon (60 ans)');
same('Sa tante maternelle a peut-être eu un cancer de l\'ovaire.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer ovaire');
// "; ses deux fils", ", ses deux fils": the relative the clause before was about
same('Son oncle paternel a eu un cancer de l\'estomac à 60 ans ; ses deux fils sont en bonne santé.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer estomac (60 ans) / +Conjoint(e) d\'Oncle pat / +Cousin / +Cousin2');
same('Son oncle paternel a eu un cancer de l\'estomac, ses deux fils vont bien.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer estomac / +Conjoint(e) d\'Oncle pat / +Cousin / +Cousin2');
// a table copied from the patient record: the age alone in the next column
same('Mère\tCancer du sein\t46', '~Mère: cancer sein (46 ans)');
// English abbreviations: MGM, PGF, "breast ca", "d. 75", "41, well"
same('MGM breast ca at 55. PGF prostate ca at 70, d. 75.', '+Grand-Père mat / +Grand-Mère mat: cancer sein (55 ans) / +Grand-Père pat: cancer prostate (70 ans), décédé(e) (75 ans) / +Grand-Mère pat');
same('1 sister, 41, well.', '+Sœur: 41 ans');
// typos; an operation with its qualifiers
same('Sa mere a eu un cancr du sein a 47ans. Elle a une soeure de 40 ans.', '+Sœur: 40 ans / ~Mère: cancer sein (47 ans)');
same('Sa mère a eu une annexectomie bilatérale prophylactique à 45 ans.', '~Mère: annexectomie bilatérale prophylactique (45 ans)');
// D8: a miscarriage is an FCS row (child of the person, as the tool's button), not a comment
same('Sa mère a fait deux fausses couches.', '+FCS / +FCS2');
same('Elle a eu 3 grossesses : une fausse couche, un fils de 10 ans et une fille décédée à la naissance.', '+Conjoint(e) / +Fils: 10 ans / +Fille: décédé(e) (à la naissance) / +FCS');
same('Pas de fausse couche.', '');
unit('FCS rows: children of both parents, sex unknown, option FCS, not added again', () => {
  const p = plan('Sa mère a fait deux fausses couches.'), f = row(p, 'FCS'), m = row(p, 'Mère'), d = row(p, 'Père');
  expect(f.MothID === m.IndivID && f.FathID === d.IndivID && f.Sex === 'U' && f.Option === 'FCS', JSON.stringify(f));
  expect(summary(plan('Sa mère a fait deux fausses couches.', fr, p.rows)) === '', 'applied twice');
});
// "la tante de la patiente" is not the index case; "sa fille, la tante …" one person; "Cette tante" the one named
same('Du côté maternel, la grand-mère a eu un cancer du sein à 70 ans et sa fille, la tante de la patiente, un cancer du sein à 41 ans. Cette tante a un fils atteint d\'un cancer de la prostate à 55 ans.',
  '+Grand-Père mat / +Grand-Mère mat: cancer sein (70 ans) / +Tante mat: cancer sein (41 ans) / +Conjoint(e) de Tante mat / +Cousin: cancer prostate (55 ans)');
same('La grand-mère maternelle a eu un cancer du sein à 70 ans et sa fille, la tante de la patiente, un cancer du sein à 41 ans. Cette tante a un fils.',
  '+Grand-Père mat / +Grand-Mère mat: cancer sein (70 ans) / +Tante mat: cancer sein (41 ans) / +Conjoint(e) de Tante mat / +Cousin');
same('Sa grand-mère a eu un cancer et sa fille, la tante de la patiente, un cancer du sein.', ' ! Sa grand-mère a eu un cancer [side] | la tante de la patiente, un cancer du sein [side]');
same('Son frère a eu un cancer du rein. Ce frère a deux fils.', '+Frère: cancer rein / +Conjoint(e) de Frère / +Neveu / +Neveu2');
// ages: "diagnosed at 62", "aged 30", "à environ 65 ans", "2 fils nés en 2005 et 2008" after "3 enfants :"
same('He has prostate cancer diagnosed at 62. He has one daughter aged 30.', '~Consultant(e): homme, cancer prostate (62 ans) / +Conjoint(e) / +Fille: 30 ans');   // the prostate: a man
same('Son grand-père paternel est décédé à environ 65 ans d\'un cancer du poumon.', '+Grand-Père pat: cancer poumon (65 ans), décédé(e) (65 ans) / +Grand-Mère pat');
same('3 enfants : 2 fils nés en 2005 et 2008 et 1 fille née en 2010.', '+Conjoint(e) / +Fils: né(e) en 2005 / +Fils2: né(e) en 2008 / +Fille: né(e) en 2010');
// "oncle pat. :", G2P2 (D7), a parent's new union, typos
same('oncle pat. : leucémie 30a', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: leucémie (30 ans)');
same('G2P2.', '+Conjoint(e) / +Enfant / +Enfant2');
same('G3P2. Elle a un fils de 12 ans.', '+Conjoint(e) / +Fils: 12 ans / +Enfant');
same('Sa mère s\'est remariée et a eu une fille, atteinte d\'un cancer du sein à 35 ans.', '+Autre conjoint de la mère / +Demi-sœur mat: cancer sein (35 ans)');
same('Sa mère a deux filles avec son nouveau conjoint.', '+Autre conjoint de la mère / +Demi-sœur mat / +Demi-sœur mat2');
same('Sa tantte paternelle : cancer du sien à 48 ans. Son grand pere maternel a eu un cancer du poumonn à 70 ans.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: cancer sein (48 ans) / +Grand-Père mat: cancer poumon (70 ans) / +Grand-Mère mat');
unit('G2P2 applied twice: no more children', () => { const p = plan('G2P2.'); expect(summary(plan('G2P2.', fr, p.rows)) === '', summary(plan('G2P2.', fr, p.rows))); });
// "le fils de sa sœur", "fille de son frère", "fils d'un oncle": the child, described by what follows
same('Le fils de sa sœur a eu un cancer du testicule à 25 ans. Sa nièce, fille de son frère, a une leucémie.',
  '+Sœur / +Conjoint(e) de Sœur / +Neveu: cancer du testicule (25 ans) / +Frère / +Conjoint(e) de Frère / +Nièce: leucémie');
same('La fille de son oncle paternel a eu un cancer du sein.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat / +Conjoint(e) d\'Oncle pat / +Cousine: cancer sein');
same('Le fils de son fils a une mucoviscidose.', '+Conjoint(e) / +Fils / +Conjoint(e) de Fils / +Petit-fils: mucoviscidose');
same('Son cousin germain paternel, fils d\'un oncle, a eu un cancer du côlon à 38 ans.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat / +Conjoint(e) d\'Oncle pat / +Cousin: cancer colon (38 ans)');
// ", lui du poumon à 70 ans, elle du pancréas à 75 ans": one of the couple each, not the index case
same('Ses grands-parents paternels sont décédés tous les deux d\'un cancer, lui du poumon à 70 ans, elle du pancréas à 75 ans.',
  '+Grand-Père pat: cancer poumon (70 ans), décédé(e) (70 ans) / +Grand-Mère pat: cancer pancréas (75 ans), décédé(e) (75 ans)');
same('Ses parents sont décédés, lui d\'un infarctus à 80 ans, elle d\'un cancer du sein à 78 ans.', '~Père: infarctus (80 ans), décédé(e) (80 ans) / ~Mère: cancer sein (78 ans), décédé(e) (78 ans)');
// relatives only listed, then a plural verb: each of them; ages in that order
same('Sa mère, sa tante maternelle et sa grand-mère maternelle ont eu un cancer du sein.', '+Grand-Père mat / +Grand-Mère mat: cancer sein / +Tante mat: cancer sein / ~Mère: cancer sein');
same('Son père et son oncle paternel sont décédés d\'un cancer du côlon.', '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: cancer colon, décédé(e) / ~Père: cancer colon, décédé(e)');
same('Sa mère et sa sœur ont eu un cancer du sein à 45 et 50 ans.', '+Sœur: cancer sein (50 ans) / ~Mère: cancer sein (45 ans)');
same('Sa mère a un cancer et sa sœur a un mélanome.', '+Sœur: mélanome / ~Mère: cancer');
// an age in words; a range (D9: the lower bound); "GP :", "GM :" under "Côté paternel"
same('Sa mère a eu un cancer du sein à quarante-cinq ans.', '~Mère: cancer sein (45 ans)');
same('Sa tante maternelle a eu un cancer de l\'ovaire vers 50-55 ans.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer ovaire (50 ans)');
same('Son père a eu un cancer du côlon entre 60 et 65 ans.', '~Père: cancer colon (60 ans)');
same('Côté paternel :\n- GP : DCD 80 ans, K prostate 75 ans\n- GM : DCD 85 ans', '+Grand-Père pat: cancer prostate (75 ans), décédé(e) (80 ans) / +Grand-Mère pat: décédé(e) (85 ans)');
// identity with an initial ("Madame Sophie M.", "Monsieur K.", "M. Lucas D."); a name is not a disease ("K" is not a cancer)
same('Madame Sophie M., née le 14/03/1984 (42 ans), suivie pour un cancer du sein diagnostiqué à 39 ans.', '~Consultant(e): M. Sophie, né(e) le 14/03/1984 (42 ans), cancer sein (39 ans)');
same('Monsieur K., 47 ans, atteint d\'une ataxie.', '~Consultant(e): homme, K., ataxie, 47 ans');
same('M. Lucas D., 28 ans, asymptomatique. Son père est décédé.', '~Consultant(e): homme, D. Lucas, 28 ans / ~Père: décédé(e)');
same('Madame X. Son père a eu un lymphome.', '~Père: lymphome');
// the numbers of the pedigree ("(II.2)", "(I.1)") are not text and do not end the sentence
same('Sa mère (II.2), âgée de 68 ans, a présenté un carcinome séreux de l\'ovaire à 61 ans. Le grand-père maternel (I.1) est décédé à 78 ans d\'un infarctus.',
  '+Grand-Père mat: infarctus (78 ans), décédé(e) (78 ans) / +Grand-Mère mat / ~Mère: cancer ovaire (61 ans), 68 ans');
// "La mère de celle-ci": a parent of the relative just named; listed when that cannot be placed
same('Sa mère a un cancer. La mère de celle-ci est décédée à 54 ans d\'un cancer du sein bilatéral.',
  '+Grand-Père mat / +Grand-Mère mat: cancer sein (54 ans), cancer sein2 (54 ans), décédé(e) (54 ans) / ~Mère: cancer');
same('Son père a eu un cancer. Le père de ce dernier est décédé à 80 ans.', '+Grand-Père pat: décédé(e) (80 ans) / +Grand-Mère pat / ~Père: cancer');
same('Sa sœur a un cancer. La mère de celle-ci est décédée.', '+Sœur: cancer ! La mère de celle-ci [relative]');
// texts 61-65: an age before "chez"; another union of a parent; "La tante" named again; the parent's brothers; "GM"
same('Je t\'adresse en cs M. Lucas D., 28 ans, asymptomatique, pour enquête familiale (mutation BRCA2 identifiée chez sa tante paternelle).',
  '~Consultant(e): homme, D. Lucas, 28 ans / +Grand-Père pat / +Grand-Mère pat / +Tante pat: BRCA2+');
same('Son père a eu un premier mariage avec 2 enfants (un demi-frère de 38 ans RAS et une demi-sœur de 35 ans opérée d\'un mélanome à 30 ans).',
  '+Autre conjointe du père / +Demi-frère pat: 38 ans / +Demi-sœur pat: mélanome (30 ans), 35 ans');
same('Pour enquête familiale (mutation BRCA2 identifiée chez sa tante paternelle). La tante paternelle porteuse de la mutation a 58 ans, ATCD de K sein à 49 ans.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: cancer sein (49 ans), BRCA2+, 58 ans');
same('Côté maternel : mère 56 ans RAS, 2 frères de la mère (54 et 50 ans) en bonne santé.', '+Grand-Père mat / +Grand-Mère mat / +Oncle mat: 54 ans / +Oncle mat2: 50 ans / ~Mère: 56 ans');
same('Grands-parents paternels : GP décédé à 64 ans d\'un K prostate, GM 86 ans vivante et saine.', '+Grand-Père pat: cancer prostate (64 ans), décédé(e) (64 ans) / +Grand-Mère pat: 86 ans');
// the partner's family is listed, not placed ("Son mari a un frère", "il a été élevé par sa mère biologique")
same('La mère de Claire (60 ans) est saine. Enfin, le conjoint de Claire, Julien, est issu d\'un don ; il a été élevé par sa mère biologique (59 ans) et son père légal.',
  '~Mère: 60 ans ! le conjoint [relative] | sa mère [relative] | et son père [relative]');
same('Son mari a un frère.', ' ! Son mari [relative] | un frère [relative]');
// "son neveu (fils de son frère aîné de 35 ans)": what follows the brother describes him, the nephew gets what was said of him
same('Madame Claire B. (31 ans) consulte en raison d\'une mucoviscidose diagnostiquée chez son neveu (fils de son frère aîné de 35 ans et de sa belle-sœur).',
  '~Consultant(e): B. Claire, 31 ans / +Frère: 35 ans / +Conjoint(e) de Frère / +Neveu: mucoviscidose ! de sa belle-sœur [relative]');
same('Une cousine germaine du côté paternel (fille de l\'oncle paternel) présente une déficience intellectuelle légère (âge : 9 ans).',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat / +Conjoint(e) d\'Oncle pat / +Cousine: déficience intellectuelle légère, 9 ans');
// "qui a elle-même deux filles"; "décédés à un âge avancé (85 et 89 ans)"
same('Elle a une sœur aînée de 45 ans, indemne, qui a elle-même deux filles de 18 et 16 ans sans antécédent.', '+Sœur: 45 ans / +Conjoint(e) de Sœur / +Nièce: 18 ans / +Nièce2: 16 ans');
same('Grands-parents paternels décédés à un âge avancé (85 et 89 ans) sans pathologie tumorale connue.', '+Grand-Père pat: décédé(e) (85 ans) / +Grand-Mère pat: décédé(e) (89 ans)');
// D10: an IMG row (with the sex of the foetus), the FCS of a couple once; D3: a sentence on consanguinity listed whole
same('Avant eux, le couple a eu une interruption médicale de grossesse (IMG) à 22 SA pour polymalformations (fœtus masculin) et une fausse couche spontanée précoce à 8 SA.', '+FCS / +IMG: 22 SA, polymalformations');
// D33: the term and the reason of the termination in the comment of its row; what follows is not part of it
same('Elle a eu une IMG à 22 SA pour trisomie 21 et cardiopathie, et une fausse couche.', '+Conjoint(e) / +FCS / +IMG: 22 SA, trisomie 21 et cardiopathie');
same('Elle a eu une IMG (trisomie 18) en 2019 et un fils de 3 ans.', '+Conjoint(e) / +Fils: 3 ans / +IMG: trisomie 18');
same('Mme D., 37 ans, G3P1 (1 enfant vivant, 1 IMG). Antécédents obstétricaux :\n* 2019 : IMG à 23 SA pour anencéphalie.', '~Consultant(e): D., 37 ans / +Conjoint(e) / +Enfant / +IMG: 23 SA, anencéphalie');
same('30yo F, G2P0. One TOP at 20w for fetal hydrops. Now 12w. Mother 60.', '~Consultand: 30 y / ~Mother: 60 y / +Partner / +IMG: 20 wk, fetal hydrops / +pregnancy: 12 wk', eng);
same('She had a termination of pregnancy in 2019 for spina bifida and she has one son.', '+Partner / +Son / +IMG: spina bifida', eng);
same('Elle a eu une IMG pour trisomie 21 à 22 SA.', '+Conjoint(e) / +IMG: 22 SA, trisomie 21');
same('Elle a eu une IMG (22 SA, trisomie 21).', '+Conjoint(e) / +IMG: 22 SA, trisomie 21');
same('Elle a eu 2 IMG à 14 et 20 SA pour mucoviscidose.', '+Conjoint(e) / +IMG: 14 SA, mucoviscidose / +IMG2: 20 SA, mucoviscidose');
same('Elle a eu une IMG à 22 SA+3 pour spina bifida.', '+Conjoint(e) / +IMG: 22 SA, spina bifida');
same('Elle a eu une IMG à 30 ans pour trisomie 21.', '+Conjoint(e) / +IMG: trisomie 21');   // her age then, not today's
same('She had a termination at 21 weeks and 2 sons.', '+Partner / +Son / +Son2 / +IMG: 21 wk', eng);
unit('the term and the reason of an IMG: in its comment, not the woman\'s, not written twice (D4)', () => {
  const T = 'Elle a eu une IMG à 22 SA pour hydrocéphalie.', p = plan(T), again = plan(T, fr, p.rows);
  expect(row(p, 'IMG').comment === '22 SA, hydrocéphalie' && !row(p, 'Consultant(e)').Disease1 && summary(again) === '' && JSON.stringify(again.rows) === JSON.stringify(p.rows), summary(p) + ' | ' + summary(again));
});
unit('IMG row: child of both parents, sex of the foetus, option IMG; not added again', () => {
  const T = 'Le couple a eu une IMG à 22 SA (fœtus masculin).', p = plan(T), r = row(p, 'IMG');
  expect(r.Sex === 'M' && r.Option === 'IMG' && r.FathID === row(p, 'Père').IndivID && r.MothID === row(p, 'Mère').IndivID, JSON.stringify(r));
  expect(summary(plan(T, fr, p.rows)) === '', 'applied twice');
});
same('À noter que les parents sont cousins germains (la mère du père et le père de la mère sont frère et sœur). Il a un frère.',
  '+Frère ! À noter que les parents sont cousins germains (la mère du père et le père de la mère sont frère et sœur) [relative]');
// the propositus, his first name; a first name after the age; "débutée vers 40 ans"; "hypertendu", "dysarthrie"
same('Motif : Bilan de retard psychomoteur et épilepsie chez le propositus, Léo, 5 ans.', '~Consultant(e): homme, retard psychomoteur, épilepsie, Léo, 5 ans');
same('Un petit frère de 2 ans, Mathis, est en bonne santé.', '+Frère: Mathis, 2 ans');
same('Sa mère a une ataxie débutée vers 40 ans. Son père est hypertendu. Son frère présente une dysarthrie discrète.', '+Frère: dysarthrie discrète / ~Mère: ataxie (40 ans) / ~Père: hypertension artérielle');
// texts 66-75: "GM mat", ages in notes ("54a"); "le conjoint de Mme A." and "la sœur de Mme D." are not the index case
same('Sa GM mat DCD 50a K ovaire. Son père 54a va bien.', '+Grand-Père mat / +Grand-Mère mat: cancer ovaire (50 ans), décédé(e) (50 ans) / ~Père: 54 ans');   // D17, also without the comma
same('Mme A., 26 ans. Le conjoint de Mme A. (28a) est sain.', '~Consultant(e): A., 26 ans ! Le conjoint de Mme A [relative]');
same('Mme D., 37 ans. La sœur de Mme D. (34 ans) a eu deux fausses couches et un garçon de 3 ans. Les parents de Mme D. (65 et 67 ans) vont bien.',
  '~Consultant(e): D., 37 ans / +Sœur: 34 ans / +Conjoint(e) de Sœur / +Neveu: 3 ans / ~Père: 65 ans / ~Mère: 67 ans / +FCS / +FCS2');
// D11, D12: an MFIU row (term in its comment), a Grossesse row; the obstetric history listed after the letter is the index case's, counted once
same('Elle a fait 2 fausses couches et une mort fœtale in utero à 26 SA (fœtus féminin). Elle est enceinte de 14 SA.',
  '+Conjoint(e) / +FCS / +FCS2 / +MFIU: 26 SA / +Grossesse: 14 SA');
same('Mme D., 37 ans, G3P1 (1 enfant vivant, 1 FCS).\nAntécédents obstétricaux :\n* 2019 : FCS à 9 SA.\n* 2023 : MFIU à 26 SA.',
  '~Consultant(e): D., 37 ans / +Conjoint(e) / +Enfant / +FCS / +MFIU: 26 SA');
// D13: the partner's child from an earlier union, child of the partner and of another partner
same('Conjoint : M. D., 40 ans, sain. A eu une fille d\'une première union (15 ans).',
  '+Conjoint(e) / +Autre conjoint(e) de Conjoint(e) / +Fille de Conjoint(e): 15 ans');
same('Son mari a un fils d\'un premier mariage, âgé de 12 ans.', '+Conjoint(e) / +Autre conjoint(e) de Conjoint(e) / +Fils de Conjoint(e): 12 ans');
// "est un garçon de 4 ans"; "avec X et Y"; denied consanguinity; "(d'une union de la mère)"; "(3 FCS)"
same('Le proband est un garçon de 4 ans avec severe intellectual disability et hypotonia.', '~Consultant(e): homme, severe intellectual disability, hypotonia, 4 ans');
same('Parents non-consanguins, healthy (mother 33 yo, father 35 yo).', '~Père: 35 ans / ~Mère: 33 ans');
same('Il a un demi-frère maternel de 11 ans (d\'une précédente union de la mère) qui a un autisme.',
  '+Autre conjoint de la mère / +Demi-frère mat: autisme, 11 ans');
same('Sa grand-mère maternelle a eu des fausses couches à répétition (3 FCS).', '+Grand-Père mat / +Grand-Mère mat / +FCS / +FCS2 / +FCS3');
// written by the patient: "Moi c'est…", "la même chose", "son petit garçon", "(tonton Patrick)", "papy"
same('Moi c\'est Kévin, 31 ans, j\'ai des problèmes de reins (polykystose). Mon papa (58 ans) est dialysé depuis 2 ans pour la même chose.',
  '~Consultant(e): polykystose, Kévin, 31 ans / ~Père: polykystose, 58 ans');
same('J\'ai une grande sœur Mélanie (34 ans) qui a passé une échographie et elle a aussi des kystes, et son petit garçon Léo (6 ans) n\'a pas été vérifié.',
  '+Sœur: kystes, Mélanie, 34 ans / +Conjoint(e) de Sœur / +Neveu: Léo, 6 ans');
same('Mon papa avait un frère jumeau (tonton Patrick) qui est mort dans un accident de moto à 25 ans, et une petite sœur (tata Sandrine, 52 ans).',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: Patrick, accident de moto (25 ans), décédé(e) (25 ans), jumeau/jumelle de zygotie inconnue / +Tante pat: Sandrine, 52 ans / ~Père: jumeau/jumelle de zygotie inconnue');
same('Mon papy paternel est mort des reins vers 60 ans.', '+Grand-Père pat: reins (60 ans), décédé(e) (60 ans) / +Grand-Mère pat');
// "Mlle", deafness, GJB2; "ayant chacune deux enfants"; a table squashed on one line ("F 39")
same('Cas index : Mlle Sarah L., 22 ans, surdité de perception (mutation GJB2 homozygote). Deux tantes maternelles (52 et 44 ans), ayant chacune deux enfants (3 garçons et 1 ﬁlle).',
  '~Consultant(e): L. Sarah, surdité de perception, GJB2+, 22 ans / +Grand-Père mat / +Grand-Mère mat / +Tante mat: 52 ans / +Tante mat2: 44 ans / +Conjoint(e) de Tante mat / +Cousin(e) / +Cousin(e)2 / +Conjoint(e) de Tante mat2 / +Cousin(e)3 / +Cousin(e)4');
same('Propositus (III.4) F 39 Atteinte Cancer du sein canal. inf. (36 ans) Oncle mat. (II.4) M 60 Décédé K pancréas à 57 ans Cousine mat. (III.6) F 33 Porteur sain Mutation BRCA1 identifiée',
  '+Grand-Père mat / +Grand-Mère mat / +Oncle mat: cancer pancréas (57 ans), décédé(e) (60 ans) / ~Consultant(e): cancer sein (36 ans), 39 ans ! Cousine mat F 33 Porteur sain Mutation BRCA1 identifiée [relative]');
// two columns of a PDF: "(garçon 4 ans, fille 1 an)", "M. Thomas R." after "le propositus", "depuis l'âge de", a name after a line break, "docu-\nmentée"
same('Il a 2 enfants (garçon 4 ans, fille 1 an).', '+Conjoint(e) / +Fils: 4 ans / +Fille: 1 ans');
same('Le propositus, M. Thomas R. (34 ans), présente une polypose adénomateuse atténuée. Son oncle paternel est suivi pour des polypes depuis l\'âge de 50 ans.',
  '~Consultant(e): homme, R. Thomas, polypose adénomateuse atténuée, 34 ans / +Grand-Père pat / +Grand-Mère pat / +Oncle pat: polypes (50 ans)');
same('Son père avait une sœur,\nMarie (62 ans), et un frère décédé d\'une tumeur non docu-\nmentée.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: Marie, 62 ans / +Oncle pat: tumeur non documentée, décédé(e)');
// dictated: lowercase "madame", "donc", "un de 32 ans … un autre de 25 ans", "subitement", "opérée de"
same('madame Chloé Viguier 29 ans atteinte d\'un syndrome de Marfan donc elle a deux frères un de 32 ans avec un souffle cardiaque et un autre de 25 ans son père est décédé subitement à 41 ans d\'une dissection aortique',
  '~Consultant(e): Viguier Chloé, syndrome de Marfan, 29 ans / +Frère: souffle cardiaque, 32 ans / +Frère2: 25 ans / ~Père: dissection aortique (41 ans), décédé(e) (41 ans)');
same('Sa tante paternelle a été opérée de l\'aorte à 48 ans.', '+Grand-Père pat / +Grand-Mère pat / +Tante pat: aorte (48 ans)');
// literary: "la jeune", "sa génitrice", "l'aîné de la fratrie, un garçon", "l'aïeule", ages in words
same('La jeune Éléonore, âgée de sept ans, est porteuse d\'une neurofibromatose de type 1. Sa génitrice, âgée de trente-huit printemps, présente des neurofibromes cutanés. L\'aîné de la fratrie, un garçon de dix ans, est indemne. Du côté maternel, l\'aïeule est décédée à l\'âge de cinquante-deux ans.',
  '+Frère: 10 ans / +Grand-Père mat / +Grand-Mère mat: décédé(e) (52 ans) / ~Consultant(e): neurofibromatose de type 1, Éléonore, 7 ans / ~Mère: neurofibromes cutanés, 38 ans');
// a record from the patient file: "Age: 64 | Sexe: F", "Fratrie_1", "1G (8a)", "Neoplasie: Oui"
same('Mere: Decedee | Age_deces: 51 | Cause_deces: Carcinome mammaire | Neoplasie: Oui\nFratrie_1: Sexe: F | Age: 38 | Pathologie: RAS\nEnfants_Propositus: Nombre: 2 | Detail: 1G (8a, sain), 1F (5a, saine)\nBranche_Mat: Oncle_1 (DCD 60a, K poumon)',
  '+Sœur: 38 ans / +Conjoint(e) / +Fils: 8 ans / +Fille: 5 ans / +Grand-Père mat / +Grand-Mère mat / +Oncle mat: cancer poumon (60 ans), décédé(e) (60 ans) / ~Mère: cancer sein (51 ans), décédé(e) (51 ans)');
// D102: the child expected and the sex of the fetus go to the pregnancy, never to a child already born
same('Elle est enceinte de 16 SA, fœtus féminin.', '+Conjoint(e) / +Grossesse: 16 SA, fœtus féminin');
same("Elle est enceinte d'un garçon (16 SA).", '+Conjoint(e) / +Grossesse: 16 SA, fœtus masculin');
same("Elle est enceinte de 16 SA. C'est un garçon.", '+Conjoint(e) / +Grossesse: 16 SA, fœtus masculin');
same("Sa sœur, 30 ans, est enceinte d'une fille.", '+Sœur: 30 ans / +Conjoint(e) de Sœur / +Grossesse: fœtus féminin');
same('Elle a deux filles et attend un garçon.', '+Conjoint(e) / +Fille / +Fille2 / +Grossesse: fœtus masculin');
same('Elle est enceinte de 16 SA de jumelles.', '+Conjoint(e) / +Grossesse: 16 SA, fœtus féminin / +Grossesse2: 16 SA, fœtus féminin');
same('Elle est enceinte de 22 SA, fœtus masculin avec agénésie rénale bilatérale.', '+Conjoint(e) / +Grossesse: 22 SA, fœtus masculin, agénésie rénale bilatérale');
same('Elle est enceinte de 16 SA, une fille de 3 ans.', '+Conjoint(e) / +Fille: 3 ans / +Grossesse: 16 SA');
same('Elle est enceinte de 16 SA, probablement une fille.', '+Conjoint(e) / +Grossesse: 16 SA ! probablement une fille [sex]');
same("Elle a été enceinte d'une fille en 2015.", " ! enceinte d'une fille [orphan]");
same('Elle a eu une IMG à 22 SA (fœtus masculin). Elle est enceinte de 14 SA.', '+Conjoint(e) / +IMG: 22 SA / +Grossesse: 14 SA');
same('Mme D., 30 ans. Grossesse en cours : non.', '~Consultant(e): D., 30 ans');
same('Her sister is 20 weeks pregnant with a boy.', '+Sister / +Partner of Sister / +pregnancy: 20 wk, male fetus', eng);
unit('MFIU and Grossesse rows (D11, D12): children of the couple, option, sex, term in the comment; not added again', () => {
  const T = 'Elle a eu une mort fœtale in utero à 26 SA (fœtus féminin). Elle est enceinte de 14 SA.', p = plan(T);
  const sb = row(p, 'MFIU'), pr = row(p, 'Grossesse'), idx = p.rows.find(r => r.proband === true || r.proband === 'true');
  expect(sb.Option === 'MFIU' && sb.Sex === 'F' && sb.comment === '26 SA' && (sb.MothID === idx.IndivID || sb.FathID === idx.IndivID), JSON.stringify(sb));
  expect(pr.Option === 'Grossesse' && pr.Sex === 'U' && pr.comment === '14 SA' && pr.FathID === sb.FathID && pr.MothID === sb.MothID, JSON.stringify(pr));
  expect(summary(plan(T, fr, p.rows)) === '', 'applied twice');
  const en = plan('She had a stillbirth at 30 weeks.', eng);
  expect(row(en, 'stillbirth').Option === 'stillbirth' && row(en, 'stillbirth').comment === '30 wk', JSON.stringify(en.rows.slice(-1)));
});
unit('D13: the partner\'s daughter has the partner as a parent, not the index case', () => {
  const p = plan('Son mari a une fille d\'un premier mariage.'), d = row(p, 'Fille de Conjoint(e)'), c = row(p, 'Conjoint(e)'), idx = p.rows.find(r => r.proband === true || r.proband === 'true');
  expect(d.FathID === c.IndivID && d.MothID !== idx.IndivID && row(p, 'Autre conjoint(e) de Conjoint(e)').IndivID === d.MothID, JSON.stringify(p.rows.slice(-3)));
});
// texte 76: someone else than the index case, named by a title ("Père de Mme Claire V.", "GPP de Mme Claire V."):
// listed with the rest of the line, never given to the index case's father or grandparents
same('Madame Odette FAVIER. Père de Mme Claire VERNOUX né en 1938, cancer du côlon à 62 ans. Fratrie de 3 : 2 frères.\nGPP de Mme Claire VERNOUX décédé à 85 ans.\nSa mère est décédée à 80 ans.',
  '~Consultant(e): FAVIER Odette / ~Mère: décédé(e) (80 ans) ! Père de Mme Claire VERNOUX né en 1938, cancer du côlon à 62 ans [relative] | Fratrie de 3 : 2 frères [relative] | GPP de Mme Claire VERNOUX décédé à 85 ans [relative]');
// "Enfants de Mme X : Brigitte née en 1964 (…) et Mme Claire V. née le …": the children listed, by first name or by title
same('Madame Odette FAVIER. Enfants de Mme Odette FAVIER : Brigitte née en 1964, cancer du sein à 51 ans (3 enfants) et Mme Claire VERNOUX née le 03/06/1976 (1 fils né en 2006).',
  '~Consultant(e): FAVIER Odette / +Conjoint(e) / +Fille: cancer sein (51 ans), Brigitte, né(e) en 1964 / +Conjoint(e) de Fille / +Petit-enfant / +Petit-enfant2 / +Petit-enfant3 / +Fille2: VERNOUX Claire, né(e) le 03/06/1976 (50 ans) / +Conjoint(e) de Fille2 / +Petit-fils: né(e) en 2006');
// "sous tutelle de Mme Claire V.": only named, nobody added
same('Madame Odette FAVIER. Sa sœur Yvonne, sous tutelle de Mme Claire VERNOUX (pas d\'enfant), a eu un cancer du sein à 62 ans.', '~Consultant(e): FAVIER Odette / +Sœur: cancer sein (62 ans), Yvonne');
// a sibship listed by first names, with a death or a date ("née 12/05/1937") and a surname in capitals
same('Fratrie de 3 : Josette décédée à 61 ans d\'un cancer du sein et Yvonne GARNIER née 12/05/1937, cancer du sein à 62 ans.',
  '+Sœur: cancer sein (61 ans), Josette, décédé(e) (61 ans) / +Sœur2: cancer sein (62 ans), GARNIER Yvonne, né(e) le 12/05/1937 (89 ans)');
// "GPP et GMP décédés": both; "décédés à 80 et 85 ans": one age each
same('GPP et GMP décédés sans plus d\'information. Son père et sa mère décédés à 80 et 85 ans.',
  '+Grand-Père pat: décédé(e) / +Grand-Mère pat: décédé(e) / ~Père: décédé(e) (80 ans) / ~Mère: décédé(e) (85 ans)');
same('Son père et sa mère décédés à 80, 85 et 90 ans.', '~Père: décédé(e) / ~Mère: décédé(e)');
// an analysis with no result: in the comment
same('Sa sœur a eu un cancer du sein à 51 ans, analyse des gènes BRCA1 et BRCA2 en 2016.', '+Sœur: cancer sein (51 ans), analyse BRCA1/BRCA2 (2016)');
// "dont Laure": one of them, by her name; "décédé de fait de guerre": not a disease
same('Sa sœur a 2 filles dont Laure qui a eu un cancer du sein à 40 ans. Son oncle maternel est décédé de fait de guerre.',
  '+Sœur / +Conjoint(e) de Sœur / +Nièce: cancer sein (40 ans), Laure / +Nièce2 / +Grand-Père mat / +Grand-Mère mat / +Oncle mat: décédé(e)');
same('Sa mère a 2 filles dont Laure qui a eu un cancer du sein à 40 ans.', ' ! 2 filles dont Laure qui a eu un cancer du sein à 40 ans [relative]');
// texts 77 and 78 (two real letters, rewritten)
// "trois frères des deux mêmes parents nés en …": the same brothers, a year each
same('Fratrie de 4 : trois frères des deux mêmes parents nés en 1958, 1960 et 1961.',
  '+Frère: né(e) en 1958 / +Frère2: né(e) en 1960 / +Frère3: né(e) en 1961');
// a half-brother in a sibship: one of those counted
same('Fratrie de 3 : un frère né en 1960 et un demi-frère maternel né en 1972.',
  '+Frère: né(e) en 1960 / +Autre conjoint de la mère / +Demi-frère mat: né(e) en 1972');
// "Fratrie de 4 :" on the line after the mother, then one line each: her sibship; "née ne 1939"; "décédés de mort subite du nourrisson": both, in the comment
same('Mère décédée à 82 ans.\nFratrie de 4 :\n-   Monique née ne 1939, en bonne santé.\n-   Deux frères décédés de mort subite du nourrisson.',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: Monique, né(e) en 1939 / +Oncle mat: mort subite du nourrisson, décédé(e) / +Oncle mat2: mort subite du nourrisson, décédé(e) / ~Mère: décédé(e) (82 ans)');
// "Trois frères … et deux filles nées en …" in a sibship: sisters
same('Père décédé à 91 ans. Fratrie de 4 :\n- Un frère né en 1950 et deux filles nées en 1941 et 1929.',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: né(e) en 1950 / +Tante pat: né(e) en 1941 / +Tante pat2: né(e) en 1929 / ~Père: décédé(e) (91 ans)');
// "de cause non connue", "à un âge inconnu": not diseases
same('Son père a 2 frères : 1 décédé à 33 ans de cause non connue et 1 décédé à un âge inconnu.',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: décédé(e) (33 ans) / +Oncle pat2: décédé(e)');
// D17: "décédé à 68 ans, cancer de l’intestin" (the colon), "…, infarctus": diagnosed at that age; not Alzheimer
same('Son oncle maternel est décédé à 68 ans, cancer de l\'intestin. Son grand-père maternel est décédé à 79 ans, maladie d\'Alzheimer. Son oncle paternel est décédé à 64 ans, infarctus.',
  '+Grand-Père mat: maladie d\'Alzheimer, décédé(e) (79 ans) / +Grand-Mère mat / +Oncle mat: cancer colon (68 ans), décédé(e) (68 ans) / +Grand-Père pat / +Grand-Mère pat / +Oncle pat: infarctus (64 ans), décédé(e) (64 ans)');
// "recherche de prédisposition génétique au cancer du sein": the reason of the visit, not a disease
same('Je vois Madame Anne DURAND pour la recherche de prédisposition génétique au cancer du sein.',
  '~Consultant(e): DURAND Anne');
// "Histoire personnelle :" then "38 ans : cancer…": the index case at that age; D16: a third breast cancer in the comment
same('Histoire personnelle :\n38 ans : cancer du sein gauche.\n53 ans : carcinome du sein droit.\n60 ans : carcinome du sein gauche.\nHistoire familiale :\nMère 80 ans.',
  '~Consultant(e): cancer sein (38 ans), cancer sein2 (53 ans), cancer sein (60 ans) / ~Mère: 80 ans');
// D18: an adenocarcinoma on a tubulovillous adenoma, no organ written: the colon; "(15 %)" is not an age; the MMR loss in the comment
same('Histoire personnelle :\n2025 (55 ans) adénocarcinome avec contingent mucineux (15 %), développé sur un adénome tubulovilleux.\nIl existe une perte d\'expression de MLH1 et PMS2 en immunohistochimie.',
  '~Consultant(e): cancer colon (55 ans), perte MLH1/PMS2');
// a bracket with a bracket and a "?" inside; a polyp is never a colon cancer
same('Fratrie de 3 : 2 frères nés en 1969 (polype du côlon (origine ?) réséqué, 2 fils) et 1972 (2 filles).',
  '+Frère: polypes, né(e) en 1969 / +Frère2: né(e) en 1972 / +Conjoint(e) de Frère / +Neveu / +Neveu2 / +Conjoint(e) de Frère2 / +Nièce / +Nièce2');
// "2 enfants dont son fils décédé par autolyse": one of the two, her son
same('Mère née en 1948. Fratrie de 3 : 2 sœurs nées en 1936 (3 enfants) et 1944 (2 enfants dont son fils décédé par autolyse).',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: né(e) en 1936 / +Tante mat2: né(e) en 1944 / +Conjoint(e) de Tante mat / +Cousin(e) / +Cousin(e)2 / +Cousin(e)3 / +Conjoint(e) de Tante mat2 / +Cousin: autolyse, décédé(e) / +Cousin(e)4 / ~Mère: né(e) en 1948');
// letters copied from a PDF with every line break lost (texts 82 to 91): the lines found again by "Père", "GPP", "Mère", "Fratrie", "Enfants"
same('Histoire familiale Père DUPUIS Jean né en 1950 GPP décédé vers 80 ans GMP née en 1925 Mère MOREL ep DUPUIS Anne Lise née en 1952 GPM décédé GMM décédée vers 90 ansFratrie de 3 : un frère né en 1975 ; une sœur née en 1980Enfants : une fille née en 2005 Père des enfants né en 1974',
  '+Grand-Père pat: décédé(e) (80 ans) / +Grand-Mère pat: né(e) en 1925 / +Grand-Père mat: décédé(e) / +Grand-Mère mat: décédé(e) (90 ans) / +Frère: né(e) en 1975 / +Sœur: né(e) en 1980 / +Conjoint(e): né(e) en 1974 / +Fille: né(e) en 2005 / ~Père: DUPUIS Jean, né(e) en 1950 / ~Mère: MOREL Anne Lise, né(e) en 1952');
// "Père des enfants": the partner; without children in the tree, listed
same('Elle a deux filles. Le père des enfants a eu un cancer du côlon à 40 ans.',
  '+Conjoint(e): cancer colon (40 ans) / +Fille / +Fille2');
same('Père des enfants né en 1980.',
  ' ! Père des enfants [relative]');
// dashes as brackets after a year of birth, the last one left open
same('Fratrie de 3 : deux sœurs nées en 1953 – une fille- et 1957 –cancer du sein à 50 ans- - deux fils-',
  '+Sœur: né(e) en 1953 / +Sœur2: cancer sein (50 ans), né(e) en 1957 / +Conjoint(e) de Sœur / +Nièce / +Conjoint(e) de Sœur2 / +Neveu / +Neveu2');
same('Deux fils nés en 1981 – deux filles nées en 2010 et 2013- et 1985 –pas d’enfant',
  '+Conjoint(e) / +Fils: né(e) en 1981 / +Fils2: né(e) en 1985 / +Conjoint(e) de Fils / +Petite-fille: né(e) en 2010 / +Petite-fille2: né(e) en 2013');
// a sibship that goes on after a semicolon
same('Fratrie de 4 : un frère né en 1950 ; deux sœurs nées en 1955 et 1960.',
  '+Frère: né(e) en 1950 / +Sœur: né(e) en 1955 / +Sœur2: né(e) en 1960');
// one by one, in other words; "pour l'une … pour l'autre" said after
same('Père né en 1927. Fratrie de4 : trois sœurs dont une née en 1922, née en 1925 une décédée à 88 ans, et la 3ème décédée vers 58 ans.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: né(e) en 1922 / +Tante pat2: né(e) en 1925, décédé(e) (88 ans) / +Tante pat3: décédé(e) (58 ans) / ~Père: né(e) en 1927');
same('Sa mère a deux sœurs décédées à 63 ans d’un diabète pour l’une, sans raison connue pour l’autre.',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: diabète (63 ans), décédé(e) (63 ans) / +Tante mat2: décédé(e) (63 ans)');
// a mutation found in the tumour is not a result of the person
same('La patiente a une mutation de BRCA1 au niveau tumoral. Sa mère est porteuse d’une mutation BRCA1.',
  '~Consultant(e): BRCA1+ (tumeur) / ~Mère: BRCA1+');
// full dates of diagnosis, "depuis", maiden name, "née vers"
same('Votre patiente, Martine DELAUNOIS, née le 17/02/1953 (68 ans), a eu un cancer du côlon diagnostiqué le 03/01/2020.',
  '~Consultant(e): DELAUNOIS Martine, né(e) le 17/02/1953 (73 ans), cancer colon (66 ans)');
same('Mère Sylvie MASSELOT née KELLERER en 1964 Sclérose en plaques depuis 1999. Son père a une sœur née vers 1940.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: né(e) en 1940 / ~Mère: Sclérose en plaques (35 ans), MASSELOT Sylvie, né(e) en 1964');
// D22, D23: the year of the work-up, "peu avant son décès"
same('Père né en 1961 cancer ORL en cours de bilan débuté en avril 2021.',
  '~Père: cancer orl (60 ans), né(e) en 1961');
same('GMP diagnostic d’un cancer du sein peu de temps avant son décès vers 72 ans.',
  '+Grand-Père pat / +Grand-Mère pat: cancer sein (72 ans), décédé(e) (72 ans)');
// the cause of death without comma; "de vieillesse" and a war wound are not diseases
same('GPP décédé pathologie respiratoire vers 62 ans. GMP décédée de vieillesse à 90 ans. GPM décédé des suites d’une blessure de guerre. GMM décédée à 60 ans cancer du pancréas.',
  '+Grand-Père pat: pathologie respiratoire (62 ans), décédé(e) (62 ans) / +Grand-Mère pat: décédé(e) (90 ans) / +Grand-Père mat: décédé(e) / +Grand-Mère mat: cancer pancréas (60 ans), décédé(e) (60 ans)');
same('Son oncle paternel a fait une tentative de suicide en 2001. Son père a un frère né en 1968 (suicide en 2011).',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: tentative de suicide / +Oncle pat2: suicide, né(e) en 1968, décédé(e) (43 ans) en 2011');
// one bilateral cancer, a year for each side; the histological type is not one more cancer
same('La patiente, née en 1953, a eu un cancer bilatéral du sein droit (tumorectomie) en 2007 et gauche en 2021, carcinome canalaire infiltrant.',
  '~Consultant(e): cancer sein (54 ans), cancer sein2 (68 ans), tumorectomie, né(e) en 1953');
// the daughter named twice, her children, the twins among the three
same('Mme VASSELIN Huguette est accompagnée de sa fille Anne Sophie VASSELIN née en 1969. Enfants : une fille Mme le Dr VASSELIN Anne Sophie présente ce jour, trois enfants trois filles nées en 1997, et deux jumelles en 2002',
  '~Consultant(e): VASSELIN Huguette / +Conjoint(e) / +Fille: VASSELIN Anne Sophie, né(e) en 1969 / +Conjoint(e) de Fille / +Petite-fille: né(e) en 1997 / +Petite-fille2: né(e) en 2002, jumeau/jumelle de zygotie inconnue / +Petite-fille3: né(e) en 2002, jumeau/jumelle de zygotie inconnue');
same('Mère AUBRY épouse TOURNIER Denise née en 1942, cancer du sein à 50 ans.', '~Mère: cancer sein (50 ans), AUBRY Denise, né(e) en 1942');
unit('"(34 ans)", the age at the consultation, applied twice (D4): the age today is kept', () => {
  const T = 'Votre patiente, Mme Elodie CHARVIN, née le 19/08/1985 (35 ans).', p = plan(T);
  expect(p.rows[0].Age === '41' && summary(plan(T, fr, p.rows)) === '', p.rows[0].Age + ' ' + summary(plan(T, fr, p.rows)));
});
// D25: the date of the operation is the date of diagnosis of the index case's only cancer without age; not another operation, nor a relative's,
// nor when two cancers have no age
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein. Elle a été opérée en mars 2020.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein (60 ans)');
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein à 50 ans et un cancer de l\'ovaire. Chirurgie le 03/01/2020.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein (50 ans), cancer ovaire (59 ans)');
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein. Intervention en 2004 pour appendicite. Intervention prévue le 03/01/2027.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein');
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein. Hystérectomie en 2010. Mastectomie prophylactique droite en 2012.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein, Hystérectomie, Mastectomie prophylactique droite');
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein et un cancer de l\'ovaire. Chirurgie le 03/01/2020.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein, cancer ovaire');
same('Mme Anne DURAND, née le 01/02/1960, a un cancer du sein. Sa mère a été opérée le 03/04/1999. Intervention le 05/06/2001.',
  '~Consultant(e): DURAND Anne, né(e) le 01/02/1960 (66 ans), cancer sein');
// texts 96 to 105 (English) and D26 to D28: a negative or uncertain gene test never read as positive, American dates,
// "one of the sisters" of the mother's sibship, ages and deaths as English letters write them
same('Son frère est négatif pour le variant familial BRCA1.', '+Frère: BRCA1-');
same('Sa sœur n\'est pas porteuse du variant BRCA2 familial.', '+Sœur: BRCA2-');
same('Sa sœur : variant familial BRCA2 non retrouvé.', '+Sœur: BRCA2-');
same('Le variant familial BRCA1 n\'a pas été retrouvé chez son frère.', '+Frère: BRCA1-');
same('Sa sœur a été testée négative pour BRCA1 et BRCA2.', '+Sœur: BRCA1-, BRCA2-');
same('Sa sœur n\'a pas de mutation BRCA1 ni BRCA2.', '+Sœur: BRCA1-, BRCA2-');
same('Sa sœur est porteuse du variant familial BRCA2.', '+Sœur: BRCA2+');
same('Sa mère n\'a pas eu de cancer mais est porteuse d\'une mutation BRCA1.', '~Mère: BRCA1+');
same('Sa mère a un variant BRCA2 de signification incertaine.', '~Mère: BRCA2 VUS');
same('Sa mère a un variant de signification inconnue du gène PALB2.', '~Mère: PALB2 VUS');
same('Sa mère : mutation BRCA1 non pathogène.', '~Mère: BRCA1 variation bénigne');
same('Sa mère a un variant bénin du gène BRCA2.', '~Mère: BRCA2 variation bénigne');
same('Her mother carries a BRCA2 variant, likely benign, and a BRCA1 mutation.', '~Mother: BRCA2 benign variant, BRCA1+', eng);
same('Her sister tested negative for the familial BRCA2 mutation.', '+Sister: BRCA2-', eng);
same('Her mother tested positive for the BRCA2 mutation.', '~Mother: BRCA2+', eng);
same('Her sister carries a CHEK2 VUS and a BRCA1 mutation.', '+Sister: CHEK2 VUS, BRCA1+', eng);
same('Her sister has a variant of uncertain significance in ATM.', '+Sister: ATM VUS', eng);
same('Her mother had triple-negative breast cancer at 40 and carries a BRCA1 mutation.', '~Mother: breast cancer (40 y), BRCA1+, ER- PR- HER2-', eng);
same('Mrs SMITH Jane, born on 03/14/1975, has breast cancer at 40.', '~Consultand: SMITH Jane, born 14/03/1975 (51 y), breast cancer (40 y)', eng);
same('Mrs SMITH Jane, DOB 03/04/1975, has breast cancer at 40.', '~Consultand: SMITH Jane, born 03/04/1975 (51 y), breast cancer (40 y) ! DOB 03/04/1975 [dateOrder]', eng);
same('Mrs SMITH Jane, born on 05/05/1975.', '~Consultand: SMITH Jane, born 05/05/1975 (51 y)', eng);
same('Her mother, born on 07/22/1950, had breast cancer at 50.', '~Mother: breast cancer (50 y), born 22/07/1950 (76 y)', eng);
same('Mme DUPONT Marie, née le 03/04/1975.', '~Consultant(e): DUPONT Marie, né(e) le 03/04/1975 (51 ans)');
same('Sa mère a deux sœurs et un frère. Une des sœurs a eu un cancer du sein à 50 ans. Le frère est décédé d\'un cancer du poumon à 63 ans.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein (50 ans) / +Tante mat2 / +Oncle mat: cancer poumon (63 ans), décédé(e) (63 ans)');
same('Elle a deux sœurs. Une des sœurs a eu un cancer du sein à 50 ans.', '+Sœur: cancer sein (50 ans) / +Sœur2');
same('Her mother has two sisters. One of the sisters had breast cancer at 50. Her sister is healthy.', '+GrandFather mat / +GrandMother mat / +Aunt mat: breast cancer (50 y) / +Aunt mat2 / +Sister', eng);
same('Her father passed away at 53. Her mother passed on the BRCA1 mutation.', '~Father: deceased (53 y) / ~Mother: BRCA1+', eng);
same('Her mother, 72, had breast cancer. Her father is alive and well at 75.', '~Mother: breast cancer, 72 y / ~Father: 75 y', eng);
same('Her mother is alive and well, 3 sisters.', '+Sister / +Sister2 / +Sister3', eng);
same('She has 2 maternal aunts and two paternal half-brothers.', '+GrandFather mat / +GrandMother mat / +Aunt mat / +Aunt mat2 / +Father\'s other partner / +Half-brother pat / +Half-brother pat2', eng);
same('She has a healthy 4-year-old daughter and a full brother.', '+Partner / +Daughter: 4 y / +Brother', eng);
same('Her sister does not have breast cancer. There is no family history of cancer.', '+Sister', eng);
same('This 6-year-old boy has epilepsy.', '~Consultand: male, epilepsy, 6 y', eng);
same('Her mother\'s mother had endometrial cancer at 70. Her father\'s father died of lung cancer at 66.', '+GrandFather mat / +GrandMother mat: uterus cancer (70 y) / +GrandFather pat: lung cancer (66 y), deceased (66 y) / +GrandMother pat', eng);
same('Mother breast ca @ 45. Pat aunt ovarian ca @ 60.', '+GrandFather pat / +GrandMother pat / +Aunt Pat: ovarian cancer (60 y) / ~Mother: breast cancer (45 y)', eng);
same('Her sister was diagnosed with breast cancer when she was 38.', '+Sister: breast cancer (38 y)', eng);
same('Her mother had breast cancer at 48 and her maternal grandmother had it at 60.', '+GrandFather mat / +GrandMother mat: breast cancer (60 y) / ~Mother: breast cancer (48 y)', eng);
same('MGF - d. 80 MI. Sis - 44, healthy.', '+GrandFather mat: MI (80 y), deceased (80 y) / +GrandMother mat / +Sister: 44 y', eng);

// texts 106 to 170: English clinical shorthand (englishNotes), D29 to D32
same('Pt 38yo M. Father had CRC at 50.',
  '~Consultand: male, 38 y / ~Father: colon cancer (50 y)', eng);
same('52F, TNBC dx 45. Mom (71, alive), OC dx 62.',
  '~Consultand: breast cancer (45 y), 52 y / ~Mother: ovarian cancer (62 y), 71 y', eng);
same('Mat GF dec. 66, prostate ca dx 60. PGM died in her 60s of breast cancer.',
  '+GrandFather mat: prostate cancer (60 y), deceased (66 y) / +GrandMother mat / +GrandFather pat / +GrandMother pat: breast cancer (60 y), deceased (60 y)', eng);
same('Aunt (paternal) had bilateral breast cancer (first at 45, second at 52).',
  '+GrandFather pat / +GrandMother pat / +Aunt Pat: breast cancer (45 y), breast cancer2 (52 y)', eng);
same('His brother (60) was just diagnosed with prostate cancer.',
  '+Brother: prostate cancer (60 y), 60 y', eng);
same('30yo F, Li-Fraumeni suspected. Mother 60, healthy.',
  '~Consultand: 30 y / ~Mother: 60 y ! Li-Fraumeni suspected [suspected]', eng);
same('The patient is a 40yo woman concerned about colon cancer risk. Mother tested for Huntington disease.',
  '~Consultand: 40 y', eng);
same('2 kids: girl 18, boy 15, both well. Mom 50.',
  '+Partner / +Daughter: 18 y / +Son: 15 y / ~Mother: 50 y', eng);
same('Patient has 3 healthy kids (38F, 35M, 32F).',
  '+Partner / +Daughter: 38 y / +Son: 35 y / +Daughter2: 32 y', eng);
same('Her father had two healthy children (boy 14, girl 11) with a previous partner.',
  '+Father\'s other partner / +Half-brother pat: 14 y / +Half-sister pat: 11 y ! partner [relative]', eng);
same('Maternal aunt (37) - healthy, 2 healthy sons (10, 8).',
  '+GrandFather mat / +GrandMother mat / +Aunt mat: 37 y / +Partner of Aunt mat / +Cousin: 10 y / +Cousin2: 8 y', eng);
same('The couple is referred at 14+2 weeks (G2P1). The mother is 31, healthy; the father is 33, healthy. Maternal sister (28) is healthy. Paternal family: 1 brother (39) with clubfoot.',
  '+Sister: 28 y / +Partner / +Child / ~Consultand: 31 y / +pregnancy: 14 wk ! the father [relative] | Paternal family: 1 brother (39) with clubfoot [relative]', eng);
same('28yo F, G1P0, 21w3d. Anatomy scan shows bilateral renal agenesis. Mother 60.',
  '~Consultand: 28 y / ~Mother: 60 y / +Partner / +pregnancy: 21 wk, bilateral renal agenesis', eng);
same('33yo F, G3P0. G1: 8w SAB. G2: 12w IUFD. Now 10w. Mother 60.',
  '~Consultand: 33 y / ~Mother: 60 y / +Partner / +FCS / +stillbirth: 12 wk / +pregnancy: 10 wk', eng);
same('39yo F, G2P1, 13w. New partner for this pregnancy (41yo M). Her son is 10 yo.',
  '+Partner / +Son: 10 y / ~Consultand: 39 y / +Other partner of Consultand / +pregnancy: 13 wk ! New partner [relative]', eng);
same('Her partner\'s mother (59) had breast cancer and 2 healthy sons. Her mother is 60.',
  '~Mother: 60 y ! Her partner\'s mother (59) had breast cancer and 2 healthy sons [relative]', eng);
same('30yo woman. Her husband is 35. His mother had BC at 50. Her mother had BC at 60.',
  '~Consultand: 30 y / ~Mother: breast cancer (60 y) ! Her husband [relative] | His mother had BC at 50 [relative]', eng);
same('38yo F. Parents (mother 65, father 67) are first cousins. One brother (41), healthy.',
  '+Brother: 41 y / ~Consultand: 38 y / ~Father: 67 y / ~Mother: 65 y ! Parents (mother 65, father 67) are first cousins [relative]', eng);
same('Parents are both deceased: father at 72 (gastric ca, dx 70) and mother at 81 (dementia).',
  '~Father: stomach cancer (70 y), deceased (72 y) / ~Mother: dementia, deceased (81 y)', eng);
same('4yo girl, severe hypotonia and absent speech. No family history of epilepsy. Mom 29, dad 31.',
  '~Consultand: severe hypotonia, absent speech, 4 y / ~Mother: 29 y / ~Father: 31 y', eng);
same('The proband is a 52-year-old woman. Her mother died at 60. She has two daughters.',
  '+Partner / +Daughter / +Daughter2 / ~Consultand: 52 y / ~Mother: deceased (60 y)', eng);
// the cancer that caused the death, said before: one cancer; "; son fils": the son of the relative just named
same('Sa mère a eu un cancer du sein à 50 ans. Elle est décédée à 60 ans de son cancer du sein.', '~Mère: cancer sein (50 ans), décédé(e) (60 ans)');
same('Mère : cancer du sein à 40 ans, cancer du sein à 60 ans, DCD à 62 ans.', '~Mère: cancer sein (40 ans), cancer sein2 (60 ans), décédé(e) (62 ans)');
same('Sa tante paternelle a eu un cancer de l\'ovaire à 50 ans ; son fils a eu un mélanome à 28 ans.',
  '+Grand-Père pat / +Grand-Mère pat / +Tante pat: cancer ovaire (50 ans) / +Conjoint(e) de Tante pat / +Cousin: mélanome (28 ans)');
// "M." after a day or an hour is still Monsieur
same('Je vois ce jour à 14h30 M. DUPONT Jean, 45 ans.', '~Consultant(e): homme, DUPONT Jean, 45 ans');

// texts 171 to 255: letters, dictations, the patient's own words, tables, typos; whose "his" and "her" are
same('Her mother had BC at 50. MGM\'s sister had BC at 50. PGF\'s mother died of stomach cancer at 65.',
  '+GrandFather mat / +GrandMother mat / +Maternal great-grandfather / +Maternal great-grandmother / +Maternal great-aunt: breast cancer (50 y) / +GrandFather pat / +GrandMother pat / +Paternal great-grandfather / +Paternal great-grandmother: stomach cancer (65 y), deceased (65 y) / ~Mother: breast cancer (50 y)', eng);
same('Mrs Lee, 50. Her father had CRC at 52. Four of his sisters had breast cancer, at 39, 44, 52 and 58.',
  '+GrandFather pat / +GrandMother pat / +Aunt Pat: breast cancer (39 y) / +Aunt Pat2: breast cancer (44 y) / +Aunt Pat3: breast cancer (52 y) / +Aunt Pat4: breast cancer (58 y) / ~Consultand: 50 y / ~Father: colon cancer (52 y)', eng);
same('Mr Lee, 50. His mother had CRC at 60. Her brother had CRC at 55. His sister is 48.',
  '~Consultand: male, 50 y / +GrandFather mat / +GrandMother mat / +Uncle mat: colon cancer (55 y) / +Sister: 48 y / ~Mother: colon cancer (60 y)', eng);
same('Mrs Lee is 50. Her mothers sister had ovarian cancer at 61. Her mother\'s only brother is 79.',
  '+GrandFather mat / +GrandMother mat / +Aunt mat: ovarian cancer (61 y) / +Uncle mat: 79 y / ~Consultand: 50 y', eng);
same('Mrs Lee, 50, was seen with her husband. His father had CRC at 60.',
  '~Consultand: 50 y ! her husband [relative] | His father had CRC at 60 [relative]', eng);
same('My mum is 65. My gran on my mum\'s side died of ovarian cancer at 58. I am 36.',
  '+GrandFather mat / +GrandMother mat: ovarian cancer (58 y), deceased (58 y) / ~Mother: 65 y / ~Consultand: 36 y', eng);
same('My sister (40) had breast cancer at 38. Her son is 10. I\'m Mark, I\'m 48.',
  '~Consultand: male, Mark, 48 y / +Sister: breast cancer (38 y), 40 y / +Partner of Sister / +Nephew: 10 y', eng);
same('Rose is 45. Her sister Lily (40) had breast cancer. Lily has two sons.',
  '~Consultand: Rose, 45 y / +Sister: breast cancer, Lily, 40 y / +Partner of Sister / +Nephew / +Nephew2', eng);
same('38M. No family history of thyroid disease, phaeochromocytoma or hyperparathyroidism. Mother has never had breast or ovarian cancer.',
  '~Consultand: male, 38 y', eng);
same('the patient is a forty two year old woman with colon cancer diagnosed at forty her father had colon cancer at fifty five and died at sixty her mother is well at seventy',
  '~Consultand: colon cancer (40 y), 42 y / ~Father: colon cancer (55 y), deceased (60 y) / ~Mother: 70 y', eng);
same('pt 47F, brest cancer 45. matenal aunt ovarain cancer 60. borther 44.',
  '+GrandFather mat / +GrandMother mat / +Aunt mat: ovarian cancer (60 y) / +Brother: 44 y / ~Consultand: breast cancer (45 y), 47 y', eng);
same('Proband b. 1985, breast cancer 2023. Mother b. 1957, ovarian cancer 2010, d. 2013.',
  '~Consultand: breast cancer (38 y), born in 1985 / ~Mother: ovarian cancer (53 y), born in 1957, deceased (56 y) in 2013', eng);
same('19yo M. His mother (45) remarried and has two more children, a girl of 12 and a boy of 9.',
  '~Consultand: male, 19 y / +Mother\'s other partner / +Half-sister mat: 12 y / +Half-brother mat: 9 y / ~Mother: 45 y', eng);
same('His father was one of five: two brothers died of bowel cancer in their 40s, one sister had womb cancer at 49.',
  '+GrandFather pat / +GrandMother pat / +Uncle pat: colon cancer (40 y), deceased (40 y) / +Uncle pat2: colon cancer (40 y), deceased (40 y) / +Aunt Pat: uterus cancer (49 y) / +Uncle/aunt pat', eng);
same('45yo M. Father (70) and his brother (66) both had prostate cancer.',
  '~Consultand: male, 45 y / +GrandFather pat / +GrandMother pat / +Uncle pat: prostate cancer, 66 y / ~Father: prostate cancer, 70 y', eng);
same('Her mother is 61 and was diagnosed at 57. Her father is 60.',
  '~Mother: 61 y / ~Father: 60 y ! Her mother is 61 and was diagnosed at 57 [orphan]', eng);
same('She has two sons aged 9 and 6 and had a miscarriage in 2022.',
  '+Partner / +Son: 9 y / +Son2: 6 y / +FCS', eng);
same('Relative, Status, Age, Diagnosis, Age at dx\nMother, Alive, 70, Breast cancer, 52\nFather, Deceased, 66, Lung cancer, 64\nSister, Alive, 44, None,',
  '+Sister: 44 y / ~Mother: breast cancer (52 y), 70 y / ~Father: lung cancer (64 y), deceased (66 y)', eng);

// hospital reports: the disease before "chez", said of a whole list, never of the wrong relative; "il y a 8 ans" is not an age
same('Diabète chez la mère et la sœur.',
  '+Sœur: Diabète / ~Mère: Diabète');
same('Pneumothorax chez le père et les deux frères.',
  '+Frère: Pneumothorax / +Frère2: Pneumothorax / ~Père: Pneumothorax');
same('Cancer du sein chez la mère (45 ans), la tante maternelle (50 ans) et la sœur (38 ans).',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein (50 ans) / +Sœur: cancer sein (38 ans) / ~Mère: cancer sein (45 ans)');
same('Diabète chez la mère, père décédé d\'un AVC.',
  '~Mère: Diabète / ~Père: AVC, décédé(e)');
same('Diabète chez sa mère et son frère est suivi pour une épilepsie.',
  '+Frère: épilepsie / ~Mère: Diabète');
same('Père décédé d\'un cancer du côlon à 81 ans, diabète chez la mère.',
  '~Père: cancer colon (81 ans), décédé(e) (81 ans) / ~Mère: diabète');
same('Patiente ayant eu un cancer du sein à 40 ans, cancer de l\'ovaire chez sa mère à 60 ans.',
  '~Consultant(e): cancer sein (40 ans) / ~Mère: cancer ovaire (60 ans)');
same('Maladie de Raynaud chez sa mère. Neuropathie sensitive chez le père.',
  '~Mère: maladie de Raynaud / ~Père: neuropathie sensitive');
same('Il vit chez sa mère. Bilan normal chez le père. Pas de maladie connue chez les parents.',
  '');
same('Mère asthmatique, père diabétique de type 2.',
  '~Mère: asthme / ~Père: diabète de type 2');
same('Mère : maladie de Raynaud. Père : cardiopathie ischémique.',
  '~Mère: maladie de Raynaud / ~Père: cardiopathie ischémique');
same('Mutation BRCA 2 chez la mère. Variant PALB 2 chez la tante maternelle.',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: PALB2+ / ~Mère: BRCA2+');
same('Épisode dépressif il y a 8 ans avec TS (mort du frère).',
  '+Frère: décédé(e) ! Épisode dépressif il y a 8 ans avec TS ( [orphan]');
same('Décès d\'un oncle paternel d\'une insuffisance respiratoire.',
  '+Grand-Père pat / +Grand-Mère pat / +Oncle pat: insuffisance respiratoire, décédé(e)');
same('Décès de son père à 60 ans et de sa mère à 70 ans.',
  '~Père: décédé(e) (60 ans) / ~Mère: décédé(e) (70 ans)');
same('Sa sœur est décédée il y a 10 ans d\'un cancer de l\'ovaire.',
  '+Sœur: cancer ovaire, décédé(e)');
same('Mme Odile Garrec, 44 ans, est hospitalisée. Appendicectomie il y a 5 ans. C\'est une patiente de plus de 40 ans, ménopausée à 41 ans.',
  '~Consultant(e): Garrec Odile, 44 ans');
same('Deux parents 62 et 65 en bonne santé, deux frères 30 et 33.',
  '+Frère: 30 ans / +Frère2: 33 ans / ~Père: 62 ans / ~Mère: 65 ans');
same('Ablation des fils à J10. Retrait des fils de suture. Il a un fils.',
  '+Conjoint(e) / +Fils');
same('Asthme chez un cousin et ses deux enfants.',
  ' ! un cousin Asthme [relative] | deux enfants Asthme [relative]');
same('La mère de sa mère a eu un cancer du sein. Le père de son père est décédé d\'un AVC à 70 ans.',
  '+Grand-Père mat / +Grand-Mère mat: cancer sein / +Grand-Père pat: AVC (70 ans), décédé(e) (70 ans) / +Grand-Mère pat');
same('Cancer du sein en rémission chez la mère à 70 ans. Mère réglée à 12 ans.',
  '~Mère: cancer sein (70 ans)');
same('Cancer du côlon chez sa mère à 49 ans. Coloscopie proposée devant le cancer du côlon chez sa mère à 49 ans.',
  '~Mère: cancer colon (49 ans)');

// published case reports (texts 267 to 296)
same('Her mother, brother and sister suffered from similar diseases, but her mother died at 54 and her brother died at 46.',
  '+Frère: similar diseases, décédé(e) (46 ans) / +Sœur: similar diseases / ~Mère: similar diseases, décédé(e) (54 ans)');
same('Her sister (40) is healthy. Her sister (37) had breast cancer at 35.',
  '+Sœur: 40 ans / +Sœur2: cancer sein (35 ans), 37 ans');
same('HTT gene analysis showed that the proband had 45 CAG repeats. Her mother is healthy.',
  '~Consultant(e): HTT 45 CAG');
same('Analyse du gène HTT : la patiente a 45 répétitions CAG. Son père a eu un cancer du côlon à 60 ans.',
  '~Consultant(e): HTT 45 CAG / ~Père: cancer colon (60 ans)');
same('The following relatives have asthma: 1 first-degree relative (patient\'s mother) and 2 second-degree relatives (maternal aunt and maternal grandfather).',
  '+Grand-Père mat: asthma / +Grand-Mère mat / +Tante mat: asthma / ~Mère: asthma');
same('The proband is a 40-year-old woman who reported a strong family history of cancer. Her mother had breast cancer at 50.',
  '~Consultant(e): 40 ans / ~Mère: cancer sein (50 ans)');
same('One individual died of a stroke at 47. He was a smoker. The proband\'s mother had a stroke at 60. She is 70.',
  '~Mère: stroke (60 ans), 70 ans ! One individual died of a stroke at 47 [relative] | He was a smoker [relative]');
same('She has two sons. Neither of her two sons is affected.',
  '+Conjoint(e) / +Fils / +Fils2');
same('Her mother and her sister had breast cancer at ages 50 and 41, respectively.',
  '+Sœur: cancer sein (41 ans) / ~Mère: cancer sein (50 ans)');
same('Mother (60) and her sister (55) both had breast cancer.',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: cancer sein, 55 ans / ~Mère: cancer sein, 60 ans');
same('Laura and Tom\'s first daughter, Alice, is healthy. Their second child, Jack, was diagnosed with cystic fibrosis at 2. Laura\'s sister had one miscarriage.',
  '~Consultant(e): homme, Jack, cystic fibrosis (2 ans) / +Sœur: Alice / +Grand-Père mat / +Grand-Mère mat / +Tante mat / ~Mère: Laura / ~Père: Tom / +Conjoint(e) de Tante mat / +FCS');
same('Peter\'s father has gout. Peter and Anna are expecting. Anna\'s brother has epilepsy.',
  '~Consultant(e): homme, Peter / ~Père: gout ! Anna [relative] | Anna\'s brother has epilepsy [relative]');
same('Her mother died 14 months later. Her father died with dementia at 70.',
  '~Mère: décédé(e) / ~Père: dementia (70 ans), décédé(e) (70 ans)');
same('Her father (sudden death at 42) and her brother had cardiomyopathy.',
  '+Frère: cardiomyopathy / ~Père: cardiomyopathy, décédé(e) (42 ans)');
same('Their first pregnancy was terminated at 21 weeks for anencephaly. The patient is 30.',
  '~Consultant(e): 30 ans / +Conjoint(e) / +IMG: 21 SA, anencephaly');
same('She had two stillbirths at 30 and 32 weeks with hydrops.',
  '+Conjoint(e) / +MFIU: 30 SA, hydrops / +MFIU2: 32 SA, hydrops');
same('A family with polycystic kidney disease was studied. His father was diagnosed at 40 and died at 60.',
  '~Père: polycystic kidney disease (40 ans), décédé(e) (60 ans)');
same('Her brother has severe hemophilia A due to a mutation. Her son has hemophilia B.',
  '+Frère: severe hemophilia A / +Conjoint(e) / +Fils: hemophilia B');
same('A 33-year-old woman and her 35-year-old husband were seen. Her mother had breast cancer at 50.',
  '~Consultant(e): 33 ans / ~Mère: cancer sein (50 ans)');
same('Her father died of a stroke at 60. Her brother died of the same disease at 41.',
  '+Frère: stroke (41 ans), décédé(e) (41 ans) / ~Père: stroke (60 ans), décédé(e) (60 ans)');

// 27/12/2026, simulated consultations: "père de", "mère de" after a relative (the children are his or hers, and what follows is said
// of the parent), "et deux de ses frères", the side of an organ ("K sein D 47 ans", not a death), "à 47 puis 60 ans", identical
// twins of an index case whose sex the table gives by default, "mort-né", "il y a 10 ans"
const GPM = '+Grand-Père mat / +Grand-Mère mat / ', GPP = '+Grand-Père pat / +Grand-Mère pat / ';
same('Elle a un frère de 48 ans, bien portant, père d\'un garçon, et une sœur.', '+Frère: 48 ans / +Conjoint(e) de Frère / +Neveu / +Sœur');
same('Un frère de 48 ans, père d\'un garçon et d\'une fille, et deux sœurs.', '+Frère: 48 ans / +Conjoint(e) de Frère / +Neveu / +Nièce / +Sœur / +Sœur2');
same('Une sœur de 50 ans, mère d\'un fils de 20 ans et d\'une fille de 18 ans, a eu un cancer du sein à 45 ans.', '+Sœur: cancer sein (45 ans), 50 ans / +Conjoint(e) de Sœur / +Neveu: 20 ans / +Nièce: 18 ans');
same('Son oncle maternel, père de 3 filles, a eu un cancer du côlon à 50 ans.', GPM + '+Oncle mat: cancer colon (50 ans) / +Conjoint(e) d\'Oncle mat / +Cousine / +Cousine2 / +Cousine3');
same('Sa tante paternelle, mère de 2 garçons, est décédée d\'un cancer du sein à 45 ans.', GPP + '+Tante pat: cancer sein (45 ans), décédé(e) (45 ans) / +Conjoint(e) de Tante pat / +Cousin / +Cousin2');
same('Son père, 70 ans, père de 5 enfants, a eu un mélanome.', '~Père: mélanome, 70 ans ! 5 enfants [relative]');
same('Cousin maternel, père de 2 enfants, cancer du rein à 40 ans.', ' ! Cousin maternel cancer du rein à 40 ans [relative] | 2 enfants [relative]');
same('Madame Durand, mère de 2 enfants, 45 ans.', '+Conjoint(e) / +Enfant / +Enfant2 / ~Consultant(e): 45 ans');
same('Mère de deux enfants, elle consulte pour un cancer du sein à 40 ans.', '+Conjoint(e) / +Enfant / +Enfant2 / ~Consultant(e): cancer sein (40 ans)');
same('Mère : 70 ans, père de 80 ans.', '~Mère: 70 ans / ~Père: 80 ans');
same('His brother, father of two girls, had prostate cancer at 51.', '+Brother: prostate cancer (51 y) / +Partner of Brother / +Niece / +Niece2', eng);
same('Le grand-père paternel et deux de ses frères ont eu un cancer de la prostate.', '+Grand-Père pat: cancer prostate / +Grand-Mère pat / +Arrière-grand-père pat / +Arrière-grand-mère pat / +Grand-oncle pat: cancer prostate / +Grand-oncle pat2: cancer prostate');
same('Son oncle paternel et une de ses sœurs ont eu un cancer du côlon.', GPP + '+Oncle pat: cancer colon / +Tante pat: cancer colon');
same('Mère K sein D 47 ans, K sein G 60 ans.', '~Mère: cancer sein (47 ans), cancer sein2 (60 ans)');
same('Sa mère : K ovaire D 60 ans, D 62 ans.', '~Mère: cancer ovaire (60 ans), décédé(e) (62 ans)');
same('Mère née en 1950, cancer du sein droit à 50 ans puis gauche à 62 ans.', '~Mère: cancer sein (50 ans), cancer sein2 (62 ans), né(e) en 1950');
same('Une tante maternelle a eu un cancer du sein à 47 puis 60 ans.', GPM + '+Tante mat: cancer sein (47 ans), cancer sein2 (60 ans)');
same('Mère : ca sein 47a puis 60a, vivante 72a.', '~Mère: cancer sein (47 ans), cancer sein2 (60 ans), 72 ans');
same('Il a un frère jumeau monozygote.', '~Consultant(e): homme, jumeau/jumelle monozygote / +Frère: jumeau/jumelle monozygote');
same('Madame Durand a un frère jumeau monozygote.', '+Frère: jumeau/jumelle dizygote / ~Consultant(e): jumeau/jumelle dizygote ! Frère : jumeau/jumelle monozygote [sex]');
same('Une sœur mort-née à 37 SA.', '+Sœur: MFIU (37 SA)');
// "dont l'aînée", "dont le plus jeune": one of them, by the ages said, else by the order; "et sa fille" after what a relative had
same("Elle a 3 filles (35, 32 et 28 ans), dont l'aînée a eu un cancer de l'endomètre à 34 ans.", '+Conjoint(e) / +Fille: cancer utérus (34 ans), 35 ans / +Fille2: 32 ans / +Fille3: 28 ans');
same("Elle a 3 filles dont l'aînée a eu un cancer du sein à 34 ans.", '+Conjoint(e) / +Fille: cancer sein (34 ans) / +Fille2 / +Fille3');
same('Elle a 2 frères de 50 et 47 ans, dont le plus jeune a eu un cancer du côlon à 40 ans.', '+Frère: 50 ans / +Frère2: cancer colon (40 ans), 47 ans');
same('Elle a trois sœurs (40, 52 et 47 ans) dont la plus âgée a eu un cancer du sein à 50 ans et la plus jeune un mélanome.', '+Sœur: mélanome, 40 ans / +Sœur2: cancer sein (50 ans), 52 ans / +Sœur3: 47 ans');
same('Elle a deux fils, dont le cadet est décédé à 3 ans.', '+Conjoint(e) / +Fils / +Fils2: décédé(e) (3 ans)');
same("Sa tante maternelle a eu un cancer du sein à 47 ans et sa fille un cancer de l'ovaire à 41 ans.", GPM + '+Tante mat: cancer sein (47 ans) / +Conjoint(e) de Tante mat / +Cousine: cancer ovaire (41 ans)');
same("Sa tante maternelle a eu un cancer du sein à 47 ans ; la fille de cette tante a eu un cancer de l'ovaire à 41 ans.", GPM + '+Tante mat: cancer sein (47 ans) / +Conjoint(e) de Tante mat / +Cousine: cancer ovaire (41 ans)');
same('Sa sœur a eu un cancer du sein à 40 ans et son fils une leucémie à 6 ans.', '+Sœur: cancer sein (40 ans) / +Conjoint(e) de Sœur / +Neveu: leucémie (6 ans)');
same('Sa sœur et sa fille sont en bonne santé.', '+Sœur / +Conjoint(e) / +Fille');
same('Son frère a eu un cancer du côlon, sa sœur un cancer du sein et sa fille une leucémie.', '+Frère: cancer colon / +Sœur: cancer sein / +Conjoint(e) / +Fille: leucémie');
same('Sa mère a eu un cancer du sein il y a 10 ans, elle a 70 ans.', '~Mère: cancer sein (60 ans), 70 ans');
// CCI, CLI, CCIS: cancers of the breast (not the CCI that is a port); in situ: the words in the comment (D48); "x2": as many (D49)
same('Mère CCI sein 55 ans', '~Mère: cancer sein (55 ans)');
same('Mère : CLI sein G 55 ans', '~Mère: cancer sein (55 ans)');
same('Mère CCI D 45 ans', '~Mère: cancer sein (45 ans)');
same('Mère : CCI du sein gauche à 55 ans, décédée à 60 ans', '~Mère: cancer sein (55 ans), décédé(e) (60 ans)');
same('Mère cancer du sein (CCI) à 50 ans', '~Mère: cancer sein (50 ans)');
same('Mère : CCI sein D 45 ans, CLI sein G 52 ans', '~Mère: cancer sein (45 ans), cancer sein2 (52 ans)');
same('Sa mère a eu un cancer du sein droit à 41 ans, CCI grade II, avec chimiothérapie sur CCI', '~Mère: cancer sein (41 ans)');
same('Mère : pose de CCI en 2010', '');
same('Mère CCIS 48 ans', '~Mère: cancer sein (48 ans), carcinome canalaire in situ');
same('Mère carcinome canalaire in situ 48 ans', '~Mère: cancer sein (48 ans), carcinome canalaire in situ');
same('Mère : cancer du sein 45 ans, CCIS 45 ans', '~Mère: cancer sein (45 ans), carcinome canalaire in situ');
same('Mère : CCI + CCIS à 48 ans', '~Mère: cancer sein (48 ans), carcinome canalaire in situ');
same('Her mother had DCIS at 48.', '~Mère: cancer sein (48 ans), DCIS');
same('Her mother had ductal carcinoma in situ at 48.', '~Mère: cancer sein (48 ans), ductal carcinoma in situ');
same('Tante mat x2 dont une cancer du sein à 45 ans', GPM + '+Tante mat: cancer sein (45 ans) / +Tante mat2');
same('Sœurs x3 dont une CCI 41 ans', '+Sœur: cancer sein (41 ans) / +Sœur2 / +Sœur3');
same('Oncle pat x3 dont 1 DCD à 50 ans', GPP + '+Oncle pat: décédé(e) (50 ans) / +Oncle pat2 / +Oncle pat3');
// an organ alone, then its age: the cancer (D57)
same('Mère : sein 45 ans', '~Mère: cancer sein (45 ans)');
same('Mère : sein bilatéral 45 et 58 ans, BRCA2+', '~Mère: cancer sein (45 ans), cancer sein2 (58 ans), BRCA2+');
same('GMM : pancréas 70 ans, DCD 71 ans', GPM.replace(/ \/ $/, '') + ': cancer pancréas (70 ans), décédé(e) (71 ans)');
same('Mère : thyroïde 45 ans', '~Mère: thyroïde (45 ans)');
same('Mère : ovariectomie, ovaire 45 ans', '~Mère: ovariectomie, 45 ans');
same('Père : adénome de la prostate à 65 ans', '~Père: 65 ans');
// "l'une…, l'autre…", "la première…, la seconde…": one person each (D58)
same("Il a deux sœurs : l'une a eu un cancer du sein à 44 ans, l'autre va bien.", '+Sœur: cancer sein (44 ans) / +Sœur2');
same("Elle a deux frères : l'un a eu un cancer du côlon à 50 ans et l'autre un cancer de la prostate à 60 ans.", '+Frère: cancer colon (50 ans) / +Frère2: cancer prostate (60 ans)');
same("Elle a deux sœurs. L'une a eu un cancer du sein à 44 ans, l'autre va bien.", '+Sœur: cancer sein (44 ans) / +Sœur2');
same("Trois sœurs : l'une a eu un cancer du sein à 44 ans, une autre un cancer de l'ovaire à 50 ans, la dernière va bien.", '+Sœur: cancer sein (44 ans) / +Sœur2: cancer ovaire (50 ans) / +Sœur3');
same('Il a deux filles : la première a eu un cancer du sein à 40 ans, la seconde va bien.', '+Conjoint(e) / +Fille: cancer sein (40 ans) / +Fille2');
same("Deux sœurs atteintes d'un cancer du sein, l'une et l'autre décédées.", '+Sœur: cancer sein, décédé(e) / +Sœur2: cancer sein, décédé(e)');
// "Un oncle maternel a deux filles": his, as after "Son oncle maternel" (D59)
same('Un oncle maternel a deux filles.', GPM + '+Oncle mat / +Conjoint(e) d\'Oncle mat / +Cousine / +Cousine2');
same("Un oncle maternel a eu un cancer de la prostate à 66 ans ; il a deux filles dont l'une a eu un cancer du sein à 41 ans.", GPM + '+Oncle mat: cancer prostate (66 ans) / +Conjoint(e) d\'Oncle mat / +Cousine: cancer sein (41 ans) / +Cousine2');
same('Une sœur, 45 ans, a deux enfants.', '+Sœur: 45 ans / +Conjoint(e) de Sœur / +Neveu/nièce / +Neveu/nièce2');
same('Une cousine paternelle a deux enfants.', ' ! Une cousine paternelle [relative] | deux enfants [relative]');
same('Monsieur DUPONT Jean. Il a une sœur. Elle a trois enfants.', '~Consultant(e): homme, DUPONT Jean / +Sœur / +Conjoint(e) de Sœur / +Neveu/nièce / +Neveu/nièce2 / +Neveu/nièce3');
same('Elle a une sœur. Elle a deux enfants.', '+Sœur / +Conjoint(e) / +Enfant / +Enfant2');
// "porteuse du variant BRCA2 identifié chez sa mère": both; not carried: her mother still has it (D60)
same('Mme B., 34 ans, porteuse du variant familial BRCA2 identifié chez sa mère.', '~Consultant(e): B., BRCA2+, 34 ans / ~Mère: BRCA2+');
same("Mme B. n'est pas porteuse du variant BRCA2 identifié chez sa mère.", '~Consultant(e): B., BRCA2- / ~Mère: BRCA2+');
same('Mme B. est porteuse du variant BRCA2 non retrouvé chez sa mère.', '~Consultant(e): B., BRCA2+ / ~Mère: BRCA2-');
same('Mme B., 34 ans, HTA, porteuse du variant BRCA2, identifié chez sa mère.', '~Consultant(e): B., HTA, BRCA2+, 34 ans / ~Mère: BRCA2+');
same('Mme B., 34 ans, dont le frère a eu un cancer du côlon à 40 ans, est porteuse du variant MLH1 identifié chez son père.', '~Consultant(e): B., MLH1+, 34 ans / +Frère: cancer colon (40 ans) / ~Père: MLH1+');
same("Son frère n'est pas porteur du variant BRCA2 identifié chez sa mère.", '+Frère: BRCA2- / ~Mère: BRCA2+');
same('Variant BRCA1 familial. Mme B. est porteuse du variant familial identifié chez sa mère.', '~Consultant(e): B., BRCA1+ / ~Mère: BRCA1+');
same('Mme B., 34 ans, adressée pour recherche du variant familial BRCA2 identifié chez sa mère.', '~Consultant(e): B., 34 ans / ~Mère: BRCA2+');
same('Son fils est porteur du variant BRCA2 identifié chez sa mère.', '+Conjoint(e) / +Fils: BRCA2+ ! du variant BRCA2 identifié chez sa mère [relative]');
same('She carries the BRCA2 variant identified in her mother.', '~Consultand: BRCA2+ / ~Mother: BRCA2+', eng);
// "Neveu (fils de la sœur décédée) : …": the bracket is about the sister, the rest about the nephew (D61)
const SISTER = '+Sœur / +Conjoint(e) de Sœur / ', LOST = '+Sœur: décédé(e) / +Conjoint(e) de Sœur / ';
same('Neveu (fils de la sœur) : cancer du pancréas à 39 ans.', SISTER + '+Neveu: cancer pancréas (39 ans)');
same('Neveu (fils de la sœur décédée) : cancer du pancréas à 39 ans.', LOST + '+Neveu: cancer pancréas (39 ans)');
same('Neveu (fils de la sœur, décédé à 39 ans).', SISTER + '+Neveu: décédé(e) (39 ans)');
same('Nièce, fille du frère décédé, cancer du sein à 41 ans.', '+Frère: décédé(e) / +Conjoint(e) de Frère / +Nièce: cancer sein (41 ans)');
same('Le fils de sa sœur décédée a 20 ans.', LOST + '+Neveu: 20 ans');
same('Le fils de son frère décédé à 20 ans.', '+Frère / +Conjoint(e) de Frère / +Neveu: décédé(e) (20 ans)');
same('Nephew (son of her sister): pancreatic cancer at 39.', '+Sister / +Partner of Sister / +Nephew: pancreatic cancer (39 y)', eng);
// General genetics, 28/12/2026 (D63 to D68). The first words: the index case, with his first name, a newborn, a donor
same("Garçon de 6 ans, X fragile. Mère, 36 ans, asthme.", "~Consultant(e): homme, syndrome de l'X fragile, 6 ans / ~Mère: asthme, 36 ans");
same('Fille de 12 ans, asthme. Fils de 10 ans.', '+Conjoint(e) / +Fille: asthme, 12 ans / +Fils: 10 ans');
same('Enfant Yanis, né le 03/05/2023, adressé pour une épilepsie. Il a une sœur de 6 ans.', '~Consultant(e): homme, épilepsie, Yanis, né(e) le 03/05/2023 (3 ans) / +Sœur: 6 ans');
same('La petite Lina MOREL, 4 ans, est suivie pour une épilepsie.', '~Consultant(e): épilepsie, MOREL Lina, 4 ans');
same("Nouveau-né garçon, J5, adressé pour une épilepsie. La mère, 27 ans, G3P2.", "~Consultant(e): homme, épilepsie, moins d'un mois / ~Mère: 27 ans");
same("Enfant issu d'un don de sperme, 4 ans, vu pour une surdité. Il a un frère.", "~Consultant(e): homme, surdité, issu d'un don de sperme, 4 ans / +Frère");
// an acronym alone is a disease, not a name
same('Femme de 26 ans, MELAS. Sa mère a 52 ans.', '~Consultant(e): MELAS, 26 ans / ~Mère: 52 ans');
// the family of the partner: listed, never given to the index case
same('Mme X consulte. Le frère de son conjoint a une épilepsie. Son frère va bien.', '+Frère ! Le frère de son conjoint a une épilepsie [relative]');
same('Couple. Madame, 33 ans, est enceinte de 9 SA. Monsieur, 35 ans, va bien. Sa sœur est atteinte de mucoviscidose. Il a deux frères. Madame a une sœur.',
  '+Sœur / ~Consultant(e): 33 ans / +Conjoint(e): 35 ans / +Grossesse: 9 SA ! Sa sœur est atteinte de mucoviscidose [relative] | Il a deux frères [relative]');
// a relative alone at the start of the sentence: the record of that relative, the children are his or hers
same('Sœur, 40 ans, cancer du sein à 38 ans, un fils de 10 ans et une fille de 8 ans.', '+Sœur: cancer sein (38 ans), 40 ans / +Conjoint(e) de Sœur / +Neveu: 10 ans / +Nièce: 8 ans');
same('Une sœur, 40 ans, un fils de 10 ans.', '+Sœur: 40 ans / +Conjoint(e) / +Fils: 10 ans');
same('Mère, 60 ans, 3 enfants.', '~Mère: 60 ans ! 3 enfants [relative]');
// said in the comment; "épileptique" is "épilepsie"; a carrier is not affected
same('Son père est décédé subitement à 41 ans. Sa sœur a un défibrillateur. Son frère est épileptique.', '+Sœur: défibrillateur / +Frère: épilepsie / ~Père: mort subite, décédé(e) (41 ans)');
same("Son père est décédé subitement à 41 ans d'une dissection aortique.", '~Père: dissection aortique (41 ans), décédé(e) (41 ans)');
same("Sa sœur est porteuse d'une délétion de SMN1. Son fils a un ECG normal.", "+Sœur: porteuse d'une délétion de SMN1 / +Conjoint(e) / +Fils");
// "Sa mère a 80 ans, HTA": her age today; "à 80 ans": at the diagnosis (D62)
same('Sa mère a 80 ans, HTA.', '~Mère: HTA, 80 ans');
same('Sa mère a 80 ans, cancer du sein à 50 ans.', '~Mère: cancer sein (50 ans), 80 ans');
same('Sa mère, à 50 ans, cancer du sein.', '~Mère: cancer sein (50 ans)');
// whose sister, whose brothers? listed, not placed (D44)
same('Sa grand-mère maternelle a eu un cancer du sein et sa sœur un cancer de l\'ovaire.', "+Grand-Père mat / +Grand-Mère mat: cancer sein ! sa sœur un cancer de l'ovaire [whose]");
same('Sa mère a eu un cancer du sein à 45 ans et son frère un cancer du côlon à 50 ans.', '~Mère: cancer sein (45 ans) ! son frère un cancer du côlon à 50 ans [whose]');
same('Son père a eu un cancer du côlon à 45 ans et ses deux frères aussi.', '~Père: cancer colon (45 ans) ! deux frères [whose]');
same('Sa mère et sa sœur ont eu un cancer du sein.', '+Sœur: cancer sein / ~Mère: cancer sein');
same('Son frère a eu un cancer du côlon à 40 ans et sa sœur un cancer du sein à 45 ans.', '+Frère: cancer colon (40 ans) / +Sœur: cancer sein (45 ans)');
same('Sa mère a 60 ans et sa sœur 30 ans.', '+Sœur: 30 ans / ~Mère: 60 ans');
// a carrier without the gene (D45)
same('Variant BRCA1 familial. Sa tante maternelle est porteuse. Son frère n\'est pas porteur.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat: BRCA1+ / +Frère: BRCA1-');
same('Sa mère est porteuse.', '~Mère: porteuse ! porteuse [gene]');
same('Sa sœur est non porteuse du variant familial de BRCA2.', '+Sœur: BRCA2-');
same('Sa mère, non-porteuse du variant BRCA2, a 60 ans.', '~Mère: BRCA2-, 60 ans');
same('Sa mère est porteuse saine d\'hémophilie.', '~Mère: hémophilie');
// the receptors of a breast cancer (D46); RH alone is a blood group
same('Sa sœur a eu un cancer du sein triple négatif à 40 ans.', '+Sœur: cancer sein (40 ans), RO- RP- HER2-');
same('Sa mère a eu un cancer du sein à 50 ans, RO 90 %, RP 0 %, HER2 2+.', '~Mère: cancer sein (50 ans), RO+ RP-');
same('Sa mère a eu un cancer du sein à 50 ans (RH et HER2 négatifs).', '~Mère: cancer sein (50 ans), RO- RP- HER2-');
same('Patiente de 45 ans, cancer du sein ER-positive, PR-negative, HER2 3+.', '~Consultant(e): cancer sein, RO+ RP- HER2+, 45 ans');
same('Son père est RH+.', '');
// no brother, no sister: nobody added; neither: an only child (D47)
same('Elle n\'a pas de sœur.', '');
same('Elle n\'a ni frère ni sœur.', '~Consultant(e): enfant unique');
same('Elle n\'a pas de sœur mais un frère de 40 ans.', '+Frère: 40 ans');
same('Sa mère, 60 ans, est fille unique.', '~Mère: enfant unique, 60 ans');
same('Elle a une fille unique de 10 ans.', '+Conjoint(e) / +Fille: 10 ans');
// one age each
same('Sa mère et sa sœur ont eu un cancer du sein à 45 et 38 ans.', '+Sœur: cancer sein (38 ans) / ~Mère: cancer sein (45 ans)');
same('Sa mère et sa sœur ont eu un cancer du sein, respectivement à 45 et 38 ans.', '+Sœur: cancer sein (38 ans) / ~Mère: cancer sein (45 ans)');

// ---- outside cancer genetics (corpus 301 to 320): who the first words are about, an affected relative, a couple, numbers that are no ages
same('Garçon de 5 ans adressé pour une épilepsie. Un frère de 2 ans.', '~Consultant(e): homme, épilepsie, 5 ans / +Frère: 2 ans');
same('Fille de 12 ans : asthme. Fils de 8 ans.', '+Conjoint(e) / +Fille: asthme, 12 ans / +Fils: 8 ans');         // a list of relatives
same('Nourrisson de 4 mois, hypotonie. Une fausse couche en 2023.', '~Consultant(e): 4 mois / +FCS');
unit('the pregnancies told of a child are the mother\'s', () => {
  const p = plan('Nourrisson de 4 mois, hypotonie. Une fausse couche en 2023.'), f = row(p, 'FCS');
  expect(f && f.MothID === '3' && f.FathID === '2' && p.rows.length === 4, JSON.stringify(p.rows));
});
same('Léo est né le 12/03/2019, il consulte pour une épilepsie.', '~Consultant(e): homme, épilepsie, Léo, né(e) le 12/03/2019 (7 ans)');
same('Il vient pour un test présymptomatique de la maladie de Huntington. Son père est atteint, début des symptômes à 45 ans.', '~Père: maladie de Huntington (45 ans)');   // D51, D52
same('Suspicion de syndrome de Marfan. Son père a 45 ans.', '~Père: 45 ans ! Suspicion de syndrome de Marfan [suspected]');
same('Sa mère a un cancer du sein à 45 ans. Sa tante maternelle a un diabète. Son oncle maternel est atteint.',
  '+Grand-Père mat / +Grand-Mère mat / +Tante mat: diabète / +Oncle mat / ~Mère: cancer sein (45 ans) ! Son oncle maternel est atteint [orphan]');      // of what?
same('Son père n\'est pas atteint.', '');
same('Deux sœurs : l\'une est atteinte d\'une épilepsie, l\'autre a 58 ans.', '+Sœur: épilepsie / +Sœur2: 58 ans');
same('Sa mère est conductrice (délétion du gène DMD).', '~Mère: conductrice : délétion du gène DMD');
same('Sa mère a une prémutation FMR1 (85 CGG).', '~Mère: prémutation FMR1, FMR1 85 CGG');
same('Elle est porteuse d\'une translocation t(11;22)(q23;q11).', '~Consultant(e): translocation t(11;22)(q23;q11)');
same('Elle a un fils de 5 ans. Le père du fœtus a 40 ans.', '+Conjoint(e): 40 ans / +Fils: 5 ans');
same('Elle a une fille de 3 ans. Son conjoint, 32 ans, a une épilepsie.', '+Conjoint(e): épilepsie, 32 ans / +Fille: 3 ans');
same('Elle a 30 ans et son mari 32 ans.', '~Consultant(e): 30 ans ! et son mari [relative]');                            // no couple in the tree
same('Son père est décédé de mort subite à 39 ans.', '~Père: mort subite, décédé(e) (39 ans)');
same('Son frère est décédé à 7 mois d\'une amyotrophie spinale.', '+Frère: amyotrophie spinale (7 mois), décédé(e) (7 mois)');
same('Sa sœur a perdu un enfant à 3 jours de vie.', '+Sœur / +Conjoint(e) de Sœur / +Neveu/nièce: décédé(e) (3 jours)');
unit('the pregnancies of a sister told with her children are hers', () => {
  for (const [t, kid] of [['Sa sœur a un fils et a fait 2 fausses couches.', 'Neveu'], ['Sa sœur a eu un enfant trisomique et une fausse couche.', 'Neveu/nièce']]) {
    const p = plan(t), f = p.rows.filter(r => /^FCS/.test(r.Name)), k = row(p, kid);
    expect(f.length === (/2 fausses/.test(t) ? 2 : 1) && f.every(r => r.MothID === k.MothID && r.FathID === k.FathID), t + ' ' + JSON.stringify(p.rows.map(r => [r.Name, r.FathID, r.MothID])));
  }
});
same('Couple adressé pour fausses couches à répétition. Madame, 34 ans.', '~Consultant(e): 34 ans ! fausses couches à répétition [orphan]');
same('Son frère a une myopathie de Duchenne.', '+Frère: myopathie de Duchenne');
same('Sa mère est dialysée depuis l\'âge de 52 ans, greffée à 56 ans.', '~Mère: dialysée depuis l\'âge de 52 ans, greffée à 56 ans');
same('2 filles 22 et 19 ans.', '+Conjoint(e) / +Fille: 22 ans / +Fille2: 19 ans');
unit('the year of a diagnosis as it is written, kept for the clinical history', () => {
  const r = planFamilyText(fr.D, parseFamilyText('Madame DURAND Anne, née le 12/04/1981, cancer du sein diagnostiqué en mars 2026.'), { L: fr.L, cancerKeys: fr.K, year: 2026, today: new Date('2026-11-11') }).rows[0];
  expect(String(r.Age1) === '44' && r.cancer_sein_diagnosis_year === '2026', JSON.stringify(r));
});

// general genetics, D69 to D74: what is said of someone by the one before, signs between brackets, a disease alone in a sentence
same('Test présymptomatique de la maladie de Huntington. Son père est atteint (chorée depuis 5 ans, troubles cognitifs), son frère aussi.', '+Frère: maladie de Huntington / ~Père: maladie de Huntington, chorée, troubles cognitifs');
same('Conseil génétique pour une myopathie facio-scapulo-humérale. Son père est atteint (diagnostic à 52 ans). Son frère, 40 ans, de même.', '+Frère: myopathie facio-scapulo-humérale, 40 ans / ~Père: myopathie facio-scapulo-humérale (52 ans)');
same('Sa sœur va bien, son frère aussi.', '+Sœur / +Frère');
same('Sa mère est décédée d\'un cancer du sein à 50 ans, sa sœur aussi.', '+Sœur / ~Mère: cancer sein (50 ans), décédé(e) (50 ans) ! sa sœur aussi [orphan]');
same('Garçon de 5 mois. Amyotrophie spinale de type 1. Un frère de 3 ans, décédé à J12.', '~Consultant(e): homme, amyotrophie spinale de type 1, 5 mois / +Frère: décédé(e) (à J12)');
same('Fille de 8 ans adressée pour petite taille. Syndrome de Turner exclu.', '~Consultant(e): 8 ans ! Syndrome de Turner exclu [orphan]');
same('Sa mère est porteuse de la mutation R117H.', '~Mère: porteuse de la mutation R117H');
same('Son frère a une dystrophie myotonique de type 2.', '+Frère: dystrophie myotonique de type 2');

// the operations, the MMR / MSI of a tumour and the polyps: D75 to D80. The words of the preview, and what the row holds,
// told as in the clinical history (js/oncology.js)
const onco = require('../../js/oncology.js');
const recorded = (text, name, expected) => unit('recorded: ' + short(text), () => {
  const p = plan(text), was = global.lang;
  global.lang = fr.L;
  const got = onco.sentences(row(p, name)).join(' ');
  global.lang = was;
  expect(got === expected, '\n       got      ' + got + '\n       expected ' + expected);
  const twice = plan(text, fr, p.rows), kept = r => JSON.stringify([r.surgeries, r.tumours, r.polyps_note]);      // D4
  p.rows.forEach(r => expect(kept(twice.rows.find(x => x.IndivID === r.IndivID)) === kept(r), ' applied twice: ' + r.Name));
});
same('Sa mère a refusé une hystérectomie. Sa sœur envisage une annexectomie prophylactique à 40 ans.',
  '+Sœur: envisage une annexectomie prophylactique à 40 ans / ~Mère: a refusé une hystérectomie');
same('La mastectomie prophylactique a été proposée. Sa sœur n\'a pas eu d\'annexectomie.',
  '+Sœur');
recorded('Sa sœur a eu une mastectomie bilatérale en 2012 et une annexectomie gauche à 40 ans.', 'Sœur',
  'Chirurgie : mastectomie bilatérale en 2012 ; annexectomie gauche à 40 ans.');
recorded('Sa mère a eu une hystérectomie totale avec annexectomie bilatérale à 49 ans pour cancer de l\'endomètre.', 'Mère',
  'Chirurgie : hystérectomie à 49 ans (traitement, totale) ; annexectomie bilatérale à 49 ans (traitement).');
recorded('Sa sœur a eu une double mastectomie de réduction de risque à 43 ans et une hémicolectomie droite à 50 ans.', 'Sœur',
  'Chirurgie : mastectomie bilatérale à 43 ans (réduction de risque) ; colectomie à 50 ans (hémicolectomie droite).');
recorded('Mr Doe, 50, has familial adenomatous polyposis with hundreds of adenomas. He underwent total proctocolectomy at 22.', 'Consultant(e)',
  'Chirurgie : colectomie à 22 ans (proctocolectomy). Polypes : hundreds of adenomas.');
recorded('Monsieur X, 47 ans, a eu un cancer du côlon à 45 ans, perte de MLH1 et PMS2, expression conservée de MSH2 et MSH6. La mutation BRAF V600E n\'a pas été retrouvée. L\'hyperméthylation du promoteur MLH1 n\'a pas été recherchée.', 'Consultant(e)',
  'Tumeur (cancer colon à 45 ans) : perte de MLH1 et PMS2, MSH2 et MSH6 conservées, BRAF V600E absente.');
recorded('Son père a eu un cancer du côlon à 45 ans. Il n\'a pas été retrouvé de perte d\'expression des protéines MLH1, MSH2, MSH6 et PMS2. Pas d\'instabilité des microsatellites.', 'Père',
  'Tumeur (cancer colon à 45 ans) : quatre protéines MMR conservées, MSS.');
recorded('Son père a eu un cancer du côlon à 45 ans, dMMR (MLH1-/PMS2-).', 'Père',
  'Tumeur (cancer colon à 45 ans) : perte de MLH1 et PMS2.');
same('Son père a eu un cancer du côlon à 45 ans : perte de MSH2 et MSH6. Il est porteur de la mutation MSH2. Sa sœur n\'est pas porteuse.',
  '+Sœur: MSH2- / ~Père: cancer colon (45 ans), MSH2+, perte MSH2/MSH6');
same('Son père a une tumeur MSI du côlon diagnostiquée à 39 ans.',
  '~Père: cancer colon (39 ans), MSI');
same('Son père a eu un cancer de l\'estomac à 58 ans et un cancer du côlon à 62 ans. Tumeur MSI.',
  '~Père: cancer estomac (58 ans), cancer colon (62 ans), MSI');
recorded('Son père a eu un cancer de l\'estomac à 58 ans et un cancer du côlon à 62 ans. Tumeur MSI.', 'Père',
  '');
recorded('Mr Doe, 50, had colon cancer at 48. There was no evidence of microsatellite instability. MSI testing of his father was not performed.', 'Consultant(e)',
  'Tumeur (cancer colon à 48 ans) : MSS.');
same('Son frère, 42 ans, a eu une dizaine d\'adénomes coliques. Son père a eu 2 polypes de l\'estomac. Sa mère a de nombreux polypes nasaux.',
  '+Frère: polypes, une dizaine d\'adénomes coliques, 42 ans / ~Père: polypes, 2 polypes / ~Mère: polypes');
same('Her brother 48 polyps',
  '+Frère: polypes, 48 ans');

// a result between the cancer and its age: the cancer, its age and the rest stay as they were
same('Son père a eu un cancer du côlon MSI à 50 ans.', '~Père: cancer colon (50 ans), MSI');
same('Son père a eu un cancer du côlon avec perte de MSH6 à 50 ans, décédé à 60 ans.', '~Père: cancer colon (50 ans), perte MSH6, décédé(e) (60 ans)');
same('Mme X, 60 ans, a eu un adénocarcinome colique MSI, BRAF V600E muté, à 55 ans.', '~Consultant(e): cancer colon (55 ans), MSI, BRAF V600E présente, 60 ans');
same('Her father had colon cancer, MSI-H, at 50.', '~Père: cancer colon (50 ans), MSI');
unit('a result of the tumour written before the age, in every text of the corpus: nothing else changes', () => {
  const dir = path.join(__dirname, 'free-text-corpus'), wrong = [];
  const added = /^(?:MSI|MSS|dMMR.*|quatre protéines.*)$/;
  const read = (t) => { const p = plan(t); return p.lines.map(l => l.name + ': ' + l.details.filter(d => !added.test(d)).join(', ')).concat(p.unhandled.map(u => u.reason)).join('\n'); };
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^\d+-.*\.txt$/.test(f) || /expected/.test(f)) continue;
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    if (/\b(?:MSI|MSS|p?d?MMR|MLH1|MSH[26]|PMS2)\b|microsat/i.test(t)) continue;
    for (const [re, results] of [[/(?:cancer|carcinome|K) (?:du |de la |de l['’])?(?:sein|côlon|ovaire|endomètre|prostate|estomac)(?=,? (?:à|vers) \d+)/g, [' MSI', ' pMMR', ' dMMR']],
                                 [/(?:breast|ovarian|colon|bowel|endometrial) cancer(?= at \d+)/g, [' (MSI-H)', ' MSS']]])
      for (const m of t.matchAll(re)) for (const r of results) {
        const at = m.index + m[0].length; n++;
        if (read(t.slice(0, at) + r + t.slice(at)) !== read(t)) wrong.push(f + ': …' + t.slice(m.index, at) + r);
      }
  }
  expect(n > 300 && !wrong.length, ' ' + n + ' read, ' + wrong.length + ' changed: ' + wrong.slice(0, 5).join(' | '));
});
// D82: the return or the spread of a cancer, with its age: in the comment, never the age today nor the age of a disease
same('Sa mère a eu un cancer du sein à 48 ans, récidive à 55 ans.', '~Mère: cancer sein (48 ans), récidive à 55 ans');
same('Sa mère, 70 ans, a eu un cancer du sein à 48 ans avec une récidive axillaire précoce à 50 ans, HTA.', '~Mère: cancer sein (48 ans), HTA, récidive axillaire précoce à 50 ans, 70 ans');
same('Son père a eu un cancer du côlon à 48 ans, métastases hépatiques à 55 ans, décédé à 57 ans.', '~Père: cancer colon (48 ans), métastases hépatiques à 55 ans, décédé(e) (57 ans)');
same('Sa mère a eu un cancer du sein à 48 ans. Récidive à 55 ans.', '~Mère: cancer sein (48 ans), Récidive à 55 ans');
same('Sa mère a eu un cancer du sein à 48 ans, sans récidive à 5 ans.', '~Mère: cancer sein (48 ans)');
same('Sa mère a eu un cancer du sein à 48 ans, non récidivé, 60 ans.', '~Mère: cancer sein (48 ans), 60 ans');
same('Sa mère a eu un cancer du sein à 48 ans, récidive à 2 cm de la première tumeur.', '~Mère: cancer sein (48 ans)');
same('Sa mère a eu une récidive à 55 ans d\'un cancer du sein.', '~Mère: cancer sein (55 ans)');       // the only age said: as before
same('Sa mère est décédée de métastases à 55 ans d\'un cancer du sein.', '~Mère: cancer sein (55 ans), décédé(e) (55 ans)');
same('Her mother had breast cancer at 48, recurrence at 55.', '~Mère: cancer sein (48 ans), recurrence at 55');
unit('a relapse written after a cancer and its age, in every text of the corpus: nothing else changes', () => {
  const dir = path.join(__dirname, 'free-text-corpus'), wrong = [];
  const read = (t) => { const p = plan(t); return p.lines.map(l => l.name + ': ' + l.details.filter(d => !/^récidive à \d+ ans$/.test(d)).join(', ')).concat(p.unhandled.map(u => u.reason)).join('\n'); };
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!/^\d+-.*\.txt$/.test(f) || /expected/.test(f)) continue;
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    // (not in a list of people or of ages after one cancer: "chez son père à 52 ans et chez sa GMP à 81 ans", "à 62 ans et 79 ans")
    for (const m of t.matchAll(/(?:cancer|carcinome|K) (?:du |de la |de l['’])?(?:sein|côlon|ovaire|endomètre|prostate|estomac)[^.;\n()0-9]{0,15} à (\d\d) ans(?=[,.;\n])/g)) {
      if (/\b(?:chez|père|mère)\b/.test(m[0])) continue;
      const at = m.index + m[0].length; n++;
      if (read(t.slice(0, at) + ', récidive à ' + (+m[1] + 3) + ' ans' + t.slice(at)) !== read(t)) wrong.push(f + ': ' + m[0]);
    }
  }
  expect(n > 60 && !wrong.length, ' ' + n + ' read, ' + wrong.length + ' changed: ' + wrong.slice(0, 5).join(' | '));
});
// an operation as a participle: done, at that age
recorded('Sa sœur a été mastectomisée à 45 ans.', 'Sœur', 'Chirurgie : mastectomie à 45 ans.');
recorded('Sa sœur, mastectomisée des deux côtés à 45 ans, est porteuse d\'une mutation BRCA1.', 'Sœur', 'Chirurgie : mastectomie bilatérale à 45 ans.');
recorded('Il a une sœur de 48 ans, hystérectomisée à 45 ans pour un cancer de l\'endomètre.', 'Sœur', 'Chirurgie : hystérectomie à 45 ans (traitement).');
same('Sa mère a été thyroïdectomisée à 45 ans.', '~Mère: thyroïdectomisée à 45 ans');
same('Sa sœur, non hystérectomisée, 50 ans.', '+Sœur: 50 ans');
// D83: "son fils" after a relative: that relative's, unless the two ages say it cannot be
same('Sa fille de 36 ans est BRCA2 négative, son fils de 33 ans n\'a pas été testé.', '+Conjoint(e) / +Fille: BRCA2-, 36 ans / +Fils: 33 ans');
same('Sa sœur, 40 ans, va bien, sa fille, 35 ans, aussi.', '+Sœur: 40 ans / +Conjoint(e) / +Fille: 35 ans');
same('Sa sœur de 60 ans a une épilepsie, son fils de 33 ans va bien.', '+Sœur: épilepsie, 60 ans / +Conjoint(e) de Sœur / +Neveu: 33 ans');

// D84: a sentence that opens with the death: of the person the sentence before was about; listed when it cannot be told
same('Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans.', '~Mère: cancer sein (48 ans), décédé(e) (57 ans)');
same('Mère : cancer du sein à 48 ans. DCD en 2015. Père : 70 ans.', '~Mère: cancer sein (48 ans), décédé(e) en 2015 / ~Père: 70 ans');
same('Mère : cancer du sein à 48 ans. DC à 57 ans.', '~Mère: cancer sein (48 ans), décédé(e) (57 ans)');
same('Sa mère a eu un cancer du sein à 48 ans ; est décédée à 57 ans d\'un AVC.', '~Mère: cancer sein (48 ans), AVC (57 ans), décédé(e) (57 ans)');
same('Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans des suites de son cancer.', '~Mère: cancer sein (48 ans), décédé(e) (57 ans)');
same('Sa mère a eu un cancer du sein à 48 ans. Elle est décédée à 57 ans de ce cancer.', '~Mère: cancer sein (48 ans), décédé(e) (57 ans)');
same('Son frère a eu un cancer du côlon à 40 ans et sa sœur un cancer du sein à 45 ans. Décédée à 50 ans.', '+Frère: cancer colon (40 ans) / +Sœur: cancer sein (45 ans), décédé(e) (50 ans)');
same('Her mother had breast cancer at 48. Died at 57.', '~Mère: cancer sein (48 ans), décédé(e) (57 ans)');
same('Son frère va bien. Décédée à 45 ans.', '+Frère ! Décédée à 45 ans [orphan]');                                       // not him
same('Mme X, 60 ans, a eu un cancer du sein à 48 ans. Décédée à 57 ans.', '~Consultant(e): cancer sein (48 ans), 60 ans ! Décédée à 57 ans [orphan]');   // never the index case
same('Sa mère, 70 ans, a eu un cancer du sein à 48 ans. Décédée à 57 ans.', '~Mère: cancer sein (48 ans), 70 ans ! Décédée à 57 ans [orphan]');
same('Sa mère a trois sœurs. Décédée à 57 ans.', '+Grand-Père mat / +Grand-Mère mat / +Tante mat / +Tante mat2 / +Tante mat3 ! Décédée à 57 ans [orphan]');
same('Sa mère a eu un cancer du sein à 48 ans.\nDécédée à 57 ans.', '~Mère: cancer sein (48 ans) ! Décédée à 57 ans [orphan]');   // another line: not sure
same('Sa mère a eu un cancer du sein à 48 ans. Non décédée.', '~Mère: cancer sein (48 ans)');

// "dMMR", no protein named: in the comment
same('Son père a eu un cancer du côlon à 50 ans. Tumeur dMMR.', '~Père: cancer colon (50 ans), dMMR');
same('Son père a eu un cancer du côlon à 50 ans, MMR déficient, et un cancer de la prostate à 60 ans.', '~Père: cancer colon (50 ans), cancer prostate (60 ans), dMMR (cancer colon)');
same('Son père a eu un cancer du côlon à 50 ans, dMMR. L\'IHC montre une perte de MSH2 et MSH6.', '~Père: cancer colon (50 ans), perte MSH2/MSH6');
same('Son père a eu un cancer du côlon à 50 ans. Recherche de dMMR en cours.', '~Père: cancer colon (50 ans)');
same('Mr Doe, 50, had colon cancer at 48. The tumor was mismatch repair deficient (dMMR).', '~Consultant(e): homme, cancer colon (48 ans), dMMR, 50 ans');

// ---- letters of a consultation (D85 to D91, texts 369 to 377)
// D85: a child whose parent is not said is listed, never given to the index case
same('Père né en 1950. Remarié, 2 enfants.\nMère née en 1951.', '~Père: né(e) en 1950 / ~Mère: né(e) en 1951 ! 2 enfants [whoseChild]');
same('Sa sœur a un cancer du sein. 2 enfants.', '+Sœur: cancer sein ! 2 enfants [whoseChild]');
same('Zoé a 2 filles. Sa mère va bien.', ' ! Zoé a 2 filles [whoseChild]');
same('Sa sœur Marie a eu un cancer du sein. Marie a 2 filles.', '+Sœur: cancer sein, Marie / +Conjoint(e) de Sœur / +Nièce / +Nièce2');
same('Mme DUPONT Marie née le 01/02/1970. Marie a 2 filles.', '~Consultant(e): DUPONT Marie, né(e) le 01/02/1970 (56 ans) / +Conjoint(e) / +Fille / +Fille2');
same('Un frère de 40 ans, une sœur de 38 ans, 2 enfants.', '+Frère: 40 ans / +Sœur: 38 ans / +Conjoint(e) / +Enfant / +Enfant2');
same('Mme DUPONT Marie née le 01/02/1970. Sa fille née en 1965 a eu un cancer du sein.', '~Consultant(e): DUPONT Marie, né(e) le 01/02/1970 (56 ans) ! Sa fille née en 1965 a eu un cancer du sein [generation]');
// D86: "Enfants : …" names them all
same('Elle est venue avec sa fille Léa, 12 ans.\nEnfants : 2 filles de 12 et 9 ans.', '+Conjoint(e) / +Fille: Léa, 12 ans / +Fille2: 9 ans');
same('Elle a deux enfants. Son fils a eu une leucémie à 6 ans.\nEnfants : 1 fils né en 2005 et 1 fille née en 2008.', '+Conjoint(e) / +Fils: leucémie (6 ans), né(e) en 2005 / +Fille: né(e) en 2008');
// D87: the family of the partner
same('Conjoint : né en 1968. Son père a eu un cancer du côlon à 60 ans.\nEnfants : 2 filles.', '+Conjoint(e): né(e) en 1968 / +Fille / +Fille2 ! Son père a eu un cancer du côlon à 60 ans [relative]');
// D88: after the bracket of her children, the sister again
same('Sa sœur Anne (1 fille de 10 ans) a eu un cancer du sein à 40 ans.', '+Sœur: cancer sein (40 ans), Anne / +Conjoint(e) de Sœur / +Nièce: 10 ans');
same('Une sœur (2 enfants), 45 ans, cancer du sein à 40 ans.', '+Sœur: cancer sein (40 ans), 45 ans / +Conjoint(e) de Sœur / +Neveu/nièce / +Neveu/nièce2');
same('2 sœurs nées en 1950 (1 fils) et 1953 (2 filles, cancer du sein à 50 ans).', '+Sœur: né(e) en 1950 / +Sœur2: cancer sein (50 ans), né(e) en 1953 / +Conjoint(e) de Sœur / +Neveu / +Conjoint(e) de Sœur2 / +Nièce / +Nièce2');
// D89: "indemne de cancer"; the reason of the consultation is the cancer dated below
same('Père né en 1950, indemne de tout cancer. Mère non indemne de cancer du sein.', '~Père: né(e) en 1950 / ~Mère: cancer sein');
same('Il est adressé pour un cancer du côlon. Il a eu un cancer du côlon à 50 ans et un cancer de la prostate à 60 ans.', '~Consultant(e): homme, cancer colon (50 ans), cancer prostate (60 ans)');
// D90: a decade in figures or in words (D9)
same('Mère : cancer du sein 60aine. Père décédé dans la quarantaine d\'un cancer du poumon.', '~Mère: cancer sein (60 ans) / ~Père: cancer poumon (40 ans), décédé(e) (40 ans)');
same('Sa mère a une trentaine de polypes. Son père a eu 10 à 12 polypes.', '~Mère: polypes, une trentaine de polypes / ~Père: polypes, 10 à 12 polypes');
same('Goitre opéré à 45 ans chez la mère.', '~Mère: Goitre (45 ans)');
same('Mère née en 1950, goitre opéré à 45 ans, maladie de Raynaud.', '~Mère: goitre (45 ans), maladie de Raynaud, né(e) en 1950');
// D92: the disease before the relative, without "chez"
same('K œsophage père', '~Père: K œsophage');
same('K œsophage du père', '~Père: K œsophage');
same('K œsophage père, K sein mère', '~Père: K œsophage / ~Mère: cancer sein');
same('ATCD familiaux : K sein mère 50 ans, K œsophage père', '~Mère: cancer sein (50 ans) / ~Père: K œsophage');
same('Mère K sein 50 ans, K œsophage père', '~Mère: cancer sein (50 ans) / ~Père: K œsophage');
same('Antécédents familiaux : cancer du sein (mère à 50 ans), cancer du côlon (père à 60 ans)', '~Mère: cancer sein (50 ans) / ~Père: cancer colon (60 ans)');
same('K sein mère DCD 60 ans, K côlon père', '~Mère: cancer sein, décédé(e) (60 ans) / ~Père: cancer colon');
same('Cancer du sein mère cancer du côlon père', '~Mère: cancer sein / ~Père: cancer colon');
same('K sein, mère K ovaire', '~Mère: cancer ovaire ! K sein, [orphan]');
same('K sein sœur (2 filles), K côlon père', '+Sœur: cancer sein / +Conjoint(e) de Sœur / +Nièce / +Nièce2 / ~Père: cancer colon');
same('1 frère décédé à 64 ans, infarctus (2 fils).', '+Frère: infarctus (64 ans), décédé(e) (64 ans) / +Conjoint(e) de Frère / +Neveu / +Neveu2');
// D93: one age, or one year, for several organs
same('Sa sœur a eu un cancer du sein et des ovaires à 48 ans.', '+Sœur: cancer sein (48 ans), cancer ovaire (48 ans)');
same('Mère née en 1945, cancer du sein, du côlon et de l\'ovaire en 1995.', '~Mère: cancer sein (50 ans), cancer colon (50 ans), cancer ovaire (50 ans), né(e) en 1945');
same('Mère : cancer du sein à 40 ans, du côlon et de l\'ovaire à 45 ans.', '~Mère: cancer sein (40 ans), cancer colon (45 ans), cancer ovaire (45 ans)');
same('Mère : cancer du sein à 47 ans et de l\'ovaire à 61 ans.', '~Mère: cancer sein (47 ans), cancer ovaire (61 ans)');
same('Père : carcinome du nez, de la joue et du cuir chevelu à 70 ans.', '~Père: carcinome du nez, de la joue et du cuir chevelu (70 ans)');
// D94: the personal history, one line for each date, without a full stop
same('Histoire personnelle :\n1997 (12 ans) psoriasis\n2026 mars (36 ans) : cancer du sein', '~Consultant(e): psoriasis (12 ans), cancer sein (36 ans)');
same('Elle consulte pour un cancer du sein.\nHistoire personnelle :\nMigraine\n2026 mars (36 ans) : cancer du sein', '~Consultant(e): cancer sein (36 ans), Migraine');
same('Histoire personnelle :\n2020 mars (40 ans) cancer du sein droit\n05/2023 (43 ans) cancer du sein gauche', '~Consultant(e): cancer sein (40 ans), cancer sein2 (43 ans)');
same('Mme DUPONT Marie née le 24/12/1988.\nHistoire personnelle :\n2026 : cancer du sein', '~Consultant(e): DUPONT Marie, né(e) le 24/12/1988 (37 ans), cancer sein (37 ans)');   // not older than today
same('Histoire personnelle :\n2020 (40 ans) : migraine\nMère : cancer du sein\n52 ans : chimiothérapie', '~Consultant(e): migraine (40 ans) / ~Mère: cancer sein (52 ans)');   // a relative: the line goes on, as before
same('Sa mère a eu un cancer du sein en\n2010 (58 ans), décédée en 2015.', '~Mère: cancer sein (58 ans), décédé(e) en 2015');
// D95: suspected, or not confirmed
same('Histoire personnelle :\nSuspicion de lupus non confirmée\n2020 (40 ans) : migraine', '~Consultant(e): migraine (40 ans) ! Suspicion de lupus non confirmée [suspected]');
same('Histoire personnelle :\nLupus infirmé', ' ! Lupus infirmé [suspected]');
same('Histoire personnelle :\nCancer du sein à 45 ans, métastases écartées.', '~Consultant(e): cancer sein (45 ans)');
// D96: the receptors said in the personal history, of the only breast cancer
same('Histoire personnelle :\n2025 (52 ans) : cancer du sein triple négatif.', '~Consultant(e): cancer sein (52 ans), RO- RP- HER2-');
same('Histoire personnelle :\n2015 (42 ans) : cancer du sein droit.\n2025 (52 ans) : cancer du sein gauche triple négatif.', '~Consultant(e): cancer sein (42 ans), cancer sein2 (52 ans)');
unit('a fourth disease, in the comment, applied twice (D4): once', () => {
  const t = 'Mère née en 1950, fibrome, diabète, asthme, psoriasis.', p = plan(t), q = plan(t, fr, p.rows);
  expect(row(q, 'Mère').comment === 'psoriasis', row(q, 'Mère').comment);
});
unit('"dMMR": in the comment, once when the text is applied twice', () => {
  const t = 'Son père a eu un cancer du côlon à 50 ans, dMMR.', a = plan(t), b = plan(t, fr, a.rows);
  expect(row(a, 'Père').comment === 'dMMR' && !row(a, 'Père').tumours && row(b, 'Père').comment === 'dMMR', JSON.stringify([row(a, 'Père'), row(b, 'Père')]));
});

// D97: "cas index" said of a relative: his or hers, here and further on; not said of whom: listed, never the patient's
same('Patiente de 40 ans. Sa sœur, cas index, a eu un cancer du sein à 38 ans.', '+Sœur: cancer sein (38 ans) / ~Consultant(e): 40 ans');
same('Patiente de 40 ans. Sa sœur Julie, cas index, a eu un cancer du sein à 38 ans.', '+Sœur: cancer sein (38 ans), Julie / ~Consultant(e): 40 ans');
same('Patiente de 40 ans. Sa mère, qui est le cas index, a eu un cancer du sein à 45 ans.', '~Consultant(e): 40 ans / ~Mère: cancer sein (45 ans)');
same('Patiente de 40 ans. Le cas index a eu un cancer du sein à 38 ans, c\'est sa sœur.', '+Sœur: cancer sein (38 ans) / ~Consultant(e): 40 ans');
same('Patiente de 40 ans. Le cas index est sa sœur. Le cas index a eu un cancer du sein à 38 ans.', '+Sœur: cancer sein (38 ans) / ~Consultant(e): 40 ans');
same('Patiente de 40 ans. Le cas index est sa mère, qui a eu un cancer du sein à 45 ans. Elle est porteuse d\'une variation BRCA1.', '~Consultant(e): 40 ans / ~Mère: cancer sein (45 ans), BRCA1+');
same('Patiente de 40 ans. Variation BRCA2 identifiée chez le cas index.', '~Consultant(e): 40 ans ! chez le cas index Variation BRCA2 identifiée [familyIndex]');
same('Patiente de 40 ans. Le cas index est sa cousine. La mère du cas index a eu un cancer du sein à 60 ans.',
  '~Consultant(e): 40 ans ! Le cas index est sa cousine [relative] | La mère du cas index a eu un cancer du sein à 60 ans [familyIndex]');
same('A 40-year-old woman. Her sister, the index case, had breast cancer at 38.', '+Sœur: cancer sein (38 ans) / ~Consultant(e): 40 ans');
// still the person seen: said of the patient, nobody else named, or one of a list
same('Madame DURAND est le cas index de la famille. Elle a eu un cancer du sein à 45 ans.', '~Consultant(e): DURAND, cancer sein (45 ans)');
same('Mme DURAND, 40 ans, cas index, a eu un cancer du sein à 38 ans. Le cas index a une sœur.', '~Consultant(e): DURAND, cancer sein (38 ans), 40 ans / +Sœur');
same('La mère du cas index a eu un cancer du sein à 60 ans.', '~Mère: cancer sein (60 ans)');
same('Sa mère, le cas index et sa sœur ont eu un cancer du sein.', '+Sœur: cancer sein / ~Mère: cancer sein / ~Consultant(e): cancer sein');
same('Père 70 ans, cas index 45 ans, sœur 40 ans.', '+Sœur: 40 ans / ~Père: 70 ans / ~Consultant(e): 45 ans');
// D98: a question, not a result
same('M. GARNIER, 52 ans, souhaite savoir s\'il est porteur de la variation MSH2.', '~Consultant(e): homme, GARNIER, 52 ans');
same('Mme DURAND, 40 ans, veut savoir si elle a hérité de la variation BRCA1.', '~Consultant(e): DURAND, 40 ans');
same('Sa sœur a été testée, elle est porteuse de la variation BRCA1.', '+Sœur: BRCA1+');

// D99: "elle", "il" right after a relative who has no place in the tree: of that relative, listed, never the patient's
same('Mme DURAND, 40 ans. Sa cousine a eu un cancer du sein à 38 ans. Elle est décédée à 45 ans.',
  '~Consultant(e): DURAND, 40 ans ! Sa cousine a eu un cancer du sein à 38 ans [relative] | Elle est décédée à 45 ans [relative]');
same('Mme DURAND, 40 ans. Une cousine maternelle a un cancer du sein. Elle est porteuse d\'une variation BRCA1.',
  '~Consultant(e): DURAND, 40 ans ! Une cousine maternelle a un cancer du sein [relative] | Elle est porteuse d\'une variation BRCA1 [relative]');
same('Mme DURAND, 40 ans. Le père de son conjoint a eu un cancer. Il est décédé à 45 ans.',
  '~Consultant(e): DURAND, 40 ans ! Le père de son conjoint a eu un cancer [relative] | Il est décédé à 45 ans [relative]');
same('Mme DURAND, 40 ans. Elle a une cousine atteinte d\'un cancer du sein. Elle est décédée à 45 ans.',
  '~Consultant(e): DURAND, 40 ans ! une cousine atteinte d\'un cancer du sein [relative] | Elle est décédée à 45 ans [relative]');
same('A 40-year-old woman. Her cousin had breast cancer at 38. She died at 45.',
  '~Consultant(e): 40 ans ! Her cousin had breast cancer at 38 [relative] | She died at 45 [relative]');
// still the patient: she is seen, she was the one spoken of, or of the other sex
same('Mme DURAND, 40 ans. Sa cousine a eu un cancer du sein. Elle consulte pour un avis. Elle a eu un cancer du sein à 39 ans.',
  '~Consultant(e): DURAND, cancer sein (39 ans), 40 ans ! Sa cousine a eu un cancer du sein [relative]');
same('Mme DURAND, 40 ans, adressée par sa cousine. Elle a eu un cancer du sein à 38 ans.',
  '~Consultant(e): DURAND, cancer sein (38 ans), 40 ans ! sa cousine [relative]');
same('M. DURAND, 40 ans. Sa cousine a eu un cancer du sein à 38 ans. Il a un frère.',
  '~Consultant(e): homme, DURAND, 40 ans / +Frère ! Sa cousine a eu un cancer du sein à 38 ans [relative]');

// D100: "antécédents familiaux de…", "family history of…": of the family, never of the person seen; listed unless it is told of relatives
same('Mme DURAND, 40 ans, vue pour des antécédents familiaux de cancer du sein.',
  '~Consultant(e): DURAND, 40 ans ! antécédents familiaux de cancer du sein [orphan]');
same('Mme DURAND, 40 ans, vue pour des antécédents familiaux de cancer du sein. Sa mère a eu un cancer du sein à 50 ans.',
  '~Consultant(e): DURAND, 40 ans / ~Mère: cancer sein (50 ans)');
same('Mme DURAND, 40 ans, vue pour une histoire familiale de maladie de Huntington. Sa mère est atteinte.',
  '~Consultant(e): DURAND, 40 ans / ~Mère: maladie de Huntington');
same('Mme DURAND, 40 ans, cancer du sein à 38 ans, sans antécédent familial de cancer.',
  '~Consultant(e): DURAND, cancer sein (38 ans), 40 ans');
same('Mme DURAND, 40 ans, vue pour des antécédents familiaux de cancer du sein et a eu un mélanome à 30 ans.',
  '~Consultant(e): DURAND, mélanome (30 ans), 40 ans ! antécédents familiaux de cancer du sein [orphan]');
same('Mme DURAND, 40 ans, vue pour des antécédents de cancer du sein dans la famille.',
  '~Consultant(e): DURAND, 40 ans ! antécédents de cancer du sein dans la famille [orphan]');
same('A 44-year-old woman was seen for a family history of breast cancer.',
  '~Consultant(e): 44 ans ! family history of breast cancer [orphan]');
same('A 44-year-old woman was seen for a family history of breast cancer in her mother at 50.',
  '~Consultant(e): 44 ans / ~Mère: cancer sein (50 ans)');
// hers too
same('Mme DURAND, 40 ans, vue pour des antécédents personnels et familiaux de cancer du sein.',
  '~Consultant(e): DURAND, cancer sein, 40 ans');
same('A 44-year-old woman seen for a personal and family history of breast cancer.',
  '~Consultant(e): cancer sein, 44 ans');

// ---- the two checks of the preview (js/free-text-check.js): the words nothing quotes, the children of the index case
const left = (text, expected, l) => unit('not used: ' + short(text), () => {
  const p = plan(text, l), u = unread(text, p), got = u.map(x => x.places.map(q => text.slice(q[0], q[1])).join('+')).join(' / ');
  expect(got === expected, '\n       got      ' + got + '\n       expected ' + expected + '\n       ' + summary(p));
});
left('Sa mère a eu un cancer du sein à 48 ans. Âgée de 70 ans.', '70 ans');
left('Son oncle maternel a eu un cancer du côlon. Né en 1950.', '1950');
left('Her brother and sister are well.', 'brother+sister', eng);
left('Sa tante maternelle a eu un cancer du sein. Porteuse BRCA2.', 'BRCA2');
left('Les enfants de sa sœur décédée ont 20 et 22 ans.', 'enfants');
// nothing to say: all read, denied, a duration, an age that repeats the date of birth, "son" of "son père", the parents
left('Sa mère a eu un cancer du sein à 48 ans. Son père va bien.', '');
left('Pas de cancer dans la famille, ni de diabète.', '');
left('Madame DUPONT Marie, née le 21/11/1960 (65 ans), suivie depuis 3 ans.', '');
left('Un frère de 40 ans, une sœur de 38 ans.', '');
left('Elle est adressée pour une prédisposition au cancer du sein.', '');
// a passage already listed as "not added" is not listed again, even put together from words apart
left('Polykystose rénale chez la mère, le frère, un cousin et ses trois enfants.', '');
left('Une cousine a eu un cancer du sein à 40 ans.', '');
unit('not used: a few words around, in the sentence; two words of one sentence are one item', () => {
  const t = 'Sa mère a eu un cancer du sein à 48 ans. Âgée de 70 ans. Rien d\'autre.', u = unread(t, plan(t));
  expect(u.length === 1 && u[0].text === 'Âgée de 70 ans.', JSON.stringify(u));
  const e = 'Her brother and sister are well.', v = unread(e, plan(e, eng));
  expect(v.length === 1 && v[0].text === 'Her brother and sister are well.' && v[0].places.length === 2, JSON.stringify(v));
});
unit('not used: accents, "œ" and "’" keep the places of the text', () => {
  const t = 'L’œuf, le cœur, l’été. Sa sœur a été opérée d’un œil. Née en 1950.';
  for (const x of unread(t, plan(t))) for (const q of x.places) expect(/^(?:1950|sœur)$/.test(t.slice(q[0], q[1])), JSON.stringify(x));
});
const kids = (text, expected, l, rows) => unit('children to confirm: ' + short(text), () => {
  const got = children(text, plan(text, l, rows)).map(c => c.names.map(n => n.text).join('+') + ' < ' + c.text).join(' / ');
  expect(got === expected, '\n       got      ' + got + '\n       expected ' + expected);
});
kids('Sa mère va bien. Elle a 2 filles et un fils. Son frère a un fils.', 'Fille+Fille2+Fils < Elle a 2 filles et un fils.');
kids('Mme X. a consulté. Mariée, une fille de 12 ans.', 'Fille < Mariée, une fille de 12 ans.');
kids('Sa fille va bien, son fils est épileptique.', 'Fille < Sa fille va bien, son fils est épileptique.');
kids('Enfants :\n- un fils de 12 ans\n- une fille de 9 ans', 'Fils < - un fils de 12 ans / Fille < - une fille de 9 ans');
kids('She has two sons.', 'Son+Son2 < She has two sons.', eng);
// not asked: a nephew, a brother, a pregnancy or a loss; a child already in the table
kids('Sa sœur a deux fils. Il a un frère.', '');
kids('Elle a fait 2 fausses couches. Elle est enceinte de 14 SA.', '');
unit('children to confirm: not asked again for a child already in the table', () => {
  const t = 'Sa fille, 12 ans, a un asthme.', a = plan(t);
  expect(children(t, a).length === 1 && children(t, plan(t, fr, a.rows)).length === 0, JSON.stringify(children(t, plan(t, fr, a.rows))));
});

// the corpus of invented histories (free-text-corpus/, plan in PLAN.md): every text read as a clinician expects
unit('free-text corpus: every text read as expected (free-text-corpus/run.js)', () => {
  const bad = require('./free-text-corpus/run.js').all().filter(c => !c.result.pass).map(c => c.name);
  expect(!bad.length, ' ' + bad.join(', ') + ' (node free-text-corpus/run.js NN for the details)');
});

let unitFailed = 0;
for (const u of units) {
  try { u.fn(); console.log('PASS text: ' + u.name); }
  catch (e) { unitFailed++; console.log('FAIL text: ' + u.name + e.message); }
}

// ---- 2. In the tool.
const tests = [];
const test = (name, lang, fn) => tests.push({ name, lang, fn });
const data = (page) => page.evaluate(() => hot.getSourceData());
const TEXT = 'Elle a 2 sœurs dont une décédée d\'un cancer du sein à 45 ans. Son père a un demi-frère paternel. Une cousine.';

test('Analyser: preview, nothing changed yet', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  const before = JSON.stringify(await data(page));
  await page.fill('#freeText', TEXT);
  await page.click('#freeTextAnalyse');
  const lines = await page.$$eval('#freeTextResult li', li => li.map(x => x.textContent));
  // "son père a un demi-frère paternel": a half-uncle, son of another partner of the paternal grandfather
  expect(lines.length === 6 && lines[0] === 'Sœur (nouveau) : cancer sein (45 ans), décédé(e) (45 ans)' && lines[5] === 'Demi-oncle pat (nouveau)', 'lines: ' + JSON.stringify(lines));
  const result = await page.textContent('#freeTextResult');
  expect(/Vérifiez avant/.test(result) && /Non ajoutés.*Une cousine/.test(result) && !/Non ajoutés.*demi-frère/.test(result), 'result: ' + result);
  expect(await page.isVisible('#freeTextApply') && await page.isVisible('#freeText'), 'apply button or text box');
  expect(JSON.stringify(await data(page)) === before, 'table changed before Ajouter');
});

test('Ajouter à l\'arbre: rows, disease, death; drawn; story written', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', TEXT);
  await page.click('#freeTextAnalyse');
  await page.click('#freeTextApply');
  await page.waitForTimeout(600);
  const d = await data(page);
  const sister = d.find(r => r.Name === 'Sœur');
  expect(sister && sister.Disease1 === 'cancer_sein' && sister.Age1 === '45' && sister.Deceased === '1' && sister.FathID === '2' && sister.MothID === '3', JSON.stringify(sister));
  // "son père a un demi-frère": a half-brother of the father -> listed, not added
  expect(!d.some(r => /Demi-frère/.test(r.Name)), 'half-brother of the father added: ' + d.map(r => r.Name));
  expect(/Ajouté à l'arbre/.test(await page.textContent('#freeTextResult')) && !(await page.isVisible('#freeTextApply')), 'done message');
  const nodes = await page.evaluate(() => document.querySelectorAll('#pedigrees svg .node').length);
  expect(nodes >= d.length, 'pedigree nodes ' + nodes + ' for ' + d.length + ' rows');
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerHTML);
  expect(/sein/.test(story) && !/undefined/.test(story), 'story: ' + story.slice(0, 300));
});

test('the oncogenetics letter pasted in: table, drawing ("mélanome: 56, 62") and text of the letter', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', COURRIER);
  await page.click('#freeTextAnalyse');
  const preview = await page.textContent('#freeTextResult');
  expect(/DUPONT Marie/.test(preview) && !/Non ajoutés/.test(preview), 'preview: ' + preview);
  await page.click('#freeTextApply'); await page.waitForTimeout(700);
  const i = (await data(page))[0];
  expect(i.civil_name === 'DUPONT Marie' && i.dbirth === '21/11/1960' && i.Yob === '1960' && i.Disease2 === 'mélanome' && i.Age2 === '62', JSON.stringify(i));
  const labels = await page.evaluate(() => $('#pedigree .indi_details').map((k, e) => e.textContent).get());
  expect(labels.includes('mélanome: 56, 62'), 'labels: ' + labels.filter(x => x).join(' | '));
  await page.evaluate(() => $('#loadStory').click());
  const story = (await page.evaluate(() => document.getElementById('story').innerHTML)).replace(/<br>/g, '\n');
  for (const want of ['Madame DUPONT Marie est née le 21/11/1960 (65 ans)', 'dans le cadre de deux mélanomes diagnostiqués en 2016 et 2022, à 56 et 62 ans',
                      // "son père a eu un lymphome. Il est décédé.": the letter does not say what he died of
                      'Son père est décédé. Il avait présenté un lymphome.', 'Sa grand-mère paternelle est décédée à 49 ans. Elle avait présenté un cancer de l\'estomac.', 'un frère décédé, ayant présenté un cancer du pancréas'])
    expect(story.includes(want), 'missing: ' + want + '\n' + story);
});

test('the telegraphic history pasted in: 34 people drawn, great-grandparents included, no error', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', TELEGRAPHIC);
  await page.click('#freeTextAnalyse');
  const preview = await page.textContent('#freeTextResult');
  expect(!/Non ajoutés/.test(preview), 'preview: ' + preview);
  await page.click('#freeTextApply'); await page.waitForTimeout(900);
  const d = await data(page), ped = await page.evaluate(() => window.__ped[window.__ped.length - 1]);
  const drawn = await page.evaluate(() => $('#pedigree .node').length);
  expect(d.length === 34 && ped.length === d.length && drawn >= d.length, 'rows ' + d.length + ', pedigree ' + ped.length + ', drawn ' + drawn);
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerHTML);
  expect(/Sa grand-mère maternelle est décédée à 78 ans/.test(story) && !/undefined/.test(story), story.slice(0, 400));
});

test('twins in the text: Option column, drawn as twins', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', 'Elle a une sœur jumelle. Elle a deux fils, de vrais jumeaux.');
  await page.click('#freeTextAnalyse'); await page.check('#freeTextChildrenOk'); await page.click('#freeTextApply'); await page.waitForTimeout(700);
  const d = await data(page);
  expect(d[0].Option === 'Jum?' && d.find(r => r.Name === 'Sœur').Option === 'Jum?' && d.filter(r => r.Option === 'JumMZ').length === 2, JSON.stringify(d.map(r => [r.Name, r.Option])));
  const ped = await page.evaluate(() => window.__ped[window.__ped.length - 1]);
  expect(ped.filter(p => p.utwin).length === 2 && ped.filter(p => p.mztwin).length === 2, JSON.stringify(ped.map(p => [p.display_name, p.mztwin, p.utwin])));
});

test('the sex of the fetus in the text: a circle with a "P", said in the clinical history', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', "Elle est enceinte de 16 SA d'une fille.");
  await page.click('#freeTextAnalyse'); await page.click('#freeTextApply'); await page.waitForTimeout(700);
  const d = await data(page), p = d.filter(r => r.Option === 'Grossesse');
  expect(p.length === 1 && p[0].Sex === 'F' && !d.some(r => /^Fille/.test(r.Name)), JSON.stringify(d.map(r => [r.Name, r.Sex, r.Option])));
  await page.evaluate(() => $('#loadStory').click());
  const story = await page.evaluate(() => document.getElementById('story').innerText);
  expect(/Grossesse en cours \(16 SA, fœtus féminin\)/.test(story), story);
});

test('half-siblings and a grandparent drawn in the pedigree', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', 'Il a un demi-frère paternel et une demi-sœur maternelle. Grand-mère paternelle : K pancréas à 70 ans.');
  await page.click('#freeTextAnalyse');
  await page.click('#freeTextApply');
  await page.waitForTimeout(600);
  const d = await data(page);
  const names = d.map(r => r.Name);
  expect(['Demi-frère pat', 'Demi-sœur mat', 'Autre conjointe du père', 'Autre conjoint de la mère', 'Grand-Mère pat'].every(n => names.includes(n)), names.join(','));
  const nodes = await page.evaluate(() => document.querySelectorAll('#pedigrees svg .node').length);
  expect(nodes >= d.length, 'pedigree nodes ' + nodes + ' for ' + d.length + ' rows');
});

test('its own section above the table, marked beta with the date; no longer in Nouvelle famille; Effacer', 'fr', async (page) => {
  const pos = await page.evaluate(() => {
    const sec = document.getElementById('freeTextPanel'), table = document.getElementById('title_table');
    return { before: !!(sec.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING), inMenu: !!document.querySelector('#dropdownFam #freeText') };
  });
  expect(pos.before && !pos.inMenu, JSON.stringify(pos));
  expect(await page.isVisible('#freeText') && await page.isVisible('#freeTextAnalyse'), 'text box not shown without opening a menu');
  const beta = await page.textContent('#freeTextBeta');
  expect(/^version bêta, encore en test, dernière mise à jour : \d\d\/\d\d\/\d{4}$/.test(beta.trim()), 'beta label: ' + beta);
  await page.fill('#freeText', 'Il a 2 frères.');
  await page.click('#freeTextAnalyse');
  await page.click('#freeTextClear');
  expect(await page.inputValue('#freeText') === '' && (await page.textContent('#freeTextResult')) === '' && !(await page.isVisible('#freeTextApply')), 'not cleared');
});

test('editing the text hides the old preview', 'fr', async (page) => {
  await page.fill('#freeText', 'Il a 2 frères.');
  await page.click('#freeTextAnalyse');
  expect(await page.isVisible('#freeTextApply'), 'no apply button');
  await page.type('#freeText', ' Sa mère');
  expect(!(await page.isVisible('#freeTextApply')) && (await page.textContent('#freeTextResult')) === '', 'old preview still shown');
});

test('a click on a detail or a name of the preview selects its words in the text, scrolled into view', 'fr', async (page) => {
  const text = 'Texte sans rapport.\n'.repeat(60) + "Sa mère a eu un cancer du sein à 48 ans.\n" + 'Autre texte.\n'.repeat(60) + 'Sa tante maternelle est décédée à 60 ans. La cousine germaine a un diabète.';
  await page.fill('#freeText', text); await page.click('#freeTextAnalyse');
  const selected = () => page.evaluate(() => { const b = document.getElementById('freeText'); return b.value.slice(b.selectionStart, b.selectionEnd); });
  const click = async (t) => { await page.locator('#freeTextResult .ft-source', { hasText: t }).first().click(); return selected(); };
  expect(await click('cancer sein (48 ans)') === 'cancer du sein à 48 ans', 'disease: ' + await selected());
  const seen = await page.evaluate(() => { const b = document.getElementById('freeText'); return [b.scrollTop, b.clientHeight, b.scrollHeight, document.activeElement === b]; });
  expect(seen[0] > 40 && seen[0] < seen[2] - seen[1] && seen[3], 'not scrolled to the middle: ' + seen);
  expect(await click('décédé(e) (60 ans)') === 'décédée à 60 ans', 'death: ' + await selected());
  expect(await click('Tante mat') === 'Sa tante maternelle', 'name: ' + await selected());
  expect(await click('La cousine germaine') === 'La cousine germaine a un diabète', 'not added: ' + await selected());
  expect(await page.isVisible('#freeTextApply') && await page.$$eval('#freeTextResult li', l => l.length) > 1, 'the preview is gone');
  await page.click('#freeTextApply');
  expect(await page.inputValue('#freeText') === text, 'the text has changed');
});

test('children of the index case: nothing added before the box is ticked; the sentence can be found in the text', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  const before = JSON.stringify(await data(page)), text = 'Sa mère va bien. Elle a deux filles de 12 et 9 ans.';
  await page.fill('#freeText', text); await page.click('#freeTextAnalyse');
  const asked = await page.textContent('.freeTextChildren');
  expect(/Enfants du consultant, à confirmer/.test(asked) && /Fille, Fille2 : « Elle a deux filles de 12 et 9 ans\. »/.test(asked), asked);
  await page.click('#freeTextApply'); await page.waitForTimeout(300);
  expect(JSON.stringify(await data(page)) === before, 'added without the confirmation');
  expect(await page.isVisible('.freeTextChildren.ft-ask') && await page.evaluate(() => document.activeElement.id === 'freeTextChildrenOk'), 'the box is not pointed out');
  await page.click('.freeTextChildren .ft-source');
  expect(await page.evaluate(() => { const b = document.getElementById('freeText'); return b.value.slice(b.selectionStart, b.selectionEnd); }) === 'Elle a deux filles de 12 et 9 ans.', 'sentence not selected');
  await page.check('#freeTextChildrenOk'); await page.click('#freeTextApply'); await page.waitForTimeout(500);
  expect((await data(page)).filter(r => /^Fille/.test(r.Name)).length === 2, JSON.stringify((await data(page)).map(r => r.Name)));
});

test('children of the index case: the text corrected or emptied, the confirmation is asked again; none without a child', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', 'Elle a un fils.'); await page.click('#freeTextAnalyse'); await page.check('#freeTextChildrenOk');
  // the preview shown again for the same text (as when the HPO catalogue comes): still ticked
  await page.click('#freeTextAnalyse');
  expect(await page.isChecked('#freeTextChildrenOk'), 'tick lost for the same text');
  await page.type('#freeText', ' Elle a une fille.'); await page.click('#freeTextAnalyse');
  expect(!(await page.isChecked('#freeTextChildrenOk')), 'still ticked for another text');
  await page.fill('#freeText', 'Le fils de sa sœur a un diabète.'); await page.click('#freeTextAnalyse');
  expect(!(await page.$('.freeTextChildren')), 'asked for a nephew');
  await page.click('#freeTextApply'); await page.waitForTimeout(400);
  expect((await data(page)).some(r => /^Neveu/.test(r.Name)), 'nephew not added');
});

test('words of the text not used: in the preview, and still there once added; a click selects them', 'fr', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', 'Sa mère a eu un cancer du sein à 48 ans. Âgée de 70 ans.'); await page.click('#freeTextAnalyse');
  const said = await page.textContent('.freeTextUnread');
  expect(said === 'Mots du texte non repris, à vérifier : « Âgée de 70 ans. »', said);
  await page.click('.freeTextUnread .ft-source');
  expect(await page.evaluate(() => { const b = document.getElementById('freeText'); return b.value.slice(b.selectionStart, b.selectionEnd); }) === '70 ans', 'words not selected');
  await page.click('#freeTextApply'); await page.waitForTimeout(400);
  expect(/Ajouté à l'arbre/.test(await page.textContent('#freeTextResult')) && await page.isVisible('.freeTextUnread'), await page.textContent('#freeTextResult'));
  await page.fill('#freeText', 'Son père a eu un cancer du côlon à 50 ans.'); await page.click('#freeTextAnalyse');
  expect(!(await page.$('.freeTextUnread')), 'said with nothing left');
});

test('English page: children to confirm and words not used', 'eng', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  await page.fill('#freeText', 'She has two sons. Her brother and sister are well.'); await page.click('#freeTextAnalyse');
  const said = await page.textContent('#freeTextResult');
  expect(/Children of the consultand, to confirm:Son, Son2: "She has two sons\."/.test(said) && /Words of the text not used, to check: "Her brother and sister are well\."/.test(said) && !/undefined/.test(said), said);
});

test('nothing recognised: a hint, no button', 'fr', async (page) => {
  await page.fill('#freeText', 'Consultation pour conseil génétique.');
  await page.click('#freeTextAnalyse');
  expect(/Rien de reconnu/.test(await page.textContent('#freeTextResult')) && !(await page.isVisible('#freeTextApply')), 'hint');
});

test('English page: labels, English keys, Ctrl+Enter', 'eng', async (page) => {
  await page.evaluate(() => $('#nuclear').click()); await page.waitForTimeout(400);
  expect(await page.textContent('#freeTextAnalyse') === 'Analyse', 'button: ' + await page.textContent('#freeTextAnalyse'));
  expect(/^beta version, still in test, last update: \d{4}-\d\d-\d\d$/.test((await page.textContent('#freeTextBeta')).trim()), 'beta label: ' + await page.textContent('#freeTextBeta'));
  await page.fill('#freeText', 'Her mother had breast cancer at 45. She has a brother.');
  await page.press('#freeText', 'Control+Enter');
  await page.click('#freeTextApply');
  await page.waitForTimeout(500);
  const d = await data(page);
  expect(d.find(r => r.Name === 'Mother').Disease1 === 'breast_cancer' && d.some(r => r.Name === 'Brother'), JSON.stringify(d.map(r => [r.Name, r.Disease1])));
});

test('English page: an ambiguous date is in the table and listed to check, not among the ones not added', 'eng', async (page) => {
  await page.fill('#freeText', 'Mrs SMITH Jane, born on 03/04/1975, has a brother.');
  await page.click('#freeTextAnalyse');
  const text = await page.textContent('#freeTextResult');
  expect(/To check \(read as day\/month\/year\): born on 03\/04\/1975/.test(text) && !/Not added/.test(text), text);
});

(async () => {
  const b = await chromium.launch(); let failed = unitFailed;
  for (const t of tests) {
    const { ctx, page, errors } = await openTool(b, url, t.lang);
    try {
      await t.fn(page);
      expect(!errors.length, 'page errors: ' + errors.join(' | '));
      console.log('PASS ' + t.name);
    } catch (e) { failed++; console.log('FAIL ' + t.name + '\n     ' + e.message.split('\n')[0]); }
    await ctx.close();
  }
  const total = units.length + tests.length;
  console.log(`${total - failed}/${total} passed`); await b.close(); process.exit(failed ? 1 : 0);
})();
