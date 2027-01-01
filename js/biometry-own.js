// The reference curves of the user, read from a CSV file on this device: growth (biometrie.html, and the tool through
// js/references.js) and size at birth by term (the tool).
// For curves that GeneTree may not publish, such as the French curves of 2018. Nothing is sent: the file is read in
// the page and forgotten with it, unless the user asks this browser to keep it (js/biometry-ui.js).
//
//   GTBioOwn.parse(text, fileName)   {height|weight|hc: {M: table, F: table, from, to}, name: {fr, en}, ignored: […]}
//                                    throws an Error with .code (and .detail) when the file cannot be used
//   GTBioOwn.parseBirth(text, fileName)   the same for the size at birth: the ages are weeks of term, the weight is in grams
//   GTBioOwn.birthScores(ref, birth, sex)  {weight_g, length_cm, hc_cm}: the SD of a birth (js/birth.js), null where there is none
//   GTBioOwn.decode(bytes)           the text of the file: UTF-8, otherwise Windows-1252 (Excel)
//
// The file: one value per line, with a line of headers (commas or semicolons, any order, other columns ignored):
//   sexe, indicateur, age_mois, courbe, valeur     (or: sex, measure, age_months, curve, value)
//   sexe        Garçons | Filles | M | F
//   indicateur  taille_cm | poids_kg | perimetre_cranien_cm (or height, weight, hc). Others, such as the BMI, are ignored
//   courbe      M, +2σ, -3 DS, 1 SD… or P3, P50, P97…: the median and at least one curve on each side
// or one column for each curve instead of the last two: sexe, indicateur, age_mois, P3, P10, P50, P90, P97. An empty cell is left out.
// At birth, instead of age_mois:
//   terme_sa (or weeks)                   the exact term: 32 weeks + 3 days lies between the lines 32 and 33
//   sa_revolues (or completed_weeks)      completed weeks: 32 weeks + 3 days is on the line 32
//   indicateur  poids_g or poids_kg, taille_cm, perimetre_cranien_cm
// Before the headers, "# nom : …" and "# name: …" give the name written in the letter.
//
// The tables go in GTBio (interpolate, valueAt, computeSD): at each age the values of the curves (q) at their SD score (z).
// A measurement is placed between its two nearest curves: exact on each curve, with no shape supposed.
//
// Runs in the page (window.GTBioOwn) and in Node (module.exports), for tests/tool-page/biometry_own.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(require('./biometry-core.js'));
	else root.GTBioOwn = factory(root.GTBio);
})(this, function (GTBio) {
	'use strict';

	var KINDS = ['height', 'weight', 'hc'];

	function fail(code, detail) { var e = new Error(code + (detail ? ': ' + detail : '')); e.code = code; e.detail = detail || ''; throw e; }
	function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }

	function decode(bytes) {
		try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
		catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
	}

	// one line of the file, with its quoted values
	function cells(line, sep) {
		var out = [], cur = '', quoted = false;
		for (var i = 0; i < line.length; i++) {
			var c = line[i];
			if (quoted) {
				if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
				else if (c === '"') quoted = false;
				else cur += c;
			} else if (c === '"') quoted = true;
			else if (c === sep) { out.push(cur.trim()); cur = ''; }
			else cur += c;
		}
		out.push(cur.trim());
		return out;
	}

	function sexOf(s) {
		s = plain(s);
		return /^(m|h|garcons?|masculin|males?|boys?)$/.test(s) ? 'M' : /^(f|filles?|feminin|females?|girls?)$/.test(s) ? 'F' : null;
	}
	function kindOf(s) {
		s = plain(s);
		return /^(taille|height|stature)([ _(]|$)/.test(s) ? 'height' : /^(poids|weight)([ _(]|$)/.test(s) ? 'weight'
			: /^(pc|hc|perimetre[ _]cranien|head[ _]circumference)([ _(]|$)/.test(s) ? 'hc' : null;
	}
	// the SD score of a curve: "M" 0, "-2σ" -2, "P97" 1.88; null if it is none of these
	function curveOf(s) {
		s = plain(s).replace(/[\u2212\u2013]/g, '-').replace(/\s/g, '').replace(',', '.');
		if (/^(m|mediane?|p50)$/.test(s)) return 0;
		var m = /^p(\d+(?:\.\d+)?)$/.exec(s);
		if (m) return m[1] > 0 && m[1] < 100 ? normalQuantile(m[1] / 100) : null;
		m = /^([+-]?\d+(?:\.\d+)?)(?:σ|ς|ds|sd|et|s)$/.exec(s);
		return m && Math.abs(m[1]) <= 5 ? parseFloat(m[1]) : null;
	}
	// the SD score under which a share p of a normal distribution lies (bisection: a few curves only, 4 decimals)
	function normalQuantile(p) {
		var lo = -5, hi = 5;
		for (var i = 0; i < 40; i++) { var mid = (lo + hi) / 2; if (normalShare(mid) < p) lo = mid; else hi = mid; }
		return Math.round((lo + hi) / 2 * 1e4) / 1e4;
	}
	function normalShare(z) {
		var n = 400, h = z / n, sum = 0, d = function (x) { return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); };
		for (var i = 0; i < n; i++) sum += h * (d(i * h) + 4 * d((i + 0.5) * h) + d((i + 1) * h)) / 6;
		return 0.5 + sum;
	}

	function parse(text, fileName) { return read(text, fileName, false); }
	function parseBirth(text, fileName) { return read(text, fileName, true); }
	function read(text, fileName, birth) {
		var lines = String(text).replace(/^\ufeff/, '').split(/\r\n|\r|\n/), name = {}, at = 0, m;
		for (; at < lines.length && (/^["#]*\s*$/.test(lines[at]) || /^"?#/.test(lines[at])); at++) {
			m = /^"?#\s*(nom|name)\s*:\s*(.*?)["\s;,]*$/i.exec(lines[at]);
			if (m && m[2]) name[m[1].toLowerCase() === 'nom' ? 'fr' : 'en'] = m[2].slice(0, 120);
		}
		if (at >= lines.length) fail('empty');
		var sep = lines[at].split(';').length > lines[at].split(',').length ? ';' : lines[at].indexOf('\t') >= 0 ? '\t' : ',';
		var heads = cells(lines[at], sep).map(plain), col = function (re) {
			for (var i = 0; i < heads.length; i++) if (re.test(heads[i])) return i;
			return -1;
		};
		var C = {sex: col(/^sexe?$/), kind: col(/^(indicateur|mesure|measure)$/), age: col(birth ? /^(terme(_?sa)?|sa|(gestational_age_?)?weeks?)$/ : /^age_?(mois|months?)$/),
		         curve: col(/^(courbe|curve)$/), value: col(/^(valeur|value)$/)};
		var completed = birth && C.age < 0;
		if (completed) C.age = col(/^((sa|semaines)_?revolues|completed_?weeks)$/);
		// a column for each curve
		var wide = C.curve < 0 && C.value < 0 ? heads.map(function (h, i) { return {at: i, z: curveOf(h)}; }).filter(function (w) { return w.z !== null; }) : [];
		if (wide.length > 2) { delete C.curve; delete C.value; } else wide = null;
		for (var c in C) if (C[c] < 0) fail('columns', ({sex: 'sexe', kind: 'indicateur', age: birth ? 'terme_sa' : 'age_mois', curve: 'courbe', value: 'valeur'})[c]);

		// data[kind][sex][age in months][SD score of the curve] = value
		var data = {}, ignored = [], number = function (s) { return /^\d+([.,]\d+)?$/.test(s || '') ? parseFloat(s.replace(',', '.')) : NaN; };
		for (var i = at + 1; i < lines.length; i++) {
			if (/^[\s;,"]*$/.test(lines[i])) continue;
			var v = cells(lines[i], sep), kind = kindOf(v[C.kind] || '');
			if (!kind) { if (ignored.indexOf(v[C.kind]) < 0) ignored.push(v[C.kind]); continue; }
			var sex = sexOf(v[C.sex] || ''), age = number(v[C.age]), ageOk = birth ? age >= 20 && age <= 45 && (!completed || age % 1 === 0) : age >= 0 && age <= 1200;
			var points = wide ? wide.map(function (w) { return [w.z, v[w.at]]; }).filter(function (p) { return p[1]; }) : [[curveOf(v[C.curve] || ''), v[C.value]]];
			if (!sex || !ageOk) fail('line', String(i + 1));
			points.forEach(function (p) {
				var z = p[0], value = number(p[1]);
				if (z === null || !(value > 0)) fail('line', String(i + 1));
				if (birth && kind === 'weight' && (/kg/.test(plain(v[C.kind])) || (value < 20 && !/_g|\(g/.test(plain(v[C.kind]))))) value = Math.round(value * 1e5) / 100;
				var ages = ((data[kind] = data[kind] || {})[sex] = data[kind][sex] || {}), row = ages[age] = ages[age] || {};
				// the same point in two tables of the file (0-3 years, 1-18 years): the same value, or it is not known which to take
				if (row[z] !== undefined && Math.abs(row[z] - value) > 0.002 * value) fail('twice', String(i + 1));
				if (row[z] === undefined) row[z] = value;
			});
		}

		var out = {ignored: ignored};
		KINDS.forEach(function (kind) {
			if (!data[kind]) return;
			if (!data[kind].M || !data[kind].F) fail('sexes', kind);
			out[kind] = {M: table(data[kind].M, kind, 'M', birth, completed), F: table(data[kind].F, kind, 'F', birth, completed)};
			// the ages that both sexes have
			out[kind].from = Math.max(out[kind].M.from, out[kind].F.from);
			out[kind].to = Math.min(out[kind].M[out[kind].M.length - 1].age, out[kind].F[out[kind].F.length - 1].age);
		});
		if (!KINDS.some(function (k) { return out[k]; })) fail('nothing');
		if (!name.fr && !name.en) name.fr = name.en = String(fileName || '').replace(/\.[a-z]+$/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 120);
		out.name = {fr: name.fr || name.en, en: name.en || name.fr};
		return out;
	}

	// a median that cannot be one of births: another unit, another measurement
	var BIRTH = {weight: [300, 5000], height: [20, 60], hc: [15, 42]}, AT_TERM = {weight: [2700, 4100], height: [45, 55], hc: [31.5, 37.5]};
	function table(byAge, kind, sex, birth, completed) {
		var ages = Object.keys(byAge).map(Number).sort(function (a, b) { return a - b; });
		if (ages.length < 2) fail('ages', kind);
		// the curves that every age has
		var zs = Object.keys(byAge[ages[0]]).map(Number).filter(function (z) {
			return ages.every(function (a) { return byAge[a][z] !== undefined; });
		}).sort(function (a, b) { return a - b; });
		if (zs.indexOf(0) < 1 || zs.indexOf(0) === zs.length - 1) fail('curves', kind);
		var rows = ages.map(function (a, n) {
			var q = zs.map(function (z) { return byAge[a][z]; });
			if (n && a - ages[n - 1] > (birth ? 1.01 : 12.01)) fail('gap', kind);
			for (var i = 1; i < q.length; i++) if (!(q[i] > q[i - 1])) fail('order', kind + ', ' + a);
			if (birth) {
				var range = a >= 39 && a <= 41 ? AT_TERM[kind] : BIRTH[kind];
				if (!(byAge[a][0] >= range[0] && byAge[a][0] <= range[1])) fail('far', kind + ', ' + a);
				return {age: a, mean: byAge[a][0], q: q, z: zs};
			}
			// a median far from the one of the page: another unit, another measurement
			var page = GTBio.interpolate(GTBio.REFS[kind][sex], a / 12), mean = byAge[a][0];
			if (page && Math.abs(mean / page.mean - 1) > 0.25) fail('far', kind + ', ' + a);
			return {age: a / 12, mean: mean, q: q, z: zs};
		});
		var last = rows[rows.length - 1].age;
		if (birth) {		// no score out of the terms of the file
			rows.from = rows[0].age; rows.until = last + (completed ? 1 : 0.001); rows.completed = completed;
			return rows;
		}
		// out of the ages of the file: no score (a day of tolerance at the start, a month at the end). The height and the head
		// of an adult are compared with 18 years, as with the references of the page
		rows.from = rows[0].age - 1 / 365.25;
		if (kind === 'weight' || last < 17.99) rows.until = last + 1 / 12;
		return rows;
	}

	var AT_BIRTH = {weight_g: 'weight', length_cm: 'height', hc_cm: 'hc'};
	function birthScores(ref, birth, sex) {
		var out = {weight_g: null, length_cm: null, hc_cm: null}, weeks = Number(birth && birth.term_weeks), days = Number(birth && birth.term_days) || 0;
		if (!ref || !(weeks >= 20 && weeks <= 45) || days < 0 || days > 6) return out;
		Object.keys(AT_BIRTH).forEach(function (k) {
			var t = ref[AT_BIRTH[k]] && ref[AT_BIRTH[k]][sex], v = Number(birth[k]);
			if (t && v > 0) out[k] = GTBio.computeSD(t, t.completed ? weeks : weeks + days / 7, v);
		});
		return out;
	}

	return {parse: parse, parseBirth: parseBirth, birthScores: birthScores, decode: decode, KINDS: KINDS};
});
