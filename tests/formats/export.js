// The files GeneTree writes, for the official validators of each format (see README.md of this folder).
//
//   node export.js http://localhost:8000/GeneTree/tool.html <output folder>
//
// Every family below is opened in the tool with "Charger un fichier", as a user does, then written with the buttons
// CanRisk, FHIR and Phenopacket. <output folder>/canrisk/NAME.txt, fhir/NAME.json, phenopacket/NAME.json, and
// summary.json: what was written, or the message with which GeneTree refused to write a file. Then the CanRisk and the
// FHIR files are opened in the tool (round trip): the same CanRisk file written again, the same people read from FHIR.
// (A Phenopacket is not read by GeneTree.) A difference, or an export refused without a message, fails.
const fs = require('fs');
const path = require('path');
const { chromium, openTool } = require('../tool-page/harness');
const [url, out] = process.argv.slice(2);
if (!url || !out) { console.log('usage: node export.js <tool url> <output folder>'); process.exit(1); }

const FIX = path.join(__dirname, '../tool-page/fixtures');
const list = (dir) => fs.readdirSync(path.join(FIX, dir)).filter(f => /\.json$/.test(f) && f !== 'index.json').map(f => path.join(FIX, dir, f));
const FAMILIES = [
  ...['a4-demi-oncle', 'courrier-oncogenetique', 'famille-noms-par-defaut', 'fratrie-annees', 'grande-famille', 'pedigree-mcp-v1'].map(f => path.join(FIX, f + '.json')),
  ...list('layout'), ...list('genotree-examples'), ...fs.readdirSync(path.join(__dirname, 'families')).map(f => path.join(__dirname, 'families', f)),
];

// what is compared after a FHIR round trip: every person, with the names of the parents (FHIR renumbers the people)
const people = (page) => page.evaluate(() => {
  const rows = hot.getSourceData().filter(r => r.IndivID), name = {};
  const text = v => (v === undefined || v === null ? '' : String(v).trim());
  const known = r => text(r.Name) || '?';
  rows.forEach(r => { name[text(r.IndivID)] = known(r); });
  return rows.filter(r => !isNoChildrenOption(r.Option)).map(r => {
    const diseases = [];
    [1, 2, 3].filter(i => text(r['Disease' + i])).forEach(i => text(r['Age' + i]).split(',').forEach(a => diseases.push(text(r['Disease' + i]) + ' ' + a.trim().replace(/^\?$/, ''))));
    Object.keys(r).filter(k => /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age').forEach(k => text(r[k]).split(',').forEach(a => diseases.push(k.replace(/_diagnosis_age$/, '') + ' ' + a.trim().replace(/^\?$/, ''))));
    const ph = r.phenotype || {};
    return [known(r), r.Sex === 'M' || r.Sex === 'F' ? r.Sex : 'U', text(r.Deceased) === '1' ? 'dead' : '', text(r.Age), (text(r.Yob).match(/\d{4}/) || [''])[0], text(r.Option),
      text(r.comment), 'of ' + (name[text(r.FathID)] || '-') + ' and ' + (name[text(r.MothID)] || '-'), diseases.join(', '),
      (ph.hpo || []).filter(h => h.status === 'present').map(h => h.id).join(' '), (ph.diseases || []).filter(d => d.status === 'confirmed').map(d => d.id).join(' ')].join(' | ');
  }).sort();
});

(async () => {
  let failed = 0;
  for (const d of ['canrisk', 'fhir', 'phenopacket']) fs.mkdirSync(path.join(out, d), { recursive: true });
  const browser = await chromium.launch();
  const { page, alerts, errors } = await openTool(browser, url, process.env.GT_LANG || 'fr');
  const summary = [];
  for (const file of [...FAMILIES, '#demoOnco', '#demoHpo']) {
    const name = file.replace('#demo', 'exemple-').replace(/^.*[\\/]|\.json$/g, '');
    if (file[0] === '#') await page.evaluate(b => $(b).click(), file);      // the examples of the menu Exemples
    else await page.setInputFiles('#submitLoad', file);
    await page.waitForTimeout(700);
    const row = { family: name, people: await page.evaluate(() => hot.getSourceData().filter(r => r.IndivID).length) };
    for (const [format, button, ext] of [['canrisk', '#save_canrisk_fromHot', 'txt'], ['fhir', '#exportFHIR', 'json'], ['phenopacket', '#exportPhenopacket', 'json']]) {
      alerts.length = 0; errors.length = 0;
      const wait = page.waitForEvent('download', { timeout: format === 'phenopacket' ? 20000 : 2500 }).catch(() => null);
      await page.evaluate(b => $(b).click(), button);
      let d = null;
      // CanRisk: a year of birth missing for someone deceased is asked for, with an estimate: the estimate is accepted
      if (format === 'canrisk') {
        await page.waitForTimeout(250);
        const asked = await page.$('.ui-dialog:visible #canrisk_yob');
        if (asked) { row.estimated = await page.locator('#canrisk_yob input').count(); await page.click('.ui-dialog:has(#canrisk_yob) .gt-tb-primary'); }
      }
      d = await wait;
      const said = alerts.join(' ').replace(/\s+/g, ' ');
      if (d) { if (said) row[format + '_message'] = said; await d.saveAs(path.join(out, format, name + '.' + ext)); row[format] = 'written'; }
      else row[format] = 'refused: ' + (alerts.join(' ') || errors.join(' ') || 'no message').replace(/\s+/g, ' ').slice(0, 300);
      await page.evaluate(() => $('.ui-dialog-content').each(function () { try { $(this).dialog('close'); } catch (e) { /* not a dialog any more */ } }));
    }
    // the round trips
    const before = await people(page);
    if (row.canrisk === 'written') {
      const first = fs.readFileSync(path.join(out, 'canrisk', name + '.txt'), 'utf8');
      await page.setInputFiles('#submitLoad', path.join(out, 'canrisk', name + '.txt')); await page.waitForTimeout(600);
      const wait = page.waitForEvent('download', { timeout: 4000 }).catch(() => null);
      await page.evaluate(() => $('#save_canrisk_fromHot').click());
      const d = await wait, again = d ? fs.readFileSync(await d.path(), 'utf8') : '';
      const a = first.split('\n').sort(), b = again.split('\n').sort();       // the order of the people has no meaning
      row.canrisk_again = a.join('\n') === b.join('\n') ? 'same' : 'DIFFERENT';
      a.filter(l => !b.includes(l)).forEach(l => console.log('  - ' + l)); b.filter(l => !a.includes(l)).forEach(l => console.log('  + ' + l));
    }
    await page.setInputFiles('#submitLoad', path.join(out, 'fhir', name + '.json')); await page.waitForTimeout(600);
    const after = await people(page);
    row.fhir_again = JSON.stringify(before) === JSON.stringify(after) ? 'same' : 'DIFFERENT';
    if (row.fhir_again !== 'same') { before.filter(l => !after.includes(l)).forEach(l => console.log('  - ' + l)); after.filter(l => !before.includes(l)).forEach(l => console.log('  + ' + l)); }
    if (/DIFFERENT|no message/.test(JSON.stringify(row))) failed++;
    summary.push(row);
    console.log(JSON.stringify(row));
  }
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
  await browser.close();
  const count = (k, v) => summary.filter(r => String(r[k]).startsWith(v)).length;
  console.log(summary.length + ' families; CanRisk written ' + count('canrisk', 'written') + ', refused with a reason ' + count('canrisk', 'refused') +
    ', round trip ' + count('canrisk_again', 'same') + '/' + count('canrisk', 'written') + '; FHIR round trip ' + count('fhir_again', 'same') + '/' + count('fhir', 'written'));
  process.exit(failed ? 1 : 0);
})();
