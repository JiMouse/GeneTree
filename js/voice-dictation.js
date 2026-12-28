// Dictation of the free-text family history, transcribed on this computer: neither the voice nor
// the text is sent anywhere (patient data, hospital computers).
//
// Two engines, the first one available:
//  1. Chrome / Edge on-device speech recognition (Web Speech API with processLocally = true,
//     Chrome 139 and later). The browser's ordinary dictation sends the audio to Google, so it is
//     never used: without processLocally the second engine is taken.
//  2. Whisper "base" in a Web Worker (js/voice-whisper-worker.js), its model in GeneTree's own
//     folder (models/whisper-base/, about 105 MB with its runtime, kept by the browser after the
//     first use). Works in any recent browser, on the CPU when there is no WebGPU.
// The chosen engine can be forced to Whisper with the list next to the button (kept in
// localStorage, the setting only, never the text).
// The text is added where the cursor is in #freeText; the user reads it, then "Analyser".
(function () {
  'use strict';

  // Spoken punctuation for the Chrome engine (Whisper punctuates by itself).
  function spokenPunctuation(text, lng) {
    var t = ' ' + String(text || '') + ' ';
    if (lng === 'en') {
      t = t.replace(/\s+(new paragraph)\s+/gi, '\n\n')
           .replace(/\s+(new line)\s+/gi, '\n')
           .replace(/\s+(full stop|period)\s+/gi, '. ')
           .replace(/\s+comma\s+/gi, ', ');
    } else {
      t = t.replace(/\s+nouveau paragraphe\s+/gi, '\n\n')
           .replace(/\s+point à la ligne\s+/gi, '.\n')
           .replace(/\s+à la ligne\s+/gi, '\n')
           .replace(/\s+point[- ]virgule\s+/gi, ' ; ')
           .replace(/\s+virgule\s+/gi, ', ');
    }
    return t.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/^ +| +$/g, '');
  }

  // Joins the dictated text to what is already in the box, at the cursor.
  function insertAt(value, start, end, text) {
    var before = value.slice(0, start), after = value.slice(end);
    if (before && !/\s$/.test(before)) before += ' ';
    if (after && !/^\s/.test(after)) text += ' ';
    return { value: before + text + after, cursor: (before + text).length };
  }

  if (typeof module !== 'undefined' && module.exports) {   // Node tests
    module.exports = { spokenPunctuation: spokenPunctuation, insertAt: insertAt };
    return;
  }

  var L = function (k) { return (window.lang && lang[k]) || k; };
  var code = function () { return window.load_lang === 'eng' ? 'en' : 'fr'; };
  var bcp47 = function () { return code() === 'en' ? 'en-US' : 'fr-FR'; };
  var state = 'idle';            // idle | listening | transcribing
  var stopFn = null, worker = null, modelReady = false, timer = null, startedAt = 0, jobId = 0;

  function $box() { return $('#freeText'); }
  function status(msg, color) { $('#freeTextDictateStatus').text(msg || '').css('color', color || ''); }
  function setButton(listening) {
    $('#freeTextDictate').toggleClass('btn-danger', listening).toggleClass('btn-default', !listening)
      .attr('aria-pressed', listening ? 'true' : 'false');
    $('#freeTextDictateText').text(listening ? L('dictStop') : L('freeTextDictateText'));
    $('#freeTextDictate i').attr('class', listening ? 'fa fa-stop' : 'fa fa-microphone');
  }
  function insert(text) {
    text = String(text || '').trim();
    if (!text) return false;
    var el = $box()[0], s = el.selectionStart != null ? el.selectionStart : el.value.length,
        e = el.selectionEnd != null ? el.selectionEnd : el.value.length;
    var r = insertAt(el.value, s, e, text);
    el.value = r.value;
    try { el.setSelectionRange(r.cursor, r.cursor); } catch (x) {}
    $box().trigger('input');     // the preview no longer matches the text
    return true;
  }
  function clock(prefix) {
    startedAt = Date.now();
    clearInterval(timer);
    var tick = function () {
      var s = Math.round((Date.now() - startedAt) / 1000);
      status(prefix + ' ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2));
    };
    tick(); timer = setInterval(tick, 1000);
  }
  function idle(msg, color) {
    clearInterval(timer); state = 'idle'; stopFn = null; setButton(false);
    if (msg !== undefined) status(msg, color);
  }

  // ---- engine 1: on-device Web Speech -------------------------------------------------------
  // Resolves true if recognition can run on this computer (installing Chrome's language pack if
  // needed: a download of the browser's own model, no patient data), false otherwise.
  async function localSpeechReady() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !('processLocally' in SR.prototype) || typeof SR.available !== 'function') return false;
    try {
      var opts = { langs: [bcp47()], processLocally: true };
      var a = await SR.available(opts);
      if (a === 'available') return true;
      if ((a === 'downloadable' || a === 'downloading') && typeof SR.install === 'function') {
        status(L('dictInstalling'));
        return (await SR.install(opts)) === true && (await SR.available(opts)) === 'available';
      }
    } catch (e) { /* not available on this computer */ }
    return false;
  }

  function startLocal() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var r = new SR();
    r.processLocally = true;                       // never the cloud service
    if (r.processLocally !== true) return false;   // safety: the property did not hold
    r.lang = bcp47(); r.continuous = true; r.interimResults = true;
    var stopped = false, heard = false, prefix = L('dictListening') + ' ' + L('dictLocal');
    r.onresult = function (ev) {
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var res = ev.results[i];
        if (res.isFinal) { heard = insert(spokenPunctuation(res[0].transcript, code())) || heard; }
        else interim += res[0].transcript;
      }
      $('#freeTextDictateInterim').text(interim);
    };
    r.onerror = function (ev) {
      if (ev.error === 'not-allowed' || ev.error === 'audio-capture') { stopped = true; idle(L('dictNoMic'), 'var(--text-error)'); return; }
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      // language pack or local service missing: Whisper takes over, unless text was already given
      stopped = true; localBroken = true;
      if (!heard) { idle(); startWhisper(); } else idle(L('dictError') + ev.error, 'var(--text-error)');
    };
    r.onend = function () {            // Chrome ends after a silence: go on until the user stops
      $('#freeTextDictateInterim').text('');
      if (!stopped && state === 'listening') { try { r.start(); } catch (e) { idle(); } }
    };
    state = 'listening'; setButton(true); clock(prefix);
    stopFn = function () { stopped = true; try { r.stop(); } catch (e) {} idle(L('dictDone'), 'green'); };
    r.start();
    return true;
  }
  var localBroken = false;

  // ---- engine 2: Whisper in a worker -----------------------------------------------------------
  function getWorker() {
    if (worker) return worker;
    worker = new Worker('js/voice-whisper-worker.js', { type: 'module' });
    worker.onmessage = function (e) {
      var m = e.data;
      if (m.type === 'progress' && !modelReady && state !== 'listening') {
        var p = m.total ? Math.floor(100 * m.loaded / m.total) : 0;
        status(L('dictLoading').replace('{p}', p));
      } else if (m.type === 'ready') { modelReady = true; window.__dictDevice = m.device; }
      if (worker.__pending) worker.__pending(m);
    };
    worker.onerror = function (e) { if (worker.__pending) worker.__pending({ type: 'error', message: e.message || 'worker' }); };
    worker.postMessage({ type: 'load' });          // starts loading while the user speaks
    return worker;
  }

  async function startWhisper() {
    if (!window.Worker || !window.MediaRecorder || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
      status(L('dictUnsupported'), 'var(--text-error)'); return;
    }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { idle(L('dictNoMic'), 'var(--text-error)'); return; }
    getWorker();
    var chunks = [], rec = new MediaRecorder(stream);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async function () {
      stream.getTracks().forEach(function (t) { t.stop(); });
      clearInterval(timer);
      state = 'transcribing'; setButton(false);
      $('#freeTextDictate').prop('disabled', true);
      try {
        var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        var ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
        var buf = await ac.decodeAudioData(await blob.arrayBuffer());
        var audio = buf.getChannelData(0);
        if (ac.close) ac.close();
        if (!modelReady) status(L('dictLoading').replace('{p}', '…'));
        else status(L('dictTranscribing'));
        var id = ++jobId;
        var m = await new Promise(function (res) {
          worker.__pending = function (msg) {
            if (msg.type === 'ready') status(L('dictTranscribing'));
            if ((msg.type === 'text' && msg.id === id) || msg.type === 'error') res(msg);
          };
          worker.postMessage({ type: 'transcribe', id: id, audio: audio, language: code() }, [audio.buffer]);
        });
        worker.__pending = null;
        $('#freeTextDictate').prop('disabled', false);
        if (m.type === 'error') idle(L('dictError') + m.message, 'var(--text-error)');
        else if (insert(m.text)) idle(L('dictDone'), 'green');
        else idle(L('dictNothing'), 'grey');
      } catch (e) {
        $('#freeTextDictate').prop('disabled', false);
        idle(L('dictError') + (e && e.message || e), 'var(--text-error)');
      }
    };
    state = 'listening'; setButton(true);
    clock(L('dictListening') + ' ' + L('dictWhisper'));
    stopFn = function () { if (rec.state !== 'inactive') rec.stop(); };
    rec.start(1000);
  }

  function engineChoice() {
    try { return localStorage.getItem('dictationEngine') === 'whisper' ? 'whisper' : 'auto'; } catch (e) { return 'auto'; }
  }

  async function toggle() {
    if (state === 'listening') { if (stopFn) stopFn(); return; }
    if (state !== 'idle') return;
    $box().focus();
    state = 'starting';
    if (engineChoice() === 'auto' && !localBroken && await localSpeechReady()) {
      if (startLocal()) return;
    }
    state = 'idle';
    startWhisper();
  }

  $(function () {
    if (!$('#freeTextDictate').length) return;
    setButton(false);
    $('#freeTextDictateEngine').val(engineChoice()).on('change', function () {
      try { localStorage.setItem('dictationEngine', this.value); } catch (e) {}
    });
    $('#freeTextDictate').on('click', toggle);
    $(window).on('beforeunload', function () { if (state === 'listening' && stopFn) stopFn(); });
  });
})();
