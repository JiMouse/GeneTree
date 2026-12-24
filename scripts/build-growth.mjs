// Writes the growth references into js/biometry-core.js (between its two REFERENCES marks).
//   node scripts/build-growth.mjs <folder with the WHO files>
//
// Height 0-19 years, weight 0-10 years, BMI 0-2 years, head circumference 0-5 years (the other choice of the page): WHO. The files, as WHO publishes them with its R packages
// (columns sex, age, l, m, s):
//   lenanthro.txt, weianthro.txt, bmianthro.txt, hcanthro.txt  github.com/WorldHealthOrganization/anthro      data-raw/growthstandards (by day)
//   hfawho2007.txt, wfawho2007.txt               github.com/WorldHealthOrganization/anthroplus  data-raw/growthstandards (by month)
// Head circumference 0-18 years (the table goes to 21, but its men grow 0.7 cm more, over the other references): scripts/growth/nl4-hdc.tsv, the Dutch growth study of 1997 (Fredriks et al., Pediatr Res
//   2000;47:316-23), table nl4.hdc (children of Dutch origin) of the R package AGD of S. van Buuren (GPL-2 | GPL-3).
// BMI 2-18 years: scripts/growth/iotf-bmi.tsv, IOTF (Cole and Lobstein, Pediatr Obes 2012;7:284-94), table
//   cole_lobstein.ref of the R package childsds of M. Vogel (GPL-3).
//
// A row is [age in years, M, M x S] when the distribution is normal (L = 1), [age, M, M x S, L] otherwise.
// The page interpolates between two rows; the script checks that no WHO age in between is off by more than 0.02 SD.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-growth.mjs <folder with the WHO files>'); process.exit(1); }
const read = (f) => {
	const [head, ...lines] = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).map(l => l.split('\t'));
	return lines.map(l => Object.fromEntries(head.map((h, i) => [h, /^-?[\d.]+$/.test(l[i]) ? +l[i] : l[i]])));
};
const who = (f) => read(path.join(dir, f)), own = (f) => read(new URL('growth/' + f, import.meta.url));
const DAY = 1 / 365.25;
const row = (age, r) => [+age.toFixed(4), +r.m.toFixed(3), +(r.m * r.s).toFixed(4)].concat(r.l === 1 ? [] : [+r.l.toFixed(4)]);

// every day for 2 weeks (the weight falls, then rises), every week to 3 months, every fortnight to 6 months, then every
// month to 5 years
const days = [];
for (let d = 0; d < 14; d++) days.push(d);
for (let w = 2; w <= 13; w++) days.push(7 * w);
for (let w = 15; w <= 25; w += 2) days.push(7 * w);
for (let m = 6; m <= 60; m++) {
	// 24 months: lying down until day 730, standing from day 731 (0.7 cm less)
	if (m === 24) days.push(730, 731); else days.push(Math.round(m * 30.4375));
}
const measure = ([, m, sd, l], z) => l === undefined ? m + z * sd : m * Math.pow(1 + l * sd / m * z, 1 / l);
const score = ([, m, sd, l], v) => l === undefined ? (v - m) / sd : (Math.pow(v / m, l) - 1) / (l * sd / m);

function table(kind, sex, small, big, until, lastDay) {
	const n = sex === 'M' ? 1 : 2;
	small = small.filter(r => r.sex === n && r.age <= lastDay);
	big = big.filter(r => r.sex === n && r.age > 60 && r.age <= until);
	const rows = days.filter(d => d <= lastDay).map(d => row(d * DAY, small.find(r => r.age === d)));
	for (const r of big) if (r.age === 61 || r.age === until || r.age % 3 === 0) rows.push(row(r.age / 12, r));
	let worst = 0, where = 0;
	for (const [r, age] of [...small.map(r => [r, r.age * DAY]), ...big.map(r => [r, r.age / 12])]) {
		const i = Math.max(1, rows.findIndex(t => t[0] >= age - 1e-4)), a = rows[i - 1], b = rows[i], t = (age - a[0]) / (b[0] - a[0]);
		const at = a.map((v, k) => v + t * (b[k] - v));
		for (const z of [-3, 0, 3]) {
			const e = Math.abs(score(at, measure([0, r.m, r.m * r.s].concat(r.l === 1 ? [] : [r.l]), z)) - z);
			if (e > worst) { worst = e; where = age; }
		}
	}
	console.log(kind, sex, rows.length + ' rows, largest error ' + worst.toFixed(3) + ' SD (at ' + where.toFixed(2) + ' years)');
	if (worst > 0.02) throw new Error('interpolation too coarse');
	return rows;
}
const ownTable = (f, sex) => own(f).filter(r => r.sex === sex).map(r => row(r.age, r));

const TABLES = {
	WHO_HEIGHT: s => table('height', s, who('lenanthro.txt'), who('hfawho2007.txt'), 228, 1826),
	WHO_WEIGHT: s => table('weight', s, who('weianthro.txt'), who('wfawho2007.txt'), 120, 1826),
	WHO_BMI: s => table('bmi', s, who('bmianthro.txt'), [], 0, 730),
	WHO_HC: s => table('hc', s, who('hcanthro.txt'), [], 0, 1826),
	IOTF_BMI: s => ownTable('iotf-bmi.tsv', s),
	NL_HC: s => ownTable('nl4-hdc.tsv', s).filter(r => r[0] <= 18)
};
const text = Object.entries(TABLES).map(([name, make]) => ['M', 'F'].map(s => {
	const lines = [];
	let line = '\t\t';
	for (const r of make(s)) {
		const t = '[' + r.join(', ') + '], ';
		if ((line + t).length > 118) { lines.push(line.trimEnd()); line = '\t\t'; }
		line += t;
	}
	lines.push(line.replace(/, $/, ''));
	return '\tvar ' + name + '_' + s + ' = [\n' + lines.join('\n') + '\n\t];';
}).join('\n')).join('\n\n');
const file = new URL('../js/biometry-core.js', import.meta.url), src = fs.readFileSync(file, 'utf8');
const marks = /(\/\/ <REFERENCES>[^\n]*\n)[\s\S]*?(\t\/\/ <\/REFERENCES>)/;
if (!marks.test(src)) throw new Error('the REFERENCES marks are not in js/biometry-core.js');
fs.writeFileSync(file, src.replace(marks, (m, a, b) => a + text + '\n' + b));
