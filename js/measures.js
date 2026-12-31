// The measurements of a person (height, weight, head circumference) and the day they were made: their standard deviations,
// the day that follows a new measurement, and what the clinical history says of them. The person's row keeps one visit:
// hgt (cm), wgt (kg), hc (cm), bmi, measured_on ("yyyy-mm-dd").
//
//   gtMeasures.today()                       "yyyy-mm-dd"
//   gtMeasures.sd(p)                         {sd: {hgt, wgt, hc, bmi}, bmi, approx, reason, years, months}
//   gtMeasures.changes(was, now)             {changed, added, same}: the measurements typed over others, typed in an empty field, left
//   gtMeasures.dayAfter(was, now)            the day of the measurements once `was` became `now`
//   gtMeasures.sentences(p, lang)            the clinical history of the index case ('fr' | 'en'), a list of sentences
// The references are those of js/biometry-core.js (GTBio); without it (patient page), no SD.
// Runs in the page (window.gtMeasures) and in Node (module.exports), for tests/tool-page/measures.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(require('./biometry-core.js'));
	else root.gtMeasures = factory(null);
})(this, function (bio) {
	'use strict';

	var KEYS = ['hgt', 'wgt', 'hc'], DAY = /^\d{4}-\d\d-\d\d$/;
	function core() { return bio || (typeof GTBio !== 'undefined' ? GTBio : null); }
	function num(v) { v = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return v > 0 ? v : null; }
	function dayOf(p) { return DAY.test(p.measured_on || '') ? p.measured_on : null; }

	function today() {
		var d = new Date(), two = function (n) { return (n < 10 ? '0' : '') + n; };
		return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
	}

	// Standard deviations at the age of the day of the measurements (today without a day). From the full date of birth; else from
	// the year or the age, to about six months: approx. The weight has none after 10 years nor the BMI of an adult; the height and
	// the head of an adult are compared with 19 and 18 years.  reason, why there is none: 'sex' | 'age' | null
	function sd(p) {
		var out = {sd: {hgt: null, wgt: null, hc: null, bmi: null}, bmi: null, approx: false, reason: null, years: null, months: null}, B = core();
		var hgt = num(p.hgt), wgt = num(p.wgt), hc = num(p.hc);
		if (!B || (!hgt && !wgt && !hc)) return out;
		out.bmi = B.calcBMI(wgt, hgt) || null;
		if (p.sex !== 'M' && p.sex !== 'F') { out.reason = 'sex'; return out; }
		var day = dayOf(p) || today();
		var full = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(p.dbirth || '').trim()), year = parseInt(p.yob, 10), years = null, age;
		if (full) {
			age = B.calcAge(full[3] + '-' + full[2] + '-' + full[1], day);
			years = age && age.decimal;
			if (age) out.months = age.years * 12 + age.months;
		} else {
			out.approx = true;
			if (year > 1850) {
				if (String(year) === day.slice(0, 4)) years = null;		// born that year: the month matters too much
				else { age = B.calcAge(year + '-07-01', day); years = age && age.decimal; }
			} else if (String(p.status) !== '1' && num(p.age)) years = num(p.age) + 0.5;
		}
		if (years === null || years === undefined) { out.reason = 'age'; return out; }
		out.years = years;
		if (years >= 18.5) out.approx = false;		// the same reference whatever the month
		var score = function (table, v) { return v ? B.computeSD(B.REFS[table][p.sex], years, v) : null; };
		out.sd.hgt = score('height', hgt);
		out.sd.hc = score('hc', hc);
		if (years < 19) { out.sd.wgt = score('weight', wgt); out.sd.bmi = score('bmi', out.bmi); }
		return out;
	}

	// ---------- the day of the measurements ----------

	function changes(was, now) {
		var out = {changed: [], added: [], same: []};
		KEYS.forEach(function (k) {
			var a = num(was[k]), b = num(now[k]);
			if (b === null) return;
			(a === null ? out.added : a === b ? out.same : out.changed).push(k);
		});
		return out;
	}
	// A first measurement is of today. One typed over an older one is a new one: of today too, else the child would be compared with
	// the age of the last visit. One typed in an empty field may be of the same visit: the day is kept.
	function dayAfter(was, now) {
		var c = changes(was, now), day = dayOf(was);
		if (!c.changed.length && !c.added.length) return day;
		return c.changed.length || !day ? today() : day;
	}

	// ---------- the clinical history ----------

	function dayWords(day, fr) { return fr ? day.slice(8) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4) : day; }

	// A child: "Mensurations le 11/11/2025, à l'âge de 5 ans : taille 105 cm (-0,7 DS), poids 16 kg (-0,9 DS)…". An adult: a sentence
	// each, the SD of the head always, of the height from 2 SD (an adult measured for CanRisk needs none), then the day if it is
	// not today. No SD without the day: the age would be a guess.
	function sentences(p, lang) {
		var fr = lang !== 'en', day = dayOf(p), B = core(), given = function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ''; };
		if (day > today()) day = null;
		// `sex` is the gender in the clinical history (storyPeople, js/main.js): the references are those of the sex assigned at birth
		var assigned = {TM: 'F', TF: 'M'}[p.gender_identity] || p.sex;
		var r = day ? sd(Object.assign({}, p, {sex: assigned})) : null;
		var dec = function (v) { return fr ? String(v).replace('.', ',') : String(v); };
		var score = function (k, from) {
			var v = r && r.sd[k];
			if (v === null || v === undefined || isNaN(v) || Math.abs(v) < (from || 0)) return '';
			return ' (' + (r.approx ? '≈ ' : '') + dec(B.formatSD(v, fr ? 'DS' : 'SD')) + ')';
		};
		var bmi = given('bmi') ? p.bmi : r && r.bmi ? r.bmi.toFixed(1) : '';
		if (r && r.years !== null && r.years < 18) {
			var list = [];
			if (given('hgt')) list.push((fr ? 'taille ' : 'height ') + dec(p.hgt) + ' cm' + score('hgt'));
			if (given('wgt')) list.push((fr ? 'poids ' : 'weight ') + dec(p.wgt) + ' kg' + score('wgt'));
			if (bmi !== '') list.push((fr ? 'IMC ' : 'BMI ') + dec(isNaN(bmi) ? bmi : Number(bmi).toFixed(1)) + ' kg/m²' + score('bmi'));
			if (given('hc')) list.push((fr ? 'périmètre crânien ' : 'head circumference ') + dec(p.hc) + ' cm' + score('hc'));
			var at = '', whole = Math.floor(r.years);
			if (r.months !== null) at = r.years === 0 ? (fr ? ', à la naissance' : ', at birth')
				: (fr ? ", à l'âge de " : ', at the age of ') + (r.months ? B.ageWords(Math.floor(r.months / 12), r.months % 12, fr) : fr ? "moins d'un mois" : 'less than a month');
			else if (whole) at = (fr ? ', vers ' : ', at about ') + B.ageWords(whole, 0, fr);
			return [(fr ? 'Mensurations le ' : 'Measurements on ') + dayWords(day, fr) + at + (fr ? ' : ' : ': ') + list.join(', ') + '.'];
		}
		var out = [], his = {M: 'His', F: 'Her'}[p.sex] || 'Their', n = KEYS.filter(given).length;
		if (bmi !== '') out.push(fr ? 'Son IMC est calculé à ' + dec(bmi) + ' kg/m².' : his + ' BMI is ' + bmi + ' kg/m².');
		if (given('hgt')) out.push((fr ? 'Sa taille est de ' : his + ' height is ') + dec(p.hgt) + ' cm' + score('hgt', 2) + '.');
		if (given('wgt')) out.push((fr ? 'Son poids est de ' : his + ' weight is ') + dec(p.wgt) + ' kg.');
		if (given('hc')) out.push((fr ? 'Son périmètre crânien est de ' : his + ' head circumference is ') + dec(p.hc) + ' cm' + score('hc') + '.');
		if (n && day && day !== today()) out.push(fr ? (n > 1 ? 'Ces mesures datent du ' : 'Cette mesure date du ') + dayWords(day, fr) + '.'
			: (n > 1 ? 'These measurements were made on ' : 'This measurement was made on ') + dayWords(day, fr) + '.');
		return out;
	}

	return {today: today, sd: sd, changes: changes, dayAfter: dayAfter, dayWords: dayWords, sentences: sentences};
});
