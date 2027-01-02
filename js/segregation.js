// The family written for the programs that compute the cosegregation of a variant with the disease (PP1 / BS4): shinyseg
// (any disease, https://chrcarrizosa.github.io/shinyseg) and COOL (cancer genes, https://bjfenglab.org). GeneTree computes
// nothing: the window "Ségrégation" shows what the file will say of each person, and the clinician corrects it there.
//
//   gtSegregation.open(dataset, opts, variant)   the window; variant: {key, variant} chosen beforehand, or nothing
//
// The reading of the family, also in Node (module.exports), for tests/tool-page/segregation.js:
//   code(disease)              the name COOL gives to a cancer ("cancer_sein" -> "BrCa"), 'other' for another cancer, null when it is not one
//   events(p)                  the diseases of a person: [{key, code, age (null: not known), unsure}]
//   choices(p, target, kept)   what can be said of a person: [{value, age, label}], and the one proposed: {list, pick, check}
//   write(target, rows)        the text of the file
//
//   parentsFirst(people)       the order of the files
//
// Neither file has a name: each person is a number.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(root);
	else root.gtSegregation = factory(root);
})(this, function (root) {
	'use strict';

	var TEXT = {
		fr: {
			title: 'Ségrégation d\'une variation', about: 'Prépare le fichier de la famille pour un logiciel qui calcule si la variation suit la maladie (PP1 / BS4). GeneTree ne calcule rien.',
			target: 'Logiciel', shinyseg: 'shinyseg : toute maladie', cool: 'COOL : gènes de prédisposition au cancer', site: 'Ouvrir le site',
			cool_note: 'Le calcul en ligne de COOL n\'est pas toujours disponible : voir son site. Il lit le premier cancer de chacun, quel qu\'il soit.',
			shiny_note: 'Dans shinyseg : « Load pedfile », puis indiquer le risque avec et sans la variation (pénétrance).',
			variant: 'Variation', first: 'Première personne testée positive', choose: 'Choisir…', kept: 'Maladies qui peuvent être dues à ce gène',
			no: 'N°', person: 'Personne', status: 'Statut dans le fichier', age: 'Âge', geno: 'Variation',
			aff: '{d}', unaff: 'Non atteint', unknown: 'Statut inconnu', het: 'présente', hom: 'présente (homozygote)', neg: 'absente', none: 'non testé',
			age_hint: 'Âge au diagnostic, ou dernier âge connu sans la maladie', left: 'Pas dans le fichier (sexe inconnu, grossesse, ou pas de lien de sang) : {n}.',
			c_age: 'âge au diagnostic à saisir', c_first: 'premier cancer à vérifier (un âge manque)', c_cancer: 'cancer à préciser : {d}', c_unsure: 'diagnostic incertain : {d}', c_orl: 'cancer ORL : larynx exclu de ce code',
			c_surgery: 'chirurgie de réduction de risque : âge à discuter', c_twin: 'jumeaux monozygotes : shinyseg n\'a pas de champ pour eux, ne garder le statut que d\'un seul',
			privacy: 'Aucun nom dans le fichier : numéros, sexe, âges, maladies et génotypes. Ce sont encore des données de santé : suivez les règles de votre établissement avant de l\'envoyer à un site.',
			assumed: '« Non atteint » : aucune de ces maladies n\'est notée dans l\'arbre, et l\'âge est connu. À corriger si l\'information manque.',
			save: 'Enregistrer le fichier', close: 'Fermer', e_first: 'Choisissez la première personne testée positive.', e_kept: 'Cochez au moins une maladie.', e_none: 'Aucune maladie n\'est notée dans l\'arbre.', e_alone: 'Il faut au moins un apparenté.',
			e_index: 'shinyseg ne calcule que si la première personne testée positive est atteinte d\'une des maladies cochées. COOL accepte une personne non atteinte.', e_age: 'Âge impossible (0 à 120) : n° {n}.',
			nothing: 'Aucune variation présente dans l\'arbre. Saisissez-la d\'abord dans les tests génétiques d\'une personne, avec son nom (« BRCA2 c.68_69del »).'
		},
		en: {
			title: 'Cosegregation of a variant', about: 'Prepares the file of the family for a program that computes whether the variant follows the disease (PP1 / BS4). GeneTree computes nothing.',
			target: 'Program', shinyseg: 'shinyseg: any disease', cool: 'COOL: cancer predisposition genes', site: 'Open the site',
			cool_note: 'The online computation of COOL is not always available: see its site. It reads the first cancer of each person, whatever it is.',
			shiny_note: 'In shinyseg: "Load pedfile", then give the risk with and without the variant (penetrance).',
			variant: 'Variant', first: 'First person tested positive', choose: 'Choose…', kept: 'Diseases that this gene can cause',
			no: 'No.', person: 'Person', status: 'Status in the file', age: 'Age', geno: 'Variant',
			aff: '{d}', unaff: 'Unaffected', unknown: 'Status unknown', het: 'present', hom: 'present (homozygous)', neg: 'absent', none: 'not tested',
			age_hint: 'Age at diagnosis, or last age known without the disease', left: 'Not in the file (unknown sex, pregnancy, or no blood link): {n}.',
			c_age: 'age at diagnosis to enter', c_first: 'first cancer to check (an age is missing)', c_cancer: 'cancer to specify: {d}', c_unsure: 'uncertain diagnosis: {d}', c_orl: 'head and neck cancer: this code leaves out the larynx',
			c_surgery: 'risk-reducing surgery: age to be discussed', c_twin: 'monozygotic twins: shinyseg has no field for them, keep the status of one only',
			privacy: 'No name in the file: numbers, sex, ages, diseases and genotypes. It is still health data: follow the rules of your hospital before you send it to a website.',
			assumed: '"Unaffected": none of these diseases is entered in the pedigree, and the age is known. To be corrected when the information is missing.',
			save: 'Save the file', close: 'Close', e_first: 'Choose the first person tested positive.', e_kept: 'Tick at least one disease.', e_none: 'No disease is entered in the pedigree.', e_alone: 'At least one relative is needed.',
			e_index: 'shinyseg computes only if the first person tested positive has one of the diseases ticked. COOL accepts an unaffected person.', e_age: 'Impossible age (0 to 120): no. {n}.',
			nothing: 'No variant is present in the pedigree. Enter it first in the genetic tests of a person, with its name ("BRCA2 c.68_69del").'
		}
	};
	var SITES = {shinyseg: 'https://chrcarrizosa.shinyapps.io/shinyseg/', cool: 'https://bjfenglab.org/'};

	function en() { return root.GT_LANG === 'eng'; }
	function T(k, o) { return TEXT[en() ? 'en' : 'fr'][k].replace(/\{(\w)\}/g, function (m, n) { return o && n in o ? o[n] : m; }); }
	function flat(v) { return String(v === undefined || v === null ? '' : v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[_'’\s-]+/g, ' ').trim(); }
	function whole(v) { var m = /^\s*(\d{1,3})(?!\d)/.exec(String(v === undefined || v === null ? '' : v)); return m && +m[1] <= 120 ? +m[1] : null; }

	// ---------- the cancers, as COOL names them (its manual, "Pedigree File") ----------
	// said by the name alone
	var NAMED = [[/retinoblastom/, 'Eye'], [/osteosarcom/, 'Osteo'], [/mesotheliom/, 'Meso'], [/(kaposi|(lipo|leiomyo|rhabdomyo|angio|fibro)sarcom|sarcom\w* des tissus mous|soft tissue sarcom)/, 'STS'], [/sarcom/, 'Sarcoma'],
		[/(melanom\w* (uveal|choroid|de la choroide|de l uvee)|(uveal|choroidal) melanom)/, 'UM'], [/melanom/, 'CM'], [/(basocellulaire|spinocellulaire|basal cell)/, 'NM.skin'],
		[/(non hodgkin|lnh\b)/, 'NH.lym'], [/hodgkin/, 'Hodgkin'], [/lymphom/, 'Lymph'], [/myelom/, 'Myeloma'], [/(leucemie (aigue )?lympho|lymphoid leuk|lymphocytic leuk|lymphoblastic leuk|\bllc\b|\blal\b)/, 'L.leuk'],
		[/(leucemie (aigue )?myelo|myeloid leuk|\blam\b|\blmc\b)/, 'M.leuk'], [/(leucemi|leuk(a?e)mi)/, 'Leuk'], [/(glioblastom|(^|[^n])gliom|astrocytom|medulloblastom|ependymom)/, 'Brain'], [/cholangiocarcinom/, 'Biliary'],
		[/seminom/, 'Testis'], [/thymom/, 'Thymus'], [/(corticosurrenalom|adrenocortical)/, 'Adrenal'], [/hepatocarcinom/, 'Liver']];
	// said by the organ, beside a word of cancer. In this order: "surrénale" holds "rénal", "col de l'utérus" holds "utérus"
	var ORGANS = [[/thyr.*medull|medull.*thyr/, 'MTC'], [/thyro/, 'Thyroid'], [/\b(seins?|mamm\w+|breast)\b/, 'BrCa'], [/(ovai|ovar|tubaire|trompe|fallop)/, 'OvCa'], [/prostat/, 'ProCa'], [/pancrea/, 'PanCa'],
		[/(colo ?rect|\bccr\b|bowel)/, 'CRC'], [/rect(um|al)/, 'Rectum'], [/col(on|ique)\b/, 'Colon'], [/(grele|duoden|small intestin)/, 'SmBowel'], [/oesophag|esophag/, 'Oesoph'], [/(estomac|gastri|stomach)/, 'Stomach'],
		[/\ban(us|al)\b/, 'Anus'], [/(vesicule|gallbladder)/, 'Gall'], [/(voies biliaires|biliary|bile duct)/, 'Biliary'], [/(foie|hepat|liver)/, 'Liver'], [/(poumon|bronch|pulmon|\blung)/, 'Lung'],
		[/(col (de l )?uter|cervix|cervical)/, 'Cervix'], [/(endometr|corps (de l )?uter)/, 'Corpus'], [/(uter|womb)/, 'Uterus'], [/vagin/, 'Vagina'], [/(penis|verge)/, 'Penis'], [/testic/, 'Testis'],
		[/(voies (urinaires|excretrices) (hautes|superieures)|bassinet|renal pelvis)/, 'UpUrin'], [/ureter/, 'Ureter'], [/(vessie|bladder)/, 'Bladder'], [/(surrenal|adrenal)/, 'Adrenal'], [/(\breins?\b|\brenal|kidney)/, 'Kidney'],
		[/larynx/, 'Larynx'], [/(nasopharyn|cavum)/, 'Nasoph'], [/oropharyn/, 'Oroph'], [/hypopharyn/, 'Hypoph'], [/pharyn/, 'Pharynx'], [/(langue|tongue)/, 'Tongue'], [/(bouche|cavite buccale|oral cavity|mouth)/, 'Oral'],
		[/(amygdal|tonsil)/, 'Tonsil'], [/(salivaire|salivary|parotid)/, 'Saliv'], [/(\borl\b|head( and neck)?\b)/, 'BCP'], [/(cerveau|cerebral|brain)/, 'Brain'], [/(peau|cutane|skin)/, 'NM.skin'], [/thymus/, 'Thymus']];
	var CANCER = /(cancer|carcinom|\badk\b|\bk\b|\bccr\b|\bca\b|neoplas|tumeurs? malign|malignant tumou?r|sarcom|blastom|malign|phyllode malin)/;
	var NOT_ONE = /(benin|benign|sarcoidos|pas de|risque|risk)/, GROWTH = /(adenome|adenoma|polyp)/;		// "cancer du côlon sur polype" is one
	// a tumour that may be one, or not: shown to be specified, never read as "unaffected"
	var PERHAPS = /(tumeur|tumou?r|paragangliom|pheochromocytom|carcinoid|\bgist\b|in situ|\bccis\b|\bdcis\b|ampullom|myelodysplas|\bpaget\b|\bbowen\b)/;
	var SECOND = /(metasta|secondaire|recidiv|relapse|recurren)/;

	function code(disease) {
		var t = flat(String(disease).replace(/_diagnosis_age$/, '')).replace(/\(\?\)\s*$/, '').replace(/ ?\d+$/, '').replace(/(sein|cancer)2$/, '$1').trim(), i;
		if (!t || NOT_ONE.test(t)) return null;
		if (SECOND.test(t) || (/antecedents? de/.test(t) && CANCER.test(t))) return 'other';
		for (i = 0; i < NAMED.length; i++) if (NAMED[i][0].test(t)) return NAMED[i][1];
		if (!CANCER.test(t)) return !GROWTH.test(t) && PERHAPS.test(t) ? 'other' : null;
		for (i = 0; i < ORGANS.length; i++) if (ORGANS[i][0].test(t)) return ORGANS[i][1];
		return 'other';
	}

	// ---------- what is known of a person ----------
	function events(p) {
		var written = Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }).map(function (k) {
			var key = k.replace(/_diagnosis_age$/, ''), ages = String(p[k] === undefined || p[k] === null ? '' : p[k]).split(',').map(whole).filter(function (a) { return a !== null; });
			return {key: key, code: code(key), age: ages.length ? Math.min.apply(null, ages) : null, unsure: /\(\?\)\s*$/.test(key)};
		});
		// the HPO signs of the record that the drawing only counts ("+ 2 signes HPO")
		var english = root.GT_LANG === 'eng', seen = {};
		written.forEach(function (e) { seen[flat(e.key)] = true; });
		((p.phenotype && Array.isArray(p.phenotype.hpo) && p.phenotype.hpo) || []).forEach(function (h) {
			if (!h || h.status === 'excluded' || h.observed === false || seen[flat(h.label)] || seen[flat(h.labelEn)]) return;
			var key = (english && h.labelEn) || h.label || h.labelEn;
			if (!key) return;
			seen[flat(key)] = true;
			written.push({key: key, code: code(key), age: whole(h.age !== undefined ? h.age : h.onset), unsure: false});
		});
		return written;
	}
	// the name of a disease in the file of shinyseg: the one of COOL for a cancer it knows, else the disease itself, without accents
	function phenotype(e) { return e.code && e.code !== 'other' ? e.code : flat(e.key).replace(/\(\?\)/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'aff'; }
	function nameOf(key) {
		var d = typeof cleanDiseaseText === 'function' ? cleanDiseaseText(key) : key.replace(/_/g, ' ');
		return d.charAt(0).toUpperCase() + d.slice(1);
	}

	// kept: {phenotype: true}, the diseases ticked (shinyseg only)
	function choices(p, target, kept) {
		var all = events(p), now = whole(p.age), list = [], check = [], pick;
		var mine = all.filter(function (e) { return target === 'cool' ? e.code && e.code !== 'other' : kept[phenotype(e)]; });
		var sure = mine.filter(function (e) { return !e.unsure; }).sort(function (a, b) { return (a.age === null ? 999 : a.age) - (b.age === null ? 999 : b.age); });
		mine.forEach(function (e) {
			var v = phenotype(e);
			if (!list.some(function (x) { return x.value === v && x.age === e.age; })) list.push({value: v, age: e.age, label: nameOf(e.key) + (target === 'cool' ? ' (' + v + ')' : '') + (e.age !== null ? ', ' + e.age : '')});
		});
		list.push({value: 'unaff', age: now, label: T('unaff')}, {value: 'unknown', age: now, label: T('unknown')});
		var at = function (v, age) { for (var i = 0; i < list.length; i++) if (list[i].value === v && (age === undefined || list[i].age === age)) return i; return list.length - 1; };
		var vague = target === 'cool' ? all.filter(function (e) { return e.code === 'other'; }) : [], doubt = mine.filter(function (e) { return e.unsure; });
		if (vague.length) check.push(T('c_cancer', {d: vague.map(function (e) { return nameOf(e.key); }).join(', ')}));
		if (doubt.length) check.push(T('c_unsure', {d: doubt.map(function (e) { return nameOf(e.key); }).join(', ')}));
		if (sure.length) {
			pick = at(phenotype(sure[0]), sure[0].age);
			if (sure[0].age === null) check.push(T('c_age'));
			else if (sure.some(function (e) { return e.age === null; })) check.push(T('c_first'));
			if (sure[0].code === 'BCP') check.push(T('c_orl'));
		} else if (vague.length || doubt.length || now === null) pick = at('unknown');
		else {
			pick = at('unaff');
			var cut = typeof gtOnco !== 'undefined' ? gtOnco.surgeries(p).filter(function (s) { return s.aim === 'risk'; }) : [];
			if (cut.length) check.push(T('c_surgery'));
		}
		return {list: list, pick: pick, check: check};
	}

	// ---------- the files ----------
	// rows: [{no, father, mother (0: none), sex, value, age (null: not known), geno ('het', 'hom', 'neg', ''), first, yob, twin}]
	function write(target, rows) {
		var twins = rows.some(function (r) { return r.twin; }), out;
		// before the first birthday: 1, as 0 is an age not known for COOL, and is not read by shinyseg
		var age = function (r, none) { return r.age === null || r.age === undefined ? none : Math.max(1, r.age); };
		if (target === 'cool') {
			out = [['PedID', 'IndID', 'Father', 'Mother', 'Sex', 'Aff', 'Age', 'Geno', 'FPTP', 'YOB'].concat(twins ? ['Twin'] : [])];
			rows.forEach(function (r) {
				out.push(['ped1', r.no, r.father, r.mother, r.sex, {unaff: 'Unaff', unknown: 'UnknAff'}[r.value] || r.value, age(r, 0), r.geno || 0, r.first ? 1 : 0, r.yob || '.'].concat(twins ? [r.twin || 0] : []));
			});
		} else {
			// (shinyseg reads the ages from 1 to 100; "." is a value that is missing)
			out = [['id', 'fid', 'mid', 'sex', 'phenotype', 'carrier', 'proband', 'age']];
			rows.forEach(function (r) {
				out.push([r.no, r.father, r.mother, r.sex === 'M' ? 1 : 2, {unaff: 'nonaff', unknown: '.'}[r.value] || r.value, r.geno || '.', r.first ? 1 : 0, r.age === null || r.age === undefined ? '.' : Math.min(age(r), 100)]);
			});
		}
		return out.map(function (r) { return r.join('\t'); }).join('\n') + '\n';
	}

	// ---------- the family ----------
	// shinyseg finds a person by the position in the file, after its own sorting, and not by the number: with a child written
	// before the parents, or a number skipped, the result changes without a word. So: the parents first, then 1, 2, 3…
	function parentsFirst(people) {
		var at = {}, done = {}, out = [];
		people.forEach(function (p) { at[p.name] = p; });
		(function add(list) {
			list.forEach(function (p) {
				if (!p || done[p.name]) return;
				done[p.name] = true;
				if (!('noparents' in p) && !p.adopted_in) add([at[p.father], at[p.mother]]);
				out.push(p);
			});
		})(people);
		return out;
	}
	// The people of the file: those of a CanRisk file (canriskMembers: no pregnancy, a sex, a blood link), each with a number.
	// Not the Id. of the table: it can be a name, in a file of another program
	function members(dataset) {
		var all = withBirthDates(family.expandGroups(withoutNoChildren(dataset))), people = parentsFirst(canriskMembers(all).people), no = {};
		people.forEach(function (p, n) { no[p.name] = String(n + 1); });
		var twin = {}, pairs = {};
		people.forEach(function (p) { if (p.mztwin && !p.adopted_in) { var k = [p.father, p.mother, p.mztwin].join('|'); (pairs[k] = pairs[k] || []).push(p.name); } });
		Object.keys(pairs).filter(function (k) { return pairs[k].length > 1; }).sort().forEach(function (k, n) { pairs[k].forEach(function (name) { twin[name] = n + 1; }); });
		return {all: all, people: people, no: no, twin: twin, left: all.filter(function (p) { return !p.hidden && !p.exclude && !(p.name in no) && (events(p).length || gtTests.list(p).length); })};
	}

	function open(dataset, opts, chosen) {
		var fam = members(dataset), variants = gtTests.segregation(fam.all).filter(function (v) { return v.carriers.some(function (n) { return n in fam.no; }); });
		if (!variants.length) { alert(T('nothing')); return; }
		var hidden = opts && opts.hide_names, target = 'shinyseg', kept = {}, edits = {};
		var $d = $('<div class="nm-form gt-seg" id="segregationDialog">'), at = {};
		fam.people.forEach(function (p) { at[p.name] = p; });
		var label = function (p) { return (!hidden && p.display_name) || ''; };
		var field = function (k, $input) { return $('<label class="nm-field">').append($('<span>').text(T(k)), $input); };
		$('<p>').text(T('about')).appendTo($d);

		var $target = $('<select class="nm-input" id="segTarget">').append(['shinyseg', 'cool'].map(function (k) { return $('<option>').val(k).text(T(k)); }));
		var $variant = $('<select class="nm-input" id="segVariant">').append(variants.map(function (v, n) { return $('<option>').val(n).text(v.gene + ' ' + gtTests.shortVariant(v.variant)); }));
		variants.forEach(function (v, n) { if (chosen && v.key === chosen.key && gtTests.sameVariant(v.variant, chosen.variant)) $variant.val(n); });
		var $first = $('<select class="nm-input" id="segFirst">');
		$('<div class="gt-seg-top">').append(field('variant', $variant), field('first', $first), field('target', $target)).appendTo($d);
		var $note = $('<p class="gt-seg-note">').appendTo($d);

		// the diseases of the family, one box for each name of the file
		var seen = {}, $kept = $('<fieldset class="gt-seg-kept" id="segKept">').append($('<legend>').text(T('kept'))).appendTo($d);
		fam.people.forEach(function (p) { events(p).forEach(function (e) { var k = phenotype(e); if (!seen[k]) seen[k] = nameOf(e.key).replace(/\s*\(\?\)$/, ''); }); });
		Object.keys(seen).forEach(function (k) {
			$('<label>').append($('<input type="checkbox">').val(k).on('change', function () { kept[k] = this.checked; edits = {}; show(); }), document.createTextNode(' ' + seen[k])).appendTo($kept);
		});

		var $rows = $('<tbody>');
		$('<div class="gt-seg-list">').append($('<table>').append($('<thead>').append($('<tr>').append(['no', 'person', 'status', 'age', 'geno'].map(function (k) { return $('<th scope="col">').text(T(k)); }))), $rows)).appendTo($d);
		$('<p class="gt-seg-note">').text(T('assumed')).appendTo($d);
		if (fam.left.length) $('<p class="gt-seg-note" id="segLeft">').text(T('left', {n: fam.left.map(function (p) { return label(p) || p.name; }).join(', ')})).appendTo($d);
		$('<p class="gt-seg-note">').text(T('privacy')).appendTo($d);
		var $error = $('<div class="nm-warn" role="alert">').hide().appendTo($d);

		function variant() { return variants[+$variant.val()]; }
		function geno(p) {
			var v = variant();
			if (v.carriers.indexOf(p.name) >= 0) return gtTests.entries(p).some(function (x) { return x.key === v.key && x.t.hom && (!x.t.variant || gtTests.sameVariant(x.t.variant, v.variant)); }) ? 'hom' : 'het';
			return v.without.indexOf(p.name) >= 0 ? 'neg' : '';
		}
		// the one proposed: when a single carrier had the whole gene read, he or she is the first of the family
		function fillFirst() {
			var v = variant(), who = v.carriers.filter(function (n) { return n in fam.no; });
			var whole_ = who.filter(function (n) { return gtTests.entries(at[n]).some(function (x) { return x.key === v.key && x.type === 'S' && gtTests.carries(x.t); }); });
			$first.empty().append($('<option value="">').text(T('choose')), who.map(function (n) { return $('<option>').val(n).text(fam.no[n] + (label(at[n]) ? ' · ' + label(at[n]) : '')); }));
			$first.val(whole_.length === 1 ? whole_[0] : '');
		}
		function show() {
			$error.hide();
			$kept.toggle(target === 'shinyseg' && Object.keys(seen).length > 0);
			$note.empty().append(document.createTextNode(T(target === 'cool' ? 'cool_note' : 'shiny_note') + ' '), $('<a target="_blank" rel="noopener noreferrer">').attr('href', SITES[target]).text(T('site')));
			$rows.empty();
			fam.people.forEach(function (p) {
				var c = choices(p, target, kept), e = edits[p.name] || (edits[p.name] = {pick: c.pick, age: c.list[c.pick].age}), g = geno(p), check = c.check.slice();
				if (target === 'shinyseg' && fam.twin[p.name]) check.push(T('c_twin'));
				var $age = $('<input type="number" min="0" max="120" class="nm-input">').attr({'aria-label': T('age') + ' : ' + fam.no[p.name], title: T('age_hint')}).val(e.age === null ? '' : e.age)
					.on('input', function () { e.age = this.value === '' && !this.validity.badInput ? null : this.validity.badInput ? NaN : Number(this.value); });
				var $status = $('<select class="nm-input">').attr('aria-label', T('status') + ' : ' + fam.no[p.name]).append(c.list.map(function (x, n) { return $('<option>').val(n).text(x.label); })).val(e.pick)
					.on('change', function () { e.pick = +this.value; e.age = c.list[e.pick].age; $age.val(e.age === null ? '' : e.age); });
				$('<tr>').attr({'data-no': fam.no[p.name], 'data-geno': g}).append($('<td>').text(fam.no[p.name]), $('<td>').text(label(p)),
					$('<td>').append($status, check.length ? $('<div class="gt-seg-check">').text(check.join(' ; ')) : ''), $('<td>').append($age), $('<td>').text(T(g || 'none'))).appendTo($rows);
			});
		}
		function rows() {
			return fam.people.map(function (p) {
				var e = edits[p.name], parents = p.father !== undefined && p.mother !== undefined && !('noparents' in p) && !p.adopted_in && p.father in fam.no && p.mother in fam.no, y = /\b(1[89]|20)\d\d\b/.exec(String(p.yob || ''));
				return {no: fam.no[p.name], father: parents ? fam.no[p.father] : 0, mother: parents ? fam.no[p.mother] : 0, sex: p.sex, value: choices(p, target, kept).list[e.pick].value,
					age: e.age, geno: geno(p), first: p.name === $first.val(), yob: y ? y[0] : '', twin: fam.twin[p.name]};
			});
		}
		function save() {
			var list = rows(), bad = list.filter(function (r) { return r.age !== null && !(r.age >= 0 && r.age <= 120 && r.age === Math.round(r.age)); });
			var shiny = target === 'shinyseg', index = list.filter(function (r) { return r.first; })[0];
			var why = !$first.val() ? T('e_first') : list.length < 2 ? T('e_alone') : shiny && !Object.keys(seen).length ? T('e_none') : shiny && !Object.keys(kept).some(function (k) { return kept[k]; }) ? T('e_kept') :
				shiny && /^un(aff|known)$/.test(index.value) ? T('e_index') : bad.length ? T('e_age', {n: bad.map(function (r) { return r.no; }).join(', ')}) : '';
			$error.text(why).toggle(!!why);
			if (why) return;
			// the name of the file goes to the website with it: the gene, no name, no space
			gtExport.saveFile(opts, write(target, list), 'segregation_' + variant().gene.replace(/[^A-Za-z0-9-]/g, '') + '_' + target + '_' + getFormattedTime() + (target === 'cool' ? '.txt' : '.ped'));
		}
		$target.on('change', function () { target = this.value; edits = {}; show(); });
		$variant.on('change', function () { fillFirst(); show(); });
		fillFirst(); show();
		$d.dialog({
			title: T('title'), modal: true, width: Math.min(760, $(window).width() - 20), maxHeight: $(window).height() - 30, classes: {'ui-dialog': 'nm-editor gt-info-dialog'},
			buttons: [{text: T('save'), 'class': 'gt-tb-btn gt-tb-primary', click: save}, {text: T('close'), 'class': 'gt-tb-btn', click: function () { $(this).dialog('close'); }}],
			close: function () { $(this).dialog('destroy').remove(); }
		});
	}

	return {code: code, events: events, phenotype: phenotype, choices: choices, write: write, parentsFirst: parentsFirst, open: open};
});
