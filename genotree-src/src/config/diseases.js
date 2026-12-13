/**
 * Unified Disease Configuration
 * Centralized mapping between disease names, codes, and colors
 * Used across both Classic and Bennett renderers
 */

export const ONCOLOGICAL_DISEASES = [
  { name: "Cancer du sein", nameEn: "Breast cancer", code: "BC1", color: "#ec4899" },
  { name: "Cancer du sein controlatéral", nameEn: "Contralateral breast cancer", code: "BC2", color: "#be185d" },
  { name: "Cancer de l'ovaire", nameEn: "Ovarian cancer", code: "OC", color: "#06b6d4" },
  { name: "Cancer de la prostate", nameEn: "Prostate cancer", code: "PRO", color: "#3b82f6" },
  { name: "Cancer du pancréas", nameEn: "Pancreatic cancer", code: "PAN", color: "#8b5cf6" },
  { name: "Cancer du côlon", nameEn: "Colon cancer", code: "COL", color: "#ef4444" },
  { name: "Cancer de l'estomac", nameEn: "Gastric cancer", code: "GAS", color: "#f97316" },
  { name: "Cancer du poumon", nameEn: "Lung cancer", code: "LUN", color: "#64748b" },
  { name: "Cancer de l'utérus", nameEn: "Uterine cancer", code: "UTE", color: "#d946ef" },
  { name: "Cancer du rein", nameEn: "Kidney cancer", code: "KID", color: "#84cc16" },
  { name: "Cancer du foie", nameEn: "Liver cancer", code: "LIV", color: "#14b8a6" },
  { name: "Mélanome", nameEn: "Melanoma", code: "MEL", color: "#1f2937" },
  { name: "Cancer ORL", nameEn: "Head and neck cancer", code: "HEA", color: "#a855f7" },
  { name: "Polypes", nameEn: "Polyps", code: "POL", color: "#fbbf24" }
];

export const NEURODEV_DISEASES = [
  { name: "Trouble du spectre autistique", nameEn: "Autism Spectrum Disorder", code: "ASD", color: "#7c3aed", field: "asd" },
  { name: "TDAH", nameEn: "ADHD", code: "ADHD", color: "#0d9488", field: "adhd" },
  { name: "Déficience intellectuelle", nameEn: "Intellectual Disability", code: "ID", color: "#6d28d9", field: "intellectual_disability" },
  { name: "Trouble du langage", nameEn: "Language Disorder", code: "LD", color: "#0891b2", field: "speech_delay" },
  { name: "Trouble des apprentissages", nameEn: "Learning Disability", code: "LRN", color: "#4f46e5", field: "learning_disability" },
  { name: "Épilepsie", nameEn: "Epilepsy", code: "EPI", color: "#059669", field: "epilepsy" },
  { name: "Trouble DCD", nameEn: "Developmental Coordination Disorder", code: "DCD", color: "#0e7490", field: "motor_delay" },
  { name: "Trouble du comportement", nameEn: "Behavioral Disorder", code: "BEH", color: "#7e22ce", field: "behavioral_disorder" },
  { name: "Retard global de développement", nameEn: "Global Developmental Delay", code: "GDD", color: "#115e59", field: "global_delay" },
];

/**
 * Get neurodev disease by field name (e.g. 'asd', 'adhd')
 */
export function getNeurodevByField(field) {
  return NEURODEV_DISEASES.find(d => d.field === field);
}

/**
 * Get neurodev disease by name
 */
export function getNeurodevByName(name) {
  const lower = name.toLowerCase().trim();
  return NEURODEV_DISEASES.find(d =>
    d.name.toLowerCase() === lower || d.nameEn.toLowerCase() === lower
  );
}

// Build forward mapping: disease name/variant -> code
export const DISEASE_MAP = {};

ONCOLOGICAL_DISEASES.forEach(disease => {
  // Primary name (lowercase for case-insensitive matching)
  DISEASE_MAP[disease.name.toLowerCase()] = disease.code;

  // Add BOADICEA v4 column names and English variants for cancers
  if (disease.code === "BC1") {
    DISEASE_MAP["1stbrca"] = disease.code;
    DISEASE_MAP["breast cancer"] = disease.code;
  } else if (disease.code === "BC2") {
    DISEASE_MAP["2ndbrca"] = disease.code;
    DISEASE_MAP["contralateral breast cancer"] = disease.code;
  } else if (disease.code === "OC") {
    DISEASE_MAP["ovca"] = disease.code;
    DISEASE_MAP["ovarian cancer"] = disease.code;
  } else if (disease.code === "PRO") {
    DISEASE_MAP["proca"] = disease.code;
    DISEASE_MAP["prostate cancer"] = disease.code;
  } else if (disease.code === "PAN") {
    DISEASE_MAP["panca"] = disease.code;
    DISEASE_MAP["pancreatic cancer"] = disease.code;
  } else if (disease.code === "COL") {
    DISEASE_MAP["colon cancer"] = disease.code;
  } else if (disease.code === "GAS") {
    DISEASE_MAP["gastric cancer"] = disease.code;
  } else if (disease.code === "LUN") {
    DISEASE_MAP["lung cancer"] = disease.code;
  } else if (disease.code === "MEL") {
    DISEASE_MAP["melanoma"] = disease.code;
  }
});

// Register neurodev diseases in forward map
NEURODEV_DISEASES.forEach(disease => {
  DISEASE_MAP[disease.name.toLowerCase()] = disease.code;
  DISEASE_MAP[disease.nameEn.toLowerCase()] = disease.code;
});

// Build reverse mapping: code -> disease object
export const REVERSE_DISEASE_MAP = {};
ONCOLOGICAL_DISEASES.forEach(disease => {
  REVERSE_DISEASE_MAP[disease.code] = disease;
});
NEURODEV_DISEASES.forEach(disease => {
  REVERSE_DISEASE_MAP[disease.code] = disease;
});

/**
 * Get disease object by name or code
 */
export function getDiseaseByNameOrCode(nameOrCode) {
  const code = DISEASE_MAP[nameOrCode.toLowerCase()];
  if (code) {
    return REVERSE_DISEASE_MAP[code];
  }

  // Try direct code lookup
  return REVERSE_DISEASE_MAP[nameOrCode.toUpperCase()];
}

/**
 * Colours of the conditions outside the catalogues above (diabetes, asthma, a free-text condition...).
 * Chosen to be far from every catalogue colour and from each other (CIE76 delta E >= 20), and dark
 * enough to be seen on white paper.
 */
export const EXTRA_DISEASE_COLORS = [
  '#a06b22', '#2bca60', '#a0a022', '#a02295', '#2237a0', '#a03722', '#39a3ef', '#2256a0',
  '#ef39c1', '#56a022', '#0fb30f', '#6b22a0', '#e28c12', '#da7d4e', '#daa04e', '#1212e2',
];

// FNV-1a: the same name always gives the same number, on every computer
function hashName(name) {
  let h = 0x811c9dc5;
  for (const ch of String(name).toLowerCase().trim()) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * Colour of a condition: its catalogue colour, otherwise one of EXTRA_DISEASE_COLORS chosen from its
 * name, so that "Diabetes" has the same colour every time. usedColors: colours already taken in the
 * family; the next colour of the list is taken when the name's own colour is one of them.
 */
export function getDiseaseColor(nameOrCode, usedColors = []) {
  const disease = getDiseaseByNameOrCode(nameOrCode);
  if (disease) return disease.color;
  const used = new Set((usedColors || []).map(c => String(c).toLowerCase()));
  const n = EXTRA_DISEASE_COLORS.length;
  const start = hashName(nameOrCode) % n;
  for (let i = 0; i < n; i++) {
    const c = EXTRA_DISEASE_COLORS[(start + i) % n];
    if (!used.has(c)) return c;
  }
  return EXTRA_DISEASE_COLORS[start];      // more conditions than colours: they repeat
}

/**
 * Gives a colour, saved in the family, to each condition outside the catalogues that has none, so that
 * the drawing, the legend and the exports keep the same colours. The same condition (same name, any
 * case) has one colour in the whole family: the one already chosen for it if any. A new condition
 * avoids the colours already in the family. Returns the same object when nothing changes.
 */
export function assignDiseaseColors(data) {
  if (!data || !Array.isArray(data.individuals)) return data;
  const key = (name) => String(name).toLowerCase().trim();
  const byName = new Map(), used = [];
  for (const ind of data.individuals) for (const c of (ind?.conditions || [])) {
    if (!c || !c.name) continue;
    const cat = getDiseaseByNameOrCode(c.name);
    const color = c.color || (cat && cat.color);
    if (color) { used.push(color); if (c.color && !byName.has(key(c.name))) byName.set(key(c.name), c.color); }
  }
  let changed = false;
  const individuals = data.individuals.map(ind => {
    if (!ind || !Array.isArray(ind.conditions)) return ind;
    let indChanged = false;
    const conditions = ind.conditions.map(c => {
      if (!c || !c.name || c.color || getDiseaseByNameOrCode(c.name)) return c;
      let color = byName.get(key(c.name));
      if (!color) {
        color = getDiseaseColor(c.name, used);
        byName.set(key(c.name), color);
        used.push(color);
      }
      indChanged = true;
      return { ...c, color };
    });
    if (!indChanged) return ind;
    changed = true;
    return { ...ind, conditions };
  });
  return changed ? { ...data, individuals } : data;
}

/**
 * Normalize disease name to standard format
 */
export function normalizeDiseaseNameToCode(name) {
  const cleanName = name.toLowerCase().trim();
  return DISEASE_MAP[cleanName] || null;
}

/**
 * Get full disease name from code
 */
export function getDiseaseName(code) {
  const disease = REVERSE_DISEASE_MAP[code.toUpperCase()];
  return disease ? disease.name : code;
}
