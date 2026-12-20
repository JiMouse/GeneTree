/**
 * GenoTree — Main Application Component
 * Refactored to use focused components for better maintainability
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import * as d3 from 'd3';
import { calculateDirectGitHubLayout } from './renderer/d3-rendering.jsx';
import { colors, spacing } from './styles/design-system.js';
import { ClinicalButton } from './components/ClinicalUI.jsx';
import { getDiseaseColor, assignDiseaseColors } from './config/diseases.js';
import { syncPregnancies } from './utils/pregnancy.js';
import { exportIdMap, famIdField, nameField } from './utils/exportFields.js';
import PedigreeCanvas from './components/PedigreeCanvas.jsx';
import { ControlPanel, ExportPanel } from './components/ControlPanel.jsx';
import DataManager from './components/DataManager.jsx';
import { ValidationPanel, CreateFamilyModal } from './components/ValidationPanel.jsx';
import { ClinicalNotesModal } from './components/ClinicalNotesModal.jsx';
import { FreeTextModal } from './components/FreeTextModal.jsx';
import { HelpModal } from './components/HelpModal.jsx';
import { HpoPickerModal } from './components/HpoPickerModal.jsx';
import { loadPhenotypeCatalog, syncConditionsWithPhenotype, PhenotypeEngine } from './utils/phenotypeEngine.js';
import { CanRiskModal } from './components/CanRiskModal.jsx';
import FloatingNodeMenu from './components/FloatingNodeMenu.jsx';
import MergeModal from './components/MergeModal.jsx';
import Navbar from './components/Navbar.jsx';
import BiometricTool from './components/BiometricTool.jsx';
import PedigreeLibrary from './components/PedigreeLibrary.jsx';
import { generateCanRiskFile, parseCanRiskFile } from './utils/canriskFormat.js';
import { parseGeneTreeRows, toGeneTreeRows, withoutNoChildren, isNoChildren } from './utils/geneTreeFormat.js';
import { takeGeneTreeHandoff } from './utils/geneTreeHandoff.js';
import { ONCOLOGICAL_DISEASES, DISEASE_MAP, REVERSE_DISEASE_MAP } from './config/diseases.js';
import { useLanguage } from './i18n/LanguageContext.jsx';
import { translations } from './i18n/translations.js';

// Module-level translate helper — used before the React component mounts
// (e.g. getInitialPedigreeData). Mirrors LanguageContext's detectLanguage logic.
const tStatic = (key) => {
  const stored = localStorage.getItem('genotree_lang');
  const lang = (stored === 'en' || stored === 'fr')
    ? stored
    : (navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en');
  return translations[lang]?.[key] ?? translations['en']?.[key] ?? key;
};
import './App.css';
import { STATIC, publicUrl } from './config/staticMode.js';

// ==========================================
// 1. CONSTANTS & CONFIGURATION
// ==========================================

const NODE_SIZE = spacing.pedigree.nodeSize;
const A4_WIDTH = 3508; 
const A4_HEIGHT = 2480;
const EXPORT_PADDING = 150;

// FHIR CONSTANTS
const FHIR_RELATIONSHIP_SYSTEM = "http://terminology.hl7.org/CodeSystem/v3-RoleCode";
const FHIR_SEX_SYSTEM = "http://hl7.org/fhir/administrative-gender";
const EXT_PARENT_RELATIONSHIP = "http://example.org/fhir/StructureDefinition/parent-relationship";

const DISEASE_PALETTE = colors.conditions;

const generateId = (prefix = 'n') => `${prefix}_${Math.random().toString(36).substr(2, 9)}`;

// ==========================================
// 1.1. PEDESTREE-MCP VALIDATION FUNCTIONS
// ==========================================

/**
 * Validate individual data against pedigree-mcp standard
 */
const validateIndividual = (individual, allIndividuals = []) => {
  const errors = [];
  const individualNames = new Set(allIndividuals.map(ind => ind.name));
  
  // Validate required fields
  // (no length limits here: the CanRisk / BOADICEA exports fit the ids and names to their formats,
  // see utils/exportFields.js; the drawing takes names of any length)
  if (!individual.name || individual.name.length === 0) {
    errors.push('Individual name is required');
  }
  
  // Validate sex
  const validSexValues = ['M', 'F', 'U'];
  if (!validSexValues.includes(individual.sex)) {
    errors.push(`Sex must be one of: ${validSexValues.join(', ')}`);
  }
  
  // Validate parent references exist
  if (individual.father && !individualNames.has(individual.father)) {
    errors.push(`Father reference "${individual.father}" does not exist in dataset`);
  }
  
  if (individual.mother && !individualNames.has(individual.mother)) {
    errors.push(`Mother reference "${individual.mother}" does not exist in dataset`);
  }
  
  // Validate gene test structure
  Object.keys(individual).forEach(key => {
    if (key.endsWith('_gene_test')) {
      const geneTest = individual[key];
      if (geneTest && typeof geneTest === 'object') {
        const validTypes = ['-', 'S', 'T'];
        const validResults = ['-', 'P', 'N'];
        
        if (!validTypes.includes(geneTest.type)) {
          errors.push(`${key}.type must be one of: ${validTypes.join(', ')}`);
        }
        if (!validResults.includes(geneTest.result)) {
          errors.push(`${key}.result must be one of: ${validResults.join(', ')}`);
        }
      }
    }
  });
  
  // Validate conditions
  if (individual.conditions && Array.isArray(individual.conditions)) {
    individual.conditions.forEach((condition, index) => {
      if (!condition.name || typeof condition.name !== 'string') {
        errors.push(`Condition ${index + 1} must have a valid name`);
      }
      if (condition.age !== undefined && (isNaN(condition.age) || condition.age < 0)) {
        errors.push(`Condition ${index + 1} age must be a positive number or undefined`);
      }
    });
  }
  
  return errors;
};

/**
 * Validate entire dataset against pedigree-mcp standard
 */
const validatePedigreeData = (data) => {
  const errors = [];
  
  if (!data.individuals || !Array.isArray(data.individuals)) {
    errors.push('Data must contain an individuals array');
    return errors;
  }
  
  // Check for duplicate names
  const names = new Set();
  data.individuals.forEach((ind, index) => {
    if (names.has(ind.name)) {
      errors.push(`Duplicate individual name: "${ind.name}"`);
    }
    names.add(ind.name);
  });
  
  // Validate each individual (a "SansEnfant" mark is not a person: no name, no sex)
  data.individuals.forEach((individual, index) => {
    if (isNoChildren(individual)) return;
    const individualErrors = validateIndividual(individual, data.individuals);
    individualErrors.forEach(error => {
      errors.push(`Individual "${individual.name}" (${index + 1}): ${error}`);
    });
  });
  
  return errors;
};

// ==========================================
// 2. PARSING & FORMATTING UTILITIES (ROBUST)
// ==========================================

// Helper to safely parse JSON without crashing
const tryParseJSON = (jsonString) => {
    try {
        const o = JSON.parse(jsonString);
        if (o && typeof o === "object") {
            return o;
        }
    } catch (e) { }
    return false;
};

const parsePedigreeString = (content) => {
  if (!content) return null;
  const lines = content.trim().split(/\r?\n/);
  if (lines.length < 2) return null;

  // 1. LOCATE HEADER ROW (Dynamic Search)
  let headers = [];
  let startIndex = 0;

  for (let i = 0; i < Math.min(lines.length, 20); i++) {
      const line = lines[i].trim();
      // Skip comments unless it looks like a FamID line
      if (line.startsWith("##") && !line.toUpperCase().includes("FAMID") && !line.toUpperCase().includes("INDIVID")) continue; 
      
      // Clean header line (remove leading #)
      const cleanLine = line.replace(/^#+/, '');
      const cols = cleanLine.split(/\t/).map(h => h.trim());
      
      // Robust check for essential columns
      if (cols.some(c => c.toUpperCase() === 'FAMID' || c.toUpperCase() === 'INDIVID' || c.toUpperCase() === 'TARGET')) {
          headers = cols;
          startIndex = i + 1;
          break;
      }
  }

  if (headers.length === 0) {
      console.error("Parse Error: Could not find valid header row.");
      return null;
  }

  // Helper to get value by column name (Case Insensitive)
  const getVal = (row, colName) => {
      const idx = headers.findIndex(h => h.toUpperCase() === colName.toUpperCase());
      return idx !== -1 ? row[idx] : null;
  };

  const individuals = [];
  let familyId = "IMPORTED";

  // 2. PARSE INDIVIDUALS directly to GitHub format
  for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      
      const columns = line.split(/\t/);
      if (columns.length < 3) continue;

      const fileId = getVal(columns, "IndivID");
      if (!fileId) continue;

      if (familyId === "IMPORTED") {
          const fId = getVal(columns, "FamID");
          if (fId) familyId = fId;
      }

      // --- FIXED CONDITION PARSING ---
      const conditions = [];
      
      // We iterate through all headers to see if any match our known disease codes
      headers.forEach((headerName, colIndex) => {
          const internalCode = DISEASE_MAP[headerName.toLowerCase()];
          if (internalCode) {
              const val = getVal(columns, headerName);
              const ageVal = parseInt(val);
              
              // If the value is a valid age > 0, it counts as a diagnosis
              if (val && !isNaN(ageVal) && ageVal > 0) {
                  // REVERSE_DISEASE_MAP gives the disease (an object): its name is the condition's name
                  const disease = REVERSE_DISEASE_MAP[internalCode];
                  conditions.push({
                      name: (disease && disease.name) || internalCode,
                      age: ageVal
                  });
              }
          }
      });

      // Get parent references directly
      const fatherId = getVal(columns, "FathID");
      const motherId = getVal(columns, "MothID");
      
      // Construct Individual in GitHub format
      const individual = {
          name: fileId,                           // Use file ID as name (GitHub format)
          display_name: getVal(columns, "Name") || `ID ${fileId}`,
          sex: getVal(columns, "Sex") || 'F',
          top_level: (!fatherId || fatherId === '0') && (!motherId || motherId === '0'),
          proband: getVal(columns, "Target") === "1",
          status: getVal(columns, "Dead") === "1" ? 1 : 0,
          age: getVal(columns, "Age") === "0" ? undefined : (getVal(columns, "Age") || undefined),
          yob: getVal(columns, "Yob") === "0" ? undefined : (getVal(columns, "Yob") || undefined),
          conditions: conditions,
          // Direct parent references (GitHub format)
          father: (fatherId && fatherId !== '0') ? fatherId : undefined,
          mother: (motherId && motherId !== '0') ? motherId : undefined,
          
          // Bennett standard indicators
          mztwin: getVal(columns, "MZtwin") && getVal(columns, "MZtwin") !== '0' ? getVal(columns, "MZtwin") : undefined,
          dztwin: getVal(columns, "DZtwin") && getVal(columns, "DZtwin") !== '0' ? getVal(columns, "DZtwin") : undefined,
          carrier: false,  // Could be parsed from additional columns if needed
          pregnant: false,
          terminated: false,
          divorced: false,
          noparents: false
      };

      individuals.push(individual);
  }

  // Return GitHub format (no relationships array)
  const result = { 
      individuals: individuals
  };
  
  // Validate against pedigree-mcp standard
  const validationErrors = validatePedigreeData(result);
  if (validationErrors.length > 0) {
    console.warn('⚠️ Pedigree validation warnings:', validationErrors);
  }
  
  return result;
};

// GeneTree's table (src/utils/geneTreeFormat.js): diseases 1 to 3 and the Option column
const generateGeneTreeJSON = (data) => toGeneTreeRows(data);

const parseGeneTreeJSON = (content) => {
  const result = parseGeneTreeRows(JSON.parse(content));

  // Validate against pedigree-mcp standard
  const validationErrors = validatePedigreeData(result);
  if (validationErrors.length > 0) {
    console.warn('⚠️ GeneTree JSON validation warnings:', validationErrors);
  }

  return result;
};

// Options of the layout from the settings. duplicatePeople (on by default, also for settings saved before
// it existed): a person may be drawn twice to avoid a crossing (Bennett).
const layoutOptions = (settings) => ({
  symbol_size: settings.nodeSpacing,
  sortByBirthOrder: settings.sortByBirthOrder,
  duplicate: settings.duplicatePeople !== false,
});

const generatePedigreeString = (data) => {
    const twinGroupMap = new Map();
    let twinCounter = 1;
    
    // Build twin group mapping from GitHub format
    data.individuals.forEach(ind => {
        if (ind.mztwin && ind.mztwin !== '0') {
            if (!twinGroupMap.has(ind.mztwin)) {
                twinGroupMap.set(ind.mztwin, twinCounter++);
            }
        }
    });

    // Updated Header for BOADICEA v4.0 
    const header = [
        "FamID", "Name", "Target", "IndivID", "FathID", "MothID", "Sex", 
        "MZTwin", "Dead", "Age", "Yob", 
        "1stBrCa", "2ndBrCa", "OvCa", "ProCa", "PanCa", "Ashkn",
        "BRCA1t", "BRCA1r", "BRCA2t", "BRCA2r", "PALB2t", "PALB2r", 
        "ATMt", "ATMr", "CHEK2t", "CHEK2r", "ER", "PR", "HER2", "CK14", "CK56"
    ];
    
    // ids of at most 7 characters, FamID alphanumeric (13), names of at most 8 characters, no spaces
    const ids = exportIdMap(data.individuals);
    const idOf = (name) => (name ? ids.get(name) || 0 : 0);
    const famId = famIdField(data.familyId);

    // Format 4.0 indicator line 
    const rows = [
        "BOADICEA import pedigree file format 4.0",
        header.join('\t')
    ];

    data.individuals.forEach(ind => {
        let twinVal = 0;
        
        if (ind.mztwin && ind.mztwin !== '0') {
            twinVal = twinGroupMap.get(ind.mztwin);
        }

        // Map internal codes to BOADICEA v4 columns 
        const cols = { BC1: 0, BC2: 0, OC: 0, PRO: 0, PAN: 0 };
        if (ind.conditions) {
            ind.conditions.forEach(c => {
                const code = DISEASE_MAP[c.name.toLowerCase()];
                if (code && cols.hasOwnProperty(code)) {
                    cols[code] = c.age || ind.age || 0; 
                }
            });
        }

        const row = [
            famId,
            nameField(ind.display_name || ind.name, 8),
            ind.proband ? 1 : 0,
            idOf(ind.name),
            idOf(ind.father),
            idOf(ind.mother),
            ind.sex,
            twinVal,
            ind.status === 1 ? 1 : 0,
            ind.age || 0,
            ind.yob || 0,
            // Conditions 
            cols.BC1, cols.BC2, cols.OC, cols.PRO, cols.PAN, 
            0, // Ashkn
            // Genetic Testing & Pathology (Default to 0) 
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        ];
        rows.push(row.join('\t'));
    });

    return rows.join('\n');
};



// ==========================================
// 4. INITIAL DATA SETUP
// ==========================================

const getInitialPedigreeData = () => ({
  // GitHub Structure - Direct format (no transformation needed)
  individuals: [
    {
      name: "p1",                              // Unique ID (max 7 chars)
      display_name: tStatic('default.father'), // Human-readable name (max 13 chars)
      sex: "M",                                // Male, Female, Unknown
      top_level: true,                         // Founding individual (no parents)
      proband: false,                          // Index case
      status: 0                                // 0 = alive, 1 = deceased
    },
    {
      name: "p2",
      display_name: tStatic('default.mother'),
      sex: "F",
      top_level: true,
      proband: false,
      status: 0
    },
    {
      name: "p3",
      display_name: tStatic('default.index'),
      sex: "F",
      top_level: false,              // Has parents
      proband: true,                 // Index case
      mother: "p2",                  // Mother's name (must exist)
      father: "p1",                  // Father's name (must exist)
      status: 0
    }
  ]
});

const validatePedigree = (data) => {
  const errors = [];
  const { individuals } = data;
  const individualMap = new Map(individuals.map(n => [n.name, n]));

  individuals.forEach(child => {
    // 1. Check Parent-Child Age Gaps using direct parent references
    if (child.father || child.mother) {
      const father = child.father ? individualMap.get(child.father) : null;
      const mother = child.mother ? individualMap.get(child.mother) : null;
      
      // Check father age gap
      if (father && father.yob && child.yob) {
        const ageDiff = parseInt(child.yob) - parseInt(father.yob);
        if (ageDiff <= 0) {
          errors.push(`Impossible Age: ${child.display_name || child.name} (b.${child.yob}) is older/same age as father ${father.display_name || father.name} (b.${father.yob})`);
        } else if (ageDiff < 10) {
          errors.push(`Unlikely Age: ${child.display_name || child.name} born when father ${father.display_name || father.name} was ${ageDiff}y old`);
        }
      }
      
      // Check mother age gap
      if (mother && mother.yob && child.yob) {
        const ageDiff = parseInt(child.yob) - parseInt(mother.yob);
        if (ageDiff <= 0) {
          errors.push(`Impossible Age: ${child.display_name || child.name} (b.${child.yob}) is older/same age as mother ${mother.display_name || mother.name} (b.${mother.yob})`);
        } else if (ageDiff < 10) {
          errors.push(`Unlikely Age: ${child.display_name || child.name} born when mother ${mother.display_name || mother.name} was ${ageDiff}y old`);
        }
      }
    }
  });

  return errors;
};

// Custom hook for managing setTimeout cleanup
const useTimeout = () => {
  const timeoutRefs = useRef([]);
  
  const setTimeoutWithCleanup = (callback, delay) => {
    const timeoutId = setTimeout(() => {
      // Remove from refs when executed
      timeoutRefs.current = timeoutRefs.current.filter(id => id !== timeoutId);
      callback();
    }, delay);
    
    timeoutRefs.current.push(timeoutId);
    return timeoutId;
  };
  
  useEffect(() => {
    return () => {
      // Cleanup all timeouts on unmount
      timeoutRefs.current.forEach(clearTimeout);
      timeoutRefs.current = [];
    };
  }, []);
  
  return { setTimeout: setTimeoutWithCleanup };
};

export default function GenoTreeApp({ onBack }) {
  const { t, lang } = useLanguage();

  // Core State
  const [data, setData] = useState(getInitialPedigreeData());
  const [history, setHistory] = useState([getInitialPedigreeData()]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [nodes, setNodes] = useState([]);
  const [selectedNodeIds, setSelectedNodeIds] = useState(new Set());
  const [selectionRect, setSelectionRect] = useState(null);
  const selectionStartRef = useRef(null);
  const [transform, setTransform] = useState({ k: 1, x: 0, y: 0 });
  const [refreshKey, setRefreshKey] = useState(0);
  const [validationErrors, setValidationErrors] = useState([]);
  const [showErrors, setShowErrors] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showClinicalNotes, setShowClinicalNotes] = useState(false);
  const [showFreeText, setShowFreeText] = useState(false);
  const [showBiometricTool, setShowBiometricTool] = useState(false);
  const [biometricInitialNode, setBiometricInitialNode] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [phenoReady, setPhenoReady] = useState(false);
  const [phenoFailed, setPhenoFailed] = useState(false);
  const [showHpoPicker, setShowHpoPicker] = useState(false);
  const [hpoPickerTargetId, setHpoPickerTargetId] = useState(null);
  const [showCanRiskModal, setShowCanRiskModal] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [activePedigreeId, setActivePedigreeId] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [canRiskNode, setCanRiskNode] = useState(null);
  const [customCounts, setCustomCounts] = useState({
    bros: 0, siss: 0, sons: 0, daus: 0,
    mBros: 0, mSiss: 0, fBros: 0, fSiss: 0
  });
  const [legendPos, setLegendPos] = useState({ x: 20, y: 80 });
  const [showMergeModal, setShowMergeModal] = useState(false);
  const [conditionLabelPositions, setConditionLabelPositions] = useState({});
  const [commentPositions, setCommentPositions] = useState({});
  const [settings, setSettings] = useState({ showGenerationNumbers: false, nodeSpacing: 36, duplicatePeople: true, conditionMode: 'oncological', hideNames: false, showClinicalTab: true, showCanriskTab: true, showNeurodevTab: true });

  // Refs
  const svgRef = useRef(null);
  const fileInputRef = useRef(null);
  const zoomBehaviorRef = useRef(null);
  const pendingAutoSelectRef = useRef(null);
  const selectedNodeRef = useRef(null);
  const dmForceTabRef = useRef('personal');
  // Refs for keyboard navigation (avoid stale closures in handleKeyDown)
  const dataRef = useRef(data);
  const nodesRef = useRef(nodes);
  const selectedNodeIdsRef = useRef(selectedNodeIds);
  useEffect(() => { dataRef.current = data; }, [data]);
  useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  useEffect(() => { selectedNodeIdsRef.current = selectedNodeIds; }, [selectedNodeIds]);
  const pushToHistoryRef = useRef(null);
  useEffect(() => { pushToHistoryRef.current = pushToHistory; });

  // Use timeout hook for safe setTimeout management
  const { setTimeout: safeSetTimeout } = useTimeout();

  // Generate unique IDs that won't collide with existing individuals (even after deletions)
  const getNextId = (individuals, count = 1) => {
    const maxNum = individuals.reduce((max, ind) => {
      const match = ind.name.match(/^p(\d+)$/);
      return match ? Math.max(max, parseInt(match[1])) : max;
    }, 0);
    if (count === 1) return `p${maxNum + 1}`;
    return Array.from({ length: count }, (_, i) => `p${maxNum + 1 + i}`);
  };

  // Handle SVG ref callback from PedigreeCanvas
  const handleSvgRef = (svgElement) => {
    svgRef.current = svgElement;
  };

  // NOTE: MCP Renderer is now managed entirely by BennettRenderer component
  // No need for duplicate sync in App.jsx

  // --- HPO DATA LOADER ---
  useEffect(() => {
    if (settings.conditionMode !== 'hpo' && !showHpoPicker) return;
    loadPhenotypeCatalog().then(() => { setPhenoReady(true); setPhenoFailed(false); },
      (e) => { console.error('Failed to load the phenotype catalogue', e); setPhenoFailed(true); });
  }, [settings.conditionMode, showHpoPicker]);

  const handleOpenHpoPicker = useCallback((individualId) => {
    setHpoPickerTargetId(individualId);
    setShowHpoPicker(true);
  }, []);

  const handleOpenCanRisk = useCallback(() => {
    setCanRiskNode(selectedNodeRef.current);
    setSelectedNodeIds(new Set());
    setShowCanRiskModal(true);
  }, []);
  const handleSaveCanRisk = useCallback((nodeName, canriskObj) => {
    updateNodeData(nodeName, 'canrisk', canriskObj);
    dmForceTabRef.current = 'canrisk';
    setSelectedNodeIds(new Set([nodeName]));
    setShowCanRiskModal(false);
    setCanRiskNode(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSavePhenotype = (id, phenotype) => {
    const empty = !phenotype.diseases.length && !phenotype.hpo.length;
    pushToHistory({ ...data, individuals: data.individuals.map(ind => ind.name !== id ? ind : {
      ...ind, phenotype: empty ? undefined : phenotype, conditions: syncConditionsWithPhenotype(phenotype, ind, lang),
      // every sign present in the table: those not pinned in the comment, "Scoliose (HPO)"
      comment: PhenotypeEngine.commentWithHpo(ind.comment, phenotype, lang, PhenotypeEngine.ensurePhenotype(ind.phenotype)) || undefined,
    }) });
  };

  // --- HELPER FUNCTIONS ---
  const getGraphCoords = (clientX, clientY) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const x = (clientX - rect.left - transform.x) / transform.k;
    const y = (clientY - rect.top - transform.y) / transform.k;
    return { x, y };
  };

  const getPartners = (id) => {
    if(!data.individuals) return [];
    
    // Find partners by looking for individuals who share children with this person
    const partners = new Set();
    const individualMap = new Map(data.individuals.map(n => [n.name, n]));
    
    data.individuals.forEach(child => {
      // If this child has both parents and one is the target person
      if (child.father && child.mother) {
        if (child.father === id) {
          partners.add(child.mother);
        } else if (child.mother === id) {
          partners.add(child.father);
        }
      }
    });
    
    return Array.from(partners).filter(Boolean);
  };

  const getChildrenOf = (id, individuals) => {
    if (!individuals) return [];
    return individuals.filter(ind => ind.father === id || ind.mother === id);
  };

  const getSiblingsOrdered = (id, individuals, nodePositions) => {
    const ind = individuals.find(n => n.name === id);
    if (!ind || (!ind.father && !ind.mother)) return [];
    const siblings = individuals.filter(n =>
      n.name !== id &&
      ((ind.father && n.father === ind.father) || (ind.mother && n.mother === ind.mother))
    );
    // Order by x-position in the layout
    const posMap = new Map(nodePositions.map(n => [n.id, n.x]));
    const selfX = posMap.get(id) ?? 0;
    siblings.sort((a, b) => (posMap.get(a.name) ?? 0) - (posMap.get(b.name) ?? 0));
    return { siblings, selfX, posMap };
  };

  // --- EVENT HANDLERS ---
  const handleNodeClick = (id, event) => {
    dmForceTabRef.current = 'personal';
    if (!event) {
      event = { 
        defaultPrevented: false, 
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        stopPropagation: () => {},
        preventDefault: () => {}
      };
    }
    
    if (event.defaultPrevented) return; 
    
    const newSelection = new Set(event.shiftKey ? selectedNodeIds : []);
    
    if (newSelection.has(id)) {
      newSelection.delete(id);
    } else {
      newSelection.add(id);
    }
    
    setSelectedNodeIds(newSelection);
  };

  const handleNodeDrag = useCallback((id, x, y, dx, dy) => {
    const currentSelection = selectedNodeIdsRef.current;
    setNodes(prevNodes => prevNodes.map(node => {
      if (currentSelection.has(id) && currentSelection.has(node.id)) {
        return {
          ...node,
          x: node.x + (dx || 0),
          y: node.y + (dy || 0)
        };
      }
      if (!currentSelection.has(id) && node.id === id) {
        return { ...node, x, y };
      }
      return node;
    }));
  }, []);

  // End of a drag (dx, dy: the whole move): added to the offsets of the people moved, as one history
  // step. The people moved are the selection when the dragged person is in it, else that person alone.
  const handleNodeDragEnd = useCallback((id, dx, dy) => {
    if (!isFinite(dx) || !isFinite(dy) || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return;   // a click
    const sel = selectedNodeIdsRef.current;
    const moved = sel.has(id) ? Array.from(sel) : [id];
    const current = dataRef.current;
    const moves = { ...(current._positions || {}) };
    moved.forEach(m => {
      const o = moves[m] || { dx: 0, dy: 0 };
      const n = { dx: Math.round(o.dx + dx), dy: Math.round(o.dy + dy) };
      if (n.dx === 0 && n.dy === 0) delete moves[m]; else moves[m] = n;
    });
    pushToHistoryRef.current({ ...current, _positions: moves });
  }, []);

  const handleGridMouseDown = (e) => {
    if (e.shiftKey) {
      e.preventDefault();
      const coords = getGraphCoords(e.clientX, e.clientY);
      selectionStartRef.current = coords;
      setSelectionRect({ x: coords.x, y: coords.y, width: 0, height: 0 });
    } 
  };

  const handleBackgroundClick = (e) => {
    if (e.shiftKey || e.defaultPrevented) return;
    if (selectedNodeIds.size > 0) {
      setSelectedNodeIds(new Set());
    }
  };

  const handleGridMouseMove = (e) => {
    if (!selectionStartRef.current) return;
    
    const current = getGraphCoords(e.clientX, e.clientY);
    const start = selectionStartRef.current;
    
    const x = Math.min(start.x, current.x);
    const y = Math.min(start.y, current.y);
    const width = Math.abs(current.x - start.x);
    const height = Math.abs(current.y - start.y);
    
    setSelectionRect({ x, y, width, height });
  };

  const handleGridMouseUp = (e) => {
    if (selectionStartRef.current && selectionRect) {
      const { x, y, width, height } = selectionRect;
      const newSelected = new Set(selectedNodeIds);

      nodes.forEach(n => {
        if (n.x >= x && n.x <= x + width && n.y >= y && n.y <= y + height) {
          newSelected.add(n.id);
        }
      });

      setSelectedNodeIds(newSelected);
    }
    selectionStartRef.current = null;
    setSelectionRect(null);
  };

  // Keep a ref to the latest handleGridMouseUp to avoid stale closures
  const handleGridMouseUpRef = useRef(handleGridMouseUp);
  useEffect(() => { handleGridMouseUpRef.current = handleGridMouseUp; });

  // Add global mouseup listener to handle mouse release outside SVG
  useEffect(() => {
    const handleGlobalMouseUp = (e) => {
      if (selectionStartRef.current) {
        handleGridMouseUpRef.current(e);
      }
    };

    document.addEventListener('mouseup', handleGlobalMouseUp);
    return () => document.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  const deleteSelectedNodes = () => {
    if (selectedNodeIds.size === 0) return;
    
    const idsToDelete = Array.from(selectedNodeIds);
    
    // Remove selected individuals and update parent references
    let newInds = data.individuals.filter(n => !selectedNodeIds.has(n.name));
    
    // Remove references to deleted individuals from parent fields
    newInds = newInds.map(ind => ({
      ...ind,
      father: (ind.father && selectedNodeIds.has(ind.father)) ? undefined : ind.father,
      mother: (ind.mother && selectedNodeIds.has(ind.mother)) ? undefined : ind.mother
    }));

    pushToHistory({ individuals: newInds });
    setSelectedNodeIds(new Set());
  };

  const mergeIndividuals = (keepId, removeId, fieldResolutions) => {
    // Helper: check if personA has personB as ancestor (after merge)
    const hasAncestor = (startId, targetId, inds, visited = new Set()) => {
      if (!startId || visited.has(startId)) return false;
      if (startId === targetId) return true;
      visited.add(startId);
      const ind = inds.find(n => n.name === startId);
      if (!ind) return false;
      const f = ind.father === removeId ? keepId : ind.father;
      const m = ind.mother === removeId ? keepId : ind.mother;
      return hasAncestor(f, targetId, inds, visited) || hasAncestor(m, targetId, inds, visited);
    };

    let newInds = data.individuals.map(ind => {
      // Replace all references to removeId with keepId
      let updated = { ...ind };
      if (updated.father === removeId) updated.father = keepId;
      if (updated.mother === removeId) updated.mother = keepId;

      // If this is the keepId individual, merge in data from removeId
      if (updated.name === keepId) {
        const removeInd = data.individuals.find(n => n.name === removeId);
        if (removeInd) {
          // Merge non-null fields from removeInd where keepInd is empty
          for (const [key, val] of Object.entries(removeInd)) {
            if (['name', 'father', 'mother', 'top_level'].includes(key)) continue;
            // If there's a resolution for this field, use it
            if (fieldResolutions[key] !== undefined) {
              updated[key] = fieldResolutions[key];
            } else if (updated[key] === undefined || updated[key] === null || updated[key] === '') {
              updated[key] = val;
            }
          }
          // Merge conditions arrays
          if (removeInd.conditions?.length) {
            const existingNames = new Set((updated.conditions || []).map(c => c.name));
            const newConditions = removeInd.conditions.filter(c => !existingNames.has(c.name));
            updated.conditions = [...(updated.conditions || []), ...newConditions];
          }
          // Merge gene tests
          if (removeInd.gene_tests?.length) {
            const existingGenes = new Set((updated.gene_tests || []).map(g => g.gene));
            const newTests = removeInd.gene_tests.filter(g => !existingGenes.has(g.gene));
            updated.gene_tests = [...(updated.gene_tests || []), ...newTests];
          }
          // Merge neurodev
          if (removeInd.neurodev && !updated.neurodev) {
            updated.neurodev = removeInd.neurodev;
          }
          // Merge canrisk
          if (removeInd.canrisk && !updated.canrisk) {
            updated.canrisk = removeInd.canrisk;
          }
          // Update top_level: keep is top_level only if both father and mother are empty
          updated.top_level = !updated.father && !updated.mother;
        }
      }

      return updated;
    });

    // Remove the removeId individual
    newInds = newInds.filter(ind => ind.name !== removeId);

    // Auto-detect consanguinity: mark children whose parents share a common ancestor
    for (const ind of newInds) {
      if (ind.father && ind.mother) {
        // Check if father and mother share a common ancestor
        const fatherAncestors = new Set();
        const collectAncestors = (id, set, inds, visited = new Set()) => {
          if (!id || visited.has(id)) return;
          visited.add(id);
          set.add(id);
          const person = inds.find(n => n.name === id);
          if (person) {
            collectAncestors(person.father, set, inds, visited);
            collectAncestors(person.mother, set, inds, visited);
          }
        };
        collectAncestors(ind.father, fatherAncestors, newInds);
        const motherAncestors = new Set();
        collectAncestors(ind.mother, motherAncestors, newInds);
        // Check intersection (excluding the parents themselves)
        fatherAncestors.delete(ind.father);
        motherAncestors.delete(ind.mother);
        const shared = [...fatherAncestors].some(a => motherAncestors.has(a));
        if (shared) {
          ind.consanguineous = true;
        }
      }
    }

    pushToHistory({ individuals: newInds });
    setSelectedNodeIds(new Set([keepId]));
    setShowMergeModal(false);
  };

useEffect(() => {
    calculateDirectGitHubLayout(data, setNodes, layoutOptions(settings));
  }, [data, settings.nodeSpacing, settings.sortByBirthOrder, settings.duplicatePeople]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-select chaining: after layout recalculates, select the pending new node
  useEffect(() => {
    const pendingId = pendingAutoSelectRef.current;
    if (!pendingId) return;
    if (nodes.some(n => n.id === pendingId)) {
      dmForceTabRef.current = 'personal';
      setSelectedNodeIds(new Set([pendingId]));
      pendingAutoSelectRef.current = null;
    }
  }, [nodes]);

  // --- UNIQUE DISEASES FOR LEGEND ---
  const uniqueDiseases = useMemo(() => {
      const map = new Map();
      if (data && data.individuals) {
          data.individuals.forEach(ind => {
              if(ind && ind.conditions && Array.isArray(ind.conditions)) {
                  ind.conditions.forEach(d => {
                      if (d && d.name) {
                          const key = d.name.toLowerCase().trim();
                          if (!map.has(key)) {
                              const diseaseColor = d.color || getDiseaseColor(d.name);
                              map.set(key, { name: d.name, color: diseaseColor });
                          }
                      }
                  });
              }
          });
      }
      return Array.from(map.values());
  }, [data]);


  const buildFamily = (type) => {
      const individuals = [];

      // Helper to create & add individual in GitHub format
      const addInd = (name, sex, gen, proband = false, mother = null, father = null) => {
          const id = `p${individuals.length + 1}`; // Generate short ID
          
          // Truncate display name to max 13 characters if needed
          let displayName = name;
          if (name.length > 13) {
              displayName = name.substring(0, 13);
          }
          
          const individual = {
              name: id,                    // Unique ID (max 7 chars)
              display_name: displayName,   // Human-readable name (max 13 chars)
              sex: sex,                    // Male, Female, Unknown
              top_level: !mother && !father, // Founding individual
              proband: proband,             // Index case
              mother: mother,               // Mother's name
              father: father,               // Father's name
              status: 0,                   // 0 = alive, 1 = deceased
              conditions: []               // FREE TEXT conditions
          };
          individuals.push(individual);
          return id;
      };

      // 1. Nuclear Base
      const fId = addInd(t('default.father'), "M", 2, false, null, null);
      const mId = addInd(t('default.mother'), "F", 2, false, null, null);
      const dId = addInd(t('default.index'), "F", 3, true, mId, fId); // Child has parents

      if (type === 'nuclear') {
          pushToHistory({ individuals }, { newFamily: true });
          setActivePedigreeId(null);
          setReadOnly(false);
          handleCloseCreateModal();
      }
      else if (type === 'first_degree' || type === 'custom') {
          // Add Grandparents (paternal)
          const pgfId = addInd(t('default.paternalGF'), "M", 1, false, null, null);
          const pgmId = addInd(t('default.paternalGM'), "F", 1, false, null, null);

          // Add Grandparents (maternal)
          const mgfId = addInd(t('default.maternalGF'), "M", 1, false, null, null);
          const mgmId = addInd(t('default.maternalGM'), "F", 1, false, null, null);
          
          // Update parents to have their own parents
          const fNode = individuals.find(ind => ind.name === fId);
          const mNode = individuals.find(ind => ind.name === mId);
          
          if (fNode) {
            fNode.mother = pgmId;
            fNode.father = pgfId;
            fNode.top_level = false;
          }
          
          if (mNode) {
            mNode.mother = mgmId;
            mNode.father = mgfId;
            mNode.top_level = false;
          }

          if (type === 'first_degree') {
              // Only index case, parents, and grandparents - no aunts/uncles/cousins
              // (grandparents already added above, parents already added above)
              // Nothing else to add for first_degree
          } else if (type === 'custom') {
              // Custom family based on counts
              const { bros, siss, sons, daus, mBros, mSiss, fBros, fSiss } = customCounts;
              
              // Add paternal siblings
              for (let i = 0; i < fBros; i++) {
                  addInd(`${t('default.patUncle')} ${i+1}`, "M", 2, false, pgmId, pgfId);
              }
              for (let i = 0; i < fSiss; i++) {
                  addInd(`${t('default.patAunt')} ${i+1}`, "F", 2, false, pgmId, pgfId);
              }

              // Add maternal siblings
              for (let i = 0; i < mBros; i++) {
                  addInd(`${t('default.matUncle')} ${i+1}`, "M", 2, false, mgmId, mgfId);
              }
              for (let i = 0; i < mSiss; i++) {
                  addInd(`${t('default.matAunt')} ${i+1}`, "F", 2, false, mgmId, mgfId);
              }

              // Add additional children to nuclear family (FIXED: proper parent references)
              for (let i = 0; i < bros; i++) {
                  addInd(`${t('default.brother')} ${i+1}`, "M", 3, false, mId, fId);
              }
              for (let i = 0; i < siss; i++) {
                  addInd(`${t('default.sister')} ${i+1}`, "F", 3, false, mId, fId);
              }
              // Add children to Index case (create single spouse for all children)
              let indexSpouseId = null;
              if (sons > 0 || daus > 0) {
                  // Create a single spouse for the Index case
                  indexSpouseId = addInd(t('default.spouse'), "M", 4, false, null, null);
              }

              for (let i = 0; i < sons; i++) {
                  // Create sons as children of Index case and spouse
                  addInd(`${t('default.son')} ${i+1}`, "M", 4, false, dId, indexSpouseId);
              }
              for (let i = 0; i < daus; i++) {
                  // Create daughters as children of Index case and spouse
                  addInd(`${t('default.daughter')} ${i+1}`, "F", 4, false, dId, indexSpouseId);
              }
          }
          
          pushToHistory({ individuals }, { newFamily: true });
          setActivePedigreeId(null);
          setReadOnly(false);
          handleCloseCreateModal();
      }

  };

  // Fit the family to the drawing area and put its centre in the middle of the part of the screen
  // left free by the toolbar (top) and the export buttons (bottom). Returns false when nothing is
  // drawn yet, so that the caller can try again once the layout is done.
  const centerView = (duration = 750) => {
      const svg = svgRef.current, zoom = zoomBehaviorRef.current;
      if (!svg || !zoom) return false;
      const group = svg.querySelector('#pedigree-root-group');
      const rect = svg.getBoundingClientRect();
      let bb = null;
      try { bb = group && group.getBBox(); } catch { /* not rendered yet */ }
      if (!bb || !bb.width || !bb.height || !rect.width || !rect.height) return false;

      // free area: below the toolbar and above the export buttons when they cover the drawing
      let top = 0, bottom = rect.height;
      document.querySelectorAll('[data-overlay="top"], [data-overlay="bottom"]').forEach(el => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return;
          if (el.dataset.overlay === 'top') top = Math.max(top, r.bottom - rect.top);
          else bottom = Math.min(bottom, r.top - rect.top);
      });
      if (bottom - top < rect.height / 3) { top = 0; bottom = rect.height; }   // odd layout: use it all

      const margin = 60;                                   // room for the names and the labels
      const w = rect.width - 2 * margin, h = bottom - top - 2 * margin;
      const k = Math.max(0.1, Math.min(1, w / bb.width, h / bb.height));   // never above 100 %
      const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      const target = d3.zoomIdentity.translate(rect.width / 2, (top + bottom) / 2).scale(k).translate(-cx, -cy);
      const sel = d3.select(svg);
      if (duration > 0) sel.transition().duration(duration).call(zoom.transform, target);
      else sel.call(zoom.transform, target);
      return true;
  };


  // At launch: centre the family as soon as it is drawn, with the drawing hidden until then, so that it
  // appears in its place instead of jumping there. Checked at each frame, for 3 s at most.
  const [viewReady, setViewReady] = useState(false);
  useEffect(() => {
    let frame = null;
    const started = performance.now();
    const checkAndCenter = () => {
      if (centerView(0) || performance.now() - started > 3000) { setViewReady(true); return; }
      frame = requestAnimationFrame(checkAndCenter);
    };
    frame = requestAnimationFrame(checkAndCenter);
    return () => cancelAnimationFrame(frame);
  }, []); // Empty dependency array means this runs only once

  // --- ACTIONS & HISTORY ---

  // newFamily: the data is another family (new tree, import, free text...), so the people moved by
  // hand in the previous one are forgotten; otherwise those moves are carried over to the new step
  // loading: the family was read from a file (or a new family): older pregnancy data is completed
  const pushToHistory = (newData, { newFamily = false, loading = false } = {}) => {
    if (!newFamily && !('_positions' in newData) && data && data._positions) {
      newData = { ...newData, _positions: data._positions };
    }
    // each condition outside the catalogues gets its colour now, saved with the family
    newData = assignDiseaseColors(newData);
    // the pregnancy is the foetus (foetus: true); the mother's pregnant flag is recomputed from it
    newData = syncPregnancies(newData, getNextId, { loading: newFamily || loading });
    // Validate against pedigree-mcp standard before pushing to history
    const validationErrors = validatePedigreeData(newData);
    if (validationErrors.length > 0) {
      console.warn('⚠️ Data validation warnings:', validationErrors);
      setValidationErrors(validationErrors);
      setShowErrors(true);
    } else {
      setValidationErrors([]);
      setShowErrors(false);
    }
    
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newData);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    setData(newData);
  };

  const undo = () => {
    if (historyIndex > 0) {
      const prev = historyIndex - 1;
      setHistoryIndex(prev);
      setData(history[prev]);
      if (selectedNodeIds.size === 1) {
        const selectedId = Array.from(selectedNodeIds)[0];
        if (!history[prev]?.individuals?.find(n => n.name === selectedId)) setSelectedNodeIds(new Set());
      }
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      const next = historyIndex + 1;
      setHistoryIndex(next);
      setData(history[next]);
    }
  };

const handleKeyDown = useCallback((e) => {
    // Undo/Redo
    if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    }
    // Delete Selection
    if (e.key === 'Delete' || e.key === 'Backspace') {
      // Only delete if not editing an input
      if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        deleteSelectedNodes();
      }
    }
    // Escape — clear selection
    if (e.key === 'Escape') {
      if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        setSelectedNodeIds(new Set());
      }
    }
    // Arrow key navigation (only when not in input and exactly 1 selected)
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
      const curIds = selectedNodeIdsRef.current;
      if (curIds.size !== 1) return;
      const curData = dataRef.current;
      const curNodes = nodesRef.current;
      if (!curData?.individuals) return;
      const selectedId = Array.from(curIds)[0];
      const ind = curData.individuals.find(n => n.name === selectedId);
      if (!ind) return;

      let targetId = null;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        // UP = father, Shift+UP = mother
        targetId = e.shiftKey ? ind.mother : ind.father;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const children = getChildrenOf(selectedId, curData.individuals);
        if (children.length === 0) return;
        if (e.shiftKey) {
          // Select all children
          setSelectedNodeIds(new Set(children.map(c => c.name)));
          return;
        }
        // Select first child by x-position
        const posMap = new Map(curNodes.map(n => [n.id, n.x]));
        children.sort((a, b) => (posMap.get(a.name) ?? 0) - (posMap.get(b.name) ?? 0));
        targetId = children[0].name;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const result = getSiblingsOrdered(selectedId, curData.individuals, curNodes);
        if (!result || result.siblings.length === 0) return;
        const { siblings, selfX, posMap } = result;
        if (e.key === 'ArrowLeft') {
          // Find closest sibling to the left
          const leftSiblings = siblings.filter(s => (posMap.get(s.name) ?? 0) < selfX);
          if (leftSiblings.length > 0) targetId = leftSiblings[leftSiblings.length - 1].name;
        } else {
          // Find closest sibling to the right
          const rightSiblings = siblings.filter(s => (posMap.get(s.name) ?? 0) > selfX);
          if (rightSiblings.length > 0) targetId = rightSiblings[0].name;
        }
      }

      if (targetId && curData.individuals.some(n => n.name === targetId)) {
        dmForceTabRef.current = 'personal';
        setSelectedNodeIds(new Set([targetId]));
      }
    }
  }, [historyIndex, history]); // Refs used for navigation state — no extra deps needed

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // --- NODE MANIPULATION ---

  const updateNodeData = (name, key, value) => {
    const newInds = data.individuals.map(ind => {
        if(ind.name !== name) {
          // Enforce single proband: clear proband on all others when setting proband=true
          if (key === 'proband' && value === true) return { ...ind, proband: false };
          return ind;
        }
        if (key === null && typeof value === 'object') return { ...ind, ...value }; // Bulk update
        if(key.includes('.')) { const [p, c] = key.split('.'); return { ...ind, [p]: { ...ind[p], [c]: value } }; }
        const updated = { ...ind, [key]: value };
        if (key === 'terminated' && value) updated.status = 1; // auto-deceased
        return updated;
    });
    pushToHistory({ ...data, individuals: newInds });
  };

  const handleDateChange = (name, field, value) => {
      const currentYear = new Date().getFullYear();
      const node = data.individuals?.find(n => n.name === name);
      if (!node) return;

      if (field === 'dob') {
          const year = value ? parseInt(value.substring(0, 4)) : null;
          const newInds = data.individuals.map(ind => {
              if (ind.name !== name) return ind;
              const updated = { ...ind, dob: value || null };
              if (year) {
                  updated.yob = year;
                  updated.age = currentYear - year;
              }
              return updated;
          });
          pushToHistory({ ...data, individuals: newInds });
          return;
      }

      if (field === 'yod') {
          // Setting YOD auto-marks deceased and derives age at death
          const parsed = value ? parseInt(value) : null;
          const newInds = data.individuals.map(ind => {
              if (ind.name !== name) return ind;
              const updated = { ...ind, yod: parsed };
              if (parsed) updated.status = 1; // auto-deceased
              if (parsed && ind.yob) updated.age = parsed - ind.yob; // age at death
              return updated;
          });
          pushToHistory({ ...data, individuals: newInds });
          return;
      }

      // Deceased: atomic cross-update for age at death ↔ yod, and yob → recompute age
      if (node.status === 1 && value) {
          const parsed = parseInt(value);
          if (field === 'age' && node.yob) {
              const newInds = data.individuals.map(ind =>
                  ind.name !== name ? ind : { ...ind, age: parsed, yod: node.yob + parsed }
              );
              pushToHistory({ ...data, individuals: newInds });
              return;
          }
          if (field === 'yob' && node.yod) {
              const newInds = data.individuals.map(ind =>
                  ind.name !== name ? ind : { ...ind, yob: parsed, age: node.yod - parsed }
              );
              pushToHistory({ ...data, individuals: newInds });
              return;
          }
      }

      if (node.status !== 1 && value) {
          if (field === 'yob') updateNodeData(name, 'age', currentYear - parseInt(value));
          if (field === 'age') updateNodeData(name, 'yob', currentYear - parseInt(value));
      }
      updateNodeData(name, field, value ? (isNaN(Number(value)) ? value : Number(value)) : null);
  };

  const toggleConsanguinity = (p1, p2) => {
      // Find children of both parents and mark them as from consanguineous relationship
      const newInds = data.individuals.map(ind => {
          if (ind.father === p1 && ind.mother === p2) {
              return { ...ind, consanguineous: !ind.consanguineous };
          }
          if (ind.father === p2 && ind.mother === p1) {
              return { ...ind, consanguineous: !ind.consanguineous };
          }
          return ind;
      });
      
      pushToHistory({ individuals: newInds });
  };

  const isPartnershipConsanguineous = (p1, p2) => {
      // Check if any children of this partnership are marked as consanguineous
      return data.individuals.some(ind => {
          const isChildOfPartnership = (ind.father === p1 && ind.mother === p2) || 
                                     (ind.father === p2 && ind.mother === p1);
          return isChildOfPartnership && ind.consanguineous;
      });
  };

  const toggleTwin = (id1, id2) => {
      const ind1 = data.individuals?.find(n => n.name === id1);
      const ind2 = data.individuals?.find(n => n.name === id2);
      if (!ind1 || !ind2) return;

      const group1 = ind1.mztwin;
      const group2 = ind2.mztwin;

      let newInds;
      if (group1 && group1 === group2) {
          // Already in same group → remove id1 from the group
          const groupMembers = data.individuals.filter(i => i.mztwin === group1);
          newInds = data.individuals.map(ind => {
              if (ind.name === id1) return { ...ind, mztwin: undefined, dztwin: undefined };
              // If only 2 in group, the remaining singleton should also be cleared
              if (groupMembers.length === 2 && ind.mztwin === group1) return { ...ind, mztwin: undefined };
              return ind;
          });
      } else {
          // Add both to a shared group: reuse existing group if present, else create new
          const targetGroup = group1 || group2 || generateId('tg').substring(0, 7);
          // If both had different groups, merge all members of the absorbed group
          const absorbedGroup = group1 && group2 && group1 !== group2 ? (targetGroup === group1 ? group2 : group1) : null;
          newInds = data.individuals.map(ind => {
              if (ind.name === id1 || ind.name === id2) return { ...ind, mztwin: targetGroup, dztwin: undefined };
              if (absorbedGroup && ind.mztwin === absorbedGroup) return { ...ind, mztwin: targetGroup };
              return ind;
          });
      }

      pushToHistory({ individuals: newInds });
  };

  const toggleDzTwin = (id1, id2) => {
      const ind1 = data.individuals?.find(n => n.name === id1);
      const ind2 = data.individuals?.find(n => n.name === id2);
      if (!ind1 || !ind2) return;

      const currentTwinGroup = ind1.dztwin || ind2.dztwin;
      let newTwinGroup;

      if (currentTwinGroup && ind1.dztwin === ind2.dztwin) {
          newTwinGroup = undefined;
      } else {
          newTwinGroup = generateId('tg').substring(0, 7);
      }

      const newInds = data.individuals.map(ind => {
          if (ind.name === id1 || ind.name === id2) {
              // Activating DZ clears MZ (mutually exclusive)
              return { ...ind, dztwin: newTwinGroup, mztwin: undefined };
          }
          return ind;
      });

      pushToHistory({ individuals: newInds });
  };

  const addDisease = (id, template) => {
    let newDisease;
    if (template) {
        newDisease = { name: template.name }; // pedigree-mcp structure: only name and optional age
    } else {
        newDisease = { name: 'New Condition' };
    }
    const newInds = data.individuals.map(ind => ind.name === id ? { ...ind, conditions: [...(ind.conditions||[]), newDisease] } : ind);
    pushToHistory({ ...data, individuals: newInds });
  };

  const removeDisease = (id, dId) => {
     const newInds = data.individuals.map(ind => ind.name === id ? { ...ind, conditions: ind.conditions.filter((_, index) => index !== dId) } : ind);
     pushToHistory({ ...data, individuals: newInds });
  };

  // --- STRUCTURE MODIFIERS (FIXED DELETE) ---

  const deleteNode = (id) => {
    if (nodes.length <= 1) return;
    
    // Check if node is a parent of any children
    const hasChildren = data.individuals.some(ind => ind.father === id || ind.mother === id);
  
    let newInds = data.individuals.filter(n => n.name !== id);
  
    if (hasChildren) {
      // If children exist, replace parent with placeholder '?'
      const placeholderId = getNextId(data.individuals);
      const oldNode = data.individuals?.find(n => n.name === id);
      if (!oldNode) return; // Add null check
      
      const placeholder = {
        name: placeholderId,
        display_name: "?",
        sex: "U", 
        top_level: false,
        proband: false,
        status: 0,
        conditions: []
      };
      
      newInds.push(placeholder);
      
      // Update children to reference placeholder instead of deleted parent
      newInds = newInds.map(ind => {
        if (ind.father === id) {
          return { ...ind, father: placeholderId };
        }
        if (ind.mother === id) {
          return { ...ind, mother: placeholderId };
        }
        return ind;
      });
    } else {
      // Standard delete - remove references to this individual from any parent fields
      newInds = newInds.map(ind => ({
        ...ind,
        father: ind.father === id ? undefined : ind.father,
        mother: ind.mother === id ? undefined : ind.mother
      }));
    }

    pushToHistory({ individuals: newInds });
    setSelectedNodeIds(new Set());
  };

  const addParents = (childId) => {
      // Check if child already has parents in GitHub format
      const child = data.individuals?.find(n => n.name === childId);
      if (!child) { alert(t('alert.childNotFound')); return; }

      if (child.mother || child.father) {
          alert(t('alert.alreadyHasParents'));
          return;
      }

      // Create parents in GitHub format
      const [fatherId, motherId] = getNextId(data.individuals, 2);

      const father = {
          name: fatherId,
          display_name: t('default.father'),
          sex: "M",
          top_level: true,
          proband: false,
          status: 0,
          conditions: []
      };

      const mother = {
          name: motherId,
          display_name: t('default.mother'),
          sex: "F",
          top_level: true,
          proband: false,
          status: 0,
          conditions: []
      };
      
      // Update child to have parents
      const updatedIndividuals = data.individuals.map(ind => {
          if (ind.name === childId) {
              return {
                  ...ind,
                  mother: motherId,
                  father: fatherId,
                  top_level: false
              };
          }
          return ind;
      });
      
      const newData = { 
          ...data, 
          individuals: [...updatedIndividuals, father, mother]
      };
      
      pushToHistory(newData);
      
      // Manually trigger layout recalculation with updated data
      safeSetTimeout(() => calculateDirectGitHubLayout(newData, setNodes, layoutOptions(settings)), 50);
      return fatherId;
  };

  const addPartner = (id) => {
      const node = data.individuals?.find(n => n.name === id);
      if (!node) return;

      const [spouseId, childId] = getNextId(data.individuals, 2);
      const spouse = {
          name: spouseId,
          display_name: "Partner",
          sex: node.sex === 'M' ? 'F' : 'M',
          top_level: true,
          proband: false,
          status: 0,
          conditions: []
      };
      const child = {
          name: childId,
          display_name: "Child",
          sex: 'M',
          top_level: false,
          proband: false,
          mother: node.sex === 'F' ? id : spouseId,
          father: node.sex === 'M' ? id : spouseId,
          status: 0,
          conditions: []
      };

      pushToHistory({
          ...data,
          individuals: [...data.individuals, spouse, child]
      });
      return spouseId;
  };

  const addRelative = (targetId, type, sex) => {
    const targetNode = data.individuals?.find(n => n.name === targetId);

    if (!targetNode) {
      alert(t('alert.cannotAddRelative'));
      return;
    }

    if (type === 'sibling') {
      // For GitHub structure, siblings share the same parents
      let individuals = data.individuals;
      let fatherId = targetNode.father;
      let motherId = targetNode.mother;

      if (!fatherId || !motherId) {
        // Auto-create parents before adding sibling
        [fatherId, motherId] = getNextId(individuals, 2);
        const father = {
          name: fatherId, display_name: t('default.father'), sex: "M",
          top_level: true, proband: false, status: 0, conditions: []
        };
        const mother = {
          name: motherId, display_name: t('default.mother'), sex: "F",
          top_level: true, proband: false, status: 0, conditions: []
        };
        individuals = individuals.map(ind =>
          ind.name === targetId
            ? { ...ind, father: fatherId, mother: motherId, top_level: false }
            : ind
        );
        individuals = [...individuals, father, mother];
      }

      // Create new sibling with same parents
      const siblingId = getNextId(individuals);
      const sameSexSiblings = individuals.filter(ind =>
        ind.name !== targetId && ind.father === fatherId && ind.mother === motherId && ind.sex === sex
      );
      const siblingNum = sameSexSiblings.length + 1;
      const siblingName = sex === 'M'
        ? `${t('default.brother')} ${siblingNum}`
        : sex === 'F' ? `${t('default.sister')} ${siblingNum}` : t('default.sibling');
      const sibling = {
        name: siblingId,
        display_name: siblingName,
        sex: sex,
        top_level: false,
        proband: false,
        mother: motherId,
        father: fatherId,
        status: 0,
        conditions: []
      };

      pushToHistory({
        ...data,
        individuals: [...individuals, sibling]
      });
      return siblingId;
    }
    else if (type === 'child') {
      // Add child to target individual
      if (!targetNode.sex || (targetNode.sex !== 'M' && targetNode.sex !== 'F')) {
        alert(t('alert.cannotAddChild'));
        return;
      }
      
      // Find existing partner or create new one
      const existingChildren = data.individuals.filter(ind =>
        (ind.mother === targetId) || (ind.father === targetId)
      );
      let partnerId = existingChildren.length > 0
        ? (targetNode.sex === 'M' ? existingChildren[0].mother : existingChildren[0].father)
        : null;
      
      const existingChildrenOfSameSex = data.individuals.filter(ind =>
        (ind.mother === targetId || ind.father === targetId) && ind.sex === sex
      );
      const childNum = existingChildrenOfSameSex.length + 1;
      const childName = sex === 'M'
        ? `${t('default.son')} ${childNum}`
        : sex === 'F' ? `${t('default.daughter')} ${childNum}` : t('default.sibling');

      if (existingChildren.length === 0) {
        // Create a partner for the target
        const [newPartnerId, childId] = getNextId(data.individuals, 2);
        partnerId = newPartnerId;
        const partner = {
          name: partnerId,
          display_name: t('default.partner'),
          sex: targetNode.sex === 'M' ? 'F' : 'M',
          top_level: true,
          proband: false,
          mother: null,
          father: null,
          status: 0,
          conditions: []
        };
        const child = {
          name: childId,
          display_name: childName,
          sex: sex,
          top_level: false,
          proband: false,
          mother: targetNode.sex === 'F' ? targetId : partnerId,
          father: targetNode.sex === 'M' ? targetId : partnerId,
          status: 0,
          conditions: []
        };

        pushToHistory({
          ...data,
          individuals: [...data.individuals, partner, child]
        });
        return childId;
      } else {
        // Add child to existing partnership
        const childId = getNextId(data.individuals);
        const child = {
          name: childId,
          display_name: childName,
          sex: sex,
          top_level: false,
          proband: false,
          mother: targetNode.sex === 'F' ? targetId : existingChildren[0].mother,
          father: targetNode.sex === 'M' ? targetId : existingChildren[0].father,
          status: 0,
          conditions: []
        };
        
        pushToHistory({
          ...data,
          individuals: [...data.individuals, child]
        });
        return childId;
      }
    }
  };

  const addFoetus = (targetId, pregnancyType, weeks) => {
    const targetNode = data.individuals?.find(n => n.name === targetId);
    if (!targetNode) return;

    const displayNames = {
      ongoing: 'foetus',
      FCS:     lang === 'fr' ? 'FCS'  : 'SAB',
      MFIU:    lang === 'fr' ? 'MFIU' : 'SB',
      IMG:     lang === 'fr' ? 'IMG'  : 'TOP',
      ectopic: lang === 'fr' ? 'GEU'  : 'ectopic',
    };

    const extraFields = { display_name: displayNames[pregnancyType] || '' };
    if (weeks) extraFields.pregnancy_weeks = Number(weeks);
    if (pregnancyType === 'ongoing') {
      // the pregnancy is the foetus (Bennett: "P" in its symbol); the mother's pregnant flag follows it
      extraFields.foetus = true;
    } else {
      extraFields.terminated = true;
      const typeMap = { FCS: 'SAB', MFIU: 'SB', IMG: 'TOP', ectopic: 'ectopic' };
      extraFields.terminated_type = typeMap[pregnancyType];
      if (pregnancyType === 'MFIU') extraFields.status = 1;   // a stillbirth: deceased (Bennett: struck through)
    }

    const existingChildren = data.individuals.filter(ind =>
      (targetNode.sex === 'F' ? ind.mother === targetId : ind.father === targetId)
    );

    // For ongoing pregnancies, also mark the mother as currently pregnant
    const motherUpdate = pregnancyType === 'ongoing'
      ? { pregnant: true, ...(weeks ? { pregnancy_weeks: Number(weeks) } : {}) }
      : null;

    if (existingChildren.length === 0) {
      const [partnerId, foetusId] = getNextId(data.individuals, 2);
      const isMotherThePartner = targetNode.sex === 'M';
      const partner = {
        name: partnerId,
        display_name: 'Partner',
        sex: targetNode.sex === 'M' ? 'F' : 'M',
        top_level: true,
        proband: false,
        mother: null,
        father: null,
        status: 0,
        conditions: [],
        ...(isMotherThePartner && motherUpdate ? motherUpdate : {})
      };
      const foetus = {
        name: foetusId,
        display_name: '',
        sex: 'U',
        top_level: false,
        proband: false,
        mother: targetNode.sex === 'F' ? targetId : partnerId,
        father: targetNode.sex === 'M' ? targetId : partnerId,
        status: 0,
        conditions: [],
        ...extraFields
      };
      const updatedIndividuals = (!isMotherThePartner && motherUpdate)
        ? data.individuals.map(ind => ind.name === targetId ? { ...ind, ...motherUpdate } : ind)
        : data.individuals;
      pushToHistory({ ...data, individuals: [...updatedIndividuals, partner, foetus] });
    } else {
      const motherId = targetNode.sex === 'F' ? targetId : existingChildren[0].mother;
      const foetusId = getNextId(data.individuals);
      const foetus = {
        name: foetusId,
        display_name: '',
        sex: 'U',
        top_level: false,
        proband: false,
        mother: targetNode.sex === 'F' ? targetId : existingChildren[0].mother,
        father: targetNode.sex === 'M' ? targetId : existingChildren[0].father,
        status: 0,
        conditions: [],
        ...extraFields
      };
      const updatedIndividuals = motherUpdate
        ? data.individuals.map(ind => ind.name === motherId ? { ...ind, ...motherUpdate } : ind)
        : data.individuals;
      pushToHistory({ ...data, individuals: [...updatedIndividuals, foetus] });
    }
  };

  // --- I/O HANDLERS ---
  // New tree: asks first, then is a step of the history (Undo brings the previous tree back)
  const handleReset = () => {
    if (!window.confirm(t('toolbar.newTreeConfirm'))) return;
    const fresh = getInitialPedigreeData();

    setSelectedNodeIds(new Set());
    pushToHistory(fresh, { newFamily: true });
    setActivePedigreeId(null);
    setReadOnly(false);
    // Center the view after reset
    safeSetTimeout(() => centerView(), 150);
  };

  // Helper to download a blob and revoke the Object URL to prevent memory leaks
  // What the exported files are named after: the family's id, or today's date when it has none
  // (the files were named "pedigree_undefined...")
  // the user's own date (toISOString gives UTC: the day before, after midnight in France)
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fileStem = () => {
    const id = data.familyId;
    const clean = (id === undefined || id === null) ? '' : String(id).trim().replace(/[\\/:*?"<>|]+/g, '-');
    return clean || today();
  };

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportFHIR = () => {
    const bundle = generateFHIR(withoutNoChildren(data));
    const json = JSON.stringify(bundle, null, 2);
    downloadBlob(new Blob([json], { type: "application/json" }), `pedigree_fhir_${fileStem()}.json`);
  };

  // Error boundary wrapper for async operations
const withErrorHandling = (asyncFn, errorMessage) => {
  return async (...args) => {
    try {
      return await asyncFn(...args);
    } catch (error) {
      console.error(errorMessage, error);
      alert(`${errorMessage}: ${error.message}`);
      return null;
    }
  };
};

const handleImportFHIR = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = withErrorHandling((event) => {
      const parsed = parseFHIR(event.target.result);
      if (parsed && parsed.individuals.length > 0) {
        setSelectedNodeIds(new Set());
        setTransform({ k: 0.8, x: 100, y: 50 });
        pushToHistory(parsed, { newFamily: true });
        safeSetTimeout(() => calculateDirectGitHubLayout(parsed, setNodes, layoutOptions(settings)), 50);
      } else {
        alert(t('alert.invalidFHIR'));
      }
    }, t('alert.errorParsingFHIR').replace('{{error}}', ''));
    reader.readAsText(file);
    e.target.value = null;
  };

  // the Import button's file field
  const handleImport = (e) => {
    const file = e.target.files[0];
    e.target.value = null;
    importFile(file);
  };

  // Reads a family from a file: JSON (GenoTree, GeneTree, FHIR bundle), CanRisk, BOADICEA, GEDCOM.
  // Used by the Import button and by a file dropped anywhere on the page.
  const importFile = (file) => {
    if (!file) return;

    const isGedcom = file.name.toLowerCase().endsWith('.ged');
    const isJson = file.name.toLowerCase().endsWith('.json');
    const reader = new FileReader();
    
    reader.onload = withErrorHandling((event) => {
      try {
        const content = event.target.result;
        const jsonData = tryParseJSON(content);
        let parsedData;
        
        if (isGedcom) {
          parsedData = parseGEDCOM(content);
        } else if (jsonData) {
          if (jsonData.resourceType === "Bundle") {
            parsedData = parseFHIR(content);
          } else if (Array.isArray(jsonData)) {
            parsedData = parseGeneTreeJSON(content);
          } else {
            parsedData = applySavedState(jsonData);
          }
        } else if (content.trimStart().startsWith('##CanRisk')) {
          parsedData = parseCanRiskFile(content);
        } else {
          parsedData = parsePedigreeString(content);
        }
        
        if (parsedData && parsedData.individuals && parsedData.individuals.length > 0) {
          setSelectedNodeIds(new Set());
          pushToHistory(parsedData, { newFamily: !('_positions' in parsedData), loading: true });
          setActivePedigreeId(null);
          setReadOnly(false);
          // Center the view after importing
          safeSetTimeout(() => centerView(), 150);
        } else {
          alert(t('alert.invalidPedigree'));
        }
      } catch (err) {
        console.error("Import Error:", err);
        alert(t('alert.errorParsingFile'));
      }
    }, "Error reading file");
    reader.readAsText(file);
  };
  const importFileRef = useRef(importFile);
  useEffect(() => { importFileRef.current = importFile; });

  // Opened from GeneTree's tool ("Ouvrir dans GenoTree"): the tree on screen there, read once
  // (src/utils/geneTreeHandoff.js), opened as a GeneTree file would be
  useEffect(() => {
    const rows = takeGeneTreeHandoff();
    if (!rows) return;
    try {
      const parsed = parseGeneTreeRows(rows);
      if (parsed && parsed.individuals && parsed.individuals.length > 0) {
        pushToHistoryRef.current(parsed, { newFamily: true, loading: true });
        safeSetTimeout(() => centerView(), 150);
      } else {
        alert(t('alert.invalidPedigree'));
      }
    } catch (err) {
      console.error('GeneTree handoff error:', err);
      alert(t('alert.errorParsingFile'));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A file dragged over the page (as in GeneTree's tool): an overlay says where it goes, and dropping it
  // anywhere opens it as the Import button does. Only drags that carry files are caught, so moving
  // people, labels and the legend still works; and a file dropped next to the overlay is not opened by
  // the browser in place of the page (which would lose the tree on screen).
  const [fileDragOver, setFileDragOver] = useState(false);
  useEffect(() => {
    const hasFiles = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onEnter = (e) => { if (!hasFiles(e)) return; e.preventDefault(); setFileDragOver(true); };
    const onOver = (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setFileDragOver(false);
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) importFileRef.current(file);
    };
    // leaving the window (relatedTarget null) or ending the drag: the overlay goes
    const onLeave = (e) => { if (!e.relatedTarget) setFileDragOver(false); };
    const onEnd = () => setFileDragOver(false);
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragend', onEnd);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragend', onEnd);
    };
  }, []);

  const handleExportText = (type) => {
    const exported = withoutNoChildren(data);   // "SansEnfant" marks are not people
    const txt = type === 'CANRISK' ? generateCanRiskFile(exported) : generatePedigreeString(exported);
    downloadBlob(new Blob([txt], {type:"text/plain"}), `pedigree_${type}_${fileStem()}.txt`);
  };

  // Pedigree data + view state (layout, settings) as one saveable object
  const buildSavedState = () => ({
    ...data,
    _layout: { legendPos, conditionLabelPositions, commentPositions },
    _settings: settings,
  });

  // Applies the view state carried by a saved object and returns the pedigree data without it
  const applySavedState = (saved) => {
    if (!saved || typeof saved !== 'object') return saved;
    const { _layout, _settings, ...pedigree } = saved;
    if (_layout && typeof _layout === 'object') {
      if (_layout.legendPos) setLegendPos(_layout.legendPos);
      setConditionLabelPositions(_layout.conditionLabelPositions || {});
      setCommentPositions(_layout.commentPositions || {});
    }
    if (_settings && typeof _settings === 'object') {
      setSettings(prev => ({ ...prev, ..._settings }));
    }
    return pedigree;
  };

  const handleExportJSON = () => {
    downloadBlob(new Blob([JSON.stringify(buildSavedState(),null,2)], {type:"application/json"}), `pedigree_${fileStem()}.json`);
  };

  const handleExportGEDCOM = () => {
    const content = generateGEDCOM(withoutNoChildren(data));
    downloadBlob(new Blob([content], { type: "text/plain" }), `pedigree_${fileStem()}.ged`);
  };

  // Image export (JPG/PNG): an A4 landscape page at 300 dpi. The legend of the conditions goes in a
  // corner of the page, beside or above the drawing, never on it; the drawing is fitted in the rest.
  const handleExportImage = (format = 'png') => {
    const svgElement = document.querySelector('.d3-pedigree-renderer svg') ||
                       document.querySelector('.pedigree-container svg');
    if (!svgElement) return;

    const PAGE_W = 3508, PAGE_H = 2480;      // A4 landscape, 300 dpi
    const MARGIN = 150;                      // about 1.3 cm
    const GAP = 80;                          // between the legend and the drawing
    const MAX_SCALE = 5;                     // a small family is not blown up (10 px text -> about 12 pt)

    // 1. Copy of the drawing, cleaned and with print fonts
    const clone = svgElement.cloneNode(true);
    clone.querySelectorAll('.selection-halo, rect[fill="url(#grid)"]').forEach(el => el.remove());
    clone.querySelectorAll('#pedigree-root-group > rect[stroke-dasharray]').forEach(el => el.remove());   // selection box
    clone.querySelectorAll('text').forEach(el => {
      el.style.fontFamily = "sans-serif";
      el.style.fontSize = '10px';
      // the conditions keep their spacing on screen (12 px): the line to the children is placed under it
      if (el.classList.contains('font-bold')) el.style.fontWeight = 'bold';
      if (el.classList.contains('fill-slate-700')) el.style.fill = '#334155';
      if (el.classList.contains('fill-slate-500')) el.style.fill = '#64748b';
    });
    const graphGroup = clone.querySelector('#pedigree-root-group');
    const legendEl = clone.querySelector('#legend-group');
    if (graphGroup) graphGroup.setAttribute('transform', '');
    if (legendEl) {
      legendEl.setAttribute('transform', '');
      const shadow = legendEl.querySelector('rect[filter]');
      if (shadow) shadow.removeAttribute('filter');            // flat on paper
    }

    // 2. Measure the copy as it will be printed (names, gene tests and condition labels included)
    clone.setAttribute('width', PAGE_W);
    clone.setAttribute('height', PAGE_H);
    clone.style.position = 'fixed';
    clone.style.left = '-100000px';
    clone.style.top = '0';
    document.body.appendChild(clone);
    let tree = null, legend = null;
    try {
      const b = graphGroup && graphGroup.getBBox();
      if (b && b.width > 0 && b.height > 0) tree = { x: b.x, y: b.y, w: b.width, h: b.height };
      if (legendEl) {
        // the legend's box as wide as its longest name
        const texts = Array.from(legendEl.querySelectorAll('text'));
        const right = texts.reduce((m, t) => {
          const tb = t.getBBox();
          const ctm = t.parentNode !== legendEl && t.parentNode.transform.baseVal.consolidate();
          return Math.max(m, tb.x + tb.width + (ctm ? ctm.matrix.e : 0));
        }, 0);
        const box = legendEl.querySelector('rect');
        if (box && right + 15 > parseFloat(box.getAttribute('width'))) box.setAttribute('width', Math.ceil(right + 15));
        const lb = legendEl.getBBox();
        if (lb.width > 0 && lb.height > 0) legend = { x: lb.x, y: lb.y, w: lb.width, h: lb.height };
      }
    } finally {
      document.body.removeChild(clone);
      clone.style.position = clone.style.left = clone.style.top = '';
    }
    if (!tree) tree = { x: 0, y: 0, w: 800, h: 600 };

    // 3. Layout: the legend in a column on the right or a band at the top, whichever leaves the
    //    drawing larger; legend and drawing at the same scale, so their text is the same size
    const W = PAGE_W - 2 * MARGIN, H = PAGE_H - 2 * MARGIN;
    let k, layout = 'none';
    if (!legend) {
      k = Math.min(W / tree.w, H / tree.h);
    } else {
      const kSide = Math.min((W - GAP) / (tree.w + legend.w), H / Math.max(tree.h, legend.h));
      const kTop = Math.min(W / Math.max(tree.w, legend.w), (H - GAP) / (tree.h + legend.h));
      layout = kSide >= kTop ? 'side' : 'top';
      k = Math.max(kSide, kTop);
    }
    k = Math.min(k, MAX_SCALE);
    // area left for the drawing, which is centred in it
    let area = { x: MARGIN, y: MARGIN, w: W, h: H };
    if (layout === 'side') area = { x: MARGIN, y: MARGIN, w: W - legend.w * k - GAP, h: H };
    if (layout === 'top') area = { x: MARGIN, y: MARGIN + legend.h * k + GAP, w: W, h: H - legend.h * k - GAP };
    const tx = area.x + (area.w - tree.w * k) / 2 - tree.x * k;
    const ty = area.y + (area.h - tree.h * k) / 2 - tree.y * k;
    if (graphGroup) graphGroup.setAttribute('transform', `translate(${tx},${ty}) scale(${k})`);
    if (legendEl && legend) {
      // top-right corner of the page
      const lx = PAGE_W - MARGIN - legend.w * k - legend.x * k;
      const ly = MARGIN - legend.y * k;
      legendEl.setAttribute('transform', `translate(${lx},${ly}) scale(${k})`);
    }
    clone.setAttribute('viewBox', `0 0 ${PAGE_W} ${PAGE_H}`);

    // 4. Canvas rendering
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const serializer = new XMLSerializer();
    const img = new Image();
    const url = URL.createObjectURL(new Blob([serializer.serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }));

    img.onload = () => {
      ctx.drawImage(img, 0, 0, PAGE_W, PAGE_H);
      const a = document.createElement("a");
      a.download = `pedigree_${fileStem()}.${format}`;
      a.href = canvas.toDataURL(format === 'jpg' ? "image/jpeg" : "image/png", 0.95);
      a.click();
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleExportGeneTree = () => {
    const geneTreeData = generateGeneTreeJSON(data);
    const jsonContent = JSON.stringify(geneTreeData, null, 2);
    downloadBlob(new Blob([jsonContent], { type: "application/json" }), `GeneTree_${fileStem() === today() ? '' : fileStem() + '_'}${today()}.json`);
  };

  const generateGEDCOM = (data) => {
    const intIdMap = new Map();
    data.individuals.forEach((ind, i) => intIdMap.set(ind.name, `I${i + 1}`));

    // Build families map from GitHub format (parent pairs to children)
    const families = new Map(); // parentPair -> Set of children
    
    data.individuals.forEach(child => {
        if (child.father && child.mother) {
            const parentPair = [child.father, child.mother].sort().join('-');
            if (!families.has(parentPair)) {
                families.set(parentPair, new Set());
            }
            families.get(parentPair).add(child.name);
        }
    });

    const rows = [
        "0 HEAD",
        "1 GEDC",
        "2 VERS 5.5.5",
        "2 FORM LINEAGE-LINKED",
        "3 VERS 5.5.5",
        "1 CHAR UTF-8",
        "1 SOUR GenoTree",
        "0 @U@ SUBM",
        "1 NAME gedcom.org"
    ];

    data.individuals.forEach((ind) => {
        const gedId = intIdMap.get(ind.name);
        rows.push(`0 @${gedId}@ INDI`);
        rows.push(`1 NAME ${ind.display_name || ind.name}`);
        rows.push(`1 SEX ${ind.sex}`);
        
        // Match reference: Omit BIRT/DATE if YOB is missing or "0" 
        if (ind.yob && ind.yob !== "0" && ind.yob !== 0) {
            rows.push("1 BIRT");
            rows.push(`2 DATE ${ind.yob}`);
        }
        
        if (ind.status === 1) rows.push("1 DEAT Y");

        // Add FAMC reference (child to family)
        if (ind.father && ind.mother) {
            const parentPair = [ind.father, ind.mother].sort().join('-');
            const famIdx = Array.from(families.keys()).indexOf(parentPair) + 1;
            if (famIdx > 0) {
                rows.push(`1 FAMC @F${famIdx}@`);
            }
        }

        // Add FAMS reference (spouse to family) - find families where this person is a parent
        families.forEach((children, parentPair, idx) => {
            if (parentPair.includes(ind.name)) {
                const famIdx = idx + 1;
                rows.push(`1 FAMS @F${famIdx}@`);
            }
        });
    });

    // Generate family records
    let famIdx = 1;
    families.forEach((children, parentPair) => {
        const [parent1, parent2] = parentPair.split('-');
        const father = data.individuals.find(x => x.name === parent1 && x.sex === 'M') || 
                     data.individuals.find(x => x.name === parent2 && x.sex === 'M');
        const mother = data.individuals.find(x => x.name === parent1 && x.sex === 'F') || 
                     data.individuals.find(x => x.name === parent2 && x.sex === 'F');

        rows.push(`0 @F${famIdx}@ FAM`);
        if (father) rows.push(`1 HUSB @${intIdMap.get(father.name)}@`);
        if (mother) rows.push(`1 WIFE @${intIdMap.get(mother.name)}@`);
        // CHIL tags omitted to match reference 
        famIdx++;
    });

    rows.push("0 TRLR");
    return rows.join('\n');
};

// ==========================================
// FHIR INTEROPERABILITY UTILITIES
// ==========================================

const generateFHIR = (data) => {
  const { individuals, familyId } = data;
  
  // 1. Identify Proband (Patient)
  const proband = individuals.find(i => i.proband);
  const probandId = proband ? proband.name : "unknown";

  // 2. Helper to find parents for a node using GitHub format
  const getParents = (childId) => {
    const child = individuals.find(i => i.name === childId);
    if (!child) return { father: null, mother: null };
    
    return {
      father: child.father,
      mother: child.mother
    };
  };

  const entries = individuals.map(ind => {
    const parents = getParents(ind.name);
    
    // Basic Attributes
    const resource = {
      resourceType: "FamilyMemberHistory",
      id: ind.name,
      status: "completed",
      patient: {
        reference: `Patient/${probandId}`,
        display: proband ? proband.display_name || proband.name : "Proband"
      },
      name: ind.display_name || ind.name,
      // Store exact sex
      sex: {
        coding: [{
          system: FHIR_SEX_SYSTEM,
          code: ind.sex === 'M' ? 'male' : ind.sex === 'F' ? 'female' : 'other',
          display: ind.sex === 'M' ? 'Male' : ind.sex === 'F' ? 'Female' : 'Other'
        }]
      },
      // Store exact topology using Extensions (Robust Round-tripping)
      extension: []
    };

    // Add Biological Father Reference
    if (parents.father) {
      resource.extension.push({
        url: `${EXT_PARENT_RELATIONSHIP}/father`,
        valueReference: { reference: `FamilyMemberHistory/${parents.father}` }
      });
    }
    // Add Biological Mother Reference
    if (parents.mother) {
      resource.extension.push({
        url: `${EXT_PARENT_RELATIONSHIP}/mother`,
        valueReference: { reference: `FamilyMemberHistory/${parents.mother}` }
      });
    }

    // Relationship to Proband (Simplified)
    // In a real medical app, you'd run a graph traversal here to determine "MTH" (Mother), "MGU" (Maternal Uncle), etc.
    // For now, we use a generic relative code unless it's the proband.
    const relCode = ind.proband ? "ONESELF" : "REL";
    resource.relationship = {
      coding: [{
        system: FHIR_RELATIONSHIP_SYSTEM,
        code: relCode,
        display: ind.proband ? "Self" : "Relative"
      }]
    };

    // Dates
    if (ind.yob) resource.bornDate = `${ind.yob}`;
    if (ind.status === 1) resource.deceasedBoolean = true;

    // Conditions
    if (ind.conditions && ind.conditions.length > 0) {
      resource.condition = ind.conditions.map(c => ({
        code: { text: c.name },
        onsetAge: { value: c.age || 0, unit: "a", system: "http://unitsofmeasure.org" }
      }));
    }

    return { resource };
  });

  return {
    resourceType: "Bundle",
    type: "collection",
    id: familyId,
    entry: entries
  };
};

const parseFHIR = (jsonContent) => {
  let bundle;
  try {
    bundle = JSON.parse(jsonContent);
  } catch (e) {
    console.error("Invalid JSON", e);
    return null;
  }

  if (bundle.resourceType !== "Bundle" || !bundle.entry) return null;

  const individualsMap = new Map();
  const parentLinks = []; 

  // --- PASS 1: EXTRACT INDIVIDUALS ---
  bundle.entry.forEach(entry => {
    const res = entry.resource;
    if (res.resourceType !== "FamilyMemberHistory") return;

    const id = res.id || generateId('n');
    const name = res.name || "Unknown";
    
    let sex = 'U';
    const sexCode = res.sex?.coding?.[0]?.code;
    if (sexCode === 'male') sex = 'M';
    else if (sexCode === 'female') sex = 'F';

    const yob = res.bornDate ? String(res.bornDate).substring(0, 4) : "";
    const deceased = res.deceasedBoolean === true;
    const isProband = res.relationship?.coding?.some(c => c.code === 'ONESELF');

    const conditions = (res.condition || []).map(c => {
      const cName = c.code?.text || "Condition";
      const cAge = c.onsetAge?.value || 0;
      const template = ONCOLOGICAL_DISEASES.find(t => t.name.toLowerCase() === cName.toLowerCase());
      return {
        name: cName,
        age: cAge,
        color: template?.color || '#000000'
      };
    });

    individualsMap.set(id, {
      name: id, display_name: name, sex, generation: 0, age: "", yob,
      top_level: true, status: deceased ? 1 : 0, proband: !!isProband,
      conditions
    });

    const extFather = res.extension?.find(e => e.url.endsWith('/father'))?.valueReference?.reference;
    const extMother = res.extension?.find(e => e.url.endsWith('/mother'))?.valueReference?.reference;
    
    if (extFather || extMother) {
      parentLinks.push({
        childId: id,
        fatherId: extFather ? extFather.replace('FamilyMemberHistory/', '') : null,
        motherId: extMother ? extMother.replace('FamilyMemberHistory/', '') : null
      });
    }
  });

  // --- PASS 2: ASSIGN PARENT REFERENCES DIRECTLY (GitHub format) ---
  parentLinks.forEach(link => {
    const child = individualsMap.get(link.childId);
    if (!child) return;
    
    // Assign parent references directly in GitHub format
    if (link.fatherId && individualsMap.has(link.fatherId)) {
      child.father = link.fatherId;
    }
    if (link.motherId && individualsMap.has(link.motherId)) {
      child.mother = link.motherId;
    }
    
    // Update top_level status
    child.top_level = !child.father && !child.mother;
  });

  // Convert to array and calculate generations
  const allInds = Array.from(individualsMap.values());
  
  // --- PASS 3: CALCULATE GENERATIONS ---
  const genCache = {};
  const getGen = (nodeId) => {
    if (genCache[nodeId]) return genCache[nodeId];
    
    const node = individualsMap.get(nodeId);
    if (!node || (!node.father && !node.mother)) {
      genCache[nodeId] = 1;
      return 1;
    }
    
    const fatherGen = node.father ? getGen(node.father) : 0;
    const motherGen = node.mother ? getGen(node.mother) : 0;
    const gen = Math.max(fatherGen, motherGen) + 1;
    
    genCache[nodeId] = gen;
    return gen;
  };

  allInds.forEach(ind => {
    ind.generation = getGen(ind.name);
  });

  // Normalize (Ensure top generation is 1, not 0 or negative)
  const minGen = Math.min(...allInds.map(ind => ind.generation));
  if (minGen < 1) {
    allInds.forEach(ind => {
      ind.generation = ind.generation - minGen + 1;
    });
  }

  return {
    familyId: bundle.id || "FHIR_IMPORT",
    individuals: allInds
  };
};

const parseGEDCOM = (content) => {
    const lines = content.split(/\r?\n/);
    const individualsMap = new Map(); // @I1@ -> ind object
    const relationshipsMap = new Map(); // @F1@ -> { partners: [], children: [] }
    const idMap = new Map(); // @I1@ -> internal_app_id

    let currentInd = null;
    let currentFam = null;

    // PASS 1: Identify all entities and map pointers to app IDs
    lines.forEach(line => {
        const parts = line.trim().split(' ');
        if (parts.length < 2) return;
        const level = parts[0];
        const tagOrId = parts[1];

        if (level === '0') {
            if (tagOrId.startsWith('@I')) {
                const appId = generateId('n');
                idMap.set(tagOrId, appId);
                currentInd = {
                    name: appId, display_name: '', sex: 'F', yob: '',
                    status: 0, proband: false, top_level: true,
                    conditions: [], generation: 0, _famc: null
                };
                individualsMap.set(tagOrId, currentInd);
                currentFam = null;
            } else if (tagOrId.startsWith('@F')) {
                currentFam = { partners: [], children: [] };
                relationshipsMap.set(tagOrId, currentFam);
                currentInd = null;
            }
        } else if (currentInd && level === '1') {
            const val = parts.slice(2).join(' ');
            if (tagOrId === 'NAME') currentInd.display_name = val;
            if (tagOrId === 'SEX') currentInd.sex = val;
            if (tagOrId === 'FAMC') currentInd._famc = val;
            if (tagOrId === 'DEAT') currentInd.status = 1;
        } else if (currentInd && level === '2' && tagOrId === 'DATE') {
            currentInd.yob = parts.slice(2).join(' ');
        } else if (currentFam && level === '1') {
            const val = parts.slice(2).join(' ');
            if (tagOrId === 'HUSB' || tagOrId === 'WIFE') currentFam.partners.push(val);
            if (tagOrId === 'CHIL') currentFam.children.push(val);
        }
    });

    // PASS 2: Assign parent references directly (GitHub format)
    individualsMap.forEach((ind, ptr) => {
        if (ind._famc && relationshipsMap.has(ind._famc)) {
            const fam = relationshipsMap.get(ind._famc);
            // Find parents in this family and assign direct references
            fam.partners.forEach(parentPtr => {
                const parent = individualsMap.get(parentPtr);
                const parentAppId = idMap.get(parentPtr);
                if (parent && parentAppId) {
                    if (parent.sex === 'M') {
                        ind.father = parentAppId;
                    } else if (parent.sex === 'F') {
                        ind.mother = parentAppId;
                    }
                }
            });
            // Update top_level status
            ind.top_level = !ind.father && !ind.mother;
        }
        delete ind._famc; // Cleanup temporary data
    });

    // PASS 3: Calculate Generations using GitHub format
    const inds = Array.from(individualsMap.values());
    // Build lookup by app ID (ind.name) since parent refs now use app IDs
    const indsByAppId = new Map(inds.map(ind => [ind.name, ind]));
    const genCache = {};
    const getGen = (nodeId) => {
        if (genCache[nodeId]) return genCache[nodeId];

        const node = indsByAppId.get(nodeId);
        if (!node || (!node.father && !node.mother)) {
            genCache[nodeId] = 1;
            return 1;
        }

        const fatherGen = node.father ? getGen(node.father) : 0;
        const motherGen = node.mother ? getGen(node.mother) : 0;
        const gen = Math.max(fatherGen, motherGen) + 1;

        genCache[nodeId] = gen;
        return gen;
    };

    inds.forEach(ind => {
        ind.generation = getGen(ind.name);
    });

    // Normalize so generation starts at 1
    const minGen = Math.min(...inds.map(i => i.generation));
    inds.forEach(i => i.generation = i.generation - minGen + 1);

    return { 
        familyId: "GEDCOM_IMPORT", 
        individuals: inds
    };
};

  // Derived state for backward compatibility
  const selectedId = selectedNodeIds.size === 1 ? Array.from(selectedNodeIds)[0] : null;
  const selectedNode = data.individuals.find(n => n.name === selectedId);
  selectedNodeRef.current = selectedNode;
  const selectedPartners = selectedNode ? getPartners(selectedNode.name) : [];
  
  // Find siblings using GitHub format (share same parents)
  const selectedSiblings = selectedNode && selectedNode.father && selectedNode.mother 
    ? data.individuals.filter(n => 
        n.name !== selectedNode.name && 
        n.father === selectedNode.father && 
        n.mother === selectedNode.mother
      )
    : [];

  // Event Handlers
  const handleToggleErrors = () => setShowErrors(!showErrors);
  const handleShowCreateModal = () => setShowCreateModal(true);
  const handleCloseCreateModal = () => setShowCreateModal(false);
  const handleCloseDataManager = () => setSelectedNodeIds(new Set());

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans overflow-hidden">
      {fileDragOver && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-blue-100/60 border-[6px] border-dashed border-blue-400 pointer-events-none" data-testid="drop-overlay">
          <div className="bg-white px-9 py-5 rounded-lg shadow-xl text-center">
            <div className="text-2xl font-bold text-slate-700">{t('drop.title')}</div>
            <div className="text-sm text-slate-500 mt-1">{t('drop.formats')}</div>
          </div>
        </div>
      )}
      {!STATIC && (
        <Navbar
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenBiometricTool={() => { setBiometricInitialNode(null); setShowBiometricTool(true); }}
          rightOffset={selectedId ? 336 : 16}
        />
      )}


      {readOnly && (
        <div className="fixed top-0 left-0 right-0 bg-amber-100 border-b border-amber-300 text-amber-800 text-sm text-center py-2 z-50">
          View only — this pedigree belongs to another user
        </div>
      )}

      {/* Control Panel */}
      <ControlPanel
        validationErrors={validationErrors}
        showErrors={showErrors}
        onToggleErrors={handleToggleErrors}
        onShowCreateModal={handleShowCreateModal}
        onShowFreeText={() => setShowFreeText(true)}
        onUndo={undo}
        onRedo={redo}
        onAutoLayout={() => {
            // everyone back in their automatic place, as a history step (Undo brings the moves back)
            if (!data._positions || Object.keys(data._positions).length === 0) return;
            pushToHistory({ ...data, _positions: {} });
            safeSetTimeout(() => centerView(), 100);
        }}
        onRecenter={() => centerView()}
        hasManualPositions={!!data._positions && Object.keys(data._positions).length > 0}
        onImport={handleImport}
        onReset={handleReset}
        historyIndex={historyIndex}
        historyLength={history.length}
        fileInputRef={fileInputRef}
        settings={settings}
        onUpdateSettings={(key, value) => setSettings(prev => ({ ...prev, [key]: value }))}
        onShowClinicalNotes={() => setShowClinicalNotes(true)}
        onOpenLibrary={STATIC ? undefined : () => setLibraryOpen(true)}
        onShowHelp={() => setShowHelp(true)}
        onBack={onBack}
        disabled={readOnly}
      />

      {/* Validation Panel */}
      <ValidationPanel
        showErrors={showErrors}
        validationErrors={validationErrors}
        onClose={() => setShowErrors(false)}
      />

      {/* Export Panel */}
      <ExportPanel
        data={data}
        nodes={nodes}
        uniqueDiseases={uniqueDiseases}
        legendPos={legendPos}
        svgRef={svgRef}
        onExportJSON={handleExportJSON}
        onExportText={handleExportText}
        onExportGeneTree={handleExportGeneTree}
        onExportGEDCOM={handleExportGEDCOM}
        onExportFHIR={handleExportFHIR}
        onExportImage={handleExportImage}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex relative">
        {/* Pedigree Canvas */}
        <PedigreeCanvas
          viewReady={viewReady}
          data={data}
          nodes={nodes}
          selectedNodeIds={selectedNodeIds}
          transform={transform}
          selectionRect={selectionRect}
          legendPos={legendPos}
          conditionLabelPositions={conditionLabelPositions}
          setConditionLabelPositions={setConditionLabelPositions}
          commentPositions={commentPositions}
          setCommentPositions={setCommentPositions}
          refreshKey={refreshKey}
          onNodeClick={handleNodeClick}
          onNodeDrag={handleNodeDrag}
          onNodeDragEnd={handleNodeDragEnd}
          onBackgroundClick={handleBackgroundClick}
          onGridMouseDown={handleGridMouseDown}
          onGridMouseMove={handleGridMouseMove}
          onGridMouseUp={handleGridMouseUp}
          onLegendDrag={(x, y) => setLegendPos({x, y})}
          onTransform={setTransform}
          uniqueDiseases={uniqueDiseases}
          zoomBehaviorRef={zoomBehaviorRef}
          onSvgRef={handleSvgRef}
          settings={settings}
        />
        {selectedId && (
          <FloatingNodeMenu
            selectedNode={selectedNode}
            selectedId={selectedId}
            nodes={nodes}
            svgRef={svgRef}
            transform={transform}
            onAddParents={(id) => { const nid = addParents(id); if (nid) pendingAutoSelectRef.current = nid; }}
            onAddPartner={(id) => { const nid = addPartner(id); if (nid) pendingAutoSelectRef.current = nid; }}
            onAddRelative={(id, type, sex) => { const nid = addRelative(id, type, sex); if (nid) pendingAutoSelectRef.current = nid; }}
            onAddFoetus={addFoetus}
            onDeleteSelectedNodes={deleteSelectedNodes}
            onDismiss={() => setSelectedNodeIds(new Set())}
          />
        )}
        {/* Merge button — visible when exactly 2 individuals are selected */}
        {selectedNodeIds.size === 2 && !readOnly && (
          <button
            onClick={() => setShowMergeModal(true)}
            className="absolute top-3 right-3 z-20 flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 rounded-lg shadow-sm text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-400 transition-colors"
            title={t('merge.button')}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>
            </svg>
            {t('merge.button')}
          </button>
        )}
      </div>

      {/* Data Manager Sidebar */}
      <DataManager
        selectedNode={selectedNode}
        selectedPartners={selectedPartners}
        selectedSiblings={selectedSiblings}
        data={data}
        nodes={nodes}
        onClose={handleCloseDataManager}
        onUpdateNodeData={updateNodeData}
        onHandleDateChange={handleDateChange}
        onToggleConsanguinity={toggleConsanguinity}
        isPartnershipConsanguineous={isPartnershipConsanguineous}
        onToggleTwin={toggleTwin}
        onToggleDzTwin={toggleDzTwin}
        onAddDisease={addDisease}
        onRemoveDisease={removeDisease}
        onPushToHistory={pushToHistory}
        conditionMode={settings.conditionMode}
        onOpenHpoPicker={handleOpenHpoPicker}
        onOpenCanRisk={handleOpenCanRisk}
        onAddFoetus={addFoetus}
        initialTab={dmForceTabRef.current}
        showClinicalTab={settings.showClinicalTab ?? true}
        showCanriskTab={settings.showCanriskTab ?? true}
        showNeurodevTab={settings.showNeurodevTab ?? true}
        onOpenBiometricTool={() => {
          setBiometricInitialNode(selectedNode || null);
          setShowBiometricTool(true);
        }}
      />

      {/* Create Family Modal */}
      <CreateFamilyModal
        showCreateModal={showCreateModal}
        customCounts={customCounts}
        onClose={handleCloseCreateModal}
        onBuildFamily={buildFamily}
        onCustomCountsChange={setCustomCounts}
      />

      {/* Clinical Notes Modal */}
      {showClinicalNotes && (
        <ClinicalNotesModal
          data={withoutNoChildren(data)}
          onClose={() => setShowClinicalNotes(false)}
        />
      )}

      {/* Free-text family history (beta) */}
      {showFreeText && (
        <FreeTextModal
          data={data}
          onApply={(newData) => { pushToHistory(newData, { newFamily: true }); safeSetTimeout(() => centerView(), 150); }}
          onClose={() => setShowFreeText(false)}
        />
      )}

      {/* Biometric Growth Tool */}
      {showBiometricTool && (
        <BiometricTool
          initialNode={biometricInitialNode}
          onClose={() => setShowBiometricTool(false)}
        />
      )}

      {/* Help Modal */}
      {showHelp && (
        <HelpModal onClose={() => setShowHelp(false)} />
      )}

      {/* Phenotype: HPO signs and Orphanet diseases */}
      {showHpoPicker && hpoPickerTargetId && (
        <HpoPickerModal
          individual={data.individuals.find(ind => ind.name === hpoPickerTargetId)}
          allIndividuals={data.individuals}
          catalogReady={phenoReady}
          failed={phenoFailed}
          onSavePhenotype={handleSavePhenotype}
          onClose={() => { setShowHpoPicker(false); setHpoPickerTargetId(null); }}
        />
      )}

      {/* CanRisk Modal */}
      {showCanRiskModal && canRiskNode && (
        <CanRiskModal
          selectedNode={canRiskNode}
          data={withoutNoChildren(data)}
          onSave={handleSaveCanRisk}
          onClose={() => { dmForceTabRef.current = 'canrisk'; setSelectedNodeIds(new Set([canRiskNode.name])); setShowCanRiskModal(false); setCanRiskNode(null); }}
        />
      )}

      {/* Merge Modal */}
      {showMergeModal && selectedNodeIds.size === 2 && (() => {
        const ids = Array.from(selectedNodeIds);
        const ind1 = data.individuals.find(n => n.name === ids[0]);
        const ind2 = data.individuals.find(n => n.name === ids[1]);
        if (!ind1 || !ind2) return null;
        return (
          <MergeModal
            ind1={ind1}
            ind2={ind2}
            individuals={data.individuals}
            onConfirm={mergeIndividuals}
            onClose={() => setShowMergeModal(false)}
          />
        );
      })()}

      {!STATIC && <PedigreeLibrary
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        currentPedigree={{ individuals: data.individuals, partnerships: [], pedigreeId: activePedigreeId, getFullState: buildSavedState }}
        onLoad={({ individuals: inds, partnerships: _parts, extra, pedigreeId, readOnly: ro, keepOpen }) => {
          // Older saves have no _layout: reset label positions so the previous pedigree's don't linger
          const pedigreeExtra = applySavedState({ _layout: {}, ...(extra || {}) });
          setData(prev => syncPregnancies(assignDiseaseColors({ familyId: prev.familyId, ...pedigreeExtra, individuals: inds }), getNextId, { loading: true }));
          setActivePedigreeId(pedigreeId);
          setReadOnly(ro || false);
          if (!keepOpen) setLibraryOpen(false);
        }}
      />}
    </div>
  );
}