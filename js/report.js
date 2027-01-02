// The two sections of documents under the clinical history (tool.html), in the order of a consultation: "Prescription"
// (test request, consent) and "Compte rendu" (consultation report). They work alike: each has its own list of the user's
// templates, Word files with tags or PDF forms whose fields have the names of the tags. GeneTree gives the facts, the
// template gives the words: any speciality, any language. The page holds the markup of the report only (#reportBlock);
// that of the prescription is made from it, with "presc" in place of "report" in the ids.
//
//   {{nom}} or {{last_name}}        a fact of the tree (TAGS, and ALIAS for the other names)
//   {{type_cancer | aucun connu}}   the words after "|" when the tree has no value
//   {{sexe: né | née}}              the words for a man, for a woman (and, if given, when the sex is not known)
//   {{médecin traitant}}            any other name: a box to fill in before the report is created
//   {{prescripteur RPPS}}           a name that starts with "prescripteur": the same, kept on this computer for the next families
//   {{si Lynch | MLH1, MSH2}} … {{sinon}} … {{fin}}     a passage: a box to tick, ticked beforehand when the tree meets the
//                                   words after "|" (WHEN; "sein + sans variation familiale": both), or as the template says: "oui", "non". {{si femme}}, {{si homme}}: by the sex, without a box
// A tag left without a value stays in the report, on yellow.
//
// The person seen is the consultand of the tree ("proband" in the data): for a relative the pedigree is drawn from him or her. The
// variant known in the family comes from the genetic tests of the tree (gene, carrier, and its name if it was typed there).
//
// The templates stay on this computer. Chrome and Edge keep a link to the file, read again each time (a change made in
// Word is followed); the other browsers keep a copy of it (IndexedDB), to add again after a change.
// js/docx-template.js fills the Word file, js/pdf-template.js the PDF. Nothing is sent.
(function ($) {
  'use strict';

  var CANCER = /cancer|carcin|m[ée]lanom|tumeur|tumou?r|leuc[ée]mi|leuk|lymphom|sarcom|my[ée]lom|gliom|blastom|n[ée]oplas/i;
  var DATABASE = 'genetree_reports', STORE = 'templates';
  var chosen = {};         // typed by hand for this family: gene, variant, carrier
  var ticked = {};         // passages ticked or unticked by hand for this family: key -> true / false
  var fields = {};         // typed for this family in the boxes of the template: key of the tag -> text
  // a template: { id, section: 'presc' (none: the report), label, name (of the file), handle or bytes, type: 'pdf' (else a Word file),
  //   tags: [as written in the template], passages: [their words] (js/docx-template.js, read); without it when added before 30/12/2026 }
  var sections = [];       // the two, in the order of the page
  var auto = {};
  var prescriber = {};     // {{prescripteur …}}: key of the tag -> text; the same for every family (localStorage)
  try { prescriber = JSON.parse(localStorage.getItem('genetree_prescriber')) || {}; } catch (e) {}

  function fr() { return load_lang === 'fr'; }
  function t(key, values) { return String(lang[key] || key).replace(/\{(\w+)\}/g, function (m, k) { return values && values[k] != null ? values[k] : m; }); }
  function filled(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }

  // ------------------------------------------------------------------ what the tree knows

  function isPrescriber(key) { return /^(prescripteur|prescriber)(_|$)/.test(key); }
  function typed(key) { return (isPrescriber(key) ? prescriber : fields)[key]; }
  function type(key, text) {
    if (!isPrescriber(key)) { fields[key] = text; return; }
    if (filled(text)) prescriber[key] = text; else delete prescriber[key];
    try { localStorage.setItem('genetree_prescriber', JSON.stringify(prescriber)); } catch (e) {}
  }
  function engine(bytes) { return GeneTreePdf.is(bytes) ? GeneTreePdf : GeneTreeDocx; }

  function people() {
    try { return withoutNoChildren(FormatToDrawing(JSON.parse(JSON.stringify(hot.getSourceData())))); } catch (e) { return []; }
  }
  function indexOf(list) {
    var i = getIndexRow(list);
    if (i === undefined) i = getRowByName(list, 1);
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
  // a trans man is "son frère", but a parent keeps the word of the tree (js/family.js)
  function wordSex(r) { return /parent|greatgrand/.test(r.kind) ? r.person.sex : family.saidSex(r.person); }
  function plural(word) {
    return word.split('-').map(function (w) { return /^(demi|arrière|half|great)$/.test(w) ? w : w === 'child' ? 'children' : /s$/.test(w) && fr() ? w : w === 'neveu' ? 'neveux' : w + 's'; }).join('-');
  }
  // the relatives in words, together when they are the same: "sa mère et deux de ses sœurs"
  function inWordsOf(carriers, relatives) {
    var french = fr(), WORDS = french ? FR : EN, own = french ? null : { M: 'his', F: 'her' }[auto.index ? family.saidSex(auto.index) : auto.sex] || 'their', groups = {};
    var key = function (r) { return r.kind + r.side + wordSex(r); };
    carriers.forEach(function (r) { (groups[key(r)] = groups[key(r)] || []).push(r); });
    var said = Object.keys(groups).map(function (k) {
      var g = groups[k], r = g[0], female = wordSex(r) === 'F', all = relatives.filter(function (x) { return key(x) === k; }).length;
      var word = WORDS[r.kind][{ M: 0, F: 1 }[wordSex(r)] === undefined ? 2 : { M: 0, F: 1 }[wordSex(r)]];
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
  // the diseases of the table, then the HPO signs and the Orphanet diseases of the record that the drawing only counts
  // ("+ 2 signes HPO"): a letter with three signs out of five was wrong
  function diseasesOf(p) {
    var seen = {}, written = Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }).map(function (k) {
      var label = cleanDiseaseText(k.replace(/_diagnosis_age$/, '')), ages = splitDiagnosisAges(p[k]).filter(filled);
      return { cancer: CANCER.test(k) || CANCER.test(label), text: label + (ages.length ? (fr() ? ' à ' : ' at ') + ages.join(fr() ? ' et ' : ' and ') + (fr() ? (ages.length === 1 && Number(ages[0]) < 2 ? ' an' : ' ans') : '') : ''), name: label };
    });
    written.forEach(function (d) { seen[plain(d.name)] = true; });
    var record = p.phenotype || {};
    [].concat(record.diseases || [], record.hpo || []).forEach(function (x) {
      if (!x || (x.status || 'present') === 'excluded' || x.observed === false) return;
      var doubt = x.status === 'suspected' ? ' (?)' : '', label = (fr() ? x.label || x.labelEn : x.labelEn || x.label) || '';
      if (!label || [x.label, x.labelEn].some(function (l) { return l && (seen[plain(l)] || seen[plain(l + ' (?)')]); })) return;
      seen[plain(label)] = true;
      label = cleanDiseaseText(label) + doubt;
      written.push({ cancer: CANCER.test(label), text: label, name: label });
    });
    return written;
  }

  // the variants of uncertain significance found in a person: ["c.1A>G du gène ATM"]
  function uncertain(p) {
    return gtTests.entries(p).filter(function (x) { return x.result === 'V'; }).map(function (x) {
      return filled(x.t.variant) ? t('report_variant_of', { variant: gtTests.plainVariant(x.t.variant), gene: x.gene }) : t('report_gene_only', { gene: x.gene });
    });
  }

  function look() {
    var list = people(), index = indexOf(list);
    auto = { index: index, sex: index && index.sex, genes: [], gene: '', variant: '', carrier: '' };
    if (!index) return;
    var relatives = relativesOf(list, index), carriers = {};
    list.forEach(function (p) { if (p !== index) positive(p).forEach(function (g) { (carriers[g] = carriers[g] || []).push(p); }); });
    auto.genes = Object.keys(carriers).sort(function (a, b) { return carriers[b].length - carriers[a].length; });
    var own = positive(index), sought = auto.genes.filter(function (g) { return own.indexOf(g) < 0; });
    auto.gene = sought[0] || auto.genes[0] || own[0] || '';           // own: the first of the family to be found positive
    var gene = String(value('gene') || '').trim().toUpperCase(), known = (carriers[gene] || []);
    var said = known.map(function (p) { return relatives.filter(function (r) { return r.person === p; })[0]; });
    known.concat(index).forEach(function (p) { if (!auto.variant) gtTests.list(p).forEach(function (x) { if (x.gene.toUpperCase() === gene && x.result === 'P' && x.t.variant) auto.variant = gtTests.plainVariant(x.t.variant); }); });
    auto.carrier = said.indexOf(undefined) >= 0 ? '' : inWordsOf(said, relatives);   // a distant relative: to be typed
  }
  function value(key) { return chosen[key] !== undefined ? chosen[key] : auto[key]; }

  // A box about the index case of the family ("nom du cas index", "lien avec le cas index"), when someone is ticked as such in
  // the tree: filled in beforehand, to be checked, since a laboratory may call so the first person tested
  function proposed(key) {
    if (!/(?:^|_)(?:cas_index|propositus|index_case|proband)(?:_|$)/.test(key) || !auto.index) return '';
    var list = people(), who = list.filter(function (p) { return p.index_case; })[0];
    if (!who) return '';
    if (/(?:^|_)(?:lien|parente|relationship)(?:_|$)/.test(key)) {     // what the person seen is to him or her: "nièce du cas index"
      var r = relativesOf(list, who).filter(function (x) { return x.person.name === auto.index.name; })[0];
      var word = r && (fr() ? FR : EN)[r.kind][{ M: 0, F: 1 }[wordSex(r)] === undefined ? 2 : { M: 0, F: 1 }[wordSex(r)]];
      return word ? word + (fr() ? ' du cas index' : ' of the index case') : '';
    }
    return /^(?:nom|name|identite|nom_(?:et_)?prenom|nom_du|name_of|cas_index|index_case|propositus|proband)(?:_|$)/.test(key) && filled(who.civil_name) ? String(who.civil_name).trim() : '';
  }
  function inBox(key) { return typed(key) !== undefined ? typed(key) : proposed(key); }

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

  // Its first line (who, why, the personal history), and the rest (the family)
  function storyPart(first) {
    var text = storyText(), end = text.indexOf('\n');
    return first ? (end < 0 ? text : text.slice(0, end)).trim() : end < 0 ? '' : text.slice(end + 1).trim();
  }
  // "d'un cancer du sein et d'une tumeur rénale", without the ages; "breast cancer and melanoma"
  function ofCancers(p) {
    var labels = Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }).map(function (k) { return { key: k, text: cleanDiseaseText(k.replace(/_diagnosis_age$/, '')) }; })
      .filter(function (d) { return CANCER.test(d.key) || CANCER.test(d.text); }).map(function (d) { return d.text; });
    if (fr() && typeof nounOf === 'function') labels = labels.map(function (l) {
      var art = nounOf(l).art;
      return art === 'des' ? (/^[aeiouyàâéèêëîïôœ]/i.test(l) ? "d'" : 'de ') + l : "d'" + art + ' ' + l;
    });
    return labels.length < 2 ? labels.join('') : labels.slice(0, -1).join(', ') + (fr() ? ' et ' : ' and ') + labels[labels.length - 1];
  }

  function variantSentence() {
    var gene = value('gene'), variant = value('variant'), carrier = value('carrier');
    if (!filled(carrier)) return '';
    return t('report_sentence', { gene: filled(gene) ? t('report_sentence_gene', { gene: String(gene).trim() }) : '', variant: filled(variant) ? ' (' + String(variant).trim() + ')' : '', carrier: String(carrier).trim() });
  }

  function ofFamily() { return auto.genes.length > 0 || filled(chosen.gene) || filled(chosen.variant); }

  // tag -> its value, '' when there is none; null: written as nothing ("né" for a man)
  var TAGS = {
    sexe: function (p) { return { M: fr() ? 'homme' : 'man', F: fr() ? 'femme' : 'woman' }[p.sex]; },
    civilite: function (p) { if (storyMinor(p)) return fr() ? "L'enfant" : null; return { M: fr() ? 'Monsieur' : 'Mr', F: fr() ? 'Madame' : 'Ms' }[family.saidSex(p)]; },
    nom: function (p) { return civilNameParts(p).last; },
    prenom: function (p) { return civilNameParts(p).first; },
    Il: function (p) { return { M: fr() ? 'Il' : 'He', F: fr() ? 'Elle' : 'She' }[family.saidSex(p)]; },
    il: function (p) { return { M: fr() ? 'il' : 'he', F: fr() ? 'elle' : 'she' }[family.saidSex(p)]; },
    e: function (p) { return { M: null, F: fr() ? 'e' : null }[family.saidSex(p)]; },
    naissance: function (p) {                                          // "né{{e}} {{naissance}}": "née le 12/03/1980", "née en 1980"
      return filled(p.dbirth) ? (fr() ? 'le ' : 'on ') + p.dbirth : filled(p.yob) ? (fr() ? 'en ' : 'in ') + p.yob : '';
    },
    date_naissance: function (p) { return filled(p.dbirth) ? p.dbirth : p.yob; },
    age: function (p) { return p.months !== undefined ? p.months + (fr() ? ' mois' : ' months') : filled(p.age) ? (p.about === true ? (fr() ? 'environ ' : 'about ') : '') + p.age + (fr() ? (Number(p.age) < 2 ? ' an' : ' ans') : '') : ''; },
    date: function () { return new Date().toLocaleDateString(fr() ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); },
    date_courte: function () { return new Date().toLocaleDateString(fr() ? 'fr-FR' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }); },
    type_cancer: function (p) { return diseasesOf(p).filter(function (d) { return d.cancer; }).map(function (d) { return d.text; }).join(', '); },
    pathologies: function (p) { return diseasesOf(p).map(function (d) { return d.text; }).join(', '); },
    d_un_cancer: ofCancers,
    commentaire: storyText,
    presentation: function () { return storyPart(true); },
    famille: function () { return storyPart(false); },
    variation_familiale: variantSentence,
    gene: function () { return value('gene'); },
    variation: function () { return value('variant'); },
    // the same, only when a relative has it (or typed): nothing for the first person tested of a family
    gene_familial: function () { return ofFamily() ? value('gene') : ''; },
    variation_connue: function () { return ofFamily() ? value('variant') : ''; },
    porteur: function () { return value('carrier'); },
    variations_incertaines: function (p) { return uncertain(p).join(fr() ? ' et ' : ' and '); }
  };
  // the names shown on the English page, and other ways to write a tag
  var ENGLISH = {
    sexe: 'sex', civilite: 'title', nom: 'last_name', prenom: 'first_name', Il: 'He', il: 'he', naissance: 'born', date_naissance: 'date_of_birth', date_courte: 'short_date',
    type_cancer: 'cancers', pathologies: 'conditions', commentaire: 'clinical_history', variation_familiale: 'familial_variant', variation: 'variant', porteur: 'carrier', gene_familial: 'familial_gene', variation_connue: 'known_variant',
    d_un_cancer: 'of_cancer', famille: 'family', variations_incertaines: 'uncertain_variants'
  };
  var ALIAS = { genre: 'civilite', gender: 'sexe', elle: 'il', she: 'il', type_de_cancer: 'type_cancer', cancer: 'type_cancer', histoire: 'commentaire', histoire_familiale: 'commentaire',
    histoire_clinique: 'commentaire', family_history: 'commentaire', date_de_naissance: 'date_naissance', birth_date: 'date_naissance', surname: 'nom' };
  Object.keys(ENGLISH).forEach(function (k) { if (k !== 'Il') ALIAS[ENGLISH[k]] = k; });
  var OF_SEX = { sexe: 1, civilite: 1, Il: 1, il: 1, e: 1 }, OF_VARIANT = { variation_familiale: 1, gene: 1, variation: 1, porteur: 1, gene_familial: 1, variation_connue: 1 };

  // ------------------------------------------------------------------ the passages

  // the words after "|" of {{si …}}: the sex, when given, must agree; of the others, one is enough; "a + b": both
  var WHEN = {
    oui: function () { return true; }, non: function () { return false; },      // the choice of the template: nothing read in the tree
    homme: 'M', man: 'M', male: 'M', femme: 'F', woman: 'F', female: 'F',
    cancer: function (p) { return diseasesOf(p).some(function (d) { return d.cancer; }); }, sans_cancer: function (p) { return !WHEN.cancer(p); },
    variation_familiale: function () { return auto.genes.length > 0; }, sans_variation_familiale: function () { return !auto.genes.length; },
    vsi: function (p) { return uncertain(p).length === 1; }, plusieurs_vsi: function (p) { return uncertain(p).length > 1; }
  };
  WHEN.yes = WHEN.oui; WHEN.no = WHEN.non; WHEN.no_cancer = WHEN.sans_cancer; WHEN.familial_variant = WHEN.variation_familiale; WHEN.no_familial_variant = WHEN.sans_variation_familiale; WHEN.vus = WHEN.vsi; WHEN.several_vus = WHEN.plusieurs_vsi;
  function plain(s) { return String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\u00a0'’_-]+/g, '_'); }

  // {{si title | words}} as written -> { key, title, when: [words], bySex: decided by the tree alone }
  function passage(written) {
    var cut = written.indexOf('|'), title = (cut < 0 ? written : written.slice(0, cut)).trim(), sexOnly = typeof WHEN[plain(title)] === 'string';
    var when = (cut < 0 ? sexOnly ? title : '' : written.slice(cut + 1)).split(',').map(function (w) { return w.trim(); }).filter(Boolean);
    return { key: plain(title), title: title, when: when, bySex: cut < 0 && sexOnly };
  }
  function isGene(word) { return /^[A-Z][A-Z0-9-]*(?:orf\d+)?$/.test(word) && word.length > 1 && !Object.prototype.hasOwnProperty.call(WHEN, plain(word)); }
  function meets(when) {
    var p = auto.index, sexes = [], others = [];
    if (!p || !when.length) return false;
    when.forEach(function (w) { (typeof WHEN[plain(w)] === 'string' ? sexes : others).push(w); });
    if (sexes.length && !sexes.some(function (w) { return WHEN[plain(w)] === p.sex; })) return false;
    var one = function (w) {
      if (typeof WHEN[plain(w)] === 'string') return WHEN[plain(w)] === p.sex;
      if (typeof WHEN[plain(w)] === 'function') return WHEN[plain(w)](p);
      if (isGene(w)) return w.toUpperCase() === String(value('gene') || '').trim().toUpperCase();
      return diseasesOf(p).some(function (d) { return ('_' + plain(d.text) + '_').indexOf('_' + plain(w)) >= 0; });      // "sein", "côlon"
    };
    return !others.length || others.some(function (w) { return w.split(/\s*\+\s*/).filter(Boolean).every(one); });
  }
  function isKept(b) { return b.bySex && /^[MF]$/.test(auto.sex) ? meets(b.when) : ticked[b.key] !== undefined ? ticked[b.key] : meets(b.when); }
  // A tag as written -> { key, name, known: a fact of the tree, words: [man, woman, not known] or other: the words by default }
  function parse(tag) {
    var m = /^\s*(sexe|sex|genre|gender)\s*:([\s\S]*)$/i.exec(tag);
    if (m) return { key: 'sexe', name: m[1], known: true, words: m[2].split('|').map(function (w) { return w.trim(); }) };
    var cut = String(tag).indexOf('|'), name = (cut < 0 ? String(tag) : tag.slice(0, cut)).trim(), capital = /^[A-ZÀ-Ý]/.test(name);
    var key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\u00a0'’-]+/g, '_');
    if (Object.prototype.hasOwnProperty.call(ALIAS, key)) key = ALIAS[key];
    if (key === 'il' && capital) key = 'Il';                           // {{Il}}, {{Elle}}, {{She}} start a sentence
    return { key: key, name: name, known: Object.prototype.hasOwnProperty.call(TAGS, key), other: cut < 0 ? undefined : tag.slice(cut + 1).trim() };
  }
  // what the tree says of it: a text, null (nothing to write) or '' (not known)
  function fact(tag) {
    if (!tag.known || !auto.index) return '';
    if (tag.words) {
      var w = tag.words[{ M: 0, F: 1 }[family.saidSex(auto.index)] === undefined ? 2 : { M: 0, F: 1 }[family.saidSex(auto.index)]];
      return w === undefined || tag.words.length < 2 ? '' : w === '' ? null : w;
    }
    var v = TAGS[tag.key](auto.index);
    return v === null ? null : filled(v) ? String(v).trim() : '';
  }
  // -> { text } | { text, byDefault: true } | { missing: true }, for js/docx-template.js
  function tagValue(written) {
    var tag = parse(written), v = fact(tag);
    if (v === null) return { text: '' };
    if (v !== '') return { text: v };
    if (filled(inBox(tag.key))) return { text: String(inBox(tag.key)).trim() };
    return tag.other !== undefined ? { text: tag.other, byDefault: tag.other !== '' } : { missing: true };   // "{{x | }}": nothing, as asked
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
  function store(template) {                                           // a browser without storage: for this visit only
    return database('readwrite', function (s) { return s.put(template, template.id); }).catch(function (e) { console.warn('template not remembered', e); });
  }
  function reason(e, name) {
    var code = e.name === 'NotFoundError' ? 'moved' : e.code;
    if (typeof code !== 'string') console.error(e);
    return t({ notags: 'report_err_tags', blocks: 'report_err_blocks', doc: 'report_err_doc', type: 'report_err_doc', macros: 'report_err_macros', browser: 'report_err_browser', nofields: 'report_err_fields', locked: 'report_err_locked', permission: 'report_err_permission', moved: 'report_err_moved' }[code] || 'report_err_read', { file: name });
  }
  async function templateBytes(template) {
    if (!template.handle) return new Uint8Array(template.bytes || await template.file.arrayBuffer());      // .file: kept before 28/12/2026
    var allowed = { mode: 'read' };
    if (await template.handle.queryPermission(allowed) !== 'granted' && await template.handle.requestPermission(allowed) !== 'granted') throw Object.assign(new Error('permission'), { code: 'permission' });
    return new Uint8Array(await (await template.handle.getFile()).arrayBuffer());
  }

  // ------------------------------------------------------------------ the section

  function braces(list) { return list.map(function (n) { return '{{' + n + '}}'; }).join(', '); }

  // ------------------------------------------------------------------ a section: 'presc' or 'report'

  function section(kind) {
    var P = '#' + kind, KEPT = kind === 'presc' ? 'genetree_prescription' : 'genetree_report';
    var templates = [];
    var current = null;      // the one chosen
    var tried = {};          // the templates read again, once a visit, for the words of their passages
    function isPdf() { return !!current && current.type === 'pdf'; }

    function keeps(written) { return isKept(first(passage(written))); }
    // the same title written several times is one box: its words are those of the first one that has some
    function first(b) {
      var same = (current ? current.tags : []).map(function (w) { var m = GeneTreeDocx.mark(w); return m && m.title ? passage(m.title) : null; }).filter(function (x) { return x && x.key === b.key; });
      return same.filter(function (x) { return x.when.length; })[0] || b;
    }
    // The template as it will be with the boxes as they are: { tags: [those of the passages kept], passages: [those in view, with their depth] }
    function outline() {
      var open = [], out = { tags: [], passages: [] }, on = function () { return open.every(function (o) { return o.on; }); };
      (current ? current.tags : []).forEach(function (written) {
        var m = GeneTreeDocx.mark(written);
        if (!m) { if (on()) out.tags.push(written); return; }
        if (m.other) { if (open.length) open[open.length - 1].on = !open[open.length - 1].on; return; }
        if (m.end) { open.pop(); return; }
        var b = first(passage(m.title));
        if (on() && !out.passages.some(function (x) { return x.key === b.key; })) { b.depth = open.length; b.kept = isKept(b); out.passages.push(b); }
        open.push({ on: isKept(b) });
      });
      return out;
    }

    // The words of the template as they will be in the report: tags filled in, passages inside kept or not
    function rendered(raw) {
      var open = [], out = '', at = 0, on = function () { return open.every(Boolean); };
      raw.replace(/\{\{\s*([^{}]{1,500}?)\s*\}\}/g, function (whole, tag, from) {
        if (on()) out += raw.slice(at, from);
        at = from + whole.length;
        var m = GeneTreeDocx.mark(tag);
        if (!m) { if (on()) { var v = tagValue(tag); out += v.missing ? '[' + parse(tag).name + ']' : v.text; } }
        else if (m.end) open.pop();
        else if (m.other) open.push(!open.pop());
        else open.push(keeps(m.title));
        return '';
      });
      if (on()) out += raw.slice(at);
      return out.replace(/\s+/g, ' ').trim();
    }
    // What a box does: { say: written, instead or not written, lead, text }; null when the words are not known.
    // Unticked, a passage with {{sinon}} writes these other words: it is not only left out.
    function effect(b) {
      var places = (current && current.passages || []).filter(function (x) { return passage(x.title).key === b.key; });
      var pick = function (key) {
        var all = places.map(function (x) { return x[key] === undefined ? null : { lead: rendered(x.lead), text: rendered(x[key]) }; }).filter(function (x) { return x && x.text; });
        return all.length ? { lead: all[0].lead, text: all[0].text, more: places.length > 1 } : null;
      };
      var got = pick(b.kept ? 'text' : 'other');
      if (got) return $.extend(got, { say: b.kept ? 'report_written' : 'report_instead' });
      got = b.kept ? null : pick('text');
      return got && $.extend(got, { say: 'report_not_written' });
    }

    function remember() { try { localStorage.setItem(KEPT, current ? current.id : ''); } catch (e) {} }
    // One or several files chosen -> their templates in the list; the same file again takes the place of the first one
    async function add(list) {
      var said = [], bad = false;
      for (var i = 0; i < list.length; i++) {
        var one = list[i];
        try {
          // the bytes are kept, not the File: Safari does not store one in a private window
          if (one.file) { one.bytes = await one.file.arrayBuffer(); delete one.file; }
          var bytes = await templateBytes(one);
          $.extend(one, await engine(bytes).read(bytes));
          var old = null;
          for (var j = 0; j < templates.length && !old; j++) {
            var other = templates[j];
            if (one.handle && other.handle ? await one.handle.isSameEntry(other.handle) : !one.handle && !other.handle && other.name === one.name) old = other;
          }
          if (old) $.extend(old, one); else {
            if (kind !== 'report') one.section = kind;
            one.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            one.label = one.name.replace(/\.\w+$/, '').replace(/_+/g, ' ');
            templates.push(one);
          }
          current = old || one;
          await store(current);
        } catch (e) { bad = true; said.push(reason(e, one.name)); }
      }
      remember();
      say(said.join(' '), bad ? 'error' : '');
      show();
      return !bad && list.length > 0;
    }
    function pick() {
      if (typeof window.showOpenFilePicker === 'function' && window.self === window.top) {
        return window.showOpenFilePicker({ id: 'genetree-report', multiple: true, types: [{ description: 'Word, PDF', accept: { 'application/pdf': ['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.template': ['.dotx'] } }] })
          .then(function (list) { return add(list.map(function (h) { return { name: h.name, handle: h }; })); },
            function (e) { if (e.name !== 'AbortError') { console.error(e); say(t('report_err_read'), 'error'); } return false; });
      }
      return new Promise(function (resolve) {
        $(P + 'TemplateInput').off('change').on('change', function () {
          var list = Array.prototype.map.call(this.files, function (f) { return { name: f.name, file: f }; });
          this.value = '';
          resolve(add(list));
        }).trigger('click');
      });
    }
    function say(message, how) { $(P + 'Status').text(message).css('color', { ok: 'var(--text-ok)', warn: 'var(--text-warning)', error: 'var(--text-error)' }[how] || 'var(--text-note)'); }
    // The boxes of the template: its own names, and the facts that the tree does not have
    function boxes() {
      var seen = {}, out = [];
      outline().tags.forEach(function (written) {
        var tag = parse(written);
        if (OF_VARIANT[tag.key] || OF_SEX[tag.key] || (tag.known && fact(tag) !== '')) return;
        if (seen[tag.key]) { if (tag.other !== undefined && seen[tag.key].other === undefined) seen[tag.key].other = tag.other; return; }
        seen[tag.key] = tag; out.push(tag);
      });
      return out;
    }
    // Empty, and nothing to write in its place: on yellow here as in the report
    function showMissing() {
      var missing = 0;
      $(P + 'Fields textarea').each(function () {
        var on = $(this).attr('data-default') === undefined && !filled(this.value);
        $(this).toggleClass('report-missing', on);
        if (on) missing++;
      });
      $(P + 'FieldsTitle').text(t(missing ? 'report_fields_missing' : 'report_fields')).toggleClass('report-missing', missing > 0);
      $(P + 'FieldsHint').toggle(missing > 0);
    }
    // The words of the passages of a template added before they were read: at once when the browser allows it, else by the button
    async function readAgain(template, ask) {
      tried[template.id] = true;
      try {
        if (!ask && template.handle && await template.handle.queryPermission({ mode: 'read' }) !== 'granted') return;
        var bytes = await templateBytes(template);
        $.extend(template, await engine(bytes).read(bytes));
        await store(template);
        if (template === current) show();
      } catch (e) { if (ask) say(reason(e, template.name), 'error'); }
    }
    function show() {
      look();
      $(P + '_template').empty().append(templates.map(function (x) { return $('<option>').val(x.id).text(x.label); })).val(current ? current.id : null);
      $(P + 'Templates').toggle(templates.length > 0);
      $(P + 'NoTemplate').toggle(!templates.length);
      ['gene', 'variant', 'carrier'].forEach(function (k) {
        var box = document.getElementById(kind + '_' + k);
        if (document.activeElement !== box) box.value = value(k) || '';
      });
      $(P + 'Genes').empty().append(auto.genes.map(function (g) { return $('<option>').attr('value', g); }));
      var plan = outline(), used = plan.tags.map(function (w) { return parse(w).key; });
      $(P + 'Variant').toggle(used.some(function (k) { return OF_VARIANT[k]; }) || plan.passages.some(function (b) { return b.when.some(isGene); }));
      showPassages(plan.passages.filter(function (b) { return !(b.bySex && /^[MF]$/.test(auto.sex)); }));
      $(P + 'Sentence').toggle(used.indexOf('variation_familiale') >= 0).text(variantSentence() || t('report_no_carrier'));
      var list = boxes(), $fields = $(P + 'Fields'), shape = JSON.stringify(list.map(function (b) { return [b.key, b.name, b.other]; }).concat(load_lang));
      $(P + 'FieldsBox').toggle(list.length > 0);
      if ($fields.data('shape') !== shape) {                            // not while the user types in one of them
        $fields.data('shape', shape).empty().append(list.map(function (b) {
          return $('<label>').append($('<span>').text(b.name.replace(/_/g, ' ')), $('<textarea rows="1" class="form-control">').attr({ 'data-field': b.key, 'data-default': b.other, placeholder: b.other === undefined ? '' : b.other ? t('report_by_default', { text: b.other }) : t('report_optional') }).val(typed(b.key) || ''),
            isPrescriber(b.key) ? $('<small class="report-kept">').text(t('report_prescriber')) : null);
        }));
      }
      $fields.find('textarea').each(function () { if (this !== document.activeElement) this.value = inBox($(this).attr('data-field')) || ''; });   // typed in the other section
      showMissing();
      $(P + 'FieldsHint').text(t(isPdf() ? 'report_pdf_fields_hint' : 'reportFieldsHint'));
      $(P + 'PassagesText').text(t(isPdf() ? 'report_pdf_boxes' : 'reportPassagesText'));
      $(P + 'PassagesHint').text(t(isPdf() ? 'report_pdf_boxes_hint' : 'reportPassagesHint'));
      $(P + 'CreateText').text(t(isPdf() ? 'report_pdf_create' : kind === 'presc' ? 'prescCreateText' : 'reportCreateText'));
      $(P + 'Create i').attr('class', 'fa ' + (isPdf() ? 'fa-file-pdf-o' : 'fa-file-word-o'));
      var fren = 'data/report-templates/' + (fr() ? 'fr' : 'en');
      $(P + 'Example').attr('href', fren + (kind === 'presc' ? '-prescription.pdf' : '-cancer.docx'));
      $(P + 'Example2').attr('href', fren + '-general.docx');
      if ($(P + 'TagsBox').prop('open')) showTags();
    }
    function showPassages(list) {
      var $box = $(P + 'Passages'), shape = JSON.stringify(list.map(function (b) { return [b.key, b.depth]; }));
      $(P + 'PassagesBox').toggle(list.length > 0);
      if ($box.data('shape') !== shape) $box.data('shape', shape).empty().append(list.map(function (b) {   // else the box just ticked would lose the focus
        return $('<div class="report-passage">').css('margin-left', b.depth * 24).append(
          $('<label>').append($('<input type="checkbox">').attr({ 'data-passage': b.key, 'aria-describedby': kind + 'Words_' + b.key }), $('<span>').text(b.title)),
          $('<div class="report-words">').attr('id', kind + 'Words_' + b.key));
      }));
      list.forEach(function (b, i) {
        var $one = $box.children().eq(i), e = effect(b);
        $one.find('input').prop('checked', b.kept);
        $one.find('.report-words').toggle(!!e).toggleClass('report-off', !!e && e.say === 'report_not_written').empty();
        if (!e) return;
        var lead = e.lead.length > 60 ? '…' + e.lead.slice(-60).replace(/^\S*\s/, ' ').trim() : e.lead, text = e.text.length > 180 ? e.text.slice(0, 180).replace(/\s\S*$/, '') + '…' : e.text;
        $one.find('.report-words').append($('<span class="report-say">').text(t(e.say) + ' '), document.createTextNode(fr() ? '«\u00a0' : '"'), document.createTextNode(lead ? lead + ' ' : ''),
          $('<strong>').text(text), document.createTextNode((fr() ? '\u00a0»' : '"') + (e.more ? ' ' + t('report_elsewhere') : '')));
      });
      var unknown = list.length > 0 && !current.passages;
      $(P + 'PassagesHint').toggle(!unknown);
      $(P + 'WordsShow').toggle(unknown);
      if (unknown && !tried[current.id]) readAgain(current, false);
    }
    function showTags() {
      $(P + 'Tags').empty().append(Object.keys(TAGS).filter(function (k) { return fr() || k !== 'e'; }).map(function (k) {
        var v = tagValue(k), text = v.missing ? t('report_to_complete') : v.text === '' ? t('report_nothing') : v.text.length > 160 ? v.text.slice(0, 160) + '…' : v.text;
        return $('<tr>').append($('<td>').append($('<code>').text('{{' + (fr() ? k : ENGLISH[k] || k) + '}}')), $('<td>').text(text).toggleClass('report-missing', !!v.missing));
      }));
    }
    async function create() {
      if (!current && !(await pick())) return;
      var template = current;
      say(t(kind === 'presc' ? 'presc_working' : 'report_working'), '');
      try {
        var bytes = await templateBytes(template), tool = engine(bytes), now = await tool.read(bytes), tags = now.tags, words = JSON.stringify(template.passages);
        template.passages = now.passages;
        if (tags.join('\n') !== template.tags.join('\n')) {              // changed in Word since: its new boxes first
          var asked = function () { return boxes().concat(outline().passages).map(function (b) { return b.key; }); }, before = asked();
          template.tags = tags;
          await store(template);
          show();
          if (asked().some(function (k) { return before.indexOf(k) < 0; })) return say(t('report_new_boxes'), 'warn');
        } else if (JSON.stringify(now.passages) !== words) await store(template);
        show();
        var result = await tool.fill(bytes, tagValue, keeps), id = '', kept = outline().passages.filter(function (b) { return b.kept && !b.bySex; }), pdf = isPdf();
        try { id = familyIdentifier(hot.getSourceData()); } catch (e) {}
        var link = document.createElement('a'),
          // several forms for one person: the name of the template tells them apart
          name = (pdf || kind === 'presc' ? template.label.replace(/[^\p{L}\d]+/gu, '_').replace(/^_+|_+$/g, '') || 'Document' : t('report_file')) + '_' + (id ? id + '_' : '') + getFormattedTime() + (pdf ? '.pdf' : '.docx');
        link.href = URL.createObjectURL(result.blob);
        link.download = name;
        document.body.appendChild(link); link.click(); document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
        var names = function (list) { return braces(list.map(function (w) { return parse(w).name; }).filter(function (n, i, all) { return all.indexOf(n) === i; })); };
        say(t('report_done', { file: name }) + (kept.length ? ' ' + t(pdf ? 'report_pdf_ticked' : 'report_kept', { titles: kept.map(function (b) { return b.title; }).join(' ; ') }) : '') + (result.missing.length ? ' ' + t(pdf ? 'report_pdf_missing' : 'report_missing', { tags: names(result.missing) }) : '') + (result.byDefault.length ? ' ' + t('report_default', { tags: names(result.byDefault) }) : '') +
          (pdf && result.tooLong.length ? ' ' + t('report_pdf_long', { tags: names(result.tooLong) }) : '') + (pdf && result.changed.length ? ' ' + t('report_pdf_letters', { tags: names(result.changed) }) : ''),
          result.missing.length || result.byDefault.length || (pdf && result.tooLong.length + result.changed.length) ? 'warn' : 'ok');
      } catch (e) { say(reason(e, template.name), 'error'); }
    }

    function rename(on) {
      $(P + 'Name').toggle(on).val(current ? current.label : '');
      $(P + '_template').toggle(!on);
      if (on) $(P + 'Name').trigger('focus').trigger('select');
    }

    $(P + '_template').on('change', function () { var id = this.value; current = templates.filter(function (x) { return x.id === id; })[0] || null; remember(); say('', ''); show(); });
    $(P + 'Fields').on('input', 'textarea', function () { type($(this).attr('data-field'), this.value); showMissing(); later(); });
    $(P + 'Passages').on('change', 'input', function () { ticked[$(this).attr('data-passage')] = this.checked; showAll(); });
    $(P + 'WordsShow').on('click', function () { if (current) readAgain(current, true); });
    $(P + 'Rename').on('click', function () { rename(true); });
    $(P + 'Name').on('keydown', function (e) { if (e.key === 'Escape') rename(false); if (e.key === 'Enter') this.blur(); }).on('blur', function () {
      if (!$(this).is(':visible')) return;
      if (current && filled(this.value)) { current.label = this.value.trim(); store(current); }
      rename(false); show();
    });
    $(P + 'Remove').on('click', function () {
      if (!current) return;
      var gone = current;
      gtConfirm(t('report_remove'), t('report_remove_ask', { name: gone.label }), function () {
        templates.splice(templates.indexOf(gone), 1);
        current = templates[0] || null;
        remember(); say('', ''); show();
        database('readwrite', function (s) { return s.delete(gone.id); }).catch(function () {});
      });
    });
    ['gene', 'variant', 'carrier'].forEach(function (k) {
      $(P + '_' + k).on('input', function () {
        chosen[k] = this.value;
        if (k === 'gene') delete chosen.carrier;                       // the carriers of that gene
        showAll();
      });
    });
    $(P + 'Add').on('click', pick);
    $(P + 'Create').on('click', create);
    $(P + 'TagsBox').on('toggle', show);

    return {
      show: show,
      forget: function () { $(P + 'Fields').removeData('shape'); $(P + '_gene, ' + P + '_variant, ' + P + '_carrier').val('').trigger('blur'); say('', ''); },   // also the one being typed in
      load: function (all) {
        var last = '';
        try { last = localStorage.getItem(KEPT); } catch (e) {}
        templates = all.filter(function (x) { return (x.section || 'report') === kind; }).concat(templates);
        current = current || templates.filter(function (x) { return x.id === last; })[0] || templates[0] || null;
        show();
      }
    };
  }

  // The section of the prescription: the markup of the report, with its own ids and words
  function own(id) { return id === 'title_report' ? 'title_presc' : id.replace(/^report/, 'presc'); }
  function prescriptionBlock() {
    var $block = $('#reportBlock').clone();
    $block.attr({ id: 'prescBlock', 'data-gt-section': 'prescription' }).find('.report-word-only').remove();
    $block.find('*').each(function () {
      var el = this;
      if ($(el).hasClass('lang')) $(el).removeClass('lang').attr('data-text', el.id);
      ['id', 'for', 'list', 'aria-labelledby', 'aria-describedby'].forEach(function (a) { if (el.hasAttribute(a)) el.setAttribute(a, own(el.getAttribute(a))); });
    });
    $('#reportBlock').before($block);
  }
  function showWords() {
    $('#prescBlock [data-text]').each(function () { var id = $(this).attr('data-text'); $(this).text(t(lang[own(id)] !== undefined ? own(id) : id)); });
  }
  function showAll() { showWords(); sections.forEach(function (s) { s.show(); }); }
  function forget() {
    chosen = {}; fields = {}; ticked = {};
    sections.forEach(function (s) { s.forget(); });
    later();
  }
  var timer = null;
  function later() { clearTimeout(timer); timer = setTimeout(showAll, 300); }

  $(function () {
    if (!document.getElementById('reportBlock') || typeof hot === 'undefined') return;
    prescriptionBlock();
    sections = [section('presc'), section('report')];
    $(document).on('gtFamilyReplaced gtReset', forget).on('input', '#story', later);   // never the variant of the family before
    ['afterChange', 'afterRemoveRow', 'afterCreateRow'].forEach(function (h) { hot.addHook(h, later); });
    var previous = window.onLanguageChanged;
    window.onLanguageChanged = function () { if (typeof previous === 'function') previous.apply(this, arguments); showAll(); };
    showAll();
    database('readonly', function (s) { return s.getAll(); }).then(function (all) {
      all.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
      sections.forEach(function (s) { s.load(all); });
    }, function () {});
  });

  window.gtReport = { value: tagValue, show: showAll, tags: TAGS };
})(jQuery);
