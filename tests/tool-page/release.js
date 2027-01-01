// What a reader or a reviewer looks for first: the version, the purpose, the data and the citation at the foot of every
// page, in both languages; the two examples of the bar and their exports; no French tooltip in English; the clinical
// history told in both languages from the same fields; the genes of CanRisk.
//   node release.js                 without a browser: the version, the examples, the pages
//   node release.js <tool url>      in the browser too
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const url = process.argv.slice(2).find(a => /^https?:/.test(a));
let pass = 0, fail = 0;
async function test(name, fn) {
  try { await fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e.message || e).split('\n').slice(0, 8).join('\n     ')); }
}
const PAGES = ['index.html', 'tool.html', 'phenotype.html', 'biometrie.html', 'docs/about.html', 'docs/guide.html', 'docs/patient.html', 'docs/genetic-test.html', 'docs/formats.html'];

(async () => {
  await test('1. one version, the same in js/version.js, CITATION.cff and package.json; every page has the common foot', () => {
    const [, number, date] = read('js/version.js').match(/number: '([\d.]+)', date: '([\d-]+)'/);
    const cff = read('CITATION.cff');
    assert.ok(cff.includes('\nversion: ' + number + '\n') && cff.includes('\ndate-released: ' + date + '\n'), 'CITATION.cff');
    assert.strictEqual(JSON.parse(read('package.json')).version, number);
    // the citation names the author only, without an affiliation
    assert.ok(!/affiliation|CHRU/.test(cff) && !/gt-cite">[^<]*CHRU|CHRU[^<]*<span data-gt-year/.test(read('docs/formats.html')), 'an affiliation in the citation');
    PAGES.forEach(p => {
      const s = read(p);
      assert.ok(/<footer [^>]*data-gt-footer/.test(s) && s.includes('js/version.js') && s.includes('js/site-footer.js'), p);
      assert.ok(!/Copyright Jean-Marie Ravel 2022/.test(s), p + ': the old foot');
    });
  });

  await test('2. docs/formats.html: each French text has its English one', () => {
    const s = read('docs/formats.html'), main = s.slice(s.indexOf('<main'), s.indexOf('</main>'));
    assert.strictEqual((main.match(/lang="fr"/g) || []).length, (main.match(/lang="en"/g) || []).length);
  });

  await test('3. the examples: ages and years of birth agree whatever the year, parents come in pairs, only the index case of the BRCA1 family has a name and a date of birth, invented', () => {
    const { rows } = require('../../js/demo.js');
    const L = new Proxy({}, { get: (_, k) => String(k) });
    for (const which of ['onco', 'hpo']) for (const lang of ['fr', 'eng']) for (const year of [2026, 2041]) {
      const family = rows(which, { lang, year, L }), ids = family.map(r => r.IndivID);
      family.forEach(r => {
        assert.ok(r.Deceased === '1' ? +r.Yob + +r.Age < year : +r.Yob + +r.Age === year, r.Name + ' ' + r.Yob + ' ' + r.Age);
        assert.strictEqual(r.FathID === '0', r.MothID === '0');
        [r.FathID, r.MothID].forEach(p => assert.ok(p === '0' || ids.includes(p)));
        assert.strictEqual(r.civil_name, which === 'onco' && r.proband ? 'DUPONT Marie' : undefined);
        assert.strictEqual(r.dbirth, which === 'onco' && r.proband ? '02/01/' + r.Yob : undefined);
      });
      assert.strictEqual(family[0].comment, 'demo_comment');
    }
  });

  if (url) {
    const { chromium, openTool } = require('./harness');
    const site = url.replace(/tool\.html.*$/, ''), browser = await chromium.launch();

    await test('4. the foot of every page: version, purpose, data, citation, in French and in English', async () => {
      for (const p of PAGES) for (const lang of ['fr', 'eng']) {
        const { ctx, page, errors } = await openTool(browser, site + p, lang);
        const foot = await page.innerText('[data-gt-footer]');
        const wanted = lang === 'fr' ? ['ne calcule aucun risque', 'dispositif médical', "rien n'est envoyé", 'version 0.', 'GPL-3.0', 'Citer GeneTree'] : ['computes no risk', 'medical device', 'nothing is sent', 'version 0.', 'GPL-3.0', 'Cite GeneTree'];
        wanted.forEach(w => assert.ok(foot.includes(w), p + ' ' + lang + ': "' + w + '" missing: ' + foot));
        assert.strictEqual(await page.evaluate(() => document.documentElement.lang), lang === 'fr' ? 'fr' : 'en', p);
        assert.ok(!errors.length, p + ': ' + errors.join());
        await ctx.close();
      }
    });

    await test('5. a change of language changes the foot and the tooltips; no French tooltip in English', async () => {
      const { ctx, page } = await openTool(browser, url, 'fr');
      await page.click('#barLanguage'); await page.waitForTimeout(1800);
      assert.ok(/computes no risk/.test(await page.innerText('[data-gt-footer]')));
      const tips = await page.evaluate(() => [...document.querySelectorAll('#supp_info [title]')].map(e => e.title));
      assert.ok(tips.length >= 24 && !tips.some(t => /[éèàœ]|âge|usage|nombre/.test(t)), tips.join(' | '));
      assert.ok(tips.some(t => /BI-RADS breast density/.test(t)) && tips.some(t => /^HER2/.test(t)) && tips.some(t => t === 'HOXB13: used by CanRisk for prostate'));
      await ctx.close();
    });

    const save = async (page, button) => { const d = page.waitForEvent('download', { timeout: 20000 }); await page.evaluate(b => $(b).click(), button); return fs.readFileSync(await (await d).path(), 'utf8'); };
    for (const lang of ['fr', 'eng']) await test('6. the examples (' + lang + '): opened from the bar, the right mode, CanRisk and Phenopacket without a message; a question before replacing a family', async () => {
      const { ctx, page, alerts, errors } = await openTool(browser, url, lang);
      await page.click('#demoMenu'); await page.click('#demoOnco'); await page.waitForTimeout(1200);
      assert.strictEqual(await page.evaluate(() => hot.countRows()), 12);
      const canrisk = await save(page, '#save_canrisk_fromHot');
      assert.ok(canrisk.startsWith('##CanRisk 4.0\n') && /\n##menarche=12\n/.test(canrisk) && canrisk.includes('\tN:N:N:0:0') && canrisk.includes('\tS:P\t') && !alerts.length, canrisk + alerts);
      const cancers = JSON.parse(await save(page, '#exportPhenopacket'));
      assert.deepStrictEqual(cancers.relatives.map(r => r.diseases.map(d => d.term.id).join()).filter(Boolean).sort(), ['ICD10:C50.9', 'ICD10:C50.9', 'ICD10:C56', 'ICD10:C61']);
      await page.click('#demoMenu'); await page.click('#demoHpo'); await page.waitForTimeout(1200);   // the question is accepted (harness)
      assert.ok(alerts.length === 1 && await page.isChecked('#myCheckHPO') && await page.evaluate(() => hot.countRows()) === 3, alerts.join());
      const p = JSON.parse(await save(page, '#exportPhenopacket')).proband;
      assert.deepStrictEqual([p.phenotypicFeatures.length, p.phenotypicFeatures.filter(f => f.excluded).length, p.interpretations[0].diagnosis.disease.id], [7, 2, 'ORPHA:2322']);
      const fhir = JSON.parse(await save(page, '#exportFHIR')), codes = JSON.stringify(fhir);
      assert.ok(codes.includes('HP:0001263') && !codes.includes('HP:0001250') && !codes.includes('HP:0001627'), 'an excluded sign in the FHIR file');
      assert.ok(!errors.length, errors.join());
      await ctx.close();
    });

    await test('6b. the menu of the examples: one button for the title and the text, "Click to load" under the mouse or the keyboard, nothing out of the menu', async () => {
      for (const [lang, load] of [['fr', 'Cliquer pour charger'], ['eng', 'Click to load']]) {
        const { ctx, page, errors } = await openTool(browser, url, lang);
        const shown = id => page.evaluate(i => getComputedStyle(document.getElementById(i).parentElement).opacity, id);
        await page.click('#demoMenu');
        assert.deepStrictEqual([await page.textContent('#demoOncoLoad'), await shown('demoOncoLoad'), await shown('demoHpoLoad')], [load, '0', '0']);
        const out = await page.evaluate(() => { const m = document.getElementById('demoPanel').getBoundingClientRect();
          return [...document.querySelectorAll('#demoPanel span')].filter(e => { const b = e.getBoundingClientRect(); return b.left < m.left + 10 || b.right > m.right - 10; }).map(e => e.id); });
        assert.deepStrictEqual(out, [], 'text at the edge of the menu');
        const height = () => page.evaluate(() => document.getElementById('demoPanel').offsetHeight), before = await height();
        await page.hover('#demoHpoHint');
        assert.deepStrictEqual([await shown('demoOncoLoad'), await shown('demoHpoLoad'), await height()], ['0', '1', before]);
        await page.mouse.move(5, 600); await page.focus('#demoMenu'); await page.keyboard.press('Tab');
        assert.deepStrictEqual([await page.evaluate(() => document.activeElement.id), await shown('demoOncoLoad')], ['demoOnco', '1']);
        await page.keyboard.press('Escape');
        await page.evaluate(() => $('#viewDrawMode').trigger('click')); await page.click('#demoMenu');
        assert.ok(await page.evaluate(() => { const r = document.getElementById('demoPanel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), 'out of the window in the drawing mode');
        await page.click('#demoHpoHint'); await page.waitForTimeout(1200);          // the text opens the example too
        assert.ok(await page.evaluate(() => hot.countRows()) === 3 && !await page.isVisible('#demoPanel') && !errors.length, errors.join());
        await ctx.close();
      }
    });

    await test('7. clinical history: receptors told as they are, the pill of a CanRisk file, risk factors and positive tests, in both languages', async () => {
      for (const [lang, wanted, never] of [
        ['fr', ['récepteurs aux œstrogènes négatifs', 'HER2 négatif', 'CK14 positif', 'pendant 5 ans', '«b» (densités fibroglandulaires dispersées)', 'Test génétique : BRCA1+, HOXB13+, négatif pour BRCA2.'], /undefined|HER2 positif|CK5/],
        ['eng', ['oestrogen receptor negative', 'HER2 negative', 'CK14 positive', 'pill for 5 years', '"b" (scattered fibroglandular densities)', 'Genetic test: BRCA1+, HOXB13+, negative for BRCA2.'], /undefined|HER2 positive|CK5/]]) {
        const { ctx, page } = await openTool(browser, url, lang);
        await page.evaluate(() => {
          const r = JSON.parse(JSON.stringify(hot.getSourceData()));
          Object.assign(r[0], { Age: '42', Yob: '1984', Disease1: onco()[0], Age1: '39', er_bc_pathology: 'N', her2_bc_pathology: 'N', ck14_bc_pathology: 'P', ck56_bc_pathology: '0', oc_use: 'F:5', mdensity: 'b',
            brca1_gene_test: { type: 'S', result: 'P' }, brca2_gene_test: { type: 'S', result: 'N' }, hoxb13_gene_test: { type: 'T', result: 'P' } });
          hot.loadData(r); tableTreeSync.toTree(); loadStory();
        });
        const story = await page.textContent('#story');
        wanted.forEach(w => assert.ok(story.includes(w), lang + ': "' + w + '" missing: ' + story));
        assert.ok(!never.test(story), story);
        await ctx.close();
      }
    });

    await test('8. CanRisk: people of unknown sex named and left out, a cancer among them blocks; polygenic scores of a file kept', async () => {
      const { ctx, page, alerts } = await openTool(browser, url, 'fr');
      await page.setInputFiles('#submitLoad', path.join(__dirname, '../formats/families/cas-limites-canrisk.json')); await page.waitForTimeout(900);
      const text = await save(page, '#save_canrisk_fromHot'), ids = text.split('\n').filter(l => !l.startsWith('##')).map(l => l.split('\t')[3]);
      assert.deepStrictEqual(ids, ['1', '2', '3', '4', '5', '6', '7', '9', '13']);
      assert.ok(alerts.length === 1 && /Personne \(sexe \?\)/.test(alerts[0]) && /Sœur adoptée/.test(alerts[0]) && !/FCS|Grossesse|Conjoint/.test(alerts[0]), alerts.join());
      await page.setInputFiles('#submitLoad', { name: 'prs.txt', mimeType: 'text/plain', buffer: Buffer.from(text) }); await page.waitForTimeout(900);
      const again = await save(page, '#save_canrisk_fromHot');
      assert.ok(['##PRS_BC=alpha=0.45,zscore=1.12', '##PRS_OC=alpha=0.22,zscore=-0.3', '##Volpara=7.5'].every(l => again.split('\n').includes(l)), again);
      await page.setInputFiles('#submitLoad', path.join(__dirname, '../formats/families/cas-limites-canrisk.json')); await page.waitForTimeout(900);
      await page.evaluate(() => { const r = JSON.parse(JSON.stringify(hot.getSourceData())); Object.assign(r[7], { Disease1: 'cancer_sein', Age1: '38' }); hot.loadData(r); tableTreeSync.toTree(); });
      alerts.length = 0; await page.evaluate(() => $('#save_canrisk_fromHot').click()); await page.waitForTimeout(400);
      assert.ok(alerts.length === 1 && /non conforme/.test(alerts[0]) && /sexe inconnu/.test(alerts[0]), alerts.join());
      await ctx.close();
    });
    await test('9. CanRisk, adoption: an adopted relative is left out, the children kept; an adopted index case without the adoptive family, and said so', async () => {
      const { ctx, page, alerts } = await openTool(browser, url, 'fr');
      const R = (id, name, sex, f, m, more) => ({ FamID: '1', Name: name, IndivID: String(id), FathID: String(f), MothID: String(m), Sex: sex, Affected: '1', Deceased: '0', Age: '40', Yob: '1986', Option: '',
        Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', ...more });
      const family = (index, father) => [R(1, 'Cas', 'F', 2, 3, { proband: true, Option: index }), R(2, 'Papa', 'M', 4, 5, { Age: '70', Yob: '1956', Option: father }), R(3, 'Maman', 'F', 0, 0, { Age: '69', Yob: '1957', Disease1: 'cancer_sein', Age1: '50' }),
        R(4, 'Papi', 'M', 0, 0, { Age: '90', Yob: '1936' }), R(5, 'Mamie', 'F', 0, 0, { Age: '90', Yob: '1936', Disease1: 'cancer_ovaire', Age1: '60' }), R(6, 'Fille', 'F', 7, 1, { Age: '10', Yob: '2016' }), R(7, 'Mari', 'M', 0, 0)];
      const ids = async rows => {
        alerts.length = 0;
        await page.evaluate(r => { hot.loadData(r); tableTreeSync.toTree(); }, rows); await page.waitForTimeout(400);
        return (await save(page, '#save_canrisk_fromHot')).split('\n').filter(l => !l.startsWith('##')).map(l => l.split('\t')).map(c => c[3] + ':' + c[4] + ':' + c[5]).sort();
      };
      // an adopted father: he and his daughter stay, his adoptive parents go
      assert.deepStrictEqual(await ids(family('', 'Adopté')), ['1:2:3', '2:0:0', '3:0:0', '6:7:1', '7:0:0']);
      assert.ok(alerts.length === 1 && /Mamie/.test(alerts[0]) && !/Papa|est adopté :/.test(alerts[0]), alerts.join());
      assert.deepStrictEqual(await ids(family('Adopté', '')), ['1:0:0', '6:7:1', '7:0:0']);
      assert.ok(alerts.length === 1 && /consultant est adopté/.test(alerts[0]) && /Maman/.test(alerts[0]) && /Mamie/.test(alerts[0]), alerts.join());
      assert.strictEqual((await ids(family('', ''))).length, 7);
      assert.strictEqual(alerts.length, 0);
      await ctx.close();
    });

    await test('10. BOADICEA: the same people as CanRisk (adoption, unknown sex, pregnancies), Ashkenazi ancestry, from both buttons', async () => {
      const { ctx, page, alerts } = await openTool(browser, url, 'fr');
      await page.setInputFiles('#submitLoad', path.join(__dirname, '../formats/families/cas-limites-canrisk.json')); await page.waitForTimeout(900);
      const people = t => t.split(/\r?\n/).slice(2).filter(Boolean).map(l => l.split('\t')), canrisk = (await save(page, '#save_canrisk_fromHot')).split('\n').filter(l => !l.startsWith('##')).map(l => l.split('\t'));
      for (const button of ['#exportBOADICEA', '#boadicea_download']) {
        alerts.length = 0;
        const rows = people(await save(page, button));
        assert.deepStrictEqual(rows.map(c => c.slice(3, 7).join()).sort(), canrisk.map(c => c.slice(3, 7).join()).sort());
        assert.ok(rows.every(c => c.length === 32) && rows.find(c => c[3] === '1')[16] === '1', JSON.stringify(rows[0]));
        assert.deepStrictEqual(rows.filter(c => c[7] !== '0').map(c => c[3] + c[7]).sort(), ['11', '61']);
        assert.ok(alerts.length === 1 && /BOADICEA enregistré/.test(alerts[0]) && /Sœur adoptée/.test(alerts[0]) && !/CanRisk/.test(alerts[0]), alerts.join());
      }
      // two pairs of identical twins: a character each, in both files
      await page.setInputFiles('#submitLoad', path.join(__dirname, 'fixtures/layout/13-jumeaux.json')); await page.waitForTimeout(900);
      for (const button of ['#exportBOADICEA', '#save_canrisk_fromHot']) {
        const pairs = {}; (await save(page, button)).split(/\r?\n/).map(l => l.split('\t')).filter(c => /^[1-9A]$/.test(c[7])).forEach(c => { (pairs[c[7]] = pairs[c[7]] || []).push(c[4] + '+' + c[5]); });
        assert.ok(Object.keys(pairs).length >= 2 && Object.values(pairs).every(p => p.length === 2 && p[0] === p[1]), button + JSON.stringify(pairs));
      }
      await ctx.close();
    });

    await test('11. PED: who is affected (2), said without a disease (1), nothing said or only suspected (0)', async () => {
      const { ctx, page } = await openTool(browser, url, 'fr');
      const status = async demo => {
        await page.evaluate(d => $(d).click(), demo); await page.waitForTimeout(1200);
        return (await save(page, '#savePed')).trim().split('\r\n').map(l => l.split('\t')).map(c => c.length + ':' + c[1] + ':' + c[5]).join(' ');
      };
      assert.strictEqual(await status('#demoOnco'), '6:1:0 6:2:2 6:3:2 6:4:0 6:5:0 6:6:0 6:7:2 6:8:0 6:9:2 6:10:0 6:11:0 6:12:0');
      assert.strictEqual(await status('#demoHpo'), '6:1:2 6:2:0 6:3:0');
      assert.deepStrictEqual(await page.evaluate(() => [{ Disease1: 'Syndrome Kabuki (?)' }, { cancer_rein_diagnosis_age: '' }, { phenotype: { hpo: [{ status: 'excluded' }], diseases: [] } }, { no_disease: true }].map(pedStatus)), ['0', '2', '0', '1']);
      await ctx.close();
    });
    await browser.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
