// Growth assessment page (biometrie.html): the fields, the growth curve and the paragraph of the letter.
// Moved from GenoTree, written
// without React; the calculations are in js/biometry-core.js (GTBio), the curve is drawn with d3.
// Nothing is sent. Closing the page forgets the child; the user's own curves (js/biometry-own.js) too, unless the user
// ticks the box that keeps them in this browser (localStorage, KEPT): the curves only, never a measurement.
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
			axisMonths: "Âge (mois)", rangeBaby: "0 à 3 ans", rangeFull: "Toute la courbe",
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
			ownTitle: "Références",
			ownLoad: "Charger ma référence (CSV)",
			ownPage: "De la page",
			ownMine: "Mon fichier",
			ownWhich: "Courbes",
			ownName: "Nom dans le rapport",
			ownRemove: "Retirer le fichier",
			ownHint: "Vos propres courbes de taille, de poids ou de PC. Le fichier est lu sur cet appareil et n'est jamais envoyé.",
			ownKeep: "Garder ce fichier sur cet appareil",
			ownKeepHint: "Le fichier sera chargé à chaque ouverture de la page, dans ce navigateur. Les mesures de l'enfant ne sont jamais gardées.",
			err_keep: "Le navigateur n'a pas pu garder le fichier : il faudra le recharger à la prochaine ouverture.",
			ownFormat: "Format du fichier",
			ownFormatText: "Une valeur par ligne, avec les colonnes sexe, indicateur, age_mois, courbe, valeur. Indicateurs : taille_cm, poids_kg, perimetre_cranien_cm. Courbes : M, +2σ, -2σ… ou P3, P50, P97… La médiane et au moins une courbe de chaque côté. Première ligne facultative : « # nom : … », le nom écrit dans le rapport.",
			ownHolds: "Le fichier contient : {list}.",
			ownIgnored: "Non utilisé : {list}. L'IMC garde la référence de la page.",
			ownIgnoredOther: "Non utilisé : {list}.",
			ownRange: "{kind} de {from} à {to}",
			ownMissing: "Votre fichier ne couvre pas cet âge ({range}) : choisir « De la page »",
			ownMonths: "{n} mois",
			ownYears: "{n} ans",
			ownRefs: "Votre fichier, « {name} », est utilisé pour : {list}. Pour le reste : ",
			kind_height: "taille",
			kind_weight: "poids",
			kind_hc: "PC",
			err_empty: "Le fichier est vide.",
			err_columns: "Il manque une colonne dans le fichier : {d}.",
			err_line: "Ligne {d} : valeur non reconnue (sexe, âge, courbe ou valeur).",
			err_twice: "Ligne {d} : ce point figure déjà dans le fichier, avec une autre valeur.",
			err_sexes: "Il faut les courbes des garçons et des filles ({d}).",
			err_nothing: "Le fichier ne contient ni taille, ni poids, ni périmètre crânien.",
			err_ages: "Il faut au moins deux âges ({d}).",
			err_gap: "Plus d'un an entre deux âges du fichier ({d}).",
			err_curves: "Il faut la médiane et au moins une courbe de chaque côté, à tous les âges ({d}).",
			err_order: "Les courbes se croisent ({d} mois).",
			err_far: "La médiane est très loin de celle de la page ({d} mois) : vérifier l'unité et l'indicateur.",
			err_big: "Fichier trop gros (plus de 5 Mo).",
			err_read: "Le fichier n'a pas pu être lu.",
			gradeOver: "surpoids (IOTF)",
			gradeObese: "obésité (IOTF)",
			noWeight: "L'OMS ne donne pas de référence de poids après 10 ans : voir l'IMC",
			noAge: "Saisir la date de naissance pour calculer les DS",
			noSex: "Choisir le sexe : les DS, la courbe et la taille cible en dépendent.",
			noSexAge: "Choisir le sexe et saisir la date de naissance pour calculer les DS",
			noSexOnly: "Choisir le sexe pour calculer les DS",
			ds: "DS",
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
			axisMonths: "Age (months)", rangeBaby: "0 to 3 years", rangeFull: "Whole curve",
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
			ownTitle: "References",
			ownLoad: "Load my own reference (CSV)",
			ownPage: "Of the page",
			ownMine: "My file",
			ownWhich: "Curves",
			ownName: "Name in the report",
			ownRemove: "Remove the file",
			ownHint: "Your own curves for height, weight or HC. The file is read on this device and is never sent.",
			ownKeep: "Keep this file on this device",
			ownKeepHint: "The file will be loaded each time the page opens, in this browser. The child's measurements are never kept.",
			err_keep: "The browser could not keep the file: it will have to be loaded again next time.",
			ownFormat: "File format",
			ownFormatText: "One value per line, with the columns sex, measure, age_months, curve, value. Measures: height, weight, hc. Curves: M, +2 SD, -2 SD… or P3, P50, P97… The median and at least one curve on each side. Optional first line: “# name: …”, the name written in the report.",
			ownHolds: "The file holds: {list}.",
			ownIgnored: "Not used: {list}. The BMI keeps the reference of the page.",
			ownIgnoredOther: "Not used: {list}.",
			ownRange: "{kind} from {from} to {to}",
			ownMissing: "Your file does not cover this age ({range}): choose “Of the page”",
			ownMonths: "{n} mo",
			ownYears: "{n} yr",
			ownRefs: "Your file, “{name}”, is used for: {list}. For the rest: ",
			kind_height: "height",
			kind_weight: "weight",
			kind_hc: "HC",
			err_empty: "The file is empty.",
			err_columns: "A column is missing in the file: {d}.",
			err_line: "Line {d}: value not recognised (sex, age, curve or value).",
			err_twice: "Line {d}: this point is already in the file, with another value.",
			err_sexes: "The curves of boys and of girls are both needed ({d}).",
			err_nothing: "The file holds no height, weight or head circumference.",
			err_ages: "At least two ages are needed ({d}).",
			err_gap: "More than a year between two ages of the file ({d}).",
			err_curves: "The median and at least one curve on each side are needed, at every age ({d}).",
			err_order: "The curves cross ({d} months).",
			err_far: "The median is very far from the one of the page ({d} months): check the unit and the measure.",
			err_big: "File too big (over 5 MB).",
			err_read: "The file could not be read.",
			gradeOver: "overweight (IOTF)",
			gradeObese: "obesity (IOTF)",
			noWeight: "WHO gives no weight reference after 10 years: see the BMI",
			noAge: "Enter date of birth to compute SD scores",
			noSex: "Choose the sex: the SD scores, the curve and the target height depend on it.",
			noSexAge: "Choose the sex and enter the date of birth to compute SD scores",
			noSexOnly: "Choose the sex to compute SD scores",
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
	// the curves the user loaded (own), in use or not (useOwn), and what is wrong with the last file
	var own = null, useOwn = false, ownError = '', ownOpen = false;
	var KEPT = 'gtGrowthCurves', ownText = '', ownKept = false;		// the text of the file, and whether this browser keeps it
	var form = {}, chartType = 'height', root = null, mode = 'postnatal';

	function lang() { return (window.GT_LANG || 'fr') === 'fr' ? 'fr' : 'en'; }
	function T(k) { return TEXT[lang()][k] || TEXT.fr[k] || k; }
	function today() {
		var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
		return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
	}
	function reset() {
		form = {sex: '', menarche: false, hcRef: 'nl'}; chartRange = 'baby'; chartRange = 'baby';		// the reference goes with the child: back to the default too
		form.own = useOwn ? own : null;		// a file loaded stays: it is named at the top and in the letter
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

	// ─── the curves of the user, from a file ───
	function fillIn(text, values) { return text.replace(/\{(\w+)\}/g, function (all, k) { return values[k] !== undefined ? values[k] : all; }); }
	function ageText(years) { var m = Math.round(years * 12); return m < 24 ? fillIn(T('ownMonths'), {n: m}) : fillIn(T('ownYears'), {n: Math.round(m / 12 * 10) / 10}); }
	function ownRange(kind) { return fillIn(T('ownRange'), {kind: T('kind_' + kind), from: ageText(own[kind].from + 1 / 365.25), to: ageText(own[kind].to)}); }
	function ownHeld() { return GTBioOwn.KINDS.filter(function (k) { return own[k]; }); }

	function setOwn(on) { useOwn = on && !!own; form.own = useOwn ? own : null; keepOwn(); build(); }

	// kept in this browser if the user ticked the box, taken away otherwise
	function keepOwn() {
		try {
			if (own && ownKept) localStorage.setItem(KEPT, JSON.stringify({version: 1, text: ownText, name: own.name, use: useOwn}));
			else localStorage.removeItem(KEPT);
		} catch (e) {		// storage blocked or full: nothing half kept, and the page says so
			try { localStorage.removeItem(KEPT); } catch (e2) { /* blocked */ }
			if (ownKept) ownError = T('err_keep');
			ownKept = false;
		}
	}
	function keptOwn() {
		try {
			var kept = JSON.parse(localStorage.getItem(KEPT));
			if (!kept || kept.version !== 1) return;
			own = GTBioOwn.parse(kept.text);		// read again, with the same checks as a file
			['fr', 'en'].forEach(function (l) { if (kept.name && typeof kept.name[l] === 'string' && kept.name[l]) own.name[l] = kept.name[l].slice(0, 120); });
			ownText = kept.text; ownKept = true; useOwn = kept.use !== false; form.own = useOwn ? own : null;
		} catch (e) { own = null; useOwn = false; ownKept = false; }		// unreadable or blocked: the references of the page
	}
	function readOwn(file) {
		var failed = function (e) {
			ownError = fillIn(T('err_' + (e && e.code)) === 'err_' + (e && e.code) ? T('err_read') : T('err_' + e.code),
				{d: String(e && e.detail || '').replace(/^(height|weight|hc)\b/, function (k) { return T('kind_' + k); })});
			build();
		};
		if (file.size > 5e6) { failed({code: 'big'}); return; }
		file.arrayBuffer().then(function (bytes) {
			var text = GTBioOwn.decode(new Uint8Array(bytes));
			own = GTBioOwn.parse(text, file.name); ownText = text;
			ownError = '';
			setOwn(true);
		}).catch(failed);		// the file loaded before, if any, stays
	}
	function ownChoice(left) {
		left.appendChild(section(T('ownTitle')));
		var pick = el('input'); pick.type = 'file'; pick.id = 'bio_own_file'; pick.accept = '.csv,.txt,.tsv,text/csv,text/plain';
		pick.className = 'bio-file'; pick.setAttribute('aria-label', T('ownLoad')); pick.tabIndex = -1;
		pick.addEventListener('change', function () { if (pick.files[0]) readOwn(pick.files[0]); });
		left.appendChild(pick);
		if (own) {
			var row = el('div', 'bio-row bio-refrow'), label = el('span', 'bio-reflabel', T('ownWhich')), seg = el('div', 'bio-seg');
			label.id = 'bio_own_label'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-labelledby', label.id);
			[[false, 'ownPage'], [true, 'ownMine']].forEach(function (c) {
				var b = el('button', 'bio-seg-btn bio-small' + (useOwn === c[0] ? ' bio-on' : ''), T(c[1]));
				b.type = 'button'; b.setAttribute('data-own', c[0] ? 'file' : 'page'); b.setAttribute('aria-pressed', useOwn === c[0] ? 'true' : 'false');
				b.addEventListener('click', function () { setOwn(c[0]); });
				seg.appendChild(b);
			});
			row.appendChild(label); row.appendChild(seg); left.appendChild(row);
			var nrow = el('div', 'bio-row'), nl = el('label', null, T('ownName')), name = el('input', 'form-control input-sm');
			nl.htmlFor = name.id = 'bio_own_name'; name.type = 'text'; name.maxLength = 120; name.value = own.name[lang()];
			name.addEventListener('input', function () { own.name[lang()] = name.value.trim() || T('ownMine'); keepOwn(); footnote(); update(); });
			nrow.appendChild(nl); nrow.appendChild(name); left.appendChild(nrow);
			var held = el('div', 'bio-note bio-hint', fillIn(T('ownHolds'), {list: ownHeld().map(ownRange).join(', ')}));
			held.id = 'bio_own_held'; left.appendChild(held);
			if (own.ignored.length) left.appendChild(el('div', 'bio-note bio-hint',
				fillIn(T(own.ignored.some(function (k) { return /^(imc|bmi)/i.test(k); }) ? 'ownIgnored' : 'ownIgnoredOther'), {list: own.ignored.slice(0, 5).join(', ')})));
			var keep = el('label', 'bio-keep'), box = el('input'); box.type = 'checkbox'; box.id = 'bio_own_keep'; box.checked = ownKept;
			box.addEventListener('change', function () { ownKept = box.checked; ownError = ''; keepOwn(); build(); });
			keep.appendChild(box); keep.appendChild(document.createTextNode(' ' + T('ownKeep'))); left.appendChild(keep);
			left.appendChild(el('div', 'bio-note bio-hint', T('ownKeepHint')));
			var drop = el('button', 'btn btn-link btn-sm bio-clear', T('ownRemove')); drop.type = 'button'; drop.id = 'bio_own_remove';
			drop.addEventListener('click', function () { own = null; ownText = ''; ownKept = false; ownError = ''; setOwn(false); });
			left.appendChild(drop);
		} else {
			var load = el('button', 'bio-seg-btn bio-small', T('ownLoad')); load.type = 'button'; load.id = 'bio_own_load';
			load.addEventListener('click', function () { pick.click(); });
			left.appendChild(load);
			left.appendChild(el('div', 'bio-note bio-hint', T('ownHint')));
			var help = el('details', 'bio-note bio-hint'); help.open = ownOpen;
			help.addEventListener('toggle', function () { ownOpen = help.open; });
			help.appendChild(el('summary', null, T('ownFormat'))); help.appendChild(el('div', null, T('ownFormatText')));
			left.appendChild(help);
		}
		var err = el('div', 'bio-note bio-refnone', ownError); err.id = 'bio_own_error'; err.setAttribute('role', 'alert'); left.appendChild(err);
	}
	function footnote() {
		document.getElementById('bio_refs').textContent = (useOwn ? fillIn(T('ownRefs'), {name: own.name[lang()], list: ownHeld().map(ownRange).join(', ')}) : '') + T('references');
	}
	// what to do when the reference in use has no score at this age
	function noScore(kind, r, otherwise) {
		if (!form.sex || !form[kind] || r.ageDecimal == null || r[kind + 'SD'] != null) return '';
		return GTBio.referenceFor(form, kind).own ? fillIn(T('ownMissing'), {range: ownRange(kind)}) : otherwise;
	}

	// the reference of the head circumference, under its field
	function hcChoice(left) {
		var none = el('div', 'bio-note bio-refnone'); none.id = 'bio_nohc';
		if (GTBio.referenceFor(form, 'hc').own) { left.appendChild(none); return; }		// the file of the user is in use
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
		left.appendChild(none);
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
			b.addEventListener('click', function () { form.sex = s; build(); document.getElementById('bio_sex_' + s).focus(); });
			sexes.appendChild(b);
		});
		sexes.setAttribute('role', 'group'); sexes.setAttribute('aria-label', T('sex'));
		left.appendChild(sexes);
		// not chosen in advance: a girl was given the scores of a boy without a word
		if (!form.sex) { var ns = el('div', 'bio-note bio-refnone', T('noSex')); ns.id = 'bio_nosex'; left.appendChild(ns); }
		left.appendChild(field('dob', 'date'));
		left.appendChild(field('dateConsult', 'date'));
		var age = el('div', 'bio-note'); age.id = 'bio_age'; left.appendChild(age);

		ownChoice(left);

		left.appendChild(section(T('measurements')));
		['height', 'weight', 'hc', 'sittingHeight', 'wingspan', 'footLength'].forEach(function (f) {
			left.appendChild(field(f));
			if (f === 'height') { var nh = el('div', 'bio-note bio-refnone'); nh.id = 'bio_noheight'; left.appendChild(nh); }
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
		// before 3 years: the first three years, as in the health booklet; the point of a baby was in a corner of 18 years
		var zoom = el('div', 'bio-seg bio-tabs bio-range'); zoom.id = 'bio_range';
		[['baby', 'rangeBaby'], ['full', 'rangeFull']].forEach(function (c) {
			var b = el('button', 'bio-seg-btn', T(c[1]));
			b.type = 'button'; b.setAttribute('data-range', c[0]);
			b.addEventListener('click', function () { chartRange = c[0]; update(); });
			zoom.appendChild(b);
		});
		centre.appendChild(zoom);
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
		var refs = el('p', 'bio-refs'); refs.id = 'bio_refs'; root.appendChild(refs);
		footnote();
		update();
	}

	// the results shown again after each value typed (the fields are not built again: the cursor stays)
	function update() {
		var r = GTBio.compute(form), L = lang();
		var dec = function (t) { return L === 'fr' ? String(t).replace('.', ',') : String(t); };
		var sdText = function (v) { return v != null ? dec(GTBio.formatSD(v, T('ds'))) : ''; };
		var setSD = function (name, v) {
			var s = document.getElementById('bio_' + name + '_sd');
			if (!s) return;
			s.textContent = sdText(v);
			s.className = 'bio-sd' + (v == null ? '' : Math.abs(v) > 2 ? ' bio-bad' : Math.abs(v) > 1.5 ? ' bio-mid' : '');
		};
		setSD('height', r.heightSD); setSD('weight', r.weightSD); setSD('hc', r.hcSD);

		document.getElementById('bio_age').textContent = r.ageYears != null
			? T('age') + ' : ' + GTBio.ageWords(r.ageYears, r.ageMonths, L === 'fr') : '';
		document.getElementById('bio_tmp').textContent = r.tmp
			? T('tmp') + ' : ' + Math.round(r.tmp) + ' cm (' + r.tmpRange[0].toFixed(0) + '–' + r.tmpRange[1].toFixed(0) + ' cm)' : '';
		document.getElementById('bio_bone').textContent = r.boneAgeDelta
			? T('boneAgeDelta') + ' : ' + (r.boneAgeDelta >= 0 ? '+' : '') + dec(r.boneAgeDelta) + ' ' + T('yr') : '';
		document.getElementById('bio_vel').textContent = r.velocity != null
			? T('velocityResult') + ' : ' + dec(r.velocity.toFixed(1)) + ' ' + T('perYear') : '';
		document.getElementById('bio_nohc').textContent = noScore('hc', r, T('noHC'));
		document.getElementById('bio_noheight').textContent = noScore('height', r, '');
		document.getElementById('bio_noweight').textContent = noScore('weight', r, T('noWeight'));
		var missing = document.getElementById('bio_noage');
		missing.textContent = form.sex ? T('noAge') : T(r.ageDecimal == null ? 'noSexAge' : 'noSexOnly');
		missing.style.display = r.ageDecimal && form.sex ? 'none' : '';
		document.getElementById('bio_svg').style.display = form.sex ? '' : 'none';

		var list = document.getElementById('bio_results');
		list.innerHTML = '';
		var row = function (label, value, warn) {
			var d = el('div', 'bio-result' + (warn ? ' bio-bad' : ''));
			d.appendChild(el('span', null, label)); d.appendChild(el('span', 'bio-val', value));
			list.appendChild(d);
		};
		if (r.heightSD != null) row(T('height'), sdText(r.heightSD), Math.abs(r.heightSD) > 2);
		if (r.weightSD != null) row(T('weight'), sdText(r.weightSD), Math.abs(r.weightSD) > 2);
		if (r.bmi != null) row(T('bmi'), dec(r.bmi.toFixed(1)) + (r.bmiSD != null ? ' (' + sdText(r.bmiSD) + ')' : ''), r.bmiGrade || (r.bmiSD && Math.abs(r.bmiSD) > 2));
		if (r.bmiGrade) row('', T(r.bmiGrade === 'obese' ? 'gradeObese' : 'gradeOver'), true);
		if (r.hcSD != null) row(T('hc'), sdText(r.hcSD), Math.abs(r.hcSD) > 2);
		if (r.bsa != null) row(T('bsa'), dec(r.bsa.toFixed(3)) + ' m²');
		if (r.segments) { row(T('segInf'), dec(r.segments.lowerSegment.toFixed(1)) + ' cm'); row(T('ratioTAT'), dec(r.segments.ratio.toFixed(2))); }
		if (r.wingspanRatio) row(T('ratioEnv'), dec(r.wingspanRatio));
		if (r.shoeSize) row(T('shoeSize'), String(r.shoeSize));
		if (r.tmp) row(T('tmp'), Math.round(r.tmp) + ' cm');
		if (r.velocity != null) row(T('velocityResult'), dec(r.velocity.toFixed(1)) + ' ' + T('perYear'));

		var text = GTBio.clinicalText(form, r, L);
		document.getElementById('bio_text').textContent = text;
		document.getElementById('bio_report').style.display = text ? '' : 'none';
		drawChart(r);
	}

	// ─── the growth curve: the reference at -3, -2, M, +2, +3 SD, the child, the previous visit, TMP ───
	var CHART_W = 520, CHART_H = 340, MARGIN = {top: 20, right: 30, bottom: 40, left: 50};
	var SD_LEVELS = [-3, -2, 0, 2, 3];
	var SD_COLORS = {'-3': 'var(--chart-3sd)', '-2': 'var(--chart-2sd)', '0': 'var(--chart-median)', '2': 'var(--chart-2sd)', '3': 'var(--chart-3sd)'};
	var SD_DASH = {'-3': '4,3', '-2': '6,3', '0': null, '2': '6,3', '3': '4,3'};
	var SD_WIDTH = {'-3': 1, '-2': 1.5, '0': 2, '2': 1.5, '3': 1};
	var UNITS = {height: 'cm', weight: 'kg', bmi: 'kg/m²', hc: 'cm'};

	var chartRange = 'baby', BABY = 3;		// for a child under three
	function drawChart(r) {
		var svg = d3.select('#bio_svg');
		svg.selectAll('*').remove();
		if (!form.sex) { $('#bio_range').hide(); return; }
		var ref = GTBio.referenceFor(form, chartType), table = ref[form.sex];
		var young = !!(form.sex && table && r.ageDecimal != null && r.ageDecimal < BABY && ref.years > BABY), baby = young && chartRange === 'baby';
		$('#bio_range').toggle(young).children().each(function () {
			var on = this.getAttribute('data-range') === chartRange;
			$(this).toggleClass('bio-on', on).attr('aria-pressed', on ? 'true' : 'false');
		});
		if (!table || !table.length) return;
		var value = {height: parseFloat(form.height) || null, weight: parseFloat(form.weight) || null,
		             bmi: r.bmi, hc: parseFloat(form.hc) || null}[chartType];
		var prevAge = chartType === 'height' ? r.prevAge : null, prevValue = chartType === 'height' ? r.prevH : null;
		var age = r.ageDecimal;

		var w = CHART_W - MARGIN.left - MARGIN.right, h = CHART_H - MARGIN.top - MARGIN.bottom;
		var maxAge = baby ? BABY : ref.years;
		// a file of percentiles may stop at P1 and P99: no curve drawn past its last ones
		var levels = !table[0].z ? SD_LEVELS : SD_LEVELS.filter(function (l) { return l >= table[0].z[0] && l <= table[0].z[table[0].z.length - 1]; });
		var x = d3.scaleLinear().domain([0, maxAge]).range([0, w]);
		var vals = [];
		if (age != null && GTBio.interpolate(table, age) === null) value = null;		// no reference there
		var shown = table.filter(function (d) { return d.age <= maxAge; });
		shown.forEach(function (e) { levels.forEach(function (l) { vals.push(GTBio.valueAt(e, l)); }); });
		if (value) vals.push(value);
		if (prevValue) vals.push(prevValue);
		var y = d3.scaleLinear().domain([Math.max(0, d3.min(vals) - 2), d3.max(vals) + 2]).range([h, 0]);

		var g = svg.append('g').attr('transform', 'translate(' + MARGIN.left + ',' + MARGIN.top + ')');
		g.append('rect').attr('width', w).attr('height', h).attr('fill', 'var(--chart-back)').attr('rx', 4);
		g.append('g').attr('transform', 'translate(0,' + h + ')').call(baby ? d3.axisBottom(x).tickValues(d3.range(0, 13).map(function (q) { return q / 4; })).tickFormat(function (y_) { return Math.round(y_ * 12); }) : d3.axisBottom(x).ticks(10)).selectAll('text').attr('font-size', '10px');
		g.append('g').call(d3.axisLeft(y).ticks(8)).selectAll('text').attr('font-size', '10px');
		g.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(8)).enter().append('line')
			.attr('x1', 0).attr('x2', w).attr('y1', function (d) { return y(d); }).attr('y2', function (d) { return y(d); })
			.attr('stroke', 'var(--chart-grid)').attr('stroke-dasharray', '2,2');

		levels.forEach(function (level) {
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
		if (levels.indexOf(-2) >= 0 && levels.indexOf(2) >= 0) g.append('path').datum(shown)
			.attr('d', d3.area().x(function (d) { return x(d.age); })
				.y0(function (d) { return y(GTBio.valueAt(d, -2)); }).y1(function (d) { return y(GTBio.valueAt(d, 2)); }).curve(d3.curveMonotoneX))
			.attr('fill', 'var(--chart-median)').attr('opacity', 0.06);

		if (chartType === 'height' && r.tmp && !baby) {		// (the target height is an adult's)
			g.append('rect').attr('x', 0).attr('width', w).attr('y', y(r.tmpRange[1])).attr('height', y(r.tmpRange[0]) - y(r.tmpRange[1]))
				.attr('fill', 'var(--chart-target)').attr('opacity', 0.08);
			g.append('line').attr('class', 'bio-tmp-line').attr('x1', 0).attr('x2', w).attr('y1', y(r.tmp)).attr('y2', y(r.tmp))
				.attr('stroke', 'var(--chart-target)').attr('stroke-width', 1.5).attr('stroke-dasharray', '6,4');
			g.append('text').attr('x', 4).attr('y', y(r.tmp) - 4).attr('font-size', '9px').attr('fill', 'var(--chart-target)').text('TMP');
		}
		if (prevAge != null && prevValue != null && age != null && value != null) {
			g.append('line').attr('x1', x(prevAge)).attr('y1', y(prevValue)).attr('x2', x(age)).attr('y2', y(value))
				.attr('stroke', 'var(--chart-point)').attr('stroke-width', 1.5).attr('stroke-dasharray', '4,3');
			g.append('circle').attr('class', 'bio-prev').attr('cx', x(prevAge)).attr('cy', y(prevValue)).attr('r', 4)
				.attr('fill', 'var(--chart-before)').attr('stroke', 'var(--chart-point)').attr('stroke-width', 1.5);
		}
		if (age != null && value != null) {
			g.append('circle').attr('class', 'bio-point').attr('cx', x(age)).attr('cy', y(value)).attr('r', 5)
				.attr('fill', 'var(--chart-point)').attr('stroke', 'var(--chart-point-ring)').attr('stroke-width', 2);
		}
		g.append('text').attr('x', w / 2).attr('y', h + 35).attr('text-anchor', 'middle').attr('font-size', '11px')
			.attr('fill', 'var(--chart-text)').text(T(baby ? 'axisMonths' : 'axisAge'));
		g.append('text').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -38).attr('text-anchor', 'middle')
			.attr('font-size', '11px').attr('fill', 'var(--chart-text)').text(UNITS[chartType]);
	}

	reset();
	document.addEventListener('DOMContentLoaded', function () {
		if (!document.getElementById('biometryPage')) return;
		var fromAddress = function () { return window.location.hash === '#prenatal' ? 'prenatal' : 'postnatal'; };
		mode = fromAddress();
		keptOwn();
		page();
		window.addEventListener('hashchange', function () { if (mode !== fromAddress()) { mode = fromAddress(); page(); } });
		// js/home.js: the language changed, the values typed kept
		window.onLanguageChanged = function () { page(); };
	});
	window.gtBiometry = {form: function () { return form; }};		// for the tests
})();
