/**
 * patientUtils.js
 *
 * Converts PatientQuestionnaire state → the exact pedigree JSON format
 * produced and consumed by the GenoTree editor (App.jsx).
 *
 * The output of questionnaireToData() can be:
 *   1. Downloaded as-is and opened directly in the editor (File → Import JSON)
 *   2. Sent to POST /api/pedigrees/patient-submit and stored in the DB
 *   3. Loaded by the clinician through the Pedigree Library panel
 *
 * ─── Individual field reference (from App.jsx getInitialPedigreeData) ─────────
 *
 *   name          string   Unique ID, max 7 chars, no spaces, no special chars
 *   display_name  string   Human-readable label shown on canvas, max 13 chars
 *   sex           string   "M" | "F" | "U"
 *   top_level     boolean  true = founding individual (no parents in dataset)
 *   proband       boolean  Index case — exactly ONE per pedigree
 *   status        number   0 = alive | 1 = deceased
 *   father        string?  .name of another individual (father node)
 *   mother        string?  .name of another individual (mother node)
 *   age           number?  Current age or age at death (if status=1)
 *   yob           number?  Year of birth
 *   yod           number?  Year of death (auto-sets status=1 in the editor)
 *   conditions    array    [{ name: string, age?: number }]
 *   carrier       boolean  false by default
 *   pregnant      boolean  false by default
 *   terminated    boolean  false by default
 *   noparents     boolean  false by default
 *   consanguineous boolean false by default
 *   mztwin        string?  Twin group ID
 *   dztwin        string?  DZ twin group ID
 *   canrisk       object?  CanRisk 4 risk-factor questionnaire (clinician fills this)
 */

// ─── ID generator — mirrors App.jsx generateId() ─────────────────────────────
// Produces IDs of the form "pXXXXXX" (max 7 chars, safe for pedigree-mcp).
let _counter = 1;
const uid = () => {
  // Use a deterministic counter + random suffix so IDs are always unique
  // even when called synchronously many times.
  const part = (_counter++).toString(36).padStart(2, '0') +
               Math.random().toString(36).substr(2, 4);
  return `p${part}`.substring(0, 7);
};

// ─── Canonical empty individual — every field App.jsx may read ────────────────
const DEFAULTS = {
  carrier:       false,
  pregnant:      false,
  terminated:    false,
  noparents:     false,
  consanguineous: false,
};

/**
 * makeIndividual(id, questFamilyMember, overrides)
 *
 * Builds one individual in the exact App.jsx format.
 * questFamilyMember may be null (for auto-generated spouse nodes).
 */
function makeIndividual(id, fm, overrides = {}) {
  // Conditions: filter out incomplete rows, normalise types
  const conditions = (fm?.cancers ?? [])
    .filter((c) => c.type && c.type.trim())
    .map((c) => {
      const entry = { name: c.type.trim() };
      const age = Number(c.age);
      if (!isNaN(age) && age > 0) entry.age = age;
      return entry;
    });

  // Display name — max 13 chars
  const rawName = fm?.name ?? overrides.display_name ?? '?';
  const display_name = String(rawName).substring(0, 13);

  // Year of birth — from "yob" field (integer year)
  const yob = fm?.yob ? Number(fm.yob) : undefined;

  // Year of death — derive from yob + ageAtDeath if present
  let yod;
  let ageAtDeath;
  if (fm?.deceased) {
    if (fm.ageAtDeath) {
      ageAtDeath = Number(fm.ageAtDeath);
      if (yob && ageAtDeath) yod = yob + ageAtDeath;
    }
  }

  // Build the object — match App.jsx field order for readability
  const ind = {
    name:         id,
    display_name,
    sex:          fm?.sex ?? overrides.sex ?? 'U',
    top_level:    overrides.top_level ?? true,
    proband:      false,
    status:       fm?.deceased ? 1 : 0,
    ...DEFAULTS,
  };

  // Optional numeric fields — only include when defined
  if (yob)        ind.yob = yob;
  if (ageAtDeath) ind.age = ageAtDeath;
  if (yod)        ind.yod = yod;

  // Parent references — injected via overrides
  if (overrides.father) ind.father = overrides.father;
  if (overrides.mother) ind.mother = overrides.mother;

  // Conditions array (always present, even if empty)
  ind.conditions = conditions;

  return ind;
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * questionnaireToData(questionnaire)
 *
 * Main conversion function.
 *
 * Input shape (PatientQuestionnaire state):
 * {
 *   patientInfo:  { fn, ln, dob, sex, phone, city, reasons: [] },
 *   myCancers:    [{ id, type, age }],
 *   family:       [{ id, rel, name, sex, yob, deceased, ageAtDeath, causeOfDeath, cancers }],
 *   extendedFamily: string,
 *   prevConsultation: { had, who, where },
 *   sendInfo:     { fn, ln, dob, doctorName, centreCode }
 * }
 *
 * Output: { familyId, individuals, _patientMeta }
 *
 * _patientMeta is a non-standard extension the editor ignores (it only reads
 * `individuals`). It carries submission metadata for the clinician's reference.
 */
export function questionnaireToData(questionnaire) {
  // Reset counter per conversion so IDs are stable across re-renders
  _counter = 1;

  const {
    patientInfo      = {},
    myCancers        = [],
    family           = [],
    extendedFamily   = '',
    prevConsultation = {},
    sendInfo         = {},
  } = questionnaire;

  // ── Helper: find one family member by relation ─────────────────────────────
  const get  = (rel) => family.find((m) => m.rel === rel);
  const getN = (rel) => family.filter((m) => m.rel === rel);

  // ── Pre-assign IDs for structural nodes (needed for cross-references) ──────
  const IDS = {
    proband:  uid(),
    father:   uid(),
    mother:   uid(),
    pgf:      uid(),   // paternal grandfather
    pgm:      uid(),   // paternal grandmother
    mgf:      uid(),   // maternal grandfather
    mgm:      uid(),   // maternal grandmother
  };

  const hasFather = !!get('father');
  const hasMother = !!get('mother');
  const hasPGF    = !!get('paternal_grandfather');
  const hasPGM    = !!get('paternal_grandmother');
  const hasMGF    = !!get('maternal_grandfather');
  const hasMGM    = !!get('maternal_grandmother');

  const individuals = [];

  // ── Generation I — Paternal grandparents ──────────────────────────────────
  if (hasPGF) {
    individuals.push(makeIndividual(IDS.pgf, get('paternal_grandfather'), { sex: 'M', top_level: true }));
  }
  if (hasPGM) {
    individuals.push(makeIndividual(IDS.pgm, get('paternal_grandmother'), { sex: 'F', top_level: true }));
  }

  // ── Generation I — Maternal grandparents ──────────────────────────────────
  if (hasMGF) {
    individuals.push(makeIndividual(IDS.mgf, get('maternal_grandfather'), { sex: 'M', top_level: true }));
  }
  if (hasMGM) {
    individuals.push(makeIndividual(IDS.mgm, get('maternal_grandmother'), { sex: 'F', top_level: true }));
  }

  // ── Generation II — Father ────────────────────────────────────────────────
  if (hasFather) {
    individuals.push(makeIndividual(IDS.father, get('father'), {
      sex:       'M',
      top_level: !hasPGF && !hasPGM,
      ...(hasPGF ? { father: IDS.pgf } : {}),
      ...(hasPGM ? { mother: IDS.pgm } : {}),
    }));
  }

  // ── Generation II — Mother ────────────────────────────────────────────────
  if (hasMother) {
    individuals.push(makeIndividual(IDS.mother, get('mother'), {
      sex:       'F',
      top_level: !hasMGF && !hasMGM,
      ...(hasMGF ? { father: IDS.mgf } : {}),
      ...(hasMGM ? { mother: IDS.mgm } : {}),
    }));
  }

  // ── Generation II — Paternal uncles / aunts (siblings of father) ──────────
  getN('paternal_uncle').concat(getN('paternal_aunt')).forEach((m) => {
    individuals.push(makeIndividual(uid(), m, {
      top_level: !hasPGF && !hasPGM,
      ...(hasPGF ? { father: IDS.pgf } : {}),
      ...(hasPGM ? { mother: IDS.pgm } : {}),
    }));
  });

  // ── Generation II — Maternal uncles / aunts (siblings of mother) ──────────
  getN('maternal_uncle').concat(getN('maternal_aunt')).forEach((m) => {
    individuals.push(makeIndividual(uid(), m, {
      top_level: !hasMGF && !hasMGM,
      ...(hasMGF ? { father: IDS.mgf } : {}),
      ...(hasMGM ? { mother: IDS.mgm } : {}),
    }));
  });

  // ── Generation III — Proband (index case) ─────────────────────────────────
  const rawDob    = sendInfo.dob || patientInfo.dob || '';
  const probandYob = rawDob ? Number(rawDob.substring(0, 4)) : undefined;

  // Full name for display — max 13 chars
  const rawName   = [sendInfo.fn || patientInfo.fn, sendInfo.ln || patientInfo.ln]
                      .filter(Boolean).join(' ').trim();
  const probandDisplayName = rawName.substring(0, 13) || 'Vous';

  const probandCancers = myCancers
    .filter((c) => c.type && c.type.trim())
    .map((c) => {
      const entry = { name: c.type.trim() };
      const age = Number(c.age);
      if (!isNaN(age) && age > 0) entry.age = age;
      return entry;
    });

  const proband = {
    name:         IDS.proband,
    display_name: probandDisplayName,
    sex:          patientInfo.sex ?? 'F',
    top_level:    !hasFather && !hasMother,
    proband:      true,
    status:       0,
    ...DEFAULTS,
    conditions:   probandCancers,
    ...(probandYob ? { yob: probandYob } : {}),
    ...(hasFather  ? { father: IDS.father } : {}),
    ...(hasMother  ? { mother: IDS.mother } : {}),
  };
  individuals.push(proband);

  // ── Generation III — Siblings (share parents with proband) ────────────────
  getN('sibling').forEach((m) => {
    individuals.push(makeIndividual(uid(), m, {
      top_level: !hasFather && !hasMother,
      ...(hasFather ? { father: IDS.father } : {}),
      ...(hasMother ? { mother: IDS.mother } : {}),
    }));
  });

  // ── Generation IV — Children (proband is one parent) ─────────────────────
  const children = getN('child');
  if (children.length > 0) {
    const spouseId  = uid();
    const spouseSex = patientInfo.sex === 'F' ? 'M' : 'F';

    // Anonymous spouse node
    individuals.push({
      name:         spouseId,
      display_name: 'Conjoint',
      sex:          spouseSex,
      top_level:    true,
      proband:      false,
      status:       0,
      conditions:   [],
      ...DEFAULTS,
    });

    const fatherId = patientInfo.sex === 'M' ? IDS.proband : spouseId;
    const motherId = patientInfo.sex === 'F' ? IDS.proband : spouseId;

    children.forEach((m) => {
      individuals.push(makeIndividual(uid(), m, {
        top_level: false,
        father:    fatherId,
        mother:    motherId,
      }));
    });
  }

  // ── familyId — used by editor for export filenames ────────────────────────
  const familyId = [
    sendInfo.ln || patientInfo.ln || 'PATIENT',
    sendInfo.fn || patientInfo.fn || '',
    probandYob  ?? '',
  ]
    .filter(Boolean)
    .join('_')
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '')
    .substring(0, 20);

  // ── _patientMeta — extra context for clinician (editor ignores this key) ──
  const _patientMeta = {
    submittedAt:       new Date().toISOString(),
    doctorName:        sendInfo.doctorName   ?? '',
    centreCode:        sendInfo.centreCode   ?? '',
    patientPhone:      patientInfo.phone     ?? '',
    patientCity:       patientInfo.city      ?? '',
    extendedFamily:    extendedFamily        || '',
    prevConsultation:  {
      had:   prevConsultation.had   ?? false,
      who:   prevConsultation.who   ?? '',
      where: prevConsultation.where ?? '',
    },
    reasonsForConsult: (patientInfo.reasons ?? []).map(Number),
    source:            'patient-questionnaire',
    schemaVersion:     '1.0',
  };

  return { familyId, individuals, _patientMeta };
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * downloadPedigreeJSON(pedigree, filename?)
 *
 * Triggers a browser download of the pedigree as a .json file.
 * The file is identical to what the "Export JSON" button produces in the editor.
 *
 * @param {object} pedigree   Output of questionnaireToData()
 * @param {string} [filename] Override the default filename
 */
export function downloadPedigreeJSON(pedigree, filename) {
  const name = filename ?? `pedigree_${pedigree.familyId ?? 'patient'}.json`;
  const json = JSON.stringify(pedigree, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * submitTocentre(questionnaire)
 *
 * Sends the pedigree to POST /api/pedigrees/patient-submit.
 *
 * @param {object} questionnaire  PatientQuestionnaire state
 * @returns {Promise<{ pedigreeId: string, message: string }>}
 * @throws  Error with user-readable message
 */
export async function submitToCentre(questionnaire) {
  const { patientInfo = {}, sendInfo = {} } = questionnaire;

  const pedigree = questionnaireToData(questionnaire);

  const payload = {
    // Patient identity
    patientInfo: {
      fn:    (sendInfo.fn    || patientInfo.fn    || '').trim(),
      ln:    (sendInfo.ln    || patientInfo.ln    || '').trim(),
      dob:   (sendInfo.dob   || patientInfo.dob   || '').trim(),
      sex:   patientInfo.sex  ?? 'F',
      phone: patientInfo.phone ?? '',
      city:  patientInfo.city  ?? '',
    },
    // Routing
    doctorName: (sendInfo.doctorName ?? '').trim(),
    centreCode: (sendInfo.centreCode ?? '').trim().toUpperCase(),
    // The pedigree — same structure as the editor's native JSON export
    pedigree,
  };

  const res = await fetch('/api/pedigrees/patient-submit', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(payload),
  });

  if (!res.ok) {
    let msg = `Erreur ${res.status}`;
    try {
      const err = await res.json();
      msg = err.detail ?? err.message ?? msg;
    } catch { /* ignore parse errors */ }
    throw new Error(msg);
  }

  return res.json(); // { pedigreeId, message }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * validateCentreCode(centreCode)
 *
 * Checks whether a centre code is known to the backend.
 *
 * @param  {string} centreCode
 * @returns {Promise<{ valid: boolean, centreName?: string, doctorName?: string }>}
 */
export async function validateCentreCode(centreCode) {
  if (!centreCode || centreCode.trim().length < 4) {
    return { valid: false };
  }
  try {
    const res = await fetch(
      `/api/centers/${encodeURIComponent(centreCode.trim().toUpperCase())}/validate`
    );
    if (!res.ok) return { valid: false };
    return res.json();
  } catch {
    return { valid: false };
  }
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * validateQuestionnaire(questionnaire)
 *
 * Client-side validation before download / send.
 *
 * @returns string[]  Array of error messages (empty = valid)
 */
export function validateQuestionnaire(questionnaire) {
  const { sendInfo = {}, patientInfo = {} } = questionnaire;
  const errors = [];

  const fn = (sendInfo.fn || patientInfo.fn || '').trim();
  const ln = (sendInfo.ln || patientInfo.ln || '').trim();
  const dob = (sendInfo.dob || patientInfo.dob || '').trim();

  if (!fn) errors.push('Le prénom est requis.');
  if (!ln) errors.push('Le nom est requis.');
  if (!dob) errors.push('La date de naissance est requise.');

  return errors;
}

/**
 * validateForSend(questionnaire)
 *
 * Extra validation required before sending (download only needs validateQuestionnaire).
 *
 * @returns string[]  Array of error messages (empty = valid)
 */
export function validateForSend(questionnaire) {
  const { sendInfo = {} } = questionnaire;
  const base = validateQuestionnaire(questionnaire);

  if (!sendInfo.doctorName?.trim()) base.push('Le nom du médecin est requis.');
  if (!sendInfo.centreCode?.trim()) base.push('Le code centre est requis.');

  return base;
}
