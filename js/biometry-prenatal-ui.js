// Tab "Prénatal" of the growth assessment page: the fields, the WHO percentile curves and the paragraph of the letter.
// The calculations are in js/biometry-prenatal.js (GTPrenatal). Built by js/biometry-ui.js, which gives its helpers.
// Nothing is sent or kept: closing the page forgets everything.
(function () {
	'use strict';

	var TEXT = {
		fr: {
			sex: "Sexe du fœtus", unknown: "Non précisé", male: "Masculin", female: "Féminin",
			term: "Terme", weeks: "Semaines (SA)", days: "Jours",
			measurements: "Biométries", bpd: "BIP (mm)", hc: "PC (mm)", ac: "PA (mm)", fl: "Fémur (mm)", hl: "Humérus (mm)",
			efw: "EPF du CR (g)", efwAuto: "calculée",
			bpdNote: "BIP mesuré de table externe à table interne (technique de l'OMS).",
			results: "Résultats", efwResult: "EPF", efwCalc: "EPF (Hadlock)",
			report: "Rapport clinique", copy: "Copier dans le presse-papiers", copied: "Copié !",
			chart: "Courbe de croissance fœtale", c_bpd: "BIP", c_hc: "PC", c_ac: "PA", c_fl: "Fémur", c_hl: "Humérus", c_efw: "EPF",
			noTerm: "Saisir le terme en SA et jours (0 à 6) pour calculer les percentiles",
			range: "Les courbes de l'OMS vont de 14 SA à 40 SA : pas de percentile à ce terme",
			unit: "en mm ?", unitG: "en g ?", axis: "Terme (SA)", reset: "Effacer",
			references: "Références : courbes de croissance fœtale de l'OMS (Kiserud et al., PLoS Med 2017, CC BY 4.0), recommandées par le CNGOF et la SFN (2022). Elles donnent des percentiles, pas de DS : au-delà du dernier percentile, le résultat est « < 2,5e » ou « > 97,5e » (« < 5e » ou « > 95e » pour l'EPF selon le sexe)."
		},
		en: {
			sex: "Fetal sex", unknown: "Not given", male: "Male", female: "Female",
			term: "Gestational age", weeks: "Weeks (from LMP)", days: "Days",
			measurements: "Biometry", bpd: "BPD (mm)", hc: "HC (mm)", ac: "AC (mm)", fl: "Femur (mm)", hl: "Humerus (mm)",
			efw: "Reported EFW (g)", efwAuto: "calculated",
			bpdNote: "BPD measured outer to inner (WHO technique).",
			results: "Results", efwResult: "EFW", efwCalc: "EFW (Hadlock)",
			report: "Clinical report", copy: "Copy to clipboard", copied: "Copied!",
			chart: "Fetal growth curve", c_bpd: "BPD", c_hc: "HC", c_ac: "AC", c_fl: "Femur", c_hl: "Humerus", c_efw: "EFW",
			noTerm: "Enter the gestational age in weeks and days (0 to 6) to compute percentiles",
			range: "The WHO charts go from 14 to 40 weeks: no percentile at this gestational age",
			unit: "in mm?", unitG: "in g?", axis: "Gestational age (weeks)", reset: "Clear",
			references: "References: WHO fetal growth charts (Kiserud et al., PLoS Med 2017, CC BY 4.0), recommended in France by the CNGOF and the SFN (2022). They give percentiles, not SD scores: beyond the last percentile the result is “< 2.5th” or “> 97.5th” (“< 5th” or “> 95th” for the EFW by sex)."
		}
	};
	var FIELDS = ['weeks', 'days', 'bpd', 'hc', 'ac', 'fl', 'hl', 'efw'];
	var P = window.GTPrenatal, form = {}, chart = 'hc', root = null, ui = null;

	function T(k) { return TEXT[ui.lang()][k] || TEXT.fr[k] || k; }
	function reset() { form = {sex: ''}; FIELDS.forEach(function (f) { form[f] = ''; }); }
	function byId(id) { return document.getElementById(id); }

	function field(name, max) {
		var row = ui.el('div', 'bio-row'), id = 'pre_' + name;
		var label = ui.el('label', null, T(name)); label.htmlFor = id;
		var input = ui.el('input', 'form-control input-sm');
		input.type = 'number'; input.id = id; input.name = name; input.min = 0; input.step = max ? 1 : 'any';
		if (max) input.max = max;
		if (name === 'efw') input.placeholder = T('efwAuto');
		input.value = form[name];
		input.addEventListener('input', function () { form[name] = input.value; update(); });
		row.appendChild(label); row.appendChild(input);
		var rank = ui.el('span', 'bio-sd'); rank.id = id + '_rank'; row.appendChild(rank);
		return row;
	}
	function choices(cls, list, on, pick) {
		var box = ui.el('div', cls);
		list.forEach(function (c) {
			var b = ui.el('button', 'bio-seg-btn' + (on === c[0] ? ' bio-on' : ''), c[1]);
			b.type = 'button'; b.setAttribute(c[2], c[0]); b.setAttribute('aria-pressed', on === c[0] ? 'true' : 'false');
			b.addEventListener('click', function () { pick(c[0]); build(root, ui); });
			box.appendChild(b);
		});
		return box;
	}

	// adds the tab to the page; helpers: {el, lang, section} of js/biometry-ui.js
	function build(into, helpers) {
		root = into; ui = helpers;
		root.innerHTML = '';
		var el = ui.el, cols = el('div', 'bio-cols');

		var left = el('div', 'bio-col bio-form');
		left.appendChild(ui.section(T('term')));
		left.appendChild(field('weeks', 42));
		left.appendChild(field('days', 6));
		left.appendChild(ui.section(T('sex')));
		left.appendChild(choices('bio-seg', [['', T('unknown'), 'data-sex'], ['M', T('male'), 'data-sex'], ['F', T('female'), 'data-sex']],
			form.sex, function (s) { form.sex = s; }));
		left.appendChild(ui.section(T('measurements')));
		['bpd', 'hc', 'ac', 'fl', 'hl', 'efw'].forEach(function (f) { left.appendChild(field(f)); });
		left.appendChild(el('div', 'bio-note bio-hint', T('bpdNote')));
		var clear = el('button', 'btn btn-link btn-sm bio-clear', T('reset'));
		clear.type = 'button'; clear.id = 'pre_reset';
		clear.addEventListener('click', function () { reset(); build(root, ui); });
		left.appendChild(clear);

		var centre = el('div', 'bio-col bio-chart');
		centre.appendChild(choices('bio-seg bio-tabs', ['hc', 'bpd', 'ac', 'fl', 'hl', 'efw'].map(function (c) { return [c, T('c_' + c), 'data-chart']; }),
			chart, function (c) { chart = c; }));
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.id = 'pre_svg'; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
		svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', T('chart'));
		centre.appendChild(svg);
		var warn = el('p', 'bio-warn'); warn.id = 'pre_warn'; centre.appendChild(warn);

		var right = el('div', 'bio-col bio-results');
		right.appendChild(el('h3', 'bio-title', T('results')));
		var list = el('div'); list.id = 'pre_results'; right.appendChild(list);
		var rep = el('div', 'bio-report'), head = el('div', 'bio-report-head'); rep.id = 'pre_report';
		head.appendChild(el('h3', 'bio-title', T('report')));
		var copy = el('button', 'btn btn-link btn-sm', T('copy'));
		copy.type = 'button'; copy.id = 'pre_copy';
		copy.addEventListener('click', function () {
			var done = function () { copy.textContent = T('copied'); setTimeout(function () { copy.textContent = T('copy'); }, 2000); };
			if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(byId('pre_text').textContent).then(done, function () {});
		});
		head.appendChild(copy); rep.appendChild(head);
		var text = el('div', 'bio-text'); text.id = 'pre_text'; rep.appendChild(text);
		right.appendChild(rep);

		cols.appendChild(left); cols.appendChild(centre); cols.appendChild(right);
		root.appendChild(cols);
		root.appendChild(el('p', 'bio-refs', T('references')));
		update();
	}

	// the results shown again after each value typed (the fields are not built again: the cursor stays)
	function update() {
		var r = P.compute(form), L = ui.lang(), list = byId('pre_results');
		list.innerHTML = '';
		var show = function (name, m, label, value) {
			var cell = byId('pre_' + name + '_rank'), cls = m ? P.level(m.rank) : '';
			var said = !m ? '' : m.unit ? T(name === 'efw' ? 'unitG' : 'unit') : P.formatRank(m.rank, L);
			cell.textContent = said.replace(' percentile', '');
			cell.className = 'bio-sd' + (m && m.unit ? ' bio-mid' : cls ? ' bio-' + cls : '');
			if (!m || !(m.rank || (name === 'efw' && !m.unit))) return;
			var d = ui.el('div', 'bio-result' + (cls ? ' bio-' + cls : ''));
			d.appendChild(ui.el('span', null, label));
			d.appendChild(ui.el('span', 'bio-val', value + (said ? said : '')));
			list.appendChild(d);
		};
		P.MEASURES.forEach(function (k) { show(k, r.measures[k], T('c_' + k), ''); });
		show('efw', r.efw, T(r.efw && r.efw.given ? 'efwResult' : 'efwCalc'), r.efw ? Math.round(r.efw.value) + ' g' + (r.efw.rank ? ' · ' : '') : '');
		byId('pre_warn').textContent = r.reason === 'range' ? T('range') : r.reason ? T('noTerm') : '';
		var text = P.clinicalText(form, r, L);
		byId('pre_text').textContent = text;
		byId('pre_report').style.display = text ? '' : 'none';
		draw(r);
	}

	// ─── the curves: the lowest percentile, 10, 50, 90 and the highest one, and the fetus ───
	var W = 520, H = 340, M = {top: 20, right: 44, bottom: 40, left: 50};
	var OUTER = 'var(--chart-2sd)', INNER = 'var(--chart-percentile)', MEDIAN = 'var(--chart-median)';

	function draw(r) {
		var svg = d3.select('#pre_svg'), table = chart === 'efw' ? (form.sex === 'M' ? 'efwM' : form.sex === 'F' ? 'efwF' : 'efw') : chart;
		svg.selectAll('*').remove();
		var c = P.CHARTS[table], n = c.p.length, w = W - M.left - M.right, h = H - M.top - M.bottom;
		var mine = chart === 'efw' ? r.efw : r.measures[chart];
		var point = mine && !mine.unit && !r.reason ? mine.value : null;
		var top = c.rows[c.rows.length - 1][n - 1], low = c.rows[0][0];
		var x = d3.scaleLinear().domain([P.FIRST, P.LAST]).range([0, w]);
		var y = d3.scaleLinear().domain([Math.max(0, Math.min(low, point || low) * 0.9), Math.max(top, point || 0) * 1.03]).range([h, 0]);
		var g = svg.append('g').attr('transform', 'translate(' + M.left + ',' + M.top + ')');
		g.append('rect').attr('width', w).attr('height', h).attr('fill', 'var(--chart-back)').attr('rx', 4);
		g.append('g').attr('transform', 'translate(0,' + h + ')').call(d3.axisBottom(x).ticks(13)).selectAll('text').attr('font-size', '10px');
		g.append('g').call(d3.axisLeft(y).ticks(8).tickFormat(String)).selectAll('text').attr('font-size', '10px');
		g.append('g').selectAll('line').data(y.ticks(8)).enter().append('line')
			.attr('x1', 0).attr('x2', w).attr('y1', function (d) { return y(d); }).attr('y2', function (d) { return y(d); })
			.attr('stroke', 'var(--chart-grid)').attr('stroke-dasharray', '2,2');
		var at = function (i) { return c.rows.map(function (row, k) { return [x(P.FIRST + k), y(row[i])]; }); };
		var labels = [];
		[0, c.p.indexOf(10), c.p.indexOf(50), c.p.indexOf(90), n - 1].forEach(function (i) {
			var p = c.p[i], colour = p === 50 ? MEDIAN : p === 10 || p === 90 ? INNER : OUTER, pts = at(i);
			g.append('path').attr('class', 'bio-curve').attr('data-p', p).attr('d', d3.line()(pts)).attr('fill', 'none')
				.attr('stroke', colour).attr('stroke-width', p === 50 ? 2 : 1.4).attr('stroke-dasharray', p === 50 ? null : p === 10 || p === 90 ? '6,3' : '4,3');
			labels.push({y: pts[pts.length - 1][1] + 3, colour: colour, text: ui.lang() === 'fr' ? String(p).replace('.', ',') + 'e' : 'P' + p});
		});
		// the names at the end of the curves, kept 10 apart
		for (var i = 1; i < labels.length; i++) labels[i].y = Math.min(labels[i].y, labels[i - 1].y - 10);
		labels.forEach(function (l) { g.append('text').attr('x', w + 4).attr('y', l.y).attr('font-size', '9px').attr('fill', l.colour).text(l.text); });
		if (point !== null) g.append('circle').attr('class', 'bio-point').attr('cx', x(r.ga)).attr('cy', y(point)).attr('r', 5)
			.attr('fill', 'var(--chart-point)').attr('stroke', 'var(--chart-point-ring)').attr('stroke-width', 2);
		g.append('text').attr('x', w / 2).attr('y', h + 35).attr('text-anchor', 'middle').attr('font-size', '11px').attr('fill', 'var(--chart-text)').text(T('axis'));
		g.append('text').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -38).attr('text-anchor', 'middle')
			.attr('font-size', '11px').attr('fill', 'var(--chart-text)').text(chart === 'efw' ? 'g' : 'mm');
	}

	reset();
	window.GTPrenatalUI = {build: build, form: function () { return form; }};
})();
