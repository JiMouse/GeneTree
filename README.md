# GeneTree

**https://jimouse.github.io/GeneTree/** (home page, one box per tool) · the tool: **https://jimouse.github.io/GeneTree/tool.html**

GeneTree is an integrated tool for clinical geneticists and genetic counsellors, in French and English. It builds a pedigree quickly, exports it to the usual formats and writes the family-history text of the consultation letter. It has a dedicated mode for cancer genetics consultations and an HPO-based mode.

*GeneTree est un outil intégré pour les généticiens cliniciens et les conseillers en génétique, en français et en anglais. Il permet de construire rapidement un arbre généalogique, de l'exporter dans les formats usuels et de générer le texte de l'histoire familiale du compte rendu. Il dispose d'un mode dédié à l'oncogénétique et d'un mode basé sur HPO.*

## Features

- **Family table and pedigree drawing, interconnected.** A family is loaded from a file (JSON, BOADICEA, CanRisk, PED), created from a standard or custom structure, then completed in a spreadsheet-like table or directly on the drawing.
- **A table that works like a spreadsheet:** keyboard editing, copy and paste with Excel, undo and redo, rows moved by dragging, lists for sex and options, a cancer or HPO picker for diseases.
- **Family history in free text** (beta, still in test: its own section above the table, with the date of the last update of the rules; also in GenoTree, *Texte libre* button): a text such as "Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. Sa mère : K ovaire à 52 ans, DCD à 60 ans. Il a un demi-frère paternel." is turned into rows of the table: siblings, half-siblings, children, parents, grandparents, uncles and aunts (and the children of a named relative: nephews, cousins, grandchildren), with their diseases and ages at diagnosis (cancers mapped to the table's cancer list; "deux mélanomes, le premier à 56 ans, le second en 2022"), death and age, twins ("sa sœur jumelle", "de vrais jumeaux"), the size of a sibship ("issu d'une fratrie de quatre enfants : …"), genetic results kept in the comment ("BRCA2+", "porteuse d'une mutation BRCA1"), a group listed after a colon ("2 frères : 1 décédé à 82 ans (4 fils) et 1 frère né en 1948"), first names ("Fratrie de 3 : Claire née en 1966, …"), diseases that are not cancers without a verb ("maladie d'Alzheimer", "AVC"), operations and "AVP" in the comment, and the index case's identity ("Madame DUPONT Marie, née le 21/11/1960"). A letter pasted from a PDF, with lines cut in the middle of sentences, is read as it is. *Analyser* shows what will be added or changed; *Ajouter à l'arbre* applies it. The text is read in the browser by `js/text-family.js`, with rules, without any model or server; what cannot be placed (a relative without a side, a cousin with no parent named…) is listed for entry in the table.
- **Dictation of the free text** (*Dicter*, beside *Analyser*): the voice is turned into text **on this computer**, the audio and the text are sent nowhere, so it can be used for patient data on a hospital computer. Two engines: Chrome's on-device speech recognition (Web Speech API with `processLocally`, Chrome 139 and later), and otherwise Whisper *base* (OpenAI, MIT licence, int8) run in the browser by Transformers.js / ONNX Runtime Web, on the GPU (WebGPU) or the CPU. Chrome's ordinary dictation, which sends the audio to Google, is never used. The Whisper model and its runtime are files of GeneTree (`models/whisper-base/`, `package/vendor/transformers/`, about 105 MB, downloaded from GeneTree's own site the first time, then kept by the browser); Transformers.js is set never to fetch from Hugging Face, and the page's Content-Security-Policy (`connect-src 'self'`) would block it anyway: only `'wasm-unsafe-eval'` was added, to run WebAssembly. Whisper is given the usual words of a family history as its prompt ("cancer du sein", "décédé", "côlon", BRCA…), which it then hears much better. The list beside the button forces Whisper (often more precise than Chrome's model). With Chrome's engine, "virgule", "point à la ligne", "à la ligne", "nouveau paragraphe" are written as punctuation. The dictated text is added at the cursor, to be read and corrected before *Analyser*.
- **Automatic text:** the personal and family history is written from the table, in French or English.
- **Folder of saved trees** (*Dossier* menu): the trees are saved to and opened from a folder chosen once, for example on the hospital network, without going through downloads. Choose a subfolder (for example `Documents\GeneTree`): the browser refuses the Documents, Downloads and Desktop folders themselves. Chrome and Edge only; Firefox and Safari can open a folder read-only. See [Health data](#health-data).
- **Exports:** GeneTree JSON, TSV, PED, BOADICEA, CanRisk, GEDCOM, FHIR R4, pedigreejs JSON, GenoTree / pedigree-mcp JSON; the drawing as SVG, image or PDF (print).
- **GenoTree's JSON and pedigree-mcp 1.x** (*Charger un fichier*, and *Exporter … › GenoTree / pedigree-mcp (JSON)*; `js/genotree-json.js`): the format of GenoTree (`{familyId, individuals: […]}`) is the `dataset` of [pedigree-mcp](https://github.com/zzgael/pedigree-mcp) 1.x (both come from pedigreejs: a person per entry, the diseases as a list of conditions `{name, age}`; pedigree-mcp 2.0 reads only OPX XML). Read: the cancers to the table's diseases (by their name in French or English), any other disease as written, the pregnancy outcomes to the *Option* column (FCS, IMG, MFIU, GEU, Grossesse, a woman "pregnant" without a foetus included) with their term in the comment, twins, adoption, consultand and carriers, copy number, gender identity, ART role, Ashkenazi ancestry, gene tests, divorce and consanguinity of a couple, *no children by choice* (a *SansEnfant* row), the HPO phenotype, NeuroDev, the people moved by hand; the ids become numbers, the index case 1, a missing parent is added; what GeneTree does not use is kept and written back. Written: GenoTree's fields with pedigree-mcp's names beside them where they differ (`gene_copy_number`, `art_type`, `gender`, `obligate_carrier`, `terminated_age`, `pregnancy_outcome`, `no_children_by_choice`, `{gene}_gene_test`), so that the list of people is read by both. The CanRisk questionnaire of GenoTree fills the CanRisk and pathology tabs (pill, HRT, alcohol, BI-RADS, tubal ligation, endometriosis, surgery, receptors); an answer GeneTree cannot hold (a pill of unknown duration) is not guessed, and is written back as it was.
- **The drawing as the user wants it** (section *Dessin* of the *Affichage* menu, as GenoTree's *Paramètres globaux*): the generations numbered I, II, III on the left (in the picture too), the sibship by year of birth (else in the order of the table), a person drawn twice to avoid a crossing (Bennett), the **legend of the diseases on the drawing** (moved with the mouse and kept where it is put; under the family in the picture and the SVG file), the horizontal spacing (60 to 200 %). Kept in the browser (`genetree_drawing`). The block of the ages, diseases and comment of a person is moved with the mouse when it covers a line (one Undo step, kept in the table and the file as `Labels`); a double-click puts it back.
- **Couple, genetic tests and ectopic pregnancy** in the editor of a person (as in GenoTree): for each partner, *Divorcés / séparés* (Bennett's two strokes on the line of the couple) and *Consanguins* (a double line; a couple related in the tree is drawn so without it, the box ticked and greyed); the genetic tests of any gene (FMR1…), targeted or whole gene, positive or negative, and *Panel négatif* (BRCA1, BRCA2, PALB2, CHEK2, ATM, RAD51C, RAD51D, BRIP1 tested and negative, a positive one kept), written under the symbol ("BRCA2+, Panel −, 8 gènes"); the genes of CanRisk are the same tests as in *Ajouter des informations*. The ectopic pregnancy (*GEU*, in English *ectopic*) in the floating menu's pregnancies and the *Option* column: a triangle, "GEU 7 SA" under it ("ECT 7 wk" in English), told in the clinical history ("1 GEU").
- **Also from GenoTree, in the editor and on the drawing**: the year of a diagnosis typed for its age (*2021*) becomes the age that year, or is refused with the reason; *Jumeaux* makes a brother or a sister already in the family a monozygotic or dizygotic twin; Esc closes the editor, what was typed in it saved. An ongoing pregnancy has a "P" in its symbol, a person adopted out an arrow beside the brackets. The diseases of a GenoTree file keep the colours they were saved with. So do those of GeneTree's own file, where the people moved by hand were already kept (`DiseaseColours`, in its first row; older files open as before).
- **Checks of the family** (`js/checks.js`, as GenoTree's validation): a button above the drawing, with their count, when something is impossible or unlikely: two people with the same name (entered twice?), a child born the same year as a parent or before, or when the parent was under 12 or the mother over 55, a child born after the death of a parent, a person over 120, an age at diagnosis above the age. Nothing is changed; a click on a line opens the person.
- **What the page shows** (*Affichage* menu of the bar at the top): the free text, the table, the pedigree and the clinical history are each shown or hidden, and the *Mode dessin* shows the pedigree alone, as tall as the window, without the title of the page, the editor of the person clicked docked on its right (as in GenoTree); the table's *Exporter …* menu then moves under the drawing. A hidden part is only hidden: the table, the drawing and the text stay in step. The choice is kept in the browser (`js/view-settings.js`).
- **One bar at the top of the tool:** home, guide and language are in it; the other pages keep the bar of the site.
- **The *Mode dessin*, made for the drawing:** the drawing as large as the window (the same drawing as on the whole page), the wheel or the trackpad zooming without Ctrl (as in full screen; on the whole page Ctrl is still needed, the wheel scrolls it).
- **The colour of a disease** is changed by a click on it, in the legend or in the editor of a person (`js/disease-colour.js`). *Motifs au lieu des couleurs* (*Affichage* menu) draws each disease of the family with a pattern, for a black and white print; the colours are kept and come back. *Maladies et couleurs…*, in the same menu, lists all the diseases of the legend.
- **Free text and clinical history in the *Mode dessin*:** two buttons above the drawing open each in a window over the pedigree (moved by its title), without leaving the mode; closing it, or leaving the mode, puts the part back in the page.
- **Names and tabs hidden** (*Affichage* menu): *Masquer tous les noms* takes every name off the drawing, the picture and the print (its title and legend too; the files saved keep them); *Onglets de la fiche détaillée* shows or hides the tabs *CanRisk* and *NeuroDev* of *Ajouter des informations*, their values kept.
- **Height, weight, head circumference** (*Mensurations*, in the editor of a person): with their SD (French references of `js/biometry-core.js`) at the age of the day they were measured (*Mesuré le*). Without the full date of birth the SD are marked approximate (≈); an adult has no SD for the weight and the BMI. The height and the weight are those of the CanRisk tab.
- **End of a pregnancy** (*Fin de grossesse*, in the floating menu of an ongoing pregnancy): born (boy or girl), FCS, IMG or MFIU in one click, one Undo step; the term is kept for a loss, taken off for a birth.
- **Consultand and carriers** (*Consultant et porteur* in the editor of a person, as in GenoTree): the consultand has an arrow on the right of his/her symbol (the index case keeps the one on the left), a carrier a dot in the middle of the symbol, an obligate carrier a ring. Kept in the table's rows (`consultand`, `carrier`, `obligate`) and in the GeneTree file, and passed to GenoTree.
- **FHIR R4** (*Exporter … › FHIR (JSON)*, and read by *Charger un fichier*; brought from GenoTree, `js/fhir.js`): a Bundle with the index case as a Patient and a FamilyMemberHistory for each person: the relationship to the index case (v3-RoleCode: MTH, PGRFTH, MAUNT, HSIS…), sex, date or year of birth, age or age at death, the diseases with their age at onset and their ICD-10 code when the tool has one (`js/icd10.js`), the HPO signs and Orphanet diseases of the phenotype, the comment as a note. The parents are in the extensions GenoTree uses, so GenoTree's FHIR files open too; GeneTree's own extensions keep the table's disease keys and options, so a file is read back as it was written.
- **Merging two people** (*Fusionner avec…* in the floating menu of a person, as in GenoTree): a person entered twice (once by the free text, once by hand…) becomes one. A click on the other person opens a window: which one is kept (the index case always), and, for the details both have with different values, which value to keep; the details only one has are kept, the HPO signs put together, the children (and the partner) of the merged person go to the kept one, his/her parents too if the kept one had none. A man and a woman, an ancestor, the other parent of a child, or two people each with other parents are refused, with the reason. One Undo step (`family.mergePlan`, `family.merge` in `js/family.js`).
- **NeuroDev** (a tab of *Ajouter des informations à un individu*, brought from GenoTree, `js/neurodev.js`): developmental milestones (walking, first words, first sentences, toilet training, in months), diagnoses (autism spectrum disorder, ADHD, intellectual disability with its severity, global developmental delay, epilepsy, language disorder, DCD, learning disability, behavioural disorder), assessments (Bayley, WISC, WAIS, Vineland: score and date), developmental regression and its age, schooling, functional level, notes. The diagnoses ticked are also diseases of the person: drawn in GenoTree's colours, in the legend, translated with the language; the index case's are told in the clinical history ("Sur le plan neurodéveloppemental : …").
- **Selecting, deleting and travelling on the drawing** (as in GenoTree): Shift+click or Ctrl+click adds a person to the selection, Shift + drag draws a box that selects the people in it; the people selected are moved together, and the *Suppr* (Delete) key deletes them, after a question (the index case and his/her ancestors are kept, as by the menu). With one person selected, the arrow keys travel in the family: ↑ the father (Shift+↑ the mother), ↓ the first child (Shift+↓ selects all the children), ← → the brothers and sisters as drawn; the person reached opens as by a click. In the editor of a person, as in GenoTree: the copy number of a carrier (Het, Hom, CH, drawn above the symbol), the gender identity (TM, TF, NB, GNC, at its top left) and the ART role (E, S, Em, GC, at its top right).
- **Any disease in one step, from the person's editor** (also in the *Mode dessin*): under *Pathologies (âge au diagnostic)*, just below the sex and the status, a field takes any disease, with suggestions (the cancers of the list, the diseases already in the family, the NeuroDev diagnoses, and the HPO signs and Orphanet diseases once their catalogue is loaded, at the first letters typed) or free text, and an optional age at diagnosis; Enter adds it. A disease of the list is recognised by its name ("Cancer du côlon" is `cancer_colon`), a NeuroDev diagnosis by GenoTree's name (its colour, ticked in its tab); anything else is written as typed, its first letter in lower case ("maladie d'Alzheimer"). A new disease goes into the legend with a colour of its own, and to the table and the clinical history, in one Undo step; the same disease again with another age is a second diagnosis ("56, 62"). An HPO sign or an Orphanet disease of the catalogue is also recorded in the person's phenotype, present and pinned, as the *Phénotype HPO* window records a sign added by hand (the window finds it there). Each disease of the person has a button that takes it off (from the phenotype too). A disease added this way leaves the legend once no one has it (after *Annuler*, say) and comes back with its colour (*Rétablir*). The floating menu has the same action in its title bar (`js/nodes.js`); the guide describes it.
- **Format A4** (beside *Imprimer*): a compact drawing whose spacing is chosen for an A4 page in landscape: the tightest spacing with no label overlapping, names under the symbols and cut into short lines, generations spread over the height the page leaves free. The size of the text once printed is shown beside the button, flagged under 7 pt. The menu of *Imprimer* chooses the labels: names, Bennett numbers (II-3: generation in roman numerals, people numbered from left to right) or none, and hides the names GeneTree gave ("Oncle pat2", "Fils2-Tante pat9") unless *Masquer les noms par défaut* is unticked (on the screen too). A legend at the foot of the printed page gives the name and the diseases of the people with a disease or a comment only (the others keep their number, without an entry), and the comments hidden from the drawing (ticked when the numbers are chosen). The *Commentaires* button (beside *Format A4*) shows or hides the comments under the symbols. These choices are kept in the browser.
- **Patient interface** ([docs/patient.html](https://jimouse.github.io/GeneTree/docs/patient.html)): a form the patient fills in before the consultation, on a computer or a phone, with the pedigree drawn beside it as they answer. It produces a GeneTree file that the patient sends to the practitioner, who opens it in the tool (and can export CanRisk from there).
- **GenoTree** ([genotree/](https://jimouse.github.io/GeneTree/genotree/)): a second, newer interface, with its own clinician page (its patient questionnaire was removed and its growth assessment moved to GeneTree in December 2026: `genotree/questionnaire.html` and `genotree/biometrie.html` forward to GeneTree's pages). See [GenoTree](#genotree) below.
- **Growth assessment** ([biometrie.html](https://jimouse.github.io/GeneTree/biometrie.html), moved from GenoTree): SD scores of height, weight, BMI and head circumference against the French references (Sempé, Nellhaus, Rolland-Cachera), the growth curve with the child's point, the previous visit and the target height, growth velocity, bone age, and the paragraph of the consultation letter to copy. Nothing is sent or kept.
- **Guide** ([docs/guide.html](https://jimouse.github.io/GeneTree/docs/guide.html)) and **About** ([docs/about.html](https://jimouse.github.io/GeneTree/docs/about.html)) pages.

## Privacy

GeneTree is a static site: everything runs in the browser.

- No data is sent to or stored on any server.
- No third-party server is contacted: every library is served from this repository.
- The tool keeps the family in the browser tab's session storage, which is cleared when the tab is closed.
- The patient interface gives the patient files to download; how they reach the practitioner is the patient's and the department's choice.
- The tool page has a Content-Security-Policy (a `<meta>` tag at the top of `tool.html`; the home page `index.html` has one too): the browser lets the page load files only from GeneTree itself and blocks any request to another site, so the families could not be sent out even if a script were ever changed. Scripts must therefore stay in `.js` files: an inline `<script>` or an `onclick="…"` attribute is blocked.

## Health data

GeneTree processes the families on the user's computer, in the browser. GitHub only serves the program (HTML, JavaScript); no family data is sent to or stored on it, nor on any other server.

With the *Dossier* menu, the trees are read from and written to a folder chosen by the user (File System Access API, Chrome and Edge). The page can reach only that folder, and only after the user allows it; the browser remembers which folder was chosen (not its content) and asks again for access on a later visit. The files are plain GeneTree JSON files, not encrypted: their protection is the folder's. Use a folder of the hospital's network, with its access rights and backups, rather than a personal computer or a personal cloud folder (Dropbox, Google Drive…), which would host health data outside the hospital.

The institution that uses GeneTree remains responsible for the processing of the data (GDPR register, retention, patients' rights), as for any software used on its computers.

## Pages

| Page | Role |
|---|---|
| `index.html` | Home page: one box per tool (GeneTree and GenoTree), documentation links |
| `tool.html` | The tool: table, pedigree, text, exports (menu bar: *Interface médecin* / *Clinician interface*) |
| `phenotype.html` | HPO terms and Orphanet diseases without a pedigree: read from a free text or chosen in the catalogue, codes to copy (the *Phénotype HPO* window of the tool, `js/phenotype-ui.js`, as a page) |
| `biometrie.html` | Growth assessment (moved from GenoTree): SD scores of height, weight, BMI and head circumference (Sempé, Nellhaus, Rolland-Cachera), growth curves, target height, growth velocity, bone age, and the paragraph of the letter, in French or English (`js/biometry-core.js`, `js/biometry-ui.js`) |
| `docs/patient.html` | Patient interface |
| `docs/guide.html`, `docs/about.html` | Guide and description |
| `genotree/index.html` | GenoTree, built from `genotree-src/`: choice of tool |
| `genotree/tool.html` | GenoTree: clinician interface (menu bar: *Interface médecin (v2)* / *Clinician interface (v2)*) |
| `genotree/medecin.html` | Former address: it forwards to `genotree/tool.html` |
| `genotree/questionnaire.html` | Former address (GenoTree's patient questionnaire, removed): it forwards to the patient interface |
| `genotree/biometrie.html` | Former address (GenoTree's growth assessment, moved): it forwards to `biometrie.html` |
| `docs/user-interface.html` | Former address: it forwards to the patient interface |

Every page but the tool (`tool.html`, whose own bar has the home, the guide and the language) has the same menu bar: *Accueil* (home page) · *Interface médecin* (`tool.html`) · *Interface patient* · *Interface médecin (v2)* (`genotree/tool.html`) · *Guide* · *À propos* (in English: *Home · Clinician interface · Patient interface · Clinician interface (v2) · Guide · About*). The link of the page being shown is highlighted.

## GenoTree

GenoTree is a second, newer interface, written in React. Its source code is in `genotree-src/` (see its [README](genotree-src/README.md)). It came from the JiMouse/GenoTree repository, and is now developed here.

GitHub compiles it: on every push to `master`, the GitHub Action `.github/workflows/pages.yml` builds `genotree-src/` and publishes the site, with GenoTree served as `genotree/`. On a pull request, the Action only builds, to check it. Once, in the repository settings: *Settings → Pages → Build and deployment → Source: GitHub Actions*.

As in the rest of GeneTree, there is no server. The features of GenoTree's server version (accounts, pedigree library, clinical centres) are hidden (`genotree-src/src/config/staticMode.js`).

To work on it on your computer (Node 20 or later):

```bash
cd genotree-src
npm install        # once
npm run dev        # http://localhost:5173, reloads on every change
npm run build      # optional: the compiled site, in genotree-src/dist/
```

## Code

- `genotree-src/`: GenoTree's source code (React, Vite, Tailwind); see its README.
- `js/data-grid.js`: the tool's table (DataGrid), a dependency-free spreadsheet.
- `js/person-table.js`: the patient interface's cards (PersonTable).
- `js/main.js`, `js/main_front.js`, `js/hotTable.js`, `js/indexWidgets.js`: the tool's logic (families, table rules, exports).
- `js/voice-dictation.js`, `js/voice-whisper-worker.js`: the dictation (button, choice of engine, Chrome on-device recognition; Whisper in a Web Worker, with its prompt of family-history words). To update Transformers.js: copy `dist/transformers.min.js` of `@huggingface/transformers` and the `ort-wasm-simd-threaded.asyncify.mjs` / `.wasm` of the `onnxruntime-web` version it depends on into `package/vendor/transformers/`. Each file must stay under 100 MB (GitHub): this is why the model is Whisper *base* (whisper-small's int8 decoder is 157 MB).
- `js/text-family.js`: reads a free-text family history (French or English): `parseFamilyText()` finds the relatives and what is said of them, `planFamilyText()` gives the new table and the preview. Its `UPDATED` date is shown beside the *beta* label, in GeneTree and in GenoTree (which uses the same file): change it with the rules.
- `js/folder-storage.js`: the *Dossier* menu (saved trees read and written in a chosen folder).
- `js/home.js`, `css/home.css`: the home page (its texts in French and English are in `js/home.js`; it forwards old links of the tool, `/GeneTree/?…` or `/GeneTree/#…`, to `tool.html`).
- `js/lang-loader.js`, `js/populate-text.js`, `js/grid-init.js`…: the tool page's start-up scripts (kept out of `index.html` for the Content-Security-Policy).
- `js/user-interface.js`: the patient interface's logic.
- `js/layout.js`, `js/relationship-geometry.js`, `js/family.js`: where the people stand, the lines between them, adding and deleting people (shared with GenoTree, written for GeneTree).
- `js/history.js`, `js/toolbar.js`, `js/zoom.js`, `js/nodes.js`, `js/person-form.js`, `js/export.js`: Undo and Redo, the buttons above the drawing, moving and zooming it, clicks on the people and their editor, saving the editor, the picture, SVG file and print (written for GeneTree).
- `js/pedigree.js`, `js/canrisk_file.js`: symbols and texts of the drawing, Format A4 and the print legend; the CanRisk format (written for GeneTree, see `docs/moteur-dessin.md`).
- `lang/`: texts and text generation in French (`*.fr.js`) and English (`*.eng.js`).
- `package/`: third-party libraries, served locally.

## Tests

The tests drive the pages in a real browser (Playwright) with the mouse and keyboard, and check what the pages produce. See the README in each folder.

They run on GitHub at every pull request and every push to master (`.github/workflows/tests.yml`): the tests that need no browser, then the Playwright suites in four groups side by side, on the site served as GitHub Pages serves it.

- `tests/tool-page/`: the fixed bugs, the table's spreadsheet features, the free-text family history, its dictation, the folder storage and the Content-Security-Policy.
- `tests/patient-page/`: the fixed bugs, the questionnaire and the live pedigree.
- `tests/language/`: the language switch on every page.
- `tests/genotree/csp.js`: GenoTree's built pages under their Content-Security-Policy (build `genotree-src` first).

```bash
npm install playwright && npx playwright install chromium   # once
python3 -m http.server 8000                                 # from the folder that contains GeneTree/
node tests/tool-page/grid_features.js http://localhost:8000/GeneTree/
```

## Based on

- [pedigreejs](https://ccge-boadicea.github.io/pedigreejs/): GeneTree's drawing started from it (since replaced by code written for GeneTree, see `docs/moteur-dessin.md`); its data format is still read and written
- [HPO translations](https://github.com/drseb/HPO-translations) and ORPHAdata: phenotype and disease lists
- jQuery 3.7.1, jQuery UI 1.13.3, Bootstrap 3.4.1, d3 5.16, Font Awesome 4.7 and Inputmask 5 (`package/`); Transformers.js / ONNX Runtime Web and the Whisper *base* model for the dictation
- [gedcom](https://github.com/tmcw/gedcom) (Tom MacWright, ISC licence): the first GEDCOM reader started from it; it was written again for GeneTree in December 2026 (`js/gedcom_parser.js`)

Until November 2026 the tables were built with Handsontable. They are now GeneTree's own code (`js/data-grid.js`, `js/person-table.js`), and Handsontable is no longer part of the repository.

## Authors and licence

GeneTree is developed and maintained by Dr Jean-Marie Ravel, with the participation of the clinical genetics team of the CHRU de Nancy (France).

GeneTree's own code is released under the [GPL-3.0](LICENSE) licence. The libraries in `package/` keep their own licences.
