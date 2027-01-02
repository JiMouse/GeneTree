# Privacy and health data

GeneTree is a static site: everything runs in the browser. GitHub, which hosts it, only serves the program.

## What stays where

- No family data is sent to or stored on any server. There is no account, no cookie and no audience tracking.
- GeneTree contacts no third-party server by itself: every library, model and catalogue is served from this repository.
- *Open in variant-toolbox*, when it is clicked, opens another site ([variant-toolbox](https://jimouse.github.io/variant-toolbox/), same author) in a new tab. Its address holds the gene or the transcript, the variant and its class: no name, age, disease or link to the family, and not the address of the page it comes from. That site sends the variant to public databases (Ensembl, gnomAD…). A very rare variant can point to a family: follow the rules of your hospital.
- The picture, the SVG file and the print of a pedigree have the variants of the family in their legend, even with the names hidden. Untick the legend (*View* menu) before sharing one, if the variant is rare enough to point to a family.
- GitHub receives the visitor's IP address, as any host does, never the family.
- The current family is kept in the session storage of the browser tab, which is cleared when the tab is closed. The patient's questionnaire has its own: opened in the same tab, it and the tool do not share a family.
- The settings (language, view, print, folder chosen, report templates and PDF forms, name and details of the prescriber, reference curves loaded from a file) stay in the browser.
- The CanRisk and BOADICEA files, which are given to a website, do not contain the names typed: each person is called by their place in the family. The name of the CanRisk file itself has the patient's name. *Write the names entered* (*View* menu) puts the names in the files.
- The cosegregation files (shinyseg, COOL), also given to a website, have no name, neither inside nor in the name of the file: numbers, sex, ages, diseases and genotypes, and the years of birth for COOL. They are still health data: follow the rules of your hospital. Both programs can also be run on a computer of the hospital.
- The patient interface gives the patient a file to download. How it reaches the practitioner is the choice of the patient and the department.

## Dictation and letters

- The voice is turned into text on the computer. The audio and the text are sent nowhere. Chrome's ordinary dictation, which sends the audio to Google, is never used.
- The first use of the Whisper model downloads about 105 MB from GeneTree's own site; the browser then keeps it.
- Letters (PDF, Word, .txt), report templates and PDF forms are read in the browser. The letters are not kept.

## Saving in a folder

With the *Folder* menu, the families are read from and written to a folder chosen by the user (File System Access API, Chrome and Edge). The page can reach only that folder, and only after the user allows it. The browser remembers which folder was chosen, not its content, and asks again for access on a later visit.

The files are plain JSON, **not encrypted**: their protection is the folder's. Use a folder of the hospital's network, with its access rights and backups, rather than a personal computer or a personal cloud folder (Dropbox, Google Drive…), which would host health data outside the hospital.

The institution that uses GeneTree remains responsible for the processing of the data (GDPR register, retention, patients' rights), as for any software used on its computers.

## Content-Security-Policy

Every page has a Content-Security-Policy, in a `<meta>` tag. The browser lets the page load files only from GeneTree itself and blocks the requests of its scripts to another site (`fetch`, images, forms). The tool page also allows `'wasm-unsafe-eval'`, to run the dictation's WebAssembly.

This is a safeguard, not an absolute guarantee: it does not stop a page from opening another address, so it would not hold back a script changed on purpose. What keeps the families on the computer is first that GeneTree's code, which is public, sends them nowhere.
