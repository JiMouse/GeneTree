// GEDCOM, round trip: each family is opened in the tool, written with the button GEDCOM, and the file opened again: the
// same people, sexes, years of birth and parents. In the file itself, every pointer leads to a record, and a person
// points (FAMS) to the families where he or she is a parent, all of them and no other; a family lists (CHIL) the people
// who point to it as a child (FAMC), all of them and no other.
//   node gedcom.js <tool url>
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.log('usage: node gedcom.js <tool url>'); process.exit(1); }

const FIX = path.join(__dirname, 'fixtures');
const list = dir => fs.readdirSync(path.join(FIX, dir)).filter(f => /\.json$/.test(f) && f !== 'index.json').map(f => path.join(FIX, dir, f));
const FAMILIES = [
  ...['a4-demi-oncle', 'courrier-oncogenetique', 'famille-noms-par-defaut', 'fratrie-annees', 'grande-famille'].map(f => path.join(FIX, f + '.json')),
  ...list('layout'), '#demoOnco', '#demoHpo'];

// what a GEDCOM file of GeneTree carries (docs/formats.html): structure, names without their accents, sex, year of birth
const people = (page) => page.evaluate(() => {
  const text = v => (v === undefined || v === null ? '' : String(v).trim());
  const plain = v => text(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // as every export: without the "SansEnfant" rows, nor the partner tied to the family only by one of them
  return withoutNoChildrenRows(JSON.parse(JSON.stringify(hot.getSourceData().filter(r => r.IndivID)))).map(r =>
    [text(r.IndivID), plain(r.Name), /^[MF]$/.test(r.Sex) ? r.Sex : 'U', (text(r.Yob).match(/\d{4}/) || [''])[0], text(r.FathID) || '0', text(r.MothID) || '0', r.proband ? 'index' : ''].join(' | ')).sort();
});

// the pointers of a file: [what is wrong]
function wrongPointers(ged) {
  const records = {}, wrong = [];
  let r = null;
  ged.split('\r\n').forEach(l => {
    const m = l.match(/^(\d) (?:(@\w+@) )?(\w+)(?: (.*))?$/);
    if (!m) { wrong.push('line: ' + l); return; }
    if (m[1] === '0') { r = { tag: m[3] }; if (m[2]) records[m[2]] = r; }
    else if (/^(HUSB|WIFE|CHIL|FAMC|FAMS)$/.test(m[3])) (r[m[3]] = r[m[3]] || []).push(m[4]);
  });
  Object.entries(records).forEach(([id, x]) => {
    ['HUSB', 'WIFE', 'CHIL'].forEach(t => (x[t] || []).forEach(p => { if (!records[p] || records[p].tag !== 'INDI') wrong.push(id + ' ' + t + ' ' + p); }));
    ['FAMC', 'FAMS'].forEach(t => (x[t] || []).forEach(p => { if (!records[p] || records[p].tag !== 'FAM') wrong.push(id + ' ' + t + ' ' + p); }));
    if (x.tag === 'FAM') {
      const children = Object.keys(records).filter(p => (records[p].FAMC || []).includes(id));
      if (!children.length || children.sort().join() !== (x.CHIL || []).slice().sort().join()) wrong.push(id + ' CHIL ' + (x.CHIL || []).join() + ', children ' + children.join());
    }
    if (x.tag !== 'INDI') return;
    const parentIn = Object.keys(records).filter(f => records[f].tag === 'FAM' && [...(records[f].HUSB || []), ...(records[f].WIFE || [])].includes(id));
    if (parentIn.sort().join() !== (x.FAMS || []).slice().sort().join()) wrong.push(id + ' FAMS ' + (x.FAMS || []).join() + ', parent in ' + parentIn.join());
  });
  return wrong;
}

(async () => {
  const browser = await chromium.launch();
  const { page, alerts, errors } = await openTool(browser, url);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gedcom-'));
  let pass = 0, fail = 0;
  const roundTrip = async (name) => {
    try {
      alerts.length = 0; errors.length = 0;
      const before = await people(page);
      const wait = page.waitForEvent('download', { timeout: 4000 }).catch(() => null);
      await page.evaluate(() => $('#exportGEDCOM').click()).catch(e => errors.push(e.message));
      const d = await wait;
      if (!d) throw new Error('no file: ' + (alerts.join(' ') || errors.join(' ')).slice(0, 200));
      const file = path.join(tmp, name + '.ged');
      await d.saveAs(file);
      const wrong = wrongPointers(fs.readFileSync(file, 'utf8'));
      await page.setInputFiles('#submitLoad', file);
      await page.waitForTimeout(700);
      const after = await people(page);
      const lost = before.filter(l => !after.includes(l)).map(l => '- ' + l), added = after.filter(l => !before.includes(l)).map(l => '+ ' + l);
      const said = [...wrong, ...lost, ...added, ...alerts.filter(a => !/données médicales n'y sont pas/.test(a)), ...errors];
      if (said.length) throw new Error(said.length + ' differences\n     ' + said.slice(0, 8).join('\n     '));
      pass++; console.log('ok   ' + name + ': ' + before.length + ' people');
    } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message); }
  };
  for (const f of FAMILIES) {
    if (f[0] === '#') await page.evaluate(b => $(b).click(), f);     // the examples of the menu Exemples
    else await page.setInputFiles('#submitLoad', f);
    await page.waitForTimeout(700);
    await roundTrip(f.replace('#demo', 'exemple-').replace(/^.*[\\/]|\.json$/g, ''));
  }
  // a file of genealogy with one parent only, whose sex is not given: the other one added, unknown, and the family drawn
  try {
    alerts.length = 0; errors.length = 0;
    const one = ['0 HEAD', '1 CHAR UTF-8', '0 @I1@ INDI', '1 NAME Marie /DUPONT/', '1 SEX F', '1 FAMC @F1@', '0 @I2@ INDI', '1 NAME Anne /MARTIN/', '1 FAMS @F1@', '0 @F1@ FAM', '1 WIFE @I2@', '1 CHIL @I1@', '0 TRLR', ''].join('\r\n');
    await page.setInputFiles('#submitLoad', { name: 'one.ged', mimeType: 'text/plain', buffer: Buffer.from(one) });
    await page.waitForTimeout(700);
    const got = await page.evaluate(() => [hot.getSourceData().map(r => [r.Name, r.IndivID, r.FathID, r.MothID, r.Sex].join('|')), gtHistory.current(opts).map(p => p.name).sort().join()]);
    if (JSON.stringify(got) !== JSON.stringify([['Marie DUPONT|1|3|2|F', 'Anne MARTIN|2|0|0|F', '|3|0|0|M'], '1,2,3']) || errors.length) throw new Error(JSON.stringify([got, alerts, errors]));
    pass++; console.log('ok   one parent only');
  } catch (e) { fail++; console.log('FAIL one parent only: ' + e.message); }
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
