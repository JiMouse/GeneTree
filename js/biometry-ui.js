// Growth assessment page (biometrie.html): the fields, the growth curve and the paragraph of the letter.
// Moved from GenoTree, written
// without React; the calculations are in js/biometry-core.js (GTBio), the curve is drawn with d3.
// Nothing is sent or kept: closing the page forgets everything.
(function () {
	'use strict';

	var TEXT = {
		fr: {
			title: "Bilan auxologique",
			sex: "Sexe",
			male: "Masculin",
			female: "Féminin",
			dob: "Date de naissance",
			dateConsult: "Date de consultation",
			age: "Âge",
			ageValue: "{years} ans {months} mois",
			measurements: "Mensurations",
			height: "Taille (cm)",
			weight: "Poids (kg)",
			hc: "Périmètre crânien (cm)",
			sittingHeight: "Taille assis (cm)",
			wingspan: "Envergure (cm)",
			footLength: "Longueur du pied (cm)",
			parents: "Tailles parentales",
			fatherHeight: "Taille du père (cm)",
			motherHeight: "Taille de la mère (cm)",
			tmp: "Taille cible (TMP)",
			puberty: "Stade pubertaire (Tanner)",
			pStage: "Stade P",
			aStage: "Stade A",
			sStage: "Stade S",
			menarche: "Ménarche",
			menarcheYes: "Oui",
			menarcheNo: "Non",
			menarcheDate: "Date des 1ères règles",
			boneAge: "Âge osseux",
			boneAgeGP: "AO Greulich-Pyle (ans)",
			boneAgeRUS: "AO RUS (ans)",
			boneAgeDelta: "AO − âge civil",
			bloodPressure: "Tension artérielle",
			systolic: "Systolique (mmHg)",
			diastolic: "Diastolique (mmHg)",
			velocity: "Vélocité de croissance",
			prevDate: "Date consultation précédente",
			prevHeight: "Taille précédente (cm)",
			velocityResult: "Vélocité",
			results: "Résultats",
			bmi: "IMC (kg/m²)",
			bsa: "Surface corporelle (m²)",
			segInf: "Segment inférieur (cm)",
			ratioTAT: "Ratio taille assis/debout",
			ratioEnv: "Ratio envergure/taille",
			shoeSize: "Pointure (EU)",
			clinicalReport: "Rapport clinique",
			copyReport: "Copier dans le presse-papiers",
			copied: "Copié !",
			chartTitle: "Courbe de croissance",
			chartHeight: "Taille",
			chartWeight: "Poids",
			chartBMI: "IMC",
			chartHC: "PC",
			postnatal: "Enfant",
			prenatal: "Prénatal (échographie)",
			references: "Références : taille, OMS (2006 et 2007 ; mesure couchée avant 2 ans, debout ensuite) ; poids, OMS (jusqu'à 10 ans) ; IMC, OMS avant 2 ans, puis IOTF 2012, comme le carnet de santé ; PC, étude néerlandaise de 1997 (Fredriks et al.), la plus proche des enfants français parmi les références libres, ou OMS (0 à 5 ans) au choix. Adultes : taille comparée à 19 ans, PC à 18 ans.",
			hcRef: "Référence du PC",
			ref_nl: "Pays-Bas 1997",
			ref_who: "OMS",
			refHint_nl: "Europe de l'Ouest, 0 à 18 ans. Par défaut.",
			refHint_who: "Internationale, 0 à 5 ans. Chez les enfants français, ses médianes sont environ 0,6 DS trop basses.",
			noHC: "L'OMS s'arrête à 5 ans : choisir Pays-Bas 1997",
			gradeOver: "surpoids (IOTF)",
			gradeObese: "obésité (IOTF)",
			noWeight: "L'OMS ne donne pas de référence de poids après 10 ans : voir l'IMC",
			noAge: "Saisir la date de naissance pour calculer les DS",
			ds: "ds",
			back: "Retour",
			yr: "ans",
			perYear: "cm/an",
			axisAge: "Âge (années)",
			reset: "Effacer"
		},
		en: {
			title: "Growth Assessment",
			sex: "Sex",
			male: "Male",
			female: "Female",
			dob: "Date of birth",
			dateConsult: "Consultation date",
			age: "Age",
			ageValue: "{years} yr {months} mo",
			measurements: "Measurements",
			height: "Height (cm)",
			weight: "Weight (kg)",
			hc: "Head circ. (cm)",
			sittingHeight: "Sitting height (cm)",
			wingspan: "Wingspan (cm)",
			footLength: "Foot length (cm)",
			parents: "Parental heights",
			fatherHeight: "Father's height (cm)",
			motherHeight: "Mother's height (cm)",
			tmp: "Target height (TMP)",
			puberty: "Pubertal stage (Tanner)",
			pStage: "P stage",
			aStage: "A stage",
			sStage: "S stage",
			menarche: "Menarche",
			menarcheYes: "Yes",
			menarcheNo: "No",
			menarcheDate: "Date of menarche",
			boneAge: "Bone age",
			boneAgeGP: "GP bone age (yr)",
			boneAgeRUS: "RUS bone age (yr)",
			boneAgeDelta: "Bone age − chronological age",
			bloodPressure: "Blood pressure",
			systolic: "Systolic (mmHg)",
			diastolic: "Diastolic (mmHg)",
			velocity: "Growth velocity",
			prevDate: "Previous visit date",
			prevHeight: "Previous height (cm)",
			velocityResult: "Velocity",
			results: "Results",
			bmi: "BMI (kg/m²)",
			bsa: "Body surface area (m²)",
			segInf: "Lower segment (cm)",
			ratioTAT: "Sitting/standing ratio",
			ratioEnv: "Wingspan/height ratio",
			shoeSize: "Shoe size (EU)",
			clinicalReport: "Clinical report",
			copyReport: "Copy to clipboard",
			copied: "Copied!",
			chartTitle: "Growth curve",
			chartHeight: "Height",
			chartWeight: "Weight",
			chartBMI: "BMI",
			chartHC: "Head circ.",
			postnatal: "Child",
			prenatal: "Prenatal (ultrasound)",
			references: "References: height, WHO (2006 and 2007; lying down before 2 years, standing after); weight, WHO (to 10 years); BMI, WHO before 2 years, then IOTF 2012, as in the French health booklet; HC, Dutch study of 1997 (Fredriks et al.), the nearest to French children among the open references, or WHO (0 to 5 years) as chosen. Adults: height compared with 19 years, HC with 18 years.",
			hcRef: "HC reference",
			ref_nl: "Netherlands 1997",
			ref_who: "WHO",
			refHint_nl: "Western Europe, 0 to 18 years. Default.",
			refHint_who: "International, 0 to 5 years. In French children its medians are about 0.6 SD too low.",
			noHC: "WHO stops at 5 years: choose Netherlands 1997",
			gradeOver: "overweight (IOTF)",
			gradeObese: "obesity (IOTF)",
			noWeight: "WHO gives no weight reference after 10 years: see the BMI",
			noAge: "Enter date of birth to compute SD scores",
			ds: "SD",
			back: "Back",
			yr: "yr",
			perYear: "cm/yr",
			axisAge: "Age (years)",
			reset: "Clear"
		}
	};

	var FIELDS = ['dob', 'dateConsult', 'height', 'weight', 'hc', 'sittingHeight', 'wingspan', 'footLength',
	              'fatherHeight', 'motherHeight', 'pStage', 'aStage', 'sStage', 'menarcheDate', 'boneAgeGP',
	              'boneAgeRUS', 'systolic', 'diastolic', 'prevDate', 'prevHeight'];
	var form = {}, chartType = 'height', root = null, mode = 'postnatal';

	function lang() { return (window.GT_LANG || 'fr') === 'fr' ? 'fr' : 'en'; }
	function T(k) { return TEXT[lang()][k] || TEXT.fr[k] || k; }
	function today() {
		var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
		return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
	}
	function reset() {
		form = {sex: 'M', menarche: false, hcRef: 'nl'};		// the reference goes with the child: back to the default too
		FIELDS.forEach(function (f) { form[f] = ''; });
		form.dateConsult = today();
	}
	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined && text !== null) e.textContent = text;
		return e;
	}

	// one field: its label, the input and, on its right, the SD score (red beyond ±2, orange beyond ±1.5)
	function field(name, type, placeholder) {
		var row = el('div', 'bio-row');
		var id = 'bio_' + name;
		var label = el('label', null, T(name)); label.htmlFor = id;
		var input = el('input', 'form-control input-sm');
		input.type = type || 'number'; input.id = id; input.name = name;
		if (type !== 'date') input.step = 'any';
		if (placeholder) input.placeholder = placeholder;
		input.value = form[name];
		input.addEventListener('input', function () { form[name] = input.value; update(); });
		row.appendChild(label); row.appendChild(input);
		var sd = el('span', 'bio-sd'); sd.id = id + '_sd';
		row.appendChild(sd);
		return row;
	}
	function section(title) { return el('h3', 'bio-section', title); }

	// the two parts of the page: the child, and before birth (js/biometry-prenatal-ui.js); #prenatal opens the second
	function setMode(m) {
		mode = m;
		try { history.replaceState(null, '', m === 'prenatal' ? '#prenatal' : window.location.pathname + window.location.search); } catch (e) { /* the address stays */ }
		page();
	}
	function page() {
		var host = document.getElementById('biometryPage');
		host.innerHTML = '';
		var modes = el('div', 'bio-seg bio-modes');
		['postnatal', 'prenatal'].forEach(function (m) {
			var b = el('button', 'bio-seg-btn' + (mode === m ? ' bio-on' : ''), T(m));
			b.type = 'button'; b.setAttribute('data-mode', m); b.setAttribute('aria-pressed', mode === m ? 'true' : 'false');
			b.addEventListener('click', function () { if (mode !== m) setMode(m); });
			modes.appendChild(b);
		});
		host.appendChild(modes);
		root = el('div'); host.appendChild(root);
		if (mode === 'prenatal') GTPrenatalUI.build(root, {el: el, lang: lang, section: section});
		else build();
	}

	// the reference of the head circumference, under its field
	function hcChoice(left) {
		var row = el('div', 'bio-row bio-refrow'), label = el('span', 'bio-reflabel', T('hcRef')), seg = el('div', 'bio-seg');
		label.id = 'bio_hcref_label';
		seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', label.id);
		Object.keys(GTBio.HC_REFS).forEach(function (k) {
			var b = el('button', 'bio-seg-btn bio-small' + (form.hcRef === k ? ' bio-on' : ''), T('ref_' + k));
			b.type = 'button'; b.setAttribute('data-hcref', k); b.title = T('refHint_' + k);
			b.setAttribute('aria-pressed', form.hcRef === k ? 'true' : 'false');
			b.addEventListener('click', function () { form.hcRef = k; build(); });
			seg.appendChild(b);
		});
		row.appendChild(label); row.appendChild(seg);
		left.appendChild(row);
		left.appendChild(el('div', 'bio-note bio-hint', T('refHint_' + form.hcRef)));
		var none = el('div', 'bio-note bio-refnone'); none.id = 'bio_nohc'; left.appendChild(none);
	}

	function build() {
		root.innerHTML = '';
		var cols = el('div', 'bio-cols');

		// left: the fields
		var left = el('div', 'bio-col bio-form');
		left.appendChild(section(T('sex')));
		var sexes = el('div', 'bio-seg');
		['M', 'F'].forEach(function (s) {
			var b = el('button', 'bio-seg-btn' + (form.sex === s ? ' bio-on' : ''), T(s === 'M' ? 'male' : 'female'));
			b.type = 'button'; b.id = 'bio_sex_' + s;
			b.setAttribute('aria-pressed', form.sex === s ? 'true' : 'false');
			b.addEventListener('click', function () { form.sex = s; build(); });
			sexes.appendChild(b);
		});
		left.appendChild(sexes);
		left.appendChild(field('dob', 'date'));
		left.appendChild(field('dateConsult', 'date'));
		var age = el('div', 'bio-note'); age.id = 'bio_age'; left.appendChild(age);

		left.appendChild(section(T('measurements')));
		['height', 'weight', 'hc', 'sittingHeight', 'wingspan', 'footLength'].forEach(function (f) {
			left.appendChild(field(f));
			if (f === 'weight') { var nw = el('div', 'bio-note bio-hint'); nw.id = 'bio_noweight'; left.appendChild(nw); }
			if (f === 'hc') hcChoice(left);
		});

		left.appendChild(section(T('parents')));
		left.appendChild(field('fatherHeight'));
		left.appendChild(field('motherHeight'));
		var tmp = el('div', 'bio-note bio-tmp'); tmp.id = 'bio_tmp'; left.appendChild(tmp);

		left.appendChild(section(T('puberty')));
		left.appendChild(field('pStage', 'number', '0–5'));
		left.appendChild(field('aStage', 'number', '0–5'));
		if (form.sex === 'F') {
			left.appendChild(field('sStage', 'number', '0–5'));
			var mrow = el('div', 'bio-row');
			mrow.appendChild(el('label', null, T('menarche')));
			var mb = el('button', 'bio-seg-btn bio-small' + (form.menarche ? ' bio-on' : ''), T(form.menarche ? 'menarcheYes' : 'menarcheNo'));
			mb.type = 'button'; mb.id = 'bio_menarche';
			mb.setAttribute('aria-pressed', form.menarche ? 'true' : 'false');
			mb.addEventListener('click', function () { form.menarche = !form.menarche; build(); });
			mrow.appendChild(mb);
			left.appendChild(mrow);
			if (form.menarche) left.appendChild(field('menarcheDate', 'date'));
		}

		left.appendChild(section(T('boneAge')));
		left.appendChild(field('boneAgeGP'));
		left.appendChild(field('boneAgeRUS'));
		var bone = el('div', 'bio-note'); bone.id = 'bio_bone'; left.appendChild(bone);

		left.appendChild(section(T('bloodPressure')));
		left.appendChild(field('systolic'));
		left.appendChild(field('diastolic'));

		left.appendChild(section(T('velocity')));
		left.appendChild(field('prevDate', 'date'));
		left.appendChild(field('prevHeight'));
		var vel = el('div', 'bio-note'); vel.id = 'bio_vel'; left.appendChild(vel);

		var clear = el('button', 'btn btn-link btn-sm bio-clear', T('reset'));
		clear.type = 'button'; clear.id = 'bio_reset';
		clear.addEventListener('click', function () { reset(); build(); });
		left.appendChild(clear);

		// centre: the curve
		var centre = el('div', 'bio-col bio-chart');
		var tabs = el('div', 'bio-seg bio-tabs');
		[['height', 'chartHeight'], ['weight', 'chartWeight'], ['bmi', 'chartBMI'], ['hc', 'chartHC']].forEach(function (c) {
			var b = el('button', 'bio-seg-btn' + (chartType === c[0] ? ' bio-on' : ''), T(c[1]));
			b.type = 'button'; b.setAttribute('data-chart', c[0]);
			b.setAttribute('aria-pressed', chartType === c[0] ? 'true' : 'false');
			b.addEventListener('click', function () { chartType = c[0]; build(); });
			tabs.appendChild(b);
		});
		centre.appendChild(tabs);
		var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.id = 'bio_svg'; svg.setAttribute('viewBox', '0 0 ' + CHART_W + ' ' + CHART_H);
		svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', T('chartTitle'));
		centre.appendChild(svg);
		var noAge = el('p', 'bio-warn', T('noAge')); noAge.id = 'bio_noage'; centre.appendChild(noAge);

		// right: the results and the paragraph of the letter
		var right = el('div', 'bio-col bio-results');
		right.appendChild(el('h3', 'bio-title', T('results')));
		var list = el('div'); list.id = 'bio_results'; right.appendChild(list);
		var rep = el('div', 'bio-report'); rep.id = 'bio_report';
		var head = el('div', 'bio-report-head');
		head.appendChild(el('h3', 'bio-title', T('clinicalReport')));
		var copy = el('button', 'btn btn-link btn-sm', T('copyReport'));
		copy.type = 'button'; copy.id = 'bio_copy';
		copy.addEventListener('click', function () {
			var text = document.getElementById('bio_text').textContent;
			var done = function () { copy.textContent = T('copied'); setTimeout(function () { copy.textContent = T('copyReport'); }, 2000); };
			if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
		});
		head.appendChild(copy);
		rep.appendChild(head);
		var text = el('div', 'bio-text'); text.id = 'bio_text'; rep.appendChild(text);
		right.appendChild(rep);

		cols.appendChild(left); cols.appendChild(centre); cols.appendChild(right);
		root.appendChild(cols);
		root.appendChild(el('p', 'bio-refs', T('references')));
		update();
	}

	// the results shown again after each value typed (the fields are not built again: the cursor stays)
	function update() {
		var r = GTBio.compute(form), L = lang();
		var sdText = function (v) { return v != null ? GTBio.formatSD(v, T('ds')) : ''; };
		var setSD = function (name, v) {
			var s = document.getElementById('bio_' + name + '_sd');
			if (!s) return;
			s.textContent = sdText(v);
			s.className = 'bio-sd' + (v == null ? '' : Math.abs(v) > 2 ? ' bio-bad' : Math.abs(v) > 1.5 ? ' bio-mid' : '');
		};
		setSD('height', r.heightSD); setSD('weight', r.weightSD); setSD('hc', r.hcSD);

		document.getElementById('bio_age').textContent = r.ageYears != null
			? T('age') + ' : ' + T('ageValue').replace('{years}', r.ageYears).replace('{months}', r.ageMonths) : '';
		document.getElementById('bio_tmp').textContent = r.tmp
			? T('tmp') + ' : ' + Math.round(r.tmp) + ' cm (' + r.tmpRange[0].toFixed(0) + '–' + r.tmpRange[1].toFixed(0) + ' cm)' : '';
		document.getElementById('bio_bone').textContent = r.boneAgeDelta
			? T('boneAgeDelta') + ' : ' + (r.boneAgeDelta >= 0 ? '+' : '') + r.boneAgeDelta + ' ' + T('yr') : '';
		document.getElementById('bio_vel').textContent = r.velocity != null
			? T('velocityResult') + ' : ' + r.velocity.toFixed(1) + ' ' + T('perYear') : '';
		document.getElementById('bio_nohc').textContent = form.hc && r.ageDecimal != null && r.hcSD == null ? T('noHC') : '';
		document.getElementById('bio_noweight').textContent = form.weight && r.ageDecimal && r.weightSD == null ? T('noWeight') : '';
		document.getElementById('bio_noage').style.display = r.ageDecimal ? 'none' : '';

		var list = document.getElementById('bio_results');
		list.innerHTML = '';
		var row = function (label, value, warn) {
			var d = el('div', 'bio-result' + (warn ? ' bio-bad' : ''));
			d.appendChild(el('span', null, label)); d.appendChild(el('span', 'bio-val', value));
			list.appendChild(d);
		};
		if (r.heightSD != null) row(T('height'), sdText(r.heightSD), Math.abs(r.heightSD) > 2);
		if (r.weightSD != null) row(T('weight'), sdText(r.weightSD), Math.abs(r.weightSD) > 2);
		if (r.bmi != null) row(T('bmi'), r.bmi.toFixed(1) + (r.bmiSD != null ? ' (' + sdText(r.bmiSD) + ')' : ''), r.bmiGrade || (r.bmiSD && Math.abs(r.bmiSD) > 2));
		if (r.bmiGrade) row('', T(r.bmiGrade === 'obese' ? 'gradeObese' : 'gradeOver'), true);
		if (r.hcSD != null) row(T('hc'), sdText(r.hcSD), Math.abs(r.hcSD) > 2);
		if (r.bsa != null) row(T('bsa'), r.bsa.toFixed(3) + ' m²');
		if (r.segments) { row(T('segInf'), r.segments.lowerSegment.toFixed(1) + ' cm'); row(T('ratioTAT'), r.segments.ratio.toFixed(2)); }
		if (r.wingspanRatio) row(T('ratioEnv'), r.wingspanRatio);
		if (r.shoeSize) row(T('shoeSize'), String(r.shoeSize));
		if (r.tmp) row(T('tmp'), Math.round(r.tmp) + ' cm');
		if (r.velocity != null) row(T('velocityResult'), r.velocity.toFixed(1) + ' ' + T('perYear'));

		var text = GTBio.clinicalText(form, r, L);
		document.getElementById('bio_text').textContent = text;
		document.getElementById('bio_report').style.display = text ? '' : 'none';
		drawChart(r);
	}

	// ─── the growth curve: the reference at -3, -2, M, +2, +3 SD, the child, the previous visit, TMP ───
	var CHART_W = 520, CHART_H = 340, MARGIN = {top: 20, right: 30, bottom: 40, left: 50};
	var SD_LEVELS = [-3, -2, 0, 2, 3];
	var SD_COLORS = {'-3': '#fca5a5', '-2': '#f87171', '0': '#3b82f6', '2': '#f87171', '3': '#fca5a5'};
	var SD_DASH = {'-3': '4,3', '-2': '6,3', '0': null, '2': '6,3', '3': '4,3'};
	var SD_WIDTH = {'-3': 1, '-2': 1.5, '0': 2, '2': 1.5, '3': 1};
	var UNITS = {height: 'cm', weight: 'kg', bmi: 'kg/m²', hc: 'cm'};

	function drawChart(r) {
		var svg = d3.select('#bio_svg');
		svg.selectAll('*').remove();
		var sex = form.sex === 'F' ? 'F' : 'M';
		var hcRef = GTBio.hcReference(form.hcRef);
		var table = chartType === 'hc' ? hcRef[sex] : GTBio.REFS[chartType] && GTBio.REFS[chartType][sex];
		if (!table || !table.length) return;
		var value = {height: parseFloat(form.height) || null, weight: parseFloat(form.weight) || null,
		             bmi: r.bmi, hc: parseFloat(form.hc) || null}[chartType];
		var prevAge = chartType === 'height' ? r.prevAge : null, prevValue = chartType === 'height' ? r.prevH : null;
		var age = r.ageDecimal;

		var w = CHART_W - MARGIN.left - MARGIN.right, h = CHART_H - MARGIN.top - MARGIN.bottom;
		var maxAge = chartType === 'weight' ? 10 : chartType === 'hc' ? hcRef.years : 18;
		var x = d3.scaleLinear().domain([0, maxAge]).range([0, w]);
		var vals = [];
		if (age != null && GTBio.interpolate(table, age) === null) value = null;		// no reference there
		table.forEach(function (e) { SD_LEVELS.forEach(function (l) { vals.push(GTBio.valueAt(e, l)); }); });
		if (value) vals.push(value);
		if (prevValue) vals.push(prevValue);
		var y = d3.scaleLinear().domain([Math.max(0, d3.min(vals) - 2), d3.max(vals) + 2]).range([h, 0]);
		var shown = table.filter(function (d) { return d.age <= maxAge; });

		var g = svg.append('g').attr('transform', 'translate(' + MARGIN.left + ',' + MARGIN.top + ')');
		g.append('rect').attr('width', w).attr('height', h).attr('fill', '#f8fafc').attr('rx', 4);
		g.append('g').attr('transform', 'translate(0,' + h + ')').call(d3.axisBottom(x).ticks(10)).selectAll('text').attr('font-size', '10px');
		g.append('g').call(d3.axisLeft(y).ticks(8)).selectAll('text').attr('font-size', '10px');
		g.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(8)).enter().append('line')
			.attr('x1', 0).attr('x2', w).attr('y1', function (d) { return y(d); }).attr('y2', function (d) { return y(d); })
			.attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,2');

		SD_LEVELS.forEach(function (level) {
			var line = shown.map(function (d) { return {age: d.age, val: GTBio.valueAt(d, level)}; });
			g.append('path').datum(line)
				.attr('class', 'bio-curve').attr('data-sd', level)
				.attr('d', d3.line().x(function (d) { return x(d.age); }).y(function (d) { return y(d.val); }).curve(d3.curveMonotoneX))
				.attr('fill', 'none').attr('stroke', SD_COLORS[level]).attr('stroke-width', SD_WIDTH[level])
				.attr('stroke-dasharray', SD_DASH[level]);
			var last = line[line.length - 1];
			if (last) g.append('text').attr('x', x(last.age) + 3).attr('y', y(last.val) + 3)
				.attr('font-size', '9px').attr('fill', SD_COLORS[level]).text(level === 0 ? 'M' : (level > 0 ? '+' : '') + level);
		});
		g.append('path').datum(shown)
			.attr('d', d3.area().x(function (d) { return x(d.age); })
				.y0(function (d) { return y(GTBio.valueAt(d, -2)); }).y1(function (d) { return y(GTBio.valueAt(d, 2)); }).curve(d3.curveMonotoneX))
			.attr('fill', '#3b82f6').attr('opacity', 0.06);

		if (chartType === 'height' && r.tmp) {
			g.append('rect').attr('x', 0).attr('width', w).attr('y', y(r.tmpRange[1])).attr('height', y(r.tmpRange[0]) - y(r.tmpRange[1]))
				.attr('fill', '#10b981').attr('opacity', 0.08);
			g.append('line').attr('class', 'bio-tmp-line').attr('x1', 0).attr('x2', w).attr('y1', y(r.tmp)).attr('y2', y(r.tmp))
				.attr('stroke', '#10b981').attr('stroke-width', 1.5).attr('stroke-dasharray', '6,4');
			g.append('text').attr('x', 4).attr('y', y(r.tmp) - 4).attr('font-size', '9px').attr('fill', '#10b981').text('TMP');
		}
		if (prevAge != null && prevValue != null && age != null && value != null) {
			g.append('line').attr('x1', x(prevAge)).attr('y1', y(prevValue)).attr('x2', x(age)).attr('y2', y(value))
				.attr('stroke', '#ef4444').attr('stroke-width', 1.5).attr('stroke-dasharray', '4,3');
			g.append('circle').attr('class', 'bio-prev').attr('cx', x(prevAge)).attr('cy', y(prevValue)).attr('r', 4)
				.attr('fill', '#fca5a5').attr('stroke', '#ef4444').attr('stroke-width', 1.5);
		}
		if (age != null && value != null) {
			g.append('circle').attr('class', 'bio-point').attr('cx', x(age)).attr('cy', y(value)).attr('r', 5)
				.attr('fill', '#ef4444').attr('stroke', '#fff').attr('stroke-width', 2);
		}
		g.append('text').attr('x', w / 2).attr('y', h + 35).attr('text-anchor', 'middle').attr('font-size', '11px')
			.attr('fill', '#64748b').text(T('axisAge'));
		g.append('text').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -38).attr('text-anchor', 'middle')
			.attr('font-size', '11px').attr('fill', '#64748b').text(UNITS[chartType]);
	}

	reset();
	document.addEventListener('DOMContentLoaded', function () {
		if (!document.getElementById('biometryPage')) return;
		var fromAddress = function () { return window.location.hash === '#prenatal' ? 'prenatal' : 'postnatal'; };
		mode = fromAddress();
		page();
		window.addEventListener('hashchange', function () { if (mode !== fromAddress()) { mode = fromAddress(); page(); } });
		// js/home.js: the language changed, the values typed kept
		window.onLanguageChanged = function () { page(); };
	});
	window.gtBiometry = {form: function () { return form; }};		// for the tests
})();
