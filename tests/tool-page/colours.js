// The colours of the pages are the variables of css/colours.css (the way to a dark theme): none is written elsewhere.
//   node tests/tool-page/colours.js        (no browser)
const assert = require('assert');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');

const SHEETS = ['main', 'drawing', 'data-grid', 'phenotype', 'person-table', 'patient', 'home', 'biometry', 'dark'].map(n => 'css/' + n + '.css');
const PAGES = ['index.html', 'tool.html', 'biometrie.html', 'phenotype.html', 'docs/patient.html', 'docs/guide.html', 'docs/about.html', 'docs/formats.html'];
const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)|\b(?:white|black|gr[ae]y|red|green|blue|orange|yellow)\b(?!-)/gi;
const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)|url\([^)]*\)/g, 'url()').replace(/var\([^)]*\)/g, 'var()');
const declarations = css => [...bare(css).matchAll(/([^{};]*)\{([^{}]*)\}/g)]
  .flatMap(([, selector, body]) => body.split(';').filter(d => d.includes(':')).map(d => ({ selector: selector.trim(), value: d.slice(d.indexOf(':') + 1) })));
const defined = [...read('css/colours.css').matchAll(/^\t--([\w-]+):/gm)].map(m => m[1]);
const usedIn = f => [...read(f).matchAll(/var\(--([\w-]+)\)/g)].map(m => m[1]);

let fail = 0, pass = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').slice(0, 12).join('\n     ')); }
}

test('1. no colour written in the stylesheets, but the person selected on the drawing', () => {
  const found = SHEETS.flatMap(f => declarations(read(f)).filter(d => !/\.indi_rect/.test(d.selector) && d.value.match(COLOUR))
    .map(d => f + ': ' + d.selector + ' {' + d.value.trim() + '}'));
  assert.deepStrictEqual(found, []);
});

test('2. in the pages, only the blue buttons and the pale text of the bar, the same in every theme', () => {
  const SOLID = ['#337ab7', '#fff', '#dbe9f5'];
  const found = PAGES.flatMap(f => {
    const styles = [...read(f).matchAll(/style="([^"]*)"/g)].map(m => m[1]);
    const inline = styles.map(s => (bare(s).match(COLOUR) || []).map(c => c.toLowerCase())).filter(c => c.length);
    const blocks = [...read(f).matchAll(/<style>([\s\S]*?)<\/style>/g)].flatMap(m => declarations(m[1])).flatMap(d => d.value.match(COLOUR) || []);
    return inline.flat().filter(c => !SOLID.includes(c)).concat(blocks).map(c => f + ': ' + c);
  });
  assert.deepStrictEqual(found, []);
  assert.ok(!/panel-heading" style="background-color: ?#/.test(PAGES.map(read).join()), 'the title of a part takes --bg-heading');
});

test('3. each variable used exists, each one written is used, once', () => {
  const scripts = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js') && f !== 'genetic-test.js').map(f => 'js/' + f);
  const used = new Set([...SHEETS, ...PAGES, ...scripts].flatMap(usedIn));
  assert.deepStrictEqual([...used].filter(v => !defined.includes(v)), [], 'not in css/colours.css');
  assert.deepStrictEqual(defined.filter(v => !used.has(v)), [], 'never used');
  assert.strictEqual(new Set(defined).size, defined.length, 'written twice');
});

test('4. every page has the two themes: the colours, the choice before the stylesheets, and what changes it', () => {
  const pages = ['', 'docs'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.html')).map(f => path.posix.join(d, f)));
  assert.deepStrictEqual(pages.filter(f => SHEETS.some(s => read(f).includes(s + '">'))).sort(), PAGES.slice().sort());
  for (const f of PAGES) {
    const html = read(f), at = s => html.search(s), first = at(/<link[^>]*rel="stylesheet"/);
    assert.ok(at(/<script src="[./]*js\/theme\.js" data-default="light">/) > 0 && at(/<script src="[./]*js\/theme\.js"/) < first, f + ': js/theme.js before the stylesheets');
    assert.ok(at(/css\/colours\.css">/) > first && at(/css\/dark\.css">/) > at(/css\/colours\.css">/) && at(/rel="stylesheet"[^>]*css\/main\.css">/) > at(/rel="stylesheet"[^>]*css\/dark\.css">/), f + ': colours.css, dark.css, main.css');
    assert.ok(/<button[^>]* data-gt-theme>|name="gtTheme"/.test(html), f + ': nothing to change the theme');
  }
});

test('5. the dark theme changes every variable, but those the same in both', () => {
  // white or pale text on the coloured buttons and bars; what is over the drawing, always white; the samples of its colours
  const SAME = ['on-solid', 'on-navy', 'on-footer', 'solid-blue', 'solid-blue-line', 'solid-blue-hover', 'solid-blue-hover-line', 'solid-dark', 'solid-dark-button', 'solid-hint',
    'solid-rose', 'solid-violet', 'solid-brown', 'knob', 'bg-link-on', 'bg-select-box', 'line-card-side', 'bg-source-selected', 'text-source-selected', 'grid-option-on', 'paper',
    'chart-2sd', 'chart-percentile', 'chart-point-ring', 'chart-before'];
  const sheet = read('css/colours.css'), dark = [...sheet.slice(sheet.indexOf('data-theme="dark"')).matchAll(/--([\w-]+):/g)].map(m => m[1]);
  assert.strictEqual(new Set(dark).size, dark.length, 'written twice');
  assert.deepStrictEqual(dark.filter(v => !defined.includes(v)), [], 'unknown');
  assert.deepStrictEqual(defined.filter(v => !dark.includes(v)).sort(), SAME.sort());
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
