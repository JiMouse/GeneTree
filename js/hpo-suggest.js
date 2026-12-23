/**
 * js/hpo-suggest.js
 *
 * Proposes HPO signs that js/phenotype-core.js did not read in a free text. Nothing is added by itself: each
 * proposal is shown "à vérifier" and the clinician chooses.
 *   - typing mistakes: "amyotrofie" is read as "amyotrophie", then the text is read again by the rules;
 *   - other wordings: a small trained model (data/hpo-suggest.bin, 4 MB) finds the nearest sign, and a filter
 *     (data/hpo-suggest.json) tells whether the passage is a sign at all.
 * Trained by scripts/train-hpo-suggest.py and scripts/train-hpo-suggest-filter.mjs, on the names of HPO and
 * invented texts. Everything runs in the browser (js/hpo-suggest-worker.js) and in Node; nothing is sent.
 *
 * Exposes `globalThis.GeneTreeHpoSuggest`.
 */
(function (root) {
  'use strict';

  var DIM = 64, BUCKETS = 65536;                       // as in scripts/train-hpo-suggest.py
  var STOP = new Set('de du des la le les l d a au aux et of the an in un une to en'.split(' '));
  // a passage does not start nor end with one of these
  var EDGE = new Set(('et ou and or avec with puis then depuis since est sont etait is are was were has have had ont qui que who which ne pas ni no not nor sans without ' +
    'il elle he she his her its son sa ses ce cette this that il y mais but dont se s c n qu plus tres very sur dans chez par pour for on at from by as').split(' '));
  // "les reins sont de taille normale", "the brain was normal"
  var NORMAL_AFTER = /^(?: ?(?:est|sont|etait|etaient|reste|restent|is|are|was|were|looks?|looked|and|et|de|en|a|la|taille|size|morphologie|quantite|tout|fait|both|appear|appeared|tres|entierement|entirely)\b)* ?(?:\(?normal|correct|conserve|preserve|satisfaisant|symetrique|symmetrical|bonne?s?\b|unremarkable|good\b|clear\b|sans (?:anomalie|particularite)|within normal)/;
  // "died of ovarian cancer": the cancers are read by the family history (js/text-family.js)
  var TUMOUR_AFTER = /^ ?(?:cancers?|carcinom|adenocarcinom|tumou?r|tumeur|neoplas|ca\b)/;
  // "clarté nucale à 1,4 mm": the figures are read by js/phenotype-core.js, which knows the normal ones
  var FIGURE_AFTER = /^\s*(?:[:=(]|à|a|at|is|was|of|de|mesurée?s? à|measured at)?\s*[<>+-]?\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|kg|g|m|ds|sds?|°|%|e?\s*(?:per)?centile)(?![a-z])/i;
  var S = null;                                        // what init() prepares

  function norm(str) {
    return (String(str).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || []).join(' ');
  }
  var CRC = new Uint32Array(256).map(function (_, n) { for (var k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  function crc32(s) { var c = ~0; for (var i = 0; i < s.length; i++) c = CRC[(c ^ s.charCodeAt(i)) & 255] ^ (c >>> 8); return (~c) >>> 0; }

  // ---------------- The model: a name is the sum of its words and pieces of words ----------------

  function wordVector(w) {
    var v = S.words.get(w);
    if (v) return v;
    v = new Float32Array(DIM);
    var add = function (s) { var o = (crc32(s) % BUCKETS) * DIM; for (var j = 0; j < DIM; j++) v[j] += S.weights[o + j]; };
    var x = '<' + w + '>';
    add('w' + w);
    for (var n = 3; n <= 5; n++) for (var i = 0; i + n <= x.length; i++) add(x.slice(i, i + n));
    S.words.set(w, v);
    return v;
  }
  function vector(words) {
    var v = new Float32Array(DIM), n = 0, j;
    words.forEach(function (w) { if (!STOP.has(w)) { var a = wordVector(w); for (var k = 0; k < DIM; k++) v[k] += a[k]; } });
    for (j = 0; j < DIM; j++) n += v[j] * v[j];
    n = Math.sqrt(n) || 1;
    for (j = 0; j < DIM; j++) v[j] /= n;
    return v;
  }

  // engine: GeneTreePhenotype with its catalogue; weights: Int8Array of data/hpo-suggest.bin (null: typing
  // mistakes only); filter: data/hpo-suggest.json {threshold, start, trees, words}
  function init(engine, weights, filter) {
    if (weights && weights.length !== BUCKETS * DIM) throw new Error('hpo-suggest.bin: ' + weights.length + ' bytes');
    S = { engine: engine, hpo: engine.getCatalog().hpo, weights: weights, filter: filter, words: new Map(), memo: new Map(), signs: new Map() };
    var seen = new Set(), names = [], df = new Map();
    engine.getNames().forEach(function (x) {
      var n = norm(x[1]);
      if (!n || seen.has(x[0] + n)) return;
      seen.add(x[0] + n); names.push({ code: x[0], name: n });
      new Set(n.split(' ')).forEach(function (w) { df.set(w, (df.get(w) || 0) + 1); });
    });
    S.names = names; S.df = df;
    // words by first letter and length, for the typing mistakes
    S.byShape = new Map();
    df.forEach(function (n, w) {
      if (w.length < 5 || /\d/.test(w)) return;
      var k = w[0] + w.length;
      if (!S.byShape.has(k)) S.byShape.set(k, []);
      S.byShape.get(k).push(w);
    });
    S.notSigns = new Set(names.filter(function (x) { return !x.code; }).map(function (x) { return x.name; }));
    // everyday words close to a word of HPO ("propose", "father"): not typing mistakes
    S.everyday = new Set(((filter && filter.words) || []).map(stem));
    // passages of hospital reports seen to be no sign ("régression", "jusqu'à mi-cuisse", "clarté nucale")
    S.not = new Set((filter && filter.not) || []);
    S.stems = new Set(); df.forEach(function (n, w) { S.stems.add(stem(w)); });
    if (weights) {
      S.matrix = new Float32Array(names.length * DIM);
      names.forEach(function (x, i) { S.matrix.set(vector(x.name.split(' ')), i * DIM); });
    }
  }

  function ancestors(code) {
    if (!S.signs.has(code)) {
      var out = new Set(), todo = [code];
      while (todo.length) { var e = S.hpo[todo.pop()]; ((e && e.p) || []).forEach(function (p) { if (!out.has(p)) { out.add(p); todo.push(p); } }); }
      S.signs.set(code, out);
    }
    return S.signs.get(code);
  }
  // "Phenotypic abnormality" only: an age of onset, a mode of inheritance or « PAS UN SIGNE » is no proposal
  function isSign(code) { return !!code && !!S.hpo[code] && !S.hpo[code].onset && ancestors(code).has('0000118'); }
  // the cancers are read by the family history (js/text-family.js): the model does not propose them again
  function isTumour(code) { return code === '0002664' || ancestors(code).has('0002664'); }

  // the nearest signs of some words: [{code, score, name}], three at most, close relatives of the first aside for `margin`
  function nearest(words) {
    var key = words.join(' ');
    if (S.memo.has(key)) return S.memo.get(key);
    var q = vector(words), N = S.names.length, M = S.matrix, best = new Map(), low = 0.35;
    for (var i = 0; i < N; i++) {
      var s = 0, o = i * DIM;
      for (var j = 0; j < DIM; j += 4) s += M[o + j] * q[j] + M[o + j + 1] * q[j + 1] + M[o + j + 2] * q[j + 2] + M[o + j + 3] * q[j + 3];
      if (s < low) continue;
      var c = S.names[i].code, b = best.get(c);
      if (!b || s > b.score) best.set(c, { code: c, score: s, name: S.names[i].name });
    }
    var list = Array.from(best.values()).sort(function (a, b) { return b.score - a.score; }).slice(0, 12);
    var first = list[0], other = first && list.find(function (x) {
      return x !== first && !ancestors(x.code).has(first.code) && !ancestors(first.code).has(x.code);
    });
    var r = first ? { list: list, margin: first.score - (other ? other.score : low) } : null;
    if (S.memo.size > 20000) S.memo.clear();
    S.memo.set(key, r);
    return r;
  }

  // ---------------- Passages of the text that could be a sign ----------------

  function rarity(w) { return Math.log(S.names.length / (1 + (S.df.get(w) || 0))); }
  function share(from, to) {                           // how much of `from` is found in `to`, rare words counting more
    var all = 0, got = 0;
    from.forEach(function (w) {
      var k = rarity(w); all += k;
      if (to.some(function (x) { return x === w || (w.length > 4 && x.slice(0, 5) === w.slice(0, 5)); })) got += k;
    });
    return all ? got / all : 0;
  }
  // what the filter looks at
  function features(words, near) {
    var name = near.list[0].name.split(' ').filter(function (w) { return !STOP.has(w); }), r = words.map(rarity);
    return [near.list[0].score, near.margin, words.length, name.length, share(name, words), share(words, name),
      Math.max.apply(null, r), Math.min.apply(null, r), S.hpo[near.list[0].code] ? S.hpo[near.list[0].code].ic || 0 : 0,
      words.filter(function (w) { return S.df.has(w); }).length / words.length];
  }

  // one passage, already in words: its nearest signs and what the filter sees (for scripts/train-hpo-suggest-filter.mjs)
  function look(words) { var near = nearest(words); return near && { list: near.list, features: features(words, near) }; }

  // "nette régression": the sign proposed comes from the words that are none
  function isNot(words, code) {
    if (!S.not.size) return false;
    for (var i = 0; i < words.length; i++) for (var n = 1; i + n <= words.length; n++) {
      var part = words.slice(i, i + n);
      if (!S.not.has(part.join(' '))) continue;
      if (n === words.length) return true;
      var near = nearest(part);
      if (near && near.list[0].code === code) return true;
    }
    return false;
  }

  // passages of one to six words, outside `taken`: [{start, end, list, features}]
  function candidates(text, taken) {
    var out = [], part = /[^.;:!?\n,()]+/g, m;
    while ((m = part.exec(text)) !== null) {
      var tokens = [], re = /[A-Za-zÀ-ÖØ-öø-ÿŒœ0-9]+/g, t;
      while ((t = re.exec(m[0])) !== null) { var w = norm(t[0]); if (w) tokens.push({ start: m.index + t.index, end: m.index + t.index + t[0].length, w: w }); }
      // « PAS UN SIGNE » in data/hpo-expressions.txt: "epilepsy clinic"
      tokens.forEach(function (a, i) {
        for (var n = 1, p = ''; n <= 5 && i + n <= tokens.length; n++) {
          p += (p ? ' ' : '') + tokens[i + n - 1].w;
          if (S.notSigns.has(p)) for (var k = i; k < i + n; k++) tokens[k].not = true;
        }
      });
      for (var i = 0; i < tokens.length; i++) for (var n = 1; n <= 6 && i + n <= tokens.length; n++) {
        var a = tokens[i], z = tokens[i + n - 1];
        if (STOP.has(a.w) || STOP.has(z.w) || EDGE.has(a.w) || EDGE.has(z.w) || z.end - a.start < 5) continue;
        if (/^\d/.test(z.w) || tokens.slice(i, i + n).some(function (x) { return x.not || /^normal/.test(x.w) || x.w === 'normaux'; })) continue;
        var after = ' ' + norm(text.slice(z.end, m.index + m[0].length));
        if (NORMAL_AFTER.test(after) || TUMOUR_AFTER.test(after) || FIGURE_AFTER.test(text.slice(z.end))) continue;
        if (taken.some(function (x) { return x.start < z.end && x.end > a.start; })) continue;
        var words = [];
        for (var k = i; k < i + n; k++) tokens[k].w.split(' ').forEach(function (x) { if (!STOP.has(x)) words.push(x); });
        var near = nearest(words);
        if (!near || near.list[0].score < 0.55 || !isSign(near.list[0].code) || isTumour(near.list[0].code) || isNot(words, near.list[0].code)) continue;
        out.push({ start: a.start, end: z.end, list: near.list, features: features(words, near) });
      }
    }
    return out;
  }

  // the filter: a sum of small decision trees, [feature, threshold, left, right] or a number
  function judge(f) {
    var s = S.filter.start;
    S.filter.trees.forEach(function (t) { while (Array.isArray(t)) t = f[t[0]] <= t[1] ? t[2] : t[3]; s += t; });
    return 1 / (1 + Math.exp(-s));
  }

  // ---------------- Typing mistakes ----------------

  function stem(w) { return w.replace(/(?:aux|al|es|s|x|e)$/, ''); }
  // number of letters missing, added, changed or swapped, up to `max`
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var before = [], prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var low = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
        low = Math.min(low, cur[j]);
      }
      if (low > max) return max + 1;
      before = prev; prev = cur;
    }
    return prev[b.length];
  }
  // the word of the names of HPO nearest to a word that none of them has; '' when there is none
  function corrected(w) {
    if (w.length < 6 || /\d/.test(w) || S.stems.has(stem(w)) || S.everyday.has(stem(w))) return '';
    var max = w.length > 9 ? 2 : 1, best = '', d = max + 1;
    for (var l = w.length - max; l <= w.length + max; l++) (S.byShape.get(w[0] + l) || []).forEach(function (x) {
      var k = distance(w, x, max);
      if (k > 1 && x.slice(-2) !== w.slice(-2)) return;    // "encéphalique" is not a mistyped "encéphalite"
      if (k < d || (k === d && k <= max && S.df.get(x) > S.df.get(best))) { d = k; best = x; }
    });
    return best;
  }
  // the text with its typing mistakes corrected; at(i): the position in the text given;
  // `only`: the places (in the text given) of the words to correct, all by default
  function correctText(text, only) {
    var out = '', map = [], words = [], last = 0, re = /[A-Za-zÀ-ÖØ-öø-ÿŒœ]+/g, m;
    var copy = function (a, b) { for (var i = a; i < b; i++) { out += text[i]; map.push(i); } };
    while ((m = re.exec(text)) !== null) {
      // a name (capital inside a sentence) is not corrected
      if (/^[A-ZÀ-Þ]/.test(m[0]) && !/(?:^|[.!?:\n•-])\s*$/.test(text.slice(0, m.index))) continue;
      if (only && !only.has(m.index)) continue;
      var w = corrected(norm(m[0]));
      if (!w) continue;
      if (/^[A-ZÀ-Þ]/.test(m[0])) w = w[0].toUpperCase() + w.slice(1);     // a capital starts a sentence
      copy(last, m.index);
      words.push({ start: out.length, end: out.length + w.length, from: m.index });
      for (var i = 0; i < w.length; i++) { out += w[i]; map.push(Math.min(m.index + i, m.index + m[0].length - 1)); }
      map[map.length - 1] = m.index + m[0].length - 1;
      last = m.index + m[0].length;
    }
    copy(last, text.length);
    return { text: out, words: words, at: function (i) { return map[i]; } };
  }

  // ---------------- Proposals ----------------

  /**
   * suggest(text, {lang}) → [{start, end, evidence, kind: 'typo' | 'model', score, status, isRelative, uncertain,
   *                           options: [{id, code, label, labelEn}]}], in the order of the text
   */
  function suggest(text, options) {
    text = String(text || '');
    if (!S || !text.trim()) return [];
    var lang = (options || {}).lang || 'fr', E = S.engine, out = [];
    var read = E.extractHpoFromText(text, { lang: lang });
    var known = new Set(read.terms.map(function (t) { return t.code; }));
    var overlaps = function (list, a) { return list.some(function (x) { return x.start < a.end && x.end > a.start; }); };
    var fixed = correctText(text), again = read;
    if (fixed.words.length) {
      // only the corrections that make a sign are kept: "father" is not a mistyped "feather"
      again = E.extractHpoFromText(fixed.text, { lang: lang });
      fixed = correctText(text, new Set(fixed.words.filter(function (w) { return overlaps(again.spans, w); }).map(function (w) { return w.from; })));
      again = fixed.words.length ? E.extractHpoFromText(fixed.text, { lang: lang }) : read;
    }
    // already read, or a general sign when a more specific one is read
    var said = function (code) { return known.has(code) || Array.from(known).some(function (k) { return ancestors(k).has(code); }); };
    var push = function (kind, s, e, codes, context, score) {
      if (kind === 'model' && said(codes[0])) return;      // the nearest is known already: the next ones are not it
      codes = codes.filter(function (c) { return isSign(c) && !said(c); });
      if (!codes.length) return;
      var start = fixed.at(s), end = fixed.at(e - 1) + 1;
      known.add(codes[0]);
      out.push({ start: start, end: end, evidence: text.slice(start, end), kind: kind, score: score,
        status: context.status, isRelative: context.isRelative, uncertain: true,
        options: codes.slice(0, 3).map(function (c) { var t = E.getTerm('HP:' + c, lang); return { id: t.id, code: c, label: t.label, labelEn: t.labelEn }; }) });
    };

    var typos = again.spans.filter(function (x) { return overlaps(fixed.words, x); });
    typos.forEach(function (x) { push('typo', x.start, x.end, [x.id.slice(3)], x, 1); });

    if (S.weights && S.filter) {
      var cands = candidates(fixed.text, again.spans.concat(again.aside || []));
      cands.forEach(function (c) { c.score = judge(c.features); });
      cands = cands.filter(function (c) { return c.score >= S.filter.threshold; }).sort(function (a, b) { return b.score - a.score || (b.end - b.start) - (a.end - a.start); });
      var kept = [];
      cands.forEach(function (c) {
        if (overlaps(kept, c)) return;
        kept.push(c);
        var context = E.readContext(fixed.text, c.start, c.end, again.spans);
        if (context.onlyIf || (/^(?:si|en cas d|if) /.test(norm(fixed.text.slice(c.start, c.end)) + ' '))) return;   // "reconsulter en cas de convulsions"
        push('model', c.start, c.end, c.list.map(function (x) { return x.code; }), context, c.score);
      });
    }
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  root.GeneTreeHpoSuggest = { init: init, suggest: suggest, candidates: candidates, look: look, correctText: correctText, corrected: corrected, crc32: crc32, norm: norm };
})(typeof globalThis !== 'undefined' ? globalThis : this);
