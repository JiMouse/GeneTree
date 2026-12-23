"""FHIR files against the validator of HL7 (validator_cli.jar, github.com/hapifhir/org.hl7.fhir.core), FHIR R4 (4.0.1),
with GeneTree's extensions (fhir/). An error or a fatal issue fails; the warnings are counted.

  python3 check_fhir.py <validator_cli.jar> <output folder>/fhir [report.json]

The validator downloads the definitions of FHIR R4 the first time (packages.fhir.org). No terminology server is asked
(-tx n/a): the codes of ICD-10, HPO and Orphanet are not looked up, those of FHIR itself are.
"""
import collections
import glob
import json
import os
import re
import subprocess
import sys

jar, folder = sys.argv[1], sys.argv[2]
extensions = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'fhir')
files = sorted(glob.glob(os.path.join(folder, '*.json')))
result = os.path.join(folder, '..', 'fhir-outcome.json')
if os.path.exists(result):
    os.remove(result)
run = subprocess.run(['java', '-Xmx3g', '-jar', jar] + files + ['-version', '4.0.1', '-ig', extensions, '-tx', 'n/a', '-output', result],
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
if not os.path.exists(result):
    print(run.stdout[-3000:])
    sys.exit('the validator did not run')
print(next((line for line in run.stdout.split('\n') if 'Validation tool Version' in line), ''))
data = json.load(open(result, encoding='utf-8'))
outcomes = [e['resource'] for e in data['entry']] if data['resourceType'] == 'Bundle' else [data]
report, warnings = [], collections.Counter()
for path, outcome in zip(files, outcomes):
    name, issues = os.path.splitext(os.path.basename(path))[0], outcome.get('issue', [])
    text = [(i['severity'], i['details']['text'], (i.get('expression') or [''])[0]) for i in issues]
    errors = sorted({t + ' | ' + where for s, t, where in text if s in ('error', 'fatal')})
    warnings.update(re.sub(r"\d+|'[^']*'", '#', t)[:140] for s, t, _ in text if s == 'warning')
    report.append({'family': name, 'ok': not errors, 'errors': errors[:20]})
    print('ok   ' if not errors else 'FAIL ', name, ' || '.join(errors[:3])[:600])
for t, n in warnings.most_common(6):
    print('warning x%d: %s' % (n, t))
bad = [r for r in report if not r['ok']]
print('FHIR R4: %d/%d valid' % (len(report) - len(bad), len(files)))
if len(sys.argv) > 3:
    json.dump(report, open(sys.argv[3], 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
sys.exit(1 if bad or len(report) != len(files) else 0)
