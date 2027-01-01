// The pregnancy and the birth of a person (prenatal and perinatal data), at the top of the tab "Neurodéveloppement" of the
// detailed form (js/indexWidgets.js). In the person's row, only what was filled in:
//   row.birth = {nt_mm, t21_risk, nipt, ultrasound, ultrasound_note, sampling, sampling_result,
//                iugr, oligohydramnios, polyhydramnios, low_movements,
//                exp_alcohol, exp_tobacco, exp_drugs, exp_valproate, exp_medicine, exposure_note,
//                mother_diabetes, mother_hypertension, mother_infection, mother_note,
//                term_weeks, term_days, delivery, weight_g, length_cm, hc_cm, apgar1, apgar5, apgar10,
//                resuscitation, nicu, nicu_days, hypotonia, feeding, seizures, notes}
//
//   gtBirth.render(el, lang, sex) the fields, in el
//   gtBirth.fill(el, b) / read(el)   the person's data shown / read back (undefined when nothing is filled)
//   gtBirth.wrong(b)              the fields whose value cannot be ("3.2" typed as grams): marked, never told
//   gtBirth.narrative(b, lang, sex)   "Grossesse : … Naissance à 38 SA…" (the index case's clinical history)
// No sign is added to the phenotype. The SD at birth need curves by term, which GeneTree does not hold: those of a file of the
// user (js/references.js), for the sex given to render and narrative; else none.
// Runs in the page (window.gtBirth) and in Node (module.exports), for tests/tool-page/birth.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtBirth = factory();
})(this, function () {
	'use strict';

	// what a value can be
	var RANGES = {nt_mm: [0.3, 20], term_weeks: [20, 44], term_days: [0, 6], weight_g: [200, 7000], length_cm: [20, 65], hc_cm: [14, 45],
		apgar1: [0, 10], apgar5: [0, 10], apgar10: [0, 10], nicu_days: [0, 400]};
	var CHOICES = {t21_risk: ['low', 'high', 'not_done'], nipt: ['negative', 'positive'], ultrasound: ['normal', 'abnormal'],
		sampling: ['none', 'cvs', 'amnio'], delivery: ['vaginal', 'instrumental', 'planned', 'emergency']};
	var SIGNS = ['iugr', 'oligohydramnios', 'polyhydramnios', 'low_movements'],
		EXPOSURES = ['exp_alcohol', 'exp_tobacco', 'exp_drugs', 'exp_valproate', 'exp_medicine'],
		MOTHER = ['mother_diabetes', 'mother_hypertension', 'mother_infection'],
		NEONATAL = ['resuscitation', 'nicu', 'hypotonia', 'feeding', 'seizures'];
	// a field shown only when it has a reason to be
	var SHOWN = {
		ultrasound_note: function (b) { return b.ultrasound === 'abnormal'; },
		sampling_result: function (b) { return b.sampling === 'cvs' || b.sampling === 'amnio'; },
		exposure_note: function (b) { return some(b, EXPOSURES); },
		mother_note: function (b) { return some(b, MOTHER); },
		nicu_days: function (b) { return !!b.nicu; }
	};
	function some(b, keys) { return keys.some(function (k) { return b[k]; }); }

	var TEXT = {
		fr: {
			prenatal: 'Grossesse', birth: 'Naissance', nt_mm: 'Clarté nucale (mm)', t21_risk: 'Dépistage de la trisomie 21', nipt: 'DPNI',
			ultrasound: 'Échographies', ultrasound_note: 'Anomalie vue', sampling: 'Prélèvement', sampling_result: 'Résultat',
			signs: 'Signes fœtaux', iugr: 'Retard de croissance intra-utérin', oligohydramnios: 'Oligoamnios', polyhydramnios: 'Hydramnios',
			low_movements: 'Mouvements actifs diminués',
			exposures: 'Expositions', exp_alcohol: 'Alcool', exp_tobacco: 'Tabac', exp_drugs: 'Drogues', exp_valproate: 'Valproate',
			exp_medicine: 'Autre médicament', exposure_note: 'Précisions (produit, dose, période)',
			mother: 'Pathologie maternelle', mother_diabetes: 'Diabète', mother_hypertension: 'HTA ou prééclampsie', mother_infection: 'Infection',
			mother_note: 'Précisions',
			term_weeks: 'Terme (SA)', term_days: '+ jours', delivery: 'Accouchement', weight_g: 'Poids (g)', length_cm: 'Taille (cm)', hc_cm: 'PC (cm)',
			apgar1: 'Apgar à 1 min', apgar5: 'Apgar à 5 min', apgar10: 'Apgar à 10 min',
			neonatal: 'Période néonatale', resuscitation: 'Réanimation en salle de naissance', nicu: 'Hospitalisation en néonatologie', nicu_days: 'Durée de l\'hospitalisation (jours)',
			hypotonia: 'Hypotonie', feeding: 'Difficultés de succion ou d\'alimentation', seizures: 'Convulsions',
			curves: 'Pas de DS calculée à la naissance. À comparer aux', audipog: 'courbes AUDIPOG', ref: 'DS de naissance : ', choose: 'Courbes de référence…',
			notes: 'Notes (non reprises dans l\'histoire clinique)', wrong: 'À vérifier : attendu entre {a} et {b}',
			opt: {t21_risk: {low: 'Risque faible', high: 'Risque augmenté', not_done: 'Non fait'}, nipt: {negative: 'Négatif', positive: 'Positif'},
				ultrasound: {normal: 'Sans anomalie', abnormal: 'Anomalie'}, sampling: {none: 'Aucun', cvs: 'Biopsie de trophoblaste', amnio: 'Amniocentèse'},
				delivery: {vaginal: 'Voie basse', instrumental: 'Voie basse instrumentale', planned: 'Césarienne programmée', emergency: 'Césarienne en urgence'}}
		},
		en: {
			prenatal: 'Pregnancy', birth: 'Birth', nt_mm: 'Nuchal translucency (mm)', t21_risk: 'Trisomy 21 screening', nipt: 'NIPT',
			ultrasound: 'Ultrasound scans', ultrasound_note: 'Anomaly seen', sampling: 'Sampling', sampling_result: 'Result',
			signs: 'Fetal signs', iugr: 'Intrauterine growth restriction', oligohydramnios: 'Oligohydramnios', polyhydramnios: 'Polyhydramnios',
			low_movements: 'Decreased fetal movements',
			exposures: 'Exposures', exp_alcohol: 'Alcohol', exp_tobacco: 'Tobacco', exp_drugs: 'Drugs of abuse', exp_valproate: 'Valproate',
			exp_medicine: 'Other medicine', exposure_note: 'Details (product, dose, period)',
			mother: 'Disease of the mother', mother_diabetes: 'Diabetes', mother_hypertension: 'Hypertension or pre-eclampsia', mother_infection: 'Infection',
			mother_note: 'Details',
			term_weeks: 'Term (weeks)', term_days: '+ days', delivery: 'Delivery', weight_g: 'Weight (g)', length_cm: 'Length (cm)', hc_cm: 'Head (cm)',
			apgar1: 'Apgar at 1 min', apgar5: 'Apgar at 5 min', apgar10: 'Apgar at 10 min',
			neonatal: 'Neonatal period', resuscitation: 'Resuscitation at birth', nicu: 'Neonatal unit', nicu_days: 'Length of stay (days)',
			hypotonia: 'Hypotonia', feeding: 'Sucking or feeding difficulties', seizures: 'Seizures',
			curves: 'No SD computed at birth. Compare with the', audipog: 'AUDIPOG curves (France)', ref: 'SD at birth: ', choose: 'Reference curves…',
			notes: 'Notes (not in the clinical history)', wrong: 'Please check: expected between {a} and {b}',
			opt: {t21_risk: {low: 'Low risk', high: 'Increased risk', not_done: 'Not done'}, nipt: {negative: 'Negative', positive: 'Positive'},
				ultrasound: {normal: 'Normal', abnormal: 'Anomaly'}, sampling: {none: 'None', cvs: 'Chorionic villus sampling', amnio: 'Amniocentesis'},
				delivery: {vaginal: 'Vaginal', instrumental: 'Instrumental vaginal', planned: 'Planned caesarean', emergency: 'Emergency caesarean'}}
		}
	};
	// the curves of the user: {sd: {weight_g, length_cm, hc_cm}, name} | null
	function scores(b, sex) {
		var ref = typeof gtReferences !== 'undefined' ? gtReferences.birth() : null;
		return ref ? {sd: GTBioOwn.birthScores(ref, b, sex), name: ref.name} : null;
	}
	function sdText(v, fr) { var s = GTBio.formatSD(v, fr ? 'DS' : 'SD'); return fr ? s.replace('.', ',') : s; }
	function L(lang) { return lang === 'en' ? 'en' : 'fr'; }
	function esc(v) {
		return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	}
	function each(el, f) { Array.prototype.forEach.call(el.querySelectorAll('[data-birth]'), function (x) { f(x, x.getAttribute('data-birth')); }); }

	// ---------- the fields ----------

	function field(name, t, input) {
		return '<label class="nd-field"' + (SHOWN[name] ? ' data-if="' + name + '"' : '') + '><span>' + esc(t[name]) + '</span>' + input + (/^(weight_g|length_cm|hc_cm)$/.test(name) ? '<em class="nd-sd" data-sd="' + name + '"></em>' : '') + '<em class="nd-wrong" role="alert"></em></label>';
	}
	function number(name, t) {
		return field(name, t, '<input class="form-control input-sm" type="number" step="' + (/_mm$|_cm$/.test(name) ? '0.1' : '1') + '" min="' + RANGES[name][0] + '" max="' + RANGES[name][1] + '" data-birth="' + name + '">');
	}
	function text(name, t) { return field(name, t, '<input class="form-control input-sm" type="text" data-birth="' + name + '">'); }
	function select(name, t) {
		return field(name, t, '<select class="form-control input-sm" data-birth="' + name + '"><option value="">—</option>' +
			CHOICES[name].map(function (o) { return '<option value="' + o + '">' + esc(t.opt[name][o]) + '</option>'; }).join('') + '</select>');
	}
	function checks(title, names, t) {
		return '<div class="nd-group">' + esc(t[title]) + '</div><div class="nd-checks">' + names.map(function (n) {
			return '<label class="nd-check"><input type="checkbox" data-birth="' + n + '">' + esc(t[n]) + '</label>';
		}).join('') + '</div>';
	}

	function render(el, lang, sex) {
		var t = TEXT[L(lang)], grid = function (list) { return '<div class="nd-grid">' + list.join('') + '</div>'; };
		var all = function (make, names) { return names.map(function (n) { return make(n, t); }); };
		el.innerHTML = '<details class="nd-fold" data-fold="prenatal"><summary class="nd-section">' + esc(t.prenatal) + '</summary>' +
			grid([number('nt_mm', t), select('t21_risk', t), select('nipt', t), select('ultrasound', t), text('ultrasound_note', t), select('sampling', t), text('sampling_result', t)]) +
			checks('signs', SIGNS, t) + checks('exposures', EXPOSURES, t) + text('exposure_note', t) + checks('mother', MOTHER, t) + text('mother_note', t) + '</details>' +
			'<details class="nd-fold" data-fold="birth"><summary class="nd-section">' + esc(t.birth) + '</summary>' +
			grid(all(number, ['term_weeks', 'term_days']).concat(select('delivery', t))) + grid(all(number, ['weight_g', 'length_cm', 'hc_cm'])) +
			'<p class="nd-hint nd-curves"></p>' + grid(all(number, ['apgar1', 'apgar5', 'apgar10'])) +
			checks('neonatal', NEONATAL, t) + number('nicu_days', t) +
			'<label class="nd-field nd-notes"><span>' + esc(t.notes) + '</span><textarea class="form-control input-sm" rows="2" data-birth="notes"></textarea></label></details>';
		var show = function () {
			var b = values(el), bad = wrong(b), s = scores(b, sex), hint = el.querySelector('.nd-curves');
			Array.prototype.forEach.call(el.querySelectorAll('[data-sd]'), function (e) {
				var k = e.getAttribute('data-sd'), v = s && bad.indexOf(k) < 0 && bad.indexOf('term_days') < 0 ? s.sd[k] : null;
				e.textContent = v === null ? '' : sdText(v, L(lang) === 'fr');
				e.classList.toggle('nd-out', v !== null && Math.abs(v) >= 2);
			});
			hint.innerHTML = s ? esc(t.ref + s.name[L(lang)]) + '. ' : esc(t.curves) + ' <a href="https://www.audipog.net/Courbes-morpho" target="_blank" rel="noopener noreferrer">' + esc(t.audipog) + '</a>. ';
			if (typeof gtReferences !== 'undefined') {
				var choose = document.createElement('button');
				choose.type = 'button'; choose.className = 'btn btn-link btn-xs'; choose.textContent = t.choose;
				choose.onclick = function () { gtReferences.open(); };
				hint.appendChild(choose);
			}
			Array.prototype.forEach.call(el.querySelectorAll('[data-if]'), function (f) { f.style.display = SHOWN[f.getAttribute('data-if')](b) ? '' : 'none'; });
			each(el, function (f, k) {
				var say = f.parentNode.querySelector('.nd-wrong'), r = RANGES[k];
				if (say) say.textContent = bad.indexOf(k) >= 0 ? t.wrong.replace('{a}', r[0]).replace('{b}', r[1]) : '';
			});
		};
		// (what is typed is read when the field is left: "3" is not yet "3200")
		el.onchange = show;
		if (typeof jQuery !== 'undefined') jQuery(document).off('gtReferencesChanged.birth').on('gtReferencesChanged.birth', show);
		el.__show = show;
		show();
	}

	function fill(el, b) {
		b = b || {};
		each(el, function (f, k) {
			if (f.type === 'checkbox') f.checked = !!b[k];
			else f.value = b[k] === undefined || b[k] === null ? '' : b[k];
		});
		// a part with something in it is open
		Array.prototype.forEach.call(el.querySelectorAll('.nd-fold'), function (d) {
			d.open = Array.prototype.some.call(d.querySelectorAll('[data-birth]'), function (f) { return f.type === 'checkbox' ? f.checked : f.value !== ''; });
		});
		if (el.__show) el.__show();
	}

	function values(el) {
		var b = {};
		each(el, function (f, k) {
			if (f.type === 'checkbox') { if (f.checked) b[k] = true; return; }
			var v = String(f.value).trim();
			if (v !== '') b[k] = f.type === 'number' ? Number(v) : v;
		});
		return b;
	}
	function read(el) {
		var b = values(el);
		Object.keys(SHOWN).forEach(function (k) { if (!SHOWN[k](b)) delete b[k]; });		// hidden: its reason was removed
		return Object.keys(b).length ? b : undefined;
	}

	function wrong(b) {
		return Object.keys(RANGES).filter(function (k) {
			if (b[k] === undefined || b[k] === null || b[k] === '') return false;
			var v = Number(b[k]);
			return !(v >= RANGES[k][0] && v <= RANGES[k][1]) || (!/_mm$|_cm$/.test(k) && v % 1 !== 0);
		});
	}

	// ---------- the clinical history ----------

	function narrative(b, lang, sex) {
		if (!b || typeof b !== 'object') return '';
		var fr = L(lang) === 'fr', t = TEXT[L(lang)], bad = wrong(b);
		var has = function (k) { return b[k] !== undefined && b[k] !== null && String(b[k]).trim() !== '' && bad.indexOf(k) < 0; };
		var n = function (k) { return fr ? String(b[k]).replace('.', ',') : String(b[k]); };
		var low = function (s) { return /^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); };
		var note = function (k) { return has(k) && SHOWN[k](b) ? String(b[k]).trim().replace(/\.+$/, '') : ''; };
		var ticked = function (keys) { return keys.filter(function (k) { return b[k]; }); };
		var and = function (l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + (fr ? ' et ' : ' and ') + l[l.length - 1]; };
		var brackets = function (s) { return s ? ' (' + s + ')' : ''; }, SEP = fr ? ' ; ' : '; ', COLON = fr ? ' : ' : ': ';

		var p = [];
		if (has('nt_mm')) p.push((fr ? 'clarté nucale à ' : 'nuchal translucency ') + n('nt_mm') + ' mm');
		var T21 = {low: ['dépistage de la trisomie 21 à risque faible', 'low risk at trisomy 21 screening'], high: ['dépistage de la trisomie 21 à risque augmenté', 'increased risk at trisomy 21 screening'],
			not_done: ['dépistage de la trisomie 21 non fait', 'no trisomy 21 screening']}[b.t21_risk];
		if (T21) p.push(T21[fr ? 0 : 1]);
		if (t.opt.nipt[b.nipt]) p.push((fr ? 'DPNI ' : 'NIPT ') + low(t.opt.nipt[b.nipt]));
		if (b.ultrasound === 'normal') p.push(fr ? 'échographies sans anomalie' : 'normal ultrasound scans');
		if (b.ultrasound === 'abnormal') p.push((fr ? 'anomalie échographique' : 'ultrasound anomaly') + (note('ultrasound_note') ? COLON + note('ultrasound_note') : ''));
		if (b.sampling === 'none') p.push(fr ? 'pas de prélèvement' : 'no invasive sampling');
		if (b.sampling === 'cvs' || b.sampling === 'amnio') p.push(low(t.opt.sampling[b.sampling]) + (note('sampling_result') ? COLON + note('sampling_result') : ''));
		if (ticked(SIGNS).length) p.push(ticked(SIGNS).map(function (k) { return k === 'low_movements' && fr ? 'mouvements actifs fœtaux diminués' : low(t[k]); }).join(', '));
		var TO = {exp_alcohol: "à l'alcool", exp_tobacco: 'au tabac', exp_drugs: 'à des drogues', exp_valproate: 'au valproate', exp_medicine: 'à un autre médicament'};
		var exposed = ticked(EXPOSURES);
		if (exposed.length) p.push((fr ? 'exposition ' : 'exposure to ') + and(exposed.map(function (k) {
			if (k === 'exp_medicine' && exposed.length === 1) return fr ? 'à un médicament' : 'a medicine';
			return fr ? TO[k] : k === 'exp_medicine' ? 'another medicine' : low(t[k]);
		})) + brackets(note('exposure_note')));
		if (ticked(MOTHER).length) p.push((fr ? 'chez la mère, ' : 'in the mother, ') + and(ticked(MOTHER).map(function (k) { return low(t[k]); })) + brackets(note('mother_note')));

		// the birth: "Naissance prématurée à 32 SA + 2 jours, par césarienne en urgence"; without a term nor a delivery, "Naissance : poids…"
		var first = '', rest = [], days = has('term_days') && Number(b.term_days) > 0 ? Number(b.term_days) : 0;
		if (has('term_weeks')) first += (fr ? (b.term_weeks < 37 ? ' prématurée' : '') + ' à ' : ' at ') + b.term_weeks + (fr ? ' SA' : ' weeks') +
			(days ? ' + ' + days + (fr ? (days > 1 ? ' jours' : ' jour') : (days > 1 ? ' days' : ' day')) : '') + (!fr && b.term_weeks < 37 ? ' (preterm)' : '');
		var BY = {vaginal: ['par voie basse', 'by vaginal delivery'], instrumental: ['par voie basse instrumentale', 'by instrumental vaginal delivery'],
			planned: ['par césarienne programmée', 'by planned caesarean'], emergency: ['par césarienne en urgence', 'by emergency caesarean']}[b.delivery];
		if (BY) first += (first ? ', ' : ' ') + BY[fr ? 0 : 1];
		var size = [], s = bad.indexOf('term_days') < 0 ? scores(b, sex) : null, used = false;
		var sd = function (k) { if (!s || s.sd[k] === null) return ''; used = true; return ' (' + sdText(s.sd[k], fr) + ')'; };
		if (has('weight_g')) size.push((fr ? 'poids ' : 'weight ') + b.weight_g + ' g' + sd('weight_g'));
		if (has('length_cm')) size.push((fr ? 'taille ' : 'length ') + n('length_cm') + ' cm' + sd('length_cm'));
		if (has('hc_cm')) size.push((fr ? 'périmètre crânien ' : 'head circumference ') + n('hc_cm') + ' cm' + sd('hc_cm'));
		if (size.length) rest.push(size.join(', '));
		var apgar = [1, 5, 10].filter(function (m) { return has('apgar' + m); }).map(function (m) { return b['apgar' + m] + (fr ? ' à ' : ' at ') + m + ' min'; });
		if (apgar.length) rest.push('Apgar ' + apgar.join(', '));
		var after = ticked(NEONATAL).map(function (k) {
			if (k === 'nicu') { var d = has('nicu_days') && Number(b.nicu_days) > 0 ? Number(b.nicu_days) : 0;
				return (fr ? 'hospitalisation en néonatologie' : 'admission to the neonatal unit') + brackets(d ? d + (fr ? (d > 1 ? ' jours' : ' jour') : (d > 1 ? ' days' : ' day')) : ''); }
			return k === 'seizures' ? (fr ? 'convulsions néonatales' : 'neonatal seizures') : low(t[k]);
		});
		if (after.length) rest.push(after.join(', '));

		var out = [];
		if (p.length) out.push((fr ? 'Grossesse' : 'Pregnancy') + COLON + p.join(SEP) + '.');
		if (first || rest.length) out.push((fr ? 'Naissance' : 'Birth') + first + (first ? (rest.length ? SEP : '') : COLON) + rest.join(SEP) + '.');
		if (used) out.push((fr ? 'Référence de naissance' : 'Reference at birth') + COLON + s.name[L(lang)].replace(/\.+$/, '') + '.');
		return esc(out.join(' '));
	}

	return {RANGES: RANGES, render: render, fill: fill, read: read, wrong: wrong, narrative: narrative};
});
