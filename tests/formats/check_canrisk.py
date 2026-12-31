"""CanRisk files against the parser and the checks of the CanRisk web service (CCGE-BOADICEA/bws, GPL-3.0,
University of Cambridge): the code that reads a file sent to canrisk.org before BOADICEA is run. No risk is computed.

A family whose consultand has no age or no year of birth is counted apart ("incomplete"): CanRisk cannot compute
anything for it, and GeneTree says so when it writes the file (checked in summary.json, written by export.js).
Two rules of the format specification (version 4) that bws does not check are added: HOXB13 is "T:HET", "T:HOM" or
"T:N", and the first line may end with the surgery of the consultand (";OVARY2=y"), which only the website reads.

  git clone https://github.com/CCGE-BOADICEA/bws <bws>; pip install "Django>=5.2,<6" djangorestframework
  python3 check_canrisk.py <bws> <output folder>/canrisk [report.json]
"""
import glob
import json
import os
import re
import sys

bws, folder = sys.argv[1], sys.argv[2]
sys.path.insert(0, bws)

import django                                                       # noqa: E402
from django.conf import settings                                    # noqa: E402
import bws.settings as bws_settings                                 # noqa: E402

settings.configure(USE_I18N=False, INSTALLED_APPS=[],
                   **{k: getattr(bws_settings, k) for k in dir(bws_settings) if k.isupper()})
django.setup()
from bws.pedigree_file import PedigreeFile                          # noqa: E402

summary = os.path.join(folder, '..', 'summary.json')
said = {r['family']: r.get('canrisk_message', '') for r in json.load(open(summary, encoding='utf-8'))} if os.path.exists(summary) else {}
INCOMPLETE = re.compile(r"The target's (year of birth|age) has been set to '0'")

report = []
for path in sorted(glob.glob(os.path.join(folder, '*.txt'))):
    name = os.path.splitext(os.path.basename(path))[0]
    try:
        text = open(path, encoding='utf-8').read()
        first, rest = text.split('\n', 1)
        rows = [line.split('\t') for line in rest.split('\n') if line and not line.startswith('##')]
        if not first.startswith('##CanRisk 4.0') or any(len(r) != 28 for r in rows):
            raise ValueError('not a CanRisk 4.0 file of 28 columns')
        if any(r[26] not in ('0:0', 'T:N', 'T:HET', 'T:HOM') for r in rows):
            raise ValueError('HOXB13: T:HET, T:HOM or T:N expected')
        pedigree = PedigreeFile(first.split(';')[0] + '\n' + rest).pedigrees[0]
        warnings = [str(w) for w in pedigree.validateAll()]
        report.append({'family': name, 'ok': True, 'people': len(pedigree.people), 'warnings': warnings})
        print('ok   ', name)
    except Exception as e:                                          # the errors of bws have several classes
        message = re.sub(r'\s+', ' ', str(getattr(e, 'detail', None) or e))[:300]
        if INCOMPLETE.search(message) and re.search('consultant|consultand', said.get(name, '')):
            report.append({'family': name, 'ok': True, 'incomplete': True})
            print('ok   ', name, '(incomplete, and said so)')
            continue
        report.append({'family': name, 'ok': False, 'error': type(e).__name__ + ': ' + message})
        print('FAIL ', name, '|', type(e).__name__, message)
bad = [r for r in report if not r['ok']]
incomplete = sum(1 for r in report if r.get('incomplete'))
print('CanRisk: %d/%d complete families accepted, %d incomplete' % (len(report) - len(bad) - incomplete, len(report) - incomplete, incomplete))
if len(sys.argv) > 3:
    json.dump(report, open(sys.argv[3], 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
sys.exit(1 if bad or not report else 0)
