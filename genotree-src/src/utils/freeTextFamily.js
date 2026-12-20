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
import { CODE_KEYS, conditionKey, keyCondition, isNoChildren, optionOf } from './geneTreeFormat.js';
import { TEXT_FAMILY_LANG } from './textFamilyLang.js';

/** Date of the reader's last change ("2026-12-10"), shown beside the beta label. */
export const freeTextUpdated = () => window.textFamilyUpdated || '';

const zero = (id) => id == null || id === '' || String(id) === '0';
const str = (v) => (v == null ? '' : String(v));
const num = (v) => { const n = parseInt(v, 10); return isNaN(n) ? undefined : n; };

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

// GeneTree's Option column, in the reader's language: what the text adds is then not added twice
function optionOfInd(ind, L) {
  if (ind.mztwin) return L.mztwin;
  if (ind.dztwin) return L.dztwin;
  if (ind.terminated_type === 'SAB') return L.miscarriage || 'FCS';
  if (ind.terminated_type === 'TOP') return L.termination || 'IMG';
  if (ind.terminated_type === 'SB') return L.stillbirth || 'MFIU';
  if (ind.foetus) return L.pregnancy || 'Grossesse';
  if (ind.adoption_type === 'in') return L.adopted_in || 'Adopté';
  return '';
}

// a row the text marked as a miscarriage, a termination, a stillbirth (MFIU, with its term), an ongoing
// pregnancy or an adoption: GenoTree's own fields, as when a GeneTree table is opened (geneTreeFormat.js)
function optionFields(r) {
  const option = optionOf(r.Option), f = {};
  if (option === 'miscarriage' || option === 'termination' || option === 'stillbirth') {
    f.terminated = true;
    f.terminated_type = option === 'miscarriage' ? 'SAB' : option === 'termination' ? 'TOP' : 'SB';
  }
  if (option === 'stillbirth') {
    f.status = 1;
    const term = String(r.comment || '').match(/(\d{1,2})\s*(?:SA|sem\w*|wk|weeks?|w|GA)\b/i);
    if (term) f.pregnancy_weeks = Number(term[1]);
  }
  if (option === 'pregnancy') f.foetus = true;
  if (option === 'adopted') f.adoption_type = 'in';
  return f;
}

function toRows(individuals, L, li) {
  // a "SansEnfant" mark is not a person: not given to the reader
  return individuals.filter(ind => !isNoChildren(ind)).map(ind => {
    const conds = ind.conditions || [];
    const row = {
      FamID: '1', Name: ind.display_name || ind.name, IndivID: ind.name,
      FathID: ind.father || '0', MothID: ind.mother || '0', Sex: ind.sex || 'U',
      Affected: conds.length ? '1' : '', Deceased: ind.status === 1 ? '1' : '0',
      Age: str(ind.age), Yob: str(ind.yob),
      Option: optionOfInd(ind, L),
      comment: ind.comment || '',
    };
    for (let i = 1; i <= 3; i++) {
      const c = conds[i - 1];
      row['Disease' + i] = c ? conditionKey(c, li) : '';
      row['Age' + i] = c ? str(c.age) : '';
    }
    if (ind.phenotype) row.phenotype = ind.phenotype;   // HPO signs: the same text applied twice adds nothing
    if (ind.proband) row.proband = true;
    if (ind.dob) row.dbirth = fromIso(ind.dob) || ind.dob;
    return row;
  });
}

// phenotype: GeneTree's HPO engine with its catalogue loaded (utils/phenotypeEngine.js), or nothing: the HPO
// signs of the text are then not read
export function planFreeText(data, text, lang, phenotype = null) {
  const individuals = data.individuals || [];
  if (!individuals.some(i => i.proband)) return { error: 'noProband', lines: [], unhandled: [], data: null };

  const li = lang === 'fr' ? 0 : 1;
  const L = TEXT_FAMILY_LANG[lang === 'fr' ? 'fr' : 'en'];
  const before = toRows(individuals, L, li);
  const code = lang === 'fr' ? 'fr' : 'en';
  const plan = window.planFamilyText(before, window.parseFamilyText(text, { phenotype, lang: code }),
    { L, cancerKeys: Object.values(CODE_KEYS).map(k => k[li]), year: new Date().getFullYear(), lang: code });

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
      if (r.phenotype) ind.phenotype = r.phenotype;
      Object.assign(ind, optionFields(r));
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
    if (r.phenotype && JSON.stringify(r.phenotype) !== JSON.stringify(old.phenotype || null)) patch.phenotype = r.phenotype;
    if (r.Option && r.Option !== old.Option && !twin) Object.assign(patch, optionFields(r));   // "son frère a été adopté"
    if (Object.keys(patch).length) changed.set(ind.name, { ...ind, ...patch });
  });

  let out = individuals.map(i => changed.get(i.name) || i)
    .concat([...changed.values()].filter(i => !byId.has(i.name)));
  // an ongoing pregnancy: GenoTree marks the mother (as its own "add a foetus" does)
  const mothers = new Set(out.filter(i => i.foetus && i.mother && changed.has(i.name)).map(i => i.mother));
  if (mothers.size) out = out.map(i => (mothers.has(i.name) && !i.pregnant ? { ...i, pregnant: true } : i));
  return { lines: plan.lines, unhandled: plan.unhandled, data: { ...data, individuals: out } };
}
