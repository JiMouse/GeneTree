# Features in detail

The exact behaviour of each part of GeneTree, for those who want more than the [guide](https://jimouse.github.io/GeneTree/docs/guide.html). What each file format carries, and how the exports are validated, is on [Formats, validation and data](https://jimouse.github.io/GeneTree/docs/formats.html). Menus and buttons are given by their English names.

- [Creating a family](#creating-a-family)
- [Table](#table)
- [Free text](#free-text)
- [Pedigree](#pedigree)
- [Diseases, phenotype and measurements](#diseases-phenotype-and-measurements)
- [Clinical history](#clinical-history)
- [Consultation report](#consultation-report)
- [Files](#files)
- [Printing](#printing)
- [Display](#display)
- [Other pages](#other-pages)

## Creating a family

- *New family* creates a standard or custom structure. *Open*, or a file dropped on the page, reads a family. *Examples* opens one of two invented families: a BRCA1 breast and ovarian cancer family, complete for CanRisk, with the name and date of birth of the consultand and the pathogenic variant of her mother, to try the prescriptions and the reports; and a child with HPO signs and his parents, for the Phenopacket.
- *Folder* saves the families in a folder chosen once, for example on the hospital network, and opens them from it. Choose a subfolder (`Documents\GeneTree`): the browser refuses the Documents, Downloads and Desktop folders themselves. Chrome and Edge only; Firefox and Safari can open a folder read-only. See [Privacy](privacy.md#saving-in-a-folder).
- A person added gets the next number as *Id.*, kept from then on, a name that says their place in the family ("Uncle pat"), and the row after the person they were added to. This is the same from the table and from the drawing.

## Table

- Keyboard editing, copy and paste with Excel, rows moved by dragging, lists for sex and options, a cancer or HPO picker for diseases.
- Undo and redo (Ctrl+Z, Ctrl+Y) also cover people added, a branch deleted, a row moved and a free text added.
- While someone lives, the age and the year of birth follow each other. Both typed a year apart (45, born in 1981, before the birthday), both are kept. A year worked out from the age is not told as a fact: not in the clinical history nor on the drawing, in grey in the record, “ABT” in GEDCOM, and the age instead of it in FHIR.
- An age worked out from a year of birth alone is *about*: born in 1970, someone is 56 or 57 in 2027. With the full date of birth, or an age typed, it is exact.
- The year of a diagnosis is told by the clinical history when it was given (in the table, the record, the questionnaire or a letter), never worked out from the age. When the year of birth is corrected afterwards, the age at diagnosis is worked out again from that year, unless it still agrees with it within a year or was typed without a year.
- *About*, under the age in the record: “~30 ans” under the symbol, “environ 30 ans” in the text.
- When *Deceased* is ticked, the age of today is emptied, to be replaced by the age or the year of the death.
- A brother, a sister or a child of unknown sex is a person, not a pregnancy. An ongoing pregnancy is said in the *Option* column, or added from the menu of a person.
- **A table that cannot be drawn** gives the reason, and the previous drawing is kept: one parent only (both or none), an *Id.* missing or used twice, a father who is not a man or a mother who is not a woman, a couple that ties two generations.

## Free text

Beta. The text is read in the browser, by rules, without any model or server, in French or English.

- **What is read**: siblings, half-siblings, children, parents, grandparents, uncles and aunts, and the children of a named relative; their diseases and ages at diagnosis, death, twins, the size of a sibship, genetic results, first names, operations; an ongoing pregnancy, its term, the sex of the fetus and twins expected; the identity of the consultand. For example: "Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. Sa mère : K ovaire à 52 ans, DCD à 60 ans."
- **Operations, MMR / MSI and polyps** go to the *Cancer genetics* part of the record, not to the comment:
  - mastectomy, salpingo-oophorectomy, oophorectomy, salpingectomy, hysterectomy and colectomy, with the side, the age (or the date, turned into an age) and the aim when it is written. Any other operation stays in the comment; one that is planned, offered or refused too, with that word.
  - the proteins lost and kept, the microsatellites, BRAF V600E and the methylation of MLH1, on the cancer they are said of. For a person with several cancers, when the text does not say which one, they stay in the comment. "dMMR" with no protein named is written in the comment. A test asked for, awaited or not done is not a result.
  - the number and the kind of the polyps, as written ("une trentaine de polypes adénomateux").
- **Several people counted, then described one by one** ("trois enfants : Paul, 35 ans, Julie, 32 ans, et Marc, 28 ans"): what follows each age is of that person, when as many are described as were counted. A first name already given says which one ("Sa fille Julie…").
- **A relapse or metastases** with an age or a date ("récidive à 55 ans") are written in the comment: the age at diagnosis stays that of the first cancer.
- **A letter about someone else**: another date of birth, or another name, than the consultand of the pedigree is said above the preview, and nothing is added before the answer. A letter already added is emptied when another family is opened. A file opened after a letter takes its place: open the file first, and the question asked before says so.
- **Check before adding**: *Analyse* shows what will be added or changed, and *Add to the pedigree* applies it. A click on a detail of the preview selects the words it was read from. What cannot be placed (a relative without a side, a cousin with no parent named) is listed, for entry by hand.
- **Load a letter**: PDF, Word (.docx, or .doc from Word 97 to 2003) or .txt, 20 MB and 50 pages at most. The lines of a PDF are put back into paragraphs, without page numbers and footers. A scanned PDF has no text and is refused; a scanned page among the others is named. RTF, Word 95 and older, and files with a password are refused, with what to do.
- **Dictate**: the voice is turned into text on the computer, by Chrome's on-device recognition (Chrome 139 and later) or by Whisper *base*, run in the browser. The list beside the button forces Whisper, often more precise. The text is added at the cursor, to be corrected before *Analyse*. With Chrome's engine, "virgule", "point à la ligne", "à la ligne" and "nouveau paragraphe" are written as punctuation.
- **HPO signs to check** (beta, in the *HPO Phenotype* window and on its page): below the signs read by the rules, a small model run in the browser proposes signs for typing mistakes ("amyotrofie") and unusual wordings ("fuit le regard"). Each one stays on *Ignore* until the clinician chooses.

## Pedigree

### Adding and editing

- A click on a person opens a floating menu (add a relative, a twin, a pregnancy, a disease; merge; delete) and the record of the person. *Cancer genetics* and *Neurodevelopment*, at the top of the record, open the detailed form. A partner, a child or a pregnancy is offered once the sex of the person is given.
- **Two women, two men**: *Partner, same sex*, or *Link to an existing partner*. The tree holds the genetic parents: a child of both is an adopted one (dashed line), a child by donation or surrogacy is tied to one of them and to the donor or the surrogate (Bennett 2022, figure 5). *Add a pregnancy* adds that donor.
- **Couples**: up to five partners, with the choice of the partner for the next child; *Partner, no children* (Bennett's barred line); *Infertility* in the record of either partner, or in the Option column (two bars), with the reason under the bar for both; *Divorced / separated*; *Consanguineous*, drawn without ticking it when the tree shows it. *Link to an existing partner* ties two people of the tree, such as two cousins; a couple that would tie two generations already following each other is refused, as it cannot be drawn.
- **Pregnancies**: ongoing ("P" in the symbol, a diamond, or a square or a circle when the sex of the fetus is ticked in the record), miscarriage, termination, stillbirth and ectopic pregnancy, with their term. *End of the pregnancy* turns an ongoing pregnancy into a birth or a loss in one click. From a child under 12, the pregnancy proposed is the one of the mother.
- **Consultand, index case and carriers**: the consultand is the person seen, with an arrow. Several people can be seen together; the files, the clinical history and the letters are about one of them, and one click in the record of another passes them to his or her name. The index case, when it is ticked, is the first affected person of the family who came to medical attention: the arrow has a P (Bennett). A carrier has half of the symbol hatched, one hatching for each gene with a positive test, named in the legend; beside a disease or another gene, each has its section (Bennett 2022). "Obligate carrier", in the files saved before, is read as a carrier. The copy number is written above the symbol.
- **Outline of a symbol**: in the mode Onco, thicker for who has an age and a year of birth, which CanRisk asks for. In the mode HPO and on the patient's page, the same for everyone.
- **Donors and surrogates** (Bennett 2022): D in the symbol of a donor of eggs, sperm or an embryo, S in that of a surrogate, both in the legend. A donor and the other parent of the child are not a couple: no line joins them, one line of descent leaves each of them. A child has two people above him or her at most: a third one (the partner who carries an egg donated by someone else) is written in a comment.
- **Several people in one symbol** (Bennett 2022): *People in this symbol*, in the record of a relative, takes a number from 2 to 99, or *n* when it is not known. They are alike: what is entered (sex, age, disease) is said of each. Not for someone with a partner, a child or a twin, nor for a consultand; *Separate into 3 people*, in the menu, makes them ordinary relatives. The clinical history counts them ("trois frères"). Their numbers follow ("II-3–5"). In the CanRisk, BOADICEA, GEDCOM, PED, FHIR and Phenopacket files each is written as a person of his or her own; for *n*, one person, which the message after saving says.
- **Gender identity** (Bennett 2022): the symbol follows it (a square for a trans man, a circle for a trans woman, a diamond for someone non-binary), and the sex assigned at birth is written under the symbol, AFAB or AMAB, explained in the legend. *Sex* is then the sex assigned at birth, read by CanRisk, the parents and the list of cancers; the record warns when the two cannot go together. The clinical history and the letters say "he" of a trans man and "she" of a trans woman, except of a relative who is a parent in the tree. UAAB (unassigned at birth) is not offered.
- **Adoption and twins**: brackets for an adopted person, with an arrow for one adopted out; *Twins* makes a brother or a sister already in the family a monozygotic or dizygotic twin, or a twin whose zygosity is not known (*Jum?* in the Option column, "?" between the two lines, Bennett 2022). Twins of whom a free text says nothing more are read so, unless they are a boy and a girl; the CanRisk file only marks monozygotic twins. Twins share their date of birth.
- **Genetic tests**: any gene, targeted or whole gene, positive, negative, VUS or pending (the default), with the variant, its ACMG class, the technique, the year and the number of repeats; and the analyses that are not of one gene (microarray, exome…). A person with a positive test and no disease or sign entered has a vertical line in the symbol (Bennett 2022: asymptomatic or presymptomatic carrier), with the genes in the legend. See [Genetic tests of the family](#genetic-tests-of-the-family). *Cancer panel, Nancy*, once negative, counts for nine genes in the CanRisk file.
- **Merge with…** makes one person of two entries: you choose who is kept and which value to keep when they differ. A merge that makes no sense (a man and a woman, an ancestor, the other parent of a child) or that could no longer be drawn is refused, with the reason.
- **Deleting**: with the person go their descendants. The consultand and their ancestors cannot be deleted.

### Moving around

- Drag a person to move them. Shift+click or Ctrl+click selects several, Shift+drag draws a selection box, Delete deletes the people selected after a question. *Rearrange* puts everyone back.
- Arrow keys: ↑ father (Shift+↑ mother), ↓ first child (Shift+↓ all the children), ← → brothers and sisters.
- The block of text of a person, outlined under the mouse, can also be dragged when it covers a line; a double-click puts it back.
- Zoom with Ctrl + wheel, or the wheel alone in the *Drawing mode* and in full screen.

### Settings of the drawing

In the *View* menu, kept in the browser: generation numbers (I, II, III), siblings sorted by birth order, a person drawn twice to avoid a crossing (Bennett), the legend on the drawing (it can be moved; [which variant](#genetic-tests-of-the-family) was found is in it), the horizontal spacing (60 to 200 %).

Symbols are moved apart, by 30 % at most, when two texts side by side would touch.

### Checks

A *Checks* button appears above the drawing, with a count, when something is impossible or unlikely: two people with the same name, a child born before a parent or in the same year, a parent under 12 or a mother over 55 at a birth, a child born after the death of a parent, a person over 120, an age at diagnosis above the age, an age at diagnosis that does not agree with the year of the diagnosis and the year of birth, an age that no longer agrees with the birth (to the day when the full date is known). Nothing is changed; a click on a line opens the person.

A family opened again after a birthday keeps the ages that were typed, on the drawing and in the clinical history: the button says so. The CanRisk and BOADICEA files take the age of today from the full date of birth, when there is one.

### Genetic tests of the family

A *Tests* button appears above the drawing as soon as someone has a test, with the number of results pending. It lists every test, those pending first, then, for each variant, who carries it, who was tested without it, and whether it was found in the parents when both were tested. Nothing is concluded from it.

- **Class and result agree**: class 4 or 5 is positive, class 3 is a VUS, class 1 or 2 is negative. The class belongs to the variant: changed for one person, or in the list, it changes for everyone who was tested for this variant ("c.68_69delAG" and "NM_007294.4:c.68_69del p.(Glu23Valfs\*17)" are the same).
- **A result pasted as the laboratory wrote it**, "NM_000059.4(BRCA2):c.68_69del p.(…) class 5", in the box where a gene is added: the gene, the variant, the class and the answer ("absent", "awaited"…) are read. Anything else written is kept as a remark. Without a gene, the one of the same variant in the family is taken, else it is asked for.
- **A relative tested** for the variants found in the family: each one is offered in the record with *Present*, *Absent* and *Pending*, one click each. The same is done for anyone from the list of the family. The test is targeted, with this variant and its class.
- **Several variants**, of one gene or of several: each has its own line and its own answer. For one gene, the variant that the person carries is the one written in the CanRisk and BOADICEA files; while the answer for one of them is awaited, a negative one is not written.
- **A panel, an exome or a genome** finds something or not ("RAS" in French). A variant written there with its gene is put with this gene. For the families saved before, a button in the list does it.
- **The cancer panel of Nancy**, marked "Nothing found", is written as a negative search of BRCA1, BRCA2, PALB2, CHEK2, ATM, RAD51C, RAD51D, BRIP1 and BARD1 (`NANCY_GENES`, `js/gene-tests.js`) in the CanRisk and BOADICEA files. The record says so, and the *Genes* tab shows it. The drawing and the clinical history name the panel only. A test written for one of these genes comes first.
- **On the drawing**: "BRCA1+", "PALB2 VUS", "ATM en cours", "HTT+ 17/42", "PEX1+ hom" (homozygous). The name of the variant is in the clinical history and in the legend: "Variation BRCA1", then "NM_007294.4:c.68_69del" and "p.(Glu23ValfsTer17)". The legend names the variants found in the family, a VUS included, not a benign one.
- **Two variants of the same gene** are numbered in the legend and under the symbols: "CFTR+ (1)" for one parent, "CFTR+ (2)" for the other, "CFTR+ (1, 2)" for the child. Without the legend, there is no number.
- **CanRisk and BOADICEA**: these files have no code for a VUS, and CanRisk reads a negative test as the absence of a potentially pathogenic VUS ([Easton et al., 2026](https://doi.org/10.21203/rs.3.rs-10342247/v1)). A VUS, and the negative targeted search of a VUS, are written as not tested, and a message says so.
- **Phenopacket**: the variants found, with their ACMG class. Their contribution to the disease is left unknown, and the disease of this interpretation is the general term "Disease or Disorder". When the file is written, a message says what is not in it.
- **Open in variant-toolbox**, under a variant in the record and in this list, opens it in [variant-toolbox](https://jimouse.github.io/variant-toolbox/), another site, with its class when it is 3, 4 or 5 (variant-toolbox shows 3 otherwise). Only the gene or the transcript, the variant and the class are in the address ([Privacy](privacy.md#what-stays-where)). Without a transcript in the result, variant-toolbox counts on the MANE Select transcript of the gene. There is no link for what it does not read: a deletion of exons, a protein change alone, two alleles in brackets, an Ensembl or LRG reference, a result said to be on hg19. A genomic position is read on hg38.
- A result written only in a comment ("BRCA2+") is not in this list.

## Diseases, phenotype and measurements

- **Adding a disease**: one field takes any disease, with suggestions or free text, and an age or a year of diagnosis. Before anything is typed, it offers the diseases of the family and, outside the Onco mode, the neurodevelopmental diagnoses; once letters are typed, also the common cancers, HPO and Orphanet, in every mode. The same disease with another age is a second diagnosis. An HPO or Orphanet term is also recorded in the phenotype of the person.
- **Sections of the record**: a click on the title of a section folds or opens it. The choice is kept in the browser for every person: with the diseases folded, the sections below them are at hand. A folded section says how many things are filled in it, and its warnings stay in view. Pregnancy, consultand and measurements are folded while they are empty. The diseases of the legend that nobody has in the family are under one line, *Cancers of the list* or *Other diseases of the list*.
- **No disease**: under the diseases of the record, *No known disease*, *No cancer* (Onco mode) and *Explored, normal*, with the age and the kind of the work-up ("bilan normal à 45 ans" under the symbol). A free text that says "en bonne santé" or "healthy" ticks it.
- **Source of a diagnosis**: the icon beside a disease of the person says whether the report was seen ("*" on the drawing) or the disease was told by the family.
- **Colours**: a click on the colour of a disease, in the legend or the record, changes it. Colours are kept in the GeneTree file. *Patterns instead of colours* is for a black and white print.
- **Changing the language** keeps the family: the cancers, the HPO signs, the rare diseases, the options and the terms of pregnancy follow, in the table, on the drawing and in the comments that GeneTree wrote. What was typed freely stays as it is.
- **Onco and HPO modes** choose the list of diseases offered and the exports in view. In the HPO mode, the record lists no cancer that nobody has, nor the oncology part and the cancer panel, unless they are filled in; outside the Onco mode, a button above the diseases opens *HPO phenotype*. Outside cancer genetics, the clinical history says neither "prédisposition familiale" nor "pathologie cancéreuse".
- **Cancer genetics** (detailed form), in four tabs:
  - *Risk factors* (women) and *Genes*, as the CanRisk file takes them.
  - *Anatomopathology*: the receptors of a breast cancer (women); for each cancer of the person, the four MMR proteins, the microsatellites, BRAF V600E and the methylation of MLH1; the polyps, in free text. The *MSS* button marks the four proteins retained and the microsatellites stable in one click (a second click empties them). Two cancers of the same organ are two tumours. The results are told, nothing is concluded from them.
  - *Operations*: type, side, age or year, aim (risk reduction or treatment), details. For CanRisk, both ovaries or both breasts removed are written for the consultand; the tubes alone are not.
  - The operations and the MMR / MSI are in the clinical history, not on the drawing, unless *Operations and MMR / MSI under the symbols* is ticked in the *View* menu.
- **Pregnancy and birth** (detailed form, top of *Neurodevelopment*; each part is folded when empty):
  - *Pregnancy*: nuchal translucency, trisomy 21 screening, NIPT, scans, sampling and its result, fetal signs, exposures (alcohol, tobacco, drugs, valproate, other medicine), disease of the mother.
  - *Birth*: term, delivery, weight in grams, length, head circumference, Apgar at 1, 5 and 10 minutes, neonatal period.
  - They are in the clinical history of the consultand, but not the notes. A value that cannot be (a weight in kilograms) is marked and not told. No sign is added to the phenotype.
  - The SD at birth are given for the exact term, from 24 weeks to 42 weeks and 6 days, and written with the name of the reference: INTERGROWTH-21st (international standards; few children under 28 weeks, to be read with caution), or curves of your own such as AUDIPOG (*Reference curves*, below).
  - They are kept in the GeneTree file and are not in the CanRisk, FHIR and Phenopacket files.
- **Neurodevelopment** (detailed form): milestones, diagnoses, assessments (Bayley, WISC, WAIS, Vineland), regression, schooling, functional level. The diagnoses ticked are also diseases of the person; each has an HPO code, recorded with the sign as soon as the box is ticked (the coordination disorder: HP:0002312, Clumsiness, as HPO has no term for it). The height, weight and head circumference of the last visit can be entered there too: they are the measurements of the record.
- **Measurements**: height, weight and head circumference, with their SD at the age of the day they were measured. Without the full date of birth the SD are marked approximate (≈). There is no SD for the weight after 10 years, nor for the BMI of an adult.
  - Every visit is kept. A value typed over the one of an earlier day is a new visit, of today; the record says so, and a button tells it was a correction. A value typed in an empty field keeps the day.
  - *Measurements and curve*, in the record: all the visits in a table, with the age and the SD of each, to type those of a health record in one go; the growth curve (height, weight, BMI, head circumference), with the target height when the heights of both parents are in the pedigree.
  - A child born before 37 weeks (term entered in *Pregnancy and birth*) is compared at the corrected age, to 40 weeks, until 2 years. Before the term, no SD is given.
  - *Growth assessment* opens that page with the last visit and the one before. The values are handed over by the browser, not in the address, and are not kept.
  - *Reference curves* (menu *View*): your own curves for the whole tool, one CSV file for growth and one for the size at birth by term, instead of those of GeneTree, such as curves that GeneTree may not publish. The files are read on the device and kept in the browser until they are removed; they are never sent, nor written in the file of a family. A blank file to fill in is given. The text names the curves it uses. At the ages that a growth file does not cover, the curves of GeneTree are used; out of the terms of a birth file, no SD is given. The growth assessment shares the growth file. Format in `js/biometry-own.js`.
  - CanRisk reads the last visit. The height and the head circumference of an adult stay with it.
  - The clinical history gives, for a child, the day, the age that day and the SD of each measurement; for an adult, the SD of the head circumference, that of the height from 2 SD, and the day when it is not today. Without the day of the measurement, no SD is written.

## Clinical history

- Written from the table, in French or English: the consultand, the parents, the grandparents when something is known of them, their brothers and sisters with their children, and any more distant blood relative with a disease.
- Of a parent, it writes that there is no cancer or no notable disease **only when it was entered**: the boxes *No known disease* and *No cancer* of the record, the answer “No” of a patient, “in good health” in a letter. *Explored, normal result* is told with the age. Nothing entered: “medical history not documented”.
- A parent who is a donor is “the sperm donor”, not “her father”. A half-brother born of a donation is told as such. Twins of whom the same is known are told together.
- Outside cancer genetics, a consultand with a disease or a sign is not said to come for the variant found in a relative.
- What a patient did not answer, or could not know, and the patient's own words are not in the text. They are listed above it, *To go over with the patient*, and not copied with it. The patient's own words are in the table too, and not on the drawing.
- It says when the parents, or the consultand and the partner, are related, and gives the diseases of the partner and of the partner's relatives. Children of several unions are told apart.
- The cause of a death is written only when the free text gives it, or when the disease was found at the age of death.
- **Corrected by hand**, the text is left as it is. A message says when the family has changed since; *Rebuild text* writes it again.

## Prescription

The section before the report fills in test requests and consent forms, as PDF forms. The page of the hospital is not changed: fields are put over it once, with Acrobat Pro or LibreOffice, and the name of each field is a tag, with or without braces.

| Field | Name | Result |
|---|---|---|
| Text | `last_name`, `date_of_birth`, `conditions \| none known` | A fact of the pedigree, or the default text |
| Text | `prescriber licence` | A box to fill in once: a name that starts with `prescriber` (`prescripteur`) is kept on this computer for all the families |
| Check box | `if Breast \| breast` | Ticked beforehand when the pedigree holds what follows the bar, to be checked |
| Check box | `if Breast \| breast + no familial variant` | Ticked beforehand when both hold |
| Check box | `EDTA blood` | Any other name: a box for the user to tick |
| Any | `_time` | Starts with `_`: left as it is, to fill in in the PDF |

- A text that does not fit is written smaller, down to 6 points. Below that it is not written, and the page says so: it is never cut.
- The PDF made can still be corrected in a PDF reader. Signature fields, buttons and radio buttons are left as they are.
- The letters are those of Western Europe. Others lose their accent (ş becomes s), and the page says which fields to check.
- A name of a field has no full stop. A PDF with a password is refused.
- Each section has its own list of templates, Word or PDF. The gene, the variant, the prescriber and the boxes typed in one serve the other.

## Consultation report

GeneTree gives the facts, your Word template (.docx or .dotx) gives the words. The report is made in the browser. Tags go between double braces:

| Tag | Result |
|---|---|
| `{{last_name}}` or `{{nom}}` | A fact of the pedigree. The page lists them all, with their value |
| `{{clinical_history}}` or `{{commentaire}}` | The whole clinical history, with your corrections |
| `{{cancers \| no known cancer}}` | The words after the bar are used when the pedigree has no value |
| `{{sex: his \| her}}` | The words for a man, for a woman and, if given, when the sex is not known |
| `{{familial_variant}}` or `{{variation_familiale}}` | The variant found in a relative, from the positive genetic tests. The name of the variant is the one of these tests, or is typed |
| `{{name of the index case}}`, `{{relationship to the index case}}` | A box, filled in beforehand when someone is ticked *Index case* in the pedigree, to be checked |
| `{{referring doctor}}` | Any other name becomes a box to fill in |

A tag without a value stays in the report, on yellow. The person seen is the consultand. Chrome and Edge keep a link to each template, the other browsers a copy. Examples are in [`data/report-templates/`](../data/report-templates/).

## Files

The table of the formats and their versions is on [Formats, validation and data](https://jimouse.github.io/GeneTree/docs/formats.html). Some rules to know:

- **GeneTree JSON** is the only file that keeps everything.
- **CanRisk and BOADICEA** leave out pregnancies, people of unknown sex and people with no blood link to the consultand, adopted people included, because CanRisk refuses a whole file for one of them. Without a year of birth, CanRisk also refuses a relative with a cancer: for the deceased, GeneTree asks for it, with an estimate, and in the same window for the living ones whose age is not known, without an estimate. These years go in the file only. An adopted consultand is written without the adoptive family. A message names the people left out who have something to tell. The names typed are replaced by the place in the family, unless *Write the names entered* is ticked.
- **Cosegregation** (*Export … › Cosegregation*, or under a variant in the *Tests* list): the file of the family for [shinyseg](https://chrcarrizosa.github.io/shinyseg) (any disease) or [COOL](https://bjfenglab.org) (cancer genes), which compute whether a variant follows the disease (PP1 / BS4). GeneTree computes nothing.
  - A window shows what the file will say of each person: status, age, variant present, absent or not tested. Each one can be corrected there; the pedigree is not changed.
  - The user chooses the first person tested positive, proposed when a single carrier had the whole gene read. For shinyseg, the user also ticks the diseases that the gene can cause: none is ticked beforehand. COOL reads the first cancer of each person, whatever it is.
  - "Unaffected" is proposed when none of these diseases is entered and the age is known, "unknown" without an age. To be checked, and said beside the person: an age at diagnosis missing, a cancer without its site, an uncertain diagnosis, a risk-reducing operation, monozygotic twins (shinyseg has no field for them).
  - shinyseg computes only when the first person tested positive is affected: GeneTree says so instead of writing the file.
  - The parents are written before their children and the people numbered from 1, because shinyseg finds a person by the position in the file. An age over 100 is written 100 for shinyseg, which reads nothing above.
  - Same people as in a CanRisk file: no pregnancy, no one of unknown sex or without a blood link. Those left out who have something to tell are named.
- **PED**: the status is 2 for a person with a disease or an HPO sign, 1 for someone said to have none (*No known disease*, *No cancer* or *Explored, normal* in the record), 0 (unknown) for the others: nothing entered does not mean healthy. An adopted child is written without the adoptive parents, since a PED file expects the biological ones; a message names them. PED is written (`.ped`), not read: opened, it is refused with that reason, as a Phenopacket is, and not taken for a letter.
- **A year of diagnosis without a year of birth** (the patient's questionnaire) stays a year in the FHIR, Phenopacket and pedigree-mcp files, never an age.
- **GEDCOM**: a child with one known parent gets the other one, unknown, because the drawing needs both or none. The full date of birth is written when it is known. The medical data are not in it, and a message says so. The surname of the consultand is between slashes, as the format asks. A file read gives the age of the living from their birth ("ABT" and a year alone: about).
- **Names of the files**: every file carries the name of the consultand, when there is one, and the day.
- **FHIR R4**: a Bundle with the consultand as a Patient and a FamilyMemberHistory for each person. The copy number of a carrier is written, and the surname and first name of someone whose name is the one in the table, so that a file opened again tells the same family. Excluded signs and suspected diseases are not written, since a FHIR condition is something the person has, nor are the genetic tests: a message says what was left out. A sign of the record that is also in the table is one condition. GeneTree's own extensions are defined in [`fhir/`](../fhir/). The files of [Open Pedigree](https://github.com/phenotips/open-pedigree) (GA4GH Pedigree profile) are read.
- **[pedigree-mcp](https://github.com/zzgael/pedigree-mcp) JSON**, version 1.x: read and written. What GeneTree does not use is kept and written back; an answer it cannot hold is not guessed.

## Printing

- *Print* uses one A4 page in landscape: the tightest spacing with no label overlapping, generations spread over the height left free. *A4 format (print preview)*, in the *View* menu, shows it on the screen, with the size of the text once printed, flagged under 7 pt.
- The menu beside *Print* chooses the labels (names, Bennett numbers such as II-3, or none), hides the default names, and adds a legend at the foot of the page for the people with a disease or a comment ("ca. sein à 40 ans"), in 9 pt.
- What the drawing cuts is written in full at the foot of the page, the legend ticked or not: a long comment ("bilan cardiologique…"), the HPO signs only counted ("+ 2 signes HPO"). Someone without a name is found by the number (III-3).
- The legend of the diseases goes in a free corner of the page.
- *Comments* shows or hides the comments under the symbols.

## Display

- The *View* menu shows or hides each part: free text, table, pedigree, clinical history, report. A hidden part stays in step with the others.
- The *Drawing mode* shows the pedigree alone, as large as the window, with the record of the person on its right. The free text and the clinical history open there in a window.
- *Hide all the names* takes every name off the drawing, the picture and the print; the files saved keep them.
- The pages are light, dark or automatic. The pedigree stays on white, as it is printed.

## Other pages

### Patient interface

[docs/patient.html](https://jimouse.github.io/GeneTree/docs/patient.html) is a form the patient fills in before the consultation, on a computer or a phone, with the pedigree drawn beside it. The patient downloads a file and sends it to the practitioner, who opens it in the tool.

- Two consultations: a risk of cancer, or [another reason](https://jimouse.github.io/GeneTree/docs/patient.html?consultation=generale) (the link to give for general genetics).
- “About 30” is an answer: a box beside the age, or the word typed in the field.
- Children of several unions: from two children, the page asks whether they have the same other parent, then which one for each.
- General genetics: miscarriages, terminations for medical reasons and stillborn children, with the term and the reason.
- Once the file is saved, the page gives its name, where it usually is and what to do with it, with a button to share it on the phones that can. The page sends nothing itself.
- The file is read in the language of the tool, whatever the language of the patient.
- A question left without an answer (“cancer: not answered”) is listed beside the clinical history, not drawn nor printed, and goes once it is answered in the table, the record or a letter.
- An answer that cannot be true (an age of 250) is pointed out, not drawn, and given to the practitioner as typed, in the comment.

### Understanding my genetic test

[docs/genetic-test.html](https://jimouse.github.io/GeneTree/docs/genetic-test.html) explains DNA, inheritance, the tests, their results and consent, in pictures, to show during the consultation and to read again at home.

- Three situations: first person tested for a cancer, variant already known in the family, rare disease.
- The last screen goes through the questions of the French consent form (decree of 26 October 2026) without collecting consent.
- A consultation mode (larger text, full screen), a QR code and an A4 print.
- A centre can put its own gene lists in `js/gene-panels.js`; the texts are in `lang/genetic-test.fr.js` and `lang/genetic-test.eng.js`.

### HPO phenotype

[phenotype.html](https://jimouse.github.io/GeneTree/phenotype.html) is the *HPO Phenotype* window of the tool as a page: HPO terms and Orphanet diseases, read from a text or chosen in the catalogue, with codes to copy.

### Growth assessment

[biometrie.html](https://jimouse.github.io/GeneTree/biometrie.html) gives SD scores (at the corrected age for a child born before 37 weeks, until 2 years), the growth curve, target height, growth velocity, bone age and the paragraph of the letter.

| Measure | Reference |
|---|---|
| Height | WHO 2006 and 2007 |
| Weight | WHO, to 10 years |
| BMI | WHO before 2 years, then IOTF 2012 |
| Head circumference | Dutch growth study of 1997, or WHO to 5 years |

The French curves of 2018 are patented and are not included. *Load my own reference* uses the curves of your own CSV file instead (format in `js/biometry-own.js`); the file is read on the device and kept only if you tick the box.

### Fetal biometry

[biometrie.html#prenatal](https://jimouse.github.io/GeneTree/biometrie.html#prenatal) gives BPD, HC, AC, femur, humerus and estimated weight as percentiles of the WHO fetal growth charts (Kiserud et al., PLoS Med 2017), from 14 to 40 weeks. These charts have no SD: beyond their last percentile the answer is `< 2.5th` or `> 97.5th`.
