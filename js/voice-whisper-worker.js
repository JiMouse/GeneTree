// Speech-to-text for the free-text dictation, run on this computer (module Web Worker).
// Whisper "base" (OpenAI, MIT licence), int8 ONNX, is read from GeneTree's own folder
// (models/whisper-base/) and run by Transformers.js / ONNX Runtime Web, also kept in GeneTree
// (package/vendor/transformers/). Nothing is fetched from another site: remote models are
// turned off here, and the page's Content-Security-Policy (connect-src 'self') blocks any other
// request anyway. The audio and the text never leave the browser.
import { pipeline, env } from '../package/vendor/transformers/transformers.min.js';

const base = (p) => new URL(p, import.meta.url).href;
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '../models/';      // relative (to this file): Transformers.js skips its
                                          // local-file checks for a full http(s) address
env.useBrowserCache = true;               // the model is kept by the browser after the first use
env.backends.onnx.wasm.wasmPaths = base('../package/vendor/transformers/');
env.backends.onnx.wasm.numThreads = 1;    // GitHub Pages cannot send the headers needed for threads
env.backends.onnx.wasm.proxy = false;

const MODEL = 'whisper-base';
let ready = null, device = 'wasm';

// Always the CPU (WebAssembly). GeneTree ships Whisper in int8 (q8) only, and ONNX Runtime has no
// WebGPU kernels for the int8 operations: on WebGPU each layer goes back and forth to the CPU,
// which made a 20-second dictation take minutes on a hospital computer (and q8 decoders can give
// wrong text on WebGPU, transformers.js issue #1317). The CPU runs q8 natively and is faster.
async function pickDevice() {
  return 'wasm';
}

function load() {
  if (!ready) ready = (async () => {
    device = await pickDevice();
    const files = {};
    const progress = (p) => {
      if (p.status === 'progress' && p.file) {
        files[p.file] = [p.loaded || 0, p.total || 0];
        let l = 0, t = 0;
        for (const k in files) { l += files[k][0]; t += files[k][1]; }
        postMessage({ type: 'progress', loaded: l, total: t });
      }
    };
    const make = (dev) => pipeline('automatic-speech-recognition', MODEL, {
      device: dev,
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
      progress_callback: progress,
    });
    try { return await make(device); }
    catch (e) {
      if (device === 'wasm') throw e;
      device = 'wasm';                    // a GPU that fails: back to the CPU
      return await make('wasm');
    }
  })();
  return ready;
}

// The words of a family history that Whisper "base" tends to mishear ("concert du Saint" for
// "cancer du sein"). They are given as the text that came before (Whisper's prompt), which makes
// the model expect them; they are never added to the text.
const PROMPT = {
  fr: "Histoire familiale en oncogénétique. Sa mère a eu un cancer du sein à 45 ans. Son père, " +
      "sa sœur, son frère, sa tante paternelle, son oncle maternel, sa grand-mère maternelle, " +
      "ses cousins. Cancer de l'ovaire, cancer du côlon, cancer colorectal, cancer de l'endomètre, " +
      "cancer de la prostate, cancer du pancréas, mélanome, leucémie, lymphome, tumeur. " +
      "Il a deux frères dont un décédé, et trois sœurs dont une décédée à 60 ans. Mutation BRCA1, BRCA2, syndrome de Lynch.",
  en: "Family history for cancer genetics. Her mother had breast cancer at 45. Her father, " +
      "her sister, her brother, her paternal aunt, her maternal uncle, her maternal grandmother, " +
      "her cousins. He has two brothers, one of whom died, and three sisters. Ovarian cancer, colon cancer, colorectal cancer, endometrial cancer, " +
      "prostate cancer, pancreatic cancer, melanoma, leukaemia, lymphoma. Deceased at 60. " +
      "BRCA1, BRCA2 mutation, Lynch syndrome.",
};
const SR = 16000, WIN = 30 * SR;

// Pieces of at most 30 s (Whisper's window), cut at the quietest tenth of a second of the last 3 s.
function split(audio) {
  const out = [];
  let s = 0;
  while (audio.length - s > WIN) {
    let best = s + WIN, low = Infinity;
    for (let f = s + WIN - 3 * SR; f + SR / 10 <= s + WIN; f += SR / 20) {
      let e = 0;
      for (let i = f; i < f + SR / 10; i++) e += audio[i] * audio[i];
      if (e < low) { low = e; best = f + SR / 20; }
    }
    out.push(audio.subarray(s, best)); s = best;
  }
  out.push(audio.subarray(s));
  return out;
}
const rms = (a) => { let e = 0; for (let i = 0; i < a.length; i++) e += a[i] * a[i]; return Math.sqrt(e / Math.max(1, a.length)); };

async function transcribe(asr, audio, lng) {
  const g = asr.model.generation_config, tok = asr.tokenizer;
  const enc = (t) => tok.encode(t, { add_special_tokens: false });
  const vocab = enc(' ' + PROMPT[lng]);
  const texts = [];
  for (const piece of split(audio)) {
    if (piece.length < SR / 4 || rms(piece) < 0.002) continue;      // silence: nothing to invent
    const prev = texts.length ? enc(' ' + texts[texts.length - 1]).slice(-100) : [];
    const init = [g.prev_sot_token_id, ...vocab, ...prev, g.decoder_start_token_id,
                  g.lang_to_id['<|' + lng + '|>'], g.task_to_id.transcribe, g.no_timestamps_token_id];
    const feats = await asr.processor(piece);
    const ids = await asr.model.generate({ ...feats, decoder_input_ids: init,
                                           max_new_tokens: Math.min(224, 440 - init.length) });
    const list = (ids.tolist ? ids.tolist() : ids)[0].map(Number).slice(init.length);
    const text = tok.decode(list, { skip_special_tokens: true }).trim();
    if (text && !PROMPT[lng].includes(text)) texts.push(text);       // not the prompt read back
  }
  return fixMishearings(texts.join(' '), lng);
}

// Words Whisper "base" still mishears despite the prompt. Only phrases that cannot occur in a
// family history in their misheard form are replaced.
function fixMishearings(t, lng) {
  if (lng !== 'fr') return t;
  return t
    .replace(/\bconcerts? (du|de la|de l'|de l’|des|d'|d’)/gi, 'cancer $1')
    .replace(/\bcancers? (de l['’]|des? )(oeuvres?|œuvres?|ovère|ovaires?|ouvert)\b/gi, 'cancer de l’ovaire');
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      await load();
      postMessage({ type: 'ready', device });
    } else if (m.type === 'transcribe') {
      const asr = await load();
      const t0 = Date.now();
      const text = await transcribe(asr, m.audio, m.language === 'en' ? 'en' : 'fr');
      postMessage({ type: 'text', id: m.id, text, ms: Date.now() - t0, device });
    }
  } catch (err) {
    if (m.type === 'load') ready = null;
    postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
