// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'fr') {
// "0 an", "1 an", "2 ans"
function enAns(age) { return age + (Number(age) < 2 ? ' an' : ' ans'); }
// The age of a person: "8 mois" (from the date of birth, before two years: storyPeople), "moins d'un an", "12 ans"
function ageWords(p) {
  if (typeof p.about === 'string') return p.about;       // before one year, as it was said: "8 mois" (storyNotes, js/main.js)
  if (given(p.months)) return p.months < 1 ? "moins d'un mois" : p.months + ' mois';
  return Number(p.age) === 0 ? "moins d'un an" : (p.about ? 'environ ' : '') + enAns(p.age);
}
// the disease a person died of (text "d'un …"), found at the age of the death only
function allDeath(p, ages) { return p.hasOwnProperty('status') && given(p.age) && ages.length === 1 && String(ages[0]).trim() === String(p.age).trim(); }
function given(v) { return v !== undefined && v !== null && String(v) !== ''; }
// "à 45 ans", "avant 1 an" (an age of 0)
function atAge(age, about) { return typeof about === 'string' ? 'à ' + about : Number(age) === 0 ? 'avant 1 an' : (about ? 'vers ' : 'à ') + enAns(age); }
// "Madame DUPONT"; a child has no title
// A first name alone ("Monique") has none either
function titled(p) { return (storyMinor(p) || firstNameOnly(p) ? '' : dico.civil[p.sex] + ' ') + p.civil_name; }
function firstNameOnly(p) { let parts = civilNameParts(p); return given(p.civil_name) && !parts.last; }

// The diseases of a person. text_pos: words ending with "d'un " ("dans le cadre d'un ", "décédé d'un "), or {past, present}:
// "a présenté un cancer du sein à 52 ans" for what is over (a cancer, an accident: storyPastDisease), "présente une
// épilepsie diagnostiquée à 3 ans" for the others; {past} alone (someone deceased): all in the past
// keys (optional): these diseases only
function getPatho(obj, i,text_neg, text_pos, keys) {
  keys = keys || storyDiseases(obj[i]);
  let tag = '_diagnosis_age',
      comment = (String(obj[i].comment == null ? '' : obj[i].comment).trim() ? ' ('+obj[i].comment+')' : '')   // an empty comment: no "()"
  if (!keys.length) return text_neg + comment

  let of = typeof text_pos === 'string', allPast = !of && text_pos.present === undefined, past = [], present = [];
  keys.forEach(function (key) {
    let out = key.substring(0, key.length - tag.length),
        ages = splitDiagnosisAges(obj[i][key]),            // the same disease twice: "56, 62"
        n = ages.length,
        label = cleanDiseaseText(out), noun = nounOf(label), over = storyPastDisease(out) || storyPastDisease(label),
        fem = noun.fem, plural = n > 1 || noun.art == 'des',
        det = (n > 1 ? inWords(n) : noun.art), result;
    if (n > 1) label = pluralDisease(label);
    // "d'une tumeur", "de deux mélanomes", "de polypes"
    result = !of ? det + ' ' + label
      : det == 'des' ? (/^[aeiouyàâéèêëîïôœ]/i.test(label) ? "d'" : 'de ') + label
      : (/^une?$/.test(det) ? "d'" : 'de ') + det + ' ' + label;
    // the ages; a year alone (no year of birth): "en 2001"; the words typed: "vers 50 ans", " (âge : enfance)"
    let told = storyDiagnosisAges(ages), known = told.ages, unknown = n - known.length - told.years.length - told.words.length, when = [];
    if (known.length) {
      let years = known.length == n ? storyDiagnosisYears(obj[i], out, known) : null;
      when.push((years ? " en " + joinEt(years) + ',' : '') + ' ' + (known.length > 1 ? 'à ' + joinEt(known) + " ans" : atAge(known[0], storyAboutDiagnosis(obj[i], known[0]) || (!!years && given(obj[i].worked_yob)))));
    }
    if (told.years.length) when.push(' en ' + joinEt(told.years));
    told.words.forEach(function (w) { when.push(/^(?:vers|environ|avant|après|entre)\s.*\d$/i.test(w) ? ' ' + w + ' ans' : ' (âge : ' + w + ')'); });
    if (when.length) {
      // "décédé à 62 ans d'une maladie de Huntington": the same age is not told twice, nor as the age of the diagnosis (a cancer: D1)
      if (of && allDeath(obj[i], ages) && !STORY_CANCER.test(out) && !STORY_CANCER.test(label)) when = [];
      else if (of || !over) result += " diagnostiqué" + (fem ? 'e' : '') + (plural ? 's' : '');
      result += when.join(' et');
      if (unknown > 0) result += (unknown > 1 ? ' et à des âges inconnus' : ' et à un âge inconnu');
    }
    (of || over || allPast ? past : present).push(result);
  });
  if (of) return text_pos.replace(/d'un $/, '') + joinEt(past) + comment
  return [past.length ? text_pos.past + joinEt(past) : '', present.length ? text_pos.present + joinEt(present) : '']
    .filter(Boolean).join(' et') + comment
}

// "BRCA1+ (c.68_69del, classe 5)", "variation de signification incertaine de PALB2", "négatif pour BRCA2", "en cours pour ATM"
function genesText(genes) {
  let more = function (g) { return genes.more[g] ? ' (' + genes.more[g] + ')' : ''; };
  return genes.pos.map(function (g) { return g + '+' + more(g); })
    .concat(genes.vus.map(function (g) { return 'variation de signification incertaine de ' + g + more(g); }))
    .concat(genes.neg.length ? ['négatif pour ' + joinEt(genes.neg)] : [], genes.wait.length ? ['en cours pour ' + joinEt(genes.wait)] : [],
      genes.panel ? ['panel oncogénétique ' + (genes.panel === 'N' ? 'négatif' : 'en cours')] : []).join(', ');
}
// after a relative in a list: " (BRCA1+)"
function genesInline(p) { let words = genesText(storyGenes(p)); return words ? ' (' + words + ')' : ''; }

// the operations, the MMR and MSI of the tumours, the polyps (js/oncology.js): "Chirurgie : annexectomie bilatérale à 42 ans."
function oncoText(p) { return gtOnco.sentences(p).join(' '); }
// the same when nothing else is known: " : chirurgie, annexectomie bilatérale à 42 ans."
function oncoAlone(p) { let t = oncoText(p); return ' : ' + t.charAt(0).toLowerCase() + t.slice(1).replace(' : ', ', '); }

// "56", "56 et 62", "45, 56 et 62"
function joinEt(list) {
  return list.length < 2 ? String(list[0]) : list.slice(0, -1).join(', ') + ' et ' + list[list.length - 1];
}

// "mélanome" -> "mélanomes", "cancer du côlon" -> "cancers du côlon", "tumeur cérébrale" -> "tumeurs cérébrales"
function pluralDisease(label) {
  let words = String(label).split(' '), stop = false;
  return words.map(function (w) {
    if (stop || /^(de|du|des|d'.*|l'.*|à|au|aux|et|ou|en)$/i.test(w)) { stop = true; return w; }
    return /[sxz]$/i.test(w) ? w : w + 's';
  }).join(' ');
}

// The article and the gender of a disease: "un cancer", "une épilepsie", "des polypes". Read by frenchNoun
// (js/phenotype-letter.js, checked on the names of HPO and Orphanet); the short list below is for the pages without it
var FEMININE_ACRONYMS = /^(SEP|HTA|HTAP|BPCO|DMLA|LAM|LAL|LMC|LLC|LMMC|PAF|MAP|SLA|RCH|MICI|IRC|DI|DT)$/;
function nounOf(label) {
  label = String(label).replace(/_/g, ' ');
  let first = label.split(' ')[0], E = typeof GeneTreePhenotype === 'undefined' ? null : GeneTreePhenotype;
  if (FEMININE_ACRONYMS.test(first)) return {art: 'une', fem: true};
  let noun = E && E.frenchNoun ? E.frenchNoun(label) : null;
  if (noun) return noun;
  first = first.toLowerCase();
  if (/^(polypes|tumeurs|lésions)$/.test(first)) return {art: 'des', fem: first != 'polypes'};
  let fem = /^(tumeur|lésion|lesion|déficience|deficience|démence|demence)$|(ie|ose|ite)$/.test(first);
  return {art: fem ? 'une' : 'un', fem: fem};
}

// Has the person a disease (an age at diagnosis key)?
function hasPatho(o) {
  return Object.keys(o).some(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; });
}

// A deceased relative with a disease, in a list: ", décédée à 57 ans, ayant présenté un cancer de l'ovaire à 54 ans"; "décédé
// à 80 ans d'un infarctus" when it was found at the age of death (storyDeathCause, js/main.js). Without a disease: "(décédé)"
function diedIll(o) {
  return o.hasOwnProperty('status') && hasPatho(o);
}
// what follows the death: the cause, then the other diseases, introduced by `had`
function deathDiseases(obj, i, had) {
  let cause = storyDeathCause(obj[i]), others = storyDiseases(obj[i]).filter(function (k) { return cause.indexOf(k) < 0; }), silent = [Object.assign({}, obj[i], {comment: ''})];
  if (!cause.length) return getPatho(obj, i, '', {past: had});
  if (!others.length) return getPatho(obj, i, '', " d'un ");
  return getPatho(silent, 0, '', " d'un ", cause) + getPatho(obj, i, '', {past: had}, others);
}

// Related parents: "une sœur (mère de la consultante)", who has a line of her own (storyFamily, js/main.js)
var DIRECT = {father: 'père', mother: 'mère', gpp: 'grand-père paternel', gmp: 'grand-mère paternelle', gpm: 'grand-père maternel', gmm: 'grand-mère maternelle'};
function directText(obj, what) {
  let i = getIndexRow(obj), sex = i === undefined ? '' : obj[i].sex;
  if (what == 'index') return {M: 'le consultant', F: 'la consultante'}[sex] || 'la personne vue';
  return DIRECT[what] + ' ' + ({M: 'du consultant', F: 'de la consultante'}[sex] || 'de la personne vue');
}

// What the boxes of the sheet say (storyMarks, js/main.js): "est adoptée", "est conductrice, à l'état hétérozygote", "est donneur de sperme"
function marksList(p) {
  let m = storyMarks(p), fem = p.sex == 'F', e = dico.accord[p.sex], out = [],
      copy = {het: ", à l'état hétérozygote", hom: ", à l'état homozygote", compound_het: ", à l'état hétérozygote composite"}[m.copy] || '',
      donor = {M: 'donneur', F: 'donneuse', U: 'donneur(se)'}[p.sex];
  if (m.adopted) out.push(m.adopted == 'in' ? 'adopté' + e : 'confié' + e + " à l'adoption");
  if (m.carrier) out.push({M: 'conducteur', F: 'conductrice', U: 'conducteur ou conductrice'}[p.sex] + copy);
  if (m.donor) out.push(m.donor == 'surrogate' ? 'gestatrice (gestation pour autrui)' : donor + {sperm: ' de sperme', egg: " d'ovocytes", embryo: " d'embryon"}[m.donor]);
  return out;
}
function marksText(p) { let list = marksList(p); return list.length ? ' ' + dico.etre[p.hasOwnProperty('status') ? 'décés' : 'vie'] + ' ' + joinEt(list) : ''; }
// a couple with no children because of an infertility, the reason when it is written (storyFamily, js/main.js)
function infertileText(p) { return 'infertilité du couple' + (p.infertile ? ' : ' + p.infertile : ''); }
// "née d'un don de sperme", "né par gestation pour autrui"
function giftWords(p) {
  return dico.naissance[p.sex] + {sperm: " d'un don de sperme", egg: " d'un don d'ovocytes", embryo: " d'un don d'embryon", surrogate: ' par gestation pour autrui'}[p.gift];
}
function marksInline(p, twin) {
  let list = marksList(p);
  if (p.infertile !== undefined) list.push(infertileText(p));
  if (twin) list.push(({M: 'jumeau', F: 'jumelle'}[p.sex] || 'jumeau ou jumelle') + ({mztwin: ' monozygote', dztwin: ' dizygote'}[twin] || ''));
  return list.length ? ' (' + list.join(', ') + ')' : '';
}

// the children told with one of their parents: with the other one, in another line, they are not told as other people
var toldWith = {};

// A list of relatives: "un frère né en 1981 (45 ans), une sœur". words: dico.fratrie or dico.enfant; suffix: " de père";
// more: what follows each one (the children of a brother). Those whose sex is not given and of whom nothing is known are
// counted at the end; self: the person whose brothers and sisters these are, for "une sœur jumelle dizygote". The count: "deux frères ou sœurs", "un autre enfant" (their brothers and sisters: shortFrat)
// of: the row of the parent, for a list of children
// Several people in one symbol ("3", "n"; family.expandGroups): "trois frères (45 ans)", "plusieurs filles"
function groupWords(p, words, suffix, details, children) {
  let noun = p.sex == 'U' ? (children ? 'enfants' : 'frères ou sœurs') : words[p.sex].split(' ')[1].replace(/([^s])$/, '$1s');
  return (p.groupSize === 'n' ? 'plusieurs' : inWords(p.groupSize)) + ' ' + noun + suffix +
    details.replace(/(^|[\s(])((?:né|décédé|adopté|confié)(?:e|\(e\))?|conducteur|conductrice)(?![\wÀ-ÿ(])/g, '$1$2s');
}
// "deux", or "au moins deux" with a group whose number is not known
function atLeast(obj, list, n) { return (list.some(function (k) { return obj[k].groupSize === 'n'; }) ? 'au moins ' : '') + inWords(n); }
function relativesList(obj, list, words, suffix, more, self, of) {
  let told = [], unknown = 0, other = false, children = words === dico.enfant, groups = {}, pairs = {};
  // two twins of whom the same is known: "deux frères jumeaux monozygotes nés en 2024 (3 ans)"
  let detailsOf = function (k, kind) {
    let ill = diedIll(obj[k]), civil = textCivil(obj, k, ill);
    return civil + marksInline(obj[k], kind) + (obj[k].gift && suffix ? ' (' + giftWords(obj[k]) + ')' : '') + (ill ? deathText(obj, k, civil) + deathDiseases(obj, k, ', ayant présenté ')
          : getPatho(obj, k, '', {past: ' ayant présenté ', present: ' présentant '}))
          + phenoInline(obj[k]) + genesInline(obj[k]) + gtOnco.inline(obj[k]) + (more ? more(k) : '');
  };
  list.forEach(function (k, n) {
    if (obj[k].direct || obj[k].groupOf !== undefined || pairs[k] !== undefined || (self && storyTwin(self, obj[k])) || !/^[MF]$/.test(obj[k].sex)) return;
    let same = list.slice(n + 1).filter(function (j) { return storyTwin(obj[k], obj[j]); });
    if (same.length !== 1 || obj[same[0]].sex !== obj[k].sex || obj[same[0]].direct || detailsOf(k, '') !== detailsOf(same[0], '') || diedIll(obj[k]) || hasPatho(obj[k]) || obj[k].letter) return;
    pairs[k] = storyTwin(obj[k], obj[same[0]]); pairs[same[0]] = '';
  });
  list.forEach(function (k) {
    if (pairs[k] === '') return;
    if (pairs[k]) {
      if (of !== undefined) toldWith[obj[k].name] = of;
      told.push('deux ' + words[obj[k].sex].split(' ')[1].replace(/([^s])$/, '$1s') + (obj[k].sex === 'M' ? ' jumeaux' : ' jumelles') + ({mztwin: ' monozygotes', dztwin: ' dizygotes'}[pairs[k]] || '') + (suffix || '')
        + detailsOf(k, '').replace(/(^|[\s(])((?:né|décédé|adopté|confié)e?|conducteur|conductrice)(?![\wÀ-ÿ(])/g, '$1$2s'));
      return;
    }
    if (obj[k].direct) { told.push(words[obj[k].sex] + (suffix || '') + ' (' + directText(obj, obj[k].direct) + ')'); return; }
    let twin = self ? storyTwin(self, obj[k]) : '',
        details = detailsOf(k, twin ? '' : storyTwinIn(obj, list, k));
    if (obj[k].groupOf !== undefined && (details || suffix || obj[k].groupSize === 'n')) {
      if (groups[obj[k].groupOf]) return;
      groups[obj[k].groupOf] = true;
      if (of !== undefined && toldWith[obj[k].name] !== undefined && toldWith[obj[k].name] !== of) { told.push(groupWords(obj[k], words, '', ' (déjà cités)', children)); return; }
      toldWith[obj[k].name] = of;
      told.push(groupWords(obj[k], words, suffix || '', details, children));
      return;
    }
    if (of !== undefined && details) {
      if (toldWith[obj[k].name] === undefined) toldWith[obj[k].name] = of;
      else if (toldWith[obj[k].name] !== of) { told.push(words[obj[k].sex] + ' (déjà cité' + dico.accord[obj[k].sex] + ')'); return; }
    }
    if (twin) {
      told.push(({M: 'un frère jumeau', F: 'une sœur jumelle'}[obj[k].sex] || 'un jumeau ou une jumelle') + ({mztwin: ' monozygote', dztwin: ' dizygote'}[twin] || '') + (suffix || '') + details);
      return;
    }
    if (obj[k].sex == 'U' && !details && !suffix) { unknown++; return; }
    if (obj[k].sex == 'U') other = true;
    told.push(words[obj[k].sex] + (suffix || '') + details);
  });
  if (unknown) told.push(unknown > 1 ? inWords(unknown) + (children ? (other ? ' autres' : '') + ' enfants' : ' frères ou sœurs')
    : children ? (other ? 'un autre enfant' : 'un enfant') : words.U);
  return told.join(', ');
}

// ", décédée à 45 ans" / " décédé", written after the year of birth (textCivil(..., true))
function deathText(obj, k, civil) {
  let sex = obj[k].sex;
  return (civil.trim() != '' ? ',' : '') + ' ' + dico.décés[sex]
    + (obj[k].age != '' && obj[k].age != null ? ' ' + atAge(obj[k].age, obj[k].about) : '');
}

  // ---------- phenotype (HPO, Orphanet): js/phenotype-letter.js ----------
  // Each person with a record gets `letter`; what the record holds is taken out of the diseases, so that a sign
  // is told once, in its own sentence, and not as a cancer ("suivie pour un scoliose")
  function withPhenotypes(obj) {
    let E = typeof GeneTreePhenotype === 'undefined' ? null : GeneTreePhenotype;   // not loaded on the pages of docs/
    if (!E || !E.letterRecord) return obj;
    return obj.map(function (p) {
      if (!p.phenotype) return p;
      let o = Object.assign({}, p), tag = '_diagnosis_age',
          keys = Object.keys(o).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }),
          L = E.letterRecord(p.phenotype, keys.map(function (k) { return {name: k.slice(0, -tag.length), age: o[k]}; }), p.comment);
      keys.forEach(function (k) { if (L.covers(k.slice(0, -tag.length))) delete o[k]; });
      if (L.record) o.letter = L.record;
      return o;
    });
  }
  function hasSigns(p) { return !!p.letter && GeneTreePhenotype.letterHasPresent(p.letter); }
  function phenoText(p, options) {
    if (!p.letter) return '';
    return GeneTreePhenotype.letterText(p.letter, Object.assign({
      lang: 'fr',
      escape: function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
      code: function (id) { return '<span class="story-code"> [' + id + ']</span>'; }   // shown or hidden by the box "Codes"
    }, options));
  }
  function spaced(a, b) { return b ? a + ' ' + b : a; }
  // in a list of brothers, sisters or children: " présentant…"
  function phenoInline(p) {
    if (!p.letter) return '';
    let words = phenoText(p, {inline: true, past: p.hasOwnProperty('status'), after: hasPatho(p), comma: GeneTreePhenotype.letterComma});
    // "présentant une épilepsie et une scoliose", not "présentant une épilepsie et présentant une scoliose"
    return !p.hasOwnProperty('status') && !storyDiseases(p).every(storyPastKey) ? words.replace(/^ et présentant /, ' et ') : words;
  }
  // the pregnancies are only counted in the letter: those with signs are told after the count
  function fetusText(obj, father, mother, self) {
    return obj.filter(function (p) {
      if (!p.letter || p.name == self || p.hasOwnProperty('noparents')) return false;
      let parent = father === undefined ? (p.father == mother || p.mother == mother) : (p.father == father || p.mother == mother);
      return parent && (p.miscarriage || p.termination || p.stillbirth || p.ectopic || isStoryPregnancy(p));
    }).map(function (p) {
      let kind = p.termination ? lang.termination : p.stillbirth ? lang.stillbirth : p.ectopic ? lang.ectopic : p.miscarriage ? lang.miscarriage : lang.pregnancy;
      return phenoText(p, {subject: 'Un fœtus (' + kind + ')', past: !!(p.termination || p.stillbirth || p.miscarriage || p.ectopic)}) + '.';
    }).join(' ');
  }

function buildStoryText(obj) { //Meta function to build story
    obj = storyNotes(withPhenotypes(typeof storyPeople === 'function' ? storyPeople(obj) : obj));
    toldWith = {};
  // No index case ticked (a file from another program): person 1, else the first row
  let indexRow = getIndexRow(obj);
  if (indexRow === undefined) indexRow = getRowByName(obj, 1);
  if (indexRow === undefined) indexRow = 0;
  if (!obj[indexRow]) return '';
  // An index case without parents is tied to stand-in parents (noparents): none written
  let noParents = obj[indexRow].hasOwnProperty('noparents'),
      text,
      father = noParents ? undefined : getRowByName(obj, obj[indexRow].father),
      mother = noParents ? undefined : getRowByName(obj, obj[indexRow].mother);

  // An index case or a parent without parents in the table (a GEDCOM file): lines left out
  if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gpp = getRowByName(obj, obj[father].father);
  if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gmp = getRowByName(obj, obj[father].mother);
  if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gpm = getRowByName(obj, obj[mother].father);
  if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gmm = getRowByName(obj, obj[mother].mother);
  
  text = textIndex(obj, indexRow);
  // the pregnancy and the birth of the index case (js/birth.js), then the neurodevelopment (js/neurodev.js)
  if (typeof gtBirth !== 'undefined' && obj[indexRow].birth) text += ' ' + gtBirth.narrative(obj[indexRow].birth, 'fr', gtMeasures.assigned(obj[indexRow]));
  if (typeof gtNeurodev !== 'undefined' && obj[indexRow].neurodev) text += ' ' + gtNeurodev.narrative(obj[indexRow].neurodev, 'fr');
  text += partnersText(obj, indexRow) + '<br>';
  if (obj[indexRow].related && obj[indexRow].related.parents) text += '<br>Ses parents sont apparentés' + kinWords(obj[indexRow].related.parents) + '.';
  // adopted by two women, two men
  let both = father !== undefined && mother !== undefined && obj[father].sex === obj[mother].sex ? obj[father].sex : '',
      words = {F: ['Une de ses mères', 'Son autre mère'], M: ['Un de ses pères', 'Son autre père']}[both] || ['Son père', 'Sa mère'];
  // a donor, a surrogate is not "son père", "sa mère"
  [father, mother].forEach(function (r, n) {
    if (r === undefined) return;
    let gift = storyMarks(obj[r]).donor, who = words[n];
    if (gift) {
      who = {sperm: 'Le donneur de sperme', egg: "La donneuse d'ovocytes", embryo: obj[r].sex == 'F' ? "La donneuse de l'embryon" : "Le donneur de l'embryon", surrogate: 'La gestatrice'}[gift];
      obj = obj.slice(); obj[r] = Object.assign({}, obj[r], {donor_type: ''});
    }
    text += '<br>' + who + textline(obj, r);
  });

  let toldSiblings = [];
  // a grandparent with nothing to tell has no line; "ne présente pas de pathologie cancéreuse" is not written for them
  [[gpp, "Son grand-père paternel"], [gmp, "Sa grand-mère paternelle"], [gpm, "Son grand-père maternel"], [gmm, "Sa grand-mère maternelle"]].forEach(function (g) {
    let line = g[0] === undefined ? '' : textline(obj, g[0], 'grandparent');
    // two sisters, the grandmothers of the same person: told once, by the first of them
    let sibs = line ? storySiblings(obj, g[0]) : [];
    if (/^ est issue? d'une fratrie/.test(line) && sibs.length && sibs.every(function (k) { return toldSiblings.indexOf(k) >= 0; })) line = '';
    if (line) toldSiblings.push(g[0]);
    if (line) text += '<br>' + (!/^[MF]$/.test(both) ? g[1] : /père/.test(g[1]) ? 'Un de ses grands-pères' : 'Une de ses grands-mères') + line;
  });
  // the more distant relatives, only those with a disease
  distantRelatives(obj, indexRow, hasSigns).forEach(function (r) { text += '<br>' + distantLabel(obj, r) + textline(obj, r.row, 'distant'); });

  if (obj.some(function (p) { return p.letter; })) text = text.split('<br>').map(GeneTreePhenotype.finishList).join('<br>');
  // Final polishing
  text = text.replace(/ \) \(/g, ''); //remove ") ("
  text = text.replace(/  /g, ' '); //replace double space by simple space
  text = text.replace(/ de environ /g, " d'environ "); //"âgé d'environ 60 ans"
  text = text.replace(/\) \(/g, ', '); //replace ) (  by ", "
  text = text.replace(/un enfant : /g, ''); //remove "un enfant : " 
  return text;
}

// " (cousins germains)", '' when only the box "Consanguins" says it, or for distant relatives
function kinWords(k) {
  let words = {'0-1': k.elder == 'F' ? 'mère et fils' : 'père et fille', '0-2': k.elder == 'F' ? 'grand-mère et petit-fils' : 'grand-père et petite-fille', '1-3': k.elder == 'F' ? 'grand-tante et petit-neveu' : 'grand-oncle et petite-nièce', '1-1': k.full ? 'frère et sœur' : 'demi-frère et demi-sœur', '1-2': k.elder == 'F' ? 'tante et neveu' : 'oncle et nièce',
    '2-2': k.double ? 'doubles cousins germains' : k.full ? 'cousins germains' : 'demi-cousins germains', '2-3': "cousins germains à une génération d'écart", '3-3': 'cousins issus de germains'}[k.up + '-' + k.down];
  return words ? ' (' + words + ')' : '';
}
// The partners of the index case: related to him or her, a disease, a sign, a genetic test, a comment; none without
// anything to tell. "Elle est apparentée à son conjoint (cousins germains). Son conjoint est né en 1994 (32 ans). Il présente…"
function partnersText(obj, i) {
  let p = obj[i], list = (p.partners || []).map(function (n) { return getRowByName(obj, n); }).filter(function (r) { return r !== undefined; }), out = '';
  // a donor, a surrogate: not a partner. "Don de sperme : un fils, une grossesse en cours.", then what is known of him or her
  let art = function (r) { return storyMarks(obj[r]).donor; }, ART = {sperm: ['Don de sperme', 'le donneur'], egg: ["Don d'ovocytes", 'la donneuse'], embryo: ["Don d'embryon", obj[i].sex == 'M' ? 'la donneuse' : 'le donneur'], surrogate: ['Gestation pour autrui', 'la gestatrice']},
      couples = list.filter(function (r) { return !art(r); }).length;
  list.forEach(function (r) {
    let gift = ART[art(r)];
    if (gift) {
      let n = storyArtChildren(obj, p, obj[r]), some = function (k, one, many) { return n[k] ? [n[k] > 1 ? inWords(n[k]) + ' ' + many : one] : []; },
          kids = some('M', 'un fils', 'fils').concat(some('F', 'une fille', 'filles'), some('U', 'un enfant', 'enfants'), some('P', 'une grossesse en cours', 'grossesses en cours'));
      out += '<br>' + gift[0] + (kids.length ? ' : ' + joinEt(kids) : '') + '.';
      obj = obj.slice(); obj[r] = Object.assign({}, obj[r], {donor_type: ''});
    }
    let q = obj[r], fem = q.sex == 'F', kin = p.related && p.related[q.name],
        who = gift ? gift[1] : couples > 1 ? (fem ? 'une de ses conjointes' : 'un de ses conjoints') : (fem ? 'sa conjointe' : 'son conjoint');
    if (kin) out += '<br>' + dico.pronom[p.sex] + ' est apparenté' + ({M: '', F: 'e', U: '(e)'})[p.sex] + ' à ' + who + kinWords(kin) + '.';
    let line = '';
    if (hasPatho(q) || hasSigns(q) || genesText(storyGenes(q)) || oncoText(q) || marksList(q).length || String(q.comment == null ? '' : q.comment).trim())
      line = '<br>' + who.charAt(0).toUpperCase() + who.slice(1) + textline(obj, r, hasPatho(q) || hasSigns(q) || genesText(storyGenes(q)) || oncoText(q) ? 'distant' : 'grandparent').replace(/ (?:Il|Elle) est issue? d'une fratrie.*$/, '');
    out += line;
    // the partner's own family; with several partners, "d'un de ses conjoints", then "de ce conjoint"
    partnerRelatives(obj, i, r, hasSigns).forEach(function (f, n) {
      let whose = gift ? (gift[1].indexOf('le ') === 0 ? ' du ' + gift[1].slice(3) : ' de ' + gift[1]) : couples < 2 ? ' de ' + who : line || n ? (fem ? ' de cette conjointe' : ' de ce conjoint') : (fem ? " d'une de ses conjointes" : " d'un de ses conjoints");
      out += '<br>' + partnerLabel(obj, f, whose) + textline(obj, f.row, 'distant');
    });
  });
  return out;
}

// "Le père de son conjoint", "Une sœur de sa conjointe", "Un cousin germain maternel de son conjoint", "Un fils de son conjoint (autre union)"
function partnerLabel(obj, r, whose) {
  let sex = obj[r.row].sex, pick = function (m, f, u) { return sex == 'M' ? m : sex == 'F' ? f : u; },
      far = function (n) { return 'arrière-'.repeat(Math.max(n, 0)); },
      side = !r.side ? '' : r.side == 'pat' ? pick(' paternel', ' paternelle', ' du côté paternel') : pick(' maternel', ' maternelle', ' du côté maternel');
  if (r.down == 0) return r.up == 1 ? pick('Le père', 'La mère', 'Un parent') + whose : pick(far(r.up - 2) ? "L'" : 'Le ', far(r.up - 2) ? "L'" : 'La ', '') + far(r.up - 2) + pick('grand-père', 'grand-mère', 'grand-parent') + side + whose;
  if (r.up == 0) return (r.down == 1 ? pick('Un fils', 'Une fille', 'Un enfant') : pick('Un ', 'Une ', 'Un ') + far(r.down - 2) + pick('petit-fils', 'petite-fille', 'petit-enfant')) + whose + ' (autre union)';
  if (r.up == 1 && r.down == 1) return pick('Un frère', 'Une sœur', 'Un frère ou une sœur') + (r.half ? r.half == 'pat' ? ' de père' : ' de mère' : '') + whose;
  if (r.up == 1) return pick('Un ', 'Une ', 'Un(e) ') + far(r.down - 3) + (r.down > 2 ? pick('petit-', 'petite-', 'petit-') : '') + pick('neveu', 'nièce', 'neveu ou nièce') + whose;
  if (r.down == 1) return pick('Un ', 'Une ', 'Un(e) ') + far(r.up - 3) + (r.up > 2 ? pick('grand-', 'grand-', 'grand-') : '') + pick('oncle', 'tante', 'oncle ou tante') + side + whose;
  if (r.up == 2 && r.down == 2) return pick('Un cousin germain', 'Une cousine germaine', 'Un(e) cousin(e) germain(e)') + side + whose;
  return pick('Un apparenté éloigné', 'Une apparentée éloignée', 'Un(e) apparenté(e) éloigné(e)') + side + whose;
}

// "Son arrière-grand-père maternel (père de sa grand-mère maternelle)", "Un petit-neveu", "Une fille d'un cousin germain paternel"
function distantLabel(obj, r) {
  let sex = obj[r.row].sex, fem = sex == 'F', far = function (n) { return 'arrière-'.repeat(Math.max(n, 0)); },
      pick = function (s, m, f, u) { return s == 'M' ? m : s == 'F' ? f : u; },
      side = function (s) { return !r.side ? '' : r.side == 'pat' ? pick(s, ' paternel', ' paternelle', ' du côté paternel') : pick(s, ' maternel', ' maternelle', ' du côté maternel'); },
      gp = r.up < 3 ? '' : obj[r.line].sex == 'F' ? 'sa grand-mère' + side('F') : 'son grand-père' + side('M'),
      branch = gp ? ' (branche de ' + gp + ')' : '',
      un = pick(sex, 'Un ', 'Une ', 'Un(e) ');
  if (r.down == 0) return 'Son ' + far(r.up - 2) + (fem ? 'grand-mère' : 'grand-père') + side(sex)
    + (r.up == 3 ? ' (' + (fem ? 'mère' : 'père') + ' de ' + gp + ')' : branch);
  if (r.up == 0) return pick(sex, 'Un ', 'Une ', 'Un ') + far(r.down - 2) + pick(sex, 'petit-fils', 'petite-fille', 'petit-enfant');
  if (r.up == 1) return un + far(r.down - 3) + pick(sex, 'petit-neveu', 'petite-nièce', 'petit-neveu ou ' + far(r.down - 3) + 'petite-nièce');
  if (r.up == 2) {
    let cousin = obj[r.chain[1]].sex;
    return (r.down == 3 ? pick(sex, 'Un fils', 'Une fille', 'Un enfant') : pick(sex, 'Un descendant', 'Une descendante', 'Un(e) descendant(e)'))
      + pick(cousin, " d'un cousin germain", " d'une cousine germaine", " d'un(e) cousin(e) germain(e)") + side(cousin);
  }
  if (r.down == 1) return un + far(r.up - 3) + pick(sex, 'grand-oncle', 'grand-tante', 'grand-oncle ou ' + far(r.up - 3) + 'grand-tante') + side(sex) + branch;
  if (r.up == 3 && r.down == 3) return un + pick(sex, 'petit-cousin', 'petite-cousine', 'petit(e)-cousin(e)') + side(sex) + branch;
  return un + pick(sex, 'apparenté éloigné', 'apparentée éloignée', 'apparenté(e) éloigné(e)') + side(sex) + branch;
}

function textIndex(obj, i){
  let result = {'index':'', 'child':'', 'fratrie':''},
      sex = obj[i].sex,
      status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
  
  //civil
  result.index = textCivil(obj,i).trim();   // "Madame", "Madame (35 ans)", "Madame est née en 1980 (46 ans) et"
  let sought = storySought(obj, i);   // a relative: "dans le cadre de la recherche d'une prédisposition liée à une variation familiale connue de BRCA2"
  result.index += " se présente en consultation de génétique" + (sought.length ? " dans le cadre de la recherche " + (storyOnco(obj) ? "d'une prédisposition liée à une" : "d'une") + " variation familiale connue de " + joinEt(sought)
    : storyOnco(obj) ? " pour évaluation d'une éventuelle prédisposition familiale" : '');
  
  // motif de consultation
  let text_neg = '. ' + dico.pronom[sex] + ' ne présente pas, au jour de la consultation, de pathologie ' + (storyOnco(obj) ? 'cancéreuse' : 'notable'),
      text_pos = !sought.length ? " dans le cadre d'un " : {past: '. ' + dico.pronom[sex] + ' a présenté ', present: (storyDiseases(obj[i]).some(storyPastKey) ? '' : '. ' + dico.pronom[sex]) + ' présente '};
  if (hasSigns(obj[i]) || storyCancerUnsure(obj[i])) text_neg = '';   // told by the sentence of the phenotype
  result.index += getPatho(obj, i,text_neg, text_pos)+'.';

  //add anapath fields
  let msg="";
  // the receptors of the tumour, positive or negative ("P" or "N"); an unknown one ("0", "-") is not told
  let receptors = [['er', 'récepteurs aux œstrogènes', 's'], ['pr', 'récepteurs à la progestérone', 's'], ['her2', 'HER2', ''], ['ck14', 'CK14', ''], ['ck56', 'CK5/6', '']]
    .filter(function (r) { return /^[PN]$/.test(obj[i][r[0] + '_bc_pathology']); })
    .map(function (r) { return r[1] + (obj[i][r[0] + '_bc_pathology'] === 'P' ? ' positif' : ' négatif') + r[2]; });
  if(receptors.length) msg += '. Sur la tumeur du sein : ' + receptors.join(', ') + '.';

  //add canrisk infos
  let menarche    = obj[i]['menarche'];
  let parity      = obj[i]['parity'];
  let first_birth = obj[i]['first_birth'];
  let oc_use      = obj[i]['oc_use'];
  let mht_use     = obj[i]['mht_use'];
  let alcohol     = obj[i]['alcohol'];
  let menopause   = obj[i]['menopause'];
  let mdensity    = obj[i]['mdensity'];
  let tl          = obj[i]['tl'];
  let endo        = obj[i]['endo'];

  if(menarche !== undefined) {
    msg += (msg ? ' ' : '. ') + dico.pronom[sex] + " avait "+menarche+" ans à l'âge de la ménarche.";
  } else {msg += '.'}
  // if(parity !== undefined)
  //   msg += dico.pronom[sex] + "\n##parity="+parity+".";
  if(first_birth !== undefined)
    msg += ' ' + dico.pronom[sex] + " avait "+first_birth+" ans lors de la naissance de son premier enfant.";
  if(oc_use !== undefined) {
    let oc_use_msg = ' ' + dico.pronom[sex];
    if(oc_use == 'N') {
      oc_use_msg += " n'a pas pris de pilule contraceptive oestroprogestative."
    } else {
      oc_use_msg += " a pris une pilule contraceptive oestroprogestative"
      let oc_use_yrs = oc_use.replace("<","").split(':');
      if(oc_use_yrs[0] == 'C') {
        oc_use_msg += " (au cours de ces deux derniers années)"
      }
      // a class of the list of the tool, else the number of years of a CanRisk file ("F:5"), if any
      let oc_years = lang["OC_yrs_radio"+oc_use_yrs[1]+"_txt"] || (oc_use_yrs[1] ? oc_use_yrs[1] + (oc_use_yrs[1] > 1 ? " ans" : " an") : '');
      oc_use_msg += (oc_years ? " pendant " + oc_years.trim() : '') + "."
    }
    msg += oc_use_msg;
  }
  if(mht_use === 'N')
    msg += ' ' + dico.pronom[sex] + " n'a pas pris de traitement hormonal substitutif.";
  else if(mht_use !== undefined) {
    msg += ' ' + dico.pronom[sex] + " a bénéficié d'un traitement hormonal substitutif";
    if(mht_use === 'F') msg += " (arrêté depuis plus de cinq ans)";
    else if(obj[i]['mht_use_type']) msg += (mht_use === 'E' ? " par œstrogènes seuls" : '') + " (au cours des cinq dernières années)";
    msg += (obj[i]['mht_use_yrs'] !== undefined ? ' pendant une durée cumulée de '+enAns(obj[i]['mht_use_yrs'])+'.':'.')
  }
  gtMeasures.sentences(obj[i], 'fr').forEach(function (s) { msg += ' ' + s; });   // BMI, height, weight, head circumference
  if(alcohol !== undefined)
    msg += " Sa consommation alcoolique quotidienne moyenne est de "+(isNaN(alcohol) ? alcohol : String(Math.round(alcohol*10)/10).replace('.',','))+" g/j.";
  if(menopause === 'N')   // a CanRisk file: not yet
    msg += ' ' + dico.pronom[sex] + " n'est pas ménopausée.";
  else if(menopause !== undefined)
    msg += ' ' + dico.pronom[sex] + " avait "+menopause+" ans à l'âge de la ménopause.";
  if(mdensity !== undefined)
    msg += ' Son score BiRads (densité mammaire) est «'+mdensity+'» (' + lang.mdensity[mdensity] + ').';
  if(tl !== undefined)
    msg += ' ' + dico.pronom[sex] + (tl === 'N' ? " n'a pas eu de ligature des trompes." : " a eu une ligature des trompes.");
  if(endo !== undefined)
    msg += ' ' + dico.pronom[sex] + (endo === 'N' ? " n'a pas d'endométriose." : " a une endométriose.");

  msg = msg.replace(/\.{2,}/g, '.');
  if(msg === '.') msg = '';   // nothing to add

  // the genetic tests, positive then negative
  let genes = genesText(storyGenes(obj[i], true));
  if (genes) msg += (msg === '' ? '.' : '') + ' Test génétique : ' + genes + '.';
  if (oncoText(obj[i])) msg += (msg === '' ? '.' : '') + ' ' + oncoText(obj[i]);

  if(msg !== undefined && msg != '')
    result.index = result.index.slice(0, -1) + msg;

  if (obj[i].letter) result.index += ' ' + phenoText(obj[i], {subject: dico.pronom[sex], past: status == 'décés', also: hasPatho(obj[i])}) + '.';
  if (marksText(obj[i])) result.index += ' ' + dico.pronom[sex] + marksText(obj[i]) + '.';
  if (obj[i].gift) result.index += ' ' + dico.pronom[sex] + ' est ' + giftWords(obj[i]) + '.';

  //fratrie
  let text_frat_neg = onlyChild(obj[i]);
  result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));

  //enfant & conjoint
  let text_child_neg = storyChild(obj[i]) || storyChildrenUnsure(obj[i]) ? '' : "" + dico.pronom[sex] + " n'a pas d'enfant" + (obj[i].infertile === undefined ? '' : ' (' + infertileText(obj[i]) + ')') + '.';
  result.child = spaced(getChildList(obj,i,text_child_neg), fetusText(obj, undefined, obj[i].name));

  //final
  return [result.index, result.fratrie, result.child].filter(function (t) { return t.trim(); }).join('<br>')
}

// "Elle est enfant unique.": only when it is said (the box of the person's sheet, the free text, the patient's
// answers), not because no brother or sister was typed
function onlyChild(p) {
  return p.only_child ? dico.pronom[p.sex] + ' ' + dico.etre[p.hasOwnProperty('status') ? 'décés' : 'vie'] + ' enfant unique.' : '';
}
// "grossesse en cours", "grossesse en cours (12 SA)", "grossesse en cours (2 fœtus)"
function ongoingText(list) {
  let term = list.map(function (g) { return g.term; }).filter(Boolean)[0],
      sexes = list.every(function (g) { return /^[MF]$/.test(g.sex); }) ? joinEt(list.map(function (g) { return g.sex === 'M' ? 'masculin' : 'féminin'; })) : '',
      said = [list.length > 1 ? list.length + ' fœtus' + (sexes ? ' ' + sexes : '') : '', term ? term + ' SA' : '', list.length === 1 && sexes ? 'fœtus ' + sexes : ''].filter(Boolean).join(', ');
  return list.length ? 'grossesse en cours' + (said ? ' (' + said + ')' : '') : '';
}

// kind 'grandparent': the absence of a cancer is not told ('' when there is nothing else to tell); 'distant': no sibship
function textline(obj, i, kind){
  let result = {'civil':'', 'patho':'', 'child':'', 'fratrie':''},
      sex = obj[i].sex,
      status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');

  //nom
  let name = (keyExist(obj[i],'civil_name') ? ', ' + titled(obj[i]) + ',' :'')
  
  //civil
  if (status == 'décés') {
    // "Sa grand-mère paternelle, née en 1930, est décédée à 49 ans." / "Son père est décédé."
    let born = (keyExist(obj[i],'dbirth') ? dico.naissance[sex] + ' le ' + obj[i].dbirth
              : (obj[i].yob != '' && obj[i].yob != null ? dico.naissance[sex] + ' en ' + obj[i].yob : '')),
        parts = [];
    if (name != '') parts.push(name.replace(/^, /, '').replace(/,$/, ''));
    if (born != '') parts.push(born);
    name = (parts.length ? ', ' + parts.join(', ') + ',' : '');
    result.civil = ' est ' + dico.décés[sex] + (obj[i].age != '' && obj[i].age != null ? ' ' + atAge(obj[i].age, obj[i].about) : '');
  } else if (!keyExist(obj[i],'dbirth') && (obj[i].yob == '' || obj[i].yob == null) && obj[i].age != '' && obj[i].age != null) {
    result.civil = ' est âgé' + dico.accord[sex] + ' de ' + ageWords(obj[i]);   // "Sa mère est âgée de 74 ans."
  } else {
    result.civil = textCivil(obj,i)
    if(result.civil!='') {result.civil = ' ' + dico.etre[status] + ' ' + result.civil}
  }
  
  //patho
  // the absence of a disease is told only when it was entered (storyHealthy, js/main.js)
  let healthy = storyHealthy(obj[i], storyOnco(obj)),
      text_neg = !healthy ? '' : (result.civil!='' ? '. ' + dico.pronom[sex] : '')  + (healthy == 'cancer_only' ? " n'a pas eu de cancer" : ' ne '+ dico.presenter[status] + ' pas de pathologie ' + (storyOnco(obj) ? 'cancéreuse' : 'notable')),
      text_pos = ({past: (result.civil!='' ? '. ' + dico.pronom[sex] : '') + ' a présenté ',
           present: (result.civil!='' && !storyDiseases(obj[i]).some(storyPastKey) ? '. ' + dico.pronom[sex] : '') + ' présente '});
  let other = hasPatho(obj[i]), signs = hasSigns(obj[i]), silent = !kind && !healthy && !other && !obj[i].letter;
  if ((signs && !other) || storyCancerUnsure(obj[i]) || storySudden(obj[i]) || kind == 'grandparent' || (kind == 'distant' && !other)) text_neg = '';   // told for a sign or a test
  // "Sa mère est décédée à 60 ans. Elle avait présenté un cancer du sein à 45 ans."
  result.patho = (diedIll(obj[i]) ? deathDiseases(obj, i, '. ' + dico.pronom[sex] + ' avait présenté ') : getPatho(obj, i,text_neg, text_pos))+'.';
  // "Son père présente…", "Son père est né en 1950. Il présente…"
  if (obj[i].letter) {
    let alone = (signs || kind == 'grandparent') && !other && result.civil == '';
    let words = phenoText(obj[i], {subject: alone ? '' : dico.pronom[sex], past: status == 'décés', also: other}) + '.';
    result.patho = alone ? result.patho.slice(0, -1) + words : result.patho + ' ' + words;
  }
  let genes = genesText(storyGenes(obj[i]));
  let onco = oncoText(obj[i]);
  let marks = marksText(obj[i]), said = String(obj[i].comment == null ? '' : obj[i].comment).trim();
  // a relative of whom only this is known: "La mère de son conjoint est conductrice (test en 2019).", "Un frère de son conjoint : …"
  if (kind == 'distant' && !other && !obj[i].letter && result.civil == '' && (marks || said))
    return name + (marks ? marks + (said ? ' (' + said + ')' : '') : ' : ' + said.replace(/\.$/, '')) + '.' + (genes ? ' Test génétique : ' + genes + '.' : '') + (onco ? ' ' + onco : '');
  if (genes) result.patho += ' Test génétique : ' + genes + '.';
  if (onco) result.patho += ' ' + onco;
  if (marks) result.patho += ' ' + dico.pronom[sex] + marks + '.';

  //fratrie
  if (kind == 'distant' && !other && !obj[i].letter && genes && result.civil == '') return name.replace(/,$/, '') + ' : test génétique, ' + genes + '.' + (onco ? ' ' + onco : '');
  if (kind == 'distant' && !other && !obj[i].letter && onco && result.civil == '') return name.replace(/,$/, '') + oncoAlone(obj[i]);
  if (kind == 'distant') return name + result.civil + result.patho;
  let text_frat_neg = spaced('', onlyChild(obj[i]));
  result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));

  if ((kind == 'grandparent' || silent) && !other && !obj[i].letter) {
    let comment = String(obj[i].comment == null ? '' : obj[i].comment).trim(), start = '',
        frat = result.fratrie.trim();
    if (result.civil != '') start = name + result.civil + (comment ? ' (' + comment + ')' : '') + '.';
    else if (name != '') start = ' est ' + name.replace(/^, |,$/g, '') + (comment ? ' (' + comment + ')' : '') + '.';   // only the name is known
    else if (comment) start = ' : ' + comment.replace(/\.$/, '').replace(/ : /g, ', ') + '.';
    if (genes) start += start ? ' Test génétique : ' + genes + '.' : ' : test génétique, ' + genes + '.';
    if (onco) start += start ? ' ' + onco : oncoAlone(obj[i]);
    if (marks) start += (start ? ' ' + dico.pronom[sex] : '') + marks + '.';
    // a parent of whom nothing was said
    if (silent && !comment && !genes && !onco && !marks) start += start ? ' Ses antécédents ne sont pas renseignés.' : ' : antécédents non renseignés.';
    if (start || !frat) return start + (frat ? ' ' + frat : '');
    // "Son grand-père paternel est issu d'une fratrie de…"
    return ' ' + (frat.indexOf(dico.pronom[sex] + ' ') == 0 ? frat.slice(dico.pronom[sex].length + 1) : ': ' + frat.charAt(0).toLowerCase() + frat.slice(1));
  }

  // "Son père : maladie, sans réponse.", when only the comment is known (it was "Son père (maladie : sans réponse).")
  if (result.civil == '' && !other && !text_neg && said && !obj[i].letter) result.patho = result.patho.replace(' (' + obj[i].comment + ')', ' : ' + said.replace(/\.$/, '').replace(/ : /g, ', '));

  //final
  return name + result.civil + result.patho  + ' ' + result.fratrie
}

// noDeath: leave out "(décédé à 45 ans)", written after it by deathText
function textCivil(obj,i,noDeath){  //extra space at the end
  let sex = obj[i].sex,
      born = keyExist(obj[i],'dbirth') || (obj[i].yob != '' && obj[i].yob != null),
      status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');

  let out = (obj[i].proband == true ? 
      (storyMinor(obj[i]) ? "L'enfant" : dico.civil[sex]) + ' '
      // add name
      + (keyExist(obj[i],'civil_name') ? obj[i].civil_name + ' ' :'')
      + (born ? dico.etre[status] : '')
    :'');
  if(keyExist(obj[i],'dbirth')) {
    out += ' ' + dico.naissance[sex] + ' le ' + obj[i].dbirth;
  }else{
    out += (obj[i].yob != '' && obj[i].yob != null ? ' ' + dico.naissance[sex] + ' en ' + obj[i].yob : '');
  }
  if (noDeath && status == 'décés') {}
  else if (obj[i].age != '' && obj[i].age != null) out += ' (' + (status == 'décés' ? dico.décés[sex] + ' ' + atAge(obj[i].age, obj[i].about) : ageWords(obj[i])) + ')';
  else if (status == 'décés') out += ' (' + dico.décés[sex] + ')';
  if(obj[i].proband == true && born) out += ' et '
  
  return out
}

function keyExist(obj, k) {
  if(!obj.hasOwnProperty(k)) return false
  return obj[k] != '' && obj[k] != null && obj[k] != undefined
}


// The pregnancy losses after the children of a union: ", 2 fausses-couches, 1 IMG (23 SA, amyotrophie spinale)" (nothing
// before them after "… :"). notes(kind): what is written about them (storyLossNotes, js/main.js)
var LOSS_KINDS = ['miscarriage', 'termination', 'stillbirth', 'ectopic'];
// (n: how many there are; "2 MFIU (dont 1 : 26 SA)" when nothing is written about the others)
function lossNotes(list, n) { return list.length ? ' (' + (list.length < n ? 'dont ' + list.length + ' : ' : '') + list.join(' ; ') + ')' : ''; }
function storyLosses(before, parts, notes) {
  var out = '';
  for (var p = 0; p < parts.length; p++) {
    var n = parts[p][0];
    if (n > 0) out += (/:\s*$/.test(before + out) ? '' : ', ') + n + ' ' + (n > 1 ? parts[p][1] : parts[p][2]) + (notes ? lossNotes(notes(LOSS_KINDS[p]), n) : '');
  }
  return out;
}

function getChildList(obj,i,text_child_neg, suffixe='.') {
  let child,
      child1 = [],
      fath,
      moth,
      sex = obj[i].sex;
  var fcs1=0, fcs2=0; //miscarriage
  var img1=0, img2=0; //termination
  var mfiu1=0, mfiu2=0; //stillbirth (MFIU)
  var geu1=0, geu2=0; //ectopic pregnancy (GEU)
  //grossesse : obj[k].sex == "U"

  for (var k = 0; k < obj.length; k++) {
    if (isStoryPregnancy(obj[k]) || obj[k].hasOwnProperty('noparents')) continue
    if (obj[k]['father'] == obj[i]['name'] || obj[k]['mother'] == obj[i]['name']) {
      if (typeof fath === 'undefined') {
        fath = obj[k]['father']
        moth = obj[k]['mother']
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        } else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
        }else{child1.push(k)}
      } else if(fath != obj[k]['father'] || moth != obj[k]['mother']) { //si 2ième union
        if (checkOption(obj,k,'miscarriage')) {fcs2+=1
        }else if (checkOption(obj,k,'termination')) {img2+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu2+=1
        } else if (checkOption(obj,k,'ectopic')) {geu2+=1
        }else{child1.push(k)}
      } else {   // the same union: a pregnancy loss is not a child (miscarriage, termination, stillbirth)
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        } else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
        } else child1.push(k)
      }
    };
  };

  //if no child and/or no miscariage
  // the losses of all the unions together (those of a second union were not told)
  fcs1 += fcs2; img1 += img2; mfiu1 += mfiu2; geu1 += geu2;
  // "Grossesse en cours (12 SA)." after the children of the index case; ", grossesse en cours (12 SA)" for a relative
  let ongoing = ongoingText(storyOngoing(obj, function (p) { return p.father == obj[i].name || p.mother == obj[i].name; })),
      index = obj[i].proband == true,
      lost = function (kind) { return storyLossNotes(obj, kind, function (p) { return p.father == obj[i].name || p.mother == obj[i].name; }); };
  let withOngoing = function (text) {
    if (!ongoing) return text;
    return index ? spaced(text, ongoing.charAt(0).toUpperCase() + ongoing.slice(1) + '.') : (text.replace(/\.$/, '') ? text.replace(/\.$/, '') + ', ' : '') + ongoing + suffixe;
  };
  if(child1 =='' && fcs1 == 0 && img1 == 0 && mfiu1 == 0 && geu1 == 0) return withOngoing(text_child_neg)
  // losses without a child: "Elle n'a pas d'enfant. Grossesses : 1 fausse-couche, 1 GEU." ; a sister: "(1 fausse-couche)"
  if (!child1.length) {
    let losses = storyLosses(': ', [[fcs1,'fausses-couches','fausse-couche'],[img1,'IMG','IMG'],[mfiu1,'MFIU','MFIU'],[geu1,'GEU','GEU']], lost);
    return withOngoing((index ? text_child_neg + ' Grossesse' + (fcs1 + img1 + mfiu1 + geu1 > 1 ? 's' : '') + ' : ' : '') + losses + suffixe);
  }

  function childText(child) { return relativesList(obj, child, dico.enfant, '', undefined, undefined, i); }
  // the unions of the index case with a living child, in the order of the table: "trois enfants de deux unions : un fils ; deux filles"
  let unions = [];
  if (index) child1.forEach(function (k) {
    let couple = obj[k].father + '|' + obj[k].mother, u = unions.filter(function (x) { return x.couple === couple; })[0];
    if (!u) unions.push(u = {couple: couple, list: []});
    u.list.push(k);
  });
  // text
  if(unions.length > 1) {
    child = atLeast(obj, child1, child1.length) + ' enfants de ' + inWords(unions.length) + ' unions : ' + unions.map(function (u) {
      let words = ': ' + childText(u.list);        // (shortFrat expects the words before the list)
      ['M', 'F'].forEach(function (x) { words = shortFrat(words, dico.enfant[x], dico.enfant[x].split(' ')[1]); });
      return words.replace(/^[:,\s]+/, '');
    }).join(' ; ');
    child += storyLosses(child, [[fcs1,'fausses-couches','fausse-couche'],[img1,'IMG','IMG'],[mfiu1,'MFIU','MFIU'],[geu1,'GEU','GEU']], lost);
    return withOngoing(dico.pronom[sex] + ' a ' + child + suffixe);
  } else {
    child = (child1.length>0 ? atLeast(obj, child1, child1.length):'aucun') + (child1.length>1 ? ' enfants' : ' enfant');
    // "deux enfants", of whom nothing else is known
    if (childText(child1) != child) child += ' : ' + childText(child1);
  }
  if(obj[i].proband == true) child = dico.pronom[sex]+ " a " + child

  // conjoint pour le cas index
  if (obj[i].proband == true && child != ".") {
    // conjoint 1 & 2
  }
  child+=suffixe;

  //short childList
  // short text if no other data associated with s
  let pattern1 = dico.enfant['M']
  let replace1 = dico.enfant['M'].split(" ")[1];
  let pattern2 = dico.enfant['F']
  let replace2 = dico.enfant['F'].split(" ")[1];
  
  var addPoint=false;
  child=shortFrat(child, pattern1, replace1);
  child=shortFrat(child, pattern2, replace2);
  // "deux enfants : un fils, une fille, 2 fausses-couches, 1 MFIU": the losses last
  let ended = storyLosses(child, [[fcs1,'fausses-couches','fausse-couche'],[img1,'IMG','IMG'],[mfiu1,'MFIU','MFIU'],[geu1,'GEU','GEU']], lost);
  if (ended) child = child.replace(/\.$/, '') + ended + suffixe;
  
  return withOngoing(child);
}

// " Ses parents ont eu une interruption médicale de grossesse à 22 SA.", "… deux interruptions médicales de grossesse (22 SA ; 15 SA)."
function terminationText(n, notes) {
  if (!n) return '';
  let term = n === 1 && /^ \((\d{1,2} SA)\)$/.exec(notes);
  return ' Ses parents ont eu ' + (n > 1 ? inWords(n) + ' interruptions médicales' : 'une interruption médicale') + ' de grossesse' + (term ? ' à ' + term[1] : notes) + '.';
}
// " Ses parents ont eu une mort fœtale in utero à 31 SA.", "… deux morts fœtales in utero (26 SA)."
function stillbirthText(n, notes) {
  if (!n) return '';
  let term = n === 1 && /^ \((\d{1,2} SA)\)$/.exec(notes);
  return ' Ses parents ont eu ' + (n > 1 ? inWords(n) + ' morts fœtales' : 'une mort fœtale') + ' in utero' + (term ? ' à ' + term[1] : notes) + '.';
}
function getFratList(obj,i,text_frat_neg) { 
  let frat, //fratrie
      fratpm = [],
      fratm = [],
      fratp = [],
      fath = obj[i]['father'],
      moth = obj[i]['mother'],
      sex = obj[i].sex,
      status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');

  var fcs1=0,fcs2=0,fcs3=0;
  var img1=0, img2=0,img3=0;
  var mfiu1=0, mfiu2=0, mfiu3=0, mfiu; // stillbirths (MFIU)
  var geu1=0, geu2=0, geu3=0, geu; // ectopic pregnancies (GEU)
      
  //si pas de parents définis
  if (typeof(fath) === 'undefined' || obj[i].hasOwnProperty('noparents')) return ''
  
  //select siblings
  for (var k = 0; k < obj.length; k++) {
    if (isStoryPregnancy(obj[k])) continue   // a pregnancy loss of unknown sex is told
    if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] == moth && k != i) {
      if (checkOption(obj,k,'miscarriage')) {fcs1+=1
      }else if (checkOption(obj,k,'termination')) {img1+=1
      } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
      }else{fratpm.push(k)}
    }
    // the losses of a parent with someone else are not those of "ses parents"
    if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] != moth && k != i) {
      if (checkOption(obj,k,'miscarriage')) {fcs2+=1
      }else if (checkOption(obj,k,'termination')) {img2+=1
      } else if (checkOption(obj,k,'stillbirth')) {mfiu2+=1
        } else if (checkOption(obj,k,'ectopic')) {geu2+=1
      }else{fratp.push(k)}
    }
    if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] != fath && obj[k]['mother'] == moth && k != i) {
      if (checkOption(obj,k,'miscarriage')) {fcs3+=1
      }else if (checkOption(obj,k,'termination')) {img3+=1
      } else if (checkOption(obj,k,'stillbirth')) {mfiu3+=1
        } else if (checkOption(obj,k,'ectopic')) {geu3+=1
      }else{fratm.push(k)}
    }
  };

  let fcs = Number(fcs1)+Number(fcs2)+Number(fcs3)
  let img = Number(img1)+Number(img2)+Number(img3)
  mfiu = Number(mfiu1)+Number(mfiu2)+Number(mfiu3)
  geu = Number(geu1)+Number(geu2)+Number(geu3)

  // a pregnancy of the parents, together or with someone else
  function withOngoing(text) {
    let with_ = function (test) { return ongoingText(storyOngoing(obj, function (p) { return p !== obj[i] && test(p); })); },
        both = with_(function (p) { return p.father == fath && p.mother == moth; }),
        his = with_(function (p) { return p.father == fath && p.mother != moth; }),
        hers = with_(function (p) { return p.father != fath && p.mother == moth; });
    let mother = obj.filter(function (p) { return p.name == moth; })[0];
    if (both && mother && !mother.hasOwnProperty('status')) both = both.replace(/^grossesse en cours/, 'Sa mère est enceinte');
    return text + (both ? (/^Sa mère/.test(both) ? ' ' : ' Ses parents : ') + both + '.' : '') + (his ? ' Autre union de son père : ' + his + '.' : '') + (hers ? ' Autre union de sa mère : ' + hers + '.' : '');
  }

  //if no siblings and no miscarriage
  if(fratpm == '' && fratp == '' && fratm == '' && fcs == 0 && img == 0 && mfiu == 0 && geu == 0) return withOngoing(text_frat_neg)
  
  function fratText(frat, suf) {
    return relativesList(obj, frat, dico.fratrie, suf, function (k) {   // the children of a brother or a sister
      return getChildList(obj, k, '') != '' ? ' (' + getChildList(obj, k, '', '') + ')' : '';
    }, obj[i]);
  }
  
  //text
  frat = dico.pronom[sex] + ' ' + dico.etre[status] + ' ' + dico.issu[sex] + " d'une fratrie " + (/^au/.test(atLeast(obj, fratpm, 1)) ? "d'" : 'de ') + atLeast(obj, fratpm, fratpm.length+1) + ' enfants' + ' : ';
  frat += fratText(fratpm);
  frat += '.';

  // short text if no other data associated with s
  let pattern1 = dico.fratrie['M']
  let replace1 = dico.fratrie['M'].split(" ")[1];
  let pattern2 = dico.fratrie['F']
  let replace2 = dico.fratrie['F'].split(" ")[1];

  //short frat
  var addPoint=false;
  frat=shortFrat(frat, pattern1, replace1);
  frat=shortFrat(frat, pattern2, replace2);
  if(frat.slice(-1)!='.')  frat+='.'

  // what is written about the losses of both parents, or of one of them with someone else
  let notesOf = function (kind, his, hers, n) { return lossNotes(storyLossNotes(obj, kind, function (p) { return p !== obj[i] && (p.father == fath) === his && (p.mother == moth) === hers; }), n); };
  // no brother or sister of the same two parents: "Il est enfant unique.", unless a half-brother or a half-sister follows
  if(fratpm == '') frat = (fratp != '' || fratm != '') ? '' : text_frat_neg
  frat += textOption(fcs1,'fausses-couches','fausse-couche',' Ses parents ont eu ',notesOf('miscarriage', true, true, fcs1) + '.').replace(/ont eu (\d+) fausse/, function (all, k) { return 'ont eu ' + (Number(k) === 1 ? 'une' : inWords(Number(k))) + ' fausse'; });
  frat += terminationText(img1, notesOf('termination', true, true, img1));
  frat += stillbirthText(mfiu1, notesOf('stillbirth', true, true, mfiu1));

  frat += textOption(geu1,'GEU','GEU',' Ses parents ont eu ',notesOf('ectopic', true, true, geu1) + '.').replace(/ont eu 1 GEU/, 'ont eu une GEU');

  if(fratp != ''){
    frat += ' ' + dico.pronom[sex] + " a ";
    frat += fratText(fratp, ' de père');
    frat += '.';
  }
  let lostWith = function (parent, n, his) {
    let words = storyLosses(': ', [[n[0],'fausses-couches','fausse-couche'],[n[1],'IMG','IMG'],[n[2],'MFIU','MFIU'],[n[3],'GEU','GEU']],
      function (kind) { return storyLossNotes(obj, kind, function (p) { return (p.father == fath) === his && (p.mother == moth) === !his; }); });
    return words ? ' Autre union de ' + parent + ' : ' + words + '.' : '';
  };
  frat += lostWith('son père', [fcs2, img2, mfiu2, geu2], true);

  if(fratm != ''){
    frat += ' ' + dico.pronom[sex] + " a ";
    frat += fratText(fratm, ' de mère');
    frat += '.';
  }
  frat += lostWith('sa mère', [fcs3, img3, mfiu3, geu3], false);
  return withOngoing(frat);
}

shortFrat = function(text, pattern, replace) {
  // "un frère ou une sœur" is neither "un frère" nor "une sœur"
  return shortKnown(text.split(dico.fratrie['U']).join('\u0007'), pattern, replace).split('\u0007').join(dico.fratrie['U']);
}
function shortKnown(text, pattern, replace) {
  let addPoint=false, count, countFull;
  var re = new RegExp(pattern+', |'+pattern+'\\.'+'|'+pattern+'$', "g");
  count = (text.match(re, "regex") || []).length;
  var reFull = new RegExp(pattern, "g"); 
  countFull = (text.match(reFull, "regex") || []).length 
  
  if(count==0) return text;

  if(text.match(re, "regex").join().match(/\./g)) addPoint=true; //ponctuation : "." ?
  text=text.replace(re, "") //remove matched pattern
  if(text.slice(-1)!=' ' & text.slice(-1)!='.') text+=', '; //add coma if last character before replacement is not a ponctuation
  if(text.slice(-1)=='.') { //add coma if last character before replacement is a point
    text=text.replace(/.$/,", ");
    addPoint=true;
  }
  text += inWords(count) 
  text += (count==1 && (pattern==dico.fratrie['F'] || pattern==dico.enfant['F']) ? 'e' :'')
  text += (countFull>count ? (count>1 ? " autres ":" autre ") : " ") + replace; //add short count
  if(count>1 && text.slice(-1)!='s') text+='s' //plural
  if(addPoint) text+='.' //ponctuation
  return text;
}

var a = ['','un','deux','trois','quatre', 'cinq','six','sept','huit','neuf','dix',
'onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf', 'vingt'];

function inWords (num) {
  if(Number(num)> 20) return num;
  return a[Number(num)];
}
}
