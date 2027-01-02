// NeuroDev: the neurodevelopment of a person (milestones, diagnoses, assessments, regression, schooling), a tab of
// "Fiche détaillée" (tool.html #neurodev, js/indexWidgets.js). In the person's row:
//   row.neurodev = {walking_age_months, first_words_months, first_sentences_months, toilet_trained_months,
//                   asd, adhd, intellectual_disability, id_severity, epilepsy, speech_delay, motor_delay,
//                   learning_disability, behavioral_disorder, global_delay,
//                   assessments: [{type, score, date}], regression, regression_age_months,
//                   educational_placement, functional_level, neurodev_notes}
// The diagnoses ticked are also diseases of the person (Disease1..3, or "<key>_diagnosis_age"), so that they are
// drawn, in their own colours, listed in the legend and written in the clinical history.
//
//   gtNeurodev.render(el, lang)          the fields of the tab, in el
//   gtNeurodev.fill(el, nd) / read(el)   the person's neurodev shown / read back (undefined when nothing is filled)
//   gtNeurodev.syncDiseases(row, before, after, lang, P)  the diagnoses added or removed as diseases of the row, and as HPO signs
//                                        of its phenotype when P (GeneTreePhenotype) is given
//   gtNeurodev.narrative(nd, lang)       "Sur le plan neurodéveloppemental : …" (the index case's clinical history)
//   gtNeurodev.keyPairs()                {field: [fr key, en key, former en key]}: the diseases in both languages
//   gtNeurodev.colourOf(key)             the colour of a diagnosis, else null
//   gtNeurodev.DIAGNOSES
// Runs in the page (window.gtNeurodev) and in Node (module.exports), for tests/tool-page/neurodev.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtNeurodev = factory();
})(this, function () {
	'use strict';

	// The diagnoses (names and colours), the keys as GeneTree writes diseases ("cancer_sein")
	var DIAGNOSES = [
		{field: 'asd', fr: 'Trouble du spectre autistique', en: 'Autism spectrum disorder', colour: '#7c3aed'},
		{field: 'adhd', fr: 'TDAH', en: 'ADHD', colour: '#0d9488'},
		{field: 'intellectual_disability', fr: 'Déficience intellectuelle', en: 'Intellectual disability', colour: '#6d28d9'},
		{field: 'global_delay', fr: 'Retard global de développement', en: 'Global developmental delay', colour: '#115e59'},
		{field: 'epilepsy', fr: 'Épilepsie', en: 'Epilepsy', colour: '#059669'},
		{field: 'speech_delay', fr: 'Trouble du langage', en: 'Language disorder', colour: '#0891b2'},
		{field: 'motor_delay', fr: 'Trouble DCD', en: 'Developmental coordination disorder', colour: '#0e7490'},
		{field: 'learning_disability', fr: 'Trouble des apprentissages', en: 'Specific learning disability', enBefore: 'Learning disability', colour: '#4f46e5'},
		{field: 'behavioral_disorder', fr: 'Trouble du comportement', en: 'Behavioral disorder', colour: '#7e22ce'}
	];
	// enBefore: the English name until 0.11.1, in the families already saved ("learning disability" is also the British name of the
	// intellectual disability)
	// written as the free text writes the diseases it does not know: as they are said ("maladie d'Alzheimer")
	var keyOf = function (d, lang) { return lang === 'en' ? d.en : d.fr; };

	var TEXT = {
		fr: {
			milestones: 'Jalons de développement (en mois)', walking_age_months: 'Marche autonome',
			first_words_months: 'Premiers mots', first_sentences_months: 'Premières phrases', toilet_trained_months: 'Propreté acquise',
			diagnoses: 'Diagnostics', diagnoses_hint: 'Cochés, ils sont aussi des pathologies de la personne : dessinés sur l\'arbre.',
			id_severity: 'Sévérité', mild: 'Légère', moderate: 'Modérée', severe: 'Sévère', profound: 'Profonde',
			assessments: 'Évaluations', type: 'Type', score: 'Score', date: 'Date', add: 'Ajouter une évaluation', remove: 'Retirer',
			other: 'Autre', regression: 'Régression développementale', regression_age_months: 'Âge de la régression (mois)',
			educational_placement: 'Scolarisation', mainstream: 'Milieu ordinaire', supported_mainstream: 'Milieu ordinaire avec aide',
			special_education: 'Éducation spécialisée', functional_level: 'Niveau fonctionnel', independent: 'Indépendant',
			supervised: 'Supervisé', dependent: 'Dépendant', notes: 'Notes', notes_placeholder: 'Notes neurodéveloppementales…'
		},
		en: {
			milestones: 'Developmental milestones (in months)', walking_age_months: 'Independent walking',
			first_words_months: 'First words', first_sentences_months: 'First sentences', toilet_trained_months: 'Toilet trained',
			diagnoses: 'Diagnoses', diagnoses_hint: 'Ticked, they are also conditions of the person: drawn on the pedigree.',
			id_severity: 'Severity', mild: 'Mild', moderate: 'Moderate', severe: 'Severe', profound: 'Profound',
			assessments: 'Assessments', type: 'Type', score: 'Score', date: 'Date', add: 'Add an assessment', remove: 'Remove',
			other: 'Other', regression: 'Developmental regression', regression_age_months: 'Age at regression (months)',
			educational_placement: 'Educational placement', mainstream: 'Mainstream', supported_mainstream: 'Supported mainstream',
			special_education: 'Special education', functional_level: 'Functional level', independent: 'Independent',
			supervised: 'Supervised', dependent: 'Dependent', notes: 'Notes', notes_placeholder: 'Neurodevelopmental notes…'
		}
	};
	var MILESTONES = ['walking_age_months', 'first_words_months', 'first_sentences_months', 'toilet_trained_months'];
	var TESTS = ['Bayley', 'WISC', 'WAIS', 'Vineland', 'other'];
	var CHOICES = {
		id_severity: ['mild', 'moderate', 'severe', 'profound'],
		educational_placement: ['mainstream', 'supported_mainstream', 'special_education', 'other'],
		functional_level: ['independent', 'supervised', 'dependent']
	};
	function L(lang) { return lang === 'en' ? 'en' : 'fr'; }
	function esc(v) {
		return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
			.replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	}

	// ---------- the tab ----------

	function select(name, t, cls) {
		return '<select class="form-control input-sm ' + (cls || '') + '" data-nd="' + name + '"><option value="">—</option>' +
			CHOICES[name].map(function (o) { return '<option value="' + o + '">' + esc(t[o]) + '</option>'; }).join('') + '</select>';
	}
	function assessmentRow(t, a) {
		a = a || {};
		return '<div class="nd-assessment">' +
			'<select class="form-control input-sm" data-a="type"><option value="">' + esc(t.type) + '</option>' +
			TESTS.map(function (x) { return '<option value="' + x + '"' + (a.type === x ? ' selected' : '') + '>' + esc(x === 'other' ? t.other : x) + '</option>'; }).join('') +
			'</select><input class="form-control input-sm" type="number" data-a="score" placeholder="' + esc(t.score) + '" value="' + esc(a.score) + '">' +
			'<input class="form-control input-sm" type="date" data-a="date" aria-label="' + esc(t.date) + '" value="' + esc(a.date) + '">' +
			'<button type="button" class="btn btn-link btn-xs nd-remove" title="' + esc(t.remove) + '" aria-label="' + esc(t.remove) + '">✕</button></div>';
	}

	function render(el, lang) {
		var t = TEXT[L(lang)], h = '';
		h += '<div class="nd-section">' + esc(t.milestones) + '</div><div class="nd-grid">';
		MILESTONES.forEach(function (m) {
			h += '<label class="nd-field"><span>' + esc(t[m]) + '</span><input class="form-control input-sm" type="number" min="0" max="240" data-nd="' + m + '"></label>';
		});
		h += '</div><div class="nd-section">' + esc(t.diagnoses) + '</div><p class="nd-hint">' + esc(t.diagnoses_hint) + '</p><div class="nd-checks">';
		DIAGNOSES.forEach(function (d) {
			h += '<label class="nd-check"><input type="checkbox" data-nd="' + d.field + '"><i class="nd-dot" style="background:' + d.colour + '"></i>' +
			     esc(lang === 'en' ? d.en : d.fr) + '</label>';
			if (d.field === 'intellectual_disability')
				h += '<label class="nd-field nd-sub" data-show="intellectual_disability"><span>' + esc(t.id_severity) + '</span>' + select('id_severity', t) + '</label>';
		});
		h += '</div><div class="nd-section">' + esc(t.assessments) + '</div><div class="nd-assessments"></div>' +
		     '<button type="button" class="btn btn-default btn-xs nd-add">+ ' + esc(t.add) + '</button>';
		h += '<div class="nd-section"></div><label class="nd-check"><input type="checkbox" data-nd="regression">' + esc(t.regression) + '</label>' +
		     '<label class="nd-field nd-sub" data-show="regression"><span>' + esc(t.regression_age_months) + '</span>' +
		     '<input class="form-control input-sm" type="number" min="0" data-nd="regression_age_months"></label>';
		h += '<div class="nd-grid"><label class="nd-field"><span>' + esc(t.educational_placement) + '</span>' + select('educational_placement', t) + '</label>' +
		     '<label class="nd-field"><span>' + esc(t.functional_level) + '</span>' + select('functional_level', t) + '</label></div>';
		h += '<label class="nd-field nd-notes"><span>' + esc(t.notes) + '</span><textarea class="form-control input-sm" rows="2" data-nd="neurodev_notes" placeholder="' +
		     esc(t.notes_placeholder) + '"></textarea></label>';
		el.innerHTML = h;
		el.setAttribute('data-lang', L(lang));
		var show = function () {
			Array.prototype.forEach.call(el.querySelectorAll('[data-show]'), function (s) {
				var box = el.querySelector('input[data-nd="' + s.getAttribute('data-show') + '"]');
				s.style.display = box && box.checked ? '' : 'none';
			});
		};
		el.addEventListener('change', show);
		el.querySelector('.nd-add').addEventListener('click', function () {
			el.querySelector('.nd-assessments').insertAdjacentHTML('beforeend', assessmentRow(t));
		});
		el.addEventListener('click', function (e) {
			if (e.target.classList && e.target.classList.contains('nd-remove')) e.target.closest('.nd-assessment').remove();
		});
		el.__ndShow = show;
		show();
	}

	function fill(el, nd) {
		nd = nd || {};
		var t = TEXT[el.getAttribute('data-lang') || 'fr'];
		Array.prototype.forEach.call(el.querySelectorAll('[data-nd]'), function (f) {
			var v = nd[f.getAttribute('data-nd')];
			if (f.type === 'checkbox') f.checked = !!v;
			else f.value = v === undefined || v === null ? '' : v;
		});
		el.querySelector('.nd-assessments').innerHTML = (nd.assessments || []).map(function (a) { return assessmentRow(t, a); }).join('');
		if (el.__ndShow) el.__ndShow();
	}

	function read(el) {
		var nd = {};
		Array.prototype.forEach.call(el.querySelectorAll('[data-nd]'), function (f) {
			var k = f.getAttribute('data-nd');
			if (f.type === 'checkbox') { if (f.checked) nd[k] = true; return; }
			var v = String(f.value).trim();
			if (v === '') return;
			nd[k] = f.type === 'number' ? Number(v) : v;
		});
		if (!nd.intellectual_disability) delete nd.id_severity;
		if (!nd.regression) delete nd.regression_age_months;
		var list = [];
		Array.prototype.forEach.call(el.querySelectorAll('.nd-assessment'), function (r) {
			var a = {}, get = function (k) { return String(r.querySelector('[data-a="' + k + '"]').value).trim(); };
			if (get('type')) a.type = get('type');
			if (get('score') !== '') a.score = Number(get('score'));
			if (get('date')) a.date = get('date');
			if (Object.keys(a).length) list.push(a);
		});
		if (list.length) nd.assessments = list;
		return Object.keys(nd).length ? nd : undefined;
	}

	// ---------- the diagnoses as diseases of the person ----------

	function keysOf(d) { return [keyOf(d, 'fr'), keyOf(d, 'en')].concat(d.enBefore || []); }
	function hasDisease(row, key) {
		for (var i = 1; i <= 3; i++) if (row['Disease' + i] === key) return true;
		return Object.prototype.hasOwnProperty.call(row, key + '_diagnosis_age');
	}
	function removeDisease(row, keys) {
		for (var i = 1; i <= 3; i++) if (keys.indexOf(row['Disease' + i]) >= 0) { row['Disease' + i] = ''; row['Age' + i] = ''; }
		keys.forEach(function (k) { delete row[k + '_diagnosis_age']; });
	}
	// The HPO sign of a diagnosis ticked, in the person's record (phenotype), present and pinned, as gtNodes.pinTerm (js/nodes.js)
	// records a disease added from the record: the files have its code. One unticked: taken out, unless it was recorded under
	// another name. Without the catalogue too: the codes are those of GeneTreePhenotype.clinicName
	function syncSign(row, d, on, P) {
		var keys = [d.fr, d.en], t = P && P.clinicName(d.fr);
		if (!t || (!on && !row.phenotype)) return;
		var ph = P.ensurePhenotype(row.phenotype), age = '';
		if (on) {
			for (var i = 1; i <= 3; i++) if (keys.indexOf(row['Disease' + i]) >= 0) age = row['Age' + i];
			keys.forEach(function (k) { if (row[k + '_diagnosis_age']) age = row[k + '_diagnosis_age']; });
			var x = ph.hpo.filter(function (h) { return h.id === t.id; })[0];
			if (!x) { x = {id: t.id}; ph.hpo.push(x); }
			x.label = t.labelFr; x.labelEn = t.labelEn; x.term = t.term; x.status = 'present'; x.pin = true;
			if (age !== undefined && age !== null && age !== '') x.age = age; else delete x.age;
		} else ph.hpo = ph.hpo.filter(function (h) { return h.id !== t.id || (keys.indexOf(h.label) < 0 && keys.indexOf(h.labelEn) < 0); });
		if (ph.hpo.length || ph.diseases.length) row.phenotype = ph; else delete row.phenotype;
	}
	// before / after: the person's neurodev before and after the change. A diagnosis ticked becomes a disease (without
	// an age) in the first free column, else kept as the drawing keeps more diseases; one unticked is removed.
	function syncDiseases(row, before, after, lang, P) {
		before = before || {}; after = after || {};
		DIAGNOSES.forEach(function (d) {
			var keys = keysOf(d), key = keyOf(d, L(lang));
			if (after[d.field] && !before[d.field]) {
				if (!keys.some(function (k) { return hasDisease(row, k); })) {
					for (var i = 1; i <= 3 && String(row['Disease' + i] || '').trim(); i++) ;
					if (i <= 3) { row['Disease' + i] = key; row['Age' + i] = ''; }
					else row[key + '_diagnosis_age'] = '';
				} else if (d.enBefore && hasDisease(row, d.enBefore)) return;      // its former name: no sign under another one
				syncSign(row, d, true, P);
			} else if (!after[d.field] && before[d.field]) {
				removeDisease(row, keys);
				syncSign(row, d, false, P);
			}
		});
		return row;
	}

	function keyPairs() {
		var out = {};
		DIAGNOSES.forEach(function (d) { out[d.field] = keysOf(d); });
		return out;
	}
	function colourOf(key) {
		var d = DIAGNOSES.filter(function (x) { return keysOf(x).indexOf(key) >= 0; })[0];
		return d ? d.colour : null;
	}

	// ---------- the clinical history ----------

	function narrative(nd, lang) {
		if (!nd) return '';
		var fr = L(lang) === 'fr', parts = [], steps = [];
		DIAGNOSES.forEach(function (d) {
			if (!nd[d.field]) return;
			var n = fr ? d.fr : d.en;
			n = /^[A-Z]{2,}/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1);
			// the severity after the noun in French ("déficience intellectuelle modérée"), before it in English
			if (d.field === 'intellectual_disability' && TEXT.fr[nd.id_severity]) {
				var sev = TEXT[fr ? 'fr' : 'en'][nd.id_severity].toLowerCase();
				n = fr ? n + ' ' + sev : sev + ' ' + n;
			}
			parts.push(n);
		});
		var m = function (v, frText, enText) { if (isFinite(v) && v !== null && v !== '') steps.push((fr ? frText : enText).replace('{n}', Number(v))); };
		m(nd.walking_age_months, 'marche autonome à {n} mois', 'independent walking at {n} months');
		m(nd.first_words_months, 'premiers mots à {n} mois', 'first words at {n} months');
		m(nd.first_sentences_months, 'premières phrases à {n} mois', 'first sentences at {n} months');
		m(nd.toilet_trained_months, 'propreté acquise à {n} mois', 'toilet trained at {n} months');
		if (nd.regression) steps.push((fr ? 'régression développementale' : 'developmental regression') +
			(isFinite(nd.regression_age_months) && nd.regression_age_months !== null ? (fr ? ' à ' : ' at ') + Number(nd.regression_age_months) + (fr ? ' mois' : ' months') : ''));
		if (!parts.length && !steps.length) return '';
		var out = fr ? 'Sur le plan neurodéveloppemental : ' : 'From a neurodevelopmental standpoint: ';
		if (parts.length) out += (fr ? 'diagnostic de ' : 'diagnosis of ') + parts.join(', ');
		if (steps.length) out += (parts.length ? '. ' : '') + (fr ? 'Jalons : ' : 'Milestones: ') + steps.join(', ');
		return esc(out) + '.';
	}

	return {DIAGNOSES: DIAGNOSES, render: render, fill: fill, read: read, syncDiseases: syncDiseases,
	        narrative: narrative, keyPairs: keyPairs, colourOf: colourOf};
});
