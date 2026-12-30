// Makes the figures of the guide (docs/guide.html): pictures of the tool with numbers on them, in French and in
// English, in data/images/guide/. To run again when the interface changes, then look at the figures and at the
// numbers of the text.
// usage: node scripts/guide-figures.js http://localhost:8000/GeneTree/tool.html
//        (Playwright, and the site served as for the tests: tests/tool-page/README.md)
const path = require('path');
const { chromium, openTool } = require('../tests/tool-page/harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const OUT = path.join(__dirname, '..', 'data', 'images', 'guide');

// marks: [[selector, 'left' | 'before' | 'top'], …], numbered in this order from `first`; the picture goes from the top of
// the first element of `area` to the bottom of the last one
async function figure(page, name, area, marks, first = 1, pad = 14, padY = pad) {
  const clip = await page.evaluate(([area, marks, first, pad, padY]) => {
    document.querySelectorAll('.guide-mark').forEach(m => m.remove());
    document.body.style.paddingTop = '24px';                          // room for the numbers above the bar
    if (document.activeElement) document.activeElement.blur();
    const box = (s) => {
      const e = [...document.querySelectorAll(s)].find(x => x.getBoundingClientRect().width);
      if (!e) throw new Error('not on the page: ' + s);
      const r = e.getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
    };
    marks.forEach(([s, side], i) => {
      const b = box(s), m = document.createElement('div');
      m.className = 'guide-mark'; m.textContent = first + i;
      m.style.cssText = 'position:absolute;z-index:200000;width:24px;height:24px;border-radius:50%;background:#c00000;color:#fff;border:2px solid #fff;' +
        'font:bold 13px/20px Arial,sans-serif;text-align:center;pointer-events:none;box-shadow:0 1px 3px rgba(0,0,0,.4);' +
        (side === 'before' ? `left:${b.x - 30}px;top:${b.y + b.h / 2 - 12}px` : side === 'left' ? `left:${b.x - 13}px;top:${b.y + b.h / 2 - 12}px` : `left:${b.x + b.w / 2 - 12}px;top:${b.y - 15}px`);
      document.body.appendChild(m);
    });
    const all = area.map(box), x = Math.min(...all.map(b => b.x)), y = Math.min(...all.map(b => b.y));
    const right = Math.max(...all.map(b => b.x + b.w)), low = Math.max(...all.map(b => b.y + b.h));
    return { x: Math.max(0, x - pad), y: Math.max(0, y - padY), width: right - x + 2 * pad, height: low - y + 2 * padY };
  }, [area, marks, first, pad, padY]);
  await page.screenshot({ path: path.join(OUT, name + '.png'), clip, fullPage: true });
  await page.evaluate(() => document.querySelectorAll('.guide-mark').forEach(m => m.remove()));
}

(async () => {
  const b = await chromium.launch();
  for (const [language, short, text] of [
    ['fr', 'fr', "Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. Sa mère : cancer de l'ovaire à 52 ans, décédée à 60 ans. Son père a un demi-frère paternel."],
    ['eng', 'en', 'She has 2 sisters, one of whom died of breast cancer at 45. Her mother had ovarian cancer at 52 and died at 60. Her father has a paternal half-brother.']]) {
    const { ctx, page } = await openTool(b, url, language);
    const wait = (ms) => page.waitForTimeout(ms);
    await page.evaluate(() => sessionStorage.setItem('__a4_default', '1'));

    await figure(page, short + '-1-page', ['#dropdownFam', '#demoMenu', '#freeTextBlock', '#exportBOADICEA', '#dataTable'], [
      ['#dropdownFam button', 'top'], ['#file-selector', 'top'], ['#exportJson0', 'top'], ['#folderMenu', 'top'], ['#viewMenu', 'top'], ['#reset', 'top'], ['#demoMenu', 'top'],
      ['#freeText', 'left'], ['#supp_edit_info', 'left'], ['#pheno_edit_btn', 'top'], ['label[for="myCheckOnco"], #myCheckOnco', 'top'], ['#add-parents', 'top'], ['#dataTable', 'left'], ['#exportBOADICEA', 'top']]);

    await page.click('#dropdownFam button'); await wait(400);
    await figure(page, short + '-2-new-family', ['#dropdownFam button', '#dropdownFam .dropdown-menu'], [], 1, 0);
    await page.keyboard.press('Escape'); await page.mouse.click(700, 5); await wait(200);

    await page.fill('#freeText', text); await page.click('#freeTextAnalyse');
    await page.waitForFunction(() => !document.querySelector('.freeTextHpoWait') && document.querySelector('#freeTextApply').offsetParent, null, { timeout: 30000 }); await wait(400);
    await figure(page, short + '-3-free-text', ['#freeTextBlock'], [['#freeTextFile', 'left'], ['#freeTextDictate', 'top'], ['#freeTextAnalyse', 'top'], ['#freeTextApply', 'left']]);
    await page.click('#freeTextClear');

    await page.evaluate(() => document.querySelector('#demoOnco').click()); await wait(600);
    await page.evaluate(() => { const x = [...document.querySelectorAll('.ui-dialog-buttonset button')].find(e => e.offsetParent); if (x) x.click(); }); await wait(1200);
    await page.evaluate(() => {                                       // an invented name for the index case
      const rows = hot.getSourceData().map(r => Object.assign({}, r)), i = rows.find(r => r.proband == true) || rows[0];
      Object.assign(i, { civil_name: 'DUPONT Marie', last_name: 'DUPONT', first_name: 'Marie' }); hot.loadData(rows); gtReport.show();
    }); await wait(800);
    const at = await page.evaluate(() => {
      const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(e => e.__data__ && e.__data__.data && e.__data__.data.proband);
      g.scrollIntoView({ block: 'center' });
      const r = g.querySelector('path, rect, circle').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
    });
    await page.mouse.click(at[0], at[1]); await wait(900);
    await page.evaluate(() => {                                       // the menu inside the drawing, and still there in a picture of the whole page
      const m = document.querySelector('#node_menu'), r = m.getBoundingClientRect(), low = document.querySelector('#pedigree_area').getBoundingClientRect().bottom - 12;
      const top = Math.min(r.top, low - r.height) + scrollY, left = r.left + scrollX;
      NodeMenu.reposition = () => {};
      document.body.appendChild(m);
      for (const [k, v] of [['position', 'absolute'], ['top', top + 'px'], ['left', left + 'px'], ['bottom', 'auto'], ['right', 'auto'], ['transform', 'none'], ['animation', 'none'], ['transition', 'none'], ['opacity', '1']]) m.style.setProperty(k, v, 'important');
    });
    await figure(page, short + '-4-pedigree', ['#pedigree_area', '#pedigreeButtons'], [['#pedigrees .fa-undo', 'before'], ['#node_menu', 'top'], ['#node_properties', 'top']]);
    await page.keyboard.press('Escape'); await wait(200);

    await page.evaluate(() => { window.showOpenFilePicker = undefined; });
    await page.evaluate(() => gtView.set({ prescription: false }));        // the figure shows the report
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#reportAdd')]);
    await chooser.setFiles(path.join(__dirname, '..', 'data', 'report-templates', short + '-cancer.docx')); await wait(900);
    await figure(page, short + '-5-report', ['#storyBlock'], [['#story', 'left'], ['#report_template', 'top'], ['#reportAdd', 'top'], ['#reportFields', 'left'], ['#reportCreate', 'left'], ['#reportTagsBox', 'left']], 1, 16, 0);
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
