/**
 * Pregnancy outcomes in GenoTree: the stillbirth (MFIU, Bennett's "SB"), miscarriage (FCS) and
 * termination (IMG), read from and written to GeneTree's table, and told in the letter's text.
 *
 * Run with: node test-pregnancy-outcomes.mjs   (npm run test:pregnancy)
 */

import { parseGeneTreeRows, toGeneTreeRows } from './src/utils/geneTreeFormat.js';
import { buildClinicalNotes } from './src/utils/storyGenerator.js';

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('PASS ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
};
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

// GeneTree's table: the index case, her partner, a son, a stillborn daughter (MFIU), a miscarriage
const row = (o) => ({ FamID: '1', Name: '', IndivID: '', FathID: '0', MothID: '0', Sex: 'F', Deceased: '0', Age: '', Yob: '', Option: '', ...o });
const rows = [
  row({ Name: 'Index', IndivID: '1', Sex: 'F', proband: true }),
  row({ Name: 'Conjoint', IndivID: '2', Sex: 'M' }),
  row({ Name: 'Fils', IndivID: '3', FathID: '2', MothID: '1', Sex: 'M', Age: '10' }),
  row({ Name: 'MFIU', IndivID: '4', FathID: '2', MothID: '1', Sex: 'F', Option: 'MFIU', comment: '26 SA' }),
  row({ Name: 'FCS', IndivID: '5', FathID: '2', MothID: '1', Sex: 'U', Option: 'FCS' }),
];

test('GeneTree "MFIU" -> a stillbirth: terminated_type "SB", deceased, its sex kept', () => {
  const d = parseGeneTreeRows(rows), sb = d.individuals.find(i => i.name === '4');
  expect(sb.terminated && sb.terminated_type === 'SB' && sb.status === 1 && sb.sex === 'F', JSON.stringify(sb));
});

test('the term in GeneTree\'s comment ("26 SA") -> pregnancy_weeks, drawn "MFIU 26 SA"; and back, not written twice', () => {
  const d = parseGeneTreeRows(rows), sb = d.individuals.find(i => i.name === '4');
  expect(sb.pregnancy_weeks === 26, JSON.stringify(sb));
  expect(toGeneTreeRows(d).find(r => r.IndivID === '4').comment === '26 SA', 'comment written twice');
  const noComment = parseGeneTreeRows(rows); const n = noComment.individuals.find(i => i.name === '4'); delete n.comment; n.pregnancy_weeks = 30;
  expect(toGeneTreeRows(noComment).find(r => r.IndivID === '4').comment === '30 SA', 'term not written');
});

test('the English label "stillbirth" too', () => {
  const d = parseGeneTreeRows([row({ Name: 'Index', IndivID: '1', proband: true }), row({ Name: 'SB', IndivID: '2', MothID: '1', Sex: 'U', Option: 'stillbirth' })]);
  expect(d.individuals.find(i => i.name === '2').terminated_type === 'SB', 'stillbirth not read');
});

test('a stillbirth -> GeneTree "MFIU", deceased; FCS and IMG unchanged', () => {
  const back = toGeneTreeRows(parseGeneTreeRows(rows));
  const sb = back.find(r => r.IndivID === '4'), fcs = back.find(r => r.IndivID === '5');
  expect(sb.Option === 'MFIU' && String(sb.Deceased) === '1' && sb.Sex === 'F', JSON.stringify(sb));
  expect(fcs.Option === 'FCS', JSON.stringify(fcs));
});

test('the letter: the stillbirth and the miscarriage apart, not told as children', () => {
  const text = buildClinicalNotes(parseGeneTreeRows(rows).individuals, 'fr');
  expect(/une MFIU/.test(text) && /une fausse couche/.test(text) && /\(10 ans\), une fausse couche, une MFIU/.test(text), text);
  expect(!/deux enfants|2 enfants|trois enfants|3 enfants/.test(text), text);
});

test('the letter in English', () => {
  const text = buildClinicalNotes(parseGeneTreeRows(rows).individuals, 'en');
  expect(/1 stillbirth/.test(text) && /1 miscarriage/.test(text), text);
});

test('a pregnancy loss of an aunt is not told as one of the index case\'s parents', () => {
  const fam = [
    row({ Name: 'Index', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', proband: true }),
    row({ Name: 'Père', IndivID: '2', Sex: 'M', FathID: '4', MothID: '5' }), row({ Name: 'Mère', IndivID: '3' }),
    row({ Name: 'GPP', IndivID: '4', Sex: 'M' }), row({ Name: 'GMP', IndivID: '5' }),
    row({ Name: 'Tante', IndivID: '6', FathID: '4', MothID: '5' }), row({ Name: 'Oncle par alliance', IndivID: '7', Sex: 'M' }),
    row({ Name: 'MFIU', IndivID: '8', FathID: '7', MothID: '6', Sex: 'M', Option: 'MFIU' }),
    row({ Name: 'Frère', IndivID: '9', FathID: '2', MothID: '3', Sex: 'M' }),
  ];
  const text = buildClinicalNotes(parseGeneTreeRows(fam).individuals, 'fr');
  expect(!/parents ont eu (une|1) MFIU/.test(text), text);
});

test('a stillbirth of the index case\'s parents: "Ses parents ont eu une MFIU."', () => {
  const fam = [
    row({ Name: 'Index', IndivID: '1', FathID: '2', MothID: '3', Sex: 'F', proband: true }),
    row({ Name: 'Père', IndivID: '2', Sex: 'M' }), row({ Name: 'Mère', IndivID: '3' }),
    row({ Name: 'Frère', IndivID: '4', FathID: '2', MothID: '3', Sex: 'M' }),
    row({ Name: 'MFIU', IndivID: '5', FathID: '2', MothID: '3', Sex: 'U', Option: 'MFIU' }),
  ];
  const text = buildClinicalNotes(parseGeneTreeRows(fam).individuals, 'fr');
  expect(/parents ont eu une MFIU/.test(text) && !/deux frères|trois enfants/.test(text), text);
});

if (failed) { console.log(failed + ' failed'); process.exit(1); }
console.log('all passed');
