// The guide (docs/guide.html): what it says of the tool must be on the tool, in both languages.
// usage: node guide.js <tool url>
const fs = require('fs'), path = require('path');
const { chromium, openTool } = require('./harness');
const [url] = process.argv.slice(2);
if (!url) { console.error('usage: node guide.js <tool url>'); process.exit(2); }
const ROOT = path.join(__dirname, '..', '..');
const guide = url.replace('tool.html', 'docs/guide.html');
// a label as compared: without the dots of a menu, the case, the kind of apostrophe
const plain = (s) => String(s).replace(/&nbsp;|\u00a0/g, ' ').replace(/[’]/g, "'").replace(/\s+/g, ' ').replace(/\s*(\.\.\.|…)$/, '').trim().toLowerCase();
// between quotation marks in the guide, but words written by GeneTree or by the user, not buttons
const NOT_BUTTONS = {
  fr: ['née en 1980', 'Une variation du gène BRCA2 a en effet été identifiée chez sa mère.', 'Oncle pat', '+ parents', '+ frère', '1er degré', '2nd degré', 'Comment faire un modèle'],
  en: ['her', 'A variant of the BRCA2 gene was indeed found in her mother.', 'Uncle pat', '+ parents', '+ brother', '1st degree', '2nd degree', 'How to make a template']
};

(async () => {
  let failed = 0;
  const test = async (name, fn) => { try { await fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };
  const expect = (c, m) => { if (!c) throw new Error(m); };
  const b = await chromium.launch(), shape = {};
  for (const [saved, short, quote] of [['fr', 'fr', /«\s([^»]+?)\s»/g], ['eng', 'en', /"([^"]+?)"/g]]) {
    const page = await b.newPage({ viewport: { width: 1200, height: 900 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await page.addInitScript(l => localStorage.setItem('language', l), saved);
    await page.goto(guide, { waitUntil: 'networkidle' });
    await test(short + ': the buttons it names are on the tool', async () => {
      const text = await page.evaluate(() => document.querySelector('main').innerText.replace(/\u00a0/g, ' '));
      // the labels of the tool: its texts in this language, and what is written on the page
      const t = await openTool(b, url, saved);
      const tool = new Set((await t.page.evaluate(() => [lang, title, placeholder].flatMap(o => Object.values(o)).filter(v => typeof v === 'string')
        .concat([...document.querySelectorAll('button, a, label, span, h3, th')].map(e => e.textContent)))).flatMap(s => [s, s.split(/\s?:/)[0]]).map(plain));   // an icon: its title, "Réorganiser : …"
      await t.ctx.close();
      const named = [...new Set([...text.matchAll(quote)].map(m => m[1]))];
      expect(named.length > 25, 'only ' + named.length + ' names found');
      const missing = named.filter(n => !NOT_BUTTONS[short].includes(n) && !tool.has(plain(n)));
      expect(!missing.length, 'not on the tool: ' + missing.join(' | '));
    });
    await test(short + ': its links, anchors and pictures', async () => {
      await page.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); } });
      const seen = await page.evaluate(() => ({ links: [...document.querySelectorAll('main a')].filter(a => a.offsetParent).map(a => a.href), broken: [...document.querySelectorAll('main img')].filter(i => i.offsetParent && !i.naturalWidth).map(i => i.src), figures: [...document.querySelectorAll('main img')].filter(i => i.offsetParent).length }));
      for (const l of new Set(seen.links)) {
        if (!l.startsWith(new URL(url).origin)) continue;
        expect((await page.request.get(l)).ok(), 'dead link: ' + l);
        const hash = new URL(l).hash;
        if (hash) { const p = await b.newPage(); await p.goto(l); expect(await p.locator(hash).count() === 1, 'dead anchor: ' + l); await p.close(); }
      }
      expect(!seen.broken.length && seen.figures === 5, 'pictures: ' + seen.figures + ' ' + seen.broken.join());
      expect(!errors.length, errors.join(' | '));
    });
    await test(short + ': its video can be played, and is loaded only when asked for', async () => {
      const v = await page.evaluate(async () => {
        const e = document.querySelector('#video video'), before = e.preload, poster = (await fetch(e.poster)).ok, r = await fetch(e.src, { method: 'HEAD' });
        return { before, poster, ok: r.ok, type: r.headers.get('content-type'), seen: !!e.offsetParent };
      });
      expect(v.before === 'none' && v.poster && v.ok && v.type === 'video/mp4' && v.seen, JSON.stringify(v));
    });
    shape[short] = await page.evaluate(() => ['p', 'li', 'tr', 'figure'].map(t => [...document.querySelectorAll('main ' + t)].filter(e => e.offsetParent).length).join(' '));
    await page.setViewportSize({ width: 390, height: 800 });
    await test(short + ': on a phone, no wider than the screen', async () => expect(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'too wide'));
    await page.close();
  }
  await test('as much in both languages', async () => expect(shape.fr === shape.en, JSON.stringify(shape)));
  await test('the example templates are there', async () =>
    ['fr-cancer', 'fr-general', 'en-cancer', 'en-general'].forEach(n => expect(fs.existsSync(path.join(ROOT, 'data', 'report-templates', n + '.docx')), n)));
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
