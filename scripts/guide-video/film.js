// Makes the video of the guide (docs/guide.html): films the tool itself in a browser, following story.js, then compose.py adds
// the pointer, the zooms and the captions. Writes data/video/guide-fr.mp4 and its first picture, guide-fr.jpg.
// To run again when what it shows has changed in the interface. Look at the whole video afterwards.
// usage: node scripts/guide-video/film.js http://localhost:8000/GeneTree/tool.html
//        (the site served as for the tests: tests/tool-page/README.md; Playwright, ffmpeg, LibreOffice, pdftoppm,
//         Python 3 with opencv-python, numpy and Pillow; the font Inter, or another sans serif one is taken)
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('../../tests/tool-page/harness');
const url = process.argv[2] || 'http://localhost:8000/GeneTree/tool.html';
const OUT = path.join(__dirname, '..', '..', 'data', 'video');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-video-'));     // pictures of the page, events.json, pieces of the video
const W = 1440, H = 720;                                                 // the window filmed, twice as sharp, for the zooms
const ease = (k) => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'fr-FR', acceptDownloads: true });
  const p = await ctx.newPage(), errors = [], events = [];
  let n = 0;
  p.on('pageerror', e => errors.push(e.message));
  p.on('dialog', d => { if (d.type() !== 'beforeunload') errors.push('a dialog: ' + d.message()); d.accept(); });
  // (without showOpenFilePicker, a template is added through an ordinary file chooser, which Playwright can answer)
  await p.addInitScript(() => { localStorage.setItem('language', 'fr'); window.showOpenFilePicker = undefined; });
  await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '*{caret-color:transparent!important}' });

  const wait = (ms) => p.waitForTimeout(ms), hold = (s) => events.push({ t: 'hold', s });
  const shot = async () => { const f = String(n++).padStart(4, '0') + '.jpg'; await p.screenshot({ path: path.join(WORK, f), type: 'jpeg', quality: 92 }); events.push({ t: 'img', f }); };
  const box = async (s) => { const r = await p.locator(s).filter({ visible: true }).first().boundingBox(); if (!r) throw new Error('not on the page: ' + s); return r; };
  const to = async (s, dx = .5, dy = .5) => {                            // a selector, or a point [x, y]
    const r = Array.isArray(s) ? { x: s[0], y: s[1], width: 0, height: 0 } : await box(s), x = r.x + r.width * dx, y = r.y + r.height * dy;
    if (x < 0 || x > W || y < 0 || y > H) throw new Error('out of the window: ' + s);
    events.push({ t: 'move', x, y }); await p.mouse.move(x, y); return [x, y];
  };
  const click = async (s, ms = 500, dx, dy) => { const [x, y] = await to(s, dx, dy); events.push({ t: 'click' }); await p.mouse.click(x, y); await wait(ms); await shot(); };
  const type = async (text, step = 1) => { for (let i = 0; i < text.length; i += step) { await p.keyboard.insertText(text.slice(i, i + step)); await shot(); hold(1 / 15); } };
  const scroll = async (s, top = 20) => {
    const [from, want] = await p.locator(s).first().evaluate((e, top) => [scrollY, Math.max(0, Math.min(e.getBoundingClientRect().top + scrollY - top, document.documentElement.scrollHeight - innerHeight))], top);
    for (let i = 1; i <= 20; i++) { await p.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), from + (want - from) * ease(i / 20)); await shot(); hold(1 / 30); }
    await wait(150); await shot();
  };
  const area = (x, y, w, h = w / 2, max = 3) => events.push({ t: 'zoom', x, y, w, h, max });
  const zoom = async (sel, max = 2, pad = 30) => {
    const all = []; for (const s of [].concat(sel)) all.push(await box(s));
    const x = Math.min(...all.map(r => r.x)) - pad, y = Math.min(...all.map(r => r.y)) - pad;
    area(x, y, Math.max(...all.map(r => r.x + r.width)) + pad - x, Math.max(...all.map(r => r.y + r.height)) + pad - y, max);
  };
  const look = async (s, w, dy = 0) => { const r = await box(s); area(Math.max(0, r.x - 20), Math.max(0, r.y + dy), w); };
  // the middle of the symbol of someone; '*': the consultand
  const person = (name) => p.evaluate(name => {
    const g = [...document.querySelectorAll('#pedigree .diagram > g')].find(e => e.__data__ && e.__data__.data && (name === '*' ? e.__data__.data.proband : e.__data__.data.display_name === name));
    if (!g) return null;
    const r = g.querySelector('path, rect, circle').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  }, name);

  await require('./story.js')({ p, shot, hold, to, click, type, scroll, zoom, look, area, person, wait, WORK,
    out: () => area(0, 0, W, H, 1), chapter: (title) => events.push({ t: 'chapter', title }), say: (text) => events.push({ t: 'say', text }), showReport: () => events.push({ t: 'report' }) });
  await b.close();
  if (errors.length) throw new Error(errors.join(' | '));
  fs.writeFileSync(path.join(WORK, 'events.json'), JSON.stringify(events));

  // the report, as Word shows it
  execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', WORK, path.join(WORK, 'report.docx')], { stdio: 'ignore' });
  execFileSync('pdftoppm', ['-r', '200', '-png', '-f', '1', '-l', '1', '-singlefile', path.join(WORK, 'report.pdf'), path.join(WORK, 'report')]);
  execFileSync('python3', [path.join(__dirname, 'compose.py'), WORK, path.join(OUT, 'guide-fr')], { stdio: 'inherit' });
  fs.rmSync(WORK, { recursive: true, force: true });
})().catch(e => { console.error(e); console.error('left in ' + WORK); process.exit(1); });
