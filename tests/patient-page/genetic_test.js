// Information for the patient (docs/genetic-test.html, js/genetic-test.js, lang/genetic-test.*.js).
// usage: node genetic_test.js http://localhost:8000/GeneTree/
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { chromium } = require('playwright');
const [base] = process.argv.slice(2);
if (!base) { console.error('usage: node genetic_test.js <site url>'); process.exit(2); }
const ROOT = path.join(__dirname, '../..'), url = base + 'docs/genetic-test.html';
const SCREENS = { onco: ['dna', 'cancer', 'transmission', 'test', 'results', 'choices'], rare: ['dna', 'rare', 'transmission', 'results', 'choices'] };
SCREENS.family = SCREENS.onco;
let pass = 0, fail = 0;
const test = async (name, fn) => { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e.message || e).split('\n').slice(0, 8).join('\n     ')); } };

const sandbox = { window: {} };
vm.createContext(sandbox);
for (const l of ['fr', 'eng']) { vm.runInContext(fs.readFileSync(path.join(ROOT, 'lang/genetic-test.' + l + '.js'), 'utf8'), sandbox); sandbox.window.GENETIC_TEST_TEXT = sandbox.GENETIC_TEST_TEXT; }
const TEXT = JSON.parse(JSON.stringify(sandbox.GENETIC_TEST_TEXT));
const plain = s => s.replace(/\u00a0/g, ' ');

(async () => {
  const browser = await chromium.launch();
  // a page of its own: language, size; the errors and the requests to another site are kept
  const open = async (hash = '', { lang = 'fr', width = 1200, height = 800 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, locale: lang === 'fr' ? 'fr-FR' : 'en-GB', reducedMotion: 'reduce' });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) errors.push('request: ' + r.url()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await page.goto(url + (hash ? '#' + hash : ''), { waitUntil: 'networkidle' });
    return { ctx, page, errors };
  };
  const answer = (page, key, value) => page.click(`[data-answer="${key}"][data-value="${value}"]`);
  const recap = async page => (await page.locator('.recap li').allTextContents()).map(plain);

  await test('1. the texts: the same keys in French and in English, none empty but the notice of the trial version', () => {
    const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? keys(v, at + k + '.') : [[at + k, v]]);
    const fr = keys(TEXT.fr), en = keys(TEXT.en);
    assert.deepStrictEqual(en.map(k => k[0]), fr.map(k => k[0]));
    assert.deepStrictEqual([...fr, ...en].filter(([k, v]) => !v && k !== 'draft'), []);
  });

  await test('2. the QR codes: one per situation, shown with its address', async () => {
    for (const p of Object.keys(SCREENS)) {
      const { ctx, page, errors } = await open(p);
      await page.click('#ctPhone');
      assert.strictEqual(await page.textContent('#ctPhoneAddress'), 'https://jimouse.github.io/GeneTree/docs/genetic-test.html#' + p);
      await page.waitForFunction(() => document.getElementById('ctPhoneCode').naturalWidth > 0);
      await page.click('#ctPhoneClose');
      assert.ok(!await page.isVisible('#ctPhoneBox') && !errors.length, errors.join());
      await ctx.close();
    }
  });

  for (const [name, width, height] of [['a computer', 1200, 800], ['a phone', 360, 740]])
    await test('3. every screen, on ' + name + ', in both languages: no error, nothing wider than the page, no text missing', async () => {
      for (const lang of ['fr', 'eng']) for (const p of Object.keys(SCREENS)) {
        const { ctx, page, errors } = await open(p, { lang, width, height });
        for (const s of SCREENS[p]) {
          assert.strictEqual(await page.evaluate(() => location.hash.slice(1).split('-')[1] || 'dna'), s);
          const seen = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, text: document.getElementById('ctStage').innerText,
            titles: [...document.querySelectorAll('h1')].filter(h => h.offsetParent).length, lang: document.documentElement.lang }));
          assert.ok(seen.wide <= 0, `${p}-${s}: ${seen.wide} px too wide`);
          assert.ok(!/undefined|NaN|\[object|\{[nt]\}/.test(seen.text), `${p}-${s}: ${seen.text}`);
          assert.deepStrictEqual([seen.titles, seen.lang], [1, lang === 'fr' ? 'fr' : 'en'], `${p}-${s}`);
          await page.click('#ctNext');
        }
        assert.ok(!errors.length, errors.join());
        await ctx.close();
      }
    });

  await test('4. on a phone: the situations at once, the steps of the analysis below; then the title before the drawing', async () => {
    const { ctx, page } = await open('', { width: 360, height: 740 });
    const last = await page.locator('.situations button').last().boundingBox(), steps = await page.locator('#ctPicture svg').boundingBox();
    assert.ok((await page.locator('.situations button').first().boundingBox()).y < 500 && last.y + last.height <= steps.y, JSON.stringify([last, steps]));
    assert.deepStrictEqual((await page.locator('#ctPicture svg text').allTextContents()).filter(t => t.length > 1), TEXT.fr.start.steps);
    await page.click('[data-go="onco"]'); await page.waitForSelector('#ctNav [aria-current]');
    const [title, drawing] = [await page.locator('h1:visible').boundingBox(), await page.locator('#ctPicture svg').boundingBox()];
    assert.ok(title.y + title.height <= drawing.y, JSON.stringify([title, drawing]));
    await ctx.close();
  });

  await test('4b. the human body: a man and a woman, the ten organs named, in both languages, none over another', async () => {
    for (const [lang, key] of [['fr', 'fr'], ['eng', 'en']]) {
      const { ctx, page, errors } = await open('onco-dna', { lang, width: 360, height: 740 });
      assert.deepStrictEqual(await page.locator('#ctPicture svg text').allTextContents(), TEXT[key].dna.organs);
      const boxes = await page.evaluate(() => [...document.querySelectorAll('#ctPicture svg text')].map(t => t.getBoundingClientRect()).map(b => [b.top, b.bottom]));
      assert.ok(boxes.every((b, i) => !i || b[0] >= boxes[i - 1][1] - 3), JSON.stringify(boxes));
      // the DNA: the chromosome that comes undone, named, inside its frame
      await page.click('[data-set="zoom"][data-value="2"]');
      assert.deepStrictEqual(await page.locator('#ctPicture svg text').allTextContents(), [TEXT[key].dna.wound, TEXT[key].dna.unwound]);
      assert.ok(await page.evaluate(() => { const svg = document.querySelector('#ctPicture svg'), f = svg.getBoundingClientRect(); return [...svg.querySelectorAll('path, text')].every(e => { const b = e.getBoundingClientRect(); return b.left >= f.left - 1 && b.right <= f.right + 1 && b.top >= f.top - 1 && b.bottom <= f.bottom + 1; }); }), 'out of the frame');
      assert.ok(!errors.length, errors.join());
      await ctx.close();
    }
  });

  await test('5. rare diseases: the four tests, FMR1 and CFTR', async () => {
    const { ctx, page } = await open('rare-rare');
    for (const [k, e] of Object.entries(TEXT.fr.rare.exams)) {
      await page.click(`[data-set="exam"][data-value="${k}"]`);
      const text = plain(await page.innerText('#ctStage'));
      assert.ok([e.lead, e.sees, e.misses].every(t => text.includes(t)), k);
    }
    await page.click('[data-value="target"]');
    for (const g of ['FMR1', 'CFTR']) {
      await page.click(`[data-value="${g}"]`);
      assert.ok(plain(await page.innerText('#ctText')).includes(TEXT.fr.rare.genes[g][1]) && (await page.textContent('#ctPicture svg')).includes(g), g);
    }
    await ctx.close();
  });

  await test('5b. the analysis: the genes of each indication in colour, every gene once; in a family, one gene', async () => {
    const box = {}; vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/gene-panels.js'), 'utf8'), box);
    const PANELS = JSON.parse(JSON.stringify(box.GENE_PANELS)), all = [...new Set(PANELS.flatMap(p => p.genes))];
    PANELS.forEach(p => assert.ok(p.id && p.name.fr && p.name.en && new Set(p.genes).size === p.genes.length, p.id));
    for (const [lang, key] of [['fr', 'fr'], ['eng', 'en']]) {
      const { ctx, page, errors } = await open('onco-test', { lang });
      const genes = c => page.locator('.genes .' + c).allTextContents();
      for (const p of [...PANELS, PANELS[0]]) {
        await page.click(`[data-set="panel"][data-value="${p.id}"]`);
        const [on, off] = [await genes('on'), await genes('off')];
        assert.deepStrictEqual([[...on].sort(), [...on, ...off].sort()], [[...p.genes].sort(), [...all].sort()], p.id);
        const text = plain(await page.innerText('#ctPicture'));
        assert.ok(text.includes(p.name[key]) && text.includes(TEXT[key].test.count.replace('{n}', p.genes.length)) && text.includes(TEXT[key].test.onco.caption), text);
      }
      await page.goto(url + '#family-test'); await page.waitForFunction(() => document.querySelectorAll('.genes .on').length === 1);
      assert.deepStrictEqual([await genes('on'), await page.locator('#ctPicture button').count(), errors], [['BRCA2'], 0, []]);
      await ctx.close();
    }
  });

  await test('5c. the symbols of the pedigree of the tool (Bennett 2022): a line for a dominant variant, half hatched for a carrier, no dot; each explained', async () => {
    for (const [lang, key] of [['fr', 'fr'], ['eng', 'en']]) {
      const { ctx, page, errors } = await open('rare-transmission', { lang });
      const T = TEXT[key].transmission, dots = () => page.locator('#ctPicture svg circle[r="8"]').count();
      for (const [mode, mark, word] of [['dominant', '.ct-variant', T.states.got], ['recessive', '.ct-carrier', T.states.carrierM], ['x', '.ct-carrier', T.states.carrierF]]) {
        await page.click(`[data-value="${mode}"]`);
        for (let n = 0; n < 60 && !(await page.locator('#ctPicture svg text').allTextContents()).includes(word); n++) await page.click('[data-do="draw"]');
        // the parents who have the variant, and each child said to have it
        const said = (await page.locator('#ctPicture svg text').allTextContents()).filter(t => [T.states.got, T.states.carrierM, T.states.carrierF].includes(t)).length, parents = mode === 'recessive' ? 2 : 1;
        assert.ok(said > 0, mode);
        assert.deepStrictEqual([await page.locator('#ctPicture ' + mark).count(), await page.locator('#ctPicture .ct-variant, #ctPicture .ct-carrier').count(), await dots()], [said + parents, said + parents, 0], mode);
        assert.ok(plain(await page.innerText('#ctPicture')).includes(plain(T.marks[mode].replace(/<[^>]+>/g, ''))), mode);
      }
      assert.strictEqual(await page.locator('#ctPicture pattern#ctCarrier').count(), 1);
      await page.click('[data-value="denovo"]');
      assert.strictEqual(await page.locator('#ctPicture .ct-variant, #ctPicture .ct-carrier').count(), 0);
      assert.ok(!errors.length, errors.join());
      await ctx.close();
    }
  });

  await test('6. inheritance: about 1 in 2, 1 in 4 when recessive; 1 to 5 children, those already drawn kept', async () => {
    const { ctx, page } = await open('rare-transmission');
    const kids = () => page.evaluate(() => [...document.querySelectorAll('#ctPicture svg text')].slice(2).map(t => t.textContent));
    const tally = async () => plain(await page.textContent('#ctCount'));
    for (const [mode, share] of [['dominant', .5], ['recessive', .25], ['x', .5]]) {
      await page.click(`[data-value="${mode}"]`);
      const mean = await page.evaluate(() => { let hit = 0; for (let i = 0; i < 1500; i++) { document.querySelector('[data-do="draw"]').click(); hit += +document.getElementById('ctCount').textContent.match(/\d+/)[0]; } return hit / 6000; });
      assert.ok(Math.abs(mean - share) < .04, `${mode}: ${mean}`);
    }
    await page.click('[data-value="dominant"]');
    const four = await kids();
    await page.click('[data-set="children"][data-value="5"]');
    const five = await kids(), hit = five.filter(t => t === 'héritée').length;
    assert.deepStrictEqual([four.length, five.length, five.slice(0, 4)], [4, 5, four]);
    assert.strictEqual(await tally(), `Dans cette famille : ${hit} enfant${hit > 1 ? 's' : ''} sur 5 ${hit > 1 ? 'en ont hérité' : 'en a hérité'}`);
    await page.click('[data-set="children"][data-value="1"]');
    assert.deepStrictEqual(await kids(), five.slice(0, 1));
    assert.strictEqual(await tally(), "Dans cette famille : l'enfant " + (five[0] === 'héritée' ? 'en a hérité' : "n'en a pas hérité"));
    await page.click('[data-value="denovo"]');
    assert.deepStrictEqual([await kids(), await page.locator('[data-do="draw"]').count()], [['malade'], 0]);
    await ctx.close();
  });

  await test('6b. the names under the children do not run into each other, from 1 to 5 children, in both languages', async () => {
    for (const lang of ['fr', 'eng']) {
      const { ctx, page } = await open('rare-transmission', { lang });
      const over = await page.evaluate(() => {
        const click = s => document.querySelector(s).click(), found = [];
        for (const mode of ['dominant', 'recessive', 'x', 'denovo']) for (let n = 1; n <= 5; n++) {
          click(`[data-value="${mode}"]`); click(`[data-set="children"][data-value="${n}"]`);
          const frame = document.querySelector('#ctPicture svg').getBoundingClientRect();
          for (let i = 0; i < 20; i++) {
            if (mode !== 'denovo') click('[data-do="draw"]');
            const b = [...document.querySelectorAll('#ctPicture svg text')].filter(t => t.textContent).map(t => t.getBoundingClientRect());
            if (b.some((x, i) => b.some((y, j) => i < j && x.left < y.right && y.left < x.right && x.top < y.bottom - 3 && y.top < x.bottom - 3))) found.push(mode + ' ' + n);
            if (b.some(x => x.left < frame.left - 1 || x.right > frame.right + 1 || x.bottom > frame.bottom + 3)) found.push(mode + ' ' + n + ' out');
          }
        }
        return [...new Set(found)];
      });
      assert.deepStrictEqual(over, [], lang);
      await ctx.close();
    }
  });

  await test('7. my choices, an adult: the questions of the form, in turn, and what to tell the doctor', async () => {
    const { ctx, page } = await open('onco-choices');
    assert.strictEqual(await page.locator('.questions .row').count(), 1);
    await answer(page, 'exam', 'no');
    assert.deepStrictEqual([await page.locator('.questions .row').count(), await recap(page)], [1, ["Je n'accepte pas l'examen pour le moment"]]);
    for (const [k, v] of [['exam', 'yes'], ['result', 'yes'], ['incidental', 'yes'], ['whom', 'family'], ['whom', 'me'], ['which', 'noCare'], ['which', 'care'], ['tell', 'doctor']]) await answer(page, k, v);
    assert.deepStrictEqual(await recap(page), ["J'accepte l'examen", 'Je souhaite connaître le résultat',
      "Je souhaite être informé(e) des résultats incidents pour moi et pour ma famille, si l'on peut prévenir ou soigner, même si l'on ne peut ni prévenir ni soigner", 'Je demanderai au médecin de prévenir mes proches']);
    await answer(page, 'which', 'noCare'); await answer(page, 'incidental', 'no');
    assert.ok((await recap(page)).includes('Je ne souhaite pas être informé(e) des résultats incidents') && !await page.locator('[data-answer="which"]').count());
    await ctx.close();
  });

  await test('8. my choices, a child: an incidental finding only if something can be done right away', async () => {
    const { ctx, page } = await open('rare-choices');
    await page.click('[data-set="who"][data-value="child"]');
    await answer(page, 'exam', 'yes'); await answer(page, 'incidental', 'yes'); await answer(page, 'whom', 'child');
    assert.strictEqual(await page.locator('[data-answer="which"], [data-answer="result"]').count(), 0);
    assert.ok(plain(await page.innerText('#ctStage')).includes(TEXT.fr.choices.incidentalChild));
    assert.deepStrictEqual(await recap(page), ["J'accepte l'examen pour mon enfant", "Je souhaite être informé(e) des résultats incidents pour mon enfant, s'il y a quelque chose à faire tout de suite"]);
    await page.click('[data-set="who"][data-value="me"]');
    assert.deepStrictEqual(await recap(page), []);
    await ctx.close();
  });

  await test('9. nothing is kept but the language; another situation or a reload clears the answers', async () => {
    const { ctx, page, errors } = await open('onco-choices');
    await answer(page, 'exam', 'yes');
    await page.click('#ctLang');
    assert.deepStrictEqual([await recap(page), await page.title()], [['I accept the test'], 'GeneTree - Understanding my genetic test']);
    assert.deepStrictEqual(await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }, document.cookie, location.hash]), [{ language: 'eng' }, {}, '', '#onco-choices']);
    await page.reload({ waitUntil: 'networkidle' });
    assert.deepStrictEqual([await recap(page), await page.evaluate(() => document.documentElement.lang)], [[], 'en']);
    await answer(page, 'exam', 'yes'); await page.click('#ctChange'); await page.click('[data-go="family"]');
    await page.locator('#ctNav button').last().click();
    assert.deepStrictEqual([await recap(page), errors], [[], []]);
    await ctx.close();
  });

  await test('9b. the colours: automatic follows the device, light and dark are kept, the paper is always light', async () => {
    for (const device of ['light', 'dark']) {
      const { ctx, page, errors } = await open('onco');
      await page.emulateMedia({ colorScheme: device });
      await page.waitForFunction(d => document.documentElement.dataset.theme === d, device);   // followed without a reload
      const seen = () => page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.getElementById('ctTheme').getAttribute('aria-label').replace(/\u00a0/g, ' '), localStorage.getItem('genetree_theme')]);
      const WHITE = 'rgb(255, 255, 255)', NIGHT = 'rgb(14, 32, 49)', name = t => 'Couleurs : ' + { auto: 'Automatique', light: 'Mode clair', dark: 'Mode sombre' }[t];
      const auto = [device, device === 'dark' ? NIGHT : WHITE, name('auto'), null];
      assert.deepStrictEqual(await seen(), auto);
      await page.click('#ctTheme'); assert.deepStrictEqual(await seen(), ['light', WHITE, name('light'), 'light']);
      await page.click('#ctTheme'); assert.deepStrictEqual(await seen(), ['dark', NIGHT, name('dark'), 'dark']);
      await page.reload({ waitUntil: 'networkidle' }); assert.deepStrictEqual(await seen(), ['dark', NIGHT, name('dark'), 'dark']);
      await page.emulateMedia({ media: 'print' }); assert.strictEqual((await seen())[1], WHITE);
      await page.emulateMedia({ media: 'screen' });
      await page.click('#ctTheme'); assert.deepStrictEqual(await seen(), [...auto.slice(0, 3), 'auto']);   // kept too: another page may be light by default (js/theme.js)
      assert.ok(!errors.length, errors.join());
      await ctx.close();
    }
  });

  await test('10. consultation mode, arrows of the keyboard, and the whole situation on A4 paper', async () => {
    const { ctx, page, errors } = await open('rare');
    await page.click('#ctConsult');
    assert.ok(!await page.isVisible('#ctAbout') && await page.textContent('#ctConsult') === 'Mode lecture');
    await page.click('#ctConsult');
    await page.keyboard.press('ArrowRight'); await page.waitForFunction(() => location.hash === '#rare-rare');
    await page.keyboard.press('ArrowLeft'); await page.waitForFunction(() => location.hash === '#rare-dna');
    // keys pressed in quick succession: none is lost
    const quick = keys => page.evaluate(list => { list.forEach(key => document.dispatchEvent(new KeyboardEvent('keydown', { key }))); return [location.hash, document.querySelector('#ctNav [aria-current]').dataset.go]; }, keys);
    assert.deepStrictEqual(await quick(['ArrowRight', 'ArrowLeft']), ['#rare-dna', 'rare-dna']);
    assert.deepStrictEqual(await quick(['ArrowRight', 'ArrowRight', 'ArrowRight']), ['#rare-results', 'rare-results']);
    await page.goBack(); await page.waitForFunction(() => document.querySelector('#ctNav [aria-current]').dataset.go === 'rare-transmission');
    for (const p of Object.keys(SCREENS)) {
      await page.goto(url + '#' + p);
      await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
      const text = plain(await page.textContent('#ctPaper'));
      const T = TEXT.fr, wanted = [...T.dna.levels.slice(1).map(l => l[2]), T.dna.meaning, T.results.titles[p], T.choices.title, T.choices.which, T.choices.tellWhy, T.scope, ...(p === 'rare' ? Object.values(T.rare.exams).map(e => e.sees) : [T.cancer.title, T.test[p].title])];
      wanted.forEach(w => assert.ok(text.includes(w), p + ': ' + w));
      assert.ok(!/undefined|NaN/.test(text) && !await page.locator('#ctPaper button').count(), p);
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      assert.strictEqual(await page.textContent('#ctPaper'), '');
    }
    assert.ok(!errors.length, errors.join());
    await ctx.close();
  });

  await test('11. the box of the home page opens it, in both languages', async () => {
    for (const lang of ['fr', 'eng']) {
      const { ctx, page } = await open('', { lang });
      await page.goto(base, { waitUntil: 'networkidle' });
      assert.strictEqual(await page.textContent('#card_test_label'), TEXT[lang === 'fr' ? 'fr' : 'en'].title);
      assert.strictEqual(await page.evaluate(() => new Set([...document.querySelectorAll('[id]')].map(e => e.id)).size), await page.locator('[id]').count(), 'an id used twice');
      await page.click('a.tool-card[href="docs/genetic-test.html"]'); await page.waitForSelector('.situations');
      assert.strictEqual(await page.textContent('#ctTitle'), TEXT[lang === 'fr' ? 'fr' : 'en'].title);
      await ctx.close();
    }
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
