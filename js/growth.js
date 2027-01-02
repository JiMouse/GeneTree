// The window "Mesures et courbe" of a person (button of the record, js/nodes.js): every visit in a table (day, height,
// weight, head circumference, with their SD) and the growth curve. Saved together, one Undo step.
//
//   gtGrowth.open(name, opts)     the window, for the person `name` of the drawing
//   gtGrowth.fields(el, row, who) the last visit in the tab "Neurodéveloppement" (js/indexWidgets.js), for a row of the table: the
//                                 same data as in the record. who(): {sex, dbirth, yob, age, status} as they are now, for the SD (they can
//                                 change beside the tab). -> {set(k, v), show(), typed(): changed here, save(me, before)}
//
// The visits: js/measures.js; the curve: js/growth-chart.js; the birth: js/birth.js (read only here).
(function (gtGrowth, $) {
	'use strict';

	var TEXT = {
		fr: {
			title: 'Mesures et courbe', on: 'Date', hgt: 'Taille (cm)', wgt: 'Poids (kg)', hc: 'PC (cm)', add: 'Ajouter une mesure', remove: 'Retirer cette mesure',
			birth: 'Naissance', wk: 'SA', edit_birth: 'Se saisit dans Neurodéveloppement, Naissance.', birth_need: 'Les DS de naissance demandent le terme et le sexe.',
			birth_ref: 'DS de naissance : {n}.', own_ref: 'DS de {k} : {n}.', choose: 'Courbes de référence…', height: 'Taille', weight: 'Poids', bmi: 'IMC', head: 'PC', baby: '0 à 3 ans', full: 'Toute la courbe',
			months: 'Âge (mois)', years: 'Âge (années)', corrected: 'corrigé : ', note_corrected: 'Naissance à {n} SA : DS et courbe à l\'âge corrigé (terme de 40 SA) jusqu\'à 2 ans.',
			before_term: 'avant le terme', target: 'Taille cible (parents) : {n} ± 10 cm.', approx: 'Date de naissance incomplète : âges et DS approchés.',
			no_sex: 'Sexe à préciser : ni DS ni courbe.', no_age: 'Date de naissance à saisir : ni DS ni courbe.', page: 'Bilan auxologique',
			page_hint: 'Ouvre le bilan auxologique avec la dernière mesure et la précédente. Rien n\'est envoyé ni gardé.',
			refs: 'Références : OMS (taille, poids jusqu\'à 10 ans), OMS puis IOTF (IMC), étude néerlandaise de 1997 (PC).',
			e_day: 'Chaque mesure a besoin d\'une date.', e_future: 'Une date est dans le futur.', e_before: 'Une date est avant la naissance.', e_twice: 'Deux mesures ont la même date.',
			e_value: 'Une valeur est impossible (taille 20 à 230 cm, poids 0,3 à 300 kg, PC 14 à 70 cm).', leave: 'Fermer sans enregistrer les changements ?',
			save: 'Enregistrer', close: 'Annuler', part: 'Mensurations', wrong: 'À vérifier : attendu entre {a} et {b}', future: 'Cette date est dans le futur.',
			kept: 'Nouvelle mesure. Celle du {n} est gardée. Si c\'était une correction, remettez cette date.', earlier: 'Mesures précédentes et courbe : bouton « Mesures et courbe » de la fiche.'
		},
		en: {
			title: 'Measurements and curve', on: 'Date', hgt: 'Height (cm)', wgt: 'Weight (kg)', hc: 'Head (cm)', add: 'Add a measurement', remove: 'Remove this measurement',
			birth: 'Birth', wk: 'weeks', edit_birth: 'Entered in Neurodevelopment, Birth.', birth_need: 'The SD at birth need the term and the sex.',
			birth_ref: 'SD at birth: {n}.', own_ref: 'SD of {k}: {n}.', choose: 'Reference curves…', height: 'Height', weight: 'Weight', bmi: 'BMI', head: 'Head', baby: '0 to 3 years', full: 'Whole curve',
			months: 'Age (months)', years: 'Age (years)', corrected: 'corrected: ', note_corrected: 'Born at {n} weeks: SD and curve at the corrected age (term of 40 weeks) until 2 years.',
			before_term: 'before the term', target: 'Target height (parents): {n} ± 10 cm.', approx: 'Incomplete date of birth: approximate ages and SD.',
			no_sex: 'The sex is needed for the SD and the curve.', no_age: 'The date of birth is needed for the SD and the curve.', page: 'Growth assessment',
			page_hint: 'Opens the growth assessment with the last measurement and the one before. Nothing is sent or kept.',
			refs: 'References: WHO (height, weight to 10 years), WHO then IOTF (BMI), Dutch study of 1997 (head).',
			e_day: 'Each measurement needs a date.', e_future: 'A date is in the future.', e_before: 'A date is before the birth.', e_twice: 'Two measurements have the same date.',
			e_value: 'A value is impossible (height 20 to 230 cm, weight 0.3 to 300 kg, head 14 to 70 cm).', leave: 'Close without saving the changes?',
			save: 'Save', close: 'Cancel', part: 'Measurements', wrong: 'Please check: expected between {a} and {b}', future: 'This date is in the future.',
			kept: 'New measurement. The one of {n} is kept. If it was a correction, put this date back.', earlier: 'Earlier measurements and curve: button "Measurements and curve" of the record.'
		}
	};
	var KEYS = ['hgt', 'wgt', 'hc'], KINDS = {height: 'hgt', weight: 'wgt', bmi: 'bmi', hc: 'hc'}, LIMITS = {hgt: [20, 230], wgt: [0.3, 300], hc: [14, 70]};

	function en() { return window.GT_LANG === 'eng'; }
	function T(k, n) { return TEXT[en() ? 'en' : 'fr'][k].replace('{n}', n); }
	function dec(v) { return en() ? String(v) : String(v).replace('.', ','); }
	function num(v) { v = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return v > 0 ? v : null; }
	function iso(dbirth) { var m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(dbirth || '').trim()); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; }

	gtGrowth.fields = function (el, row, who) {
		var was = {hgt: row.hgt, wgt: row.wgt, hc: row.hc, measured_on: row.measured_on}, touched = false, dayChosen = false;
		var $el = $(el).empty().append($('<div class="nd-section">').text(T('part'))), $grid = $('<div class="nd-grid">').appendTo($el), $f = {};
		KEYS.concat('on').forEach(function (k) {
			$f[k] = $('<input class="form-control input-sm">').attr(k === 'on' ? {type: 'date', max: gtMeasures.today()} : {type: 'number', step: 'any', min: LIMITS[k][0], max: LIMITS[k][1]})
				.attr('data-measure', k).val((k === 'on' ? was.measured_on : was[k]) || '');
			$('<label class="nd-field">').append($('<span>').text(k === 'on' ? lang.ed_measured_on : T(k)), $f[k], '<em class="nd-sd"></em><em class="nd-wrong" role="alert"></em>').appendTo($grid);
		});
		var $sd = $('<p class="nd-hint nd-ds-note" role="status">').appendTo($el), $note = $('<p class="nd-hint" role="status">').appendTo($el);
		function typed() { return {hgt: $f.hgt.val(), wgt: $f.wgt.val(), hc: $f.hc.val()}; }
		function anew(t) { var c = gtMeasures.changes(was, t); return !!was.measured_on && $f.on.val() !== '' && $f.on.val() !== was.measured_on && c.changed.length + c.added.length > 0; }
		function show() {
			var t = typed(), born = document.getElementById('birthData');
			var p = Object.assign(who(), {birth: born && window.gtBirth ? gtBirth.read(born) : row.birth, measured_on: $f.on.val()}), wrong = {};
			KEYS.forEach(function (k) { var n = num(t[k]); wrong[k] = n !== null && (n < LIMITS[k][0] || n > LIMITS[k][1]); p[k] = wrong[k] ? '' : t[k]; });
			var r = gtMeasures.sd(p);
			$sd.text(gtMeasures.note(r, gtMeasures.preterm(p).weeks)).toggleClass('nd-ds-none', !!r.reason);
			KEYS.forEach(function (k) {
				var v = r.sd[k], none = v === null || v === undefined || isNaN(v);
				$f[k].siblings('.nd-sd').text(none ? '' : (r.approx ? '≈ ' : '') + dec(GTBio.formatSD(v, lang.ed_ds))).toggleClass('nd-out', !none && Math.abs(v) >= 2);
				$f[k].siblings('.nd-wrong').text(wrong[k] ? T('wrong').replace('{a}', dec(LIMITS[k][0])).replace('{b}', LIMITS[k][1]) : '');
			});
			$f.on.siblings('.nd-wrong').text($f.on.val() > gtMeasures.today() ? T('future') : '');
			$note.text([anew(t) ? T('kept', gtMeasures.dayWords(was.measured_on, !en())) : '', row.earlier_measures ? T('earlier') : ''].filter(Boolean).join(' '));
		}
		function moved() {		// the day, unless it was chosen: of today for a first measurement or one typed over another (js/measures.js, dayAfter)
			if (!dayChosen) $f.on.val(gtMeasures.dayAfter(was, typed()) || '');
			show();
		}
		KEYS.forEach(function (k) { $f[k].on('input', function () { touched = true; moved(); $(el).trigger('gtmeasure', [k, this.value]); }); });
		$f.on.on('change', function () { touched = dayChosen = true; show(); });
		$('#birthData').on('change', show);
		show();
		return {
			set: function (k, v) { if ($f[k].val() !== v) { $f[k].val(v); moved(); } },
			show: show,
			typed: function () { return touched; },
			save: function (me, before) {
				var t = typed(), day = $f.on.val();
				// as a child or as an adult, from the age of now (js/measures.js, put)
				var p = Object.assign(who(), {bmi: me.bmi, earlier_measures: me.earlier_measures, measured_on: day}, t);
				if (anew(t)) gtMeasures.renew(p, before, day);
				else gtMeasures.put(p, gtMeasures.visits(p));
				KEYS.concat('bmi', 'measured_on', 'earlier_measures').forEach(function (k) { if (p[k] === undefined || p[k] === '') delete me[k]; else me[k] = p[k]; });
			}
		};
	};

	gtGrowth.open = function (name, opts) {
		var dataset = gtHistory.current(opts), p = family.get(dataset, name);
		if (!p) return;
		var kind = 'height', baby = null, father = family.get(dataset, p.father), mother = family.get(dataset, p.mother);
		var $d = $('<div class="gt-growth" id="growthDialog">'), birth = p.birth || {};

		// ---------- the table ----------
		var $list = $('<div class="gt-growth-list">').appendTo($d), $rows = $('<tbody>');
		$('<table>').append($('<thead>').append($('<tr>').append(['on'].concat(KEYS).map(function (k) { return $('<th scope="col">').text(T(k)); }), '<th></th>')), $rows).appendTo($list);
		if (birth.weight_g || birth.length_cm || birth.hc_cm) {
			var term = birth.term_weeks ? ' (' + birth.term_weeks + ' ' + T('wk') + (birth.term_days ? ' + ' + birth.term_days : '') + ')' : '';
			$('<tr class="gr-birth">').attr('title', T('edit_birth')).append($('<td>').text(T('birth') + term),
				[['length_cm', birth.length_cm], ['weight_g', birth.weight_g ? birth.weight_g / 1000 : ''], ['hc_cm', birth.hc_cm]].map(function (v) {
					return $('<td>').append($('<div>').text(v[1] ? dec(v[1]) : ''), $('<span class="gr-sd">').attr('data-birth-sd', v[0]));
				}), '<td></td>').appendTo($rows);
		}
		function addRow(v) {
			var $r = $('<tr class="gr-visit">').appendTo($rows);
			$('<td>').append($('<input type="date" class="form-control" data-k="on">').attr({'aria-label': T('on'), max: gtMeasures.today()}).val(v.on || ''), '<span class="gr-sd gr-age"></span>').appendTo($r);
			KEYS.forEach(function (k) {
				$('<td>').append($('<input type="number" step="any" class="form-control">').attr({'data-k': k, 'aria-label': T(k), min: LIMITS[k][0], max: LIMITS[k][1]}).val(v[k] || ''),
					$('<span class="gr-sd">').attr('data-sd', k)).appendTo($r);
			});
			$('<td>').append($('<button type="button" class="btn btn-link btn-xs gr-remove">✕</button>').attr({title: T('remove'), 'aria-label': T('remove')})).appendTo($r);
			return $r;
		}
		gtMeasures.visits(p).forEach(addRow);
		$('<button type="button" class="nm-btn" id="growthAdd">').text('+ ' + T('add')).appendTo($list).on('click', function () { addRow({}).find('input').first().trigger('focus'); });
		var $error = $('<p class="gr-error" role="alert">').appendTo($list), $notes = $('<div>').appendTo($list);

		// ---------- the curve ----------
		var $chart = $('<div class="gt-growth-chart">').appendTo($d), $kinds = $('<div class="gr-kinds" role="group">').appendTo($chart);
		Object.keys(KINDS).forEach(function (k) {
			$('<button type="button" class="nm-btn">').attr('data-kind', k).text(T(k === 'hc' ? 'head' : k)).appendTo($kinds).on('click', function () { kind = k; show(); });
		});
		var $range = $('<button type="button" class="nm-btn gr-range" id="growthRange">').appendTo($kinds).on('click', function () { baby = !baby; show(); });
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', '0 0 ' + gtGrowthChart.WIDTH + ' ' + gtGrowthChart.HEIGHT); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', T('title'));
		var $refs = $('<p class="gr-note">').text(T('refs') + ' ');
		$('<button type="button" class="btn btn-link btn-xs" id="growthCurves">').text(T('choose')).on('click', function () { gtReferences.open(); }).appendTo($refs);
		$chart.append(svg, $refs);

		function typed() {
			return $rows.children('.gr-visit').get().map(function (tr) {
				var v = {};
				$(tr).find('[data-k]').each(function () { v[$(this).attr('data-k')] = $.trim(this.value); });
				return v;
			});
		}
		function filled(v) { return KEYS.some(function (k) { return v[k]; }); }
		function scores(v) { return gtMeasures.sd($.extend({}, p, {hgt: v.hgt, wgt: v.wgt, hc: v.hc, measured_on: v.on})); }
		function sdText(r, v) { return v === null || v === undefined ? '' : (r.approx ? '≈ ' : '') + dec(GTBio.formatSD(v, lang.ed_ds)); }
		function ageText(r) {
			if (r.years === null) return '';
			var words = function (m) { return GTBio.ageWords(Math.floor(m / 12), m % 12, !en()); };
			if (r.months === null) return (en() ? 'about ' : 'vers ') + words(Math.floor(r.years) * 12);
			return words(r.months) + (r.correctedMonths !== null ? ' (' + T('corrected') + words(r.correctedMonths) + ')' : r.reason === 'early' ? ' (' + T('before_term') + ')' : '');
		}

		function show() {
			var points = [], approx = false, corrected = false, reason = null, mine = {};
			var target = gtMeasures.target(p, father, mother);
			// the birth, on the curve of a child born at term (or whose term is not known); in the order of the ages
			var atBirth = {height: num(birth.length_cm), weight: birth.weight_g >= 200 ? birth.weight_g / 1000 : null, hc: num(birth.hc_cm)};
			if (atBirth.height && atBirth.weight) atBirth.bmi = GTBio.calcBMI(atBirth.weight, atBirth.height);
			if (!gtMeasures.preterm(p).years && atBirth[kind]) points.push({age: 0, value: atBirth[kind], title: T('birth')});
			$rows.children('.gr-visit').each(function (i) {
				var v = typed()[i], r = v.on ? scores(v) : null, $r = $(this);
				if (r && filled(v)) { approx = approx || r.approx; corrected = corrected || r.corrected !== null; reason = reason || (r.reason === 'early' ? null : r.reason); }
				if (r) $.extend(mine, r.own);
				$r.find('.gr-age').text(r ? ageText(filled(v) ? r : scores({on: v.on, hgt: '1'})) : '');
				KEYS.forEach(function (k) {
					var z = r ? r.sd[k] : null;
					$r.find('[data-sd="' + k + '"]').text(r ? sdText(r, z) : '').toggleClass('gr-out', z !== null && Math.abs(z) >= 2);
				});
				var value = r && (kind === 'bmi' ? r.bmi : num(v[KINDS[kind]])), age = r ? (r.corrected !== null ? r.corrected : r.years) : null;
				if (value && age !== null) points.push({age: age, value: value, title: gtMeasures.dayWords(v.on, !en()) + ', ' + dec(Math.round(value * 10) / 10)});
			});
			points.sort(function (a, b) { return a.age - b.age; });
			$kinds.children('[data-kind]').each(function () { $(this).attr('aria-pressed', $(this).attr('data-kind') === kind ? 'true' : 'false'); });
			var sex = p.sex === 'M' || p.sex === 'F' ? p.sex : null, ref = GTBio.referenceFor({}, kind), last = points[points.length - 1];
			// the curves of the user, when they cover the last measurement (without one: as chosen)
			var own = sex && kind !== 'bmi' && gtReferences.growth();
			if (own && own[kind] && (!last || GTBio.interpolate(own[kind][sex], last.age))) ref = GTBio.referenceFor({own: own}, kind);
			// a child under three: the first years, unless the whole curve is asked for
			var young = !!sex && ref.years > gtGrowthChart.BABY && !!last && last.age < gtGrowthChart.BABY, first = young && baby !== false;
			$range.toggle(young).text(T(first ? 'full' : 'baby'));
			if (sex) gtGrowthChart.draw(svg, {kind: kind, table: ref[sex], years: ref.years, baby: first, axis: T(first ? 'months' : 'years'), points: points,
				target: kind === 'height' && target ? {value: target.tmp, range: target.range} : null});
			$(svg).toggle(!!sex);
			$notes.empty();
			var note = function (t) { return $('<p class="gr-note">').text(t).appendTo($notes); };
			if (!sex) note(T('no_sex')); else if (reason === 'age') note(T('no_age')); else if (approx) note(T('approx'));
			if (corrected || (gtMeasures.preterm(p).years && !typed().some(filled))) note(T('note_corrected', gtMeasures.preterm(p).weeks));
			if (target) note(T('target', dec(Math.round(target.tmp))));
			var used = KEYS.filter(function (k) { return mine[k]; }).map(function (k) { return T({hgt: 'height', wgt: 'weight', hc: 'head'}[k]).replace(/^[A-Z](?=[a-z])/, function (c) { return c.toLowerCase(); }); });
			if (used.length) note(T('own_ref', gtReferences.growth().name[en() ? 'en' : 'fr']).replace('{k}', used.join(', ')));
			var atTerm = gtReferences.birth(), z = GTBioOwn.birthScores(atTerm, birth, p.sex);
			$rows.find('[data-birth-sd]').each(function () {
				var v = z[$(this).attr('data-birth-sd')];
				$(this).text(v === null ? '' : dec(GTBio.formatSD(v, lang.ed_ds))).toggleClass('gr-out', v !== null && Math.abs(v) >= 2);
			});
			if ($rows.children('.gr-birth').length) note(birth.term_weeks && sex ? T('birth_ref', atTerm.name[en() ? 'en' : 'fr']) : T('birth_need'));
		}

		// ---------- saving ----------
		function problem(list) {
			var born = iso(p.dbirth), seen = {}, bad = '';
			$rows.find('.gr-bad').removeClass('gr-bad');
			$rows.children('.gr-visit').each(function (i) {
				var v = list[i], $r = $(this), mark = function (k, why) { $r.find('[data-k="' + k + '"]').addClass('gr-bad'); bad = bad || why; };
				// (a number field gives "" for what is not a number)
				KEYS.forEach(function (k) {
					var n = Number(v[k]), field = $r.find('[data-k="' + k + '"]').get(0);
					if ((v[k] && !(n >= LIMITS[k][0] && n <= LIMITS[k][1])) || (field.validity && field.validity.badInput)) mark(k, 'e_value');
				});
				if (!filled(v)) return;
				if (!v.on) { if (list.filter(filled).length > 1) mark('on', 'e_day'); return; }		// (one visit alone, of an older file: as it was)
				if (v.on > gtMeasures.today()) mark('on', 'e_future');
				else if (born && v.on < born) mark('on', 'e_before');
				if (seen[v.on]) mark('on', 'e_twice');
				seen[v.on] = true;
			});
			$error.text(bad ? T(bad) : '');
			return bad;
		}
		var start = JSON.stringify(typed().filter(filled)), saved = false;
		function changed() { return JSON.stringify(typed().filter(filled)) !== start; }
		function save() {
			if (problem(typed())) return;
			if (changed()) {
				var ds = ptree.copy_dataset(gtHistory.current(opts)), person = family.get(ds, name);
				if (person) {
					gtMeasures.put(person, typed());
					opts.dataset = ds;
					ptree.rebuild(opts);
				}
			}
			saved = true;
			$d.dialog('close');
			gtNodes.refreshEditor(opts, name);
		}

		// The growth assessment, filled in: the page reads it in this window, once, and erases it; not in its address. (Handed over by
		// the storage of the tab, erased just after: Safari copies that storage a moment later, and the page could open empty.)
		function openPage() {
			var list = typed().filter(function (v) { return filled(v) && v.on; }).sort(function (a, b) { return a.on < b.on ? -1 : 1; }), last = list.pop() || {};
			var before = list.filter(function (v) { return v.hgt; }).pop(), tall = function (q) { return q && !q.noparents && num(q.hgt) ? String(q.hgt) : ''; };
			var o = {sex: p.sex, dob: iso(p.dbirth), height: last.hgt || '', weight: last.wgt || '', hc: last.hc || '', fatherHeight: tall(father), motherHeight: tall(mother),
				termWeeks: birth.term_weeks ? String(birth.term_weeks) : '', termDays: birth.term_days ? String(birth.term_days) : ''};
			if (last.on) o.dateConsult = last.on;
			if (before) { o.prevDate = before.on; o.prevHeight = before.hgt; }
			window.gtGrowthGiven = JSON.stringify(o);
			window.open('biometrie.html');
		}

		$rows.on('input change', 'input', function () { $error.text(''); $(this).removeClass('gr-bad'); show(); });
		$rows.on('click', '.gr-remove', function () { $(this).closest('tr').remove(); $error.text(''); show(); });
		if (!typed().length) addRow({});
		$d.dialog({
			title: T('title') + ' · ' + (p.display_name || p.name), modal: true, resizable: false, width: Math.min(940, $(window).width() - 16), maxHeight: $(window).height() - 16,
			classes: {'ui-dialog': 'nm-editor gt-info-dialog'}, closeOnEscape: false,
			buttons: [
				{text: T('page'), 'class': 'gt-tb-btn', id: 'growthPage', title: T('page_hint'), click: openPage},
				{text: T('close'), 'class': 'gt-tb-btn', click: function () { $d.dialog('close'); }},
				{text: T('save'), 'class': 'gt-tb-btn gt-tb-primary', id: 'growthSave', click: save}
			],
			beforeClose: function () { return saved || !changed() || window.confirm(T('leave')); },
			close: function () { $(document).off('gtReferencesChanged', show); $d.dialog('destroy').remove(); }
		});
		$(document).on('gtReferencesChanged', show);
		show();
	};
}(window.gtGrowth = window.gtGrowth || {}, jQuery));
