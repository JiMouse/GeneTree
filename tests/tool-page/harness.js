// Test harness for the GeneTree tool page: fixed date and Math.random.
// BROWSER=firefox or webkit (Safari's engine) runs a suite in another browser: some of them, see .github/workflows/tests.yml
const BROWSER = process.env.BROWSER || 'chromium';
const chromium = require('playwright')[BROWSER];
const FIXED = new Date('2026-11-11T10:00:00').getTime();

async function openTool(browser, url, lang = 'fr') {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 1000 }, ...(BROWSER === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}), locale: lang === 'fr' ? 'fr-FR' : 'en-US' });
  const page = await ctx.newPage();
  await page.addInitScript(([lang, fixed]) => {
    const RealDate = Date, offset = fixed - RealDate.now();
    class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + offset); } static now() { return RealDate.now() + offset; } }
    window.Date = FakeDate;
    let s = 42; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    try { localStorage.setItem('language', lang); if (!sessionStorage.getItem('__keep')) sessionStorage.clear(); } catch (e) {}
    // the tests find people by the names GeneTree gave ("Index", "Père"), hidden by default: shown here,
    // unless a test asks for the default of the tool (sessionStorage '__a4_default', with '__keep')
    try {
      if (!sessionStorage.getItem('__a4_default') && !localStorage.getItem('genetree_a4'))
        localStorage.setItem('genetree_a4', JSON.stringify({ version: 3, hide_default_names: false }));
    } catch (e) {}
  }, [lang, FIXED]);
  const errors = [], alerts = [];
  // (WebKit reports as an error what only puts off a ResizeObserver to the next frame)
  page.on('pageerror', e => { if (BROWSER === 'chromium' || !/^ResizeObserver loop/.test(e.message)) errors.push(e.message); });
  page.on('dialog', d => { if (d.type() !== 'beforeunload') alerts.push(d.message()); d.accept(); });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await settled(page);
  await page.evaluate(() => {
    const orig = window.FormatToDrawing;
    window.__ped = [];
    window.FormatToDrawing = function (obj, ...rest) { const r = orig.call(this, obj, ...rest); window.__ped.push(JSON.parse(JSON.stringify(r))); return r; };
  });
  return { ctx, page, errors, alerts };
}

// The drawing and the page stay where they are for 400 ms (10 s at most). The first page of a browser just started, WebKit above all,
// is still being laid out after the wait above: a click made then is lost, as below.
async function settled(page) {
  await page.evaluate(() => new Promise((done) => {
    const where = () => [...document.querySelectorAll('#pedigree, #pedigree .diagram > g')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }).join(';') + document.body.scrollHeight;
    let last = where(), since = performance.now(), start = since;
    const look = setInterval(() => {
      const now = where(), t = performance.now();
      if (now !== last) { last = now; since = t; }
      if (t - since >= 400 || t - start > 10000) { clearInterval(look); done(); }
    }, 50);
  }));
}

// A family changed, or a box of the report typed in: the clinical history (250 ms later), then the sections Prescription and
// Report (300 ms later, later() of js/report.js) are written again, and what is below them moves. A click made at that moment
// presses one thing and releases on another: it is lost, without an error. So: wait for that writing.
//   await rewritten(page, () => …what changes the page…)
// `act` must not write the sections itself at once (gtReport.show): that would be taken for it.
async function rewritten(page, act) {
  await page.evaluate(() => {
    window.__rewritten = new Promise((done, fail) => {
      const late = setTimeout(() => fail(new Error('the report was not written again')), 10000);
      new MutationObserver((m, o) => { o.disconnect(); clearTimeout(late); requestAnimationFrame(() => requestAnimationFrame(done)); })
        .observe(document.getElementById('reportCreateText'), { childList: true });
    });
    window.__rewritten.catch(() => {});
  });
  const result = await act();
  await page.evaluate(() => window.__rewritten.then(() => {}));
  return result;
}

module.exports = { chromium, openTool, rewritten, settled };
