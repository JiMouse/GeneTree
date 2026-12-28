// The drawing outside cancer genetics: long words and comments side by side ("test présymptomatique négatif",
// "conductrice DMD") without a text over another, a disease found before one year, the line of a couple that goes over
// someone standing between the partners, the copy number of a carrier beside the line to the parents.
// usage: node drawing_texts.js http://localhost:8000/GeneTree/tool.html
const { chromium, openTool } = require('./harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const expect = (c, m) => { if (!c) throw new Error(m); };

// Id., name, father, mother, sex, then what else is known
const R = (id, name, father, mother, sex, more) => Object.assign({ FamID: '1', IndivID: id, Name: name, FathID: father, MothID: mother, Sex: sex, Affected: '1', Deceased: '0', Age: '', Yob: '', Disease1: '', Age1: '', proband: id === '1' }, more);
const HD = 'maladie de Huntington';
const huntington = [R('1', 'MARTIN Paul', '2', '3', 'M', { Age: '28' }), R('2', 'Père', '4', '5', 'M', { Age: '57', Disease1: HD, Age1: '48' }), R('3', 'Mère', '0', '0', 'F'),
  R('4', 'Grand-Père pat', '0', '0', 'M', { Deceased: '1', Age: '61', Disease1: HD, Age1: '50' }), R('5', 'Grand-Mère pat', '0', '0', 'F'),
  R('7', 'Tante', '4', '5', 'F', { Age: '52', comment: 'test présymptomatique négatif' }), R('8', 'Tante2', '4', '5', 'F', { Age: '50', Disease1: HD, Age1: '44' })];
const duchenne = [R('1', 'Lucas', '2', '3', 'M', { Age: '5', Disease1: 'myopathie de Duchenne', Age1: '4' }), R('2', 'Père', '0', '0', 'M'), R('3', 'Mère', '6', '7', 'F', { Age: '34', comment: 'conductrice DMD', carrier: true, copy_number: 'het' }),
  R('6', 'Grand-Père mat', '0', '0', 'M'), R('7', 'Grand-Mère mat', '0', '0', 'F'), R('8', 'Oncle mat', '6', '7', 'M', { Deceased: '1', Age: '19', Disease1: 'myopathie de Duchenne', Age1: '0' })];
// the father has had three partners, the mother two: one of the lines goes over someone
const unions = [R('1', 'EVA', '2', '3', 'F'), R('2', 'PERE', '0', '0', 'M'), R('3', 'MERE', '0', '0', 'F'), R('4', 'X', '0', '0', 'F'), R('5', 'Y', '0', '0', 'F'), R('6', 'Z', '0', '0', 'M'),
  R('7', 'A', '2', '4', 'M'), R('8', 'B', '2', '5', 'F'), R('9', 'C', '6', '3', 'M')];

(async () => {
  let failed = 0;
  const browser = await chromium.launch();
  const test = async (name, rows, fn) => {
    const { ctx, page, errors } = await openTool(browser, url, 'fr');
    try {
      await page.evaluate(l => { hot.loadData(l); tableTreeSync.toTree(); }, rows); await page.waitForTimeout(900);
      await fn(page); expect(!errors.length, 'page errors: ' + errors.join(' | ')); console.log('PASS ' + name);
    } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).slice(0, 700)); }
    await ctx.close();
  };
  const over = (page) => page.evaluate(() => {
    const all = $('#pedigree .diagram > g').filter(function () { return this.__data__ && this.__data__.data && !this.__data__.data.hidden; }).get()
      .map(g => ({ who: g.__data__.data.name, boxes: [...g.querySelectorAll('text.ped_label')].flatMap(t => t.children.length ? [...t.children] : [t]).map(t => t.getBoundingClientRect()).filter(r => r.width) })), out = [];
    all.forEach((a, i) => all.slice(0, i).forEach(c => a.boxes.forEach(p => c.boxes.forEach(q => { if (p.left < q.right + 1 && p.right > q.left - 1 && p.top < q.bottom - 2 && p.bottom > q.top + 2) out.push(a.who + '/' + c.who); }))));
    return out;
  });
  await test('"test présymptomatique négatif" beside "maladie de Huntington: 44": apart, whole', huntington, async (page) => {
    const o = await over(page); expect(!o.length, 'texts touching: ' + o);
    expect((await page.evaluate(() => $('#pedigree .ped_comment tspan').map(function () { return this.textContent; }).get().join(' '))) === 'test présymptomatique négatif', 'comment cut');
  });
  await test('"conductrice DMD" beside her brother; "< 1 an" for a disease found before one year; "Het" beside the line', duchenne, async (page) => {
    const o = await over(page); expect(!o.length, 'texts touching: ' + o);
    const texts = await page.evaluate(() => $('#pedigree .indi_details').map(function () { return this.textContent.trim(); }).get());
    expect(texts.includes('myopathie de Duchenne: < 1 an') && texts.includes('myopathie de Duchenne: 4'), JSON.stringify(texts));
    expect((await page.evaluate(() => $('#pedigree .indi_details tspan').map(function () { return this.textContent.trim(); }).get())).some(l => /< 1 an$/.test(l)), 'the age cut in two lines');
    const het = await page.evaluate(() => { const t = document.querySelector('#pedigree .badge-copy').getBBox(); return t.x; });
    expect(het > 1, 'over the line to the parents: ' + het);
  });
  await test('three unions of the father: the line that goes over someone is not a double line', unions, async (page) => {
    // the horizontal pieces of the lines of the couples, on the row of the parents
    const near = await page.evaluate(() => {
      const flat = [];
      document.querySelectorAll('#pedigree path').forEach(p => { const d = p.getAttribute('d') || '', re = /M\s*(-?[\d.]+)[ ,](-?[\d.]+)\s*(?:L\s*(-?[\d.]+)[ ,](-?[\d.]+)|H\s*(-?[\d.]+))/g; if (!p.__data__ || !p.__data__.mother) return;
        const pts = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); for (let i = 0; i + 3 < pts.length; i += 2) if (Math.abs(pts[i + 1] - pts[i + 3]) < 0.01 && Math.abs(pts[i] - pts[i + 2]) > 5) flat.push({ y: pts[i + 1], lo: Math.min(pts[i], pts[i + 2]), hi: Math.max(pts[i], pts[i + 2]) }); });
      const out = []; flat.forEach((a, i) => flat.slice(0, i).forEach(b => { const dy = Math.abs(a.y - b.y); if (dy > 0.5 && dy < 7 && Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) > 5) out.push(dy); }));
      return { n: flat.length, out };
    });
    expect(near.n > 3 && !near.out.length, JSON.stringify(near));
  });
  await browser.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
