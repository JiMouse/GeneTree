/**
 * js/phenotype-core.js
 *
 * Zero-server, browser & Node-compatible clinical phenotyping engine (tool.html, phenotype.html).
 *
 * Exposes `globalThis.GeneTreePhenotype`.
 */
(function (root) {
  'use strict';

  var FREQ_META = {
    5: { code: 5, weight: 1.0, fr: 'Obligatoire (100 %)', en: 'Obligate (100%)' },
    4: { code: 4, weight: 0.9, fr: 'Très fréquent (80-99 %)', en: 'Very frequent (80-99%)' },
    3: { code: 3, weight: 0.55, fr: 'Fréquent (30-79 %)', en: 'Frequent (30-79%)' },
    2: { code: 2, weight: 0.17, fr: 'Occasionnel (5-29 %)', en: 'Occasional (5-29%)' },
    1: { code: 1, weight: 0.04, fr: 'Très rare (1-4 %)', en: 'Very rare (1-4%)' },
    0: { code: 0, weight: -1.0, fr: 'Exclu (0 %)', en: 'Excluded (0%)' },
  };

  // The expressions of the clinic ("syndrome cérébelleux", "DI", "RCIU") are in data/hpo-expressions.txt,
  // a text file made to be completed by hand: see its first lines for the format
  function parseExpressions(text) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var m = /^\s*(?:HP:(\d{7})\b[^=]*|PAS UN SIGNE\s*)=\s*(.+)$/i.exec(line);
      if (!m && line.trim() && !/^\s*#/.test(line)) console.warn('hpo-expressions.txt, line not read: ' + line);
      if (m) out.push({ code: m[1] || '', phrases: m[2].split(';').map(function (p) { return p.trim(); }).filter(Boolean) });
    });
    return out;
  }

  var STOP_WORDS = new Set([
    'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'un', 'une', 'au', 'aux', 'et', 'ou', 'en', 'a', 'dans',
    'par', 'sur', 'pour', 'avec', 'chez', 'type', 'forme', 'of', 'the', 'and', 'or', 'in', 'to', 'with', 'a', 'an',
  ]);

  // single words that are a term's label or synonym but mean something else in a letter
  var NOT_A_SIGN = new Set(['all', 'tous', 'pain', 'sueur', 'debut', 'choc', 'neur', 'massue', 'shunt', 'voix', 'voice',
    'birth', 'naissance', 'seins', 'membres', 'limbs', 'ear', 'eye', 'croissance', 'evolution', 'auras', 'tumeur', 'cancer', 'o']);

  // Words that may stand inside an expression: "retard sévère de langage", "les pieds sont creux"
  var QUALIFIERS = new Set(('severe modere leger discret important majeur minime marque net franc global globale progressif progressive isole isolee ' +
    'bilateral bilaterale unilateral unilaterale droit droite gauche predominant diffus diffuse permanent intermittent frequent rare recurrent recidivant ancien ancienne ' +
    'recent recente precoce tardif congenital congenitale acquis acquise probable possible tres assez peu plutot un une n est sont etait etaient semble semblent parait apparait paraissent ' +
    'mild moderate marked markedly mildly moderately slightly slight significant significantly subtle left right progressively chronic persistent is are was were very quite somewhat ' +
    'legere moderee discrete importante majeure marquee nette franche multiple simple petit petite gros grosse grand grande').split(' '));
  function isQualifier(norm) { return QUALIFIERS.has(norm) || QUALIFIERS.has(stemToken(norm)) || /[a-z]{4}ement$|amment$|emment$/.test(norm); }

  // Two signs can share a French name ("Microcéphalie": HP:0000252 and HP:0040195). It means the first of them, which is also the
  // first one the search shows, except here: the other one is what the name says ("Cécité": Blindness, not Visual loss).
  var NAMED_BY = new Set(['0000618', '0002817', '0004257', '0005214', '0005280', '0006548', '0008386', '0010628', '0011079', '0011803', '0012469',
    '0030402', '0031731', '0100257', '0100825', '0100874', '0410008']);

  // The diagnoses of the tab Neurodéveloppement (js/neurodev.js, same names): recorded with the code of HPO when the box is
  // ticked, even without the catalogue, and shown under the name of the tab. `term`: the name of HPO, for the files (Phenopacket, FHIR).
  // HPO has no term for the coordination disorder: Clumsiness, as the free text reads "TDC" and "dyspraxie" (data/hpo-expressions.txt).
  // "Learning disability" alone is not here: in a British letter it is HP:0001249.
  var CLINIC_NAMES = [
    { code: '0000717', fr: 'Trouble du spectre autistique', en: 'Autism spectrum disorder', term: 'Autism' },
    { code: '0007018', fr: 'TDAH', en: 'ADHD', term: 'Attention deficit hyperactivity disorder' },
    { code: '0001249', fr: 'Déficience intellectuelle', en: 'Intellectual disability', term: 'Intellectual disability' },
    { code: '0001263', fr: 'Retard global de développement', en: 'Global developmental delay', term: 'Global developmental delay' },
    { code: '0000708', fr: 'Trouble du comportement', en: 'Behavioral disorder', term: 'Atypical behavior' },
    { code: '0001250', fr: 'Épilepsie', en: 'Epilepsy', term: 'Seizure' },
    { code: '0002463', fr: 'Trouble du langage', en: 'Language disorder', term: 'Language impairment' },
    { code: '0002312', fr: 'Trouble DCD', en: 'Developmental coordination disorder', term: 'Clumsiness' },
    { code: '0001328', fr: 'Trouble des apprentissages', en: 'Specific learning disability', term: 'Specific learning disability' },
  ];
  // {id, labelFr, labelEn, term} of one of them, by its name in either language (and its code, if one is given), else null
  function clinicName(name, id) {
    var n = normalizeText(name);
    var x = CLINIC_NAMES.filter(function (c) { return (!id || id === 'HP:' + c.code) && (normalizeText(c.fr) === n || normalizeText(c.en) === n); })[0];
    return x ? { id: 'HP:' + x.code, labelFr: x.fr, labelEn: x.en, term: x.term } : null;
  }

  var _state = {
    catalog: null,
    loadingPromise: null,
    index: null,
  };

  // ---------------- Text Normalization & Stemming ----------------

  function normalizeText(str) {
    if (!str) return '';
    return String(str)
      .replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
      .replace(/æ/g, 'ae').replace(/Æ/g, 'AE')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/['’`\-_/]+/g, ' ')
      .replace(/[^a-z0-9<>+\s]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stemToken(token) {
    if (!token || token.length <= 3 || /^\d+$/.test(token)) return token;
    if (token.endsWith('aux') && token.length > 4) return token.slice(0, -3) + 'al';
    if (token.endsWith('ies') && token.length > 4) return token.slice(0, -3) + 'ie';
    if ((token.endsWith('s') || token.endsWith('x')) && !token.endsWith('us')) return token.slice(0, -1);
    return token;
  }

  function formatHpoId(codeOrId) {
    var m = /(?:HP[_:]|^)(\d{7})$/i.exec(String(codeOrId || '').trim());
    if (m) return 'HP:' + m[1];
    if (/^\d{1,7}$/.test(String(codeOrId || '').trim())) {
      return 'HP:' + String(codeOrId).trim().padStart(7, '0');
    }
    return String(codeOrId || '').trim();
  }

  function toHpoCode(codeOrId) {
    var formatted = formatHpoId(codeOrId);
    var m = /^HP:(\d{7})$/.exec(formatted);
    if (!m) return null;
    var code = m[1];
    if (_state.catalog && _state.catalog.replaced && _state.catalog.replaced[code]) {
      return _state.catalog.replaced[code];
    }
    return code;
  }

  function formatOrphaId(codeOrId) {
    var m = /(?:ORPHA[_:]|^)(\d+)$/i.exec(String(codeOrId || '').trim());
    return m ? 'ORPHA:' + m[1] : String(codeOrId || '').trim();
  }

  function toOrphaCode(codeOrId) {
    var m = /(?:ORPHA[_:]|^)(\d+)$/i.exec(String(codeOrId || '').trim());
    return m ? m[1] : null;
  }

  // ---------------- Indexing & DAG Cache ----------------

  function buildIndex(catalog, expressionsText) {
    var hpoEntries = [];
    var orphaEntries = [];
    var childrenMap = new Map();
    var ancestorsMemo = new Map();
    var systemMap = new Map();
    var trieRoot = null;
    var aliasMap = new Map();
    var labelToItem = new Map();

    (catalog.systems || []).forEach(function (s) {
      systemMap.set(s[0], { code: s[0], id: 'HP:' + s[0], fr: s[1], en: s[2] });
    });

    function insertPhraseIntoTrie(phrase, code, weight, own) {
      var norm = normalizeText(phrase);
      if (!norm) return;
      var rawTokens = norm.split(' ').filter(function (w) { return w && !STOP_WORDS.has(w); });
      if (!rawTokens.length || (!own && rawTokens.length === 1 && NOT_A_SIGN.has(rawTokens[0]))) return;
      // Avoid indexing single ultra-generic 2-3 char words unless explicitly medical
      if (rawTokens.length === 1 && rawTokens[0].length <= 3 && !own) return;
      var node = trieRoot;
      for (var i = 0; i < rawTokens.length; i++) {
        var tok = stemToken(rawTokens[i]);
        if (!node[tok]) node[tok] = Object.create(null);
        node = node[tok];
      }
      if (!node.$hits) node.$hits = [];
      var known = node.$hits.find(function (h) { return h.code === code; });
      var hit = { code: code, weight: weight, full: norm.split(' ').length, and: /\s(?:et|ou|and|or)\s/i.test(phrase) };
      if (own) {
        // "DI" is an abbreviation, "di" a word; "absences" between quotes is not "absence"
        if (rawTokens.length === 1 && /^[A-Z0-9/]*[A-Z][A-Z0-9/]*$/.test(phrase)) hit.caps = true;
        if (/^["«].*["»]$/.test(phrase)) hit.exact = rawTokens.join(' ');
        if (/^LA /.test(phrase)) hit.lead = /\bLA\s+$/;   // "LA diminué", the amniotic fluid: not "diminué" alone
      }
      if (known && known.weight >= weight) { known.and = known.and || hit.and; return; }
      if (known) node.$hits.splice(node.$hits.indexOf(known), 1);
      node.$hits.push(hit);
    }

    var hpoKeys = Object.keys(catalog.hpo || {});
    for (var i = 0; i < hpoKeys.length; i++) {
      var code = hpoKeys[i];
      var e = catalog.hpo[code];
      var normFr = normalizeText(e.fr || '');
      var normEn = normalizeText(e.en || '');
      var synsFr = (e.sFr || []).map(normalizeText);
      var synsEn = (e.sEn || []).map(normalizeText);

      if (e.p) {
        for (var pIdx = 0; pIdx < e.p.length; pIdx++) {
          var parentCode = e.p[pIdx];
          if (!childrenMap.has(parentCode)) childrenMap.set(parentCode, []);
          childrenMap.get(parentCode).push(code);
        }
      }

      var item = {
        kind: 'hpo',
        code: code,
        id: 'HP:' + code,
        fr: e.fr || '',
        en: e.en || '',
        sFr: e.sFr || [],
        sEn: e.sEn || [],
        p: e.p || [],
        sys: e.sys || [],
        ic: e.ic || 0,
        onset: !!e.onset,
        normFr: normFr,
        normEn: normEn,
        normSyns: synsFr.concat(synsEn),
        rawSyns: (e.sFr || []).concat(e.sEn || []),
        searchBlob: ' ' + [normFr, normEn].concat(synsFr, synsEn).join(' | '),
      };
      hpoEntries.push(item);

      var same = normFr && labelToItem.get(normFr);
      if (normFr && (!same || same.normFr !== normFr || NAMED_BY.has(code))) labelToItem.set(normFr, item);
      if (normEn && !labelToItem.has(normEn)) labelToItem.set(normEn, item);

    }

    var expressions = parseExpressions(expressionsText);
    expressions.forEach(function (x) {   // for the search box
      if (x.code) aliasMap.set(x.code, (aliasMap.get(x.code) || []).concat(x.phrases.map(normalizeText)));
    });

    // the words recognised in a free text: built at the first extraction only
    function getTrie() {
      if (trieRoot) return trieRoot;
      trieRoot = Object.create(null);
      hpoEntries.forEach(function (item) {
        if (item.onset || item.code === '0000118') return;
        if (item.fr) insertPhraseIntoTrie(item.fr, item.code, 3);
        if (item.en) insertPhraseIntoTrie(item.en, item.code, 2);
        item.sFr.forEach(function (t) { insertPhraseIntoTrie(t, item.code, 2); });
        item.sEn.forEach(function (t) { insertPhraseIntoTrie(t, item.code, 1); });
      });
      expressions.forEach(function (x) {
        if (!x.code || catalog.hpo[x.code]) x.phrases.forEach(function (t) { insertPhraseIntoTrie(t, x.code, 4, true); });
      });
      return trieRoot;
    }

    var orphaKeys = Object.keys(catalog.orpha || {});
    for (var j = 0; j < orphaKeys.length; j++) {
      var oCode = orphaKeys[j];
      var d = catalog.orpha[oCode];
      var dNormFr = normalizeText(d.fr || '');
      var dNormEn = normalizeText(d.en || '');
      var dSyns = (d.syn || []).map(normalizeText);
      var oItem = {
        kind: 'orpha',
        code: oCode,
        id: 'ORPHA:' + oCode,
        fr: d.fr || '',
        en: d.en || '',
        syn: d.syn || [],
        omim: d.omim || [],
        hpo: d.hpo || [],
        normFr: dNormFr,
        normEn: dNormEn,
        normSyns: dSyns,
        rawSyns: d.syn || [],
        searchBlob: ' ' + [dNormFr, dNormEn].concat(dSyns, d.omim || []).join(' | '),
      };
      orphaEntries.push(oItem);
      if (dNormFr) labelToItem.set(dNormFr, oItem);
      if (dNormEn && !labelToItem.has(dNormEn)) labelToItem.set(dNormEn, oItem);
    }

    function getAncestors(code, visiting) {
      if (ancestorsMemo.has(code)) return ancestorsMemo.get(code);
      visiting = visiting || new Set();
      if (visiting.has(code)) return new Set([code]);
      visiting.add(code);
      var acc = new Set([code]);
      var node = catalog.hpo[code];
      if (node && node.p) {
        for (var k = 0; k < node.p.length; k++) {
          var pCode = node.p[k];
          if (pCode === '0000118') continue;
          getAncestors(pCode, visiting).forEach(function (anc) { acc.add(anc); });
        }
      }
      ancestorsMemo.set(code, acc);
      return acc;
    }

    return {
      hpoEntries: hpoEntries,
      orphaEntries: orphaEntries,
      childrenMap: childrenMap,
      systemMap: systemMap,
      getTrie: getTrie,
      expressions: expressions,
      aliasMap: aliasMap,
      labelToItem: labelToItem,
      getAncestors: getAncestors,
    };
  }

  // ---------------- Loading API ----------------

  function setCatalog(catalogData, expressionsText) {
    _state.catalog = catalogData;
    _state.index = buildIndex(catalogData, expressionsText);
    return catalogData;
  }

  function loadCatalog(url) {
    if (_state.catalog) return Promise.resolve(_state.catalog);
    if (_state.loadingPromise) return _state.loadingPromise;
    var targetUrl = url || 'data/phenotype-catalog.json';
    _state.loadingPromise = fetch(targetUrl)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + targetUrl);
        return res.json();
      })
      .then(function (json) {
        // beside the catalogue; without it the terms of HPO are still read
        return fetch(targetUrl.replace(/[^/]*$/, 'hpo-expressions.txt'), { cache: 'no-cache' })
          .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
          .catch(function (e) { console.warn('hpo-expressions.txt not loaded', e); return ''; })
          .then(function (text) { return setCatalog(json, text); });
      })
      .finally(function () {
        _state.loadingPromise = null;
      });
    return _state.loadingPromise;
  }

  function isLoaded() {
    return !!_state.catalog;
  }

  function getCatalog() {
    return _state.catalog;
  }

  // every name of a sign: those of HPO, then the expressions of data/hpo-expressions.txt
  // (code '' for what is not a sign): [[code, name], …]
  function getNames() {
    if (!_state.catalog) return [];
    var out = [], hpo = _state.catalog.hpo;
    Object.keys(hpo).forEach(function (c) {
      [hpo[c].en, hpo[c].fr].concat(hpo[c].sEn || [], hpo[c].sFr || []).forEach(function (n) { if (n) out.push([c, n]); });
    });
    _state.index.expressions.forEach(function (x) { x.phrases.forEach(function (p) { out.push([x.code, p.replace(/["«»]/g, '').trim()]); }); });
    return out;
  }

  function getSystems(lang) {
    if (!_state.index) return [];
    var isFr = lang !== 'en' && lang !== 'eng';
    var out = [];
    _state.index.systemMap.forEach(function (s) {
      out.push({ code: s.code, id: s.id, label: isFr ? (s.fr || s.en) : (s.en || s.fr) });
    });
    return out;
  }

  function getTerm(idOrCode, lang) {
    if (!_state.catalog) return null;
    var isFr = lang !== 'en' && lang !== 'eng';
    var raw = String(idOrCode || '').trim();
    if (/^ORPHA/i.test(raw)) {
      var oCode = toOrphaCode(raw);
      var d = oCode && _state.catalog.orpha[oCode];
      if (!d) return null;
      return {
        kind: 'orpha',
        code: oCode,
        id: 'ORPHA:' + oCode,
        label: isFr ? (d.fr || d.en) : (d.en || d.fr),
        labelFr: d.fr || '',
        labelEn: d.en || '',
        untranslated: isFr && !d.fr,
        omim: d.omim || [],
        syn: d.syn || [],
        hpoCount: (d.hpo || []).length,
      };
    }
    var hCode = toHpoCode(raw);
    var e = hCode && _state.catalog.hpo[hCode];
    if (!e) return null;
    return {
      kind: 'hpo',
      code: hCode,
      id: 'HP:' + hCode,
      label: isFr ? (e.fr || e.en) : (e.en || e.fr),
      labelFr: e.fr || '',
      labelEn: e.en || '',
      untranslated: isFr && !e.fr,
      parents: (e.p || []).map(function (c) { return 'HP:' + c; }),
      children: (_state.index.childrenMap.get(hCode) || []).map(function (c) { return 'HP:' + c; }),
      systems: e.sys || [],
      ic: e.ic || 0,
    };
  }

  function resolveByLabel(label) {
    if (!_state.index || !label) return null;
    var raw = String(label).trim().replace(/\s*\(\?\)$/, '');
    var codeMatch = /\[(HP:\d{7}|ORPHA:\d+)\]/i.exec(raw) || /^(HP:\d{7}|ORPHA:\d+)$/i.exec(raw);
    if (codeMatch) return getTerm(codeMatch[1], 'fr');
    var mine = clinicName(raw), term = mine && getTerm(mine.id, 'fr');
    if (term) return Object.assign(term, { label: mine.labelFr, labelFr: mine.labelFr, labelEn: mine.labelEn, term: mine.term });
    var hit = _state.index.labelToItem.get(normalizeText(raw));
    return hit ? getTerm(hit.id, 'fr') : null;
  }

  // ---------------- Bilingual Search (HPO + Orphanet) ----------------

  function formatSearchResult(item, lang, matchedSynonym, score) {
    var isFr = lang !== 'en' && lang !== 'eng';
    var primary = isFr ? (item.fr || item.en) : (item.en || item.fr);
    var untranslated = isFr && !item.fr;
    var sysLabels = [];
    if (item.kind === 'hpo' && item.sys && _state.index) {
      for (var i = 0; i < item.sys.length; i++) {
        var sm = _state.index.systemMap.get(item.sys[i]);
        if (sm) sysLabels.push(isFr ? sm.fr : sm.en);
      }
    }
    return {
      kind: item.kind,
      code: item.code,
      id: item.id,
      label: primary,
      labelFr: item.fr,
      labelEn: item.en,
      untranslated: untranslated,
      matchedSynonym: matchedSynonym || '',
      systems: sysLabels,
      omim: item.omim || [],
      hpoCount: item.kind === 'orpha' ? item.hpo.length : 0,
      ic: item.ic || 0,
      score: score,
    };
  }

  var SEARCH_WORDS = { crise: '0001250', crises: '0001250' };
  function scoreEntry(item, qNorm, qTokens, isFr) {
    var primaryNorm = isFr ? (item.normFr || item.normEn) : (item.normEn || item.normFr);
    var secondaryNorm = isFr ? item.normEn : item.normFr;

    if (primaryNorm === qNorm) return { score: 1000, syn: '' };
    if (secondaryNorm && secondaryNorm === qNorm) return { score: 940, syn: isFr ? item.en : item.fr };

    // "crises": the epilepsy first, before "Crises de colère" and "Crise oculogyre" (typed in the search only: in a letter, the word alone does not say it)
    if (isFr && item.kind === 'hpo' && SEARCH_WORDS[qNorm] === item.code) return { score: 930, syn: qNorm };
    var aliases = item.kind === 'hpo' && _state.index.aliasMap.get(item.code);
    if (aliases && aliases.indexOf(qNorm) !== -1) return { score: 950, syn: qNorm };

    // Exact or prefix match on synonyms
    for (var s = 0; s < item.normSyns.length; s++) {
      // "hypotonie": "Hypotonie musculaire", of which it is a synonym, before "Hypotonie faciale", whose name only starts so
      if (item.normSyns[s] === qNorm) return { score: 900, syn: primaryNorm.indexOf(qNorm) === 0 ? '' : item.rawSyns[s] };
    }
    if (primaryNorm.indexOf(qNorm) === 0) return { score: 860 - Math.min(60, primaryNorm.length), syn: '' };
    // the words typed are whole words of the name: "marfan" is "Syndrome de Marfan" before "Marfanoid…"
    if (qTokens.every(function (tk) { return (' ' + primaryNorm + ' ').indexOf(' ' + tk + ' ') !== -1; }))
      return { score: 860 - Math.min(60, primaryNorm.length), syn: '' };
    for (var sp = 0; sp < item.normSyns.length; sp++) {
      if (item.normSyns[sp].indexOf(qNorm) === 0) return { score: 780, syn: item.rawSyns[sp] };
    }

    if (secondaryNorm && secondaryNorm.indexOf(qNorm) === 0) {
      return { score: 760, syn: isFr ? item.en : item.fr };
    }

    // every word typed must start a word of the entry ("cia" is not in "faciale")
    for (var t = 0; t < qTokens.length; t++) {
      if (item.searchBlob.indexOf(' ' + qTokens[t]) === -1) return null;
    }

    var inPrimary = qTokens.every(function (tk) { return (' ' + primaryNorm).indexOf(' ' + tk) !== -1; });
    if (inPrimary) {
      return { score: 650 - Math.min(80, primaryNorm.length), syn: '' };
    }

    for (var s2 = 0; s2 < item.normSyns.length; s2++) {
      var sn2 = ' ' + item.normSyns[s2];
      if (qTokens.every(function (tk) { return sn2.indexOf(' ' + tk) !== -1; })) return { score: 560, syn: item.rawSyns[s2] };
    }

    return { score: 500, syn: secondaryNorm ? (isFr ? item.en : item.fr) : '' };
  }

  function searchCatalog(query, options) {
    if (!_state.index) return [];
    var opts = options || {};
    var lang = opts.lang || 'fr';
    var isFr = lang !== 'en' && lang !== 'eng';
    var kindFilter = opts.kind || 'all'; // 'all' | 'hpo' | 'orpha'
    var systemFilter = opts.system || '';
    var limit = opts.limit || 80;
    var qRaw = String(query || '').trim();

    // Nothing typed: the terms of the chosen system, otherwise nothing (the interface says what to type)
    if (qRaw.length < 2) {
      if (!systemFilter || kindFilter === 'orpha') return [];
      var pool = _state.index.hpoEntries;
      var defaults = [];
      for (var d = 0; d < pool.length && defaults.length < limit; d++) {
        var it = pool[d];
        if (it.kind === 'hpo' && it.onset) continue;
        if (systemFilter && it.kind === 'hpo' && it.sys.indexOf(systemFilter) === -1) continue;
        if (isFr && !it.fr) continue;
        defaults.push(formatSearchResult(it, lang, '', 100));
      }
      return defaults;
    }

    // Direct ID search: HP:0001250, ORPHA:558, OMIM:154700
    var hpoIdMatch = /^(?:HP[_:])?(\d{4,7})$/i.exec(qRaw);
    var orphaIdMatch = /^ORPHA[_:]?(\d+)$/i.exec(qRaw);
    var omimMatch = /^(?:OMIM[_:])?(\d{6})$/i.exec(qRaw);

    var hits = [];
    if (orphaIdMatch && kindFilter !== 'hpo') {
      var oHit = _state.index.orphaEntries.find(function (x) { return x.code === orphaIdMatch[1]; });
      if (oHit) hits.push(formatSearchResult(oHit, lang, '', 2000));
      return hits;
    }
    if (hpoIdMatch && /^HP/i.test(qRaw) && kindFilter !== 'orpha') {
      var hCode = toHpoCode(hpoIdMatch[1]);
      var hHit = _state.index.hpoEntries.find(function (x) { return x.code === hCode; });
      if (hHit) hits.push(formatSearchResult(hHit, lang, '', 2000));
      return hits;
    }

    var qNorm = normalizeText(qRaw);
    var qTokens = qNorm.split(' ').filter(Boolean);

    if (kindFilter !== 'orpha') {
      var hList = _state.index.hpoEntries;
      for (var i = 0; i < hList.length; i++) {
        var hItem = hList[i];
        if (hItem.onset && !opts.includeOnset) continue;
        if (systemFilter && hItem.sys.indexOf(systemFilter) === -1) continue;
        if (hpoIdMatch && hItem.code.indexOf(hpoIdMatch[1]) !== -1) {
          hits.push(formatSearchResult(hItem, lang, '', 1500));
          continue;
        }
        var sc = scoreEntry(hItem, qNorm, qTokens, isFr);
        if (sc) hits.push(formatSearchResult(hItem, lang, sc.syn, sc.score));
      }
    }

    if (kindFilter !== 'hpo' && !systemFilter) {
      var oList = _state.index.orphaEntries;
      for (var j = 0; j < oList.length; j++) {
        var oItem = oList[j];
        if (omimMatch && oItem.omim.indexOf(omimMatch[1]) !== -1) {
          hits.push(formatSearchResult(oItem, lang, 'OMIM:' + omimMatch[1], 1600));
          continue;
        }
        var osc = scoreEntry(oItem, qNorm, qTokens, isFr);
        if (osc) {
          // Slight boost when disorder has HPO checklist annotations
          var bonus = oItem.hpo.length > 0 ? 15 : 0;
          hits.push(formatSearchResult(oItem, lang, osc.syn, osc.score + bonus));
        }
      }
    }

    hits.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      // the same French name, whatever its capital: the sign it means first, else in the order of HPO
      if (isFr && a.kind === 'hpo' && b.kind === 'hpo' && !a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' })) return NAMED_BY.has(b.code) - NAMED_BY.has(a.code);
      return a.label.localeCompare(b.label, isFr ? 'fr' : 'en');
    });
    return hits.slice(0, limit);
  }

  // ---------------- Bidirectional Orphanet <-> HPO ----------------

  function getDiseaseChecklist(orphaIdOrCode, lang) {
    if (!_state.catalog) return null;
    var isFr = lang !== 'en' && lang !== 'eng';
    var oCode = toOrphaCode(orphaIdOrCode);
    var d = oCode && _state.catalog.orpha[oCode];
    if (!d) return null;

    var groupsMap = new Map();
    [5, 4, 3, 2, 1, 0].forEach(function (fCode) {
      var fm = FREQ_META[fCode];
      groupsMap.set(fCode, {
        freqCode: fCode,
        freqLabel: isFr ? fm.fr : fm.en,
        terms: [],
      });
    });

    for (var i = 0; i < (d.hpo || []).length; i++) {
      var pair = d.hpo[i];
      var hCode = pair[0];
      var fCode = pair[1];
      var term = getTerm('HP:' + hCode, lang);
      if (!term) continue;
      groupsMap.get(fCode).terms.push(term);
    }

    var groups = [];
    groupsMap.forEach(function (g) {
      if (g.terms.length) groups.push(g);
    });

    return {
      id: 'ORPHA:' + oCode,
      code: oCode,
      label: isFr ? (d.fr || d.en) : (d.en || d.fr),
      labelEn: d.en || '',
      omim: d.omim || [],
      totalTerms: (d.hpo || []).length,
      groups: groups,
    };
  }

  function suggestDiseases(presentHpoIds, excludedHpoIds, options) {
    if (!_state.index || !_state.catalog) return [];
    var opts = options || {};
    var lang = opts.lang || 'fr';
    var isFr = lang !== 'en' && lang !== 'eng';
    var limit = opts.limit || 12;

    var presentCodes = (presentHpoIds || []).map(toHpoCode).filter(function (c) {
      return c && _state.catalog.hpo[c];
    });
    if (!presentCodes.length) return [];

    var excludedSet = new Set((excludedHpoIds || []).map(toHpoCode).filter(Boolean));
    var queryAncestors = presentCodes.map(function (c) {
      return { code: c, ic: _state.catalog.hpo[c].ic || 2.5, anc: _state.index.getAncestors(c) };
    });

    var maxPossible = queryAncestors.reduce(function (sum, q) { return sum + q.ic; }, 0) || 1;
    var results = [];
    var oList = _state.index.orphaEntries;

    for (var i = 0; i < oList.length; i++) {
      var d = oList[i];
      if (!d.hpo || !d.hpo.length) continue;

      var dMap = new Map();
      for (var k = 0; k < d.hpo.length; k++) {
        dMap.set(d.hpo[k][0], d.hpo[k][1]);
      }

      var rawScore = 0;
      var matchedIds = [];
      var contradictedIds = [];

      for (var qIdx = 0; qIdx < queryAncestors.length; qIdx++) {
        var q = queryAncestors[qIdx];
        if (dMap.has(q.code)) {
          var f = dMap.get(q.code);
          if (f === 0) {
            rawScore -= 4.0;
            contradictedIds.push('HP:' + q.code);
          } else {
            rawScore += q.ic * FREQ_META[f].weight;
            matchedIds.push('HP:' + q.code);
          }
          continue;
        }

        // Check if one of patient's ancestors is directly listed on the Orphanet disease
        var bestSubScore = 0;
        q.anc.forEach(function (ancCode) {
          if (dMap.has(ancCode)) {
            var af = dMap.get(ancCode);
            if (af > 0) {
              var ancIc = (_state.catalog.hpo[ancCode] && _state.catalog.hpo[ancCode].ic) || 1.0;
              var sc = ancIc * FREQ_META[af].weight * 0.88;
              if (sc > bestSubScore) bestSubScore = sc;
            }
          }
        });

        // Or if patient entered a broader term that is an ancestor of a specific Orphanet sign
        if (bestSubScore === 0) {
          for (var dk = 0; dk < d.hpo.length; dk++) {
            var dhCode = d.hpo[dk][0];
            var dhFreq = d.hpo[dk][1];
            if (dhFreq > 0 && _state.index.getAncestors(dhCode).has(q.code)) {
              var sc2 = q.ic * FREQ_META[dhFreq].weight * 0.72;
              if (sc2 > bestSubScore) bestSubScore = sc2;
            }
          }
        }

        if (bestSubScore > 0) {
          rawScore += bestSubScore;
          matchedIds.push('HP:' + q.code);
        }
      }

      if (!matchedIds.length || rawScore <= 0) continue;

      // a sign excluded in the patient excludes its more specific forms too
      for (var ek = 0; ek < d.hpo.length && excludedSet.size; ek++) {
        var ef = d.hpo[ek][1], exHit = false;
        if (ef < 3) continue;
        _state.index.getAncestors(d.hpo[ek][0]).forEach(function (anc) { if (excludedSet.has(anc)) exHit = true; });
        if (!exHit) continue;
        rawScore -= ef === 5 ? 4.0 : ef === 4 ? 1.4 : 0.5;
        if (ef > 3) contradictedIds.push('HP:' + d.hpo[ek][0]);
      }

      if (rawScore <= 0.2) continue;

      var coverage = Math.min(100, Math.round((rawScore / maxPossible) * 100));
      results.push({
        id: d.id,
        code: d.code,
        label: isFr ? (d.fr || d.en) : (d.en || d.fr),
        labelEn: d.en,
        omim: d.omim,
        score: Number(rawScore.toFixed(2)),
        coveragePct: coverage,
        matchedHpoIds: matchedIds,
        contradicted: contradictedIds.map(function (id) { return getTerm(id, lang).label; }),
        totalDiseaseHpo: d.hpo.length,
      });
    }

    results.sort(function (a, b) {
      return b.score - a.score || b.matchedHpoIds.length - a.matchedHpoIds.length;
    });
    return results.slice(0, limit);
  }

  // ---------------- Serverless Free-Text HPO Extractor ----------------

  // The rules read the text around a sign, normalised (no accent, lower case) but with its commas
  // and colons. When the text is ambiguous the sign is marked `uncertain`: the interfaces then
  // leave it for the clinician to decide.
  var NEG_RE = /\b(pas(?! seulement| que )|sans|absence|aucune?|ni|jamais|non(?! teste| atteint)|no|not|never|nor|neither|without|denies|denied|negative for|ruled out|free of|elimine|exclu[ts]?)\b/;
  var NEG_BREAK_RE = /\b(mais|cependant|toutefois|en revanche|par contre|presente(?:nt)?|retrouve|objective|montre|showed|revealed|associee?s? a|avec|but|however|presents?|shows|with|et (?:fait|font|ont|souffre|se plaint|a (?:une?|des|eu|fait))|and (?:has|had))\b/;
  var NEG_POST_RE = /^\s*[:,(]?\s*(?:(?:est|sont|a ete|ont ete|was|were|is|are|has been|have been)\s+)?(?:absente?s?\b(?! (?!in |on |at |from |and |but |chez |a |au |aux |et |mais )[a-z])|not (?:present|found|seen|observed|noted|detected|identified|reported)|exclu|elimine|ecarte|infirme|ruled out|excluded|non retrouve|non\b(?! \w*(?:opere|teste|atteint|traite|explore|syndromique|progressi|severe|verba|parla|speaking|ambula|marchant|voyant|communic|walking|febrile|pulsatile|douloureu|sanglant|productive|hemorragique|compliquee?|equilibre|controle|significati|specifique|insulin|obstructi|dependant|suivie?|alcoolique|epileptique|habituel|ischemique|coronarien|infectieu))|negati|-\s*(?:\)|,|\/\/|$))/;
  var UNCERTAIN_RE = /\b(suspicion|suspecte?e?s?|possibles?|eventuel(?:le)?s?|doute|douteu(?:x|se)|recherche(?:r)?|risque|depistage|discute[re]?|a verifier|suspected|possible|possibly|probably|likely|questionable|query|concerns? (?:for|about)|rule out|to exclude|screening|risk (?:of|for))\b/;
  // "cannot be excluded", "ne peut être exclue"
  // "HTA : 0", "Fièvre : aucune"
  var NONE_AFTER_RE = /^\s*:\s*(?:0(?![\d.,/])|aucune?s?\b|neant|nil\b|none\b)\s*(?=$|[,)])/;
  var NOT_EXCLUDED_RE = /^[^,:]{0,30}?\b(?:(?:cannot|can not|could not|not) (?:yet )?(?:be |been )?(?:entirely |completely )?(?:excluded|ruled out|confirmed)|ne peu(?:t|vent) (?:pas )?etre (?:exclue?s?|eliminee?s?|ecartee?s?)|(?:n est|ne sont) pas (?:exclue?s?|eliminee?s?))\b/;
  var UNCERTAIN_POST_RE = /^[^,:]{0,30}?\b(?:est|reste|semble|parait|a|sont)? ?(?:possibles?|suspecte?e?s?|douteux|douteuse|(?:a )?(?:confirmer|eliminer|verifier|rechercher|discuter))\b/;
  var REL = '(?:arriere )?(?:grand(?:s|e)? )?(?:meres?|peres?|freres?|soeurs?|tantes?|oncles?|cousine?s?|neveux?|nieces?|demi (?:frere|soeur)s?|jumeau|jumelle|(?:great )?(?:grand)?(?:mothers?|fathers?|parents)|mom|mum|dad|mamans?|papas?|(?:half )?(?:brothers?|sisters?)|siblings?|nephews?|nieces?|aunts?|uncles?|cousins?)';
  var REL_RE = new RegExp('\\b(?:' + REL + '|(?:son|sa|ses|leur|his|her) (?:fils|filles?|son|daughter)|(?:atcd|antecedents?) (?:familiaux|familial|maternels?|paternels?)|family history|famille|(?:epouse|epoux|mari|femme|conjointe?|compagne|compagnon) (?:est |qui est )?(?:atteinte?|malade|porteuse?|souffra\\w*|decedee?))\\b', 'g');
  var PATIENT_RE = /\b(?:(?:le|la|l|ce|cette|the|this) (?:patiente?|enfant|nourrisson|bebe|garcon|fillette|child|proband|boy|girl|baby|infant|man|woman|lady|gentleman)|proband|propositus|cas index|elle|il|he|she|il\/elle|chez (?:lui|elle)|examen|examination)\b/g;
  var REL_AFTER_RE = new RegExp('^[^,:]{0,40}?\\b(?:(?:chez|de|du|in) (?:la |le |l |les |sa |son |ses |une? |the |his |her |a )?(?:maternal |paternal )?' + REL + '|maternel(?:le)?s?|paternel(?:le)?s?|(?:maternal|paternal) (?:side|family)|familial(?:e|es)?)\\b');
  var PATIENT_AFTER_RE = /^[^,:]{0,20}?\bchez (?:le|la|l|ce|cette) ?(?:patiente?|enfant|nourrisson|garcon|fillette|cas index)\b/;

  // same length as the source: positions are kept
  function flat(str) {
    return String(str).replace(/[\s\S]/g, function (ch) {
      var c = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (ch === 'œ' || ch === 'Œ') return 'e';   // "soeur" is restored below
      return c.length === 1 ? (/[a-z0-9,:()<>+=/-]/.test(c) ? c : ' ') : ' ';
    });
  }
  function words(str) {   // one space between words, "sœur" / "soeur" alike, hyphens as spaces
    return flat(str.replace(/œ/g, 'oe').replace(/Œ/g, 'OE')).replace(/([a-z])-(?=[a-z])/g, '$1 ').replace(/\s+/g, ' ');
  }

  // "." ends a clause, not the one of "-2.5 DS" nor "M. X"
  function splitIntoClauses(text) {
    var clauses = [], re = /(?:[^.;!?\n\r]|\.(?=\d)|\.(?= [a-zà-ÿ]))+/g, m;   // "lèvre sup. fine": a capital starts a sentence
    while ((m = re.exec(text)) !== null) clauses.push({ text: m[0], start: m.index, end: m.index + m[0].length });
    return clauses;
  }

  function tokenizeClauseWithOffsets(clauseText, baseOffset) {
    var tokens = [], re = /[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ0-9<>+]+/g, m;   // "labio-palatine", "café-au-lait": separate words
    while ((m = re.exec(clauseText)) !== null) {
      var norm = normalizeText(m[0]);
      if (!norm) continue;
      tokens.push({ raw: m[0], norm: norm, stem: stemToken(norm), isStop: STOP_WORDS.has(norm),
        start: baseOffset + m.index, end: baseOffset + m.index + m[0].length });
    }
    return tokens;
  }

  // (flat() writes "cœur" as "ceur")
  var HEART_RE = /\b(heart|cardiac|echocardiogra\w*|ventric\w*|cardiaques?|ceur)\b/;
  var COPULA = new Set(['is', 'are', 'was', 'were', 'looks', 'look', 'appears', 'appear', 'est', 'sont', 'etait', 'etaient', 'semble', 'semblent', 'parait', 'paraissent']);
  // qualifiers that are also the sign itself: "la bouche est grande"
  var SIZE = new Set(['petit', 'petite', 'petits', 'petites', 'grand', 'grande', 'grands', 'grandes', 'gros', 'grosse', 'grosses']);
  // 'present' | 'excluded', and whether the sentence leaves a doubt
  // words that tell what "ID" and "ASD" stand for
  var NEURODEV_RE = /\b(gdd|id|asd|adhd|autis\w*|developmental|delay\w*|speech|language|behaviou?r\w*|learning|social|disability|neurodevelopmental|regression|epilepsy|seizures?|hypotonia|microcephaly|dysmorphi\w*)\b/;
  function readNegation(before, after) {
    if (NOT_EXCLUDED_RE.test(after)) return { status: 'present', uncertain: true };
    if (NEG_POST_RE.test(after) || NONE_AFTER_RE.test(after)) return { status: 'excluded', uncertain: false };
    var parts = before.split(NEG_BREAK_RE), seg = parts[parts.length - 1];
    var m = NEG_RE.exec(seg);
    if (!m) return { status: 'present', uncertain: false };
    // "pas de scoliose, de souffle ni d'épilepsie": the negation goes on. "pas de scoliose,
    // hypotonie": a list or a new sign, the text does not say
    var pieces = seg.slice(m.index).split(/[,:]/).slice(1), open = true, ended = false;
    pieces.forEach(function (p) {
      if (/^\s*(?:normal|normaux)/.test(p) || /\b(?:normale?s?|normaux)\s*$/.test(p)) ended = true;   // "no hernia, normal palate, flat feet"
      if (/^\s*(de|d|des|du|ni|ou|aucune?|pas|sans|non|or|nor|no)\b/.test(p) || NEG_RE.test(p)) open = true; else open = false;
    });
    // "no nystagmus, dysarthria or ataxia": in English the "or" closes the list, all of it is denied
    if (!open && !ended && /^(?:no|not|without|denies|denied|never)$/.test(m[0]) && pieces.every(function (p) { return p.trim().split(' ').length <= 5 && !/\b(?:he|she|has|had|is|was)\b/.test(p); }) &&
        (/\b(?:or|nor)\b/.test(pieces[pieces.length - 1]) || /^(?:,? ?[a-z -]{0,60}?)(?: |,)(?:or|nor) /.test(after))) open = true;
    if (ended && !open) return { status: 'present', uncertain: false };
    return open ? { status: 'excluded', uncertain: false } : { status: 'present', uncertain: true };
  }

  // "la famille rapporte des troubles du sommeil": the one who tells
  var TELLS_RE = /^(?: (?:nous|qui|ne|n|lui|le|la|l|a|ont|avait|\w+ment))* (?:rapport|signal|decri|constat|not[ea]|observ|indiqu|expliqu|evoqu|mention|remarqu|s inquiet|retrouv|trouv|report|describ|notic|says|said|noted|observ|mention)\w*/;
  var SELF_RE = /^[^,:]{0,40}?\b(?:qu(?:e|')? ?(?:elle|il) (?:meme|a|avait)|(?:avoir|souffrir|presenter)|(?:chez|pour) (?:elle|lui) meme)\b/;
  // is the sign that of a relative? `head`: relative named at the head of the line ("Mère : …")
  function readRelative(before, after, head) {
    if (PATIENT_AFTER_RE.test(after)) return false;
    if (REL_AFTER_RE.test(after)) return true;
    var last = function (re) { var m, i = -1; re.lastIndex = 0; while ((m = re.exec(before)) !== null) if (re !== REL_RE || !tells(m)) i = m.index; return i; };
    var tells = function (m) { var rest = before.slice(m.index + m[0].length), t = TELLS_RE.exec(rest); return !!t && !SELF_RE.test(rest.slice(t[0].length)); };
    var rel = last(REL_RE), pat = last(PATIENT_RE);
    if (rel < 0 && pat < 0) return head;
    // "Sa mère rapporte qu'il présente…": the last one named
    return rel > pat;
  }

  var HEAD_RE = new RegExp('^[\\s>*+(-]*(?:(?:sa|son|la|le|une?) )?(?:' + REL + '|(?:atcd|antecedents?) (?:familiaux|maternels|paternels)|famille)\\b[^:,]{0,25}:');
  function relativeAtHead(text, clause) { return HEAD_RE.test(words(text.slice(text.lastIndexOf('\n', clause.start) + 1, clause.end))); }

  // "Doliprane si fièvre ou douleurs", "reconsulter en cas de saignements": not said of the patient
  var IF_RE = /(?:^|[^a-z])(?:(meme |comme )?si|en cas (?:de|d)|if|in case of|a la recherche (?:de|d|du|des)) (?!(?:besoin|le |la |l |les |il |elle |on |the |he |she |it ))((?:(?!\b(?:avec|presente|retrouve|objective|mais|et (?:une|un|des)|but|with|has|had)\b)[^:]){0,60})$/;
  function onlyIf(before) { var m = IF_RE.exec(before); return !!m && !m[1]; }

  // present or excluded, of the patient or of a relative, sure or not: written on `f` ({start, end, check});
  // `found`: the signs of the clause
  function setContext(text, clause, head, f, found) {
    var before = words(text.slice(clause.start, f.start)), after = words(text.slice(f.end, clause.end));
    // "corps calleux non vu, hypotonie": the "non" belongs to the first sign
    var masked = text.slice(clause.start, f.start);
    found.forEach(function (o) {
      if (o !== f && o.start >= clause.start && o.end <= f.start) masked = masked.slice(0, o.start - clause.start) + 'x'.repeat(o.end - o.start) + masked.slice(o.end - clause.start);
    });
    var neg = readNegation(words(masked), after);
    f.status = neg.status;
    f.isRelative = readRelative(before, after, head);
    // "facteurs de risque : pas de prématurité": what is denied is sure
    var lastPart = before.split(',').pop(), doubt = UNCERTAIN_RE.exec(lastPart);
    if (doubt && neg.status === 'excluded' && NEG_RE.test(lastPart.slice(doubt.index + doubt[0].length))) doubt = null;
    f.uncertain = neg.uncertain || !!doubt || (UNCERTAIN_POST_RE.test(after) && !(neg.status === 'excluded' && /^[^,:]{0,30}?suspect/.test(after))) ||
      /\b(?:risques?|complications?)\b[^()]*\([^()]*$/.test(before) ||   // "les risques (infection, phlébite, hématome)"
      NOT_EXCLUDED_RE.test(after) || f.check || text[f.start - 1] === '?' || /^\s*\(?\?/.test(text.slice(f.end, f.end + 3));
    return f;
  }

  // the same for a passage found by other means (js/hpo-suggest.js): {status, isRelative, uncertain}
  function readContext(text, start, end, spans) {
    var clause = splitIntoClauses(text).find(function (c) { return start >= c.start && start < c.end; }) || { start: start, end: end };
    var f = setContext(text, clause, relativeAtHead(text, clause), { start: start, end: end }, spans || []);
    return { status: f.status, isRelative: f.isRelative, uncertain: !!f.uncertain, onlyIf: onlyIf(words(text.slice(clause.start, start))) };
  }

  // the same in English: "OFC -3 SD", "height below the 3rd centile", "2.5 SD below the mean", "walked at 24 months"
  var EN_ROW = { head: ['0000252', '0000256'], height: ['0004322', '0000098'], weight: ['0004325', '0004324'], birth: ['0001518', '0001520'] };
  var EN_WHAT = '\\b(ofc|hc|head circumference|height|ht|length|stature|birth weight|bw|weight|wt)\\b';
  function enRow(w) { return EN_ROW[/^(ofc|hc|head)/.test(w) ? 'head' : /^(birth|bw)/.test(w) ? 'birth' : /^w/.test(w) ? 'weight' : 'height']; }
  function englishMeasures(txt, add) {
    var re, m;
    re = new RegExp(EN_WHAT + '([^,()<>+0-9-]{0,25}?(?:\\d+(?:\\.\\d+)? ?(?:cm|mm|kg|g|m|in|lb)\\b)?)\\s*\\(?\\s*[<>]?\\s*([+-]?)\\s*(\\d+(?:\\.\\d+)?)\\s*(?:sds?|standard deviations?)\\b(?: scores?)?\\s*(below|above|under|over)?', 'g');
    while ((m = re.exec(txt)) !== null) {
      var low = m[3] === '-' || /^(below|under)$/.test(m[5] || ''), high = m[3] === '+' || /^(above|over)$/.test(m[5] || '');
      if (parseFloat(m[4]) >= 2 && (low || high)) add(enRow(m[1])[low ? 0 : 1], m);
    }
    re = new RegExp(EN_WHAT + '([^,()<>+0-9-]{0,30}?(?:\\d+(?:\\.\\d+)? ?(?:cm|mm|kg|g|m|in|lb)\\b)?)[\\s,]*\\(?\\s*([<>]?|(?:below|under|above|over|on|at)(?: the)?)\\s*(\\d{1,2}(?:\\.\\d)?)\\s*(?:st|nd|rd|th)?\\s*(?:per)?centile', 'g');
    while ((m = re.exec(txt)) !== null) {
      var pct = parseFloat(m[4]), under = /^(?:<|below|under)/.test(m[3]) || /\b(below|under|less than)\b/.test(m[2]), over = /^(?:>|above|over)/.test(m[3]) || /\b(above|over|greater than|more than)\b/.test(m[2]);
      if (under ? pct <= 3 : !over && pct < 3) add(enRow(m[1])[0], m);
      else if (over ? pct >= 97 : !under && pct > 97) add(enRow(m[1])[1], m);
    }
    // "walked at 24 months", "did not walk until 2 years", "sat at 11 months", "first words at 3 years"
    // ("not" is read with the verb: it does not exclude the delay)
    re = /\b(?:(?:(?:did|was|could) )?not )?(walk(?:ed|ing)?|sat|sitting|sit|first words?|(?:first )?(?:sentences|phrases))\b([^,:0-9]{0,30}?)\s*:?\s*(\d+(?:\.\d+)?)[ -]?(months?|mos?|mo|m|years?|yrs?|y)\b/g;
    while ((m = re.exec(txt)) !== null) {
      if (/\b(since|for|ago|before|after|with|on|difficult\w*|problems?|lost|stopped|stopping|from|aids?|frame|by)\b/.test(m[2]) || /\b(difficult\w*|loss|lost|stopped|problems?|trouble|unable to|sleep)\b[^,:]{0,14}$/.test(txt.slice(0, m.index))) continue;
      if (/\buntil\b/.test(m[2]) && !/\bnot /.test(m[0])) continue;
      var months = parseFloat(m[3]) * (/^y/.test(m[4]) ? 12 : 1);
      if (/^walk/.test(m[1])) { if (months > 18) add('0031936', m); }
      else if (/^s[ai]t/.test(m[1])) { if (months > 9) add('0025336', m); }
      else if (/word/.test(m[1]) ? months >= 24 : months > 36) add('0000750', m);
    }
    // "Tall, slim 16-year-old", "she is tall", "short for her age"
    re = /(?:^\s*|\b(?:is|was|very|unusually|a)\s+)(tall|short)(?=\s*(?:$|, (?:slim|slender|thin)|(?:and|slim|slender|thin)\b|for (?:his|her|their) age))/g;
    while ((m = re.exec(txt)) !== null) if (m[1] === 'tall' || /^ for/.test(txt.slice(m.index + m[0].length))) add(m[1] === 'tall' ? '0000098' : '0004322', m);
  }

  // "PC < -2 DS", "taille à -2,5 DS", "poids : +3 DS"
  var MEASURES = [[/^(pc|perim)/, '0000252', '0000256'], [/^t/, '0004322', '0000098'], [/^p/, '0004325', '0004324']];
  function measuresOf(clause) {
    var out = [], m, re;
    var txt = flat(clause.text.replace(/[−–]/g, '-').replace(/(\d)\.(?=\d)/g, '$1,')).replace(/(\d),(\d)/g, '$1.$2');
    var num = function (x) { return parseFloat(String(x).replace(/[, ]/, '.')); };
    var add = function (code, check) { out.push({ code: code, check: !!check, start: clause.start + m.index, end: clause.start + m.index + m[0].length }); };
    var rowOf = function (w) { return MEASURES.find(function (x) { return x[0].test(w); }); };

    var add0 = function (code, match) { m = match; add(code); };
    re = /\b(pc|perimetre cranien|perim cranien|taille|poids|pn|[tp](?= ?:? ?[+-]))\b((?:[^,()<>+0-9-]{0,30}, (?:actuellement|maintenant|puis|desormais))?[^,()<>+0-9-]{0,20}?(?:\d+(?:\.\d+)? ?(?:cm|mm|kg|g|m)\b)?)\s*\(?\s*([<>]?)\s*=?\s*([+-]?)\s*(\d+(?:[., ]\d+)?)\s*(?:ds|sd|derivations? standards?)\b/g;
    while ((m = re.exec(txt)) !== null) {
      var v = num(m[5]), neg = m[4] === '-';
      if (!m[4] || v < 2 || (m[3] === '>' && neg) || (m[3] === '<' && !neg)) continue;
      if (neg && (m[1] === 'pn' || (m[1] === 'poids' && /naissance/.test(m[2])))) add('0001518');   // small for gestational age
      else add(rowOf(m[1])[neg ? 1 : 2]);
    }
    // "poids de naissance 1600 g (< 3e percentile)", "PN 2100 g, 2e percentile"
    re = /\b(?:pn|poids (?:de|a la) naissance)\b[^,()<>0-9-]{0,12}?(?:\d+(?:\.\d+)? ?(?:kg|g)\b)?\s*[,(]?\s*(<|inferieur au|sous le|au)?\s*(\d{1,2})\s*(?:er|e|eme)?\s*(?:p\b|perc)/g;
    while ((m = re.exec(txt)) !== null) if (num(m[2]) < 3 || (num(m[2]) <= 3 && m[1] && m[1] !== 'au')) add('0001518');
    // "crise à 5 mois dans un contexte fébrile", "crises lors d'une poussée de fièvre"
    re = /\b(?:crises?|convulsions?|seizures?)\b((?! (?:de|du|des|d) )[^,:]{0,40}?)\b(?:contexte (?:febrile|de fievre|d hyperthermie)|(?:avec|lors d une|pendant une|en cas de) (?:poussee de )?(?:fievre|hyperthermie)|(?:with|during) (?:a )?(?:fever|febrile illness))\b/g;
    while ((m = re.exec(txt)) !== null) if (!/\b(migraine|colere|asthme|goutte|sans|pas|hors|without|no|not)\b/.test(m[1])) add('0002373');
    // the organ is named first: "kidney scan: small cysts on both sides"
    re = /\b(?:kidneys?|renal|reins?|renale?s?|renaux)\b(?:(?!\b(?:foie|liver|hepati\w*|ovari\w*|ovair\w*|plexus|pancrea\w*|cerebr\w*|brain|normal\w*|normaux|no|not|sans|pas|without)\b)[^,]){0,40}?\b(?:cysts?|kystes?)\b(?! (?:du|de la|de l|des|of the|in the)\b)/g;
    while ((m = re.exec(txt)) !== null) add('0000107');
    // "PC < 3e percentile", "biométrie au 2e percentile"
    re = /\b(pc|perimetre cranien|taille|poids|biometries?|epf|estimation (?:de|du) poids f(?:oe|e)tal)\b[^,()<>+0-9-]{0,25}?\(?\s*([<>]?)\s*(?:au )?(\d{1,2})\s*(?:er|e|eme)?\s*(?:p\b|perc)/g;
    while ((m = re.exec(txt)) !== null) {
      var pct = num(m[3]), low = m[2] === '<' ? pct <= 3 : !m[2] && pct < 3, high = m[2] === '>' ? pct >= 97 : !m[2] && pct > 97;
      if (/^(bio|epf|est)/.test(m[1])) { if (low) add('0001511'); }
      else if (low || high) add(rowOf(m[1])[low ? 1 : 2]);
    }

    // ages of acquisition: "marche acquise à 22 mois", "tenue assise à 11 mois", "premiers mots à 3 ans"
    re = /\b(marche|tenue assise|station assise|assis|premiers mots|(?:premieres )?phrases)\b([^,:0-9]{0,30}?)\s*:?\s*(\d+(?:\.\d+)?)\s*(mois|m|ans?)\b/g;
    while ((m = re.exec(txt)) !== null) {
      if (/(trouble|difficulte|perte|anomalie|regression|arret|perimetre)[^,:]{0,12}$/.test(txt.slice(0, m.index)) || /\b(depuis|pendant|il y a|avant|apres|fauteuil|perdue)\b/.test(m[2])) continue;
      var months = num(m[3]) * (/^an/.test(m[4]) ? 12 : 1);
      if (m[1] === 'marche' && months > 18) add('0031936');
      else if (/assis/.test(m[1]) && months > 9) add('0025336');
      else if (m[1] === 'premiers mots' ? months >= 24 : /phrases/.test(m[1]) && months > 36) add('0000750');
    }
    // "né à 35 SA", "naissance à 36+2 SA": before 37 weeks
    re = /\b(?:nee?s?|naissance|terme de naissance)\b(?: \(?(?:\w+ ){0,2}?)?(?: ?a| :| au terme de| au terme d)? ?(\d{2})(?: ?\+ ?\d)? ?(?:sa|semaines?(?! (?:de vie|d age)))\b/g;
    while ((m = re.exec(txt)) !== null) if (num(m[1]) >= 22 && num(m[1]) < 37 && !/salle de $/.test(txt.slice(0, m.index))) add('0001622');
    englishMeasures(txt, add0);
    // prenatal: nuchal translucency from 3.5 mm, lateral ventricles from 10 mm
    re = /\b(clarte nucale|cn|nuque|nuchal translucency|nt|carrefours?|atriums?|atria|ventricules? later(?:al|aux)|lateral ventricles?|vl)\b[^,0-9]{0,40}?(\d+(?:\.\d+)?)\s*mm\b/g;
    while ((m = re.exec(txt)) !== null) {
      var nuchal = /^(clarte|cn|nuque|nuchal|nt)/.test(m[1]);
      if (num(m[2]) >= (nuchal ? 3.5 : 10)) add(nuchal ? '0010880' : '0002119');
    }
    re = /\b(cpk|ck|creatine kinase)\b[^;]{0,30}?\b(?:elevee?s?|augmentee?s?|elevated|raised|increased|high)\b/g;   // "CPK à 900 UI/L, élevées"
    while ((m = re.exec(txt)) !== null) if (!/\b(non|pas|ni|not|never|normal|without)\b/.test(m[0])) add('0003236');
    // an IQ is not a diagnosis: to check
    re = /\b(?:qi[a-z]{0,3}|[fsvp]{0,2}iq)\b[^,0-9]{0,25}?(\d{2,3})\b(?! ?(?:mois|ans|months?|years?))/g;
    while ((m = re.exec(txt)) !== null) {
      var q = num(m[1]);
      if (q < 85) add(q < 20 ? '0002187' : q < 35 ? '0010864' : q < 50 ? '0002342' : q < 70 ? '0001256' : '0006889', true);
    }
    return out.filter(function (x) { return _state.catalog.hpo[x.code]; });
  }

  var BOTH = [[/^\W*(?:\w+ )?anxio.?depressi/, '0000739'], [/^(?:phono.?photo|photo.?phono)phobie/, '0002183'], [/^deficits? sensitivo.?moteur/, '0003474']];
  var OBSTETRIC_RE = /\b(?:\d+ ?\+? ?\d* ?(?:sa|semaines?)|membranes?|liquide|amniotique|grossesse|terme|gbs|accouchement|travail|poche)\b/;
  // the report of a pregnant woman: how the child lies and how it was born are not signs of hers
  var MOTHER_RE = /\b(?:g ?\d+ ?p ?\d+|\d ?geste|primipare|multipare|nullipare|gyneco obst\w*|gyneco obstetricaux|grossesse actuelle|resume de la grossesse|suites? de couches?|compte rendu d accouchement|tocometrie)\b/;
  var OF_BIRTH = new Set(['0011410', '0030363', '0030364', '0030365', '0001623', '0010859', '0010860', '0010861']);
  var DEVELOPMENT_RE = /\b(?:developpement\w*|psychomot\w*|acquisitions?|autis\w*|langage|parole|stereotyp\w*|interactions? sociales?|comportement\w*|scolar\w*|hypotoni\w*|dysmorphi\w*|syndrome de down)\b/;
  // abbreviations and words that are a sign in one text and something else in another
  function otherSense(clean, near, said, code, start, end) {
    var before = flat(clean.slice(Math.max(0, start - 45), start)), after = flat(clean.slice(end, end + 45));
    if (/^gouttes?$/i.test(said)) return /^gouttes$/i.test(said) || /\d\s*$/.test(before) || /^\s*(?:\/|par |x|le |matin|soir|a goutte|epaisse|de |d )/.test(after);   // "2 gouttes/j"
    // "angioscanner des TSA": the arteries of the neck
    if (said === 'TSA') return /\b(?:angio\w*|doppler|edtsa|supra|carotid\w*|atherom\w*|willis|stenos\w*|occlusion|thrombo\w*|permeables?|aorte|crosse)\b/.test(near) || /(?:scanner|tdm|irm|echo\w*|cerebral\w*|polygone|imagerie)(?: (?:des|et|du|de|les|cerebral\w*|avec)|\s|\+|\/)*$/.test(before) ||
      (/\b(?:avc|angio\w*|edtsa|carotid\w*|sylvien\w*|aorte)\b/.test(flat(clean)) && !DEVELOPMENT_RE.test(flat(clean)));
    if (said === 'RPM') return /^\s*(?:\+|presents?|symetri|normaux)/.test(after) || /\b(?:debi\w*|miction\w*|urolog\w*|pupill\w*)\b/.test(near);   // pupil reflex, volume left after voiding
    if (said === 'DI') return /\b(?:du|au)\s+$/.test(before) || /^\s+[A-Z]{3,}/.test(clean.slice(end)) || /^\s*\(droit/.test(after);   // "droit interne", a tendon; "M. DI BELLO"
    if (/^premature/.test(flat(said))) return /\b(?:sortie|rupture|menace d.accouchement|travail|menopause|fermeture|mort|deces|arret|usure|puberte|contractions?)\s+$/.test(before);
    if (said === 'SGA') return /\b(?:angine|strepto\w*|tdr|amoxicilline|pharyng\w*)\b/.test(near);   // group A streptococcus
    if (code === '0001500') return /\b(?:col|dilat\w*|toucher|tv|ouvert)\b/.test(near);                 // "col ouvert à un doigt large"
    if (code === '0001371') return /\b(?:defense|abdom\w*|abdo)\b/.test(near);                         // "sans défense ni contracture"
    if (code === '0012115') return /\b(?:serolog\w*|vaccin\w*|depistage|antigenes?)\b/.test(flat(clean.slice(clean.lastIndexOf('\n', start) + 1, start))) || /^(?: ?(?:virales?|a|b|c|d|e|et|ou|\/|,))*\s*[:(]?\s*(?:ag ?\w* ?)?(?:negati|non |immuni|vaccin|-\s*(?:,|\/|\)|$))/.test(after);   // "sérologies VIH, hépatites B et C"
    // the complication, not said again as a disease: "rétinopathie diabétique", "pas de neuropathie diabétique"
    if (/^diabetique/.test(flat(said))) return /\b(?:\w+pathie|\w+cetose|pieds?|regime|coma|equilibre|mal perforant)(?: \w+)?\s*$/.test(before);
    if (/^febriles?$/.test(flat(said))) return /\bnon\s+$/.test(before) || /\b(?:crises?|convuls\w*|epilep\w*|etat de mal)\b/.test(near);   // "céphalées non fébriles", "crise dans un contexte fébrile"
    if (OF_BIRTH.has(code)) return MOTHER_RE.test(words(clean)) && !/\b(?:nee?|naissance)\b[^,:]*$/.test(before);
    if (said === 'PCA') return /\b(?:col|tv|doigts?|presentation|appliquee|ercf|rcf|tocometrie)\b/.test(near);     // "présentation céphalique appliquée"
    if (code === '0000819' && /^ gestationnels? ?:? ?(?:gaj|hgpo|0|non|neg)/.test(after.replace(/\s+/g, ' '))) return true;     // a heading
    if (code === '0012393') return noAllergy(clean, start, end);
    return false;
  }
  // "Allergies : aucune", "Antécédents médicaux, familiaux, allergies": a heading, nothing to record
  var NONE = '(?:aucune?s?|pas|sans|non|0|nc|neant|nulle?s?|ras|rien|none|nil|no|nkda|n ?\\/ ?a|unknown|not known|-+|\\/)(?![a-z0-9])';
  function noAllergy(clean, start, end) {
    var bol = clean.lastIndexOf('\n', start) + 1, eol = clean.indexOf('\n', end);
    if (eol < 0) eol = clean.length;
    var before = flat(clean.slice(bol, start)), after = flat(clean.slice(end, eol)).replace(/^\s*(?:connue?s?|medicamenteuse?s?|alimentaires?|known|\(s\))(?=[\s:]|$)/, '');
    if (new RegExp('^\\s*:?\\s*' + NONE).test(after)) return true;
    if (/(?:\bpas d ? ?|\baucune |\bsans |\bno (?:known |drug )*|\bni )$/.test(before)) return true;
    if (!/^\s*:?\s*$/.test(after)) return false;                    // something is written after
    if (/\b(?:antecedents?|atcd|chirurgicaux|familiaux|medicaux)\b/.test(before)) return true;
    if (/[a-z]/.test(before)) return false;
    var next = (/\n\s*([^\n]*\S)/.exec(clean.slice(eol)) || [])[1] || '';     // a heading alone on its line
    return !next || new RegExp('^\\W*' + NONE).test(flat(next)) || /^\W*(?:mode de vie|traitements?|antecedents?|histoire|habitus|vaccin\w*|toxiques?|familiaux|social)\b/.test(flat(next));
  }

  function extractHpoFromText(text, options) {
    if (!_state.index || !_state.catalog || !text) return { terms: [], diseases: [], spans: [], aside: [] };
    var lang = (options || {}).lang || 'fr';
    var source = String(text);
    // a word cut at the end of a line is read whole; the positions stay those of the text given
    var map = [], clean = '';
    var cutRe = /([a-zà-ÿœ])-[ \t]*\r?\n[ \t]*(?=[a-zà-ÿœ])/g, cm, from = 0;
    var take = function (a, b) { for (var x = a; x < b; x++) { clean += source[x]; map.push(x); } };
    while ((cm = cutRe.exec(source)) !== null) { take(from, cm.index + 1); from = cm.index + cm[0].length; }
    take(from, source.length);
    var at = function (i) { return map[i]; };

    var mentions = [], aside = [], foundDiseases = new Map(), m;   // aside: read, and not a sign here (js/hpo-suggest.js leaves them)
    var explicitHpoRe = /\b(NOT\s+)?HP[_:](\d{7})\b/gi;
    while ((m = explicitHpoRe.exec(clean)) !== null) {
      var eCode = toHpoCode(m[2]);
      if (eCode && _state.catalog.hpo[eCode])
        mentions.push({ code: eCode, status: m[1] ? 'excluded' : 'present', isRelative: false, uncertain: false, explicit: true, start: m.index, end: m.index + m[0].length });
    }
    var explicitOrphaRe = /\bORPHA(?:NET)?[_:]\s?(\d+)\b/gi;
    while ((m = explicitOrphaRe.exec(clean)) !== null) {
      var oTerm = getTerm('ORPHA:' + m[1], lang);
      if (oTerm) foundDiseases.set(oTerm.code, oTerm);
    }

    var trie = _state.index.getTrie();
    var icOf = function (code) { return (_state.catalog.hpo[code] && _state.catalog.hpo[code].ic) || 0; };

    splitIntoClauses(clean).forEach(function (clause) {
      var head = relativeAtHead(clean, clause);
      var found = measuresOf(clause);
      var tokens = tokenizeClauseWithOffsets(clause.text, clause.start).filter(function (t) { return !t.isStop; });
      // the longest expression read along `seq` (places in `tokens`)
      var read = function (seq) {
        var node = trie, best = null, skipped = 0, and = false;
        for (var n = 0; n < seq.length; n++) {
          var t = tokens[seq[n]];
          // the words of one sign are not separated by a comma
          if (n > 0 && seq[n] === seq[n - 1] + 1) {
            var gap = clean.slice(tokens[seq[n] - 1].end, t.start);
            if (/[,:()]/.test(gap)) break;
            and = and || /\s(?:et|ou|and|or)\s/i.test(gap);   // "atrophie corticale et cérébelleuse": two signs
          }
          if (!node[t.stem]) {
            if (n > 0 && skipped < 3 && isQualifier(t.norm)) { skipped++; continue; }
            break;
          }
          node = node[t.stem];
          if (!node.$hits) continue;
          var hits = node.$hits.filter(function (h) {
            return (!h.caps || t.raw === t.raw.toUpperCase()) && (!h.exact || h.exact === t.norm) && (!and || h.and) && (!h.lead || h.lead.test(clean.slice(0, tokens[seq[0]].start)));
          });
          if (hits.length) best = { last: n, hits: hits, words: n + 1 - skipped };
        }
        return best;
      };
      var range = function (a) { var r = []; for (var x = a; x < tokens.length && x < a + 14; x++) r.push(x); return r; };
      var keep = function (best, start, end) {
        var chosen = best.hits.slice().sort(function (a, b) { return b.weight - a.weight || a.full - b.full || icOf(b.code) - icOf(a.code); })[0];   // "interrupted aortic arch", not its type A
        // "des reins de grande taille" is not a tall stature
        if (/^(0004322|0000098)$/.test(chosen.code) && /\bde\s+$/i.test(clean.slice(0, start)) &&
          !/\b(enfant|patiente?|garcon|fille|fillette|homme|femme|monsieur|madame|sujet|est|etait|parents?|pere|mere|frere|s(?:oe|e)ur|famille)\s+de\s+$/.test(flat(clean.slice(Math.max(0, start - 40), start)))) return;
        var said = clean.slice(start, end), near = flat(clause.text), check = false;
        // "ID: 12345", "patient ID": a number, not an intellectual disability
        if (said === 'ID' && (/^\s*(?:[:#=]|no\b|number\b|\d)/i.test(clean.slice(end)) || /\b(?:patient|sample|family|hospital|study|record|lab|case|photo|hpo|user|login|unique|reference|gene|variant|this|the|your|an?)\s+$/i.test(clean.slice(0, start)))) return;
        // the first name Amelia
        if (said === 'Amelia' && !/(?:^|[.:;\n(-])\s*$/.test(clean.slice(0, start))) { aside.push({ start: start, end: end }); return; }
        // "it fits with", "fits the criteria": the verb, not a seizure
        if (/^fits$/i.test(said) && /^ (?:with|the|well|in|into|all|both|criteria|a|an|his|her|this|that|better|best)\b/i.test(clean.slice(end))) return;
        // "Echocardiogram: several rhabdomyomas"
        if (chosen.code === '0009730' && HEART_RE.test(near)) chosen = { code: '0009729' };
        // "ASD": the heart when the words around say so, else autism, to check when nothing says it
        if (said === 'ASD') {
          if (/\b(vsd|pda|pfo|secundum|primum|sinus venosus|heart|cardiac|echo\w*|murmur|repair\w*|clos(?:ed|ure)|shunt|tetralogy|tof|fallot|avsd|chd|coarctation)\b/.test(near)) chosen = { code: '0001631' };
          else check = !NEURODEV_RE.test(flat(clean).replace(/\basd\b/g, ''));
        }
        // "ID (mod)"
        var degree = said === 'ID' && /^\s*\(?\s*(mild|mod|sev|prof)[a-z]*\b/i.exec(clean.slice(end));
        if (degree) chosen = { code: { mild: '0001256', mod: '0002342', sev: '0010864', prof: '0002187' }[degree[1].toLowerCase()] };
        else if (said === 'ID') check = !NEURODEV_RE.test(flat(clean).replace(/\bid\b/g, ''));
        // "was not walking until 26 months": late, not unable
        if (chosen.code === '0002540' && found.some(function (o) { return o.code === '0031936' && o.start < end && o.end > start; })) return;
        if (chosen.code && otherSense(clean, near, said, chosen.code, start, end)) { aside.push({ start: start, end: end }); return; }
        if (said === 'RPM' && (OBSTETRIC_RE.test(near) || (OBSTETRIC_RE.test(flat(clean)) && !DEVELOPMENT_RE.test(flat(clean))))) chosen = { code: '0001788' };
        if (chosen.code) found.push({ code: chosen.code, start: start, end: end, check: check });   // no code: "PAS UN SIGNE"
        // one word for two signs: "syndrome anxio-dépressif", "sans phonophotophobie"
        var second = BOTH.find(function (x) { return x[0].test(flat(said)); });
        if (second) found.push({ code: second[1], start: start, end: end, check: check });
      };
      for (var i = 0; i < tokens.length; i++) {
        var seq = range(i), best = read(seq);
        if (!best) continue;
        var end = seq[best.last];
        keep(best, tokens[i].start, tokens[end].end);
        // the first words serve several times: "syndrome pyramidal et cérébelleux", "oreilles bas
        // implantées, décollées", "grandes oreilles décollées"
        for (var again = true; again;) {
          again = false;
          var nx = end + 1;
          while (nx < tokens.length && nx < end + 4 && (isQualifier(tokens[nx].norm) || tokens[nx].norm === 'ni')) nx++;
          if (nx >= tokens.length || /^(?:pas|sans|aucune?|absence)$/.test(tokens[nx].norm) || /[:()]/.test(clean.slice(tokens[end].end, tokens[nx].start))) break;   // "marche à petits pas, pas de chute"
          var link = /,|\s(?:et|ou|ni|and|or|nor)\s/i.test(clean.slice(tokens[end].end, tokens[nx].start));
          var alone = read(range(nx)), shared = null;
          for (var a = link ? i : i + 1; a <= end && !shared; a++) for (var p = end - a + 1; p >= 1 && !shared; p--) {
            var head2 = []; for (var h = a; h < a + p; h++) head2.push(h);
            var b2 = read(head2.concat(range(nx)));
            if (b2 && b2.last >= p) shared = { b: b2, end: nx + b2.last - p };
          }
          if (!shared || (alone && nx + alone.last >= shared.end)) break;
          // "retard de langage, marche à 13 mois": after a comma a word may start something else
          if (!/\s(?:et|ou|ni|and|or|nor)\s/i.test(clean.slice(tokens[end].end, tokens[nx].start)) && /^(?:retard|trouble|perte|absence|difficulte|delay|loss|poor|absent)/.test(tokens[i].norm)) break;
          if (/^\s*(?:est |sont )?(?:norma|correct|preserve|satisfaisant|bon|sans |(?:acquise? )?a \d)/.test(flat(clean.slice(tokens[shared.end].end, clause.end)))) break;   // "retard moteur, langage correct"
          keep(shared.b, tokens[nx].start, tokens[shared.end].end);
          end = shared.end; again = true;
        }
        i = end;
      }
      // "her chest is narrow", "la bouche est grande": the names of HPO have the adjective first ("narrow chest",
      // "grande bouche"). Only where nothing is read yet, and when every word serves
      tokens.forEach(function (cop, c) {
        if (!COPULA.has(cop.norm) || !c) return;
        for (var from = c + 1, more = true, n = 0; more && n < 3; n++) {
          while (from < tokens.length - 1 && from < c + 4 && isQualifier(tokens[from].norm) && !SIZE.has(tokens[from].norm)) from++;
          if (from >= tokens.length || /[,:()]/.test(clean.slice(cop.end, tokens[from].start))) return;
          var hit = null;
          for (var a = 2; a >= 1 && !hit; a--) for (var k = Math.min(3, c); k >= 1 && !hit; k--) {
            if (from + a > tokens.length) continue;
            var seq2 = [], x;
            for (x = from; x < from + a; x++) seq2.push(x);
            for (x = c - k; x < c; x++) seq2.push(x);
            if (/[,:()]/.test(clean.slice(tokens[c - k].start, tokens[from + a - 1].end))) continue;
            var b3 = read(seq2);
            if (b3 && b3.last === seq2.length - 1) hit = { best: b3, start: tokens[c - k].start, end: tokens[from + a - 1].end, words: a };
          }
          if (hit && !found.some(function (o) { return o.start < hit.end && o.end > hit.start && !o.turned; })) {
            var before = found.length;
            keep(hit.best, hit.start, hit.end);
            if (found.length > before) found[before].turned = true;
          }
          from += hit ? hit.words : 1;
          more = from < tokens.length && /\s(?:et|and)\s/i.test(clean.slice(tokens[from - 1].end, tokens[from].start));   // "soft and stretchy"
        }
      });

      found = found.filter(function (f) {
        if (f.code === '0002373' || !onlyIf(words(clean.slice(clause.start, f.start)))) return true;
        aside.push({ start: f.start, end: f.end });
        return false;
      });
      found.forEach(function (f) { setContext(clean, clause, head, f, found); });
      // the general sign goes when a more specific one is in the same clause, for the same person
      found.forEach(function (f) {
        var redundant = f.status === 'present' && found.some(function (o) {
          return o.code !== f.code && o.status === f.status && o.isRelative === f.isRelative &&
            _state.index.getAncestors(o.code).has(f.code) &&
            // "cardiopathie à type de CIA" is one sign; "syndrome pyramidal avec signe de Babinski" or
            // "synophrys, hypertrichose" are two
            (f.start < o.end ? !/\s(avec|et|with|and)\s/i.test(clean.slice(f.end, o.start)) : !/,|\s(avec|et|with|and)\s/i.test(clean.slice(o.end, f.start)));
        });
        if (!redundant) mentions.push(f);
      });
    });

    // one line per sign: what is said of the patient comes before what is said of a relative
    var byCode = new Map();
    mentions.forEach(function (x) { if (!byCode.has(x.code)) byCode.set(x.code, []); byCode.get(x.code).push(x); });
    var terms = [];
    byCode.forEach(function (list, code) {
      var own = list.filter(function (x) { return !x.isRelative; });
      var use = own.length ? own : list;
      var term = getTerm('HP:' + code, lang);
      if (!term) return;
      var ref = use.find(function (x) { return x.explicit; }) || use.find(function (x) { return !x.uncertain; }) || use[0];
      var conflict = use.some(function (x) { return x.status !== ref.status && !x.uncertain; });
      terms.push({
        id: term.id, code: code, label: term.label, labelEn: term.labelEn, untranslated: term.untranslated,
        status: ref.status, isRelative: ref.isRelative, conflict: conflict, uncertain: ref.uncertain || conflict,
        evidence: clean.slice(ref.start, ref.end), source: 'freetext',
      });
    });
    return {
      terms: terms,
      diseases: Array.from(foundDiseases.values()),
      aside: aside.map(function (x) { return { start: at(x.start), end: at(x.end - 1) + 1 }; }),
      spans: mentions.map(function (x) {
        return { start: at(x.start), end: at(x.end - 1) + 1, id: 'HP:' + x.code, status: x.status, isRelative: x.isRelative, uncertain: x.uncertain };
      }).sort(function (a, b) { return a.start - b.start; }),
    };
  }

  // ---------------- Individual Phenotype Model & Sync ----------------

  // a condition's name as written in the table or under the symbol, without the "(?)" of a suspected disease
  function shownName(name) { return String(name || '').replace(/\s*\(\?\)\s*$/, ''); }

  // The first two signs of someone without a disease are shown on the pedigree; the others stay in the record
  function defaultPin(phenotype) {
    return !phenotype.diseases.some(function (d) { return d.status !== 'excluded'; }) &&
      phenotype.hpo.filter(function (h) { return h.pin; }).length < 2;
  }

  // A sign added by hand or from the free text is pinned while a column Pathologie 1..3 is free: the conditions
  // that are not the record's (manual: cancers...), the diseases and the signs pinned already take one each.
  // The others go into the comment (commentWithHpo), so that every sign present is in the table.
  function hasFreeColumn(phenotype, manual) {
    var p = ensurePhenotype(phenotype);
    var used = (manual || []).length +
      p.diseases.filter(function (d) { return d.status !== 'excluded' && d.pin !== false; }).length +
      p.hpo.filter(function (h) { return h.status === 'present' && h.pin === true; }).length;
    return used < 3;
  }

  // The comment of the table with the record's signs not pinned: "suivie, Scoliose (HPO), Strabisme (HPO)".
  // Its "... (HPO)" are the record's: those of before (previous, or any) are taken out, those present and not
  // pinned now written at the end; the rest of the comment stays as it was written.
  function commentWithHpo(comment, phenotype, lang, previous) {
    var p = ensurePhenotype(phenotype), before = ensurePhenotype(previous);
    var isFr = lang !== 'en' && lang !== 'eng';
    var c = String(comment == null ? '' : comment);
    var esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var cut = function (pattern) {
      c = c.replace(new RegExp('(^|,)\\s*' + pattern + '\\s*(?=,|$)', 'g'), '$1');
    };
    // the names of the record first (one may hold a comma: "Petit nez court, triangulaire"), then any other
    p.hpo.concat(before.hpo).forEach(function (h) {
      [h.label, h.labelEn].filter(Boolean).forEach(function (l) { cut('(?:(?:pas de|no) )?' + esc(l) + ' \\(HPO\\)'); });
    });
    cut('[^,]*\\(HPO\\)');
    c = c.replace(/(?:\s*,)+\s*(?=,|$)/g, '').replace(/^\s*,\s*/, '').trim();
    var add = p.hpo.filter(function (h) { return h.status === 'present' && h.pin !== true; })
      .map(function (h) { return (isFr ? (h.label || h.labelEn) : (h.labelEn || h.label)) + ' (HPO)'; });
    return (c && add.length ? c + ', ' : c) + add.join(', ');
  }

  function ensurePhenotype(rawPhenotype, fallbackConditions) {
    var p = rawPhenotype && typeof rawPhenotype === 'object'
      ? {
          diseases: Array.isArray(rawPhenotype.diseases) ? rawPhenotype.diseases.map(function (d) { return Object.assign({}, d); }) : [],
          hpo: Array.isArray(rawPhenotype.hpo) ? rawPhenotype.hpo.map(function (h) { return Object.assign({}, h); }) : [],
        }
      : { diseases: [], hpo: [] };

    // Pinned here but removed since from the table or the drawing: kept in the record, no longer shown
    if (Array.isArray(fallbackConditions) && rawPhenotype) {
      var shown = new Set(fallbackConditions.map(function (c) { return normalizeText(shownName(typeof c === 'string' ? c : c && c.name)); }));
      var isShown = function (x) { return shown.has(normalizeText(shownName(x.label))) || shown.has(normalizeText(shownName(x.labelEn))); };
      p.diseases.forEach(function (d) { if (d.status !== 'excluded' && d.pin !== false && !isShown(d)) d.pin = false; });
      p.hpo.forEach(function (h) { if (h.pin && !isShown(h)) h.pin = false; });
      // the age typed in the table is the one that counts
      fallbackConditions.forEach(function (c) {
        if (!c || !c.name) return;
        var n = normalizeText(shownName(c.name));
        p.diseases.concat(p.hpo).forEach(function (x) {
          if (normalizeText(x.label) !== n && normalizeText(x.labelEn) !== n) return;
          if (c.age != null && c.age !== '') x.age = c.age; else delete x.age;
        });
      });
    }

    // Upgrade legacy plain-text HPO / Orphanet conditions if catalog is loaded
    if (_state.index && Array.isArray(fallbackConditions)) {
      var knownHpo = new Set(p.hpo.map(function (h) { return h.id; }));
      var knownDis = new Set(p.diseases.map(function (d) { return d.id; }));
      fallbackConditions.forEach(function (cond) {
        var name = typeof cond === 'string' ? cond : (cond && cond.name);
        if (!name) return;
        // already in the record under this name: a name shared by two terms ("Microcéphalie") does not add the other one
        var shown = normalizeText(shownName(name));
        if (p.hpo.concat(p.diseases).some(function (x) { return normalizeText(x.label) === shown || normalizeText(x.labelEn) === shown; })) return;
        var resolved = resolveByLabel(name);
        if (!resolved) return;
        if (resolved.kind === 'orpha' && !knownDis.has(resolved.id)) {
          knownDis.add(resolved.id);
          p.diseases.push({
            id: resolved.id,
            label: resolved.labelFr || resolved.label,
            labelEn: resolved.labelEn,
            status: /\(\?\)\s*$/.test(name) ? 'suspected' : 'confirmed',
            age: cond && cond.age != null && cond.age !== '' ? cond.age : undefined,
            pin: true,
          });
        } else if (resolved.kind === 'hpo' && !knownHpo.has(resolved.id)) {
          knownHpo.add(resolved.id);
          p.hpo.push({
            id: resolved.id,
            label: resolved.labelFr || resolved.label,
            labelEn: resolved.labelEn,
            status: 'present',
            age: cond && cond.age != null && cond.age !== '' ? cond.age : undefined,
            pin: true,
            term: resolved.term,
          });
        }
      });
    }
    return p;
  }

  // Compute the concise list of conditions to display on the pedigree drawing / Disease1..3 columns
  // `previous`: the phenotype before the edit. What it showed and the new one no longer has is removed.
  function buildPinnedConditions(phenotype, existingConditions, lang, previous) {
    var p = ensurePhenotype(phenotype);
    var isFr = lang !== 'en' && lang !== 'eng';
    var managedIds = new Set(), managedNames = new Set();
    [p, ensurePhenotype(previous)].forEach(function (ph) {
      ph.diseases.concat(ph.hpo).forEach(function (x) {
        managedIds.add(x.id);
        [x.label, x.labelEn].forEach(function (l) { if (l) managedNames.add(normalizeText(l)); });
      });
    });

    // Preserve non-HPO/non-Orphanet manual conditions (e.g. breast cancer, diabetes)
    var kept = (existingConditions || []).filter(function (c) {
      if (!c || !c.name) return false;
      if (c.code && managedIds.has(c.code)) return false;
      if (managedNames.has(normalizeText(shownName(c.name)))) return false;
      var res = resolveByLabel(c.name);
      if (res && managedIds.has(res.id)) return false;
      return true;
    });

    var activeDiseases = p.diseases.filter(function (d) {
      return d.status !== 'excluded' && d.pin !== false;
    });
    activeDiseases.forEach(function (d) {
      var lbl = isFr ? (d.label || d.labelEn) : (d.labelEn || d.label);
      if (d.status === 'suspected') lbl += ' (?)';
      var entry = { name: lbl, code: d.id };
      if (d.age !== undefined && d.age !== '') entry.age = d.age;
      kept.push(entry);
    });

    var pinnedHpo = p.hpo.filter(function (h) {
      return h.status === 'present' && h.pin === true;
    });
    pinnedHpo.forEach(function (h) {
      var lbl = isFr ? (h.label || h.labelEn) : (h.labelEn || h.label);
      var entry = { name: lbl, code: h.id };
      if (h.age !== undefined && h.age !== '') entry.age = h.age;
      kept.push(entry);
    });

    return kept;
  }

  // ---------------- Clinical Exports (Clipboard, Phenopackets v2, TSV) ----------------

  function formatPrescriptionHpo(phenotype, options) {
    var p = ensurePhenotype(phenotype);
    var opts = options || {};
    var sep = opts.separator || '; ';
    var present = p.hpo.filter(function (h) { return h.status === 'present'; }).map(function (h) { return h.id; });
    if (!opts.includeExcluded) return present.join(sep);
    var excluded = p.hpo.filter(function (h) { return h.status === 'excluded'; }).map(function (h) { return 'NOT ' + h.id; });
    return present.concat(excluded).join(sep);
  }

  function formatClinicalSummary(person, lang) {
    var isFr = lang !== 'en' && lang !== 'eng';
    var p = ensurePhenotype(person && person.phenotype, person && person.conditions);
    var name = (person && (person.civil_name || person.display_name || person.Name || person.name)) || (isFr ? 'Consultant(e)' : 'Consultand');
    var lines = [];

    var activeDis = p.diseases.filter(function (d) { return d.status !== 'excluded'; });
    var exclDis = p.diseases.filter(function (d) { return d.status === 'excluded'; });
    var presHpo = p.hpo.filter(function (h) { return h.status === 'present'; });
    var exclHpo = p.hpo.filter(function (h) { return h.status === 'excluded'; });

    lines.push((isFr ? 'Phénotype structuré — ' : 'Structured phenotype — ') + name);

    if (activeDis.length) {
      var dStr = activeDis.map(function (d) {
        var lbl = isFr ? (d.label || d.labelEn) : (d.labelEn || d.label);
        var st = d.status === 'suspected' ? (isFr ? 'suspecté' : 'suspected') : (isFr ? 'confirmé' : 'confirmed');
        return lbl + ' [' + d.id + ', ' + st + ']';
      }).join(' ; ');
      lines.push((isFr ? 'Diagnostic / Hypothèse : ' : 'Diagnosis / Hypothesis: ') + dStr);
    }

    if (presHpo.length) {
      var hStr = presHpo.map(function (h) {
        var lbl = isFr ? (h.label || h.labelEn) : (h.labelEn || h.label);
        return lbl + ' [' + h.id + ']';
      }).join(', ');
      lines.push((isFr ? 'Signes présents (' + presHpo.length + ') : ' : 'Present features (' + presHpo.length + '): ') + hStr);
    }

    if (exclHpo.length || exclDis.length) {
      var eStr = exclDis.map(function (d) {
        return (isFr ? (d.label || d.labelEn) : (d.labelEn || d.label)) + ' [' + d.id + ']';
      }).concat(exclHpo.map(function (h) {
        return (isFr ? (h.label || h.labelEn) : (h.labelEn || h.label)) + ' [' + h.id + ']';
      })).join(', ');
      lines.push((isFr ? 'Signes / Diagnostics exclus : ' : 'Excluded features / diagnoses: ') + eStr);
    }

    return lines.join('\n');
  }

  // the diseases of the table with an ICD-10 code of their own (js/icd10.js): [{code, en, age}]
  function codedConditions(ind) {
    if (!Array.isArray(ind.conditions) || typeof root.icd10CodeOf !== 'function') return [];
    var out = [];
    ind.conditions.forEach(function (c) {
      var name = typeof c === 'string' ? c : c && c.name, icd = name && root.icd10CodeOf(name);
      // the same disease twice ("56, 62"): two diagnoses
      if (icd) String(c.age == null ? '' : c.age).split(',').forEach(function (a) { out.push({ code: icd.code, en: icd.en, age: a.trim() }); });
    });
    return out;
  }

  // GA4GH Phenopacket v2 JSON builder (individual or full family)
  function buildPhenopacket(subject, familyIndividuals) {
    var mapSex = function (s) {
      if (s === 'M') return 'MALE';
      if (s === 'F') return 'FEMALE';
      return 'UNKNOWN_SEX';
    };

    // the onset: an age, or the year of the diagnosis when the year of birth is not known ("2012" is not 2012 years old)
    var onsetOf = function (value) {
      var text = String(value === undefined || value === null ? '' : value), year = /^\s*((?:18[5-9]|19\d|20\d)\d)\s*$/.exec(text), age = parseInt(text, 10);
      if (year) return { interval: { start: year[1] + '-01-01T00:00:00Z', end: year[1] + '-12-31T23:59:59Z' } };
      return isNaN(age) ? null : { age: { iso8601duration: 'P' + age + 'Y' } };
    };
    var buildOne = function (ind) {
      var id = String(ind.IndivID || ind.name || 'proband');
      var p = ensurePhenotype(ind.phenotype, ind.conditions);
      var ageVal = parseInt(ind.Age != null && ind.Age !== '' ? ind.Age : ind.age, 10);
      var deceased = String(ind.Deceased || ind.status) === '1';

      var subj = {
        id: id,
        sex: mapSex(ind.Sex || ind.sex),
        // alive: the person seen, and someone whose age of today is given; nothing said of a great-grandfather is not "alive"
        vitalStatus: { status: deceased ? 'DECEASED' : ind.proband === true || ind.consultand === true || (!isNaN(ageVal) && ind.Deceased !== undefined) ? 'ALIVE' : 'UNKNOWN_STATUS' },
      };
      if (!isNaN(ageVal) && ageVal >= 0) {
        subj.timeAtLastEncounter = { age: { iso8601duration: 'P' + ageVal + 'Y' } };
      }

      var features = p.hpo.map(function (h) {
        var feat = {
          type: { id: h.id, label: h.term || h.labelEn || h.label },
        };
        if (h.status === 'excluded') feat.excluded = true;
        if (h.onset && /^HP:\d{7}$/.test(h.onset)) {
          var onsetTerm = getTerm(h.onset, 'en');
          feat.onset = { ontologyClass: { id: h.onset, label: (onsetTerm && onsetTerm.labelEn) || h.onset } };
        }
        if (!feat.onset && onsetOf(h.age)) feat.onset = onsetOf(h.age);
        return feat;
      });

      // a suspected disease is not a diagnosis: it goes in the interpretations, in progress
      var suspected = p.diseases.filter(function (d) { return d.status === 'suspected'; });
      var diseases = p.diseases.filter(function (d) { return d.status !== 'suspected'; }).map(function (d) {
        var dis = {
          term: { id: d.id, label: d.labelEn || d.label },
        };
        if (d.status === 'excluded') dis.excluded = true;
        if (onsetOf(d.age)) dis.onset = onsetOf(d.age);
        return dis;
      });

      // the diseases of the table that are neither HPO signs nor Orphanet diseases (the cancers of the Onco mode):
      // with their ICD-10 code (js/icd10.js). One without a code has no place in a phenopacket: a term is a code.
      var coded = codedConditions(ind);
      coded.forEach(function (c) {
        var dis = { term: { id: 'ICD10:' + c.code, label: c.en } };
        if (onsetOf(c.age)) dis.onset = onsetOf(c.age);
        diseases.push(dis);
      });

      var packet = {
        id: 'phenopacket-' + id,
        subject: subj,
        phenotypicFeatures: features,
        diseases: diseases,
        metaData: {
          created: new Date().toISOString(),
          createdBy: 'GeneTree' + (root.GT_VERSION ? ' ' + root.GT_VERSION.number : ''),
          phenopacketSchemaVersion: '2.0',
          resources: [
            {
              id: 'hp',
              name: 'human phenotype ontology',
              url: 'http://purl.obolibrary.org/obo/hp.owl',
              version: (_state.catalog && _state.catalog.version) || 'unknown',
              namespacePrefix: 'HP',
              iriPrefix: 'http://purl.obolibrary.org/obo/HP_',
            },
            {
              id: 'ordo',
              name: 'Orphanet Rare Disease Ontology',
              url: 'http://www.orpha.net/ORDO/',
              version: (_state.catalog && _state.catalog.generatedAt) || 'unknown',   // Orphadata, downloaded that day
              namespacePrefix: 'ORPHA',
              iriPrefix: 'http://www.orpha.net/ORDO/Orphanet_',
            },
          ],
        },
      };
      if (coded.length) packet.metaData.resources.push({
        id: 'icd10',
        name: 'International Statistical Classification of Diseases and Related Health Problems 10th Revision',
        url: 'https://icd.who.int/browse10/2019/en',
        version: '2019',
        namespacePrefix: 'ICD10',
        iriPrefix: 'https://icd.who.int/browse10/2019/en#/',
      });
      if (suspected.length) packet.interpretations = suspected.map(function (d, n) {
        return { id: 'hypothesis-' + (n + 1), progressStatus: 'IN_PROGRESS',
          diagnosis: { disease: { id: d.id, label: d.labelEn || d.label } } };
      });
      // the variants found (js/gene-tests.js). A diagnosis needs a disease: none is chosen here, since nobody said
      // which one the variant explains
      var variants = root.gtTests ? root.gtTests.genomic(ind, id) : [];
      if (variants.length) {
        packet.interpretations = (packet.interpretations || []).concat({ id: 'variants-' + id, progressStatus: 'UNKNOWN_PROGRESS',
          diagnosis: { disease: { id: 'NCIT:C2991', label: 'Disease or Disorder' }, genomicInterpretations: variants } });
        packet.metaData.resources.push(
          { id: 'hgnc.symbol', name: 'HGNC gene symbols', url: 'https://www.genenames.org/', version: 'unspecified', namespacePrefix: 'hgnc.symbol',
            iriPrefix: 'https://identifiers.org/hgnc.symbol:' },
          { id: 'ncit', name: 'NCI Thesaurus', url: 'http://purl.obolibrary.org/obo/ncit.owl', version: 'unspecified', namespacePrefix: 'NCIT',
            iriPrefix: 'http://purl.obolibrary.org/obo/NCIT_' });
        if (variants.some(function (v) { return v.variantInterpretation.variationDescriptor.allelicState; })) packet.metaData.resources.push(
          { id: 'geno', name: 'Genotype Ontology', url: 'http://purl.obolibrary.org/obo/geno.owl', version: 'unspecified', namespacePrefix: 'GENO',
            iriPrefix: 'http://purl.obolibrary.org/obo/GENO_' });
      }
      return packet;
    };

    if (!Array.isArray(familyIndividuals) || familyIndividuals.length <= 1) {
      return buildOne(subject);
    }

    var proband = subject || familyIndividuals.find(function (x) { return x.proband; }) || familyIndividuals[0];
    var probandId = String(proband.IndivID || proband.name);
    var withFamily = familyIndividuals.filter(function (ind) { return ind.FamID || ind.famid; })[0] || {}, familyId = String(proband.FamID || proband.famid || withFamily.FamID || withFamily.famid || 'FAM1');
    var pedPersons = familyIndividuals.map(function (ind) {
      var id = String(ind.IndivID || ind.name);
      var fId = String(ind.FathID || ind.father || '0');
      var mId = String(ind.MothID || ind.mother || '0');
      if (ind.adopted_in || /^adopt/i.test(String(ind.Option || '').trim())) fId = mId = '0';   // the genetic parents, not known
      var p = ensurePhenotype(ind.phenotype, ind.conditions);
      var hasActive = p.hpo.some(function (h) { return h.status === 'present'; }) ||
        p.diseases.some(function (d) { return d.status !== 'excluded'; }) || codedConditions(ind).length > 0;
      return {
        familyId: familyId,
        individualId: id,
        paternalId: fId === 'undefined' || !fId ? '0' : fId,
        maternalId: mId === 'undefined' || !mId ? '0' : mId,
        sex: mapSex(ind.Sex || ind.sex),
        affectedStatus: hasActive ? 'AFFECTED' : root.family && root.family.saidHealthy && root.family.saidHealthy(ind) ? 'UNAFFECTED' : 'MISSING',   // nothing recorded does not mean healthy
      };
    });

    var relativesPackets = familyIndividuals
      .filter(function (ind) { return String(ind.IndivID || ind.name) !== probandId; })
      .map(buildOne);

    // the resources of the family: those of everyone in it (a cancer of a relative is in ICD-10, the index case may have none)
    var probandPacket = buildOne(proband), resources = [], seen = {};
    [probandPacket].concat(relativesPackets).forEach(function (packet) {
      packet.metaData.resources.forEach(function (r) { if (!seen[r.id]) { seen[r.id] = true; resources.push(r); } });
    });

    return {
      id: 'family-' + (proband.FamID || proband.famid || '1'),
      proband: probandPacket,
      relatives: relativesPackets,
      pedigree: { persons: pedPersons },
      metaData: Object.assign({}, probandPacket.metaData, { resources: resources }),
    };
  }

  function exportFamilyTsv(individuals, lang) {
    var isFr = lang !== 'en' && lang !== 'eng';
    var headers = [
      'IndivID', 'Name', 'Sex', 'Proband',
      'Orphanet_Confirmed_Suspected', 'Orphanet_Excluded',
      'HPO_Present_IDs', 'HPO_Present_Labels',
      'HPO_Excluded_IDs', 'HPO_Excluded_Labels',
    ];
    var rows = [headers.join('\t')];
    (individuals || []).forEach(function (ind) {
      var p = ensurePhenotype(ind.phenotype, ind.conditions);
      var pres = p.hpo.filter(function (h) { return h.status === 'present'; });
      var excl = p.hpo.filter(function (h) { return h.status === 'excluded'; });
      var actD = p.diseases.filter(function (d) { return d.status !== 'excluded'; });
      var excD = p.diseases.filter(function (d) { return d.status === 'excluded'; });
      var getLbl = function (x) { return isFr ? (x.label || x.labelEn) : (x.labelEn || x.label); };

      rows.push([
        ind.IndivID || ind.name || '',
        ind.civil_name || ind.display_name || ind.Name || '',
        ind.Sex || ind.sex || 'U',
        ind.proband ? '1' : '0',
        actD.map(function (d) { return d.id + ' ' + getLbl(d) + (d.status === 'suspected' ? ' (?)' : ''); }).join('; '),
        excD.map(function (d) { return d.id + ' ' + getLbl(d); }).join('; '),
        pres.map(function (h) { return h.id; }).join('; '),
        pres.map(getLbl).join('; '),
        excl.map(function (h) { return h.id; }).join('; '),
        excl.map(getLbl).join('; '),
      ].map(function (v) { return String(v).replace(/[\t\r\n]+/g, ' '); }).join('\t'));
    });
    return rows.join('\n');
  }

  var API = {
    FREQ_META: FREQ_META,
    normalizeText: normalizeText,
    formatHpoId: formatHpoId,
    formatOrphaId: formatOrphaId,
    setCatalog: setCatalog,
    loadCatalog: loadCatalog,
    isLoaded: isLoaded,
    getCatalog: getCatalog,
    getSystems: getSystems,
    parseExpressions: parseExpressions,
    getTerm: getTerm,
    resolveByLabel: resolveByLabel,
    clinicName: clinicName,
    searchCatalog: searchCatalog,
    getDiseaseChecklist: getDiseaseChecklist,
    suggestDiseases: suggestDiseases,
    extractHpoFromText: extractHpoFromText,
    readContext: readContext,
    getNames: getNames,
    ensurePhenotype: ensurePhenotype,
    defaultPin: defaultPin,
    hasFreeColumn: hasFreeColumn,
    commentWithHpo: commentWithHpo,
    buildPinnedConditions: buildPinnedConditions,
    formatPrescriptionHpo: formatPrescriptionHpo,
    formatClinicalSummary: formatClinicalSummary,
    buildPhenopacket: buildPhenopacket,
    exportFamilyTsv: exportFamilyTsv,
  };

  root.GeneTreePhenotype = API;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);