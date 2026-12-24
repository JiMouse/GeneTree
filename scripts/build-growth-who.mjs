// Writes the WHO height and head circumference references into js/biometry-core.js (between its two WHO marks).
//   node scripts/build-growth-who.mjs <folder with the WHO files>
// The files, as WHO publishes them with its R packages (columns sex, age, l, m, s):
//   lenanthro.txt, hcanthro.txt  github.com/WorldHealthOrganization/anthro      data-raw/growthstandards (0-5 years, by day)
//   hfawho2007.txt               github.com/WorldHealthOrganization/anthroplus  data-raw/growthstandards (5-19 years, by month)
// L is 1 for these two measurements: the distribution is normal, mean = M and SD = M x S, nothing is approximated.
// The page interpolates between two rows. Every week is kept for 3 months, every fortnight to
// 6 months, every month to 5 years, then every 3 months;
// the script checks that no age in between is off by more than 0.02 SD.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-growth-who.mjs <folder with the WHO files>'); process.exit(1); }
const read = (f) => {
	const [head, ...lines] = fs.readFileSync(path.join(dir, f), 'utf8').trim().split(/\r?\n/).map(l => l.split('\t'));
	return lines.map(l => Object.fromEntries(head.map((h, i) => [h, /^-?[\d.]+$/.test(l[i]) ? +l[i] : l[i]])));
};
const DAY = 1 / 365.25;
const row = (age, r) => {
	if (r.l !== 1) throw new Error('L is not 1');
	return [+age.toFixed(4), +r.m.toFixed(2), +(r.m * r.s).toFixed(3)];
};
const days = [];
for (let w = 0; w <= 13; w++) days.push(7 * w);
for (let w = 15; w <= 25; w += 2) days.push(7 * w);
for (let m = 6; m <= 60; m++) {
	// 24 months: lying down until day 730, standing from day 731 (0.7 cm less)
	if (m === 24) days.push(730, 731); else days.push(Math.round(m * 30.4375));
}

const byDay = { height: read('lenanthro.txt'), hc: read('hcanthro.txt') }, school = read('hfawho2007.txt');
const out = {};
for (const kind of ['height', 'hc']) for (const [n, sex] of [[1, 'M'], [2, 'F']]) {
	const small = byDay[kind].filter(r => r.sex === n), big = kind === 'height' ? school.filter(r => r.sex === n && r.age > 60 && r.age <= 228) : [];
	const table = days.map(d => row(d * DAY, small.find(r => r.age === d)));
	for (const r of big) if (r.age === 61 || r.age % 3 === 0) table.push(row(r.age / 12, r));
	const at = (age) => {
		const i = Math.max(1, table.findIndex(t => t[0] >= age - 1e-4)), a = table[i - 1], b = table[i], t = (age - a[0]) / (b[0] - a[0]);
		return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
	};
	let worst = 0, where = 0;
	for (const [r, age] of [...small.map(r => [r, r.age * DAY]), ...big.map(r => [r, r.age / 12])]) {
		const [m, s] = at(age);
		for (const z of [-3, 0, 3]) {
			const e = Math.abs((r.m * (1 + z * r.s) - m) / s - z);
			if (e > worst) { worst = e; where = age; }
		}
	}
	console.log(kind, sex, table.length + ' rows, largest error ' + worst.toFixed(3) + ' SD (at ' + where.toFixed(2) + ' years)');
	if (worst > 0.02) throw new Error('interpolation too coarse');
	(out[kind] = out[kind] || {})[sex] = table;
}

const text = ['height', 'hc'].map(k => ['M', 'F'].map(s => {
	let lines = [], line = '\t\t';
	for (const r of out[k][s]) {
		const t = '[' + r.join(', ') + '], ';
		if ((line + t).length > 118) { lines.push(line.trimEnd()); line = '\t\t'; }
		line += t;
	}
	lines.push(line.replace(/, $/, ''));
	return '\tvar WHO_' + k.toUpperCase() + '_' + s + ' = rows([\n' + lines.join('\n') + '\n\t]);';
}).join('\n')).join('\n\n');
const file = new URL('../js/biometry-core.js', import.meta.url), src = fs.readFileSync(file, 'utf8');
const marks = /(\/\/ <WHO>[^\n]*\n)[\s\S]*?(\t\/\/ <\/WHO>)/;
if (!marks.test(src)) throw new Error('the WHO marks are not in js/biometry-core.js');
fs.writeFileSync(file, src.replace(marks, (m, a, b) => a + text + '\n' + b));
