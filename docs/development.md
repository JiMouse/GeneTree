# Development

GeneTree is a static site in plain JavaScript, HTML and CSS: there is nothing to compile. The pages use absolute paths, so the site must be served under `/GeneTree/`:

```bash
python3 -m http.server 8000        # from the folder that contains GeneTree/
# http://localhost:8000/GeneTree/
```

- [Layout of the repository](#layout-of-the-repository)
- [Modules](#modules)
- [Rules to keep](#rules-to-keep)
- [Tests](#tests)
- [Publication](#publication)
- [Updating a library, the catalogues or the figures](#updating-a-library-the-catalogues-or-the-figures)
- [Third-party code and data](#third-party-code-and-data)

## Layout of the repository

| Path | Content |
|---|---|
| `index.html`, `tool.html`, `phenotype.html`, `biometrie.html` | Home page, tool, HPO phenotype, growth assessment |
| `docs/` | Patient interface, information for the patient, guide, formats, about; developer documentation (`.md`) |
| `js/`, `css/` | GeneTree's own code |
| `lang/` | Texts and text generation, in French (`*.fr.js`) and English (`*.eng.js`) |
| `data/` | Catalogues (HPO, Orphanet, ICD-10), report templates, images |
| `fhir/` | Definitions of GeneTree's FHIR extensions |
| `models/` | Whisper model of the dictation |
| `package/`, `fonts/` | Third-party libraries and fonts, served locally |
| `scripts/` | Scripts that build the data and the figures |
| `tests/` | Tests |

## Modules

**Family and table**

- `js/main.js`, `js/main_front.js`, `js/hotTable.js`, `js/indexWidgets.js`: families, rules of the table, exports, dialogs
- `js/data-grid.js`: the table, a spreadsheet without dependency
- `js/family.js`: adding, deleting and merging people; `js/checks.js`: what is impossible or unlikely
- `js/oncology.js`: operations, MMR / MSI of the tumours, polyps
- `js/gene-tests.js`: genetic tests, variants and their class, who carries what, what CanRisk and the Phenopacket get
- `js/demo.js`: the two examples

**Drawing** (see [moteur-dessin.md](moteur-dessin.md), in French)

- `js/layout.js`, `js/relationship-geometry.js`: where the people stand, the lines between them
- `js/pedigree.js`: symbols, texts, A4 format, legends
- `js/nodes.js`, `js/node-menu.js`, `js/person-form.js`: clicks on the people, floating menu, record of a person
- `js/history.js`, `js/toolbar.js`, `js/zoom.js`, `js/disease-colour.js`: undo and redo, buttons, zoom, colours
- `js/export.js`: picture, SVG and print

**Files**

- `js/canrisk_file.js`, `js/fhir.js`, `js/gedcom_parser.js`: CanRisk, FHIR R4, GEDCOM
- `js/genotree-json.js`: pedigree-mcp JSON
- `js/segregation.js`: the cosegregation files of shinyseg and COOL, and their window
- `js/folder-storage.js`: the *Folder* menu

**Free text, letters and dictation**

- `js/text-family.js`: `parseFamilyText()` finds the relatives and what is said of them, `planFamilyText()` gives the new table and the preview
- `js/free-text-check.js`: what the preview asks to look at again: the words of the text nothing quotes, the children given to the index case
- `js/text-file.js`, `js/old-word.js`: the text of a PDF, a .docx, a .txt or an old .doc
- `js/voice-dictation.js`, `js/voice-whisper-worker.js`: choice of the engine, Whisper in a Web Worker

**Phenotype**

- `js/phenotype-core.js`, `js/phenotype-letter.js`, `js/phenotype-ui.js`: HPO and Orphanet search, reading of a text, Phenopacket
- `js/hpo-suggest.js`, `js/hpo-suggest-worker.js`: the signs proposed "to check"
- `js/icd10.js`, `js/neurodev.js`: ICD-10 codes, neurodevelopment
- `js/birth.js`: pregnancy and birth, at the top of the neurodevelopment tab
- `js/measures.js`: height, weight and head circumference of a person, their visits and their SD (references of `js/biometry-core.js`)
- `js/birth-reference.js`: size at birth by term (INTERGROWTH-21st), written by `scripts/birth-reference.py`
- `js/references.js`: the reference curves of the user for the whole tool (CSV files read by `js/biometry-own.js`)
- `js/growth.js`: the window of the measurements and the growth curve; `js/growth-chart.js`: the curve, shared with the growth assessment

**Report**

- `js/report.js`, `js/docx-template.js`: tags and templates, a Word file filled in without a library
- `js/pdf-template.js`: a PDF form whose fields have the names of the tags, filled in with pdf-lib

**Other pages**

- `js/user-interface.js`, `js/person-table.js`: patient interface
- `js/genetic-test.js`, `js/gene-panels.js`: information for the patient
- `js/biometry-*.js`: growth assessment and fetal biometry
- `js/home.js`: home page, and the menu bar shared by several pages

**Common**

- `js/version.js`, `js/site-footer.js`: version, foot of every page
- `js/theme.js`, `css/colours.css`, `css/dark.css`: light and dark colours, as variables named after what they colour
- `js/view-settings.js`: the *View* menu
- `js/lang-loader.js`, `js/populate-text.js`: language of the page

## Rules to keep

- **No inline script**: the Content-Security-Policy blocks an inline `<script>` and `onclick="…"` attributes. Scripts stay in `.js` files. Nothing is loaded from another site.
- **Two languages**: every text exists in French and in English, under the same key.
- **Version**: change `js/version.js`, `CITATION.cff` and `package.json` together (checked by `tests/tool-page/release.js`), and the version and the date of the validation on `docs/formats.html` (not checked).
- **Free text**: change the `UPDATED` date of `js/text-family.js` with the rules; it is shown on the page.
- **Validation results**: the numbers on `docs/formats.html` come from `tests/formats/`. Change them with the tests.
- **No patient data**: the repository is public. Test families and letters are invented.

## Tests

The tests drive the pages in a real browser (Playwright), with the mouse and the keyboard, and check what the pages produce.

```bash
npm install --no-save playwright && npx playwright install chromium   # once, in GeneTree/
python3 -m http.server 8000 --directory ..                            # in another terminal, from GeneTree/
node tests/tool-page/grid_features.js http://localhost:8000/GeneTree/tool.html
```

`BROWSER=firefox` or `BROWSER=webkit` runs a test in another browser. Some tests need no browser: `node tests/tool-page/fhir.js`.

| Folder | What is tested |
|---|---|
| [`tests/tool-page/`](../tests/tool-page/README.md) | The tool: table, drawing, free text, letters, dictation, files |
| [`tests/patient-page/`](../tests/patient-page/README.md) | Patient interface and information for the patient |
| [`tests/language/`](../tests/language/README.md) | Change of language on every page |
| [`tests/formats/`](../tests/formats/README.md) | Exported files read by the official validators of CanRisk, GA4GH and HL7 |

GitHub runs them on every pull request (`.github/workflows/tests.yml`): the tests without a browser, all the suites in Chromium, some of them in Firefox and in WebKit (Safari's engine), and the official validators. They run in groups side by side: about 9 minutes.

## Publication

A push to `master` publishes the site on GitHub Pages (`.github/workflows/pages.yml`). After a merge, the code has usually passed the tests in its pull request: the site is published at once. Otherwise (`master` had moved, commit pushed directly, tests not finished), the tests run first, and if one fails the site stays as it was.

## Updating a library, the catalogues or the figures

| What | How |
|---|---|
| PDF.js | Copy `legacy/build/pdf.min.mjs` and `pdf.worker.min.mjs` of `pdfjs-dist` into `package/vendor/pdfjs/`, and write the version in its `README.txt` |
| pdf-lib | Copy `dist/pdf-lib.min.js` of `@cantoo/pdf-lib` into `package/vendor/pdf-lib/` without its `sourceMappingURL` line, and write the version in its `README.txt` |
| Transformers.js | Copy `dist/transformers.min.js` of `@huggingface/transformers`, and `ort-wasm-simd-threaded.asyncify.mjs` and `.wasm` of the `onnxruntime-web` version it depends on, into `package/vendor/transformers/`. Write the versions in its `README.txt` |
| HPO and Orphanet catalogue | `node scripts/build-phenotype-data.mjs --refresh` |
| ICD-10 codes | `scripts/build-orpha-icd10.mjs` |
| Growth references | `scripts/build-growth.mjs` |
| Size at birth (INTERGROWTH-21st) | `scripts/birth-reference.py`, with a clone of [gigs](https://github.com/ropensci/gigs) |
| HPO signs "to check" | `scripts/train-hpo-suggest.py`, then `scripts/train-hpo-suggest-filter.mjs`. An expression added to `data/hpo-expressions.txt` is used at once, without training |
| Figures of the guide | `node scripts/guide-figures.js`, when the interface changes |
| Video of the guide | `node scripts/guide-video/film.js`, when what it shows changes. It films the tool itself, step by step as written in `scripts/guide-video/story.js`, captions included. What it needs is at the top of `film.js`. Each new video adds about 5 MB to the repository for good: once per release is enough |

GitHub refuses files of 100 MB or more: this is why the dictation uses Whisper *base* and not a larger model.

## Third-party code and data

GeneTree's own code is under the [GPL-3.0](../LICENSE) licence. The following keep their own.

| Library or model | Licence |
|---|---|
| jQuery 3.7.1, jQuery UI 1.13.3, Bootstrap 3.4.1, Inputmask 5 | MIT |
| d3 5.16 | BSD-3-Clause |
| Font Awesome 4.7 | SIL OFL 1.1 (font), MIT (CSS) |
| PDF.js (Mozilla) | Apache-2.0 |
| Transformers.js (Hugging Face) | Apache-2.0 |
| ONNX Runtime Web (Microsoft) | MIT |
| Whisper *base* (OpenAI) | MIT |
| INTERGROWTH-21st size at birth, from the coefficients of [gigs](https://github.com/ropensci/gigs) (London School of Hygiene & Tropical Medicine; Villar et al. 2014, 2016) | GPL-3.0 or later |

The first GEDCOM reader started from [tmcw/gedcom](https://github.com/tmcw/gedcom) (Tom MacWright, ISC); it has since been rewritten.

| Data | Source |
|---|---|
| Phenotype terms | [Human Phenotype Ontology](https://hpo.jax.org/); French names from [HPO translations](https://github.com/drseb/HPO-translations) and CISMeF |
| Rare diseases, links to ICD-10 | [Orphadata](https://www.orphadata.com/), Orphanet, © INSERM 1999, CC BY 4.0 |
| French ICD-10 labels | CIM-10 FR à usage PMSI, ATIH |
| Height, weight, BMI before 2 years, head circumference to 5 years | WHO, R packages [anthro](https://github.com/WorldHealthOrganization/anthro) and [anthroplus](https://github.com/WorldHealthOrganization/anthroplus) |
| BMI from 2 years | IOTF (Cole and Lobstein, 2012), R package childsds (M. Vogel, GPL-3) |
| Head circumference | Dutch growth study of 1997 (Fredriks et al., 2000), R package AGD (S. van Buuren, GPL-2 or GPL-3) |
| Fetal biometry | WHO fetal growth charts (Kiserud et al., PLoS Med 2017), CC BY 4.0 |
