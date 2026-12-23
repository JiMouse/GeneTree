# Official validators

The files GeneTree writes, read by the code of those who define the formats. The results are in `docs/formats.html`: change them with the tests.

`export.js` opens every test family in the tool (the fixtures of `tests/tool-page/`, the edge cases of `families/` and the two examples of the *Exemples* menu), writes the CanRisk, FHIR and Phenopacket files with the buttons of the page, then opens the CanRisk and FHIR files again and compares (round trip).

| Script | Format | Validator |
|---|---|---|
| `check_canrisk.py` | CanRisk 4.0 | the reader and the checks of the CanRisk web service, [CCGE-BOADICEA/bws](https://github.com/CCGE-BOADICEA/bws) (no risk is computed) |
| `check_phenopacket.py` | Phenopacket 2.0 | the protobuf messages of the GA4GH schema, package `phenopackets`; then the rules the schema states in words |
| `check_fhir.py` | FHIR R4 | the validator of HL7, `validator_cli.jar`, with GeneTree's extensions (`fhir/`) |

```bash
python3 -m http.server 8000                                  # from the folder that contains GeneTree/
node tests/formats/export.js http://localhost:8000/GeneTree/tool.html /tmp/exports
git clone https://github.com/CCGE-BOADICEA/bws /tmp/bws
pip install "Django>=5.2,<6" djangorestframework drf-spectacular requests altcha==2.5.0 phenopackets
python3 tests/formats/check_canrisk.py /tmp/bws /tmp/exports/canrisk
python3 tests/formats/check_phenopacket.py /tmp/exports/phenopacket
python3 tests/formats/check_fhir.py validator_cli.jar /tmp/exports/fhir     # Java 17 or later
```

What this does not test: the upload to the canrisk.org website (its page reads the file with its own code before the web service does), the risks, the reading of the files by other software.

A family whose index case has no age or year of birth cannot be computed by CanRisk. It is counted apart, and the test checks that GeneTree said so.
