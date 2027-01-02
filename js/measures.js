// The measurements of a person (height, weight, head circumference) and the day they were made: their standard deviations,
// the visits of the past, and what the clinical history says of them. In the person's row:
//   hgt (cm), wgt (kg), hc (cm), bmi, measured_on ("yyyy-mm-dd")     the last visit, the one CanRisk and the older versions read
//   earlier_measures: [{on: "yyyy-mm-dd", hgt, wgt, hc}]             the visits before it, the oldest first
//
//   gtMeasures.today()                       "yyyy-mm-dd"
//   gtMeasures.sd(p)                         {sd: {hgt, wgt, hc, bmi}, bmi, approx, reason, years, months, corrected, correctedMonths}
//   gtMeasures.note(r, weeks)                 under the fields, from the result r of sd(): the BMI and its SD, why there is no SD or why it is
//                                            approximate, the corrected age (born at `weeks`). Page only (`lang`)
//   gtMeasures.visits(p)                     every visit, the last one included: [{on, hgt, wgt, hc}]
//   gtMeasures.put(p, visits)                p updated from a list of visits: the latest one in its own fields
//   gtMeasures.renew(p, was, day)            values typed over those of an earlier day: a new visit, of today (or `day`), `was` kept
//   gtMeasures.target(p, father, mother)     the target height from the heights of the parents: {tmp, range} | null
//   gtMeasures.changes(was, now)             {changed, added, same}: the measurements typed over others, typed in an empty field, left
//   gtMeasures.dayAfter(was, now)            the day of the measurements once `was` became `now`
//   gtMeasures.sentences(p, lang)            the clinical history of the index case ('fr' | 'en'), a list of sentences
// The references are those of js/biometry-core.js (GTBio); without it (patient page), no SD. Those of a file of the user come first
// at the ages they cover (js/references.js, `own` in the result of sd); the sentences name them.
// Runs in the page (window.gtMeasures) and in Node (module.exports), for tests/tool-page/measures.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(require('./biometry-core.js'));
	else root.gtMeasures = factory(null);
})(this, function (bio) {
	'use strict';

	var KEYS = ['hgt', 'wgt', 'hc'], DAY = /^\d{4}-\d\d-\d\d$/;
	function core() { return bio || (typeof GTBio !== 'undefined' ? GTBio : null); }
	function ownGrowth() { return typeof gtReferences !== 'undefined' ? gtReferences.growth() : null; }
	function num(v) { v = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return v > 0 ? v : null; }
	function dayOf(p) { return DAY.test(p.measured_on || '') ? p.measured_on : null; }

	function today() {
		var d = new Date(), two = function (n) { return (n < 10 ? '0' : '') + n; };
		return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
	}

	// years to take off the age, from the term at birth (js/birth.js): {years, weeks}
	function preterm(p) {
		var b = p.birth || {}, B = core();
		return {years: B && b.term_weeks !== undefined ? B.correction(b.term_weeks, b.term_days) : 0, weeks: b.term_weeks};
	}

	// A child born before 37 weeks is compared at the corrected age (to 40 weeks) before 2 years: `corrected`, else null.
	// Standard deviations at the age of the day of the measurements (today without a day). From the full date of birth; else from
	// the year or the age, to about six months: approx. The weight has none after 10 years nor the BMI of an adult; the height and
	// the head of an adult are compared with 19 and 18 years.  reason, why there is none: 'sex' | 'age' | 'before' (the birth) |
	// 'early' (before the term) | null
	function sd(p) {
		var out = {sd: {hgt: null, wgt: null, hc: null, bmi: null}, bmi: null, approx: false, reason: null, years: null, months: null, corrected: null, correctedMonths: null, own: {}}, B = core();
		var hgt = num(p.hgt), wgt = num(p.wgt), hc = num(p.hc);
		if (!B || (!hgt && !wgt && !hc)) return out;
		out.bmi = B.calcBMI(wgt, hgt) || null;
		if (p.sex !== 'M' && p.sex !== 'F') { out.reason = 'sex'; return out; }
		var day = dayOf(p) || today();
		var full = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(p.dbirth || '').trim()), year = parseInt(p.yob, 10), years = null, age;
		if (full) {
			age = B.calcAge(full[3] + '-' + full[2] + '-' + full[1], day);
			years = age && age.decimal;
			if (!age && day < full[3] + '-' + full[2] + '-' + full[1]) { out.reason = 'before'; return out; }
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
		var corr = preterm(p).years;
		if (corr && years < 2) {
			years = out.corrected = B.curveAge(years, corr);
			if (full) out.correctedMonths = B.correctedMonths(full[3] + '-' + full[2] + '-' + full[1], day, corr);
			if (years < 0) { out.reason = 'early'; return out; }
		}
		if (years >= 18.5) out.approx = false;		// the same reference whatever the month
		var mine = ownGrowth(), score = function (table, v, k) {
			var own = mine && mine[table] && v ? B.computeSD(mine[table][p.sex], years, v) : null;
			if (own !== null) { out.own[k] = true; return own; }
			return v ? B.computeSD(B.REFS[table][p.sex], years, v) : null;
		};
		out.sd.hgt = score('height', hgt, 'hgt');
		out.sd.hc = score('hc', hc, 'hc');
		if (years < 19) { out.sd.wgt = score('weight', wgt, 'wgt'); out.sd.bmi = score('bmi', out.bmi, 'bmi'); }
		return out;
	}

	function note(r, weeks) {
		var dec = function (t) { return window.GT_LANG === 'eng' ? t : t.replace('.', ','); };
		return [r.bmi ? lang.ed_bmi + ' ' + dec(r.bmi.toFixed(1)) + (r.sd.bmi === null ? '' : ' (' + (r.approx ? '≈ ' : '') + dec(core().formatSD(r.sd.bmi, lang.ed_ds)) + ')') : '',
			r.reason ? lang['ed_ds_' + r.reason] : r.corrected !== null ? lang.ed_ds_corrected.replace('{n}', weeks) : '',
			r.approx && !r.reason ? lang.ed_ds_approx : ''].filter(Boolean).join(' · ');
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

	// ---------- the visits ----------

	function given(v) { return v !== undefined && v !== null && String(v).trim() !== ''; }
	function visitOf(p) {
		var v = {on: dayOf(p) || ''};
		KEYS.forEach(function (k) { if (given(p[k])) v[k] = String(p[k]); });
		return v;
	}
	function filled(v) { return KEYS.some(function (k) { return given(v[k]); }); }
	function visits(p) {
		var list = (Array.isArray(p.earlier_measures) ? p.earlier_measures : []).filter(function (v) { return v && typeof v === 'object' && filled(v); });
		return list.concat(filled(visitOf(p)) ? [visitOf(p)] : []);
	}
	// adult that day; without an age, taken as one (a family typed for CanRisk): what is kept from a visit to the next is then the height
	function adultOn(p, day) { var r = sd(Object.assign({}, p, {hgt: '1', measured_on: day, sex: 'F'})); return r.years === null || r.years >= 18; }

	function put(p, list) {
		var seen = {};
		list = list.filter(filled).map(function (v) {
			var o = {on: DAY.test(v.on || '') ? v.on : ''};
			KEYS.forEach(function (k) { if (given(v[k])) o[k] = String(v[k]).trim(); });
			return o;
		}).filter(function (v) { var s = JSON.stringify(v); return !seen[s] && (seen[s] = true); });
		list = list.map(function (v, i) { return [v, i]; }).sort(function (a, b) { return a[0].on < b[0].on ? -1 : a[0].on > b[0].on ? 1 : a[1] - b[1]; }).map(function (x) { return x[0]; });
		var last = list.pop() || {on: ''}, had = given(p.wgt) && given(p.hgt);
		// the height and the head of an adult do not change: known once, they stay with the last visit (CanRisk reads the height)
		if (last.on && adultOn(p, last.on)) ['hgt', 'hc'].forEach(function (k) {
			for (var i = list.length - 1; i >= 0 && !given(last[k]); i--) if (given(list[i][k]) && list[i].on && adultOn(p, list[i].on)) last[k] = list[i][k];
		});
		KEYS.forEach(function (k) { if (given(last[k])) p[k] = last[k]; else delete p[k]; });
		if (last.on) p.measured_on = last.on; else delete p.measured_on;
		if (list.length) p.earlier_measures = list; else delete p.earlier_measures;
		var h = num(p.hgt), w = num(p.wgt);
		if (h && w) p.bmi = (w / (h * h / 10000)).toFixed(2);
		else if (had) delete p.bmi;		// a BMI read from a CanRisk file, without a weight, is kept
		return p;
	}
	// `was`: the visit before the change (hgt, wgt, hc, measured_on). A child: what was not measured again stays with the visit
	// of the past; an adult keeps everything, as the form shows it.
	function renew(p, was, day) {
		var c = changes(was, p), old = visitOf(was), now = {on: day || today()};
		KEYS.forEach(function (k) { if (given(p[k]) && (c.same.indexOf(k) < 0 || adultOn(p, now.on))) now[k] = p[k]; });
		return put(p, (Array.isArray(p.earlier_measures) ? p.earlier_measures : []).concat([old, now]));
	}
	function target(p, father, mother) {
		var B = core(), h = function (q) { return q && !q.noparents && num(q.hgt) && adultOn(q, dayOf(q) || today()) ? num(q.hgt) : null; };
		var t = B && h(father) && h(mother) ? B.calcTMP(h(father), h(mother), p.sex) : null;
		return t ? {tmp: t.tmp, range: t.range} : null;
	}

	// ---------- the clinical history ----------

	function dayWords(day, fr) { return fr ? day.slice(8) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4) : day; }

	// A child: "Mensurations le 11/11/2025, à l'âge de 5 ans : taille 105 cm (-0,7 DS), poids 16 kg (-0,9 DS)…". An adult: a sentence
	// each, the SD of the head always, of the height from 2 SD (an adult measured for CanRisk needs none), then the day if it is
	// not today. No SD without the day: the age would be a guess.
	// `sex` is the gender in the clinical history (storyPeople, js/main.js): the references are those of the sex assigned at birth
	function assigned(p) { return {TM: 'F', TF: 'M'}[p.gender_identity] || p.sex; }
	// "Référence pour la taille et le poids : …": the curves of the user, when an SD written comes from them
	function named(mine, fr) {
		var WORDS = {hgt: ['la taille', 'height'], wgt: ['le poids', 'weight'], hc: ['le périmètre crânien', 'head circumference']};
		var l = KEYS.filter(function (k) { return mine[k]; }).map(function (k) { return WORDS[k][fr ? 0 : 1]; });
		if (!l.length) return [];
		var name = ownGrowth().name[fr ? 'fr' : 'en'].replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\.+$/, '');
		return [(fr ? 'Référence pour ' : 'Reference for ') + (l.length > 1 ? l.slice(0, -1).join(', ') + (fr ? ' et ' : ' and ') : '') + l[l.length - 1] + (fr ? ' : ' : ': ') + name + '.'];
	}
	function sentences(p, lang) {
		var fr = lang !== 'en', day = dayOf(p), B = core(), has = function (k) { return given(p[k]); };
		if (day > today()) day = null;
		var r = day ? sd(Object.assign({}, p, {sex: assigned(p)})) : null, mine = {};
		var dec = function (v) { return fr ? String(v).replace('.', ',') : String(v); };
		var score = function (k, from) {
			var v = r && r.sd[k];
			if (v === null || v === undefined || isNaN(v) || Math.abs(v) < (from || 0)) return '';
			if (r.own[k]) mine[k] = true;
			return ' (' + (r.approx ? '≈ ' : '') + dec(B.formatSD(v, fr ? 'DS' : 'SD')) + ')';
		};
		var bmi = has('bmi') ? p.bmi : r && r.bmi ? r.bmi.toFixed(1) : '';
		if (r && r.years !== null && r.years < 18) {
			var list = [];
			if (has('hgt')) list.push((fr ? 'taille ' : 'height ') + dec(p.hgt) + ' cm' + score('hgt'));
			if (has('wgt')) list.push((fr ? 'poids ' : 'weight ') + dec(p.wgt) + ' kg' + score('wgt'));
			if (bmi !== '') list.push((fr ? 'IMC ' : 'BMI ') + dec(isNaN(bmi) ? bmi : Number(bmi).toFixed(1)) + ' kg/m²' + score('bmi'));
			if (has('hc')) list.push((fr ? 'périmètre crânien ' : 'head circumference ') + dec(p.hc) + ' cm' + score('hc'));
			var at = '', whole = Math.floor(r.years);
			if (r.months !== null) at = r.years === 0 ? (fr ? ', à la naissance' : ', at birth')
				: (fr ? ", à l'âge de " : ', at the age of ') + (r.months ? B.ageWords(Math.floor(r.months / 12), r.months % 12, fr) : fr ? "moins d'un mois" : 'less than a month') + B.correctedWords(r.correctedMonths, fr);
			else if (whole) at = (fr ? ', vers ' : ', at about ') + B.ageWords(whole, 0, fr);
			return [(fr ? 'Mensurations le ' : 'Measurements on ') + dayWords(day, fr) + at + (fr ? ' : ' : ': ') + list.join(', ') + '.'].concat(named(mine, fr));
		}
		var out = [], his = {M: 'His', F: 'Her'}[p.sex] || 'Their', n = KEYS.filter(has).length;
		if (bmi !== '') out.push(fr ? 'Son IMC est calculé à ' + dec(bmi) + ' kg/m².' : his + ' BMI is ' + bmi + ' kg/m².');
		if (has('hgt')) out.push((fr ? 'Sa taille est de ' : his + ' height is ') + dec(p.hgt) + ' cm' + score('hgt', 2) + '.');
		if (has('wgt')) out.push((fr ? 'Son poids est de ' : his + ' weight is ') + dec(p.wgt) + ' kg.');
		if (has('hc')) out.push((fr ? 'Son périmètre crânien est de ' : his + ' head circumference is ') + dec(p.hc) + ' cm' + score('hc') + '.');
		if (n && day && day !== today()) out.push(fr ? (n > 1 ? 'Ces mesures datent du ' : 'Cette mesure date du ') + dayWords(day, fr) + '.'
			: (n > 1 ? 'These measurements were made on ' : 'This measurement was made on ') + dayWords(day, fr) + '.');
		return out.concat(named(mine, fr));
	}

	return {today: today, sd: sd, note: note, preterm: preterm, changes: changes, dayAfter: dayAfter, visits: visits, put: put, renew: renew, target: target,
	        dayWords: dayWords, assigned: assigned, sentences: sentences};
});
