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
 * Generate a random color that avoids collisions with existing colors
 */
export function generateUniqueColor(existingColors = []) {
  const usedColors = new Set(existingColors);
  
  // Also add all known disease colors to avoid collisions
  ONCOLOGICAL_DISEASES.forEach(disease => usedColors.add(disease.color));
  
  // Generate colors with good contrast and visibility
  const generateColor = () => {
    const hue = Math.floor(Math.random() * 360);
    const saturation = 60 + Math.floor(Math.random() * 30); // 60-90% for good visibility
    const lightness = 45 + Math.floor(Math.random() * 20);  // 45-65% for good contrast
    
    return hslToHex(hue, saturation, lightness);
  };
  
  let attempts = 0;
  let color;
  
  // Try to generate a unique color (max 100 attempts to avoid infinite loop)
  do {
    color = generateColor();
    attempts++;
  } while (usedColors.has(color) && attempts < 100);
  
  return color;
}

/**
 * Convert HSL to Hex color
 */
function hslToHex(h, s, l) {
  l /= 100;
  const a = s * Math.min(l, 1 - l) / 100;
  const f = n => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

// Cache for dynamically generated colors — ensures the same condition name
// always gets the same color across all rendering locations.
const _dynamicColorCache = new Map();

/**
 * Get disease color by name or code, with automatic color generation for unknown diseases
 */
export function getDiseaseColor(nameOrCode, existingColors = []) {
  const disease = getDiseaseByNameOrCode(nameOrCode);
  if (disease) {
    return disease.color;
  }

  const key = nameOrCode.toLowerCase().trim();
  if (_dynamicColorCache.has(key)) {
    return _dynamicColorCache.get(key);
  }

  // Generate unique color avoiding all already-cached colors
  const cachedColors = Array.from(_dynamicColorCache.values());
  const color = generateUniqueColor([...existingColors, ...cachedColors]);
  _dynamicColorCache.set(key, color);
  return color;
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
