// Dictation of the free text (js/voice-dictation.js, js/voice-whisper-worker.js): transcribed on
// this computer, nothing sent. The microphone is Chrome's fake device playing
// fixtures/dictee-fr.wav (a sentence spoken by Piper's SIWIS voice, CC BY 4.0). The on-device
// recognition of Chrome cannot run in a test browser: it is replaced by a stand-in that records
// how it was used.
// usage: node voice.js <tool url>
const path = require('path');
const { chromium, openTool } = require('./harness');
const { spokenPunctuation, insertAt } = require('../../js/voice-dictation.js');
const [url] = process.argv.slice(2);
const origin = new URL(url).origin;
const tests = [];
const test = (name, opts, fn) => tests.push({ name, opts, fn });
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const WAV = path.join(__dirname, 'fixtures', 'dictee-fr.wav');

// opts.sr: 'available' | 'unavailable' | 'old' (no processLocally) | 'error' | undefined (none)
async function prepare(ctx, opts) {
  ctx.__outside = [];
  await ctx.route('**/*', r => {             // any request to another site is recorded and refused
    const u = r.request().url();
    if (!u.startsWith(origin)) { ctx.__outside.push(u); return r.abort(); }
    return r.continue();
  });
  await ctx.addInitScript((opts) => {
    if (opts.engine) localStorage.setItem('dictationEngine', opts.engine);
    window.__workers = [];
    const W = window.Worker;
    window.Worker = function (u, o) { window.__workers.push(String(u)); return new W(u, o); };
    window.__sr = { starts: [], available: 0 };
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    if (!opts.sr) return;
    class SR {
      constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; if (opts.sr !== 'old') this.processLocally = false; }
      start() {
        window.__sr.starts.push({ processLocally: this.processLocally, lang: this.lang, continuous: this.continuous });
        setTimeout(() => {
          if (opts.sr === 'error') { this.onerror && this.onerror({ error: 'language-not-supported' }); return; }
          const said = opts.said || 'sa sœur virgule cancer du sein à 45 ans point à la ligne son père va bien';
          const res = [{ transcript: said, confidence: 0.9 }]; res.isFinal = true;
          this.onresult && this.onresult({ resultIndex: 0, results: [res] });
        }, 300);
      }
      stop() { setTimeout(() => this.onend && this.onend(), 50); }
      abort() { this.stop(); }
    }
    if (opts.sr !== 'old') {
      SR.prototype.processLocally = false;
      SR.available = async (o) => { window.__sr.available++; window.__sr.availableArgs = o; return opts.sr === 'unavailable' ? 'unavailable' : 'available'; };
      SR.install = async () => false;
    }
    window.webkitSpeechRecognition = SR;
    if (opts.sr !== 'old') window.SpeechRecognition = SR;
  }, opts);
  if (opts.noMic) await ctx.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
}
async function openToolWith(browser, lang, opts) {
  const orig = browser.newContext.bind(browser);
  let ctx;
  browser.newContext = async (o) => { ctx = await orig(o); await prepare(ctx, opts); return ctx; };
  try { const t = await openTool(browser, url, lang); t.outside = () => ctx.__outside; return t; }
  finally { browser.newContext = orig; }
}
const status = (page) => page.textContent('#freeTextDictateStatus');
const until = (page, re, ms = 180000) => page.waitForFunction((re) => new RegExp(re).test(document.querySelector('#freeTextDictateStatus').textContent), re.source, { timeout: ms });

test('1. spoken punctuation and insertion at the cursor (no browser)', {}, async () => {
  expect(spokenPunctuation('sa mère virgule K sein à 45 ans point à la ligne son père', 'fr') === 'sa mère, K sein à 45 ans.\nson père', 'fr: ' + JSON.stringify(spokenPunctuation('sa mère virgule K sein à 45 ans point à la ligne son père', 'fr')));
  expect(spokenPunctuation('her mother comma breast cancer at 45 new line her father', 'en') === 'her mother, breast cancer at 45\nher father', 'en');
  expect(spokenPunctuation('une virgule', 'fr') === 'une,', 'end of text');
  expect(JSON.stringify(insertAt('Sa mère.', 8, 8, 'Son père.')) === JSON.stringify({ value: 'Sa mère. Son père.', cursor: 18 }), 'append');
  expect(insertAt('AB', 1, 1, 'x').value === 'A x B', 'middle');
  expect(insertAt('', 0, 0, 'x').value === 'x', 'empty');
}, true);

test('2. the Dictate button, the engine list and their help, in French', { lang: 'fr' }, async (page) => {
  expect((await page.textContent('#freeTextDictate')).trim() === 'Dicter', 'button: ' + await page.textContent('#freeTextDictate'));
  expect(/rien n'est envoyé/.test(await page.getAttribute('#freeTextDictate', 'title')), 'title');
  expect(await page.$$eval('#freeTextDictateEngine option', o => o.map(x => x.value + '=' + x.textContent).join()) === 'auto=Auto,whisper=Whisper', 'engine list');
  const csp = await page.$eval('meta[http-equiv="Content-Security-Policy"]', m => m.content);
  expect(/connect-src 'self';/.test(csp) && /script-src 'self' 'wasm-unsafe-eval';/.test(csp) && !/unsafe-inline'[^;]*script|script-src[^;]*unsafe-inline/.test(csp), 'policy: ' + csp);
});

test('3. Chrome on-device recognition: processLocally set, text added at the cursor', { lang: 'fr', sr: 'available' }, async (page, t) => {
  await page.fill('#freeText', 'Madame X.');
  await page.click('#freeTextDictate'); await page.waitForTimeout(900);
  expect(/Écoute.*Chrome/.test(await status(page)), 'status: ' + await status(page));
  expect((await page.textContent('#freeTextDictate')).trim() === 'Arrêter', 'not a Stop button');
  await page.click('#freeTextDictate'); await page.waitForTimeout(300);
  const sr = await page.evaluate(() => window.__sr);
  expect(sr.starts.length === 1 && sr.starts[0].processLocally === true && sr.starts[0].lang === 'fr-FR', 'start: ' + JSON.stringify(sr));
  expect(sr.availableArgs.processLocally === true && sr.availableArgs.langs[0] === 'fr-FR', 'available() asked: ' + JSON.stringify(sr.availableArgs));
  expect(await page.inputValue('#freeText') === 'Madame X. sa sœur, cancer du sein à 45 ans.\nson père va bien', 'text: ' + JSON.stringify(await page.inputValue('#freeText')));
  expect((await page.evaluate(() => window.__workers)).length === 0, 'Whisper loaded for nothing');
  expect(/relisez/.test(await status(page)), 'status: ' + await status(page));
  expect(t.errors.length === 0 && t.outside().length === 0, 'errors: ' + t.errors.concat(t.outside()).join(' | '));
});

test('4. Chrome without on-device recognition: never its cloud dictation; Whisper transcribes the microphone here', { lang: 'fr', sr: 'old' }, async (page, t) => {
  await page.click('#freeTextDictate'); await page.waitForTimeout(8500);   // the sentence lasts 7 s
  expect(/Whisper/.test(await status(page)), 'status: ' + await status(page));
  await page.click('#freeTextDictate');
  await until(page, /relisez|Erreur|Rien/);
  const text = await page.inputValue('#freeText');
  expect((await page.evaluate(() => window.__sr.starts.length)) === 0, 'the browser dictation (cloud) was started');
  expect((await page.evaluate(() => window.__workers)).some(u => /voice-whisper-worker\.js$/.test(u)), 'no Whisper worker');
  expect(/cancer du sein/i.test(text) && /45/.test(text) && /c[ôo]lon/i.test(text) && /60/.test(text), 'transcript: ' + text);
  expect(t.outside().length === 0, 'requests to other sites: ' + t.outside().join(' | '));
  await page.click('#freeTextAnalyse'); await page.waitForTimeout(400);
  const preview = await page.textContent('#freeTextResult');
  expect(/sein/i.test(preview) && /45/.test(preview), 'preview: ' + preview);
  expect(t.errors.length === 0, 'page errors: ' + t.errors.join(' | '));
});

test('5. on-device recognition not installed: Whisper, the browser dictation never started', { lang: 'fr', sr: 'unavailable' }, async (page) => {
  await page.click('#freeTextDictate'); await page.waitForTimeout(1500);
  await page.click('#freeTextDictate');
  await until(page, /relisez|Erreur|Rien/);
  const sr = await page.evaluate(() => window.__sr);
  expect(sr.available === 1 && sr.starts.length === 0, 'speech recognition: ' + JSON.stringify(sr));
  expect((await page.evaluate(() => window.__workers)).length === 1, 'no Whisper worker');
});

test('6. on-device recognition failing at once: Whisper takes over', { lang: 'fr', sr: 'error' }, async (page) => {
  await page.click('#freeTextDictate'); await page.waitForTimeout(1500);
  expect(/Whisper/.test(await status(page)), 'status: ' + await status(page));
  expect((await page.evaluate(() => window.__workers)).length === 1, 'no Whisper worker');
  await page.click('#freeTextDictate');
  await until(page, /relisez|Erreur|Rien/);
});

test('7. Whisper chosen in the list: Chrome recognition not even asked; choice kept after reload', { lang: 'fr', sr: 'available' }, async (page) => {
  await page.selectOption('#freeTextDictateEngine', 'whisper');
  await page.click('#freeTextDictate'); await page.waitForTimeout(1200);
  expect(/Whisper/.test(await status(page)), 'status: ' + await status(page));
  await page.click('#freeTextDictate');
  await until(page, /relisez|Erreur|Rien/);
  expect((await page.evaluate(() => window.__sr)).available === 0, 'Chrome recognition asked');
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(800);
  expect(await page.inputValue('#freeTextDictateEngine') === 'whisper', 'choice not kept');
  expect(await page.inputValue('#freeText') === '', 'the dictated text was kept by the browser');
});

test('8. microphone refused: a message, the button back to Dictate', { lang: 'fr', engine: 'whisper', noMic: true }, async (page, t) => {
  await page.click('#freeTextDictate'); await page.waitForTimeout(500);
  expect(/Micro inaccessible/.test(await status(page)), 'status: ' + await status(page));
  expect((await page.textContent('#freeTextDictate')).trim() === 'Dicter', 'button');
  expect(t.errors.length === 0, 'page errors: ' + t.errors.join(' | '));
});

test('9. English page: Dictate, en-US, English spoken punctuation', { lang: 'eng', sr: 'available', said: 'her mother comma breast cancer at 45' }, async (page) => {
  expect((await page.textContent('#freeTextDictate')).trim() === 'Dictate', 'button: ' + await page.textContent('#freeTextDictate'));
  await page.click('#freeTextDictate'); await page.waitForTimeout(900);
  await page.click('#freeTextDictate'); await page.waitForTimeout(300);
  expect((await page.evaluate(() => window.__sr.starts[0].lang)) === 'en-US', 'lang');
  expect(await page.inputValue('#freeText') === 'her mother, breast cancer at 45', 'text: ' + await page.inputValue('#freeText'));
  expect(/read it/.test(await status(page)), 'status: ' + await status(page));
});

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--use-file-for-fake-audio-capture=' + WAV + '%noloop'] });
  let failed = 0;
  for (const { name, opts, fn } of tests) {
    if (!opts.lang) { try { await fn(); console.log('PASS ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } continue; }
    const t = await openToolWith(b, opts.lang, opts);
    try { await fn(t.page, t); console.log('PASS ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
    await t.ctx.close();
  }
  await b.close();
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
})();
