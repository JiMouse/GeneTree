# Tests of the tool

These tests drive the tool (`tool.html`) and the pages that share its code, in a real browser, with the mouse and the keyboard. The date and `Math.random` are fixed, so every run is reproducible. Every family and letter is invented.

What each test checks is written at the top of its file and in the names it prints.

## Run

```bash
npm install --no-save playwright && npx playwright install chromium   # once, in GeneTree/
python3 -m http.server 8000 --directory ..                            # in another terminal, from GeneTree/
node tests/tool-page/bugs.js http://localhost:8000/GeneTree/tool.html
```

- Every suite takes the address of the tool, but `biometry*.js`, which take that of `biometrie.html`.
- Suites marked ○ have tests without a browser: they run alone when no address is given.
- Suites marked ● need no browser at all.
- `BROWSER=firefox` or `BROWSER=webkit` runs a suite in another browser.
- GitHub runs them all on every pull request (`.github/workflows/tests.yml`). A new suite must be added there, in one of the shorter groups.

## Suites

**Table, page and data**

| Suite | What it checks |
|---|---|
| `bugs.js` | One test per fixed bug. A second argument filters by name: `node bugs.js <url> '^4[1-9]'` |
| `grid_features.js` | The table as a spreadsheet: keyboard, copy and paste with Excel, undo, rows dragged, lists |
| `data_safety.js` | Nothing typed is lost or given to another person |
| `three_journeys.js` | A secretary, a patient and a geneticist from end to end: the mistakes of the three audits of January 2027 |
| `entry_and_menu.js` | Ages and years that are not one, names and numbers of new people, floating menu |
| `view_settings.js` | *View* menu: parts shown or hidden, drawing mode |
| `folder_csp.js` | *Folder* menu, Content-Security-Policy, order in which the scripts load |
| `audit.js` ○ | Content-Security-Policy of every page, versions of the libraries, text typed never read as HTML |
| `release.js` ○ | Same version everywhere, foot of the pages, examples and their exports |
| `i18n.js`, `other_language.js` | The tool in English; a family written in one language and opened in the other |
| `colours.js` ●, `theme.js` | Colours as variables; light and dark, contrast of the texts |
| `guide.js` | Every button named in the guide exists, in both languages |

**Drawing**

| Suite | What it checks |
|---|---|
| `layout.js` | Quality of the drawings, compared with a reference: [see below](#layout) |
| `layout_engine.js` ● | `js/layout.js` alone: generations, gaps, crossings within the target |
| `drawing_mode.js`, `drawing_settings.js`, `drawing_texts.js` | Drawing mode, settings of the drawing, texts that do not overlap |
| `move.js` | People moved by hand |
| `history.js` ○ | Undo, redo, toolbar |

**Editing a person and the family**

| Suite | What it checks |
|---|---|
| `person_form.js`, `person_panel.js` | Record of a person saved, detailed form |
| `person_extras.js` ○ | Couple, genetic tests, ectopic pregnancy, checks of the family |
| `panel_gaps.js` ○, `one_tool.js` ○ | Year of a diagnosis, twins, end of a pregnancy, CanRisk questionnaire of a file, names hidden |
| `family_edit.js` ○, `merge.js` ○ | Adding and deleting people, merging two entries |
| `complex_families.js` ○ | Several unions, related couples, the partner's family |
| `gene_tests.js` ○ | Genetic tests: variant, class, VUS, test awaited, analyses, who carries what, what goes in the files, the link to variant-toolbox |
| `oncology.js` ○ | Operations, MMR / MSI of each cancer, polyps |
| `consultand_carrier.js`, `selection_keyboard.js` | Consultands, index case and carriers, the variants in the legend; selection and arrow keys |
| `bennett_2022.js` | Bennett 2022, figures 1 and 3: twins whose zygosity is not known, infertility, several people in one symbol |
| `disease_entry.js`, `neurodev.js` ○ | A disease added in one step; neurodevelopment |
| `modes_and_exports.js` | What the modes Onco and HPO offer, the signs recorded, the measurements in *Neurodevelopment*, the exports under the drawing |
| `birth.js` ○ | Pregnancy and birth: fields, values that cannot be, clinical history, file |
| `segregation.js` ○ | Cosegregation files of shinyseg and COOL: names of the cancers, what is proposed for each person, order of the people, the window |
| `references.js` ○ | INTERGROWTH-21st against its published tables; reference curves of the user: birth by term, growth; kept, shared with the growth assessment |
| `measures.js` ○ | Height, weight, head circumference: visits, SD, corrected age, clinical history; the window with the curve |

**Free text, letters and dictation**

| Suite | What it checks |
|---|---|
| `free_text.js` | `js/text-family.js`, sentence by sentence, `js/free-text-check.js`, then the section of the tool |
| `free_text_places.js` ● | Where each detail was read in the text |
| `free_text_hpo.js` ○ | HPO signs of the family text given to the right person |
| `text_file.js` ○ | PDF, Word and .txt letters (`fixtures/letters/`, made by `make.py`) |
| `voice.js` | Dictation, with a fake microphone playing `fixtures/dictee-fr.wav` |

**Phenotype**

| Suite | What it checks |
|---|---|
| `phenotype_engine.mjs` ● | Reading of clinical sentences, and each expression of `data/hpo-expressions.txt` |
| `phenotype.js` | The *HPO Phenotype* window and `phenotype.html` |
| `phenotype_letter.mjs` ● | The phenotype in the clinical history; `--show` prints the texts |
| `hpo_suggest.mjs` ● | The signs proposed "to check" |
| `icd10.js` ○ | ICD-10 codes |

**Clinical history and report**

| Suite | What it checks |
|---|---|
| `story_english.js` ●, `story_relatives.js` ● | Whole sentences in English; the relatives, in both languages |
| `pregnancy_outcomes.js` ● | Pregnancies in the table, the drawing and the text |
| `report.js` | Word templates (`fixtures/report/`, made by `make.py`) |
| `report_pdf.js` | PDF forms, prescription and consent (`fixtures/report/`, made by `make-pdf.js`) |

**Files**

| Suite | What it checks |
|---|---|
| `exports_and_letter.js` | What CanRisk, PED, GEDCOM, Phenopacket and the clinical history say of a family |
| `fhir.js` ○, `gedcom.js`, `genotree_json.js` ○ | FHIR R4, GEDCOM and pedigree-mcp JSON, written and read back |

The official validators of CanRisk, Phenopacket and FHIR are in [`tests/formats/`](../formats/README.md).

**Growth assessment**

| Suite | What it checks |
|---|---|
| `biometry.js` ○, `biometry_own.js` ○, `biometry_prenatal.js` ○ | WHO, IOTF and Dutch references; the user's own curves; fetal biometry |

`harness.js`, `grid_driver.js` and `drive_new.js` are shared by the suites.

## Corpora

Invented texts with the answer expected, to measure the reading and not only to test it. Write the expected answer of a new text **before** running it, in `nouveaux/`.

| Folder | Content | Run |
|---|---|---|
| `free-text-corpus/` | Family histories in the styles of real letters | `node free-text-corpus/run.js`, which writes `results.md` |
| `hpo-corpus/` | Clinical texts with their HPO signs | `node hpo-corpus/run.mjs -v`; `--nouveaux` for the new texts, `--propositions` for the signs "to check" |

The choices made and their reasons are in the `PLAN.md` of each folder (in French).

## Layout

`layout.js` draws the 21 families of `fixtures/layout/` on the screen and in A4 format. Each one troubles the layout in one way: remarriages, cousins, twins, a large sibship, seven generations. `fixtures/layout/index.json` gives what each one tests and the crossings a good layout should not exceed.

It measures the drawing from the SVG: crossings, lines over a symbol, overlapping texts, partners apart, people missing. A result worse than the reference (`layout-baseline/`) fails.

```bash
node layout.js <url>                     # writes layout-output/, with index.html to compare by eye
node layout.js <url> --only 07,13 --mode a4
node layout.js <url> --update            # new reference, once a change is better
node fixtures/layout/build.js            # after a change of the families
```

## Good to know

- `SHOTS=folder` keeps the pictures of `theme.js` and of `tests/theme_pages.js`.
- Test 4 of `folder_csp.js` is skipped on GitHub, where Chromium closes the page reloaded with a folder.
- The folder picker of Chrome cannot be driven: the tests use the browser's private folder instead.
- Chrome's on-device recognition does not run in a test browser: `voice.js` replaces it by a stand-in; Whisper runs for real.
