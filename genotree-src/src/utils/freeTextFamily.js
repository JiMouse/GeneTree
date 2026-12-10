/**
 * freeTextFamily.js
 * Free-text family history in GenoTree, with GeneTree's reader (../../../js/text-family.js):
 * the same rules, in the browser, nothing sent anywhere.
 *
 *   const r = planFreeText(data, text, lang);
 *   r.error      'noProband' when no index case is marked (nothing else is set)
 *   r.lines      what will be added or changed, for the preview: { name, isNew, details[] }
 *   r.unhandled  pieces of text that could not be placed: { text, reason }
 *   r.data       the new pedigree (null when nothing changes), for pushToHistory
 *
 * The pedigree is turned into rows of GeneTree's table, read by planFamilyText(), and
 * only what the text added or changed is written back: everything else on an individual
 * (CanRisk, NeuroDev, HPO, notes, more than three conditions…) stays as it was.
 */

import '../../../js/text-family.js';   // sets window.parseFamilyText, planFamilyText, textFamilyUpdated
import { ONCOLOGICAL_DISEASES } from '../config/diseases.js';
import { TEXT_FAMILY_LANG } from './textFamilyLang.js';

// GenoTree's cancer codes and GeneTree's disease keys (French table, English table)
const CODE_KEYS = {
  BC1: ['cancer_sein', 'breast_cancer'],      BC2: ['cancer_sein2', 'breast_cancer2'],
  OC:  ['cancer_ovaire', 'ovarian_cancer'],   PRO: ['cancer_prostate', 'prostate_cancer'],
  PAN: ['cancer_pancréas', 'pancreatic_cancer'], COL: ['cancer_colon', 'colon_cancer'],
  GAS: ['cancer_estomac', 'stomach_cancer'],  LUN: ['cancer_poumon', 'lung_cancer'],
  UTE: ['cancer_utérus', 'uterus_cancer'],    KID: ['cancer_rein', 'kidney_cancer'],
  LIV: ['cancer_foie', 'liver_cancer'],       MEL: ['mélanome', 'melanoma'],
  HEA: ['cancer_orl', 'head_cancer'],         POL: ['polypes', 'polypes'],
};

/** Date of the reader's last change ("2026-12-10"), shown beside the beta label. */
export const freeTextUpdated = () => window.textFamilyUpdated || '';

const zero = (id) => id == null || id === '' || String(id) === '0';
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = parseInt(v, 10); return isNaN(n) ? undefined : n; };

function conditionKey(cond, li) {
  const n = String(cond.name || '').toLowerCase();
  const d = ONCOLOGICAL_DISEASES.find(x => x.name.toLowerCase() === n || String(x.nameEn || '').toLowerCase() === n);
  return d && CODE_KEYS[d.code] ? CODE_KEYS[d.code][li] : (cond.name || '');
}

function keyCondition(key, age) {
  const code = Object.keys(CODE_KEYS).find(c => CODE_KEYS[c].includes(key));
  const d = code && ONCOLOGICAL_DISEASES.find(x => x.code === code);
  const c = { name: d ? d.name : String(key).replace(/_/g, ' ') };
  const a = num(age);
  if (a !== undefined) c.age = a;
  return c;
}

// GenoTree's display names have 13 characters at most (as its own default names:
// "GP Pat.", "Oncle pat."): GeneTree's longer names are shortened the same way, and a name
// still too long is cut, with the full name kept in the comment.
const SHORT = [
  [/^Arrière-grand-père /i, 'AGP '], [/^Arrière-grand-mère /i, 'AGM '],
  [/^Great-grandfather /i, 'GGF '], [/^Great-grandmother /i, 'GGM '],
  [/^Grand-p[eè]re /i, 'GP '], [/^Grand-m[eè]re /i, 'GM '],
  [/^Grandfather /i, 'GF '], [/^Grandmother /i, 'GM '],
  [/^Grand-oncle\/tante /i, 'G-oncle/t. '], [/^Grand-oncle /i, 'G-oncle '], [/^Grand-tante /i, 'G-tante '],
  [/^Great-uncle\/aunt /i, 'G-uncle/a. '], [/^Great-uncle /i, 'G-uncle '], [/^Great-aunt /i, 'G-aunt '],
  [/^Demi-oncle\/tante /i, 'D-oncle/t. '], [/^Demi-frère\/sœur /i, 'D-frère/s. '],
  [/^Half-uncle\/aunt /i, 'H-uncle/a. '], [/^Half-brother\/sister /i, 'H-sibling '],
  [/^Oncle\/tante /i, 'Oncle/t. '], [/^Uncle\/aunt /i, 'Uncle/a. '],
  [/ (pat|mat)$/i, ' $1.'],
];
const MAX_NAME = 13;
function shortName(name) {
  let n = String(name || '');
  if (n.length <= MAX_NAME) return { name: n };
  for (const [re, by] of SHORT) n = n.replace(re, by);
  if (n.length <= MAX_NAME) return { name: n };
  return { name: n.slice(0, MAX_NAME - 1) + '…', full: String(name) };
}
const withFull = (comment, full) => (full ? (comment ? `${full}, ${comment}` : full) : comment);

// "21/11/1960" <-> "1960-11-21" (GenoTree's date of birth)
const toIso = (d) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d || ''); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const fromIso = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

function toRows(individuals, L, li) {
  return individuals.map(ind => {
    const conds = ind.conditions || [];
    const row = {
      FamID: '1', Name: ind.display_name || ind.name, IndivID: ind.name,
      FathID: ind.father || '0', MothID: ind.mother || '0', Sex: ind.sex || 'U',
      Affected: conds.length ? '1' : '', Deceased: ind.status === 1 ? '1' : '0',
      Age: str(ind.age), Yob: str(ind.yob),
      Option: ind.mztwin ? L.mztwin : ind.dztwin ? L.dztwin : '',
      comment: ind.comment || '',
    };
    for (let i = 1; i <= 3; i++) {
      const c = conds[i - 1];
      row['Disease' + i] = c ? conditionKey(c, li) : '';
      row['Age' + i] = c ? str(c.age) : '';
    }
    if (ind.proband) row.proband = true;
    if (ind.dob) row.dbirth = fromIso(ind.dob) || ind.dob;
    return row;
  });
}

export function planFreeText(data, text, lang) {
  const individuals = data.individuals || [];
  if (!individuals.some(i => i.proband)) return { error: 'noProband', lines: [], unhandled: [], data: null };

  const li = lang === 'fr' ? 0 : 1;
  const L = TEXT_FAMILY_LANG[lang === 'fr' ? 'fr' : 'en'];
  const before = toRows(individuals, L, li);
  const plan = window.planFamilyText(before, window.parseFamilyText(text),
    { L, cancerKeys: Object.values(CODE_KEYS).map(k => k[li]), year: new Date().getFullYear() });

  if (!plan.lines.length) return { lines: [], unhandled: plan.unhandled, data: null };

  // new people get GenoTree's ids (p1, p2…)
  const taken = new Set(individuals.map(i => i.name));
  let next = individuals.reduce((m, i) => { const x = /^p(\d+)$/.exec(i.name); return x ? Math.max(m, +x[1]) : m; }, 0);
  const idMap = {};
  const beforeById = new Map(before.map(r => [String(r.IndivID), r]));
  plan.rows.forEach(r => {
    if (beforeById.has(String(r.IndivID))) return;
    do { next++; } while (taken.has(`p${next}`));
    idMap[r.IndivID] = `p${next}`;
    taken.add(`p${next}`);
  });
  const mapId = (id) => (zero(id) ? undefined : (idMap[id] || String(id)));

  // twins named by the text: one group per sibship and kind
  const groups = {}, usedGroups = new Set(individuals.flatMap(i => [i.mztwin, i.dztwin]).filter(Boolean));
  const twinOf = (r) => {
    const kind = r.Option === L.mztwin ? 'mztwin' : r.Option === L.dztwin ? 'dztwin' : null;
    if (!kind) return null;
    const key = `${kind}|${r.FathID}|${r.MothID}`;
    if (!groups[key]) {
      let k = 1;
      while (usedGroups.has(`tf${k}`)) k++;
      groups[key] = `tf${k}`;
      usedGroups.add(groups[key]);
    }
    return [kind, groups[key]];
  };

  const byId = new Map(individuals.map(i => [i.name, i]));
  const changed = new Map();
  plan.rows.forEach(r => {
    const old = beforeById.get(String(r.IndivID));
    const conditions = [];
    for (let i = 1; i <= 3; i++) {
      if (r['Disease' + i] && !(old && old['Disease' + i])) conditions.push(keyCondition(r['Disease' + i], r['Age' + i]));
    }
    const twin = (!old || !old.Option) ? twinOf(r) : null;

    if (!old) {
      const father = mapId(r.FathID), mother = mapId(r.MothID);
      const label = shortName(r.civil_name || r.Name);
      const ind = {
        name: idMap[r.IndivID], display_name: label.name, sex: r.Sex || 'U',
        top_level: !father && !mother, proband: false, status: r.Deceased === '1' ? 1 : 0,
        conditions,
      };
      if (father) ind.father = father;
      if (mother) ind.mother = mother;
      if (num(r.Age) !== undefined) ind.age = num(r.Age);
      if (num(r.Yob) !== undefined) ind.yob = num(r.Yob);
      if (toIso(r.dbirth)) ind.dob = toIso(r.dbirth);
      if (withFull(r.comment, label.full)) ind.comment = withFull(r.comment, label.full);
      if (twin) ind[twin[0]] = twin[1];
      changed.set(ind.name, ind);
      return;
    }

    const ind = byId.get(String(r.IndivID));
    const patch = {};
    if (r.Sex !== old.Sex) patch.sex = r.Sex;
    if (str(r.FathID) !== str(old.FathID)) patch.father = mapId(r.FathID);
    if (str(r.MothID) !== str(old.MothID)) patch.mother = mapId(r.MothID);
    if ('father' in patch || 'mother' in patch) patch.top_level = !(patch.father || ind.father) && !(patch.mother || ind.mother);
    if (r.Deceased === '1' && old.Deceased !== '1') patch.status = 1;
    if (str(r.Age) !== old.Age) patch.age = num(r.Age);
    if (str(r.Yob) !== old.Yob) patch.yob = num(r.Yob);
    if (r.dbirth && r.dbirth !== old.dbirth && toIso(r.dbirth)) patch.dob = toIso(r.dbirth);
    if (conditions.length) patch.conditions = [...(ind.conditions || []), ...conditions];
    if ((r.comment || '') !== old.comment) patch.comment = r.comment;
    if (r.civil_name) {
      const label = shortName(r.civil_name);
      patch.display_name = label.name;
      if (label.full) patch.comment = withFull(patch.comment ?? ind.comment, label.full);
    }
    if (twin) patch[twin[0]] = twin[1];
    if (Object.keys(patch).length) changed.set(ind.name, { ...ind, ...patch });
  });

  const out = individuals.map(i => changed.get(i.name) || i)
    .concat([...changed.values()].filter(i => !byId.has(i.name)));
  return { lines: plan.lines, unhandled: plan.unhandled, data: { ...data, individuals: out } };
}
