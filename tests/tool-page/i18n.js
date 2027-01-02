// The tool in English: no text of the French language file left on the page, loaded in English or switched from
// French with the person's editor and the floating menu open; the buttons above the drawing on one line, their titles
// in English; the age under a symbol "40 y"; a change of language keeps the family. node i18n.js <tool url>
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.log('usage: node i18n.js <tool url>'); process.exit(0); }

// the texts of each language file (lang, title, placeholder)
const texts = (file) => {
  const c = { window: {}, $: () => ({}), console };
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../lang', file), 'utf8') +
    ';this.__t = [lang, title, typeof placeholder !== "undefined" ? placeholder : {}];', c);
  const out = {};
  c.__t.forEach((o, n) => Object.keys(o).forEach(k => { if (typeof o[k] === 'string') out[n + ':' + k] = o[k].trim(); }));
  return out;
};
const FR = texts('lang.fr.js'), EN = texts('lang.eng.js');
// French texts that differ from the English one (and are long enough not to be a name or a code)
const frenchOnly = [...new Set(Object.keys(FR).filter(k => FR[k] && FR[k] !== EN[k] && FR[k].length > 3 && !Object.values(EN).includes(FR[k])).map(k => FR[k]))];

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  for (const mode of ['loaded in English', 'switched from French']) {
    const { ctx, page, errors } = await openTool(b, url, mode === 'loaded in English' ? 'eng' : 'fr');
    try {
      await page.setViewportSize({ width: 1920, height: 1100 });		// the editor docked beside the drawing
      const clickIndex = async () => {
        const s = await page.evaluate(() => { const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(x => x.__data__.data.proband); g.scrollIntoView({ block: 'center' }); const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
        await page.mouse.click(s.x, s.y); await page.waitForTimeout(700);
      };
      await page.evaluate(() => { const d = ptree.copy_dataset(gtHistory.current(opts)); d.find(p => p.proband).age = '40'; opts.dataset = d; ptree.rebuild(opts); });
      await page.waitForTimeout(400);
      await clickIndex();
      if (mode === 'switched from French') {
        await page.evaluate(() => $('#LangSetterEng').click()); await page.waitForTimeout(1800);
        await clickIndex();
      }
      const seen = await page.evaluate(() => {
        const out = [];
        const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
        document.querySelectorAll('body *').forEach(el => {
          if (['SCRIPT', 'STYLE'].includes(el.tagName) || el.closest('#story, #freeText, tbody') || !vis(el)) return;
          [...el.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) out.push(n.textContent.trim()); });
          ['title', 'placeholder', 'aria-label'].forEach(a => { const v = el.getAttribute(a); if (v) out.push(v.trim()); });
        });
        return out;
      });
      const french = [...new Set(seen.filter(t => frenchOnly.includes(t)))];
      assert.deepStrictEqual(french, [], 'French texts: ' + french.join(' | '));
      const tools = await page.evaluate(() => ({
        tops: $('#pedigree_history .gt-history-btn > i.fa:visible').map(function () { return Math.round(this.getBoundingClientRect().top); }).get(),
        undo: $('#pedigree_history .fa-undo').attr('title'), editor: $('#node_properties').is(':visible'), menu: $('#node_menu').is(':visible'),
        age: $('#pedigree text.indi_details').filter(function () { return /^40 /.test(this.textContent); }).text()
      }));
      assert.ok(tools.editor && tools.menu, 'editor and menu open: ' + JSON.stringify(tools));
      assert.ok(tools.tops.length >= 5 && tools.tops.every(t => Math.abs(t - tools.tops[0]) <= 2), 'buttons on one line: ' + tools.tops);
      assert.strictEqual(tools.undo, EN['1:undo']);
      assert.strictEqual(tools.age, '40 y');
      assert.ok(!errors.length, errors.join(' | '));
      console.log('PASS the tool ' + mode + ': no French text, buttons on one line with English titles, "40 y"');
    } catch (e) { failed++; console.log('FAIL the tool ' + mode + '\n     ' + String(e.message).slice(0, 800)); }
    await ctx.close();
  }
  // a change of language keeps the family: the known diseases and the names GeneTree gave translated, a disease
  // typed freely kept as it is; and back
  {
    const { ctx, page, errors } = await openTool(b, url, 'fr');
    try {
      await page.evaluate(() => {
        const rows = JSON.parse(JSON.stringify(hot.getSourceData()));
        Object.assign(rows[0], { Age: '40', Disease1: 'cancer_sein', Age1: '38', Disease2: 'maladie rare', Age2: '10' });
        rows.push({ FamID: '1', Name: 'Frère', IndivID: '4', FathID: '2', MothID: '3', Sex: 'M', Affected: '1', Deceased: '0', Age: '', Yob: '', Disease1: 'mélanome', Age1: '50' });
        hot.loadData(rows); tableTreeSync.toTree();
      });
      await page.waitForTimeout(600);
      const state = () => page.evaluate(() => ({ rows: hot.getSourceData().map(r => [r.Name, r.Disease1 || '', r.Disease2 || ''].join('/')), drawn: gtHistory.current(opts).length,
        legend: opts.diseases.some(d => d.type === 'breast_cancer') }));
      await page.evaluate(() => $('#LangSetterEng').click()); await page.waitForTimeout(2000);
      const en = await state();
      assert.deepStrictEqual(en.rows, ['Consultand/breast_cancer/maladie rare', 'Father//', 'Mother//', 'Brother/melanoma/']);
      assert.ok(en.drawn === 4 && en.legend, JSON.stringify(en));
      await page.evaluate(() => $('#LangSetterFr').click()); await page.waitForTimeout(2000);
      assert.deepStrictEqual((await state()).rows, ['Consultant(e)/cancer_sein/maladie rare', 'Père//', 'Mère//', 'Frère/mélanome/']);
      assert.ok(!errors.length, errors.join(' | '));
      console.log('PASS a change of language keeps the family, its known diseases and default names translated, and back');
    } catch (e) { failed++; console.log('FAIL a change of language keeps the family\n     ' + String(e.message).slice(0, 800)); }
    await ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
