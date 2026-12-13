/**
 * Ongoing pregnancies.
 *
 * Bennett / NSGC: a pregnancy is drawn as a child of the couple, the symbol of its sex (a diamond when
 * unknown) with a "P" inside and the gestational age under it; the mother is not marked. In GenoTree's
 * data the pregnancy is that child, with foetus: true (GeneTree's "Grossesse" option). The mother's
 * pregnant flag (and her pregnancy_weeks) is only a copy, kept for the older files and formats that
 * read it: syncPregnancies() recomputes it from her ongoing foetuses after each change.
 */

/** A pregnancy in progress: a foetus not (yet) ended by a loss. */
export const isOngoingFoetus = (ind) => !!ind && ind.foetus === true && !ind.terminated;

/** The ongoing foetuses of a woman (several for twins). */
export const ongoingFoetuses = (individuals, motherId) =>
  (individuals || []).filter(i => i.mother === motherId && isOngoingFoetus(i));

// a foetus made by GenoTree's "add a foetus" before foetus: true existed: named "foetus", not ended,
// and its mother marked pregnant
const isOldFoetus = (ind, byName) => !!ind && !ind.foetus && !ind.terminated && ind.mother
  && String(ind.display_name || '').trim().toLowerCase() === 'foetus'
  && byName.get(ind.mother)?.pregnant === true;

/** Nothing written about this foetus but the pregnancy itself: removing it loses nothing. */
export function isEmptyFoetus(ind) {
  if (!ind) return true;
  const named = String(ind.display_name || '').trim().toLowerCase();
  return (!ind.sex || ind.sex === 'U')
    && (!ind.conditions || ind.conditions.length === 0)
    && (!ind.gene_tests || ind.gene_tests.length === 0)
    && !ind.comment && !ind.pregnancy_weeks
    && (named === '' || named === 'foetus');
}

/**
 * What became of a woman's ongoing pregnancy (every ongoing foetus of hers, twins included):
 *   'born'    the foetus becomes a child (no longer a pregnancy)
 *   'SAB' | 'TOP' | 'SB'   miscarriage, termination, stillbirth (Bennett; weeks kept)
 *   'remove'  entered by mistake: the foetus is deleted
 * names: what to call it when it had no name of its own, { born, SAB, TOP, SB } (in the user's language)
 * @returns new individuals
 */
const NAMES_FR = { born: 'Enfant', SAB: 'FCS', TOP: 'IMG', SB: 'MFIU' };
export function endPregnancy(individuals, motherId, outcome, names = NAMES_FR) {
  const ids = new Set(ongoingFoetuses(individuals, motherId).map(f => f.name));
  if (outcome === 'remove') return individuals.filter(i => !ids.has(i.name));
  return individuals.map(i => {
    if (!ids.has(i.name)) return i;
    const { foetus: _f, ...rest } = i;
    const unnamed = String(i.display_name || '').trim().toLowerCase() === 'foetus';
    if (outcome === 'born') {
      const { pregnancy_weeks: _w, ...child } = rest;
      return { ...child, display_name: unnamed ? (names.born ?? '') : i.display_name };
    }
    const label = names[outcome] ?? '';
    return {
      ...rest, terminated: true, terminated_type: outcome,
      display_name: unnamed ? label : i.display_name,
      ...(outcome === 'SB' ? { status: 1 } : {}),     // a stillbirth: deceased (struck through)
    };
  });
}

/** The gestational age of a woman's ongoing pregnancy, written on each of its foetuses. */
export function setPregnancyWeeks(individuals, motherId, weeks) {
  const ids = new Set(ongoingFoetuses(individuals, motherId).map(f => f.name));
  return individuals.map(i => {
    if (!ids.has(i.name)) return i;
    if (weeks) return { ...i, pregnancy_weeks: Number(weeks) };
    const { pregnancy_weeks: _w, ...rest } = i;
    return rest;
  });
}

/**
 * After each change: the older foetuses get foetus: true; then each woman's pregnant flag and
 * pregnancy_weeks are copied from her ongoing foetuses. With { loading: true } (a family read from a
 * file or the library), a woman marked pregnant with no foetus (an older file, the patient
 * questionnaire) first gets one, with her weeks: only then, since after an edit a pregnant flag with no
 * foetus means the foetus was just ended or deleted. newId(individuals) gives a free id.
 * Returns the same object when nothing changes.
 */
export function syncPregnancies(data, newId, { loading = false } = {}) {
  if (!data || !Array.isArray(data.individuals)) return data;
  let inds = data.individuals;
  let changed = false;
  const byName = new Map(inds.map(i => [i.name, i]));

  if (inds.some(i => isOldFoetus(i, byName))) {
    // the weeks were written on the mother then: they go to the foetus
    inds = inds.map(i => {
      if (!isOldFoetus(i, byName)) return i;
      const weeks = i.pregnancy_weeks || byName.get(i.mother)?.pregnancy_weeks;
      return { ...i, foetus: true, ...(weeks ? { pregnancy_weeks: Number(weeks) } : {}) };
    });
    changed = true;
  }

  // women marked pregnant without a foetus: the foetus is added under her and her partner
  for (const m of (loading ? inds : []).filter(i => i.pregnant === true && i.sex === 'F')) {
    if (ongoingFoetuses(inds, m.name).length) continue;
    const kids = inds.filter(i => i.mother === m.name && i.father);
    let father = kids.length ? kids[kids.length - 1].father : null;
    const added = [];
    if (!father) {
      father = newId(inds);
      added.push({ name: father, display_name: 'Partner', sex: 'M', top_level: true, proband: false,
        mother: null, father: null, status: 0, conditions: [] });
    }
    const foetus = { name: newId([...inds, ...added]), display_name: 'foetus', sex: 'U', top_level: false,
      proband: false, mother: m.name, father, status: 0, conditions: [], foetus: true,
      ...(m.pregnancy_weeks ? { pregnancy_weeks: Number(m.pregnancy_weeks) } : {}) };
    inds = [...inds, ...added, foetus];
    changed = true;
  }

  // the mother's copy
  inds = inds.map(i => {
    const fs = i.sex === 'F' ? ongoingFoetuses(inds, i.name) : [];
    const pregnant = fs.length > 0;
    const weeks = pregnant ? (fs.find(f => f.pregnancy_weeks)?.pregnancy_weeks ?? null) : null;
    const was = i.pregnant === true, wasWeeks = was ? (i.pregnancy_weeks ?? null) : null;
    if (pregnant === was && (!pregnant || weeks === wasWeeks)) return i;
    changed = true;
    if (pregnant) {
      const out = { ...i, pregnant: true };
      if (weeks) out.pregnancy_weeks = weeks; else delete out.pregnancy_weeks;
      return out;
    }
    const { pregnancy_weeks: _w, ...rest } = i;
    return { ...rest, pregnant: false };
  });

  return changed ? { ...data, individuals: inds } : data;
}
