// The last differences with GenoTree's page, in the drawing and the editor of a person (js/nodes.js, js/pedigree.js,
// js/family.js), and the colours of a GenoTree file (js/genotree-json.js):
//   - the year of a diagnosis typed for its age ("2021"): the age that year, or refused with the reason;
//   - "P" in the symbol of an ongoing pregnancy (Bennett); an arrow on someone adopted out;
//   - two brothers or sisters of the family made twins from the editor;
//   - Esc closes the editor, what was typed in it saved;
//   - the diseases in the colours the file was saved with, written back; also in GeneTree's own file, with the people
//     moved by hand, older files opening as before.
//   node tests/tool-page/panel_gaps.js [http://localhost:8000/GeneTree/tool.html]
// Without the url, only the tests without a browser.
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const G = require('../../js/genotree-json.js');
const family = require('../../js/family.js');

const url = process.argv[2];
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 8).join('\n     ')); }
}
const P = (name, sex, more) => Object.assign({ name, display_name: name, sex, conditions: [] }, more);
const KID = { father: 'Pere', mother: 'Mere' };
const file = (index, extra) => ({ familyId: 'T', individuals: [
  P('Claire', 'F', Object.assign({ proband: true, yob: 1980, age: 46 }, KID, index)),
  P('Lea', 'F', KID), P('Rose', 'F', Object.assign({ yob: 1984 }, KID)), P('Marc', 'M', KID),
  P('Pere', 'M'), P('Mere', 'F')].concat(extra || []) });
const COLOURED = { conditions: [{ name: 'Breast cancer', age: 40, color: '#112233' }, { name: 'Migraine', age: 20, color: '#0AF' }, { name: 'Asthme', year: 1990, color: 'red;x' }] };

(async () => {
  await test('1. the colours of a GenoTree file: read, only as #rrggbb, and written back', () => {
    const f = file(COLOURED), env = { lang: 'fr' };
    assert.deepStrictEqual(G.coloursOf(f, env), { cancer_sein: '#112233', migraine: '#00AAFF' });
    const p = G.fromDataset(f, env);
    assert.strictEqual(p[0].asthme_diagnosis_age, '10', 'a year without an age');
    const out = G.toDataset(p, { diseaseColour: k => ({ cancer_sein: '#112233', migraine: 'stripes' })[k] }).individuals[0].conditions;
    assert.deepStrictEqual(out.map(c => c.color), ['#112233', undefined, undefined]);
  });
  await test('2. twins: made, refused, undone; each sibship its own', () => {
    const ds = () => [{ name: '1', sex: 'F', father: 'a', mother: 'b', yob: '1980', age: '46' }, { name: '2', sex: 'F', father: 'a', mother: 'b', status: 1, age: '3' },
      { name: '3', sex: 'M', father: 'a', mother: 'b', yob: '1985' }, { name: 'a', sex: 'M', father: 'c', mother: 'd', mztwin: '1', yob: '1950' },
      { name: 'e', sex: 'M', father: 'c', mother: 'd', mztwin: '1', yob: '1950' }, { name: 'b', sex: 'F', noparents: true }, { name: 'c', sex: 'M' }, { name: 'd', sex: 'F' }];
    let d = ds();
    assert.strictEqual(family.linkTwins(d, d[0], d[1], 'mztwin'), null);
    assert.ok(d[0].mztwin && d[0].mztwin === d[1].mztwin && d[1].yob === '1980');
    assert.strictEqual(d[1].age, '3', 'the age at death kept');
    assert.strictEqual(family.linkTwins(d, d[0], d[2], 'mztwin'), 'sex');
    assert.strictEqual(family.linkTwins(d, d[0], d[2], 'dztwin'), 'yob');
    assert.ok(d[0].mztwin && !d[2].dztwin, 'nothing changed');
    family.linkTwins(d, d[0], d[1], null);
    assert.ok(!d[0].mztwin && !d[1].mztwin && d[3].mztwin);
    // the table writes 1 for the twins of every sibship
    d = ds(); d[0].mztwin = d[1].mztwin = '1';
    family.syncTwins(d, d[0]);
    assert.strictEqual(d[3].yob, '1950', 'the twins of another sibship');
    family.linkTwins(d, d[0], d[1], null);
    assert.ok(!d[0].mztwin && d[3].mztwin && d[4].mztwin);
  });

  if (!url) { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

  const { chromium, openTool } = require('./harness');
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-gaps-'));
  async function open(data, lang) {
    const t = await openTool(browser, url, lang);
    await t.page.evaluate(() => gtView.set({ draw: true }));
    const f = path.join(tmp, 'f.json');
    fs.writeFileSync(f, JSON.stringify(data));
    await t.page.setInputFiles('#submitLoad', f);
    await t.page.waitForTimeout(1000);
    return t;
  }
  const at = (page, name) => page.evaluate(n => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(g => g.__data__ && g.__data__.data && g.__data__.data.display_name === n);
    const r = g.querySelector('path').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, name);
  const click = async (page, name) => { const b = await at(page, name); await page.mouse.click(b.x, b.y); await page.waitForTimeout(300); };
  const who = (page, name) => page.evaluate(n => { const p = gtHistory.current(opts).find(p => p.display_name === n); return JSON.parse(JSON.stringify(p, (k, v) => k === 'parent_node' ? undefined : v)); }, name);
  const row = (page, name) => page.evaluate(n => JSON.parse(JSON.stringify(hot.getSourceData().find(r => r.Name === n))), name);
  const marks = (page, cls) => page.evaluate(c => [...document.querySelectorAll('#pedigree .diagram > g')].filter(g => g.querySelector('.' + c)).map(g => g.__data__.data.display_name), cls);
  const editor = page => page.isVisible('#pedigree_side .nm-editor');
  const done = async t => { assert.deepStrictEqual(t.errors, []); assert.deepStrictEqual(t.alerts, []); await t.ctx.close(); };

  await test('3. the year of a diagnosis: the age that year, or the reason it is refused', async () => {
    const t = await open(file({ conditions: [{ name: 'Breast cancer', age: 40 }] })), page = t.page;
    await click(page, 'Claire');
    const dx = '#id_cancer_sein_diagnosis_age_0';
    await page.fill(dx, '2021'); await page.press(dx, 'Tab'); await page.waitForTimeout(200);
    assert.strictEqual(await page.inputValue(dx), '41');
    assert.strictEqual((await who(page, 'Claire')).cancer_sein_diagnosis_age, '41');
    assert.strictEqual(String((await row(page, 'Claire')).Age1), '41');
    for (const [v, why] of [['1970', /précéder la naissance/], ['2050', /futur/]]) {
      await page.fill(dx, v); await page.press(dx, 'Tab'); await page.waitForTimeout(200);
      assert.match(await page.textContent('#id_dx_warn'), why);
      assert.strictEqual((await who(page, 'Claire')).cancer_sein_diagnosis_age, '41', 'kept');
    }
    // a disease added with a year
    await page.fill('#id_dx_new', 'Migraine'); await page.fill('#id_dx_new_age', '2000'); await page.click('#id_dx_add'); await page.waitForTimeout(300);
    assert.strictEqual((await who(page, 'Claire')).migraine_diagnosis_age, '20');
    // no year of birth: refused, then read once it is given
    await click(page, 'Lea');
    await page.fill('#id_dx_new', 'Migraine'); await page.fill('#id_dx_new_age', '2000'); await page.click('#id_dx_add');
    assert.match(await page.textContent('#id_dx_new_warn'), /année ou la date de naissance/);
    assert.ok(!('migraine_diagnosis_age' in await who(page, 'Lea')));
    await page.fill(dx, '2021'); await page.press(dx, 'Tab'); await page.waitForTimeout(200);
    assert.match(await page.textContent('#id_dx_warn'), /année ou la date de naissance/);
    assert.ok(!('cancer_sein_diagnosis_age' in await who(page, 'Lea')));
    await page.fill('#id_yob', '1981'); await page.press('#id_yob', 'Tab'); await page.waitForTimeout(200);
    assert.strictEqual((await who(page, 'Lea')).cancer_sein_diagnosis_age, '40');
    await done(t);
  });
  await test('4. "P" in an ongoing pregnancy only; an arrow on a person adopted out, not in', async () => {
    const child = m => Object.assign({ father: 'X', mother: 'Claire' }, m);
    const t = await open(file({}, [P('X', 'M'), P('foetus', 'U', child({ foetus: true, pregnancy_weeks: 12 })), P('perte', 'U', child({ terminated: true, terminated_type: 'SAB' })),
      P('adulte', 'U', child({ yob: 1999 })), P('donne', 'M', child({ adoption_type: 'out' })), P('accueilli', 'F', child({ adoption_type: 'in' }))])), page = t.page;
    assert.deepStrictEqual(await marks(page, 'pregnancy-mark'), ['foetus']);
    assert.deepStrictEqual(await marks(page, 'adopted-out'), ['donne']);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    // born: the letter goes
    await page.evaluate(() => gtView.set({ draw: false })); await page.waitForTimeout(400);
    assert.deepStrictEqual(await marks(page, 'pregnancy-mark'), ['foetus'], 'in the full view too');
    await done(t);
  });
  await test('5. two sisters made twins from the editor: one Undo step, the table, refused with the reason', async () => {
    const t = await open(file({})), page = t.page;
    await click(page, 'Claire');
    const list = n => page.locator('.nm-twin', { hasText: n }).locator('select');
    assert.strictEqual(await page.locator('.nm-twin').count(), 3);
    await list('Marc').selectOption('mztwin');
    assert.match(await page.textContent('#id_twin_warn'), /même sexe/);
    assert.strictEqual(await list('Marc').inputValue(), '');
    await list('Rose').selectOption('dztwin');
    assert.match(await page.textContent('#id_twin_warn'), /années de naissance/);
    await list('Lea').selectOption('mztwin'); await page.waitForTimeout(300);
    const [c, l] = [await who(page, 'Claire'), await who(page, 'Lea')];
    assert.ok(c.mztwin && String(c.mztwin) === String(l.mztwin));
    assert.deepStrictEqual([String(l.yob), String(l.age)], ['1980', '46']);
    assert.strictEqual(await list('Lea').inputValue(), 'mztwin');
    assert.deepStrictEqual([(await row(page, 'Claire')).Option, (await row(page, 'Lea')).Option], ['JumMZ', 'JumMZ']);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '2.png') });
    await list('Lea').selectOption(''); await page.waitForTimeout(300);
    assert.ok(!(await who(page, 'Claire')).mztwin && !(await who(page, 'Lea')).mztwin);
    assert.ok(!(await row(page, 'Claire')).Option);
    await done(t);
  });
  await test('6. Esc: the editor closed and the selection emptied, what was typed saved', async () => {
    const t = await open(file({})), page = t.page;
    await click(page, 'Claire');
    assert.ok(await editor(page));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    assert.ok(!(await editor(page)), 'closed');
    assert.strictEqual(await page.evaluate(() => gtNodes.current.selected().length), 0);
    // from a field
    await click(page, 'Lea');
    await page.fill('#id_yob', '1982'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    assert.ok(!(await editor(page)));
    assert.strictEqual(String((await who(page, 'Lea')).yob), '1982', 'saved');
    // a disease typed and not added: the field first
    await click(page, 'Lea');
    await page.fill('#id_dx_new', 'Migr'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.ok(await editor(page)); assert.strictEqual(await page.inputValue('#id_dx_new'), '');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    assert.ok(!(await editor(page)));
    await done(t);
  });
  await test('7. a GenoTree file: the diseases in its colours, in the drawing and the legend; exported again', async () => {
    const t = await open(file(COLOURED)), page = t.page;
    const colours = await page.evaluate(() => Object.fromEntries(opts.diseases.map(d => [d.type, d.colour])));
    assert.deepStrictEqual([colours.cancer_sein, colours.migraine], ['#112233', '#00AAFF']);
    assert.match(colours.asthme, /^#[0-9A-F]{6}$/i);
    const fills = await page.evaluate(() => [...document.querySelectorAll('#pedigree .pienode')].map(e => e.style.fill));
    assert.ok(fills.includes('rgb(17, 34, 51)') && fills.includes('rgb(0, 170, 255)'), fills.join(' '));
    const out = await page.evaluate(() => gtGenoTree.toDataset(FormatToPedigreeJS(JSON.parse(JSON.stringify(hot.getSourceData())), false), genoTreeEnv()).individuals.find(p => p.display_name === 'Claire').conditions.map(c => c.color));
    assert.deepStrictEqual(out.slice(0, 2), ['#112233', '#00AAFF']);
    await done(t);
  });
  await test('8. in English', async () => {
    const t = await open(file({}), 'eng'), page = t.page;
    await click(page, 'Lea');
    assert.deepStrictEqual(await page.locator('.nm-twin').first().locator('option').allTextContents(), ['No', 'Monozygotic', 'Dizygotic']);
    await page.fill('#id_dx_new', 'Migraine'); await page.fill('#id_dx_new_age', '2000'); await page.click('#id_dx_add');
    assert.match(await page.textContent('#id_dx_new_warn'), /year or date of birth/);
    await done(t);
  });
  await test("9. GeneTree's own file: colours, a pattern, a fourth disease and a person moved, kept in another session; older files", async () => {
    const save = async page => {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => $('#exportJson0').click())]);
      const f = path.join(tmp, 'saved.json'); await dl.saveAs(f);
      return JSON.parse(fs.readFileSync(f, 'utf8'));
    };
    const legend = page => page.evaluate(() => { const has = Object.keys(gtHistory.current(opts).find(p => p.proband)); return Object.fromEntries(opts.diseases.filter(d => has.includes(d.type + '_diagnosis_age')).map(d => [d.type, d.colour])); });
    let t = await open(file({ conditions: ['Breast cancer', 'Migraine', 'Asthme'].map(name => ({ name, age: 20 })) }));
    await click(t.page, 'Claire');
    await t.page.fill('#id_dx_new', 'Vitiligo'); await t.page.click('#id_dx_add'); await t.page.waitForTimeout(400);
    await t.page.evaluate(() => {
      gtColours.set('cancer_sein', '#123456'); gtColours.set('migraine', patterns()[1]); gtColours.set('vitiligo', '#abcdef');
      if (!opts.diseases.some(d => d.type === 'vitiligo')) throw new Error('the colour of a disease just added: drawn from an older family');
      const ds = ptree.copy_dataset(gtHistory.current(opts)); ds.find(p => p.display_name === 'Marc').Position = '1.5,0.25';
      opts.dataset = ds; ptree.rebuild(opts);
    });
    await t.page.waitForTimeout(400);
    const colours = await legend(t.page), saved = await save(t.page);
    assert.strictEqual(Object.keys(colours).length, 4);
    assert.ok(Array.isArray(saved) && 'FathID' in saved[0], 'still a list of rows');
    assert.deepStrictEqual(saved[0].DiseaseColours, colours);
    assert.deepStrictEqual([colours.cancer_sein, colours.vitiligo], ['#123456', '#abcdef']);
    assert.strictEqual(saved.find(r => r.Name === 'Marc').Position, '1.5,0.25');
    await done(t);
    t = await open(saved);
    assert.deepStrictEqual(await legend(t.page), colours);
    assert.strictEqual((await who(t.page, 'Marc')).Position, '1.5,0.25');
    assert.ok(!(await t.page.evaluate(() => JSON.stringify(hot.getSourceData()).includes('DiseaseColours'))), 'not left in the table');
    assert.deepStrictEqual(await save(t.page), saved, 'saved again: the same file');
    await done(t);
    // a file from before: no colours; and colours that are none
    const old = JSON.parse(JSON.stringify(saved)); delete old[0].DiseaseColours;
    t = await open(old);
    assert.strictEqual((await legend(t.page)).cancer_sein, await t.page.evaluate(() => DEFAULT_DISEASES.find(d => d.type === 'cancer_sein').colour));
    assert.strictEqual((await who(t.page, 'Marc')).Position, '1.5,0.25');
    await done(t);
    old[0].DiseaseColours = { cancer_sein: 'red;background:url(x)', migraine: 3 };
    t = await open(old);
    assert.ok(!/url/.test(JSON.stringify(await legend(t.page))));
    await done(t);
    if (process.env.SHOT) fs.copyFileSync(path.join(tmp, 'saved.json'), '/tmp/pw/saved.json');
  });
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
