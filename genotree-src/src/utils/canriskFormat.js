/**
 * canriskFormat.js
 * Export and import pedigree data in CanRisk 4 text format.
 */

import { exportIdMap, famIdField, nameField } from './exportFields.js';
import { ONCOLOGICAL_DISEASES } from '../config/diseases.js';

// ── Column order for the CanRisk data table ───────────────────────────────────
const CANRISK_GENES = ['BRCA1', 'BRCA2', 'PALB2', 'ATM', 'CHEK2', 'BARD1', 'RAD51D', 'RAD51C', 'BRIP1', 'HOXB13'];
const CANRISK_DISEASE_COLS = ['BC1', 'BC2', 'OC', 'PRO', 'PAN'];
// Genes not in our panel — always exported as 0:0
const GENES_NOT_IN_PANEL = new Set(['BARD1', 'HOXB13']);

// ── Helper: disease condition age for a given code ────────────────────────────
const getConditionAge = (ind, code) => {
  const disease = ONCOLOGICAL_DISEASES.find((d) => d.code === code);
  if (!disease) return 0;
  const c = ind.conditions?.find(
    (c) => c.name === disease.name || c.name === disease.nameEn
  );
  return c?.age || 0;
};

// ── Helper: gene test → CanRisk column value ──────────────────────────────────
const formatGeneTest = (geneTests, geneName) => {
  if (GENES_NOT_IN_PANEL.has(geneName)) return '0:0';
  const gt = geneTests?.find((t) => t.gene === geneName);
  if (!gt || gt.type === '-' || gt.type === 'S') return '0:0';
  if (gt.result === 'P') return '1:0'; // heterozygous pathogenic variant
  if (gt.result === 'N') return '0:1'; // tested, confirmed negative
  return '0:0';
};

// ── Helper: CanRisk gene value → gene_tests entry ────────────────────────────
const parseGeneTestValue = (gene, value) => {
  if (!value || value === '0:0') return null;
  const parts = value.split(':').map(Number);
  const isCarrier = parts.some((p) => p > 0);
  if (isCarrier) return { gene, type: 'T', result: 'P' };
  return null;
};

// ── Helper: OCP duration category → representative years for CanRisk ─────────
const ocpDurationToYears = (duration) =>
  ({ '<1': 0, '1-4': 2, '5-9': 7, '10-14': 12, '15+': 17 }[duration] ?? 0);

// ── Helper: exact years → OCP duration category ───────────────────────────────
const yearsToDuration = (years) => {
  if (years < 1) return '<1';
  if (years <= 4) return '1-4';
  if (years <= 9) return '5-9';
  if (years <= 14) return '10-14';
  return '15+';
};

// ── Helper: OCP fields → CanRisk oc_use string ───────────────────────────────
const formatOcpUse = (canrisk) => {
  if (!canrisk || canrisk.ocp_ever !== true) return 'N';
  const yrs = ocpDurationToYears(canrisk.ocp_duration);
  return canrisk.ocp_recent === true ? `C:${yrs}` : `F:${yrs}`;
};

// ── Helper: THS fields → CanRisk mht_use string ──────────────────────────────
const formatMhtUse = (canrisk) => {
  if (!canrisk || !canrisk.ths_years) return 'N';
  return canrisk.ths_recent === true
    ? `C:${canrisk.ths_years}`
    : `F:${canrisk.ths_years}`;
};

// ── Helper: BI-RADS number ↔ CanRisk letter ──────────────────────────────────
const biradToCanRisk = (birads) => ({ 1: 'a', 2: 'b', 3: 'c', 4: 'd' }[Number(birads)] || null);
const canRiskToBirad = (b) => ({ a: '1', b: '2', c: '3', d: '4' }[String(b).toLowerCase()] || null);

// ── Helper: boolean → Y/N ─────────────────────────────────────────────────────
const toYN = (v) => (v === true ? 'Y' : v === false ? 'N' : null);
const fromYN = (v) => (v?.toUpperCase() === 'Y' ? true : v?.toUpperCase() === 'N' ? false : null);

// ── Helper: anapathologie → CanRisk ER:PR:HER2:CK14:CK56 column ─────────────
const formatAnapathField = (v) => (v === 'positif' ? '1' : v === 'negatif' ? '0' : 'NA');
const formatAnapath = (anapath) => {
  if (!anapath) return 'NA:NA:NA:NA:NA';
  return ['er', 'pr', 'her2', 'ck14', 'ck56'].map((k) => formatAnapathField(anapath[k])).join(':');
};

// ── Helper: BMI from height + weight ─────────────────────────────────────────
const calcBmi = (height_cm, weight_kg) => {
  if (!height_cm || !weight_kg) return null;
  const h = height_cm / 100;
  return (weight_kg / (h * h)).toFixed(2);
};

// ── Helper: weight from height + BMI ─────────────────────────────────────────
const calcWeight = (height_cm, bmi) => {
  if (!height_cm || !bmi) return null;
  const h = height_cm / 100;
  return Math.round(Number(bmi) * h * h * 10) / 10;
};

// ── Auto-calculate parity and first birth age from pedigree ──────────────────
const calcParityAndFirstBirth = (data, probandId) => {
  const children = data.individuals.filter(
    (ind) => (ind.father === probandId || ind.mother === probandId) && !ind.terminated
  );
  const proband = data.individuals.find((ind) => ind.name === probandId);
  const parity = children.length;

  let firstBirthAge = null;
  const childYobs = children
    .filter((c) => c.yob)
    .map((c) => Number(c.yob))
    .filter((y) => !isNaN(y));
  if (childYobs.length && proband?.yob) {
    const age = Math.min(...childYobs) - Number(proband.yob);
    if (age > 10 && age < 60) firstBirthAge = age;
  }

  return { parity, firstBirthAge };
};

// ══════════════════════════════════════════════════════════════════════════════
// EXPORT
// ══════════════════════════════════════════════════════════════════════════════

export function generateCanRiskFile(data) {
  const proband = data.individuals.find((ind) => ind.proband) || data.individuals[0];
  const canrisk = proband?.canrisk || {};
  const { parity, firstBirthAge } = calcParityAndFirstBirth(data, proband?.name);

  const header = ['##CanRisk 4'];

  if (canrisk.menarche_age != null) header.push(`##menarche=${canrisk.menarche_age}`);
  if (parity > 0) header.push(`##parity=${parity}`);
  if (firstBirthAge != null) header.push(`##first_live_birth=${firstBirthAge}`);
  header.push(`##oc_use=${formatOcpUse(canrisk)}`);
  header.push(`##mht_use=${formatMhtUse(canrisk)}`);

  const bmi = calcBmi(canrisk.height_cm, canrisk.weight_kg);
  if (bmi != null) header.push(`##BMI=${bmi}`);
  if (canrisk.alcohol_grams_day != null) header.push(`##alcohol=${canrisk.alcohol_grams_day}`);
  if (canrisk.menopause_age != null) header.push(`##menopause=${canrisk.menopause_age}`);

  const biradsCode = biradToCanRisk(canrisk.birads);
  if (biradsCode) header.push(`##birads=${biradsCode}`);
  if (canrisk.height_cm != null) header.push(`##height=${canrisk.height_cm}`);

  const tl = toYN(canrisk.tubal_ligation);
  if (tl) header.push(`##TL=${tl}`);
  const endo = toYN(canrisk.endometriosis);
  if (endo) header.push(`##endo=${endo}`);

  // Column header line
  const cols = [
    'FamID', 'Name', 'Target', 'IndivID', 'FathID', 'MothID',
    'Sex', 'MZtwin', 'Dead', 'Age', 'Yob',
    'BC1', 'BC2', 'OC', 'PRO', 'PAN', 'Ashkn',
    ...CANRISK_GENES,
    'ER:PR:HER2:CK14:CK56',
  ];
  header.push(`##${cols.join('\t')}`);

  // Data rows: ids of at most 7 characters, FamID alphanumeric (13), a name without spaces
  const ids = exportIdMap(data.individuals);
  const idOf = (name) => (name ? ids.get(name) || '0' : '0');
  const famId = famIdField(data.familyId);
  const rows = data.individuals.map((ind) => [
    famId,
    nameField(ind.display_name) || 'NA',
    ind.proband ? '1' : '0',
    idOf(ind.name),
    idOf(ind.father),
    idOf(ind.mother),
    ind.sex || 'F',
    ind.mztwin || '0',
    ind.status === 1 ? '1' : '0',
    ind.age || '0',
    ind.yob || '0',
    getConditionAge(ind, 'BC1'),
    getConditionAge(ind, 'BC2'),
    getConditionAge(ind, 'OC'),
    getConditionAge(ind, 'PRO'),
    getConditionAge(ind, 'PAN'),
    ind.ashkenazi ? '1' : '0',
    ...CANRISK_GENES.map((g) => formatGeneTest(ind.gene_tests, g)),
    formatAnapath(ind.canrisk?.anapath),
  ]);

  // Extra gene tests (genes outside the standard 10-gene panel)
  const CANRISK_GENE_SET = new Set(CANRISK_GENES);
  const extraGeneLines = [];
  data.individuals.forEach((ind) => {
    const extras = (ind.gene_tests || []).filter(
      (gt) => !CANRISK_GENE_SET.has(gt.gene) && gt.type !== '-'
    );
    if (extras.length > 0) {
      extras.forEach((gt) => {
        const result = gt.result === 'P' ? 'positive' : gt.result === 'N' ? 'negative' : 'in_progress';
        extraGeneLines.push(`##extra_gene\t${idOf(ind.name)}\t${gt.gene}\t${result}`);
      });
    }
  });

  return [...header, ...rows.map((r) => r.join('\t')), ...extraGeneLines].join('\n');
}

// ══════════════════════════════════════════════════════════════════════════════
// IMPORT
// ══════════════════════════════════════════════════════════════════════════════

export function parseCanRiskFile(content) {
  if (!content?.trim()) return null;
  const lines = content.trim().split(/\r?\n/);
  if (!lines[0]?.startsWith('##CanRisk')) return null;

  // ── Parse ## key=value header fields ────────────────────────────────────
  const raw = {};
  let columnLine = null;
  let dataStartIdx = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('##')) {
      // Column header line contains FamID
      if (/\bFamID\b/i.test(line)) {
        columnLine = line.replace(/^#+/, '').trim();
        dataStartIdx = i + 1;
        break;
      }
      const m = line.match(/^##([^=]+)=(.+)$/);
      if (m) raw[m[1].toLowerCase().trim()] = m[2].trim();
    }
  }

  if (!columnLine) return null;

  // ── Build canrisk object from header ────────────────────────────────────
  const canrisk = {};

  if (raw.menarche) canrisk.menarche_age = parseInt(raw.menarche);
  if (raw.menopause) canrisk.menopause_age = parseInt(raw.menopause);
  if (raw.height) canrisk.height_cm = parseFloat(raw.height);
  if (raw.alcohol) {
    const g = parseFloat(raw.alcohol);
    canrisk.alcohol_grams_day = g;
    canrisk.alcohol_ever = g > 0 ? true : false;
  }

  // Derive weight from height + BMI
  if (raw.bmi && raw.height) {
    canrisk.weight_kg = calcWeight(parseFloat(raw.height), parseFloat(raw.bmi));
  }

  if (raw.birads) canrisk.birads = canRiskToBirad(raw.birads);
  if (raw.tl) canrisk.tubal_ligation = fromYN(raw.tl);
  if (raw.endo) canrisk.endometriosis = fromYN(raw.endo);

  // OCP
  if (raw.oc_use) {
    const val = raw.oc_use;
    if (val === 'N' || val === 'U') {
      canrisk.ocp_ever = val === 'N' ? false : null;
    } else {
      const [status, yrsStr] = val.split(':');
      const yrs = parseInt(yrsStr) || 0;
      canrisk.ocp_ever = true;
      canrisk.ocp_duration = yearsToDuration(yrs);
      canrisk.ocp_recent = status === 'C' ? true : status === 'F' ? false : null;
    }
  }

  // MHT
  if (raw.mht_use) {
    const val = raw.mht_use;
    if (val === 'N') {
      canrisk.ths_years = 0;
      canrisk.ths_recent = false;
    } else {
      const [status, yrsStr] = val.split(':');
      canrisk.ths_years = parseInt(yrsStr) || 0;
      canrisk.ths_recent = status === 'C' ? true : false;
    }
  }

  // ── Parse pedigree data rows ─────────────────────────────────────────────
  const headers = columnLine.split('\t').map((h) => h.trim());
  const getVal = (row, name) => {
    const idx = headers.findIndex((h) => h.toUpperCase() === name.toUpperCase());
    return idx !== -1 ? row[idx] : null;
  };

  const individuals = [];
  let familyId = 'IMPORTED';

  for (let i = dataStartIdx; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;

    const cols = line.split('\t');
    const indivId = getVal(cols, 'IndivID');
    if (!indivId) continue;

    if (familyId === 'IMPORTED') {
      const fId = getVal(cols, 'FamID');
      if (fId) familyId = fId;
    }

    // Conditions from disease columns
    const conditions = [];
    for (const code of CANRISK_DISEASE_COLS) {
      const val = getVal(cols, code);
      const age = parseInt(val);
      if (!isNaN(age) && age > 0) {
        const disease = ONCOLOGICAL_DISEASES.find((d) => d.code === code);
        if (disease) conditions.push({ name: disease.name, age });
      }
    }

    // Gene tests
    const gene_tests = [];
    for (const gene of CANRISK_GENES) {
      if (GENES_NOT_IN_PANEL.has(gene)) continue;
      const val = getVal(cols, gene);
      const entry = parseGeneTestValue(gene, val);
      if (entry) gene_tests.push(entry);
    }

    const fatherId = getVal(cols, 'FathID');
    const motherId = getVal(cols, 'MothID');
    const isProband = getVal(cols, 'Target') === '1';

    const nameVal = getVal(cols, 'Name');
    const individual = {
      name: indivId,
      display_name: nameVal && nameVal !== 'NA' ? nameVal : undefined,
      sex: getVal(cols, 'Sex') || 'F',
      top_level: (!fatherId || fatherId === '0') && (!motherId || motherId === '0'),
      proband: isProband,
      consultand: false,
      status: getVal(cols, 'Dead') === '1' ? 1 : 0,
      age: (() => { const v = parseInt(getVal(cols, 'Age')); return v > 0 ? v : undefined; })(),
      yob: (() => { const v = parseInt(getVal(cols, 'Yob')); return v > 0 ? v : undefined; })(),
      conditions,
      gene_tests,
      father: fatherId && fatherId !== '0' ? fatherId : undefined,
      mother: motherId && motherId !== '0' ? motherId : undefined,
      ashkenazi: getVal(cols, 'Ashkn') === '1',
      mztwin: (() => { const v = getVal(cols, 'MZtwin'); return v && v !== '0' ? v : undefined; })(),
      carrier: false,
      pregnant: false,
      terminated: false,
      divorced: false,
      noparents: false,
      // Set canrisk data on proband
      ...(isProband && Object.keys(canrisk).length > 0 ? { canrisk } : {}),
    };

    individuals.push(individual);
  }

  if (!individuals.length) return null;
  return { individuals, familyId };
}
