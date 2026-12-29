"""Phenopacket files against the GA4GH Phenopacket Schema v2 (package phenopackets of PyPI: the protobuf messages of
the standard): every field, type and enumeration, then the rules that the schema states in words (CURIEs whose
prefix is declared in metaData.resources, required fields, the relatives of the pedigree).

  pip install phenopackets
  python3 check_phenopacket.py <output folder>/phenopacket [report.json]
"""
import glob
import json
import os
import re
import sys

from google.protobuf.json_format import Parse
from phenopackets.schema.v2 import Family, Phenopacket

DURATION = re.compile(r'^P(?=\d|T)(\d+Y)?(\d+M)?(\d+W)?(\d+D)?(T(\d+H)?(\d+M)?(\d+S)?)?$')


def rules(message, where, errors):
    """what protobuf does not check"""
    def bad(text):
        errors.append(where + ': ' + text)
    packets = [message] if isinstance(message, Phenopacket) else [message.proband] + list(message.relatives)
    if not message.id:
        bad('no id')
    for p in packets:
        meta = p.meta_data
        if not p.id or not p.subject.id:
            bad('no id or no subject')
        if not meta.HasField('created') or not meta.created_by or meta.phenopacket_schema_version != '2.0':
            bad('metaData: created, createdBy and phenopacketSchemaVersion 2.0 are required')
        prefixes = {r.namespace_prefix for r in meta.resources}
        for r in meta.resources:
            if not (r.id and r.name and r.url and r.version and r.namespace_prefix and r.iri_prefix):
                bad('resource %s incomplete' % r.id)
            if r.version == 'unknown':
                bad('resource %s without a version' % r.id)
        terms = [f.type for f in p.phenotypic_features] + [d.term for d in p.diseases] + \
                [i.diagnosis.disease for i in p.interpretations]
        for t in terms:
            if ':' not in t.id or not t.label:
                bad('term %r: a CURIE and a label are required' % t.id)
            elif t.id.split(':')[0] not in prefixes:
                bad('%s: its prefix is not in metaData.resources' % t.id)
        for i in p.interpretations:
            if not i.id:
                bad('interpretation without an id')
            for g in i.diagnosis.genomic_interpretations:
                d = g.variant_interpretation.variation_descriptor
                if g.subject_or_biosample_id != p.subject.id:
                    bad('variant of someone else: %s' % g.subject_or_biosample_id)
                if not d.id or not d.gene_context.symbol or d.gene_context.value_id.split(':')[0] not in prefixes:
                    bad('variant %r: an id and a gene whose prefix is declared are required' % d.id)
                if d.HasField('allelic_state') and d.allelic_state.id.split(':')[0] not in prefixes:
                    bad('%s: its prefix is not in metaData.resources' % d.allelic_state.id)
        for e in [p.subject.time_at_last_encounter] + [f.onset for f in p.phenotypic_features] + [d.onset for d in p.diseases]:
            if e.HasField('age') and not DURATION.match(e.age.iso8601duration):
                bad('age %r is not an ISO 8601 duration' % e.age.iso8601duration)
    if isinstance(message, Family):
        ids = {p.individual_id for p in message.pedigree.persons}
        for p in message.pedigree.persons:
            for parent in (p.paternal_id, p.maternal_id):
                if parent != '0' and parent not in ids:
                    bad('person %s: parent %s missing from the pedigree' % (p.individual_id, parent))
        for p in packets:
            if p.subject.id not in ids:
                bad('%s is not in the pedigree' % p.subject.id)


report = []
for path in sorted(glob.glob(os.path.join(sys.argv[1], '*.json'))):
    name, errors = os.path.splitext(os.path.basename(path))[0], []
    text = open(path, encoding='utf-8').read()
    try:
        message = Parse(text, Family() if 'pedigree' in json.loads(text) else Phenopacket())
        rules(message, type(message).__name__, errors)
    except Exception as e:
        errors.append(str(e)[:300])
    errors = sorted(set(errors))
    report.append({'family': name, 'ok': not errors, 'errors': errors})
    print('ok   ' if not errors else 'FAIL ', name, '|'.join(errors[:4])[:400])
bad = [r for r in report if not r['ok']]
print('Phenopacket: %d/%d valid' % (len(report) - len(bad), len(report)))
if len(sys.argv) > 2:
    json.dump(report, open(sys.argv[2], 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
sys.exit(1 if bad or not report else 0)
