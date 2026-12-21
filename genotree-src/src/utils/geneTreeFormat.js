/**
 * GeneTree's table (the rows of GeneTree_data_*.json, one per person) <-> GenoTree's pedigree.
 *
 * Read and written like GeneTree reads them (js/main.js): up to three diseases (Disease1..3, Age1..3)
 * and the Option column:
 *   JumMZ / JumDZ        twins            -> mztwin / dztwin (one group per sibship)
 *   FCS                  miscarriage      -> terminated, terminated_type "SAB"
 *   IMG                  termination      -> terminated, terminated_type "TOP"
 *   MFIU                 stillbirth       -> terminated, terminated_type "SB", deceased (Bennett: the symbol of
 *                                             the sex, struck through, "SB" under it)
 *   Adopté               adopted in       -> adoption_type "in"
 *   Grossesse            pregnancy        -> a foetus (foetus), its mother pregnant (GenoTree's "P")
 *   SansEnfant           no children      -> no_children: not a person but a mark under the couple
 *                                             (Bennett's bar), left out of the exports
 * The English labels of GeneTree's table (mztwin, miscarriage, adopted, no children…) are read too.
 */
import { ONCOLOGICAL_DISEASES } from '../config/diseases.js';

// GenoTree's cancer codes and GeneTree's disease keys (French table, English table)
export const CODE_KEYS = {
  BC1: ['cancer_sein', 'breast_cancer'],      BC2: ['cancer_sein2', 'breast_cancer2'],
  OC:  ['cancer_ovaire', 'ovarian_cancer'],   PRO: ['cancer_prostate', 'prostate_cancer'],
  PAN: ['cancer_pancréas', 'pancreatic_cancer'], COL: ['cancer_colon', 'colon_cancer'],
  GAS: ['cancer_estomac', 'stomach_cancer'],  LUN: ['cancer_poumon', 'lung_cancer'],
  UTE: ['cancer_utérus', 'uterus_cancer'],    KID: ['cancer_rein', 'kidney_cancer'],
  LIV: ['cancer_foie', 'liver_cancer'],       MEL: ['mélanome', 'melanoma'],
  HEA: ['cancer_orl', 'head_cancer'],         POL: ['polypes', 'polypes'],
};

const num = (v) => { const n = parseInt(v, 10); return isNaN(n) ? undefined : n; };
const str = (v) => (v == null ? '' : String(v));
const zero = (id) => id == null || id === '' || String(id) === '0';

/** GenoTree condition -> GeneTree disease key (li: 0 French table, 1 English table). */
export function conditionKey(cond, li = 0) {
  const n = String(cond.name || '').toLowerCase();
  const d = ONCOLOGICAL_DISEASES.find(x => x.name.toLowerCase() === n || String(x.nameEn || '').toLowerCase() === n);
  return d && CODE_KEYS[d.code] ? CODE_KEYS[d.code][li] : (cond.name || '');
}

/** GeneTree disease key ("cancer_sein", "breast_cancer", or a free text) -> GenoTree condition. */
export function keyCondition(key, age) {
  const k = String(key).trim();
  const code = Object.keys(CODE_KEYS).find(c => CODE_KEYS[c].includes(k.toLowerCase()));
  const d = code && ONCOLOGICAL_DISEASES.find(x => x.code === code);
  const c = { name: d ? d.name : k.replace(/_/g, ' ') };
  const a = num(age);
  if (a !== undefined) c.age = a;
  return c;
}

// the Option column, French and English labels of GeneTree's table (lang/lang.fr.js, lang/lang.eng.js)
const OPTIONS = {
  mztwin: ['jummz', 'mztwin'], dztwin: ['jumdz', 'dztwin'],
  miscarriage: ['fcs', 'miscarriage'], termination: ['img', 'termination'], stillbirth: ['mfiu', 'stillbirth', 'sb'],
  adopted: ['adopté', 'adopte', 'adopted'], pregnancy: ['grossesse', 'pregnancy'],
  noChildren: ['sansenfant', 'sans enfant', 'no children', 'nochildren'],
};
const OPTION_FR = { mztwin: 'JumMZ', dztwin: 'JumDZ', miscarriage: 'FCS', termination: 'IMG', stillbirth: 'MFIU', adopted: 'Adopté', pregnancy: 'Grossesse', noChildren: 'SansEnfant' };
export function optionOf(value) {
  const v = str(value).trim().toLowerCase();
  if (!v) return null;
  return Object.keys(OPTIONS).find(k => OPTIONS[k].includes(v)) || null;
}

// ---------- "SansEnfant": a couple with no children ----------

export const isNoChildren = (ind) => !!(ind && ind.no_children);

/**
 * The marks drawn: one per couple, and none for a couple that has a child after all (as GeneTree:
 * the bar goes once the couple has a child). Everyone else is kept.
 */
export function drawnIndividuals(individuals) {
  if (!individuals || !individuals.some(isNoChildren)) return individuals || [];
  const seen = new Set();
  return individuals.filter(p => {
    if (!isNoChildren(p)) return true;
    const couple = `${p.father}|${p.mother}`;
    if (!p.father || !p.mother || seen.has(couple)) return false;
    seen.add(couple);
    return !individuals.some(c => !isNoChildren(c) && c.father === p.father && c.mother === p.mother);
  });
}

/**
 * The pedigree without the "SansEnfant" marks, nor the partners tied to the family only by one of them
 * (a founder with no other child): for the exports and the clinical history (GeneTree's withoutNoChildren).
 */
export function withoutNoChildren(data) {
  const all = data?.individuals;
  if (!all || !all.some(isNoChildren)) return data;
  const rest = all.filter(p => !isNoChildren(p));
  const parents = new Set();
  rest.forEach(p => { if (p.father) parents.add(p.father); if (p.mother) parents.add(p.mother); });
  const drop = new Set();
  all.filter(isNoChildren).forEach(p => {
    [p.father, p.mother].forEach(id => {
      const q = rest.find(r => r.name === id);
      if (q && !parents.has(id) && !q.proband && !q.father && !q.mother) drop.add(id);
    });
  });
  return { ...data, individuals: rest.filter(p => !drop.has(p.name)) };
}

// ---------- reading ----------

/** GeneTree's rows -> GenoTree's pedigree ({individuals}). */
export function parseGeneTreeRows(rows) {
  const twinGroups = {};
  let nextTwin = 1;
  const individuals = rows.map(item => {
    const fatherId = str(item.FathID || '0');
    const motherId = str(item.MothID || '0');
    const option = optionOf(item.Option);

    const conditions = [];
    for (let i = 1; i <= 3; i++) {
      const key = item['Disease' + i];
      if (key && String(key).trim()) conditions.push(keyCondition(key, item['Age' + i]));
    }

    if (option === 'noChildren') {
      return {
        name: str(item.IndivID), display_name: '', sex: 'U', top_level: false, proband: false, status: 0,
        conditions: [], no_children: true,
        father: zero(fatherId) ? undefined : fatherId, mother: zero(motherId) ? undefined : motherId,
      };
    }

    const individual = {
      name: str(item.IndivID),
      display_name: item.Name || `ID ${item.IndivID}`,
      sex: item.Sex || 'F',
      top_level: zero(fatherId) && zero(motherId),
      proband: item.proband === true,
      status: str(item.Deceased) === '1' || option === 'stillbirth' ? 1 : 0,
      age: (item.Age === '' || item.Age === undefined) ? undefined : str(item.Age),
      yob: (item.Yob === '' || item.Yob === undefined) ? undefined : str(item.Yob),
      conditions,
      father: zero(fatherId) ? undefined : fatherId,
      mother: zero(motherId) ? undefined : motherId,
      mztwin: undefined,
      dztwin: undefined,
      carrier: item.carrier === true && item.obligate !== true,   // GeneTree's consultand and carriers (js/nodes.js)
      obligate: item.obligate === true,
      consultand: item.consultand === true,
      pregnant: false,
      terminated: option === 'miscarriage' || option === 'termination' || option === 'stillbirth',
      divorced: false,
      noparents: false,
    };
    if (option === 'miscarriage') individual.terminated_type = 'SAB';
    if (option === 'termination') individual.terminated_type = 'TOP';
    if (option === 'stillbirth') {
      individual.terminated_type = 'SB';
      // the term, written in GeneTree's comment ("26 SA"): drawn under the symbol ("MFIU 26 SA", Bennett's "SB 26 wk")
      const term = str(item.comment).match(/(\d{1,2})\s*(?:SA|sem\w*|wk|weeks?|w|GA)\b/i);
      if (term) individual.pregnancy_weeks = Number(term[1]);
    }
    if (option === 'adopted') individual.adoption_type = 'in';
    if (option === 'pregnancy') individual.foetus = true;
    if (option === 'mztwin' || option === 'dztwin') {
      // twins: the same option in one sibship (GeneTree has no twin number)
      const key = `${option}|${fatherId}|${motherId}`;
      if (!twinGroups[key]) twinGroups[key] = `${option === 'mztwin' ? 'mz' : 'dz'}${nextTwin++}`;
      individual[option] = twinGroups[key];
    }
    if (item.comment) individual.comment = str(item.comment);
    if (item.phenotype?.hpo?.length || item.phenotype?.diseases?.length) individual.phenotype = item.phenotype;   // HPO / Orphanet
    return individual;
  });
  // an ongoing pregnancy: GenoTree marks the mother (as its own "add a foetus" does)
  individuals.filter(i => i.foetus && i.mother).forEach(f => {
    const m = individuals.find(i => i.name === f.mother);
    if (m) m.pregnant = true;
  });
  // people moved by hand in GeneTree: Position "dx,dy" in symbol sizes -> GenoTree's offsets (_positions, in pixels)
  const _positions = {};
  rows.forEach(item => {
    const o = positionOf(item.Position);
    if (o && !isNoChildrenRow(item)) _positions[str(item.IndivID)] = { dx: Math.round(o.dx * POSITION_UNIT), dy: Math.round(o.dy * POSITION_UNIT) };
  });
  return Object.keys(_positions).length ? { individuals, _positions } : { individuals };
}

// GeneTree's Position ("dx,dy": how far a person was moved from the layout, in symbol sizes) and GenoTree's
// offsets in pixels: a symbol of the layout is 36 px (layoutNodes, symbol_size 36)
export const POSITION_UNIT = 36;
export function positionOf(value) {
  const m = typeof value === 'string' && value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const dx = parseFloat(m[1]), dy = parseFloat(m[2]);
  return dx || dy ? { dx, dy } : null;
}
export function positionText(offset) {
  if (!offset) return '';
  const r = (v) => Math.round((v / POSITION_UNIT) * 100) / 100;
  const dx = r(offset.dx || 0), dy = r(offset.dy || 0);
  return dx || dy ? `${dx},${dy}` : '';
}
function isNoChildrenRow(item) { return optionOf(item.Option) === 'noChildren'; }

// ---------- writing ----------

function optionLabel(ind) {
  if (isNoChildren(ind)) return OPTION_FR.noChildren;
  if (ind.mztwin) return OPTION_FR.mztwin;
  if (ind.dztwin) return OPTION_FR.dztwin;
  if (ind.terminated && ind.terminated_type === 'TOP') return OPTION_FR.termination;
  if (ind.terminated && ind.terminated_type === 'SAB') return OPTION_FR.miscarriage;
  if (ind.terminated_type === 'SB') return OPTION_FR.stillbirth;
  if (ind.adoption_type === 'in') return OPTION_FR.adopted;
  if (ind.foetus) return OPTION_FR.pregnancy;
  return '';
}

/** GenoTree's pedigree -> GeneTree's rows (French table, as GeneTree saves them). */
export function toGeneTreeRows(data) {
  const clean = (val) => (val === '0' || val === 0 || !val ? '' : String(val));
  const drawn = new Set(drawnIndividuals(data.individuals).map(i => i.name));
  return data.individuals.filter(ind => drawn.has(ind.name)).map(ind => {
    const conds = ind.conditions || [];
    const row = {
      FamID: data.familyId || '1',
      Name: isNoChildren(ind) ? OPTION_FR.noChildren : (ind.display_name || ind.name),
      IndivID: ind.name,
      FathID: ind.father || '0',
      MothID: ind.mother || '0',
      Sex: ind.sex,
      Affected: conds.length ? '1' : '',
      Deceased: ind.status === 1 ? '1' : '0',
      Age: clean(ind.age),
      Yob: clean(ind.yob),
      Option: optionLabel(ind),
    };
    for (let i = 1; i <= 3; i++) {
      const c = conds[i - 1];
      row['Disease' + i] = c ? conditionKey(c, 0) : '';
      row['Age' + i] = c ? clean(c.age) : '';
    }
    if (ind.comment) row.comment = ind.comment;
    // a stillbirth's term, in the comment for GeneTree ("26 SA"), unless it is there already
    if (ind.terminated_type === 'SB' && ind.pregnancy_weeks && !new RegExp('\\b' + ind.pregnancy_weeks + '\\s*(?:SA|sem|wk|w)', 'i').test(row.comment || ''))
      row.comment = (row.comment ? row.comment + ', ' : '') + ind.pregnancy_weeks + ' SA';
    if (ind.phenotype?.hpo?.length || ind.phenotype?.diseases?.length) row.phenotype = ind.phenotype;
    if (ind.proband) row.proband = true;
    if (ind.consultand) row.consultand = true;
    if (ind.obligate) row.obligate = true;
    else if (ind.carrier) row.carrier = true;
    const moved = positionText(data._positions?.[ind.name]);   // moved by hand: GeneTree's Position
    if (moved) row.Position = moved;
    return row;
  });
}
