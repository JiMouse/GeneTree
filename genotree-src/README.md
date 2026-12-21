# GenoTree (in GeneTree)

GenoTree is a pedigree editor for clinical geneticists and genetic counsellors. It has a clinician interface, a patient questionnaire and a growth-assessment tool. It came from the JiMouse/GenoTree repository, and is now developed here, inside GeneTree, as a static site with no server: https://jimouse.github.io/GeneTree/genotree/

| Page | Role |
|---|---|
| `index.html` | Choice of tool |
| `tool.html` | Clinician interface (`src/App.jsx`); `public/medecin.html` forwards the former address to it |
| `questionnaire.html` | Patient questionnaire (`src/PatientQuestionnaire.jsx`) |
| `biometrie.html` | Growth assessment (`src/BiometricPage.jsx`) |

Each page loads `src/main.jsx`, which opens the tool named by `data-view` on `<div id="root">`.

## No server

GitHub Pages serves only files, so the features of GenoTree's server version are hidden: accounts, pedigree library, clinical centres, the access gate, and sending the questionnaire to a centre. The patient downloads the questionnaire as a JSON file and gives it to the clinician, who opens it with *Import* in `tool.html`. The switch is `STATIC` in `src/config/staticMode.js`. The hidden code is kept, but it only works with GenoTree's FastAPI backend, which is not in this repository. The prescription-forms tool is not offered.

## Working on it

Node 20 or later:

```bash
npm install          # once
npm run dev          # http://localhost:5173/tool.html, questionnaire.html…; reloads on every change
npm run build        # the compiled site in dist/ (what GitHub publishes)
npm run preview      # serves dist/ to check the build
npm run test:layout  # layout of the pedigree, without a browser: complex_example1 and GeneTree's 21 test families
npm run test:free-text  # free-text family history, without a browser
```

The built pages carry a Content-Security-Policy, as GeneTree's pages: they load only GenoTree's own files, send nothing to another site and run no inline script. `vite.config.js` adds it at `npm run build` only, since `npm run dev` needs an inline script for its hot reload; `public/medecin.html` has its own. `../tests/genotree/csp.js` checks that nothing is refused.

Publishing is automatic: on every push to `master`, the GitHub Action `../.github/workflows/pages.yml` runs `npm ci && npm run build`, and publishes `dist/` as `genotree/` with the rest of GeneTree. To add a tool, add it to `VIEWS` in `src/main.jsx`, to `TOOLS` in `src/HomePage.jsx` and to `STATIC_PAGES` in `src/config/staticMode.js`. Then add an HTML page like `tool.html`, and add it to `build.rollupOptions.input` in `vite.config.js`.

## Features

### Pedigree Editor
- Interactive SVG canvas with zoom, pan, and drag-to-reposition nodes
- Box-select (Shift + drag) to select multiple nodes at once
- Keyboard shortcuts: Ctrl/Cmd+Z (undo), Ctrl/Cmd+Shift+Z (redo), Delete/Backspace, arrow keys (navigate family: UP=father, Shift+UP=mother, DOWN=child, LEFT/RIGHT=siblings), Escape (deselect)
- Full undo/redo history
- Auto-layout with GeneTree's engine (`../js/layout.js`, the one `tool.html` uses, loaded by `src/renderer/layoutEngine.js`): generations, the order of each generation chosen to avoid crossings (twins side by side, the eldest on the left when *sort by birth order* is on, the man on the left of his wife), each family under its parents. The lines of two families that would lie on each other are drawn on two heights (`src/renderer/relationship-geometry.js`). GenoTree's former placement stays in `pedigree-renderer.js` (`engine: 'legacy'`).
- A person drawn twice (Bennett), as in GeneTree: when a person's own family is drawn far from their partner's and that removes a crossing, a copy (symbol and name, not clickable) stands in their sibship, the line from the parents ends on it, and a dashed line joins it to the person. On by default; *Draw a person twice to avoid a crossing* in the settings menu turns it off.
- Floating context menu per node: add parents, partner, sibling, child, foetus/pregnancy outcome, or delete
- Merge individuals: select two individuals (Shift+Click), click Merge to fuse them into one — resolves field conflicts interactively, auto-detects consanguinity, fully undoable
- Quick-family creator: nuclear family, three-generation, or fully custom structure

### Family history in free text (beta)
- *Texte libre* button of the toolbar: a family history typed or pasted (a letter, notes) is read in the browser, nothing is sent. *Analyser* shows what will be added; *Ajouter à l'arbre* adds it to the pedigree, as one step that Ctrl+Z undoes. Marked *beta, still in test*, with the date of the last update of the rules.
- The reader is GeneTree's own (`../js/text-family.js`), not a copy: `src/utils/freeTextFamily.js` turns the pedigree into rows of GeneTree's table, reads the text with them and writes back only what the text added or changed (new relatives, conditions, death, ages, dates of birth, twins, comment); the rest of each individual (CanRisk, NeuroDev, HPO…) is kept. The index case must be marked.
- The names of new relatives come from GeneTree's `lang/` files: `scripts/sync-text-family.mjs` copies them into `src/utils/textFamilyLang.js` before `npm run dev` and `npm run build`. Names longer than GenoTree's 13 characters are shortened ("GP pat.", "AGM mat."), the full name kept in the comment when it must be cut.

### Individual Data Panel
**Personal tab:** Name, sex, year of birth/death, age, gender identity, ART/donor roles, proband/consultand flag, deceased, carrier status, copy number, Ashkenazi Jewish ancestry, twins (MZ/DZ), adoption type, consanguinity, divorce, notes.

**Clinical tab:** 14 predefined oncological conditions (breast, ovarian, prostate, pancreatic, colon, etc.) plus free-text conditions, each with age at diagnosis and optional histology. Gene test status and results (BRCA1/2, PALB2, ATM, CHEK2, and any custom gene). HPO phenotype mode with searchable ontology picker (EN/FR). Pregnancy outcomes (SAB, SB, TOP, ectopic) with gestational age.

**CanRisk tab:** Full CanRisk 4 risk-factor questionnaire per individual — menarche age, parity, OCP/HRT history, menopause, BMI, alcohol intake, BI-RADS density, tubal ligation, pathology markers (ER, PR, HER2, CK14, CK5/6).

**NeuroDev tab:** Neurodevelopmental assessment — developmental milestones (walking, first words, sentences, toilet training in months), diagnoses (ASD, ADHD, intellectual disability with severity, epilepsy, speech/motor delay, learning disability, behavioral disorder), repeatable standardized assessments (Bayley, WISC, WAIS, Vineland with score and date), developmental regression with age, educational placement, functional level, free-text notes. Neurodevelopmental diagnoses are automatically synced to the condition list with distinct colors (purple/teal palette), displayed on the pedigree tree and in the legend.

### Visualization
- Color-coded disease legend (draggable)
- Draggable condition label blocks and free-text comment bubbles per node
- Optional generation numbers and hide-names mode
- Node spacing slider
- Configurable tab visibility: show/hide Clinical, CanRisk, and NeuroDev tabs via global settings

### Import Formats
- GenoTree native JSON
- BOADICEA v4 TSV
- CanRisk v4 text (`##CanRisk` header)
- GeneTree JSON (`src/utils/geneTreeFormat.js`): diseases 1 to 3 and the *Option* column (twins JumMZ/JumDZ, FCS, IMG, adopted, pregnancy, *SansEnfant*: a couple with no children, drawn with Bennett's bar and left out of the exports and the clinical notes)
- FHIR R4 Bundle JSON
- GEDCOM 5.5.5

### Export Formats
- GenoTree native JSON
- BOADICEA v4 TSV (`.txt`) — loadable directly into BOADICEA risk calculator
- CanRisk v4 text — loadable into canrisk.org, including full questionnaire data
- GeneTree JSON — diseases 1 to 3 and the *Option* column, as GeneTree reads them
- GEDCOM 5.5.5 (`.ged`)
- FHIR R4 Bundle JSON
- PNG image (2× pixel ratio, tight bounds)
- JPG image (A4 dimensions, 3508×2480 px)

### Clinical Notes Generator
Generates a structured plain-language narrative from the pedigree (English or French), describing each individual's diagnoses and family relationships — copyable to clipboard. Includes personal risk factor summary from CanRisk data (menarche, OCP/HRT, menopause, BMI, alcohol, BI-RADS density) and neurodevelopmental narrative (diagnoses from NeuroDev tab + developmental milestones) when data is available.

### Validation Engine
Real-time checks: duplicate names, missing parent references, impossible/unlikely age gaps, invalid sex values, gene test and condition format validation.

## Code

React 19, Vite 7, Tailwind CSS 4, D3 7, Lucide icons.

```
genotree-src/
├── src/
│   ├── main.jsx                     # Entry point, view routing (data-view)
│   ├── HomePage.jsx                 # Landing page with tool selection
│   ├── App.jsx                      # Pedigree editor (clinician interface)
│   ├── PatientQuestionnaire.jsx     # Patient-facing questionnaire
│   ├── BiometricPage.jsx            # Biometric / auxological tool
│   ├── patientUtils.js              # Patient data helpers
│   ├── components/
│   │   ├── PedigreeCanvas.jsx       # SVG canvas, zoom/pan, node interactions
│   │   ├── DataManager.jsx          # Individual data editor (Personal / Clinical / CanRisk / NeuroDev)
│   │   ├── FloatingNodeMenu.jsx     # Context menu anchored to selected node
│   │   ├── ControlPanel.jsx         # Top toolbar
│   │   ├── GenoTreeLogo.jsx         # Logo component
│   │   ├── ValidationPanel.jsx      # Error list + Quick Family Creator
│   │   ├── ClinicalNotesModal.jsx   # Narrative generator
│   │   ├── ClinicalUI.jsx           # Clinical UI components
│   │   ├── HpoPickerModal.jsx       # HPO phenotype picker
│   │   ├── CanRiskModal.jsx         # CanRisk questionnaire
│   │   ├── MergeModal.jsx           # Merge two individuals (consanguinity helper)
│   │   ├── HelpModal.jsx            # In-app help / feature guide
│   │   ├── BiometricChart.jsx       # Growth chart visualization
│   │   └── BiometricTool.jsx        # Biometric assessment tool
│   ├── renderer/
│   │   ├── pedigree-renderer.js     # Layout engine
│   │   ├── d3-rendering.jsx         # D3 adapter
│   │   └── relationship-renderer.jsx # Relationship line drawing
│   ├── utils/
│   │   ├── canriskFormat.js         # CanRisk v4 export / import parser
│   │   └── storyGenerator.js        # Clinical narrative generator (EN/FR)
│   ├── styles/
│   │   └── design-system.js         # Shared design tokens
│   ├── i18n/                        # EN/FR translations and language context
│   └── config/
│       ├── staticMode.js            # STATIC switch, one page per tool
│       ├── diseases.js              # Disease catalogue and color mappings
│       └── biometricReferences.js   # Growth reference data (WHO/CDC)
├── public/
│   └── data/
│       ├── hpo-expressions.txt      # Clinical expressions read in a free text (copied from ../data too)
│       └── phenotype-catalog.json   # HPO signs and Orphanet diseases (copied from ../data by scripts/sync-phenotype.mjs)
└── examples/                        # 30+ example pedigree files (JSON, CanRisk)
```
