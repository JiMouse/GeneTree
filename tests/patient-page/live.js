// The pedigree of the patient page: drawn as the patient answers, beside the questionnaire.
// usage: node live.js <page url>
const { runTests } = require('./harness');
const { editField, addRelatives } = require('./drive_common');
const url = process.argv[2];

const tests = [];
const test = (name, fn, viewport) => tests.push({ name, lang: 'fr', fn, viewport });
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const names = (page) => page.evaluate(() => [...document.querySelectorAll('#pedigree .ped_label')].map(t => t.textContent));
const nodeCount = (page) => page.evaluate(() => document.querySelectorAll('#pedigree .node').length);
const settle = (page) => page.waitForTimeout(700);   // the drawing follows 0.3 s after the last change
const WIDE = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };

test('drawn at load, without any button', async (page) => {
  await settle(page);
  expect(await nodeCount(page) === 7 && await page.locator('#createPed').count() === 0, 'people drawn: ' + await nodeCount(page));
}, WIDE);

test('follows the answers: relatives, names, cancers', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F', yob: '2008' }, {}]);
  await settle(page);
  let n = await names(page);
  expect(await nodeCount(page) === 10 && n.includes('Fille 1') && n.includes('Enfant 1'), 'after the children: ' + JSON.stringify(n));
  await editField(page, 'children', 1, 'Name', 'Paul');
  await editField(page, 'children', 0, 'K1', '1');
  await editField(page, 'children', 0, 'Disease1', 'cancer_sein');
  await editField(page, 'children', 0, 'Dx1', '16');
  await settle(page);
  n = await names(page);
  expect(n.includes('Paul') && n.some(t => /sein: 16/.test(t)), 'after the edits: ' + JSON.stringify(n));
  await page.check('#children_No'); await settle(page);
  expect(await nodeCount(page) === 7, 'children still drawn after "Non": ' + await nodeCount(page));
}, WIDE);

test('no alert while typing, even when a value is wrong', async (page, answers, errors) => {
  await addRelatives(page, 'siblings', [{ yob: '3000', age: 'abc' }]);
  await settle(page);
  expect(!errors.some(e => e.startsWith('alert')), 'alerts: ' + JSON.stringify(errors));
}, WIDE);

test('the drawing is a preview: it cannot be edited', async (page) => {
  await settle(page);
  const r = await page.evaluate(() => ({ edit: opts.edit, widgets: document.querySelectorAll('#pedigree .addsibling, #pedigree .addchild, #pedigree .delete').length,
    undo: $('#pedigree_history .fa-undo').is(':visible') }));
  expect(r.edit === false && r.widgets === 0 && !r.undo, JSON.stringify(r));
}, WIDE);

test('a whole family fits in the drawing', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F' }, { sex: 'M' }]);
  await addRelatives(page, 'siblings', [{ sex: 'F' }, { sex: 'M' }, { sex: 'M' }]);
  await addRelatives(page, 'fatherSiblings', [{ sex: 'M' }, { sex: 'F' }, { sex: 'F' }]);
  await addRelatives(page, 'motherSiblings', [{ sex: 'M' }, { sex: 'F' }]);
  await settle(page);
  const out = await page.evaluate(() => {
    const box = document.querySelector('#pedigree svg').getBoundingClientRect();
    return [...document.querySelectorAll('#pedigree .node path, #pedigree .node rect, #pedigree .node circle')].map(e => e.getBoundingClientRect())
      .filter(r => r.width && (r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom)).length;
  });
  expect(await nodeCount(page) === 18 && out === 0, `${await nodeCount(page)} people, ${out} outside the drawing`);
}, WIDE);

// A family with children, sisters, aunts and uncles, and several cancers
const family = async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F', yob: '2008' }, {}]);
  await addRelatives(page, 'siblings', [{ sex: 'F', yob: '1978', d1: 'cancer_ovaire', a1: '45' }, { sex: 'M', yob: '1984' }, { sex: 'M' }]);
  await addRelatives(page, 'fatherSiblings', [{ sex: 'F', yob: '1950', d1: 'cancer_sein', a1: '50', d2: 'cancer_pancréas', a2: '66' }]);
  await addRelatives(page, 'motherSiblings', [{ sex: 'F', yob: '1955', d1: 'mélanome', a1: '50' }]);
  await settle(page);
};

test('every relative is joined to his/her parents, also in the file opened by the doctor', async (page) => {
  await family(page);
  // one line per person with parents: the index case, 2 children, 3 siblings, the parents, an aunt on each side
  const lines = (p) => p.evaluate(() => [...document.querySelectorAll('#pedigree path.link')].map(e => String(e.__data__.target.data.display_name)).sort());
  const drawn = await lines(page);
  expect(drawn.length === 10, 'lines on the patient page: ' + JSON.stringify(drawn));
  const file = await page.evaluate(() => gtHistory.current(opts));
  // the files already sent by patients have numbers, not texts, from the 8th person on
  const id = v => (/^\d+$/.test(v) && +v > 7 ? +v : v);
  const former = file.map(p => ({ ...p, name: id(p.name), ...(p.father ? { father: id(p.father), mother: id(p.mother) } : {}) }));
  expect(file.every(p => typeof p.name === 'string') && former.some(p => typeof p.name === 'number'), 'numbers in the file');
  await page.goto(url.replace('docs/patient.html', 'tool.html'), { waitUntil: 'networkidle' });
  for (const data of [file, former]) {
    await page.evaluate(d => loadFile(new File([JSON.stringify(d)], 'family.json')), data); await page.waitForTimeout(900);
    const tool = await lines(page);
    expect(JSON.stringify(tool) === JSON.stringify(drawn), 'lines in the tool: ' + JSON.stringify(tool));
  }
}, WIDE);

test('drawn as in the tool: the names under the symbols, no "P" while the sex is not answered, no text on a line', async (page) => {
  await family(page);
  const r = await page.evaluate(() => {
    const look = ptree.screen_look(), box = e => e.getBoundingClientRect();
    const people = [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.__data__ && !g.__data__.data.hidden);
    const texts = people.flatMap(g => [...g.querySelectorAll('text')]).filter(t => t.textContent.trim());
    // the line above each sibship: its height on the screen, from its first to its last child
    const rails = {};
    document.querySelectorAll('#pedigree path.link').forEach(e => {
      const m = /V([-\d.]+)H([-\d.]+)V/.exec(e.getAttribute('d')); if (!m) return;
      const p = new DOMPoint(+m[2], +m[1]).matrixTransform(e.getScreenCTM()), k = Math.round(p.y);
      (rails[k] = rails[k] || []).push(p.x);
    });
    const crossed = texts.filter(t => { const b = box(t); return Object.keys(rails).some(y => +y > b.top + 1 && +y < b.bottom - 1 && Math.max(...rails[y]) > b.left && Math.min(...rails[y]) < b.right); });
    return { look: Object.keys(look).filter(k => opts[k] !== look[k]), marks: document.querySelectorAll('#pedigree .pregnancy-mark').length, rails: Object.keys(rails).length,
      above: people.filter(g => { const n = g.querySelector('.ped_label'); return n && box(n).top < box(g.querySelector('path')).bottom - 8; }).length, crossed: crossed.map(t => t.textContent) };
  });
  expect(!r.look.length && !r.marks && !r.above && r.rails >= 3 && !r.crossed.length, JSON.stringify(r));
}, WIDE);

for (const [size, viewport] of [['wide screen', WIDE], ['phone', PHONE]]) {
  test(size + ': the legend is under the drawing, and the drawing keeps all its texts in view', async (page) => {
    expect(!await page.isVisible('#pedigree_legend'), 'a legend without a disease');
    await family(page);
    const r = await page.evaluate(() => {
      const svg = document.querySelector('#pedigree svg').getBoundingClientRect(), key = document.getElementById('pedigree_legend').getBoundingClientRect();
      const out = [...document.querySelectorAll('#pedigree .diagram text')].filter(t => t.textContent.trim()).map(t => t.getBoundingClientRect())
        .filter(b => b.left < svg.left || b.right > svg.right || b.top < svg.top || b.bottom > svg.bottom).length;
      return { labels: [...document.querySelectorAll('#pedigree_legend li')].map(e => e.textContent), under: key.top >= svg.bottom - 1, out,
        buttons: innerWidth < 1200 || document.getElementById('png_download').getBoundingClientRect().bottom <= innerHeight };
    });
    expect(JSON.stringify(r.labels) === JSON.stringify(['Cancer du sein', "Cancer de l'ovaire", 'Cancer du pancréas', 'Mélanome']) && r.under && !r.out && r.buttons, JSON.stringify(r));
  }, viewport);
}

test('wide screen: the drawing is on the right and stays in view while scrolling', async (page) => {
  const pos = await page.evaluate(() => ({ q: document.getElementById('questionnaire_col').getBoundingClientRect(), p: document.getElementById('live_pedigree').getBoundingClientRect() }));
  expect(pos.p.left >= pos.q.right - 1 && Math.abs(pos.p.top - pos.q.top) < 40, 'not beside the questionnaire: ' + JSON.stringify(pos));
  await addRelatives(page, 'siblings', [{}, {}, {}, {}]);
  await page.evaluate(() => window.scrollTo(0, 1500)); await page.waitForTimeout(300);
  const svg = await page.evaluate(() => document.querySelector('#pedigree svg').getBoundingClientRect());
  expect(svg.top >= 0 && svg.top < 300, 'drawing scrolled away: ' + JSON.stringify(svg));
  expect(!await page.isVisible('#show_pedigree'), '"Voir l\'arbre" shown on a wide screen');
}, WIDE);

test('phone: the drawing is below; "Voir l\'arbre" brings it into view, then hides', async (page) => {
  const pos = await page.evaluate(() => ({ q: document.getElementById('questionnaire_col').getBoundingClientRect().bottom, p: document.getElementById('live_pedigree').getBoundingClientRect().top }));
  expect(pos.p >= pos.q - 1, 'drawing not below: ' + JSON.stringify(pos));
  expect(await page.isVisible('#show_pedigree'), 'no "Voir l\'arbre" button');
  await page.click('#show_pedigree'); await page.waitForTimeout(1200);
  const top = await page.evaluate(() => document.getElementById('live_pedigree').getBoundingClientRect().top);
  expect(top > -1 && top < 120 && !await page.isVisible('#show_pedigree'), 'after the click: top ' + top + ', button ' + await page.isVisible('#show_pedigree'));
}, PHONE);

test('no name typed: "Vous" on the drawing, "You" in English; "Consultant(e)" in the file for the doctor', async (page) => {
  await settle(page);
  const seen = async () => (await names(page)).filter(t => /Vous|You|Consult|Index/.test(t));
  expect(JSON.stringify(await seen()) === '["Vous"]', 'in French: ' + JSON.stringify(await names(page)));
  await page.evaluate(() => $('#LangSetterEng').click()); await page.waitForTimeout(1500);
  expect(JSON.stringify(await seen()) === '["You"]', 'in English: ' + JSON.stringify(await names(page)));
  await page.evaluate(() => $('#LangSetterFr').click()); await page.waitForTimeout(1500);
  expect(JSON.stringify(await seen()) === '["Vous"]', 'in French again: ' + JSON.stringify(await names(page)));
  await page.evaluate(() => document.getElementById('index_id_sex_1').click()); await settle(page);
  const d = page.waitForEvent('download'); await page.click('#exportPatientFile');
  const text = require('fs').readFileSync(await (await d).path(), 'utf8');
  expect(JSON.parse(text).find(p => p.proband).display_name === 'Consultant(e)' && !/Vous/.test(text), 'file: ' + text.slice(0, 300));
  expect(await page.evaluate(() => gtExport.patientName(opts)) === '', 'no title on the picture');
}, WIDE);

test('one file, the GeneTree file, named after the patient', async (page) => {
  await page.fill('#civil_last', 'Lefèvre'); await page.fill('#civil_first', 'hélène');
  await addRelatives(page, 'children', [{ sex: 'M', yob: '2005' }]);
  await settle(page);
  const drawn = await page.evaluate(() => [...document.querySelectorAll('#live_pedigree text.ped_label')].map(e => e.textContent).filter(t => /Vous|Consultant|LEFÈVRE/.test(t)));
  expect(JSON.stringify(drawn) === '["LEFÈVRE Hélène"]', 'the name once, in place of "Vous": ' + JSON.stringify(drawn));
  const files = [];
  page.on('download', d => files.push(d));
  const label = (await page.locator('#ui_dl').innerText()).trim();
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());      // asked for before the file is made
  await page.click('#exportPatientFile'); await page.waitForTimeout(800);
  const names = files.map(d => d.suggestedFilename());
  expect(await page.inputValue('#civil_last') === 'LEFÈVRE' && await page.inputValue('#civil_first') === 'Hélène', 'the two fields');
  expect(label === 'Télécharger le fichier à envoyer à votre médecin', 'button: ' + label);
  expect(files.length === 1 && /^GeneTree_data_LEFEVRE_Helene_.*\.json$/.test(names[0]), 'downloads: ' + JSON.stringify(names));
  const data = JSON.parse(require('fs').readFileSync(await files[0].path(), 'utf8'));
  expect(data.some(p => p.proband && p.civil_name === 'LEFÈVRE Hélène' && p.last_name === 'LEFÈVRE' && p.first_name === 'Hélène') && data.some(p => p.display_name === 'Fils 1'), 'file content');
  expect(!await page.isVisible('.ui-dialog'), 'a dialog is open');
}, WIDE);

test('the last answer, then the download at once: in the file', async (page) => {
  await page.evaluate(() => document.getElementById('index_id_sex_1').click());
  await addRelatives(page, 'motherSiblings', [{ sex: 'F', d1: 'cancer_sein' }]);
  await page.click('#hotMotherSiblings [data-row="0"] [id$="-r0-Dx1"]'); await page.keyboard.type('50'); await page.waitForTimeout(800);
  const d = page.waitForEvent('download'); await page.click('#exportPatientFile');
  const data = JSON.parse(require('fs').readFileSync(await (await d).path(), 'utf8'));
  expect(data.some(p => p.cancer_sein_diagnosis_age === '50'), JSON.stringify(data.filter(p => /Tante/.test(p.display_name))));
}, WIDE);

test('file names: accents and other letters', async (page) => {
  const ids = await page.evaluate(() => ['Lefèvre Hélène', "Bœuf  D'Arc", 'Groß/Ève', '  '].map(n => familyIdentifier([{ proband: true, civil_name: n }])));
  expect(JSON.stringify(ids) === JSON.stringify(['Lefevre_Helene', 'Boeuf_D_Arc', 'Gross_Eve', '']), JSON.stringify(ids));
}, WIDE);

test('wide screen: whole width, and the whole drawing column (with its buttons) fits the screen, at the top and after scrolling', async (page) => {
  await page.waitForTimeout(800);
  const fit = () => page.evaluate(() => { const c = document.getElementById('live_pedigree'), r = c.getBoundingClientRect(), b = document.getElementById('png_download').getBoundingClientRect();
    return { width: Math.round(document.querySelector('.patient-page').getBoundingClientRect().width), bottom: Math.round(b.bottom), inner: innerHeight, scrolls: c.scrollHeight > c.clientHeight, top: Math.round(r.top) }; });
  let f = await fit();
  expect(f.width === 1440 && f.bottom <= f.inner && !f.scrolls, 'at the top: ' + JSON.stringify(f));
  await addRelatives(page, 'children', [{}, {}, {}, {}]);
  await page.evaluate(() => window.scrollTo(0, 800)); await page.waitForTimeout(700);
  f = await fit();
  expect(f.top === 0 && f.bottom <= f.inner && !f.scrolls, 'after scrolling: ' + JSON.stringify(f));
}, WIDE);

runTests(tests, url);
