// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'eng') {
function given(v) { return v !== undefined && v !== null && String(v) !== ''; }
// "one", "two"… "ten", then the figures
function numberWord(n) { return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n); }
// "8 months old" (from the date of birth, before two years: storyPeople), "under one year old", "12 years old"
function ageWords(p) {
  if (typeof p.about === 'string') return p.about + ' old';       // before one year, as it was said: "8 months" (storyNotes, js/main.js)
  if (given(p.months)) return p.months < 1 ? 'less than a month old' : p.months + (p.months === 1 ? ' month old' : ' months old');
  return Number(p.age) === 0 ? 'under one year old' : (p.about ? 'about ' : '') + yearsOld(p.age);
}
// " at the age of 45", " before the age of 1" (an age of 0)
function atAge(age, about) { return typeof about === 'string' ? ' at ' + about : Number(age) === 0 ? ' before the age of 1' : about ? ' at about ' + age : ' at the age of ' + age; }
function yearsOld(age) { return age + (Number(age) === 1 ? ' year old' : ' years old'); }
// "a", "a and b", "a, b and c"
function andList(items) { return items.length > 1 ? items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1] : items.join(''); }

// The diseases (keys: these ones only), without an article ("a history of" + " breast cancer", "died of" + " ovarian cancer"):
// "breast cancer diagnosed at the age of 44 and ovarian cancer", "two melanomas diagnosed at the ages of 56 and 62"
function getPatho(obj, i, text_neg, text_pos, keys) {
    keys = keys || storyDiseases(obj[i]);
    let tag = '_diagnosis_age',
        comment = (String(obj[i].comment == null ? '' : obj[i].comment).trim() ? ' (' + obj[i].comment + ')' : '');   // an empty comment: no "()"
    if (!keys.length) return text_neg + comment;
    return text_pos + andList(keys.map(function (key) {
      let name = cleanDiseaseText(key.substring(0, key.length - tag.length)),
          ages = splitDiagnosisAges(obj[i][key]),            // the same disease twice: "56, 62"
          told = storyDiagnosisAges(ages), known = told.ages,
          n = ages.length, when = [];
      // "died at the age of 62 of Huntington disease": the same age is not told twice (a cancer: D1)
      if (text_pos === ' of ' && n === 1 && obj[i].hasOwnProperty('status') && given(obj[i].age) && String(known[0]) === String(obj[i].age).trim() && !STORY_CANCER.test(key) && !STORY_CANCER.test(name)) return name;
      // "diagnosed in 2016, at the age of 46": the year when it was given
      let years = known.length === n ? storyDiagnosisYears(obj[i], key.slice(0, -tag.length), known) : null;
      if (known.length) when.push((years ? ' in ' + andList(years) + ',' : '') + (known.length === 1 ? atAge(known[0], storyAboutDiagnosis(obj[i], known[0]) || (!!years && given(obj[i].worked_yob))) : ' at the ages of ' + andList(known)));
      if (told.years.length) when.push(' in ' + andList(told.years));      // no year of birth: the year as it was given
      told.words.forEach(function (w) { when.push(' (age: ' + w + ')'); });
      return (n > 1 ? numberWord(n) + ' ' + name + (/s$/.test(name) ? '' : 's') : name)
        + (when.length ? ' diagnosed' + when.join(' and')
          + (known.length + told.years.length + told.words.length < n ? ' and at an unknown age' : '') : '');
    })) + comment;
  }

  // A deceased relative with a disease, in a list: ", who died at the age of 57, with a history of ovarian cancer"; "who died
  // at the age of 80 of a stroke" when it was found at the age of death (storyDeathCause, js/main.js). Without one: "(deceased)"
  function diedIll(o) { return o.hasOwnProperty('status') && storyDiseases(o).length > 0; }
  // what follows the death: the cause, then the other diseases, introduced by `had`
  function deathDiseases(obj, i, had) {
    let cause = storyDeathCause(obj[i]), others = storyDiseases(obj[i]).filter(function (k) { return cause.indexOf(k) < 0; });
    if (!cause.length) return getPatho(obj, i, '', had);
    if (!others.length) return getPatho(obj, i, '', ' of ');
    return getPatho([Object.assign({}, obj[i], {comment: ''})], 0, '', ' of ', cause) + getPatho(obj, i, '', had, others);
  }
  function deathText(obj, k, civil) {
    return (civil.trim() != '' ? ',' : '') + ' who died'
      + (given(obj[k].age) ? atAge(obj[k].age, obj[k].about) : '');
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
      lang: 'en',
      escape: function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
      code: function (id) { return '<span class="story-code"> [' + id + ']</span>'; }   // shown or hidden by the box "Codes"
    }, options));
  }
  function spaced(a, b) { return b ? a + ' ' + b : a; }
  // in a list of brothers, sisters or children: " présentant…"
  function phenoInline(p) {
    if (!p.letter) return '';
    return phenoText(p, {inline: true, past: p.hasOwnProperty('status'), after: Object.keys(p).some(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }), comma: GeneTreePhenotype.letterComma});
  }
  // the pregnancies are only counted in the letter: those with signs are told after the count
  function fetusText(obj, father, mother, self) {
    return obj.filter(function (p) {
      if (!p.letter || p.name == self || p.hasOwnProperty('noparents')) return false;
      let parent = father === undefined ? (p.father == mother || p.mother == mother) : (p.father == father || p.mother == mother);
      return parent && (p.miscarriage || p.termination || p.stillbirth || p.ectopic || isStoryPregnancy(p));
    }).map(function (p) {
      let kind = p.termination ? lang.termination : p.stillbirth ? lang.stillbirth : p.ectopic ? lang.ectopic : p.miscarriage ? lang.miscarriage : lang.pregnancy;
      return phenoText(p, {subject: 'A fetus (' + kind + ')', past: !!(p.termination || p.stillbirth || p.miscarriage || p.ectopic)}) + '.';
    }).join(' ');
  }

  function buildStoryText(obj) {
    obj = storyNotes(withPhenotypes(typeof storyPeople === 'function' ? storyPeople(obj) : obj));
    // the term of a loss, as the table keeps it: "22 SA" is "22 weeks" here
    obj.forEach(function (p) { if (p.termination || p.stillbirth || p.miscarriage || p.ectopic) p.comment = String(p.comment == null ? '' : p.comment).replace(/(\d) ?(?:SA|wk)\b/g, '$1 weeks'); });
    toldWith = {};
    // the index case, as in French; none ticked (a file from another program): person 1, else the first row
    let indexID = getIndexRow(obj);
    if (indexID === undefined) indexID = getRowByName(obj,1);
    if (indexID === undefined) indexID = 0;
    if (!obj[indexID]) return '';
    // An index case without parents (a GEDCOM file) is tied to stand-in parents (noparents): none written
    let noParents = obj[indexID].hasOwnProperty('noparents'),
        text,
        father = noParents ? undefined : getRowByName(obj, obj[indexID].father),
        mother = noParents ? undefined : getRowByName(obj, obj[indexID].mother),
        sex = obj[indexID].sex;
  
    if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gpp = getRowByName(obj, obj[father].father);
    if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gmp = getRowByName(obj, obj[father].mother);
    if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gpm = getRowByName(obj, obj[mother].father);
    if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gmm = getRowByName(obj, obj[mother].mother);
    
    text = textIndex(obj, indexID);
    // the pregnancy and the birth of the index case (js/birth.js), then the neurodevelopment (js/neurodev.js)
    if (typeof gtBirth !== 'undefined' && obj[indexID].birth) text += ' ' + gtBirth.narrative(obj[indexID].birth, 'en', gtMeasures.assigned(obj[indexID]));
    if (typeof gtNeurodev !== 'undefined' && obj[indexID].neurodev) text += ' ' + gtNeurodev.narrative(obj[indexID].neurodev, 'en');
    text += partnersText(obj, indexID) + '<br>';
    if (obj[indexID].related && obj[indexID].related.parents) text += '<br>' + dico.pronom2[sex] + ' parents are related' + kinWords(obj[indexID].related.parents) + '.';
    // adopted by two women, two men
    let both = father !== undefined && mother !== undefined && obj[father].sex === obj[mother].sex ? obj[father].sex : '', his = dico.pronom2[sex], one = 'One of ' + his.toLowerCase(),
        words = {F: [one + ' mothers', his + ' other mother'], M: [one + ' fathers', his + ' other father']}[both] || [his + ' father', his + ' mother'];
    // a donor, a surrogate is not "her father", "her mother"
    [father, mother].forEach(function (r, n) {
      if (r === undefined) return;
      let gift = storyMarks(obj[r]).donor, who = words[n];
      if (gift) {
        who = {sperm: 'The sperm donor', egg: 'The egg donor', embryo: 'The embryo donor', surrogate: 'The gestational carrier'}[gift];
        obj = obj.slice(); obj[r] = Object.assign({}, obj[r], {donor_type: ''});
      }
      text += '<br>' + who + textline(obj, r);
    });
  
    let toldSiblings = [];
    // a grandparent with nothing to tell has no line; "has no history of cancer" is not written for them
    [[gpp, ' paternal grandfather'], [gmp, ' paternal grandmother'], [gpm, ' maternal grandfather'], [gmm, ' maternal grandmother']].forEach(function (g) {
      let line = g[0] === undefined ? '' : textline(obj, g[0], 'grandparent'), sibs = line ? storySiblings(obj, g[0]) : [];
      // two sisters, the grandmothers of the same person: told once
      if (/^ (?:is|was) one of/.test(line) && sibs.length && sibs.every(function (k) { return toldSiblings.indexOf(k) >= 0; })) line = '';
      if (line) toldSiblings.push(g[0]);
      if (line) text += '<br>' + (/^[MF]$/.test(both) ? one + (/father/.test(g[1]) ? ' grandfathers' : ' grandmothers') : dico.pronom2[sex] + g[1]) + line;
    });
    // the more distant relatives, only those with a disease
    distantRelatives(obj, indexID, hasSigns).forEach(function (r) { text += '<br>' + distantLabel(obj, r, dico.pronom2[sex]) + textline(obj, r.row, 'distant'); });
    
    if (obj.some(function (p) { return p.letter; })) text = text.split('<br>').map(function (line) { return GeneTreePhenotype.finishList(line, '; '); }).join('<br>');
    // Final polishing
    text = text.replace(/ \) \(/g, ''); //remove ") ("
    text = text.replace(/ {2,}/g, ' '); //replace double space by simple space
    text = text.replace(/\) \(/g, ', '); //replace ) (  by ", "
    return text;
  }
  
  // " (first cousins)", '' when only the box "Consanguineous" says it, or for distant relatives
  function kinWords(k) {
    let words = {'0-1': k.elder == 'F' ? 'mother and son' : 'father and daughter', '0-2': k.elder == 'F' ? 'grandmother and grandson' : 'grandfather and granddaughter', '1-3': k.elder == 'F' ? 'great-aunt and great-nephew' : 'great-uncle and great-niece', '1-1': k.full ? 'brother and sister' : 'half-brother and half-sister', '1-2': k.elder == 'F' ? 'aunt and nephew' : 'uncle and niece',
      '2-2': k.double ? 'double first cousins' : k.full ? 'first cousins' : 'half first cousins', '2-3': 'first cousins once removed', '3-3': 'second cousins'}[k.up + '-' + k.down];
    return words ? ' (' + words + ')' : '';
  }
  // The partners of the index case: related to him or her, a disease, a sign, a genetic test, a comment (as in French)
  function partnersText(obj, i) {
    let p = obj[i], list = (p.partners || []).map(function (n) { return getRowByName(obj, n); }).filter(function (r) { return r !== undefined; }), out = '';
    // a donor, a surrogate: not a partner. "Sperm donation: a son, an ongoing pregnancy.", then what is known of him or her
    let art = function (r) { return storyMarks(obj[r]).donor; }, ART = {sperm: ['Sperm donation', 'The donor'], egg: ['Egg donation', 'The donor'], embryo: ['Embryo donation', 'The donor'], surrogate: ['Surrogacy', 'The surrogate']},
        couples = list.filter(function (r) { return !art(r); }).length;
    list.forEach(function (r) {
      let gift = ART[art(r)];
      if (gift) {
        let n = storyArtChildren(obj, p, obj[r]), some = function (k, one, many) { return n[k] ? [n[k] > 1 ? n[k] + ' ' + many : one] : []; },
            kids = some('M', 'a son', 'sons').concat(some('F', 'a daughter', 'daughters'), some('U', 'a child', 'children'), some('P', 'an ongoing pregnancy', 'ongoing pregnancies'));
        out += '<br>' + gift[0] + (kids.length ? ': ' + andList(kids) : '') + '.';
        obj = obj.slice(); obj[r] = Object.assign({}, obj[r], {donor_type: ''});
      }
      let q = obj[r], who = gift ? gift[1] : couples > 1 ? 'One of ' + dico.pronom2[p.sex].toLowerCase() + ' partners' : dico.pronom2[p.sex] + ' partner', kin = p.related && p.related[q.name],
          ill = storyDiseases(q).length || hasSigns(q) || genesText(storyGenes(q)) || oncoText(q), line = '';
      if (kin) out += '<br>' + who + ' is a relative' + kinWords(kin) + '.';
      if (ill || marksList(q).length || String(q.comment == null ? '' : q.comment).trim()) line = '<br>' + who + textline(obj, r, ill ? 'distant' : 'grandparent').replace(/ (?:He|She) (?:is|was) one of .*$/, '');
      out += line;
      // the partner's own family; with several partners, "one of her partners", then "this partner"
      partnerRelatives(obj, i, r, hasSigns).forEach(function (f, n) {
        out += '<br>' + partnerLabel(obj, f, !gift && couples > 1 && (line || n) ? 'This partner' : who) + textline(obj, f.row, 'distant');
      });
    });
    return out;
  }
  // "Her partner's father", "A sister of her partner", "A maternal first cousin of his partner", "A son of her partner (other union)"
  function partnerLabel(obj, r, who) {
    let sex = obj[r.row].sex, pick = function (m, f, u) { return sex == 'M' ? m : sex == 'F' ? f : u; }, far = function (n) { return 'great-'.repeat(Math.max(n, 0)); },
        side = !r.side ? '' : r.side == 'pat' ? 'paternal ' : 'maternal ', of = ' of ' + who.charAt(0).toLowerCase() + who.slice(1);
    if (r.down == 0) return (r.up == 1 ? 'The ' : 'The ' + side) + (r.up == 1 ? pick('father', 'mother', 'parent') : far(r.up - 2) + pick('grandfather', 'grandmother', 'grandparent')) + of;
    if (r.up == 0) return 'A ' + (r.down == 1 ? pick('son', 'daughter', 'child') : far(r.down - 2) + pick('grandson', 'granddaughter', 'grandchild')) + of + ' (other union)';
    if (r.up == 1 && r.down == 1) return 'A ' + (r.half ? (r.half == 'pat' ? 'paternal ' : 'maternal ') + 'half-' : '') + pick('brother', 'sister', 'sibling') + of;
    if (r.up == 1) return 'A ' + far(r.down - 2) + pick('nephew', 'niece', 'nephew or niece') + of;
    if (r.down == 1) return 'A ' + side + far(r.up - 2) + pick('uncle', 'aunt', 'uncle or aunt') + of;
    if (r.up == 2 && r.down == 2) return 'A ' + side + 'first cousin' + of;
    return 'A distant ' + side + 'relative' + of;
  }

  // "Her maternal great-grandfather (father of her maternal grandmother)", "A great-nephew", "A daughter of a paternal first cousin"
  function distantLabel(obj, r, own) {
    let sex = obj[r.row].sex, fem = sex == 'F', far = function (n) { return 'great-'.repeat(Math.max(n, 0)); },
        pick = function (m, f, u) { return sex == 'M' ? m : fem ? f : u; },
        side = !r.side ? '' : r.side == 'pat' ? 'paternal ' : 'maternal ',
        gp = r.up < 3 ? '' : own.toLowerCase() + ' ' + side + (obj[r.line].sex == 'F' ? 'grandmother' : 'grandfather'),
        branch = gp ? ' (through ' + gp + ')' : '';
    if (r.down == 0) return own + ' ' + side + far(r.up - 2) + (fem ? 'grandmother' : 'grandfather')
      + (r.up == 3 ? ' (' + (fem ? 'mother' : 'father') + ' of ' + gp + ')' : branch);
    if (r.up == 0) return 'A ' + far(r.down - 2) + pick('grandson', 'granddaughter', 'grandchild');
    if (r.up == 1) return 'A ' + far(r.down - 2) + pick('nephew', 'niece', 'nephew or niece');
    if (r.up == 2) return 'A ' + (r.down == 3 ? pick('son', 'daughter', 'child') : 'descendant') + ' of a ' + side + 'first cousin';
    if (r.down == 1) return 'A ' + side + far(r.up - 2) + pick('uncle', 'aunt', 'uncle or aunt') + branch;
    if (r.up == 3 && r.down == 3) return 'A ' + side + 'second cousin' + branch;
    return 'A distant ' + side + 'relative' + branch;
  }

  // "BRCA1+ (c.68_69del, class 5)", "variant of uncertain significance in PALB2", "negative for BRCA2", "awaited for ATM"
  function genesText(genes) {
    let and = function (l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; };
    let more = function (g) { return genes.more[g] ? ' (' + genes.more[g] + ')' : ''; };
    return genes.pos.map(function (g) { return g + '+' + more(g); })
      .concat(genes.vus.map(function (g) { return 'variant of uncertain significance in ' + g + more(g); }))
      .concat(genes.neg.length ? ['negative for ' + and(genes.neg)] : [], genes.wait.length ? ['awaited for ' + and(genes.wait)] : [],
        genes.panel ? ['cancer gene panel ' + (genes.panel === 'N' ? 'negative' : 'awaited')] : []).join(', ');
  }
  // after a relative in a list: " (BRCA1+)"
  function genesInline(p) { let words = genesText(storyGenes(p)); return words ? ' (' + words + ')' : ''; }

  // the operations, the MMR and MSI of the tumours, the polyps, as in French
  function oncoText(p) { return gtOnco.sentences(p).join(' '); }
  function oncoAlone(p) { let t = oncoText(p); return ': ' + t.charAt(0).toLowerCase() + t.slice(1).replace(': ', ', '); }

  // What the index case's own fields say, as in French (story.fr.js): the receptors of the tumour, the risk factors
  // of CanRisk, the genetic tests. " Sentence. Sentence."
  function indexDetails(p) {
    let who = dico.pronom[p.sex], poss = ({M: 'His', F: 'Her'})[p.sex] || 'Their', out = [], known = function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ''; };
    let receptors = [['er', 'oestrogen receptor'], ['pr', 'progesterone receptor'], ['her2', 'HER2'], ['ck14', 'CK14'], ['ck56', 'CK5/6']]
      .filter(function (r) { return /^[PN]$/.test(p[r[0] + '_bc_pathology']); })
      .map(function (r) { return r[1] + (p[r[0] + '_bc_pathology'] === 'P' ? ' positive' : ' negative'); });
    if (receptors.length) out.push('Breast tumour: ' + receptors.join(', '));
    if (known('menarche')) out.push(who + ' was ' + p.menarche + ' at menarche');
    if (known('first_birth')) out.push(who + ' was ' + p.first_birth + ' at the birth of the first child');
    if (p.oc_use === 'N') out.push(who + ' has never taken the combined contraceptive pill');
    else if (known('oc_use')) {
      let use = String(p.oc_use).replace('<', '').split(':');
      let years = lang['OC_yrs_radio' + use[1] + '_txt'] || (use[1] ? use[1] + (use[1] > 1 ? ' years' : ' year') : '');
      out.push(who + ' has taken the combined contraceptive pill' + (use[0] === 'C' ? ' (within the last two years)' : '') + (years ? ' for ' + years.trim() : ''));
    }
    if (p.mht_use === 'N') out.push(who + ' has not taken hormone replacement therapy');
    else if (known('mht_use')) out.push(who + ' has taken hormone replacement therapy' + (p.mht_use === 'F' ? ' (stopped more than five years ago)'
      : p.mht_use_type ? (p.mht_use === 'E' ? ', oestrogen only' : '') + ' (within the last five years)' : '') + (known('mht_use_yrs') ? ', for ' + p.mht_use_yrs + ' years in total' : ''));
    gtMeasures.sentences(p, 'en').forEach(function (s) { out.push(s.replace(/\.$/, '')); });   // BMI, height, weight, head circumference
    if (known('alcohol')) out.push(poss + ' mean daily alcohol intake is ' + (isNaN(p.alcohol) ? p.alcohol : Math.round(p.alcohol * 10) / 10) + ' g');
    if (p.menopause === 'N') out.push(who + ' is not menopausal');
    else if (known('menopause')) out.push(who + ' was ' + p.menopause + ' at menopause');
    if (known('mdensity')) out.push(poss + ' BI-RADS score (breast density) is "' + p.mdensity + '" (' + lang.mdensity[p.mdensity] + ')');
    if (known('tl')) out.push(who + (p.tl === 'N' ? ' has not had' : ' has had') + ' a tubal ligation');
    if (known('endo')) out.push(who + (p.endo === 'N' ? ' does not have' : ' has') + ' endometriosis');
    let genes = genesText(storyGenes(p, true));
    if (genes) out.push('Genetic test: ' + genes);
    return out.map(function (t) { return ' ' + t + '.'; }).join('') + (oncoText(p) ? ' ' + oncoText(p) : '');
  }

  function textIndex(obj, i){
      let result = {'index':'', 'child':'', 'fratrie':''},
          sex = obj[i].sex,
          status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
      
      //civil
      // "Ms Marie DUPONT, born in 1984 (42 years old), was seen…"; without a name "The patient, born…"
      let civil = textCivil(obj, i);
      result.index = (civilName(obj[i]) || 'The patient') + (/born/.test(civil) ? ',' + civil + ',' : civil);
      let sought = storySought(obj, i);
      result.index += " was seen for a genetic consultation" + (sought.length ? " to look for the " + andList(sought) + " variant known in the family" : storyOnco(obj) ? " to assess a possible familial predisposition" : '');
      
      // motif de consultation
      let text_neg = '. On the day of the consultation, ' + dico.pronom3[sex] + (storyOnco(obj) ? ' had no personal history of cancer' : ' had no notable medical history'),
          text_pos = sought.length ? ". " + dico.pronom[sex] + " has a personal history of " : " in the context of a personal history of ";
      if (hasSigns(obj[i]) || storyCancerUnsure(obj[i])) text_neg = '';   // told by the sentence of the phenotype
      result.index += getPatho(obj, i,text_neg, text_pos)+'.';
      let inContext = result.index.indexOf(text_pos) > 0;
      result.index += indexDetails(obj[i]);
      if (obj[i].letter) result.index += ' ' + phenoText(obj[i], {subject: dico.pronom[sex], past: status == 'décés', also: inContext}) + '.';
      if (marksText(obj[i])) result.index += ' ' + dico.pronom[sex] + marksText(obj[i]) + '.';
      if (obj[i].gift) result.index += ' ' + dico.pronom[sex] + ' was ' + giftWords(obj[i]) + '.';
  
      //enfant & conjoint
      let text_child_neg = storyChild(obj[i]) || storyChildrenUnsure(obj[i]) ? '' : " " + dico.pronom[sex] + ' ' + dico.presenter[status] + " no children" + (obj[i].infertile === undefined ? '' : ' (' + infertileText(obj[i]) + ')') + '.';
      result.child = spaced(getChildList(obj,i,text_child_neg), fetusText(obj, undefined, obj[i].name));
  
      //fratrie
      let text_frat_neg = onlyChild(obj[i]);
      result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));
  
      //final
      return [result.index, result.fratrie, result.child].filter(function (t) { return t.trim(); }).join('<br>')
  }

  // "She is an only child.": only when it is said (the box of the person's sheet, the free text, the patient's
  // answers), not because no brother or sister was typed
  function onlyChild(p) {
    return p.only_child ? ' ' + dico.pronom[p.sex] + ' ' + dico.etre[p.hasOwnProperty('status') ? 'décés' : 'vie'] + ' an only child.' : '';
  }
  // "ongoing pregnancy", "ongoing pregnancy (12 weeks)", "ongoing pregnancy (2 fetuses)"
  function ongoingText(list) {
    let term = list.map(function (g) { return g.term; }).filter(Boolean)[0],
        sexes = list.every(function (g) { return /^[MF]$/.test(g.sex); }) ? andList(list.map(function (g) { return g.sex === 'M' ? 'male' : 'female'; })) : '',
        said = [list.length > 1 ? list.length + ' fetuses' + (sexes ? ', ' + sexes : '') : '', term ? term + ' weeks' : '', list.length === 1 && sexes ? sexes + ' fetus' : ''].filter(Boolean).join(', ');
    return list.length ? 'ongoing pregnancy' + (said ? ' (' + said + ')' : '') : '';
  }
  
  // kind 'grandparent': the absence of a cancer is not told ('' when there is nothing else to tell); 'distant': no sibship
  function textline(obj, i, kind){
    let result = {'civil':'', 'patho':'', 'fratrie':''},
        sex = obj[i].sex,
        status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie'),
        name = civilName(obj[i]),
        born = bornText(obj[i]);
  
    //civil
    if (status == 'décés') {
      // "His paternal grandmother, born in 1930, died at the age of 49." / "Her father, Mr Jean DUPONT, died."
      let parts = [name, born].filter(given);
      name = parts.length ? parts.join(', ') : '';
      result.civil = ' died' + (given(obj[i].age) ? atAge(obj[i].age, obj[i].about) : '');
    } else if (born) {
      result.civil = ' was ' + born + (given(obj[i].age) ? ' (' + ageWords(obj[i]) + ')' : '');   // "Her father was born in 1956 (70 years old)."
    } else if (given(obj[i].age)) {
      result.civil = ' is ' + ageWords(obj[i]);   // "Her father is 70 years old."
    }
    if (name) name = ', ' + name + ',';
  
    //patho
    // "Her father has no history of cancer", "Her grandfather had no history of cancer"
    let has = (result.civil != '' ? '. ' + dico.pronom[sex] : '') + ' ' + dico.presenter[status],
        healthy = storyHealthy(obj[i], storyOnco(obj)),      // told only when it was entered (js/main.js)
        text_neg = !healthy ? '' : has + (storyOnco(obj) || healthy == 'cancer_only' ? ' no history of cancer' : ' no notable medical history'),
        text_pos = has + ' a history of ';
    let other = getPatho(obj, i, '', '#').indexOf('#') >= 0, signs = hasSigns(obj[i]), silent = !kind && !healthy && !other && !obj[i].letter;
    if ((signs && !other) || storyCancerUnsure(obj[i]) || storySudden(obj[i]) || kind == 'grandparent' || (kind == 'distant' && !other)) text_neg = '';   // told for a sign or a test
    // "Her mother died at the age of 60. She had a history of breast cancer diagnosed at the age of 45."
    result.patho = (diedIll(obj[i]) ? deathDiseases(obj, i, text_pos) : getPatho(obj, i,text_neg, text_pos))+'.';
    // "Son père présente…", "Son père est né en 1950. Il présente…"
    if (obj[i].letter) {
      let alone = (signs || kind == 'grandparent') && !other && result.civil == '';
      let words = phenoText(obj[i], {subject: alone ? '' : dico.pronom[sex], past: status == 'décés', also: other}) + '.';
      result.patho = alone ? result.patho.slice(0, -1) + words : result.patho + ' ' + words;
    }
    let genes = genesText(storyGenes(obj[i]));
    let onco = oncoText(obj[i]);
    let marks = marksText(obj[i]), said = String(obj[i].comment == null ? '' : obj[i].comment).trim();
    // a relative of whom only this is known: "The mother of her partner is a carrier (tested in 2019).", "A brother of her partner: …"
    if (kind == 'distant' && !other && !obj[i].letter && result.civil == '' && (marks || said))
      return name + (marks ? marks + (said ? ' (' + said + ')' : '') : ': ' + said.replace(/\.$/, '')) + '.' + (genes ? ' Genetic test: ' + genes + '.' : '') + (onco ? ' ' + onco : '');
    if (genes) result.patho += ' Genetic test: ' + genes + '.';
    if (onco) result.patho += ' ' + onco;
    if (marks) result.patho += ' ' + dico.pronom[sex] + marks + '.';
  
    //fratrie
    if (kind == 'distant' && !other && !obj[i].letter && genes && result.civil == '') return name.replace(/,$/, '') + ': genetic test, ' + genes + '.' + (onco ? ' ' + onco : '');
    if (kind == 'distant' && !other && !obj[i].letter && onco && result.civil == '') return name.replace(/,$/, '') + oncoAlone(obj[i]);
    if (kind == 'distant') return name + result.civil + result.patho;
    let text_frat_neg = onlyChild(obj[i]);
    result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));
  
    if ((kind == 'grandparent' || silent) && !other && !obj[i].letter) {
      let comment = String(obj[i].comment == null ? '' : obj[i].comment).trim(), start = '',
          frat = result.fratrie.trim();
      if (result.civil != '') start = name + result.civil + (comment ? ' (' + comment + ')' : '') + '.';
      else if (name) start = ' is ' + name.replace(/^, |,$/g, '') + (comment ? ' (' + comment + ')' : '') + '.';   // only the name is known
      else if (comment) start = ': ' + comment.replace(/\.$/, '').replace(/: /g, ', ') + '.';
      if (genes) start += start ? ' Genetic test: ' + genes + '.' : ': genetic test, ' + genes + '.';
      if (onco) start += start ? ' ' + onco : oncoAlone(obj[i]);
      if (marks) start += (start ? ' ' + dico.pronom[sex] : '') + marks + '.';
      // a parent of whom nothing was said
      if (silent && !comment && !genes && !onco && !marks) start += start ? ' ' + dico.pronom2[sex] + ' medical history is not documented.' : ': medical history not documented.';
      if (start || !frat) return start + (frat ? ' ' + frat : '');
      // "Her paternal grandfather is one of three children: …"
      return frat.indexOf(dico.pronom[sex] + ' ') == 0 ? ' ' + frat.slice(dico.pronom[sex].length + 1) : ': ' + frat.charAt(0).toLowerCase() + frat.slice(1);
    }

    // "Her father: disease, not answered.", as in French
    if (result.civil == '' && !other && !text_neg && said && !obj[i].letter) result.patho = result.patho.replace(' (' + obj[i].comment + ')', ': ' + said.replace(/\.$/, '').replace(/: /g, ', '));

    //final
    return name + result.civil + result.patho  + ' ' + result.fratrie
  }
  
  // "Ms Marie DUPONT" ('' without a name); the name typed in one piece "DUPONT Marie" is told the English way round; no title before a first name alone
  function civilName(p) {
    if (!given(p.civil_name)) return '';
    let parts = typeof civilNameParts === 'function' ? civilNameParts(p) : {};
    return spaced(storyMinor(p) || (parts.first && !parts.last) ? '' : dico.civil[p.sex] || '', [parts.first, parts.last].filter(given).join(' ') || p.civil_name).trim();
  }
  function bornText(p) { return given(p.dbirth) ? 'born on ' + p.dbirth : given(p.yob) ? 'born in ' + p.yob : ''; }

  // " born in 1984 (42 years old)", " (deceased at the age of 45)", '' when nothing is known
  // noDeath: leave out "(deceased at the age of 45)", written after it by deathText
  function textCivil(obj,i,noDeath){
    let dead = obj[i].hasOwnProperty('status'), born = bornText(obj[i]), out = born ? ' ' + born : '';
    if (noDeath && dead) return out;
    if (given(obj[i].age)) return out + ' (' + (dead ? 'deceased' + atAge(obj[i].age, obj[i].about) : ageWords(obj[i])) + ')';
    return out + (dead ? ' (deceased)' : '');
  }

  // Related parents: "a sister (mother of the consultand)", who has a line of her own (storyFamily, js/main.js)
  var DIRECT = {index: 'the consultand', father: 'father of the consultand', mother: 'mother of the consultand', gpp: 'paternal grandfather of the consultand', gmp: 'paternal grandmother of the consultand',
    gpm: 'maternal grandfather of the consultand', gmm: 'maternal grandmother of the consultand'};

  // What the boxes of the sheet say, as in French: "adopted", "a carrier", "the sperm donor"
  function marksList(p) {
    let m = storyMarks(p), out = [];
    if (m.adopted) out.push(m.adopted == 'in' ? 'adopted' : 'placed for adoption');
    if (m.carrier) out.push('a carrier' + ({het: ' (heterozygous)', hom: ' (homozygous)', compound_het: ' (compound heterozygous)'}[m.copy] || ''));
    if (m.donor) out.push({sperm: 'the sperm donor', egg: 'the egg donor', embryo: 'the embryo donor', surrogate: 'the gestational carrier'}[m.donor]);
    return out;
  }
  function marksText(p) { let list = marksList(p); return list.length ? (p.hasOwnProperty('status') ? ' was ' : ' is ') + andList(list) : ''; }
  function infertileText(p) { return 'infertility of the couple' + (p.infertile ? ': ' + p.infertile : ''); }
  function giftWords(p) { return {sperm: 'born of a sperm donation', egg: 'born of an egg donation', embryo: 'born of an embryo donation', surrogate: 'born to a gestational carrier'}[p.gift]; }
  function marksInline(p, twin) {
    let list = marksList(p).map(function (w) { return w.replace(/^(?:an?|the) /, ''); });
    if (p.infertile !== undefined) list.push(infertileText(p));
    if (twin) list.push(({mztwin: 'monozygotic ', dztwin: 'dizygotic '}[twin] || '') + 'twin');
    return list.length ? ' (' + list.join(', ') + ')' : '';
  }
  // the children told with one of their parents: with the other one, in another line, they are not told as other people
  var toldWith = {};

  // A list of relatives. of: the row of the parent, for a list of children. Those with nothing to tell are counted, after the others:
  // "a sister (50 years old), another sister, two brothers"
  function relativesText(obj, list, words, side, more, self, of) {
    let told = [], plain = {}, seen = {}, groups = {}, pairs = {};
    let detailsOf = function (k, kind) {
      let p = obj[k], ill = diedIll(p), civil = textCivil(obj, k, ill);
      return civil + marksInline(p, kind) + (p.gift && side ? ' (' + giftWords(p) + ')' : '') + (ill ? deathText(obj, k, civil) + deathDiseases(obj, k, ', with a history of ') : getPatho(obj, k, '', ' with a history of ')) + phenoInline(p) + genesInline(p) + gtOnco.inline(p) + (more ? more(k) : '');
    };
    // two twins of whom the same is known: "two monozygotic twin brothers born in 2024 (3 years old)"
    list.forEach(function (k, n) {
      let p = obj[k];
      if (p.direct || p.groupOf !== undefined || pairs[k] !== undefined || (self && storyTwin(self, p)) || !/^[MF]$/.test(p.sex)) return;
      let same = list.slice(n + 1).filter(function (j) { return storyTwin(p, obj[j]); });
      if (same.length !== 1 || obj[same[0]].sex !== p.sex || obj[same[0]].direct || detailsOf(k, '') !== detailsOf(same[0], '') || diedIll(p) || storyDiseases(p).length || p.letter) return;
      pairs[k] = storyTwin(p, obj[same[0]]); pairs[same[0]] = '';
    });
    list.forEach(function (k) {
      if (pairs[k] === '') return;
      if (pairs[k]) {
        if (of !== undefined) toldWith[obj[k].name] = of;
        seen[obj[k].sex] = true;
        told.push('two ' + ({mztwin: 'monozygotic twin ', dztwin: 'dizygotic twin '}[pairs[k]] || 'twin ') + words[obj[k].sex].replace(/^an? /, '') + 's' + side + detailsOf(k, ''));
        return;
      }
      if (obj[k].direct) { told.push(words[obj[k].sex] + side + ' (' + DIRECT[obj[k].direct] + ')'); seen[obj[k].sex] = true; return; }
      let p = obj[k], twin = self ? storyTwin(self, p) : '',          // "a dizygotic twin sister"
          details = detailsOf(k, twin ? '' : storyTwinIn(obj, list, k));
      // several people in one symbol ("3", "n"; family.expandGroups): "three brothers (45 years old)", "several daughters"
      if (p.groupOf !== undefined && (details || p.groupSize === 'n')) {
        if (groups[p.groupOf]) return;
        groups[p.groupOf] = seen[p.sex] = true;
        let noun = words[p.sex].replace(/^an? /, ''), again = of !== undefined && toldWith[p.name] !== undefined && toldWith[p.name] !== of;
        if (!again) toldWith[p.name] = of;
        told.push((p.groupSize === 'n' ? 'several' : numberWord(p.groupSize)) + ' ' + (noun === 'child' ? 'children' : noun + 's') + side + (again ? ' (already mentioned)' : details));
        return;
      }
      if (of !== undefined && details) {
        if (toldWith[p.name] === undefined) toldWith[p.name] = of;
        else if (toldWith[p.name] !== of) { told.push(words[p.sex] + ' (already mentioned)'); seen[p.sex] = true; return; }
      }
      if (twin) { told.push(words[p.sex].replace(/^an? /, {mztwin: 'a monozygotic twin ', dztwin: 'a dizygotic twin '}[twin] || 'a twin ') + side + details); seen[p.sex] = true; }
      else if (details) { told.push(words[p.sex] + side + details); seen[p.sex] = true; }
      else plain[p.sex] = (plain[p.sex] || 0) + 1;
    });
    ['M', 'F', 'U'].forEach(function (s) {
      if (!plain[s]) return;
      let noun = words[s].replace(/^an? /, '');
      told.push((plain[s] === 1 ? (seen[s] ? 'another ' + noun : words[s])
        : numberWord(plain[s]) + (seen[s] ? ' other ' : ' ') + (noun === 'child' ? 'children' : noun + 's')) + side);
    });
    return told.join(', ');
  }

// "two miscarriages", "one stillbirth"
// test: whose they are, for what is written about them: "one termination (23 weeks, spinal muscular atrophy)"
function lossesList(counts, obj, test) {
  let words = [['miscarriage', 'miscarriages'], ['termination', 'terminations'], ['stillbirth', 'stillbirths'], ['ectopic pregnancy', 'ectopic pregnancies']],
      note = function (j) { let n = storyLossNotes(obj, ['miscarriage', 'termination', 'stillbirth', 'ectopic'][j], test); return n.length ? ' (' + (n.length < counts[j] ? n.length + ' of them: ' : '') + n.join('; ') + ')' : ''; };
  return words.map(function (w, j) { return counts[j] > 0 ? numberWord(counts[j]) + ' ' + w[counts[j] > 1 ? 1 : 0] + note(j) : ''; }).filter(given);
}
function lossKind(obj, k) {
  return ['miscarriage', 'termination', 'stillbirth', 'ectopic'].findIndex(function (o) { return checkOption(obj, k, o); });
}
// an ongoing pregnancy (unknown sex, not a loss) is not told among the children
function isPregnancy(p) { return isStoryPregnancy(p); }

  // with a group whose number is not known ("n" in the symbol)
  function atLeast(obj, list) { return list.some(function (k) { return obj[k].groupSize === 'n'; }) ? 'at least ' : ''; }

  // The index case: "She has two children: a son (10 years old), a daughter. Other pregnancies: one miscarriage."
  // A relative (between brackets, no suffix): "mother of a son (10 years old), one miscarriage"
  function getChildList(obj, i, text_child_neg, suffixe='.') {
    let sex = obj[i].sex, children = [], losses = [0, 0, 0, 0];
    for (let k = 0; k < obj.length; k++) {
      if (isPregnancy(obj[k]) || obj[k].hasOwnProperty('noparents')) continue;
      if (obj[k].father != obj[i].name && obj[k].mother != obj[i].name) continue;
      let kind = lossKind(obj, k);
      if (kind >= 0) losses[kind]++; else children.push(k);
    }
    let lost = lossesList(losses, obj, function (p) { return p.father == obj[i].name || p.mother == obj[i].name; }),
        ongoing = ongoingText(storyOngoing(obj, function (p) { return p.father == obj[i].name || p.mother == obj[i].name; }));
    if (obj[i].proband == true && ongoing) ongoing = ' ' + ongoing.charAt(0).toUpperCase() + ongoing.slice(1) + '.';
    else if (ongoing && !children.length && !lost.length) return ongoing + suffixe;
    if (!children.length && !lost.length) return text_child_neg + ongoing;
    // "a son (10 years old)" / "two children: a son, a daughter" / "two sons"
    let list = relativesText(obj, children, dico.enfant, '', undefined, undefined, i),
        text = children.length > 1 && /, /.test(list) ? atLeast(obj, children) + numberWord(children.length) + ' children: ' + list : list;
    // the unions of the index case with a living child, in the order of the table: "three children from two unions: a son; two daughters"
    if (obj[i].proband == true) {
      let unions = [];
      children.forEach(function (k) {
        let couple = obj[k].father + '|' + obj[k].mother, u = unions.filter(function (x) { return x.couple === couple; })[0];
        if (!u) unions.push(u = {couple: couple, list: []});
        u.list.push(k);
      });
      if (unions.length > 1) text = atLeast(obj, children) + numberWord(children.length) + ' children from ' + numberWord(unions.length) + ' unions: '
        + unions.map(function (u) { return relativesText(obj, u.list, dico.enfant, '', undefined, undefined, i); }).join('; ');
    }
    if (obj[i].proband == true) {
      let has = dico.pronom[sex] + ' ' + dico.presenter[obj[i].hasOwnProperty('status') ? 'décés' : 'vie'] + ' ';
      return has + (children.length ? text : 'no children') + (lost.length ? (children.length ? '. Other pregnancies: ' : '. Pregnancies: ') + lost.join(', ') : '') + suffixe + ongoing;
    }
    if (children.length) text = ({M: 'father of ', F: 'mother of '}[sex] || 'parent of ') + text;
    return [text].concat(lost, ongoing).filter(given).join(', ') + suffixe;
  }

  // "She is one of three children: a sister (50 years old), a brother. Her parents had one miscarriage.
  // She has a half-brother on her father's side."
  function getFratList(obj, i, text_frat_neg) {
    let fath = obj[i].father, moth = obj[i].mother, sex = obj[i].sex, own = dico.pronom2[sex],
        status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie'),
        full = [], paternal = [], maternal = [], losses = [0, 0, 0, 0], ofFather = [0, 0, 0, 0], ofMother = [0, 0, 0, 0];
    if (typeof fath === 'undefined' || obj[i].hasOwnProperty('noparents')) return '';   // no parents known
    for (let k = 0; k < obj.length; k++) {
      if (k == i || isPregnancy(obj[k]) || obj[k].hasOwnProperty('noparents')) continue;
      let sameFather = obj[k].father == fath, sameMother = obj[k].mother == moth, kind;
      if (!sameFather && !sameMother) continue;
      if ((kind = lossKind(obj, k)) >= 0) (sameFather && sameMother ? losses : sameFather ? ofFather : ofMother)[kind]++;
      else (sameFather && sameMother ? full : sameFather ? paternal : maternal).push(k);
    }
    // a pregnancy of the parents, together or with someone else
    let withOf = function (test, before) { let t = ongoingText(storyOngoing(obj, function (p) { return p !== obj[i] && test(p); })); return t ? ' ' + before + ': ' + t + '.' : ''; },
        pregnant = withOf(function (p) { return p.father == fath && p.mother == moth; }, own + ' parents')
          + withOf(function (p) { return p.father == fath && p.mother != moth; }, 'Other union of ' + own.toLowerCase() + ' father')
          + withOf(function (p) { return p.father != fath && p.mother == moth; }, 'Other union of ' + own.toLowerCase() + ' mother');
    let of = function (his, hers) { return function (p) { return p !== obj[i] && (p.father == fath) === his && (p.mother == moth) === hers; }; };
    let lost = lossesList(losses, obj, of(true, true)), lostFather = lossesList(ofFather, obj, of(true, false)), lostMother = lossesList(ofMother, obj, of(false, true)), half = {M: 'a half-brother', F: 'a half-sister', U: 'a half-sibling'}, out = [];
    if (!full.length && !paternal.length && !maternal.length && !lost.length && !lostFather.length && !lostMother.length) return text_frat_neg + pregnant;
    // the children of a brother or a sister: " (mother of a son (10 years old))"
    let more = function (k) { let t = getChildList(obj, k, '', ''); return t ? ' (' + t + ')' : ''; };
    let who = dico.pronom[sex] + ' ', has = who + dico.presenter[status] + ' ';
    if (full.length) out.push(who + dico.etre[status] + ' one of ' + atLeast(obj, full) + numberWord(full.length + 1) + ' children: ' + relativesText(obj, full, dico.fratrie, '', more, obj[i]) + '.');
    else out.push(paternal.length || maternal.length ? has + 'no full siblings.' : text_frat_neg.trim());
    if (lost.length) out.push(own + ' parents had ' + andList(lost) + '.');
    if (paternal.length) out.push(has + relativesText(obj, paternal, half, ' on ' + own.toLowerCase() + " father's side", more) + '.');
    // the losses of a parent with someone else are not those of "her parents"
    if (lostFather.length) out.push('Other union of ' + own.toLowerCase() + ' father: ' + andList(lostFather) + '.');
    if (maternal.length) out.push(has + relativesText(obj, maternal, half, ' on ' + own.toLowerCase() + " mother's side", more) + '.');
    if (lostMother.length) out.push('Other union of ' + own.toLowerCase() + ' mother: ' + andList(lostMother) + '.');
    return out.filter(given).join(' ') + pregnant;
  }
}
