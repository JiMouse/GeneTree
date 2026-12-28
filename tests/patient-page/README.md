# Patient page tests

The tests drive the patient interface (`docs/patient.html`) in a real browser, the way a patient fills it in: clicking the buttons, picking from the cancer list, typing then Tab. The date and `Math.random` (disease colours) are fixed, so every run is reproducible.

## 1. Bug tests (`bugs.js`)

19 tests, one per fixed bug: no carry-over between groups of relatives, a cancer answered "no" is not sent, correct ages and years of diagnosis, clearing an age, text in an age field, clickable labels, relatives' names, the English wording, deceased relatives, no answer ticked in advance and the sex asked for before the file is made, "Je ne sais pas" and a cancer without its type said in the comment, a year of diagnosis without a year of birth, the answers kept when the page is loaded again and *Effacer mes réponses*. The three before the last: a date, an age, a year or a diagnosis that cannot be true is neither on the drawing nor in the file as an age or a year; the comment gives it to the doctor as typed. The very last: when the file is asked for, the answers to check are listed, each with the way to its field; corrected or sent as they are.

## 2. Questionnaire (`questionnaire.js`)

27 tests (the last seven: the questionnaire of general genetics, half-brothers and half-sisters, an age before one year in months, weeks or days, an ongoing pregnancy and the miscarriages of the parents, "Suite : …"): the cards appear as soon as the number of relatives is given (no dialog), default names that follow the sex and are numbered per sex (Sœur 1, Frère 1, Sœur 2), fewer relatives (confirmation before removing filled cards), the cancer questions and the single "age or year of diagnosis" field, parents and grandparents, uncles and aunts with a second cancer, age and year of birth calculated from each other, the warnings (year of birth, diagnosis, date of birth), the patient's own cancers ("another cancer?"), a cancer that is not in the list ("Autre, précisez"), a group answered "no", the comment at the end, the language switch, and what a whole family sends to the pedigree.

## 3. Live pedigree (`live.js`)

15 tests: the pedigree is drawn at load and follows the answers without any button, every relative is joined to his/her parents (also in the file opened in the tool), it is drawn as in the tool (names under the symbols, no text on a line), the legend of the diseases is under it, no alert while typing, it is a preview (no editing buttons), a whole family fits in the drawing, on a wide screen the page takes the whole width and the pedigree column (with its buttons) fits the screen, at the top and while scrolling, on a phone it is below with a "Voir l'arbre" button, and a single file, the GeneTree file, is downloaded, named after the patient (accents removed), with the last answer even when the download is asked for at once.

## 3b. Light and dark (`theme.js`)

6 tests: light until something is chosen, the button (light, dark, automatic), the choice kept and the answers too; the button in English and in the bar of a phone; the pedigree the same in both themes, the paper always light; in the dark theme, on a computer and on a phone, in every part, the menu, the list of cancers and the warnings, no text with a contrast under 4.5 (3 for a large one) and no part left pale (`tests/readable.js`, shared with the tool). `SHOTS=folder` keeps the pictures.

## 4. Information for the patient (`genetic_test.js`)

16 tests of `docs/genetic-test.html`: the same texts in French and in English, the QR codes, every screen of the three situations at the width of a computer and of a phone (no error, nothing wider than the page, nothing missing), the title before the drawing on a phone, the organs of the human body, the genes of each indication, the share of children drawn, their number (1 to 5) and their labels, the questions of the consent form for an adult and for a child, nothing kept in the browser but the language (and the colours, once chosen) and no request to another site, the automatic, light and dark colours, the consultation mode, the keyboard, the A4 print, the box of the home page.

## Run

```bash
npm install playwright            # once
npx playwright install chromium   # once
python3 -m http.server 8000       # in another terminal, from the folder that CONTAINS GeneTree/
cd GeneTree/tests/patient-page

node bugs.js http://localhost:8000/GeneTree/docs/patient.html
node questionnaire.js http://localhost:8000/GeneTree/docs/patient.html
node live.js http://localhost:8000/GeneTree/docs/patient.html
node theme.js http://localhost:8000/GeneTree/docs/patient.html
node genetic_test.js http://localhost:8000/GeneTree/
```
