// The light, dark and automatic colours of the questionnaire (js/theme.js, css/colours.css, css/dark.css).
// usage: node theme.js <page url>          SHOTS=folder keeps a picture of each part read in the dark theme
const path = require('path');
const { runTests } = require('./harness');
const { openPanel, addRelatives, editField } = require('./drive_common');
const readBadly = require('../readable');
const url = process.argv[2];
const tests = [];
const test = (name, fn, viewport, lang) => tests.push({ name, lang: lang || 'fr', fn, viewport });
function expect(cond, msg) { if (!cond) throw new Error(msg); }
const same = (a, b, what) => expect(JSON.stringify(a) === JSON.stringify(b), (what || '') + ' ' + JSON.stringify(a) + ' instead of ' + JSON.stringify(b));
const PHONE = { width: 390, height: 844 };
const seen = page => page.evaluate(() => [document.documentElement.getAttribute('data-theme'), getComputedStyle(document.body).backgroundColor,
  document.querySelector('.gt-theme-button').getAttribute('aria-label').replace(/\u00a0/g, ' '), localStorage.getItem('genetree_theme')]);
const WHITE = 'rgb(255, 255, 255)', NIGHT = 'rgb(14, 32, 49)';

test('light until something is chosen; the button: light, dark, automatic; the choice kept, the answers too', async (page) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  same(await seen(page), ['light', WHITE, 'Couleurs : Mode clair', null]);
  await page.fill('#civil_first', 'Anne');
  await page.click('.gt-theme-button');
  same(await seen(page), ['dark', NIGHT, 'Couleurs : Mode sombre', 'dark']);
  expect(await page.inputValue('#civil_first') === 'Anne', 'the answer lost');
  await page.click('.gt-theme-button');
  same(await seen(page), ['dark', NIGHT, 'Couleurs : Automatique', 'auto']);
  await page.emulateMedia({ colorScheme: 'light' }); await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'light');
  await page.click('.gt-theme-button'); await page.click('.gt-theme-button'); await page.reload({ waitUntil: 'networkidle' });
  same(await seen(page), ['dark', NIGHT, 'Couleurs : Mode sombre', 'dark'], 'after a reload');
});

test('the button in English, and after a change of language', async (page) => {
  same((await seen(page))[2], 'Colours: Light mode');
  await page.click('#LangSetter'); await page.click('#LangSetterFr'); await page.waitForTimeout(400);
  same((await seen(page))[2], 'Couleurs : Mode clair');
}, undefined, 'eng');

test('on a phone: the button in the bar without opening the menu, large enough, nothing wider than the screen', async (page) => {
  const b = await page.locator('.gt-theme-button').boundingBox(), menu = await page.locator('.navbar-toggle').boundingBox();
  expect(b && b.width >= 44 && b.height >= 32 && b.x >= 0 && b.x + b.width <= menu.x && Math.abs(b.y - menu.y) < 4, JSON.stringify([b, menu]));
  const wide = await page.evaluate(() => document.documentElement.scrollWidth); expect(wide <= 390, 'width ' + wide);
}, PHONE);

test('the drawing is the same in both themes, on white; the paper is always light', async (page) => {
  await addRelatives(page, 'children', [{ sex: 'F', yob: '2008', d1: 'cancer_sein', a1: '16' }]); await page.waitForTimeout(800);
  const drawing = () => page.evaluate(() => [...document.querySelectorAll('#pedigree svg, #pedigree svg *, #pedigree_legend svg *')].map(e => { const s = getComputedStyle(e); return [e.tagName, s.fill, s.stroke].join(' '); }));
  const light = await drawing(); expect(light.length > 60 && light.some(l => l.startsWith('rect ' + WHITE)), 'drawn: ' + light.length);
  await page.click('.gt-theme-button');
  same(await drawing(), light);
  await page.emulateMedia({ media: 'print' });
  same(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-page').trim()), '#fff');
});

for (const [name, viewport] of [['a computer', { width: 1400, height: 1000 }], ['a phone', PHONE]])
  test('in the dark theme, on ' + name + ', every text can be read and nothing is left pale: each part, the list of cancers, a warning', async (page) => {
    await page.click('.gt-theme-button');
    const bad = [];
    const look = async (part) => {
      await page.waitForTimeout(300);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, ('patient-' + name + '-' + part).replace(/\W+/g, '-') + '.png'), fullPage: true });
      (await page.evaluate(readBadly)).forEach(b => { if (!bad.some(x => x.endsWith(b))) bad.push(part + ': ' + b); });
    };
    await look('opened');
    if (viewport === PHONE) { await page.click('.navbar-toggle'); await page.waitForTimeout(500); }
    await page.click('#LangSetter'); await look('menu, languages'); await page.keyboard.press('Escape'); await page.mouse.click(200, 700);
    if (viewport === PHONE && await page.isVisible('#LangSetter')) { await page.click('.navbar-toggle'); await page.waitForTimeout(500); }
    await page.fill('#dbirth', '99999999').catch(() => {}); await page.keyboard.press('Tab');
    for (const part of ['cancer', 'children', 'siblings', 'parents', 'gpp', 'gpm', 'comment']) { await openPanel(page, part); await look(part); }
    await addRelatives(page, 'siblings', [{ sex: 'F', yob: '3000', age: 'abc', d1: 'cancer_sein', a1: '44' }]);
    expect(await page.locator('#hotSiblings .pt-msg:visible').count() > 0, 'no warning shown');
    await look('siblings, a warning');
    if (await page.locator('#index_id_sex_1:not(:checked)').count()) await page.evaluate(() => document.getElementById('index_id_sex_1').click());
    await page.click('#exportPatientFile'); await page.waitForTimeout(500);
    expect(await page.isVisible('#export_checks'), 'the answers to check are not listed');
    await look('answers to check'); await openPanel(page, 'siblings');
    await editField(page, 'siblings', 0, 'K2', '1');
    await page.locator('#hotSiblings [id$="-r0-Disease2"]').click(); await page.locator('#cancerList2').waitFor({ state: 'visible' });
    await look('list of cancers');
    await page.keyboard.press('Escape');
    await page.check('#consultation_general'); await look('general genetics');
    expect(!bad.length, bad.join(' ; '));
  }, viewport);

runTests(tests, url);
