// The phenotype (HPO, Orphanet) in the clinical history, without a browser: js/phenotype-letter.js, then the
// whole text of GeneTree (lang/story.*.js) and of GenoTree (storyGenerator.js, bundled by esbuild when GenoTree
// is installed). Invented families.
// usage: node phenotype_letter.mjs [--show]
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = new URL('../../', import.meta.url);
const read = (f) => readFileSync(new URL(f, ROOT), 'utf8');
await import(new URL('js/phenotype-core.js', ROOT)); await import(new URL('js/phenotype-letter.js', ROOT));
const E = globalThis.GeneTreePhenotype;
const SHOW = process.argv.includes('--show');
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };

const h = (id, label, labelEn, status = 'present', more = {}) => ({ id: 'HP:' + id, label, labelEn, status, pin: false, ...more });
const d = (id, label, labelEn, status = 'confirmed', more = {}) => ({ id: 'ORPHA:' + id, label, labelEn, status, pin: true, ...more });
const MARFAN = (st, more) => d('558', 'Syndrome de Marfan', 'Marfan syndrome', st, more);
const ARA = h('0001166', 'Arachnodactylie', 'Arachnodactyly'), SCO = h('0002650', 'Scoliose', 'Scoliosis');
const NYS = h('0000639', 'Nystagmus', 'Nystagmus');
const EPI = h('0001250', 'Épilepsie', 'Seizure', 'excluded'), MIC = h('0000252', 'Microcéphalie', 'Microcephaly', 'excluded');
const say = (rec, o = {}) => E.letterText({ diseases: [], hpo: [], ...rec }, { lang: 'fr', subject: 'Elle', ...o });

test('the sentence: suspected disease, signs, excluded sign; with and without the codes', () => {
  const rec = { diseases: [MARFAN('suspected')], hpo: [ARA, SCO, EPI] };
  assert.equal(say(rec), 'Elle présente un syndrome de Marfan suspecté, associé à une arachnodactylie et une scoliose, sans épilepsie');
  assert.equal(say(rec, { code: (id) => ` [${id}]` }), 'Elle présente un syndrome de Marfan [ORPHA:558] suspecté, associé à une arachnodactylie [HP:0001166] et une scoliose [HP:0002650], sans épilepsie [HP:0001250]');
  assert.equal(say(rec, { lang: 'en', subject: 'She' }), 'She has suspected Marfan syndrome, associated with arachnodactyly and scoliosis, without seizure');
  assert.equal(say(rec, { subject: 'Il', past: true }).slice(0, 14), 'Il présentait ');
});
test('excluded only, ruled out, ages, agreement', () => {
  assert.equal(say({ hpo: [EPI] }), "Elle ne présente pas d'épilepsie");
  assert.equal(say({ hpo: [EPI, MIC] }), 'Elle ne présente ni épilepsie, ni microcéphalie');
  assert.equal(say({ hpo: [SCO], diseases: [MARFAN('excluded')] }), 'Elle présente une scoliose. Le diagnostic de syndrome de Marfan a été écarté');
  assert.equal(say({ hpo: [{ ...SCO, age: 12 }] }), 'Elle présente une scoliose diagnostiquée à 12 ans');
  assert.equal(say({ diseases: [d('1', 'Maladie de Fabry', 'Fabry disease', 'suspected')], hpo: [SCO] }), 'Elle présente une maladie de Fabry suspectée, associée à une scoliose');
});
test('no article rather than a wrong one: a term without a French label is quoted', () => {
  const EN = 'Anterior wedging of T11';
  assert.equal(say({ hpo: [SCO, h('0008421', EN, EN), h('0100000', EN, EN, 'excluded')] }), `Elle présente une scoliose et « ${EN} », sans « ${EN} »`);
});
test('French articles of common signs', () => {
  for (const [label, art] of [['Retard global de développement', 'un'], ['Petite taille', 'une'], ['Tâches café-au-lait', 'des'], ['Hypotonie musculaire', 'une'], ['Cheveux fins', 'des'], ['Corps calleux court', 'un'],
    ['Fente palatine', 'une'], ['Ptosis', 'un'], ['Communication interauriculaire', 'une'], ['Oreilles décollées', 'des'], ['Pseudo-obstruction intestinale', 'une'], ['Déficience intellectuelle', 'une'], ['Anévrysme de l’aorte', 'un'],
    ['Surdité', 'une'], ['Peau mince', 'une'], ['Abcès', 'un'], ['Voix nasale', 'une'], ['Coeur univentriculaire', 'un'], ['Tétralogie de Fallot', 'une'], ['Hydramnios', 'un'], ['Cryptorchidie', 'une']])
    assert.equal(E.frenchNoun(label)?.art, art, label);
});
test('the gender of the diseases typed most often (the clinical history: "d\'une épilepsie diagnostiquée")', () => {
  const fem = 'épilepsie,Épilepsie,déficience intellectuelle,schizophrénie,dépression,démence,maladie d’Alzheimer,insuffisance rénale,insuffisance cardiaque,cardiopathie,cardiomyopathie,hypertension,' +
    'hypercholestérolémie,leucémie,polypose,hémophilie,mucoviscidose,myopathie,surdité,cécité,cirrhose,hépatite,pancréatite,néphropathie,' +
    'sclérose en plaques,polyarthrite,spondylarthrite,anémie,thalassémie,drépanocytose,hémochromatose,thrombose,phlébite,embolie pulmonaire,rupture d’anévrisme,dissection aortique,' +
    'scoliose,ostéoporose,fibromyalgie,migraine,dyslexie,dyspraxie,bipolarité,trisomie 21,cataracte,rétinite pigmentaire,dysthyroïdie,hyperthyroïdie,' +
    'tumeur cérébrale,métastase osseuse,goutte,allergie,fente labiale,mort subite,maladie de Crohn,rectocolite hémorragique,mastectomie,mastose,néoplasie,hémorragie cérébrale,' +
    'luxation de hanche,neurofibromatose,phénylcétonurie,macrocéphalie,obésité,infertilité,endométriose,ménopause précoce,dystrophie,ataxie,microcéphalie,cardiopathie congénitale,' +
    'malformation cardiaque,sarcoïdose,porphyrie,maladie coeliaque,varice,attaque cérébrale,crise cardiaque,ischémie,angine de poitrine,arythmie,tachycardie,septicémie,' +
    'pneumonie,tuberculose,bronchite,anorexie,psychose,addiction,toxicomanie';
  const masc = 'cancer du sein,mélanome,lymphome,myélome,glioblastome,sarcome,adénome,carcinome,autisme,diabète,asthme,infarctus du myocarde,' +
    'AVC,accident vasculaire cérébral,alcoolisme,glaucome,strabisme,TSA,trouble bipolaire,retard global de développement,syndrome de Lynch,anévrisme,psoriasis,eczéma,' +
    'lupus,vitiligo,parkinson,alzheimer,goitre,nodule thyroïdien,polype,ostéosarcome,phéochromocytome,paragangliome,neuroblastome,rétinoblastome,' +
    'néphroblastome,médulloblastome,gliome,astrocytome,méningiome,hépatocarcinome,cholangiocarcinome,séminome,emphysème,ulcère,calcul rénal,rhumatisme,' +
    'albinisme,nanisme,hypospadias,pied bot,spina bifida,prolapsus mitral,adénocarcinome,bec de lièvre,burn-out,handicap,déficit immunitaire,kératocône,' +
    'daltonisme,Kaposi,trouble du langage,souffle au coeur,pacemaker,mongolisme,hallux valgus,rein unique,kyste ovarien,fibrome utérin';
  for (const [list, art] of [[fem, 'une'], [masc, 'un']]) for (const label of list.split(',')) assert.equal(E.frenchNoun(label)?.art, art, label);
  for (const label of ['Amygdales', 'Cellules', 'Mèches', 'Vacuoles', 'Régions']) assert.equal(E.frenchNoun(label)?.fem, true, label);
  for (const label of ['Progéria', 'Pré-éclampsie', 'Région']) assert.equal(E.frenchNoun(label)?.art, 'une', label);
});
test('the diseases without an HPO record: article, agreement, two diseases, a plural, an acronym', () => {
  const told = (diseases, more) => tool('fr').buildStoryText([{ name: '1', sex: 'M', proband: true, father: '2', mother: '3', yob: '', age: '' },
    { name: '2', sex: 'M', yob: '', age: '', ...Object.fromEntries(diseases.map(([k, a]) => [k + '_diagnosis_age', a])), ...more }, { name: '3', sex: 'F', yob: '', age: '' }]).split('<br>').find((l) => /^Son père/.test(l)).trim();
  assert.equal(told([['épilepsie', '3']]), "Son père présente une épilepsie diagnostiquée à 3 ans.");
  assert.equal(told([['cancer_colon', '60'], ['hypertension', ''], ['polypes', '50']]),
    "Son père a présenté un cancer du côlon à 60 ans et des polypes à 50 ans et présente une hypertension.");
  assert.equal(told([['leucémie', '10, 14'], ['polypes', ''], ['anomalies cardiaques', '']], { status: '1' }),
    "Son père est décédé. Il avait présenté deux leucémies à 10 et 14 ans, des polypes et des anomalies cardiaques.");
  assert.equal(told([['SEP', '30'], ['TDAH', '']]), "Son père présente une SEP diagnostiquée à 30 ans et un TDAH.");
});
test('half-brothers and half-sisters only: not "enfant unique"', () => {
  const P = (name, sex, father, mother, more) => ({ name, sex, yob: '', age: '', ...(father ? { father, mother } : {}), ...more });
  const f = [P('1', 'M', '2', '3', { proband: true }), P('2', 'M'), P('3', 'F'), P('4', 'F'), P('5', 'F', '2', '4', { age: '30' })];
  const line = (rows) => tool('fr').buildStoryText(rows).split('<br>')[1].trim();
  assert.equal(line(f), 'Il a une sœur de père (30 ans).');
  assert.equal(line([...f, P('6', 'U', '2', '3', { miscarriage: true })]), 'Ses parents ont eu 1 fausse-couche. Il a une sœur de père (30 ans).');
  assert.equal(line([{ ...f[0], only_child: true }, f[1], f[2]]), 'Il est enfant unique.');
});
test('most French labels of the catalogue get an article', () => {
  const c = JSON.parse(read('data/phenotype-catalog.json'));
  const all = [...Object.values(c.hpo), ...Object.values(c.orpha)].filter((e) => e.fr && !e.onset);
  const none = all.filter((e) => !E.frenchNoun(e.fr.replace(/^NON RARE EN EUROPE : /, ''))).length;
  assert.ok(none / all.length < 0.02, none + ' of ' + all.length);
});

// ---------- the whole text ----------
const FAMILY = () => [
  { name: '1', display_name: 'Index', sex: 'F', proband: true, father: '2', mother: '3', yob: '1990', age: '36', 'Syndrome de Marfan (?)_diagnosis_age': '', 'Scoliose_diagnosis_age': '12',
    phenotype: { diseases: [MARFAN('suspected')], hpo: [ARA, { ...SCO, pin: true }, EPI] } },
  { name: '2', display_name: 'Père', sex: 'M', yob: '1960', age: '60', status: '1', father: '10', mother: '11', 'Scoliose_diagnosis_age': '', phenotype: { diseases: [], hpo: [{ ...SCO, pin: true }] } },
  { name: '3', display_name: 'Mère', sex: 'F', yob: '', age: '', father: '12', mother: '13', cancer_sein_diagnosis_age: '45', phenotype: { diseases: [], hpo: [NYS, EPI] } },
  { name: '4', display_name: 'Frère', sex: 'M', father: '2', mother: '3', yob: '', age: '10', phenotype: { diseases: [], hpo: [ARA, SCO, NYS, MIC] } },
  { name: '5', display_name: 'Sœur', sex: 'F', father: '2', mother: '3', yob: '', age: '8' },
  { name: '6', display_name: 'IMG', sex: 'U', father: '2', mother: '3', termination: true, status: '1', phenotype: { diseases: [], hpo: [h('0000476', 'Hygroma kystique', 'Cystic hygroma')] } },
  { name: '10', sex: 'M', top_level: true, yob: '', age: '', phenotype: { diseases: [], hpo: [SCO] } }, { name: '11', sex: 'F', top_level: true, yob: '', age: '' },
  { name: '12', sex: 'M', top_level: true, yob: '', age: '' }, { name: '13', sex: 'F', top_level: true, yob: '', age: '' },
].map((p) => (p.top_level ? { ...p, noparents: undefined } : p)).map((p) => { if (p.noparents === undefined) delete p.noparents; return p; });

function tool(code, engine = true) {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any), apply: () => any, construct: () => any });
  const ctx = { console, window: any, document: any, $: any, jQuery: any, navigator: {}, localStorage: any, setTimeout() {}, alert() {}, d3: any,
    hot: any, pedigree_util: any, pedcache: any, colsDiseases: ['Disease1', 'Disease2', 'Disease3'], colsAges: ['Age1', 'Age2', 'Age3'], GT_LANG: code };
  if (engine) ctx.GeneTreePhenotype = E;
  vm.createContext(ctx);
  for (const f of [`lang/lang.${code}.js`, `lang/story.${code}.js`, 'js/main.js']) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const plain = (html, codes) => html.replace(codes ? /<\/?span[^>]*>/g : /<span class="story-code">.*?<\/span>/g, '').replace(/<br>/g, '\n');
const has = (text, part) => assert.ok(text.includes(part), `"${part}" not in:\n${text}`);
const hasNot = (text, part) => assert.ok(!text.includes(part), `"${part}" in:\n${text}`);

test('GeneTree, French: each person, told once and not as a cancer', () => {
  const obj = FAMILY(), html = tool('fr').buildStoryText(obj), t = plain(html);
  if (SHOW) console.log(t);
  has(t, 'Elle présente un syndrome de Marfan suspecté, associé à une arachnodactylie et une scoliose diagnostiquée à 12 ans, sans épilepsie.');
  hasNot(t, 'un scoliose'); hasNot(t, 'un Scoliose'); hasNot(t, 'se présente en consultation de génétique pour évaluation d\'une éventuelle prédisposition familiale. Elle ne présente pas');
  has(t, 'est décédé à 60 ans. Il présentait une scoliose.');
  has(t, 'Elle présente également un nystagmus, sans épilepsie.');
  has(t, 'un frère (10 ans) présentant une arachnodactylie, une scoliose et un nystagmus, sans microcéphalie');
  has(t, 'Un fœtus (IMG) présentait un hygroma kystique.');
  has(t, 'Son grand-père paternel présente une scoliose.');
  hasNot(t, '[HP:'); has(plain(html, true), 'une arachnodactylie [HP:0001166]');
  hasNot(t, 'undefined'); hasNot(t, '\u0001'); assert.ok(obj[0].Scoliose_diagnosis_age === '12', 'the data given is changed');
});
test('a sign that is only a word of a disease of the person, or a sudden death already in the comment: not told again', () => {
  const said = (p) => plain(tool('fr').buildStoryText([{ name: '1', sex: 'F', proband: true, father: '2', mother: '3', yob: '', age: '' },
    { name: '2', sex: 'M', top_level: true, yob: '', ...p }, { name: '3', sex: 'F', top_level: true, yob: '', age: '' }]));
  const myo = said({ age: '22', status: '1', 'myopathie de Duchenne_diagnosis_age': '', phenotype: { diseases: [], hpo: [h('0003198', 'Myopathie', 'Myopathy')] } });
  has(myo, 'une myopathie de Duchenne'); hasNot(myo, 'une myopathie.'); hasNot(myo, 'présentait une myopathie');
  const sudden = said({ age: '39', status: '1', comment: 'mort subite', phenotype: { diseases: [], hpo: [h('0001699', 'Mort subite', 'Sudden death')] } });
  has(sudden, '(mort subite)'); hasNot(sudden, 'présentait une mort subite');
});
test('GeneTree, English', () => {
  const t = plain(tool('eng').buildStoryText(FAMILY()));
  if (SHOW) console.log(t);
  has(t, 'She has suspected Marfan syndrome, associated with arachnodactyly and scoliosis (diagnosed at 12), without seizure.');
  has(t, 'He had scoliosis.'); has(t, 'with arachnodactyly, scoliosis and nystagmus, without microcephaly'); has(t, 'A fetus (termination) had cystic hygroma.');
  hasNot(t, 'undefined'); hasNot(t, '\u0001');
});
test('without a phenotype, or without the engine (pages of docs/): the text is the same as before', () => {
  const bare = () => FAMILY().map(({ phenotype, ...p }) => p);
  for (const code of ['fr', 'eng']) assert.equal(tool(code).buildStoryText(bare()), tool(code, false).buildStoryText(bare()));
  has(tool('fr', false).buildStoryText(FAMILY()), 'Madame');
});
test('a sign erased from the table is no longer told; a name with a tag is written as text', () => {
  const f = FAMILY(); delete f[0]['Syndrome de Marfan (?)_diagnosis_age'];
  f[0].phenotype.hpo.push(h('1', 'Scoliose <img src=x>', 'x'));
  const t = tool('fr').buildStoryText(f);
  hasNot(t, 'Marfan'); hasNot(t, '<img');
});

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
