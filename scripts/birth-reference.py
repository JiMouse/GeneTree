#!/usr/bin/env python3
"""Writes js/birth-reference.js: size at birth by term, INTERGROWTH-21st (weight, length, head circumference, 24+0 to 42+6 weeks).

    git clone https://github.com/ropensci/gigs
    python3 scripts/birth-reference.py path/to/gigs        (numpy, scipy, openpyxl)

Source: gigs (R package, GPL >= 3, (c) London School of Hygiene & Tropical Medicine), which holds
  - from 33 weeks, the mu, sigma, nu and tau of each day (skew t distribution) given by the authors of the standards,
    Villar et al. Lancet 2014;384:857-68 (data-raw/tables/ig_nbs/*.xlsx);
  - before, the equations of Villar et al. Lancet 2016;387:844-5 (R/ig_vpns.R).
The values of each curve are written for each week, and checked against the tables published by INTERGROWTH-21st (every day).
"""
import csv, glob, json, sys
import numpy as np, openpyxl
from scipy.stats import norm, t

gigs = sys.argv[1].rstrip('/') + '/data-raw/tables/ig_nbs/'
Z = [z / 2 for z in range(-8, 9)]
KINDS = {'weight': ('BW', 'weight', 1000), 'height': ('BL', 'len', 1), 'hc': ('HC', 'hc', 1)}   # the weight in grams


def early(kind, sex, days, z):                     # before 33 weeks
    w, m = days / 7, 1 if sex == 'M' else 0
    if kind == 'weight': return np.exp(-7.00303 + 1.325911 * w ** .5 + .0571937 * m + z * .0373218 ** .5)
    if kind == 'height': return 1.307633 + 1.270022 * w + .4263885 * m + z * 6.757543 ** .5
    return .7866522 + .887638 * w + .2513385 * m + z * 2.433481 ** .5


def late(par, z):                                  # from 33 weeks: quantile of the skew t, type 3
    mu, sigma, nu, tau = par
    p, k = norm.cdf(z), nu ** 2
    if p < 1 / (1 + k): return mu + sigma / nu * t.ppf(p * (1 + k) / 2, tau)
    return mu + sigma * nu * t.ppf((p * (1 + k) - 1 + k) / (2 * k), tau)


def params(code):
    out = {}
    wb = openpyxl.load_workbook(glob.glob(gigs + f'*({code}).xlsx')[0], data_only=True)
    for r in list(wb['Sheet1'].iter_rows(values_only=True))[1:]:
        if r[5]: out[('M' if r[5].strip() == 'Male' else 'F', int(r[6]))] = r[1:5]
    return out


data, worst = {}, 0
for kind, (code, stem, unit) in KINDS.items():
    par, data[kind] = params(code), {}
    for sex, word in (('M', 'male'), ('F', 'female')):
        value = lambda days, z: early(kind, sex, days, z) if days < 231 else late(par[sex, days], z)
        # the published tables, every day from 24+0 to 42+6
        table = list(csv.reader(open(gigs + f'ig_nbs_{stem}_{word}_zscores.csv', encoding='utf-8-sig'), delimiter=' '))
        assert len(table) == 133
        for i, row in enumerate(table):
            for z, v in zip(range(-3, 4), row[1:8]):
                worst = max(worst, abs(value(168 + i, z) - float(v)) / (value(168 + i, 1) - value(168 + i, 0)))
        days = list(range(168, 231, 7)) + [230] + list(range(231, 300, 7)) + [300]
        data[kind][sex] = [[d] + [round(float(value(d, z)) * unit, 0 if unit == 1000 else 2) for z in Z] for d in days]
print('largest difference with the published tables: %.3f SD (they are rounded)' % worst, file=sys.stderr)

rows = lambda l: '[\n' + ',\n'.join('\t\t\t[' + ', '.join('%g' % v for v in r) + ']' for r in l) + '\n\t\t]'
body = ',\n'.join('\t\t%s: {M: %s, F: %s}' % (k, rows(v['M']), rows(v['F'])) for k, v in data.items())
open('js/birth-reference.js', 'w', encoding='utf-8').write('''// Size at birth by term: INTERGROWTH-21st, international standards, from 24 weeks to 42 weeks and 6 days. The reference of the tool
// unless the user loads another one (js/references.js). Written by scripts/birth-reference.py: do not edit by hand.
//
// Villar J, et al. International standards for newborn weight, length, and head circumference by gestational age and sex.
//   Lancet 2014;384:857-68 (from 33 weeks).
// Villar J, et al. INTERGROWTH-21st very preterm size at birth reference charts. Lancet 2016;387:844-5 (before 33 weeks; few
//   children under 28 weeks: to be read with caution).
// Computed from the equations and coefficients of gigs, https://github.com/ropensci/gigs, (c) London School of Hygiene &
//   Tropical Medicine, licence GPL >= 3. This file: GPL-3.0, as GeneTree.
//
//   gtBirthReference     as GTBioOwn.parseBirth: {height|weight|hc: {M: table, F: table, from, to}, name: {fr, en}}
// Each line: the day of the exact term (224: 32 weeks), then the value of each curve, in grams or centimetres.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtBirthReference = factory();
})(this, function () {
	'use strict';
	var Z = [%s];
	var DATA = {
%s
	};
	var out = {name: {fr: 'INTERGROWTH-21st', en: 'INTERGROWTH-21st'}, ignored: []};
	Object.keys(DATA).forEach(function (kind) {
		out[kind] = {from: 24, to: 300 / 7};
		['M', 'F'].forEach(function (sex) {
			var rows = DATA[kind][sex].map(function (l) { return {age: l[0] / 7, mean: l[1 + Z.indexOf(0)], q: l.slice(1), z: Z}; });
			rows.from = 24; rows.until = 300 / 7 + 0.001;
			out[kind][sex] = rows;
		});
	});
	return out;
});
''' % (', '.join('%g' % z for z in Z), body))
