// Checks from the audit of December 2026 (docs/audit-2026-12.md): node audit.js [<tool url>]
// Without a browser: every page has a Content-Security-Policy and no inline script or handler; the libraries are at
// least at the versions that fixed their known flaws. With the tool's url: text typed in the table is written as
// text in the clinical history, not as HTML.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
let failed = 0;
const check = (name, fn) => { try { fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } };

const pages = ['tool.html', 'index.html', 'phenotype.html', 'biometrie.html', 'docs/patient.html', 'docs/genetic-test.html', 'docs/about.html', 'docs/guide.html'];
check('every page: a Content-Security-Policy without inline script, no inline script nor handler', () => {
  pages.forEach(p => {
    const html = fs.readFileSync(path.join(ROOT, p), 'utf8');
    const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
    assert.ok(csp, p + ': no Content-Security-Policy');
    const script = (csp.match(/script-src ([^;]+)/) || [])[1] || '';
    assert.ok(!/'unsafe-inline'|'unsafe-eval'/.test(script), p + ': ' + script);
    const noComments = html.replace(/<!--[\s\S]*?-->/g, '');
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(noComments), p + ': an inline <script>');
    assert.ok(!/\son[a-z]+="/i.test(noComments), p + ': an inline event handler');
  });
});

const version = (file, re) => { const m = fs.readFileSync(path.join(ROOT, file), 'utf8').slice(0, 2000).match(re); return m ? m[1].split('.').map(Number) : null; };
const atLeast = (v, min) => { for (let i = 0; i < min.length; i++) { if ((v[i] || 0) !== min[i]) return (v[i] || 0) > min[i]; } return true; };
check('libraries: jQuery >= 3.5.0, jQuery UI >= 1.13.2, Bootstrap >= 3.4.1 (versions that fixed their XSS)', () => {
  const jq = version('package/vendor/jquery/jquery.min.js', /jQuery v(\d+\.\d+\.\d+)/);
  const ui = version('package/vendor/jquery-ui/jquery-ui.min.js', /jQuery UI - v(\d+\.\d+\.\d+)/);
  const bs = version('package/bootstrap.min.js', /Bootstrap v(\d+\.\d+\.\d+)/);
  const bsc = version('package/bootstrap.min.css', /Bootstrap v(\d+\.\d+\.\d+)/);
  assert.ok(jq && atLeast(jq, [3, 5, 0]), 'jQuery ' + jq);
  assert.ok(ui && atLeast(ui, [1, 13, 2]), 'jQuery UI ' + ui);
  assert.ok(bs && atLeast(bs, [3, 4, 1]) && bsc && atLeast(bsc, [3, 4, 1]), 'Bootstrap ' + bs + ' / ' + bsc);
});

const [url] = process.argv.slice(2);
if (!url) { console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0); }
const { chromium, openTool } = require('./harness');
(async () => {
  const b = await chromium.launch();
  const { ctx, page, errors } = await openTool(b, url, 'fr');
  try {
    // a comment, a name and a disease typed with "<", ">" and "&": written as they are, nothing made of them
    await page.evaluate(() => {
      const rows = JSON.parse(JSON.stringify(hot.getSourceData()));
      const me = rows.find(r => r.proband) || rows[0];
      me.comment = '<img src=x id=injected> <b>gras</b> & co';
      me.Disease1 = '<i>maladie</i>'; me.Age1 = '40';
      hot.loadData(rows); tableTreeSync.toTree(); loadStory();
    });
    await page.waitForTimeout(800);
    const story = await page.evaluate(() => ({ text: document.getElementById('story').textContent, tags: document.querySelectorAll('#story img, #story b, #story i').length, injected: !!document.getElementById('injected') }));
    assert.ok(story.text.includes('<img src=x id=injected> <b>gras</b> & co') && story.text.includes('<i>maladie</i>'), story.text.slice(0, 400));
    assert.ok(!story.tags && !story.injected, JSON.stringify(story));
    assert.ok(!errors.length, errors.join(' | '));
    console.log('PASS clinical history: what is typed is written as text, not as HTML');
  } catch (e) { failed++; console.log('FAIL clinical history: what is typed is written as text, not as HTML\n     ' + e.message); }
  await ctx.close(); await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
