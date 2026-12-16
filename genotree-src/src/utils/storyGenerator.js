/**
 * storyGenerator.js
 * Generates a plain-text clinical narrative from a GenoTree pedigree.
 * Adapted from GeneTree's story.eng.js / story.fr.js for GenoTree's data format.
 *
 * Key differences from GeneTree:
 *  - conditions: [{name, age, color}] array instead of flat _diagnosis_age keys
 *  - status === 1 for deceased (not hasOwnProperty('status'))
 *  - terminated / miscarriage booleans instead of checkOption()
 *  - proband found by ind.proband === true
 *  - sex can be 'U' (unknown)
 */

import { ONCOLOGICAL_DISEASES, NEURODEV_DISEASES } from '../config/diseases.js';
import { PhenotypeEngine } from './phenotypeEngine.js';

// ── Gender agreement dictionaries ─────────────────────────────────────────

const DICO = {
  en: {
    pronom:   { M: 'He',   F: 'She',    U: 'They'     },
    pronom2:  { M: 'His',  F: 'Her',    U: 'Their'    },
    pronom3:  { M: 'he',   F: 'she',    U: 'they'     },
    civil:    { M: 'Mr',   F: 'Ms',     U: ''         },
    born:     { M: 'born', F: 'born',   U: 'born'     },
    deceased: { M: 'deceased', F: 'deceased', U: 'deceased' },
    etre:     { alive: 'is',   dead: 'was'            },
    presenter:{ alive: 'have', dead: 'had'            },
    child:    { M: 'a son', F: 'a daughter', U: 'a child' },
    fratrie:  { M: 'a brother', F: 'a sister', U: 'a sibling' },
  },
  fr: {
    pronom:   { M: 'Il',   F: 'Elle',   U: 'Il/Elle'  },
    pronom2:  { M: 'Son',  F: 'Sa',     U: 'Son/Sa'   },
    pronom3:  { M: 'il',   F: 'elle',   U: 'il/elle'  },
    civil:    { M: 'M.',   F: 'Mme',    U: ''         },
    born:     { M: 'né',   F: 'née',    U: 'né(e)'    },
    deceased: { M: 'décédé', F: 'décédée', U: 'décédé(e)' },
    etre:     { alive: 'est',  dead: 'était'           },
    presenter:{ alive: 'présente', dead: 'présentait' },
    child:    { M: 'un fils', F: 'une fille', U: 'un enfant' },
    fratrie:  { M: 'un frère', F: 'une sœur', U: 'un(e) frère/sœur' },
  },
};

// ── Number words (French only, 1-20) ─────────────────────────────────────

const FR_WORDS = ['','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix',
  'onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf','vingt'];

function inWords(n, lang) {
  if (lang === 'fr' && n >= 1 && n <= 20) return FR_WORDS[n];
  return String(n);
}

// ── Lookup helpers ────────────────────────────────────────────────────────

function findById(individuals, name) {
  return individuals.find(ind => ind.name === name) ?? null;
}

function findProband(individuals) {
  return individuals.find(ind => ind.proband === true) ?? null;
}

function isDeceased(ind) {
  return ind.status === 1;
}

function isTerminated(ind) {
  return ind.terminated === true;
}

function isMiscarriage(ind) {
  return ind.miscarriage === true || ind.terminated_type === 'SAB';
}

function isStillbirth(ind) {
  return ind.terminated_type === 'SB';
}

function isSpecialNode(ind) {
  // Skip pregnancy-outcome nodes (miscarriage, termination, stillbirth)
  return isMiscarriage(ind) || isTerminated(ind);
}

function findChildren(individuals, parentId) {
  return individuals.filter(ind =>
    ind.father === parentId || ind.mother === parentId
  );
}

// ── Disease name resolution ───────────────────────────────────────────────

/**
 * Resolve a stored condition name to the localized display name.
 * Stored names are always the French canonical name (e.g. "Cancer du sein").
 * Falls back to the stored name as-is for free-text entries.
 */
function resolveDiseaseName(storedName, lang) {
  const disease = ONCOLOGICAL_DISEASES.find(
    d => d.name === storedName || d.nameEn === storedName
  );
  if (disease) {
    return lang === 'fr' ? disease.name : disease.nameEn;
  }
  return storedName; // free-text — pass through as-is
}

// ── Condition text ────────────────────────────────────────────────────────

function getConditionText(ind, lang, textNeg, textPos) {
  const conditions = ind.conditions;
  if (!conditions || conditions.length === 0) return textNeg;

  const d = DICO[lang];
  let result = '';
  const sep = lang === 'fr' ? ' et d\'un ' : ' and a ';

  for (const c of conditions) {
    const rawName = resolveDiseaseName(c.name, lang);
    const diseaseName = lang === 'fr'
      ? rawName.charAt(0).toLowerCase() + rawName.slice(1)
      : rawName;
    result = result !== '' ? result + sep : textPos;
    result += diseaseName;
    if (c.age != null && c.age !== '') {
      if (lang === 'fr') {
        result += ` diagnostiqué(e) à l'âge de ${c.age} ans`;
        if (ind.yob != null && ind.yob !== '') {
          result += ` (en ${Number(ind.yob) + Number(c.age)})`;
        }
      } else {
        result += ` diagnosed at age ${c.age}`;
        if (ind.yob != null && ind.yob !== '') {
          result += ` (in ${Number(ind.yob) + Number(c.age)})`;
        }
      }
    }
  }
  return result;
}

// ── Phenotype (HPO, Orphanet): GeneTree's js/phenotype-letter.js ───────────

/** Each person with a record gets `letter`; what it holds leaves the conditions, so that a sign is told once. */
function withPhenotypes(individuals, codes) {
  return individuals.map(ind => {
    if (!ind.phenotype) return ind;
    const { record, covers } = PhenotypeEngine.letterRecord(ind.phenotype, ind.conditions);
    return { ...ind, conditions: (ind.conditions || []).filter(c => !covers(c.name)), letter: record, letterCodes: codes };
  });
}
const hasSigns = (ind) => PhenotypeEngine.letterHasPresent(ind.letter);
const phenoText = (ind, lang, options) => ind.letter
  ? PhenotypeEngine.letterText(ind.letter, { lang, past: isDeceased(ind), code: ind.letterCodes ? (id) => ` [${id}]` : undefined, ...options })
  : '';
/** In a list of brothers, sisters or children: " présentant…" */
const phenoInline = (ind, lang) =>
  phenoText(ind, lang, { inline: true, after: ind.conditions?.length > 0, comma: PhenotypeEngine.letterComma });

/** The pregnancies are only counted: those with signs are told after the count. */
function fetusText(individuals, isParent, self, lang) {
  return individuals.filter(k => k.letter && k.name !== self && !k.noparents && (isSpecialNode(k) || k.foetus) && isParent(k)).map(k => {
    const fr = lang === 'fr';
    const kind = isStillbirth(k) ? (fr ? 'MFIU' : 'stillbirth') : isMiscarriage(k) ? (fr ? 'fausse couche' : 'miscarriage')
      : isTerminated(k) ? (fr ? 'IMG' : 'termination') : (fr ? 'grossesse en cours' : 'ongoing pregnancy');
    return ` ${phenoText(k, lang, { subject: `${fr ? 'Un fœtus' : 'A fetus'} (${kind})`, past: isSpecialNode(k) })}.`;
  }).join('');
}

// ── Gene test text ────────────────────────────────────────────────────────

function getGeneTestText(ind, lang) {
  const tests = ind.gene_tests || [];
  const positive = tests.filter(gt => gt.result === 'P');
  if (positive.length === 0) return '';
  const geneList = positive.map(gt => gt.gene.toUpperCase() + '+').join(', ');
  if (lang === 'fr') {
    return ` Porteur/porteuse d'une mutation : ${geneList}.`;
  }
  return ` Carrier of a mutation: ${geneList}.`;
}

// ── Civil status text ─────────────────────────────────────────────────────

function textCivil(ind, lang) {
  const d = DICO[lang];
  const sex = ind.sex || 'U';
  const dead = isDeceased(ind);
  const statusKey = dead ? 'dead' : 'alive';
  let out = '';

  if (ind.yob != null && ind.yob !== '') {
    if (lang === 'fr') {
      out += ` ${d.born[sex]} en ${ind.yob}`;
    } else {
      out += ` ${d.born[sex]} in ${ind.yob}`;
    }
  }
  if (ind.age != null && ind.age !== '') {
    if (lang === 'fr') {
      out += dead
        ? ` (${d.deceased[sex]} à ${ind.age} ans)`
        : ` (${ind.age} ans)`;
    } else {
      out += dead
        ? ` (${d.deceased[sex]} at age ${ind.age})`
        : ` (${ind.age} years old)`;
    }
  }
  return out;
}

// ── textOption helper (like GeneTree's textOption) ────────────────────────

function textOption(n, pluralWord, singularWord, lang, prefix = '', suffix = '') {
  if (n <= 0) return '';
  const word = n > 1 ? pluralWord : singularWord;
  // "une fausse couche", "une IMG", "une MFIU": feminine in French
  const count = lang === 'fr' && n === 1 && /^(fausse|IMG|MFIU)/.test(word) ? 'une' : inWords(n, lang);
  return `${prefix}${count} ${word}${suffix}`;
}

// ── Child list ────────────────────────────────────────────────────────────

function getChildList(individuals, ind, lang, textChildNeg, suffix = '.') {
  const d = DICO[lang];
  const sex = ind.sex || 'U';
  const dead = isDeceased(ind);

  const allChildren = findChildren(individuals, ind.name);

  let child1 = [];
  let fcs1 = 0, img1 = 0, mfiu1 = 0;

  for (const k of allChildren) {
    if (k.noparents) continue;
    if (isStillbirth(k)) { mfiu1++; }
    else if (isMiscarriage(k)) { fcs1++; }
    else if (isTerminated(k)) { img1++; }
    else { child1.push(k); }
  }

  if (child1.length === 0 && fcs1 === 0 && img1 === 0 && mfiu1 === 0) return textChildNeg;

  function childText(children) {
    let result = '';
    for (const k of children) {
      result = result !== '' ? result + ', ' : result;
      result += d.child[k.sex || 'U'];
      result += textCivil(k, lang);
      const condTextNeg = '';
      const condTextPos = lang === 'fr' ? ' suivie pour un ' : ' followed for a ';
      result += getConditionText(k, lang, condTextNeg, condTextPos) + phenoInline(k, lang);
    }
    return result;
  }

  const nChildren = child1.length;
  let child;
  if (lang === 'fr') {
    const childWord = nChildren > 1 ? 'enfants' : 'enfant';
    child = `${inWords(nChildren, lang)} ${childWord} : `;
    child += childText(child1);
    child += textOption(fcs1, 'fausses couches', 'fausse couche', lang, /:\s*$/.test(child) ? '' : ', ');
    child += textOption(img1, 'IMG', 'IMG', lang, /:\s*$/.test(child) ? '' : ', ');
    child += textOption(mfiu1, 'MFIU', 'MFIU', lang, /:\s*$/.test(child) ? '' : ', ');
  } else {
    const childWord = nChildren > 1 ? 'children' : 'child';
    child = `${nChildren} ${childWord}: `;
    child += childText(child1);
    child += textOption(fcs1, 'miscarriages', 'miscarriage', lang, /:\s*$/.test(child) ? '' : ', ');
    child += textOption(img1, 'terminations', 'termination', lang, /:\s*$/.test(child) ? '' : ', ');
    child += textOption(mfiu1, 'stillbirths', 'stillbirth', lang, /:\s*$/.test(child) ? '' : ', ');
  }

  if (ind.proband) {
    child = d.pronom[sex] + (lang === 'fr' ? ' a ' : ' has ') + child;
  }

  return child + suffix;
}

// ── Sibling list ──────────────────────────────────────────────────────────

function getFratList(individuals, ind, lang, textFratNeg) {
  const d = DICO[lang];
  const sex = ind.sex || 'U';
  const dead = isDeceased(ind);
  const statusKey = dead ? 'dead' : 'alive';

  if (!ind.father && !ind.mother) return '';
  if (ind.noparents) return '';

  const fath = ind.father;
  const moth = ind.mother;

  let fratpm = [], fratp = [], fratm = [];
  let fcs = 0, img = 0, mfiu = 0;

  for (const k of individuals) {
    if (k.name === ind.name) continue;
    if (k.noparents) continue;
    // a pregnancy loss of the parents only (not of an aunt or a cousin); kept apart: FCS, IMG, MFIU
    if (isMiscarriage(k) || isTerminated(k) || isStillbirth(k)) {
      if ((fath && k.father === fath) || (moth && k.mother === moth)) {
        if (isStillbirth(k)) mfiu++; else if (isMiscarriage(k)) fcs++; else img++;
      }
      continue;
    }
    if (k.sex === 'U') {
      // Unknown sex could be a pregnancy node — skip
      if (!k.display_name) continue;
    }

    const sameFath = k.father === fath;
    const sameMoth = k.mother === moth;

    if (sameFath && sameMoth) fratpm.push(k);
    else if (sameFath && !sameMoth && fath) fratp.push(k);
    else if (!sameFath && sameMoth && moth) fratm.push(k);
  }

  if (fratpm.length === 0 && fratp.length === 0 && fratm.length === 0 && fcs === 0 && img === 0 && mfiu === 0) {
    return textFratNeg;
  }

  function fratText(frats, suffix = '') {
    let result = '';
    for (const k of frats) {
      result = result !== '' ? result + ', ' : result;
      result += d.fratrie[k.sex || 'U'];
      if (suffix) result += suffix;
      result += textCivil(k, lang);
      const condTextNeg = '';
      const condTextPos = lang === 'fr' ? ' suivie pour un ' : ' followed for a ';
      result += getConditionText(k, lang, condTextNeg, condTextPos) + phenoInline(k, lang);
      // Children of sibling
      const sibChildren = getChildList(individuals, k, lang, '', '');
      if (sibChildren !== '') result += ` (${sibChildren})`;
    }
    return result;
  }

  let frat = '';

  if (fratpm.length > 0) {
    const total = fratpm.length + 1; // siblings + proband
    if (lang === 'fr') {
      const issuWord = sex === 'M' ? 'issu' : sex === 'F' ? 'issue' : 'issu(e)';
      frat = `${d.pronom[sex]} ${d.etre[statusKey]} ${issuWord} d'une fratrie de ${inWords(total, lang)} enfants : `;
    } else {
      frat = `${d.pronom[sex]} ${d.etre[statusKey]} part of a sibship of ${total} children: `;
    }
    frat += fratText(fratpm);
    frat += '.';
  } else {
    frat = textFratNeg;
  }

  if (fcs > 0 || img > 0 || mfiu > 0) {
    const parentStr = lang === 'fr'
      ? 'Ses parents ont eu '
      : `${d.pronom2[sex]} parents had `;
    frat += ' ' + textOption(fcs, lang === 'fr' ? 'fausses couches' : 'miscarriages', lang === 'fr' ? 'fausse couche' : 'miscarriage', lang, parentStr, '.');
    frat += ' ' + textOption(img, lang === 'fr' ? 'IMG' : 'terminations', lang === 'fr' ? 'IMG' : 'termination', lang, parentStr, '.');
    frat += ' ' + textOption(mfiu, lang === 'fr' ? 'MFIU' : 'stillbirths', lang === 'fr' ? 'MFIU' : 'stillbirth', lang, parentStr, '.');
  }

  if (fratp.length > 0) {
    const fromFather = lang === 'fr'
      ? ` du côté paternel`
      : ` from ${d.pronom2[sex].toLowerCase()} father`;
    frat += ` ${d.pronom[sex]} ${lang === 'fr' ? 'a également ' : 'also has '}`;
    frat += fratText(fratp, fromFather) + '.';
  }

  if (fratm.length > 0) {
    const fromMother = lang === 'fr'
      ? ` du côté maternel`
      : ` from ${d.pronom2[sex].toLowerCase()} mother`;
    frat += ` ${d.pronom[sex]} ${lang === 'fr' ? 'a également ' : 'also has '}`;
    frat += fratText(fratm, fromMother) + '.';
  }

  return frat;
}

// ── Proband paragraph ─────────────────────────────────────────────────────

function textIndex(individuals, ind, lang) {
  const d = DICO[lang];
  const sex = ind.sex || 'U';
  const dead = isDeceased(ind);
  const statusKey = dead ? 'dead' : 'alive';

  let result = '';

  // Civil status
  const civil = textCivil(ind, lang);
  if (lang === 'fr') {
    result = `${d.civil[sex]} ${ind.display_name || ind.name}${civil}`;
    result += ' se présente en consultation oncogénétique afin d\'évaluer une prédisposition familiale';
  } else {
    result = `${d.civil[sex]} ${ind.display_name || ind.name}${civil}`;
    result += ' comes for a genetic consultation to evaluate a possible familial predisposition.';
  }

  // Conditions
  const condNeg = lang === 'fr'
    ? `. Le jour de la consultation, ${d.pronom3[sex]} ne présente pas de pathologie notable.`
    : ` On the day of the consultation, ${d.pronom3[sex]} does not present any notable pathology.`;
  const condPos = lang === 'fr'
    ? ' dans le cadre d\'un '
    : ' in the context of a ';
  const signs = hasSigns(ind), other = ind.conditions?.length > 0;
  const condText = getConditionText(ind, lang, signs ? (lang === 'fr' ? '.' : '') : condNeg, condPos);
  result += condText.startsWith(' dans') || condText.startsWith(' in the') ? condText + '.' : condText;

  if (ind.letter) result += ` ${phenoText(ind, lang, { subject: d.pronom[sex], also: other })}.`;

  // Gene tests
  result += getGeneTestText(ind, lang);

  // Siblings
  const fratNeg = lang === 'fr'
    ? ` ${d.pronom[sex]} est enfant unique.`
    : ` ${d.pronom[sex]} is an only child.`;
  const fratText = getFratList(individuals, ind, lang, fratNeg);

  // Children
  const childNeg = lang === 'fr'
    ? ` ${d.pronom[sex]} n'a pas d'enfant.`
    : ` ${d.pronom[sex]} has no children.`;
  const childText = getChildList(individuals, ind, lang, childNeg);

  const parents = ind.noparents ? '' : fetusText(individuals, k => (ind.father && k.father === ind.father) || (ind.mother && k.mother === ind.mother), ind.name, lang);
  const own = fetusText(individuals, k => k.father === ind.name || k.mother === ind.name, ind.name, lang);
  return result + '\n' + fratText + parents + '\n' + childText + own;
}

// ── Relative paragraph ────────────────────────────────────────────────────

function textRelative(individuals, ind, relationLabel, lang) {
  const d = DICO[lang];
  const sex = ind.sex || 'U';
  const dead = isDeceased(ind);
  const statusKey = dead ? 'dead' : 'alive';

  const civil = textCivil(ind, lang);
  let result = `${relationLabel}`;
  result += civil !== ''
    ? ` ${d.etre[statusKey]}${civil}`
    : '';

  const condNeg = civil !== ''
    ? `. ${d.pronom[sex]} ${lang === 'fr' ? 'ne présente pas de pathologie notable' : 'does not present any notable pathology'}`
    : (lang === 'fr' ? ' ne présente pas de pathologie notable' : ' does not present any notable pathology');
  const condPos = civil !== ''
    ? `. ${d.pronom[sex]} ${lang === 'fr' ? 'est suivie/suivi pour un ' : 'is followed for a '}`
    : (lang === 'fr' ? ' est suivie/suivi pour un ' : ' is followed for a ');

  const signs = hasSigns(ind), other = ind.conditions?.length > 0;
  const alone = signs && !other && civil === '';   // "Son père présente…"
  if (alone) result += phenoText(ind, lang, { subject: '' }) + '.';
  else {
    result += getConditionText(ind, lang, signs ? '' : condNeg, condPos) + '.';
    if (ind.letter) result += ` ${phenoText(ind, lang, { subject: d.pronom[sex], also: other })}.`;
  }
  result += getGeneTestText(ind, lang);

  // Siblings
  const fratNeg = ` ${d.pronom[sex]} ${d.etre[statusKey]} ${lang === 'fr' ? 'enfant unique' : 'an only child'}.`;
  result += ' ' + getFratList(individuals, ind, lang, fratNeg);

  return result;
}

// ── CanRisk narrative ─────────────────────────────────────────────────

function generateCanRiskNarrative(ind, lang) {
  const cr = ind.canrisk;
  if (!cr) return '';

  const parts = [];

  if (cr.menarche_age != null) {
    parts.push(lang === 'fr' ? `ménarche à ${cr.menarche_age} ans` : `menarche at age ${cr.menarche_age}`);
  }

  // Parity: derive from children in the pedigree is not stored in canrisk,
  // but we can mention it if present as a stored override
  if (cr.parity != null) {
    parts.push(lang === 'fr' ? `parité ${cr.parity}` : `parity ${cr.parity}`);
  }

  if (cr.first_live_birth_age != null) {
    parts.push(lang === 'fr' ? `première grossesse à ${cr.first_live_birth_age} ans` : `first pregnancy at age ${cr.first_live_birth_age}`);
  }

  if (cr.ocp_ever === true) {
    let ocpText = lang === 'fr' ? 'contraception orale' : 'oral contraceptive use';
    if (cr.ocp_duration) {
      ocpText += lang === 'fr' ? ` pendant ${cr.ocp_duration}` : ` for ${cr.ocp_duration}`;
    }
    if (cr.ocp_recent === true) {
      ocpText += lang === 'fr' ? ' (en cours)' : ' (current)';
    }
    parts.push(ocpText);
  }

  if (cr.ths_years != null && cr.ths_years > 0) {
    let hrtText = lang === 'fr'
      ? `THS pendant ${cr.ths_years} ans`
      : `HRT for ${cr.ths_years} years`;
    if (cr.ths_recent === true) {
      hrtText += lang === 'fr' ? ' (en cours)' : ' (current)';
    }
    parts.push(hrtText);
  }

  if (cr.menopause_age != null) {
    parts.push(lang === 'fr' ? `ménopausée à ${cr.menopause_age} ans` : `menopause at age ${cr.menopause_age}`);
  }

  // BMI
  if (cr.height_cm && cr.weight_kg) {
    const h = cr.height_cm / 100;
    const bmi = (cr.weight_kg / (h * h)).toFixed(1);
    parts.push(lang === 'fr' ? `IMC ${bmi}` : `BMI ${bmi}`);
  }

  // Alcohol
  if (cr.alcohol_ever === true && cr.alcohol_grams_day != null) {
    parts.push(lang === 'fr'
      ? `consommation d'alcool ${Number(cr.alcohol_grams_day).toFixed(0)} g/jour`
      : `alcohol intake ${Number(cr.alcohol_grams_day).toFixed(0)} g/day`);
  } else if (cr.alcohol_ever === false) {
    parts.push(lang === 'fr' ? 'pas de consommation d\'alcool' : 'no alcohol intake');
  }

  // BI-RADS
  if (cr.birads != null) {
    parts.push(lang === 'fr'
      ? `densité mammaire BI-RADS ${cr.birads}`
      : `mammographic density BI-RADS ${cr.birads}`);
  }

  // Tubal ligation
  if (cr.tubal_ligation) {
    parts.push(lang === 'fr' ? 'ligature tubaire' : 'tubal ligation');
  }

  if (parts.length === 0) return '';

  const intro = lang === 'fr'
    ? 'Concernant ses facteurs de risque personnels : '
    : 'Regarding her personal risk factors: ';

  return intro + parts.join(', ') + '.';
}

// ── Neurodev narrative ───────────────────────────────────────────────

function generateNeurodevNarrative(ind, lang) {
  const nd = ind.neurodev;
  if (!nd) return '';

  const parts = [];

  // Diagnoses
  for (const disease of NEURODEV_DISEASES) {
    if (nd[disease.field]) {
      const name = lang === 'fr' ? disease.name.toLowerCase() : disease.nameEn.toLowerCase();
      parts.push(name);
    }
  }

  // Milestones
  const milestones = [];
  if (nd.walking_age_months != null) {
    milestones.push(lang === 'fr'
      ? `marche autonome à ${nd.walking_age_months} mois`
      : `independent walking at ${nd.walking_age_months} months`);
  }
  if (nd.first_words_months != null) {
    milestones.push(lang === 'fr'
      ? `premiers mots à ${nd.first_words_months} mois`
      : `first words at ${nd.first_words_months} months`);
  }
  if (nd.first_sentences_months != null) {
    milestones.push(lang === 'fr'
      ? `premières phrases à ${nd.first_sentences_months} mois`
      : `first sentences at ${nd.first_sentences_months} months`);
  }
  if (nd.regression) {
    const ageStr = nd.regression_age_months != null
      ? (lang === 'fr' ? ` à ${nd.regression_age_months} mois` : ` at ${nd.regression_age_months} months`)
      : '';
    milestones.push(lang === 'fr'
      ? `régression développementale${ageStr}`
      : `developmental regression${ageStr}`);
  }

  if (parts.length === 0 && milestones.length === 0) return '';

  let result = lang === 'fr'
    ? 'Sur le plan neurodéveloppemental : '
    : 'From a neurodevelopmental standpoint: ';

  if (parts.length > 0) {
    result += lang === 'fr'
      ? `diagnostic de ${parts.join(', ')}`
      : `diagnosis of ${parts.join(', ')}`;
  }

  if (milestones.length > 0) {
    if (parts.length > 0) result += '. ';
    result += lang === 'fr'
      ? `Jalons : ${milestones.join(', ')}`
      : `Milestones: ${milestones.join(', ')}`;
  }

  return result + '.';
}

// ── Main export ───────────────────────────────────────────────────────────

/**
 * Build a plain-text clinical narrative from a GenoTree pedigree.
 * @param {Array} people - The individuals array from the pedigree JSON
 * @param {string} lang - 'en' or 'fr'
 * @param {boolean} codes - the [HP:…] and [ORPHA:…] codes after the signs and diseases
 * @returns {string|null} - Plain text narrative, or null if no proband defined
 */
export function buildClinicalNotes(people, lang = 'en', codes = false) {
  if (!people || people.length === 0) return null;
  const individuals = withPhenotypes(people, codes);

  const d = DICO[lang] || DICO.en;
  const proband = findProband(individuals);
  if (!proband) return null;

  const sex = proband.sex || 'U';
  const lines = [];

  // 1. Proband paragraph
  lines.push(textIndex(individuals, proband, lang));

  // 1b. CanRisk risk factors (proband)
  const canRiskText = generateCanRiskNarrative(proband, lang);
  if (canRiskText) lines.push(canRiskText);

  // 1c. Neurodev narrative (proband)
  const neurodevText = generateNeurodevNarrative(proband, lang);
  if (neurodevText) lines.push(neurodevText);

  // 2. Parents
  const father = proband.father ? findById(individuals, proband.father) : null;
  const mother = proband.mother ? findById(individuals, proband.mother) : null;

  if (father) {
    const label = lang === 'fr' ? `${d.pronom2['M']} père` : `${d.pronom2[sex]} father`;
    lines.push(textRelative(individuals, father, label, lang));
  }
  if (mother) {
    const label = lang === 'fr' ? `${d.pronom2['F']} mère` : `${d.pronom2[sex]} mother`;
    lines.push(textRelative(individuals, mother, label, lang));
  }

  // 3. Paternal grandparents
  if (father && !father.noparents) {
    const pgf = father.father ? findById(individuals, father.father) : null;
    const pgm = father.mother ? findById(individuals, father.mother) : null;
    const pgTexts = [];
    if (pgf) {
      const label = lang === 'fr' ? `${d.pronom2['M']} grand-père paternel` : `${d.pronom2[sex]} paternal grandfather`;
      pgTexts.push(textRelative(individuals, pgf, label, lang));
    }
    if (pgm) {
      const label = lang === 'fr' ? `${d.pronom2['F']} grand-mère paternelle` : `${d.pronom2[sex]} paternal grandmother`;
      pgTexts.push(textRelative(individuals, pgm, label, lang));
    }
    if (pgTexts.length > 0) lines.push(pgTexts.join('\n'));
  }

  // 4. Maternal grandparents
  if (mother && !mother.noparents) {
    const mgf = mother.father ? findById(individuals, mother.father) : null;
    const mgm = mother.mother ? findById(individuals, mother.mother) : null;
    const mgTexts = [];
    if (mgf) {
      const label = lang === 'fr' ? `${d.pronom2['M']} grand-père maternel` : `${d.pronom2[sex]} maternal grandfather`;
      mgTexts.push(textRelative(individuals, mgf, label, lang));
    }
    if (mgm) {
      const label = lang === 'fr' ? `${d.pronom2['F']} grand-mère maternelle` : `${d.pronom2[sex]} maternal grandmother`;
      mgTexts.push(textRelative(individuals, mgm, label, lang));
    }
    if (mgTexts.length > 0) lines.push(mgTexts.join('\n'));
  }

  // Polish and join
  let text = lines.filter(Boolean).join('\n\n').split('\n').map(PhenotypeEngine.finishList).join('\n');
  text = text.replace(/  +/g, ' ').replace(/ \./g, '.').trim();

  return text;
}
