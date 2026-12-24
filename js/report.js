// The section "Compte rendu", under the clinical history (tool.html): starts the consultation report from the user's
// own Word template, chosen by the situation (index case or relative) and the prescription (cancer panel or other).
//
// The person seen is always the index case of the tree: for a relative the pedigree is drawn from him or her, so the
// clinical history is already in the right words. What a relative adds is the variant known in the family: the gene
// and the carrier come from the genetic tests of the tree, the name of the variant is typed.
//
// The templates stay on this computer. Chrome and Edge keep a link to the file, read again each time (a change made in
// Word is followed); the other browsers keep a copy of it (IndexedDB), to choose again after a change.
// js/docx-template.js fills the file. Nothing is sent.
(function ($) {
  'use strict';

  var CANCER = /cancer|carcin|m[ée]lanom|tumeur|tumou?r|leuc[ée]mi|leuk|lymphom|sarcom|my[ée]lom|gliom|blastom|n[ée]oplas/i;
  var DATABASE = 'genetree_reports', STORE = 'templates';
  var chosen = {};         // what the user has set by hand for this family: situation, prescription, gene, variant, carrier
  var templates = {};      // 'index_onco' -> { name, handle } or { name, file }
  var auto = {};

  function fr() { return load_lang === 'fr'; }
  function t(key, values) { return String(lang[key] || key).replace(/\{(\w+)\}/g, function (m, k) { return values && values[k] != null ? values[k] : m; }); }
  function filled(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }

  // ------------------------------------------------------------------ what the tree knows

  function people() {
    try { return withoutNoChildren(FormatToPedigreeJS(JSON.parse(JSON.stringify(hot.getSourceData())))); } catch (e) { return []; }
  }
  function indexOf(list) {
    var i = getIndexRow(list);
    if (i === undefined) i = getRowPedigreeJS(list, 1);
    return list[i === undefined ? 0 : i];
  }

  // What each relative is to the index case: { person: { one: "sa sœur", many: "sœurs", fem: true } }
  var FR = {
    parent: ['père', 'mère'], child: ['fils', 'fille', 'enfant'], sib: ['frère', 'sœur'], half: ['demi-frère', 'demi-sœur'],
    grandparent: ['grand-père', 'grand-mère'], greatgrand: ['arrière-grand-père', 'arrière-grand-mère'], uncle: ['oncle', 'tante'],
    greatuncle: ['grand-oncle', 'grand-tante'], nephew: ['neveu', 'nièce'], cousin: ['cousin', 'cousine'], grandchild: ['petit-fils', 'petite-fille']
  }, EN = {
    parent: ['father', 'mother'], child: ['son', 'daughter', 'child'], sib: ['brother', 'sister', 'sibling'], half: ['half-brother', 'half-sister', 'half-sibling'],
    grandparent: ['grandfather', 'grandmother', 'grandparent'], greatgrand: ['great-grandfather', 'great-grandmother'], uncle: ['uncle', 'aunt'],
    greatuncle: ['great-uncle', 'great-aunt'], nephew: ['nephew', 'niece'], cousin: ['cousin', 'cousin', 'cousin'], grandchild: ['grandson', 'granddaughter', 'grandchild']
  };
  function relativesOf(list, index) {
    var by = {}, out = [];
    list.forEach(function (p) { by[p.name] = p; });
    var parents = function (p) { return !p || p.noparents ? [] : [by[p.father], by[p.mother]].filter(Boolean); };
    var children = function (p) { return list.filter(function (c) { return parents(c).indexOf(p) >= 0; }); };
    var sibs = function (p) {
      var mine = parents(p);
      return list.filter(function (s) { return s !== p && parents(s).some(function (q) { return mine.indexOf(q) >= 0; }); });
    };
    var full = function (a, b) { var x = parents(a), y = parents(b); return x.length === y.length && x.every(function (q) { return y.indexOf(q) >= 0; }); };
    var seen = [index], add = function (p, kind, side) { if (seen.indexOf(p) < 0) { seen.push(p); out.push({ person: p, kind: kind, side: side || '' }); } };
    parents(index).forEach(function (p) { add(p, 'parent'); });
    sibs(index).forEach(function (s) { add(s, full(s, index) ? 'sib' : 'half'); });
    children(index).forEach(function (c) { add(c, 'child'); });
    children(index).forEach(function (c) { children(c).forEach(function (g) { add(g, 'grandchild'); }); });
    sibs(index).forEach(function (s) { children(s).forEach(function (n) { add(n, 'nephew'); }); });
    parents(index).forEach(function (p) {
      var side = p.sex === 'M' ? 'pat' : p.sex === 'F' ? 'mat' : '';
      parents(p).forEach(function (g) {
        add(g, 'grandparent', side);
        parents(g).forEach(function (a) { add(a, 'greatgrand', side); });
      });
      sibs(p).forEach(function (u) { add(u, 'uncle', side); });
      sibs(p).forEach(function (u) { children(u).forEach(function (c) { add(c, 'cousin', side); }); });
      parents(p).forEach(function (g) { sibs(g).forEach(function (u) { add(u, 'greatuncle', side); }); });
    });
    return out;
  }
  function plural(word) {
    return word.split('-').map(function (w) { return /^(demi|arrière|half|great)$/.test(w) ? w : w === 'child' ? 'children' : /s$/.test(w) && fr() ? w : w === 'neveu' ? 'neveux' : w + 's'; }).join('-');
  }
  // the relatives in words, together when they are the same: "sa mère et deux de ses sœurs"
  function inWordsOf(carriers, relatives) {
    var french = fr(), WORDS = french ? FR : EN, own = french ? null : { M: 'his', F: 'her' }[auto.sex] || 'their', groups = {};
    var key = function (r) { return r.kind + r.side + r.person.sex; };
    carriers.forEach(function (r) { (groups[key(r)] = groups[key(r)] || []).push(r); });
    var said = Object.keys(groups).map(function (k) {
      var g = groups[k], r = g[0], female = r.person.sex === 'F', all = relatives.filter(function (x) { return key(x) === k; }).length;
      var word = WORDS[r.kind][{ M: 0, F: 1 }[r.person.sex] === undefined ? 2 : { M: 0, F: 1 }[r.person.sex]];
      if (!word) return '';                                            // sex unknown and no word for it: to be typed
      if (french) {
        var side = r.side ? ' ' + (r.side === 'pat' ? 'paternel' : 'maternel') + (female ? 'le' : '') : '';
        if (all === 1) return (female ? 'sa ' : 'son ') + word + side;
        if (g.length === 1) return (female ? "l'une" : "l'un") + ' de ses ' + plural(word) + (side ? side + 's' : '');
        return (g.length === all ? 'ses ' + inWords(all) : inWords(g.length) + ' de ses') + ' ' + plural(word) + (side ? side + 's' : '');
      }
      var before = r.side ? (r.side === 'pat' ? 'paternal ' : 'maternal ') : '';
      if (all === 1) return own + ' ' + before + word;
      if (g.length === 1) return 'one of ' + own + ' ' + before + plural(word);
      return (g.length === all ? own + ' ' + all : g.length + ' of ' + own) + ' ' + before + plural(word);
    });
    if (!said.length || said.indexOf('') >= 0) return '';
    var and = french ? ' et ' : ' and ';
    return said.length < 2 ? said.join('') : said.slice(0, -1).join(', ') + and + said[said.length - 1];
  }

  function positive(p) {
    return Object.keys(p).filter(function (k) { return /_gene_test$/.test(k) && p[k] && p[k].result === 'P'; }).map(function (k) { return k.replace(/_gene_test$/, '').toUpperCase(); });
  }
  function diseasesOf(p) {
    return Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }).map(function (k) {
      var label = cleanDiseaseText(k.replace(/_diagnosis_age$/, '')), ages = splitDiagnosisAges(p[k]).filter(filled);
      return { cancer: CANCER.test(k) || CANCER.test(label), text: label + (ages.length ? (fr() ? ' à ' : ' at ') + ages.join(fr() ? ' et ' : ' and ') + (fr() ? (ages.length === 1 && Number(ages[0]) < 2 ? ' an' : ' ans') : '') : '') };
    });
  }

  function look() {
    var list = people(), index = indexOf(list);
    auto = { index: index, sex: index && index.sex, genes: [], situation: 'index', prescription: 'other', gene: '', carrier: '' };
    if (!index) return;
    var relatives = relativesOf(list, index), carriers = {};
    list.forEach(function (p) { if (p !== index) positive(p).forEach(function (g) { (carriers[g] = carriers[g] || []).push(p); }); });
    auto.genes = Object.keys(carriers).sort(function (a, b) { return carriers[b].length - carriers[a].length; });
    var own = positive(index), sought = auto.genes.filter(function (g) { return own.indexOf(g) < 0; });
    if (sought.length && !own.length) auto.situation = 'relative';
    if (list.some(function (p) { return diseasesOf(p).some(function (d) { return d.cancer; }); })) auto.prescription = 'onco';
    auto.gene = sought[0] || auto.genes[0] || '';
    var gene = String(value('gene') || '').trim().toUpperCase(), known = (carriers[gene] || []);
    var said = known.map(function (p) { return relatives.filter(function (r) { return r.person === p; })[0]; });
    auto.carrier = said.indexOf(undefined) >= 0 ? '' : inWordsOf(said, relatives);   // a distant relative: to be typed
  }
  function value(key) { return chosen[key] !== undefined ? chosen[key] : auto[key]; }

  // ------------------------------------------------------------------ the tags

  // The clinical history as it is shown, with the corrections typed by the user
  function storyText() {
    if (!storyEdited) { try { loadStory(); } catch (e) { console.warn('story', e); } }
    var out = '', hideCodes = $('#story').hasClass('story-no-codes');
    (function walk(node) {
      Array.prototype.forEach.call(node.childNodes, function (k) {
        if (k.nodeType === 3) { out += k.nodeValue.replace(/[\n\t]+/g, ' '); return; }
        if (k.nodeType !== 1 || (hideCodes && $(k).hasClass('story-code'))) return;
        if (k.nodeName === 'BR') { out += '\n'; return; }
        var block = /^(DIV|P|LI)$/.test(k.nodeName);
        if (block && out && !/\n$/.test(out)) out += '\n';
        walk(k);
        if (block && !/\n$/.test(out)) out += '\n';
      });
    })(document.getElementById('story'));
    return out.replace(/[ \u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function variantSentence() {
    var gene = value('gene'), variant = value('variant'), carrier = value('carrier');
    if (value('situation') !== 'relative' || !filled(carrier)) return '';
    return t('report_sentence', { gene: filled(gene) ? t('report_sentence_gene', { gene: String(gene).trim() }) : '', variant: filled(variant) ? ' (' + String(variant).trim() + ')' : '', carrier: String(carrier).trim() });
  }

  // tag -> its value, '' when there is none (then on yellow in the letter); null: written as nothing ("né" for a man)
  var TAGS = {
    civilite: function (p) { return { M: fr() ? 'Monsieur' : 'Mr', F: fr() ? 'Madame' : 'Ms' }[p.sex]; },
    nom: function (p) { return civilNameParts(p).last; },
    prenom: function (p) { return civilNameParts(p).first; },
    Il: function (p) { return { M: fr() ? 'Il' : 'He', F: fr() ? 'Elle' : 'She' }[p.sex]; },
    il: function (p) { return { M: fr() ? 'il' : 'he', F: fr() ? 'elle' : 'she' }[p.sex]; },
    e: function (p) { return { M: null, F: fr() ? 'e' : null }[p.sex]; },
    naissance: function (p) {                                          // "né{{e}} {{naissance}}": "née le 12/03/1980", "née en 1980"
      return filled(p.dbirth) ? (fr() ? 'le ' : 'on ') + p.dbirth : filled(p.yob) ? (fr() ? 'en ' : 'in ') + p.yob : '';
    },
    age: function (p) { return filled(p.age) ? p.age + (fr() ? (Number(p.age) < 2 ? ' an' : ' ans') : '') : ''; },
    date: function () { return new Date().toLocaleDateString(fr() ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); },
    type_cancer: function (p) { return diseasesOf(p).filter(function (d) { return d.cancer; }).map(function (d) { return d.text; }).join(', '); },
    pathologies: function (p) { return diseasesOf(p).map(function (d) { return d.text; }).join(', '); },
    commentaire: storyText,
    variation_familiale: variantSentence,
    gene: function () { return value('situation') === 'relative' ? value('gene') : ''; },
    variation: function () { return value('situation') === 'relative' ? value('variant') : ''; },
    porteur: function () { return value('situation') === 'relative' ? value('carrier') : ''; }
  };
  var ALIAS = { genre: 'civilite', elle: 'il', type_de_cancer: 'type_cancer', cancer: 'type_cancer', histoire: 'commentaire', histoire_familiale: 'commentaire', date_naissance: 'naissance', date_de_naissance: 'naissance' };
  function tagValue(name) {
    var key = String(name).trim(), capital = /^[A-ZÀ-Ý]/.test(key);
    key = key.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\u00a0-]+/g, '_');
    key = ALIAS[key] || key;
    if (key === 'il' && capital) key = 'Il';                           // {{Il}}, {{Elle}} start a sentence
    if (!Object.prototype.hasOwnProperty.call(TAGS, key)) return undefined;
    if (!auto.index) return { missing: true };
    var v = TAGS[key](auto.index);
    return v === null ? { text: '' } : filled(v) ? { text: String(v).trim() } : { missing: true };
  }

  // ------------------------------------------------------------------ the templates

  function database(mode, work) {
    return new Promise(function (resolve, reject) {
      var open = indexedDB.open(DATABASE, 1);
      open.onupgradeneeded = function () { open.result.createObjectStore(STORE); };
      open.onerror = function () { reject(open.error); };
      open.onsuccess = function () {
        var tx = open.result.transaction(STORE, mode), r = work(tx.objectStore(STORE));
        tx.oncomplete = function () { resolve(r && r.result); open.result.close(); };
        tx.onerror = tx.onabort = function () { reject(tx.error); };
      };
    });
  }
  function which() { return value('situation') + '_' + value('prescription'); }
  function keep(key, template) {
    templates[key] = template;
    return database('readwrite', function (s) { return s.put(template, key); }).catch(function (e) { console.warn('template not remembered', e); });
  }
  function pick() {
    var key = which();
    if (typeof window.showOpenFilePicker === 'function' && window.self === window.top) {
      return window.showOpenFilePicker({ id: 'genetree-report', types: [{ description: 'Word', accept: { 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.template': ['.dotx'] } }] })
        .then(function (list) { return keep(key, { name: list[0].name, handle: list[0] }); })
        .then(function () { return true; }, function (e) { if (e.name !== 'AbortError') { console.error(e); say(t('report_err_read'), 'error'); } return false; });
    }
    return new Promise(function (resolve) {
      $('#reportTemplateInput').off('change').on('change', function () {
        var file = this.files[0];
        this.value = '';
        if (!file) return resolve(false);
        keep(key, { name: file.name, file: file }).then(function () { resolve(true); });
      }).trigger('click');
    });
  }
  async function templateBytes(template) {
    if (!template.handle) return new Uint8Array(await template.file.arrayBuffer());
    var allowed = { mode: 'read' };
    if (await template.handle.queryPermission(allowed) !== 'granted' && await template.handle.requestPermission(allowed) !== 'granted') throw Object.assign(new Error('permission'), { code: 'permission' });
    return new Uint8Array(await (await template.handle.getFile()).arrayBuffer());
  }

  // ------------------------------------------------------------------ the section

  function say(message, kind) { $('#reportStatus').text(message).css('color', { ok: 'green', warn: '#8a5300', error: '#a94442' }[kind] || 'grey'); }
  function braces(list) { return list.map(function (n) { return '{{' + n + '}}'; }).join(', '); }

  function show() {
    look();
    ['situation', 'prescription'].forEach(function (k) { $('#report_' + k).val(value(k)); });
    ['gene', 'variant', 'carrier'].forEach(function (k) {
      var box = document.getElementById('report_' + k);
      if (document.activeElement !== box) box.value = value(k) || '';
    });
    $('#reportGenes').empty().append(auto.genes.map(function (g) { return $('<option>').attr('value', g); }));
    var relative = value('situation') === 'relative';
    $('#reportVariant').toggle(relative);
    if (relative) $('#reportSentence').text(variantSentence() || t('report_no_carrier'));
    var template = templates[which()];
    $('#reportTemplate').text(template ? template.name : t('report_no_template'));
    $('#reportChoose').text(t(template ? 'report_change' : 'report_choose'));
    if ($('#reportTagsBox').prop('open')) showTags();
  }
  function showTags() {
    $('#reportTags').empty().append(Object.keys(TAGS).map(function (k) {
      var v = tagValue(k), text = v.missing ? t('report_to_complete') : v.text === '' ? t('report_nothing') : v.text.length > 160 ? v.text.slice(0, 160) + '…' : v.text;
      return $('<tr>').append($('<td>').append($('<code>').text('{{' + k + '}}')), $('<td>').text(text).toggleClass('report-missing', !!v.missing));
    }));
  }
  function forget() {
    chosen = {};
    $('#report_gene, #report_variant, #report_carrier').val('').trigger('blur');   // also the one being typed in
    say('', '');
    later();
  }
  var timer = null;
  function later() { clearTimeout(timer); timer = setTimeout(show, 300); }

  async function create() {
    var key = which();
    if (!templates[key] && !(await pick())) return;
    show();
    var template = templates[key];
    say(t('report_working'), '');
    try {
      var result = await GeneTreeDocx.fill(await templateBytes(template), tagValue), id = '';
      try { id = familyIdentifier(hot.getSourceData()); } catch (e) {}
      var link = document.createElement('a'), name = t('report_file') + '_' + (id ? id + '_' : '') + getFormattedTime() + '.docx';
      link.href = URL.createObjectURL(result.blob);
      link.download = name;
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
      say(t('report_done', { file: name }) + (result.missing.length ? ' ' + t('report_missing', { tags: braces(result.missing) }) : '') + (result.unknown.length ? ' ' + t('report_unknown', { tags: braces(result.unknown) }) : ''),
        result.missing.length || result.unknown.length ? 'warn' : 'ok');
    } catch (e) {
      var code = e.name === 'NotFoundError' ? 'moved' : e.code;
      if (typeof code !== 'string') console.error(e);
      say(t({ notags: 'report_err_tags', doc: 'report_err_doc', type: 'report_err_doc', macros: 'report_err_macros', browser: 'report_err_browser', permission: 'report_err_permission', moved: 'report_err_moved' }[code] || 'report_err_read', { file: template.name }), 'error');
    }
  }

  $(function () {
    if (!document.getElementById('reportBlock') || typeof hot === 'undefined') return;
    ['situation', 'prescription'].forEach(function (k) { $('#report_' + k).on('change', function () { chosen[k] = this.value; say('', ''); show(); }); });
    ['gene', 'variant', 'carrier'].forEach(function (k) {
      $('#report_' + k).on('input', function () {
        chosen[k] = this.value;
        if (k === 'gene') delete chosen.carrier;                       // the carriers of that gene
        show();
      });
    });
    $('#reportChoose').on('click', function () { pick().then(function (ok) { if (ok) say('', ''); show(); }); });
    $('#reportCreate').on('click', create);
    $('#reportTagsBox').on('toggle', show);
    $(document).on('gtFamilyReplaced gtReset', forget).on('input', '#story', later);   // never the variant of the family before
    ['afterChange', 'afterRemoveRow', 'afterCreateRow'].forEach(function (h) { hot.addHook(h, later); });
    var previous = window.onLanguageChanged;
    window.onLanguageChanged = function () { if (typeof previous === 'function') previous.apply(this, arguments); show(); };
    show();
    database('readonly', function (s) {
      var all = {};
      s.openCursor().onsuccess = function () { var c = this.result; if (c) { all[c.key] = c.value; c.continue(); } };
      return { result: all };
    }).then(function (all) { templates = $.extend(all, templates); show(); }, function () {});
  });

  window.gtReport = { value: tagValue, show: show, tags: TAGS };
})(jQuery);
