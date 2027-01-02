# GeneTree

**Open the tool: https://jimouse.github.io/GeneTree/** (nothing to install, no account)

GeneTree is a web tool for clinical geneticists and genetic counsellors, in French and English. It builds a pedigree quickly, exports it to the usual formats and writes the family-history text of the consultation letter. It has a mode for cancer genetics and a mode based on HPO terms. Everything runs in the browser: no family data is sent to a server.

*GeneTree est un outil en ligne pour les généticiens cliniciens et les conseillers en génétique, en français et en anglais. Il permet de construire rapidement un arbre généalogique, de l'exporter dans les formats usuels et de générer le texte de l'histoire familiale du compte rendu. Il dispose d'un mode dédié à l'oncogénétique et d'un mode basé sur HPO. Tout se passe dans le navigateur : aucune donnée familiale n'est envoyée à un serveur.*

![An invented family: the pedigree, the menu of a person and the record of that person](data/images/guide/en-4-pedigree.png)

> **Limits.** GeneTree computes no risk and is not a CE-marked medical device. The drawing, the text and the files must be checked before any clinical use.

## Features

- **Pedigree and table, linked**: complete the family in a spreadsheet-like table or directly on the drawing (Bennett notation, undo, printing on A4).
- **Free text** (beta): a family history that is typed, dictated or loaded from a letter (PDF, Word, .txt) becomes a pedigree, after your check.
- **Clinical history** written from the pedigree, in French or English, and a **consultation report** made from your own Word templates.
- **Prescription and consent**: your hospital's PDF forms filled in from the pedigree, once their fields have the names of the tags.
- **Cancer genetics, HPO and Orphanet terms, pregnancy and birth, neurodevelopment, genetic tests, dated measurements with the growth curve** for each person.
- **Files**: reads and writes CanRisk, BOADICEA, HL7 FHIR R4, GEDCOM and pedigree-mcp JSON; writes GA4GH Phenopacket, PED, the cosegregation files of shinyseg and COOL, TSV, SVG and picture.
- **For the patient**: a questionnaire to fill in before the consultation, and an illustrated explanation of genetic tests.
- **Growth assessment**: SD scores and curves of a child, percentiles of the fetal biometry.

To try it, open one of the two invented families of the *Examples* menu.

## Pages

| Page | For |
|---|---|
| [Tool](https://jimouse.github.io/GeneTree/tool.html) | Table, pedigree, clinical history, exports |
| [HPO phenotype](https://jimouse.github.io/GeneTree/phenotype.html) | HPO and Orphanet terms from a text, without a pedigree |
| [Growth assessment](https://jimouse.github.io/GeneTree/biometrie.html) | Child growth and fetal biometry |
| [Patient interface](https://jimouse.github.io/GeneTree/docs/patient.html) | Family questionnaire for cancer genetics; also for [general genetics](https://jimouse.github.io/GeneTree/docs/patient.html?consultation=generale) |
| [Understanding my genetic test](https://jimouse.github.io/GeneTree/docs/genetic-test.html) | Information for the patient |
| [variant-toolbox](https://jimouse.github.io/variant-toolbox/) | Another site: what the public databases say of a variant. Opened from a variant of the pedigree |

## Documentation

- [Guide](https://jimouse.github.io/GeneTree/docs/guide.html): how to use the tool, step by step, with a short video (in French)
- [Formats, validation and data](https://jimouse.github.io/GeneTree/docs/formats.html): what each file carries, results of the official validators, genes covered
- [Features in detail](docs/features.md): the exact behaviour of each part
- [Privacy and health data](docs/privacy.md): what stays where, for users and hospital IT departments
- [Development](docs/development.md): code, tests, publication, third-party code and data
- [Drawing engine](docs/moteur-dessin.md) (in French)

## Run it locally

The site is static, with nothing to build. Its pages expect to be served under `/GeneTree/`:

```bash
git clone https://github.com/JiMouse/GeneTree.git
python3 -m http.server 8000        # from the folder that contains GeneTree/
```

Then open http://localhost:8000/GeneTree/. The tests are described in [docs/development.md](docs/development.md#tests).

## Citation, author and licence

To cite GeneTree, see [CITATION.cff](CITATION.cff).

GeneTree is developed and maintained by Dr Jean-Marie Ravel, with the participation of the clinical genetics team of the CHRU de Nancy (France).

GeneTree's own code is released under the [GPL-3.0](LICENSE) licence. Third-party libraries, models and data keep their own licences: see [the list](docs/development.md#third-party-code-and-data).
