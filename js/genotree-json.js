// The JSON {familyId, individuals: [...]} and that of pedigree-mcp version 1 (https://github.com/zzgael/pedigree-mcp,
// its "dataset": the same list of people, a few fields named otherwise), read into GeneTree's table and written from it.
//
// A person per entry, "name" the id, "father" / "mother" the ids of the parents, the
// diseases as a list of conditions ({name, age}). pedigree-mcp 2.0 reads only OPX XML: this is its version 1.
//
// Read (fromDataset): the conditions become the table's diseases (a cancer of the list by its name, in either
// language; any other as written), the pregnancy outcomes its Option (FCS, IMG, MFIU, GEU, Grossesse), the term
// "26 SA" in the comment as the menu writes it, twins, adoption, consultand and carriers, copy number, gender
// identity, ART role, Ashkenazi ancestry, gene tests, divorce and consanguinity of a couple, the HPO phenotype,
// NeuroDev, the comment, the people moved by hand (_positions). The ids become numbers, the index case 1.
// The fields GeneTree does not use are kept in the row, and written back.
//
// Written (toDataset): the fields of the first, with pedigree-mcp's names beside them where they differ
// (gene_copy_number, art_type, gender, sex_assigned_at_birth, terminated_age, pregnancy_outcome,
// no_children_by_choice, {gene}_gene_test), so that the list of people is read by both.
//
//   gtGenoTree.isDataset(data)           an object (or list) in this format, not GeneTree's table nor its drawing's data
//   gtGenoTree.fromDataset(data, env)    -> people in the drawing's format (FormatToTable turns them into rows)
//   gtGenoTree.coloursOf(data, env)      the colours of its diseases: {key of the table: "#rrggbb"}
//   gtGenoTree.toDataset(people, env)    people in the drawing's format (FormatToDrawing(rows, false)) ->
//                                        {familyId, individuals, _positions?}
// env: {lang: 'fr' | 'en' (the keys of the table), diseaseKey(name) -> key of the table | null,
//      diseaseName(key) -> label | null, diseaseColour(key) -> "#rrggbb" | null, term: "SA" | "wk"}
// Runs in the page (window.gtGenoTree) and in Node (module.exports), for tests/tool-page/genotree_json.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtGenoTree = factory();
})(this, function () {
	'use strict';

	var POSITION_UNIT = 36;		// the file's offsets in pixels, GeneTree's Position in symbol sizes (36 px)

	function str(v) { return v === undefined || v === null ? '' : String(v); }
	function num(v) { var n = parseInt(v, 10); return isNaN(n) ? undefined : n; }
	function has(v) { return v !== undefined && v !== null && v !== ''; }
	function list(v) { return v === undefined || v === null || v === '' ? [] : [].concat(v); }

	// the people of the file, or null if it is not this format
	function people(data) {
		if (!data) return null;
		if (Array.isArray(data.individuals)) return data.individuals;
		if (Array.isArray(data.dataset)) return data.dataset;
		// a bare list (pedigree-mcp's dataset): conditions as a list, or its own fields; the drawing's lists have none
		if (Array.isArray(data) && data.length && data[0] && !('FathID' in data[0]) &&
			data.some(function (p) { return p && (Array.isArray(p.conditions) || Array.isArray(p.gene_tests) || 'terminated_type' in p || 'art_type' in p || 'gene_copy_number' in p); }))
			return data;
		return null;
	}

	function isDataset(data) { return people(data) !== null; }

	// fields of this format turned into the table's, or about the layout: not kept as they are
	var READ = ['name', 'display_name', 'sex', 'father', 'mother', 'status', 'age', 'yob', 'proband', 'top_level',
		'noparents', 'level', 'generation', 'x', 'y', 'id', 'conditions', 'mztwin', 'dztwin', 'utwin', 'terminated', 'terminated_type',
		'terminated_age', 'pregnancy_outcome', 'pregnancy_weeks', 'pregnant', 'foetus', 'ectopic', 'adoption_type',
		'carrier', 'obligate', 'obligate_carrier', 'consultand', 'copy_number', 'gene_copy_number', 'gender', 'gender_identity',
		'sex_assigned_at_birth', 'donor_type', 'art_type', 'divorced', 'consanguineous', 'gene_tests', 'gene_test_details', 'no_children',
		'no_children_by_choice', 'comment', 'famid', 'affected', 'adopted_in', 'adopted_out', 'miscarriage', 'termination',
		'stillbirth', 'canrisk', 'height', 'weight'];
	var COPY = {heterozygous: 'het', homozygous: 'hom', compound_heterozygous: 'compound_het', het: 'het', hom: 'hom', compound_het: 'compound_het'};
	var COPY_MCP = {het: 'heterozygous', hom: 'homozygous', compound_het: 'compound_heterozygous'};
	var DONOR = {egg_donor: 'egg', sperm_donor: 'sperm', embryo_donor: 'embryo', surrogate: 'surrogate', egg: 'egg', sperm: 'sperm', embryo: 'embryo'};
	var DONOR_MCP = {egg: 'egg_donor', sperm: 'sperm_donor', embryo: 'embryo_donor', surrogate: 'surrogate'};
	// The CanRisk questionnaire of the file (its "canrisk" object) and the fields of GeneTree's CanRisk and pathology tabs:
	// a group of GeneTree's fields, those of the file they come from, and the conversion each way. What cannot be
	// said in the other (a pill taken, its duration unknown; alcohol "unknown") is left out, never guessed: it stays
	// in the "canrisk" object, which is kept beside and written back.
	var OC_YEARS = {'<1': '<1', '1-4': '2', '5-9': '7', '10-14': '12', '15+': '15'};		// the values of the pill's dialog
	var MHT_TYPE = {estrogen: 'KnownEtype', combined: 'KnownCtype', other: 'KnownOthertype', unknown: 'Unknown'};
	var BIRADS = {1: 'a', 2: 'b', 3: 'c', 4: 'd'};
	function keyFor(map, v) { return Object.keys(map).filter(function (k) { return map[k] === v; })[0]; }
	function numberPair(theirs, mine) {
		return {mine: [mine], theirs: [theirs],
			read: function (c) { var o = {}; if (has(c[theirs])) o[mine] = str(c[theirs]); return o; },
			write: function (p) { var o = {}, n = parseFloat(str(p[mine]).replace(',', '.')); if (!isNaN(n)) o[theirs] = n; return o; }};
	}
	function yesNoPair(theirs, mine) {
		return {mine: [mine], theirs: [theirs],
			read: function (c) { var o = {}; if (c[theirs] === true) o[mine] = 'Y'; else if (c[theirs] === false) o[mine] = 'N'; return o; },
			write: function (p) { var o = {}; if (p[mine] === 'Y') o[theirs] = true; else if (p[mine] === 'N') o[theirs] = false; return o; }};
	}
	var CANRISK = [
		numberPair('menarche_age', 'menarche'), numberPair('menopause_age', 'menopause'),
		numberPair('height_cm', 'hgt'), numberPair('weight_kg', 'wgt'),
		{mine: ['oc_use'], theirs: ['ocp_ever', 'ocp_duration', 'ocp_recent'],
			read: function (c) {
				if (c.ocp_ever === false) return {oc_use: 'N'};
				if (c.ocp_ever === true && OC_YEARS[c.ocp_duration]) return {oc_use: (c.ocp_recent === true ? 'C' : 'F') + ':' + OC_YEARS[c.ocp_duration]};
				return {};
			},
			write: function (p) {
				if (p.oc_use === 'N') return {ocp_ever: false};
				var m = /^([CF])(?::(<?)(\d+))?/.exec(str(p.oc_use));
				if (!m) return {};
				var o = {ocp_ever: true, ocp_recent: m[1] === 'C'}, y = +m[3];		// the years of a CanRisk file too
				if (m[3] !== undefined) o.ocp_duration = m[2] || y < 1 ? '<1' : y <= 4 ? '1-4' : y <= 9 ? '5-9' : y <= 14 ? '10-14' : '15+';
				return o;
			}},
		{mine: ['mht_use', 'mht_use_yrs', 'mht_use_type'], theirs: ['ths_years', 'ths_recent', 'ths_type'],
			read: function (c) {
				if (!(+c.ths_years > 0)) return {};
				if (c.ths_recent !== true) return {mht_use: 'F', mht_use_yrs: +c.ths_years};
				return {mht_use: c.ths_type === 'estrogen' ? 'E' : 'C', mht_use_yrs: +c.ths_years, mht_use_type: MHT_TYPE[c.ths_type] || 'Unknown'};
			},
			write: function (p) {
				if (!/^[FEC]/.test(str(p.mht_use))) return {};
				var o = {ths_recent: str(p.mht_use).charAt(0) !== 'F'}, type = keyFor(MHT_TYPE, p.mht_use_type);
				if (has(p.mht_use_yrs)) o.ths_years = +p.mht_use_yrs;
				if (type) o.ths_type = type;
				return o;
			}},
		{mine: ['alcohol'], theirs: ['alcohol_ever', 'alcohol_grams_day', 'alcohol_drinks'],
			read: function (c) {
				if (c.alcohol_ever === false) return {alcohol: 0};
				return has(c.alcohol_grams_day) && !isNaN(+c.alcohol_grams_day) ? {alcohol: +c.alcohol_grams_day} : {};
			},
			write: function (p) {
				if (!has(p.alcohol) || isNaN(+p.alcohol)) return {};
				return +p.alcohol > 0 ? {alcohol_ever: true, alcohol_grams_day: +p.alcohol} : {alcohol_ever: false};
			}},
		{mine: ['mdensity'], theirs: ['birads'],
			read: function (c) { var v = BIRADS[c.birads] || (/^[a-d]$/i.test(str(c.birads)) ? c.birads.toLowerCase() : ''); return v ? {mdensity: v} : {}; },
			write: function (p) { var k = keyFor(BIRADS, p.mdensity); return k ? {birads: k} : {}; }},
		yesNoPair('tubal_ligation', 'tl'), yesNoPair('endometriosis', 'endo'),
		yesNoPair('oophorectomy', 'ovary2'), yesNoPair('mastectomy', 'mast2'),
		{mine: ['er', 'pr', 'her2', 'ck14', 'ck56'].map(function (k) { return k + '_bc_pathology'; }), theirs: ['anapath'],
			read: function (c) {
				var o = {};
				Object.keys(c.anapath || {}).forEach(function (k) { var v = {positif: 'P', negatif: 'N'}[c.anapath[k]]; if (v) o[k + '_bc_pathology'] = v; });
				return o;
			},
			write: function (p) {
				var a = {};
				this.mine.forEach(function (k) { var v = {P: 'positif', N: 'negatif'}[p[k]]; if (v) a[k.replace('_bc_pathology', '')] = v; });
				return Object.keys(a).length ? {anapath: a} : {};
			}}
	];
	function canriskFields(c) {
		var p = {};
		CANRISK.forEach(function (g) { var o = g.read(c); Object.keys(o).forEach(function (k) { p[k] = o[k]; }); });
		return p;
	}
	// the "canrisk" object as it was, the groups changed in GeneTree since written again (the others keep the file's
	// details: the drinks, a pill of unknown duration…)
	function canriskOf(p) {
		var c = (p.canrisk && typeof p.canrisk === 'object') ? JSON.parse(JSON.stringify(p.canrisk)) : {};
		CANRISK.forEach(function (g) {
			var was = g.read(c);
			if (g.mine.every(function (k) { return str(was[k]) === str(p[k]); })) return;
			g.theirs.forEach(function (k) { delete c[k]; });
			var now = g.write(p);
			Object.keys(now).forEach(function (k) { c[k] = now[k]; });
		});
		return c;
	}
	function bmiOf(hgt, wgt) { var h = parseFloat(hgt) / 100, w = parseFloat(wgt); return h > 0 && w > 0 ? (w / (h * h)).toFixed(2) : ''; }

	// the cancers of the table: its key in French and in English, and their names (GeneTree's, the files')
	var CANCERS = [
		['cancer_sein', 'breast_cancer', 'cancer du sein', 'breast cancer'],
		['cancer_sein2', 'breast_cancer2', 'cancer du sein controlatéral', 'contralateral breast cancer', 'bilateral breast cancer'],
		['cancer_ovaire', 'ovarian_cancer', "cancer de l'ovaire", 'ovarian cancer'],
		['cancer_pancréas', 'pancreatic_cancer', 'cancer du pancréas', 'pancreatic cancer'],
		['cancer_prostate', 'prostate_cancer', 'cancer de la prostate', 'prostate cancer'],
		['cancer_colon', 'colon_cancer', 'cancer du côlon', 'colon cancer', 'colorectal cancer'],
		['cancer_poumon', 'lung_cancer', 'cancer du poumon', 'lung cancer'],
		['cancer_estomac', 'stomach_cancer', "cancer de l'estomac", 'stomach cancer', 'gastric cancer'],
		['cancer_utérus', 'uterus_cancer', "cancer de l'utérus", 'uterine cancer', 'endometrial cancer'],
		['cancer_rein', 'kidney_cancer', 'cancer du rein', 'kidney cancer'],
		['cancer_foie', 'liver_cancer', 'cancer du foie', 'liver cancer'],
		['cancer_orl', 'head_cancer', 'cancer orl', 'head and neck cancer'],
		['mélanome', 'melanoma', 'mélanome', 'melanoma'],
		['polypes', 'polypes', 'polypes', 'polyps']
	];
	function plain(t) { return str(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
	// the key of a cancer named in either language, in the language of the table (en: English keys), else null
	function cancerKey(name, en) {
		var t = plain(name);
		for (var i = 0; i < CANCERS.length; i++)
			if (CANCERS[i].some(function (n) { return plain(n) === t; })) return CANCERS[i][en ? 1 : 0];
		return null;
	}
	// a cancer key of either language -> its English name ("Breast cancer"), for the file
	function cancerName(key) {
		for (var i = 0; i < CANCERS.length; i++)
			if (CANCERS[i][0] === key || CANCERS[i][1] === key) { var n = CANCERS[i][3]; return n.charAt(0).toUpperCase() + n.slice(1); }
		return null;
	}

	// the pregnancy outcome of a person: miscarriage, termination, stillbirth, ectopic, or null
	function outcomeOf(p) {
		var t = str(p.terminated_type || p.pregnancy_outcome).toLowerCase();
		if (p.ectopic || t === 'ectopic' || t === 'ect' || t === 'geu') return 'ectopic';
		if (t === 'sab' || t === 'miscarriage' || t === 'fcs') return 'miscarriage';
		if (t === 'top' || t === 'induced_termination' || t === 'termination' || t === 'img') return 'termination';
		if (t === 'sb' || t === 'stillbirth' || t === 'mfiu') return 'stillbirth';
		if (p.miscarriage) return 'miscarriage';
		if (p.termination) return 'termination';
		if (p.stillbirth) return 'stillbirth';
		if (p.terminated) return (num(p.terminated_age || p.pregnancy_weeks) || 0) >= 20 ? 'stillbirth' : 'miscarriage';
		return null;
	}

	// ---------- reading ----------

	// the key of a disease in the table, from its name in the file
	function keyWith(env) {
		return function (name) {
			var k = cancerKey(name, env.lang === 'en') || (env.diseaseKey ? env.diseaseKey(name) : null);
			if (k) return k;
			var s = str(name).trim().replace(/\s+/g, ' ');
			return /^\S\S/.test(s) && s.charAt(1) === s.charAt(1).toLowerCase() ? s.charAt(0).toLowerCase() + s.slice(1) : s;
		};
	}
	// "#rrggbb" ("#rgb" too), else null: nothing else of a file is written in a style
	function hex(c) {
		var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str(c).trim());
		return !m ? null : '#' + (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]);
	}
	// the colours of the diseases of the file (the "color" of the conditions): {key of the table: "#rrggbb"}
	function coloursOf(data, env) {
		var keyOf = keyWith(env || {}), out = {};
		(people(data) || []).forEach(function (p) {
			list(p && p.conditions).forEach(function (c) {
				var colour = c && has(c.name) && hex(c.color);
				if (colour && !out[keyOf(c.name)]) out[keyOf(c.name)] = colour;
			});
		});
		return out;
	}

	function fromDataset(data, env) {
		env = env || {};
		var all = people(data);
		if (!all) throw new Error('not a pedigree-mcp file');
		var term = env.term || 'SA';
		var famid = str(data.familyId || data.famid || (all[0] && all[0].famid) || '1');
		var keyOf = keyWith(env);

		// the ids: numbers, the index case 1 (FormatToDrawing finds his/her parents by it), then in the order of the file
		var src = all.filter(function (p) { return p && has(p.name); });
		var proband = src.filter(function (p) { return p.proband; })[0];
		var order = proband ? [proband].concat(src.filter(function (p) { return p !== proband; })) : src;
		var idOf = {};
		order.forEach(function (p, i) { idOf[str(p.name)] = String(i + 1); });
		var ref = function (v) { return has(v) && idOf[str(v)] ? idOf[str(v)] : undefined; };

		// the partners of each person (the parents of a same child)
		var partners = {};
		src.forEach(function (c) {
			var f = ref(c.father), m = ref(c.mother);
			if (!f || !m) return;
			(partners[f] = partners[f] || []).indexOf(m) < 0 && partners[f].push(m);
			(partners[m] = partners[m] || []).indexOf(f) < 0 && partners[m].push(f);
		});
		var addTo = function (p, field, id) {
			var l = list(p[field]);
			if (l.indexOf(id) < 0) l.push(id);
			p[field] = l.length === 1 ? l[0] : l;
		};

		var byId = {}, twins = {}, out = [];
		order.forEach(function (s) {
			var id = idOf[str(s.name)], p = {famid: famid, name: id};
			p.display_name = ('display_name' in s) ? str(s.display_name) : str(s.name);
			p.sex = /^[MFU]$/.test(str(s.sex)) ? s.sex : 'U';
			if (ref(s.father)) p.father = ref(s.father);
			if (ref(s.mother)) p.mother = ref(s.mother);
			if (s.proband) p.proband = true;
			var outcome = outcomeOf(s);
			if (num(s.status) === 1 || s.status === true || outcome === 'stillbirth' || outcome === 'termination') p.status = 1;
			if (has(s.yob)) p.yob = str(s.yob);
			if (has(s.age)) p.age = str(s.age);
			else if (p.status && has(s.yod) && num(s.yob)) p.age = String(num(s.yod) - num(s.yob));
			// the diseases: one key each, the same disease twice "56, 62"
			list(s.conditions).forEach(function (c) {
				if (!c || !has(c.name)) return;
				var k = keyOf(c.name) + '_diagnosis_age', a = has(c.age) ? str(c.age) : '';
				// the year of the diagnosis, without an age
				if (a === '' && num(c.year) && num(s.yob) && num(c.year) >= num(s.yob)) a = String(num(c.year) - num(s.yob));
				else if (a === '' && num(c.year) >= 1850 && !num(s.yob)) a = String(num(c.year));
				p[k] = (k in p) ? [p[k] === '' ? '?' : p[k], a === '' ? '?' : a].join(', ') : a;
			});
			// pregnancies: the table's options; the term in the comment, as the floating menu writes it ("12 SA")
			var comment = str(s.comment);
			if (outcome) p[outcome] = true;
			var weeks = num(s.pregnancy_weeks || s.terminated_age);
			if ((outcome || s.foetus) && weeks && !new RegExp('\\b' + weeks + '\\s*(SA|sem|wk|w)\\b', 'i').test(comment))
				comment = (comment ? comment + ', ' : '') + weeks + ' ' + term;
			if (s.foetus) p.ongoing = true;		// GeneTree's "Grossesse", its sex when it is known
			else if (p.sex === 'U') p.ongoing = false;		// someone whose sex is not known
			if (s.mztwin) twins[id] = 'mztwin'; else if (s.dztwin) twins[id] = 'dztwin'; else if (s.utwin) twins[id] = 'utwin';
			var adoption = str(s.adoption_type).toLowerCase();
			if (adoption === 'out' || s.adopted_out) p.adopted_out = true;
			else if (adoption === 'in' || adoption === 'foster' || s.adopted_in) p.adopted_in = true;
			if (adoption === 'foster') p.adoption_type = 'foster';
			if (s.consultand) p.consultand = true;
			if (s.carrier || s.obligate || s.obligate_carrier) p.carrier = true;		// Bennett has one kind of carrier
			var copy = COPY[str(s.copy_number || s.gene_copy_number)];
			if (copy) p.copy_number = copy;
			var gender = str(s.gender_identity || s.gender);
			if (/^(TM|TF|NB|GNC)$/.test(gender)) {
				p.gender_identity = gender;		// GeneTree's sex is then the one assigned at birth, when the file gives it
				if (/^[MF]$/.test(str(s.sex_assigned_at_birth))) p.sex = s.sex_assigned_at_birth;
			}
			var donor = DONOR[str(s.donor_type || s.art_type)];
			if (donor) p.donor_type = donor;
			if (num(s.ashkenazi) === 1 || s.ashkenazi === true) p.ashkenazi = 1;
			// gene tests: GeneTree's "<gene>_gene_test" ({type, result}), as pedigree-mcp
			list(s.gene_tests).forEach(function (g) {
				if (g && has(g.gene)) p[str(g.gene).toLowerCase().replace(/[^a-z0-9]+/g, '') + '_gene_test'] = {type: str(g.type || '-') || '-', result: str(g.result || '-') || '-'};
			});
			// what GeneTree knows besides (the variant, its class, a VUS…), written by it in a key of its own
			if (s.gene_test_details && typeof s.gene_test_details === 'object') Object.keys(s.gene_test_details).forEach(function (k) {
				var t = s.gene_test_details[k];
				if (/^[a-z0-9]+_gene_test$/.test(k) && t && typeof t === 'object') p[k] = t;
			});
			if (s.canrisk && typeof s.canrisk === 'object') {
				var cr = canriskFields(s.canrisk);
				Object.keys(cr).forEach(function (k) { p[k] = cr[k]; });
			}
			// the measurements (of the NeuroDev part of the file: height, weight, and hc kept under its name): GeneTree has one
			// height and one weight, those of the CanRisk questionnaire first
			if (!has(p.hgt) && has(s.height)) p.hgt = str(s.height);
			if (!has(p.wgt) && has(s.weight)) p.wgt = str(s.weight);
			if (bmiOf(p.hgt, p.wgt)) p.bmi = bmiOf(p.hgt, p.wgt);		// written in the CanRisk file
			if (s.no_children) { p.no_children = true; p.sex = 'U'; }
			if (comment) p.comment = comment;
			// the rest as it is (phenotype, neurodev, *_gene_test, canrisk, yod…)
			Object.keys(s).forEach(function (k) {
				if (READ.indexOf(k) < 0 && !(k in p) && s[k] !== undefined && s[k] !== null && s[k] !== '') p[k] = s[k];
			});
			if (s.canrisk && typeof s.canrisk === 'object') p.canrisk = s.canrisk;
			byId[id] = p;
			out.push(p);
		});

		// twins: the same option, for those of a group with someone else of their sibship
		var group = function (s) { return s.mztwin ? 'mz' + s.mztwin : s.dztwin ? 'dz' + s.dztwin : s.utwin ? 'u' + s.utwin : ''; };
		order.forEach(function (s) {
			var id = idOf[str(s.name)], g = group(s);
			if (!twins[id]) return;
			var others = order.filter(function (o) { return o !== s && group(o) === g; });
			if (others.length) byId[id][twins[id]] = '1';
		});
		// no children by choice, infertility (pedigree-mcp): GeneTree's "SansEnfant" or "Infertilité" row under the couple, when it has no child
		order.forEach(function (s) {
			if (!s.no_children_by_choice && s.infertility !== true || s.no_children) return;
			var id = idOf[str(s.name)], ps = partners[id] || [];
			var spouse = ps[0] || null;
			if (!spouse) {	// no child at all: the partner is the one who has the same mark, if there is one
				var other = order.filter(function (o) { return o !== s && (o.no_children_by_choice || o.infertility === true) && !o.no_children && o.sex !== s.sex; })[0];
				spouse = other ? idOf[str(other.name)] : null;
			}
			if (!spouse || out.some(function (c) { return (c.father === id || c.mother === id) && (c.father === spouse || c.mother === spouse); })) return;
			var me = byId[id], fa = me.sex === 'M' ? id : spouse, mo = me.sex === 'M' ? spouse : id;
			var none = {famid: famid, name: String(out.length + 1), display_name: '', sex: 'U', father: fa, mother: mo, no_children: true};
			if (s.infertility === true) none.infertility = true;
			out.push(none);
		});
		// the partners again, with the couples of the "SansEnfant" rows
		out.forEach(function (c) {
			var f = c.father, m = c.mother;
			if (!f || !m) return;
			(partners[f] = partners[f] || []).indexOf(m) < 0 && partners[f].push(m);
			(partners[m] = partners[m] || []).indexOf(f) < 0 && partners[m].push(f);
		});
		// divorced: the partner's id, as GeneTree writes it, when there is only one partner (else any partner)
		order.forEach(function (s) {
			var id = idOf[str(s.name)];
			if (s.divorced === true) {
				var ps = partners[id] || [];
				if (ps.length === 1) byId[id].divorced = ps[0];
				else if (ps.length) byId[id].divorced = true;
			} else if (has(s.divorced) && ref(s.divorced)) byId[id].divorced = ref(s.divorced);
		});
		// consanguinity: the file marks the children of the couple; GeneTree, the couple (one partner names the other)
		order.forEach(function (s) {
			if (s.consanguineous === true || s.consanguineous === 1) {
				var f = ref(s.father), m = ref(s.mother);
				if (f && m && byId[f]) addTo(byId[f], 'consanguineous', m);
			} else if (has(s.consanguineous) && ref(s.consanguineous)) addTo(byId[idOf[str(s.name)]], 'consanguineous', ref(s.consanguineous));
		});
		// a woman "pregnant" without a foetus in the file: GeneTree's "Grossesse", a child of
		// unknown sex, the term in its comment; the father her partner, else the only man of the file without one
		order.forEach(function (s) {
			if (!s.pregnant || s.sex !== 'F') return;
			var id = idOf[str(s.name)];
			if (out.some(function (c) { return c.mother === id && (c.ongoing === true || c.sex === 'U' && c.ongoing !== false) && !c.miscarriage && !c.termination && !c.stillbirth && !c.ectopic && !c.no_children; })) return;
			var father = (partners[id] || [])[0];
			if (!father) {
				var single = out.filter(function (q) { return q.sex === 'M' && !(partners[q.name] || []).length && !q.father && !q.mother; });
				if (single.length === 1) father = single[0].name;
			}
			var weeks = num(s.pregnancy_weeks || s.terminated_age);
			var f = {famid: famid, name: String(out.length + 1), display_name: '', sex: 'U', ongoing: true, mother: id};
			if (father) f.father = father;
			if (weeks) f.comment = weeks + ' ' + term;
			out.push(f);
		});
		// a person with one parent only: the other parent added, unknown (GeneTree draws both parents or none),
		// one for all the children of that parent who lack the other
		out.slice().forEach(function (p) {
			if (!!p.father === !!p.mother) return;
			var known = p.father ? 'father' : 'mother', missing = p.father ? 'mother' : 'father';
			var other = {famid: famid, name: String(out.length + 1), display_name: '', sex: missing === 'mother' ? 'F' : 'M'};
			out.push(other);
			out.forEach(function (s) { if (s[known] === p[known] && !s[missing] && !s.no_children) s[missing] = other.name; });
		});
		// no index case in the file: the first person is (GeneTree's table always has one)
		if (out.length && !out.some(function (p) { return p.proband; })) out[0].proband = true;
		// people moved by hand: the file's offsets in pixels -> GeneTree's Position ("dx,dy" in symbol sizes)
		var pos = data && data._positions;
		if (pos && typeof pos === 'object') Object.keys(pos).forEach(function (n) {
			var p = byId[idOf[n]], o = pos[n];
			if (!p || !o) return;
			var r = function (v) { return Math.round(((+v || 0) / POSITION_UNIT) * 100) / 100; };
			if (r(o.dx) || r(o.dy)) p.Position = r(o.dx) + ',' + r(o.dy);
		});
		return out;
	}

	// ---------- writing ----------

	// fields of the drawing's format written above as this format's, or GeneTree's own about the drawing
	var WRITTEN = ['name', 'display_name', 'sex', 'father', 'mother', 'status', 'age', 'yob', 'proband', 'top_level',
		'noparents', 'level', 'famid', 'affected', 'Option', 'miscarriage', 'termination', 'stillbirth', 'ectopic', 'mztwin',
		'dztwin', 'utwin', 'adopted_in', 'adopted_out', 'adoption_type', 'consultand', 'obligate', 'carrier', 'copy_number',
		'gender_identity', 'donor_type', 'ashkenazi', 'canrisk', 'divorced', 'consanguineous', 'comment', 'phenotype',
		'neurodev', 'Position', 'yod', 'no_children', 'hidden', 'id', 'parent', 'parent_node', 'children', 'bmi'].concat([].concat.apply([], CANRISK.map(function (g) { return g.mine; })));

	// "56, 62", "44, ?" -> [56, 62], [44, undefined]
	function ages(v) { return str(v).split(',').map(function (a) { return num(a.trim()); }); }

	function toDataset(rows, env) {
		env = env || {};
		var term = /(\d{1,2})\s*(?:SA|sem\w*|wk|weeks?|w|GA)\b/i;
		// the cancers by their English name (pedigree-mcp writes it as given)
		var nameOf = function (k) { return cancerName(k) || (env.diseaseName && env.diseaseName(k)) || str(k).replace(/_/g, ' '); };
		var byName = {};
		rows.forEach(function (p) { byName[str(p.name)] = p; });
		var famid = str((rows[0] && rows[0].famid) || '1');
		var twinGroup = {}, nextTwin = 1, positions = {};
		var individuals = rows.map(function (p) {
			var id = str(p.name), o = {name: id};
			var father = has(p.father) && str(p.father) !== '0' ? str(p.father) : undefined;
			var mother = has(p.mother) && str(p.mother) !== '0' ? str(p.mother) : undefined;
			if (p.no_children) {
				o.display_name = ''; o.sex = 'U'; o.top_level = false; o.proband = false; o.status = 0;
				o.conditions = []; o.no_children = true;
				if (p.infertility) o.infertility = true;		// GeneTree's own, as the reason
				if (p.comment) o.comment = str(p.comment);
				if (father) o.father = father;
				if (mother) o.mother = mother;
				[father, mother].forEach(function (x) { if (x && byName[x]) byName[x][p.infertility ? '__infertile' : '__nochild'] = true; });
				return o;
			}
			o.display_name = (p.display_name !== undefined && p.display_name !== null) ? str(p.display_name) : id;
			o.sex = /^[MFU]$/.test(str(p.sex)) ? p.sex : 'U';
			o.top_level = !father && !mother;
			o.proband = !!p.proband;
			o.status = num(p.status) === 1 ? 1 : 0;
			if (father) o.father = father;
			if (mother) o.mother = mother;
			if (has(p.age) && num(p.age) !== undefined) o.age = num(p.age);
			var yob = /\b(1[89]\d\d|20\d\d)\b/.exec(str(p.yob));
			if (yob) o.yob = +yob[1];
			if (o.status && o.age !== undefined && o.yob) o.yod = o.yob + o.age;
			o.conditions = [];
			Object.keys(p).forEach(function (k) {
				var m = /^(.*)_diagnosis_age$/.exec(k);
				if (!m || k === 'approx_diagnosis_age') return;
				ages(p[k]).forEach(function (a) {
					var c = {name: nameOf(m[1])}, colour = env.diseaseColour && hex(env.diseaseColour(m[1]));
					if (colour) c.color = colour;
					if (a >= 1850) c.year = a;		// the year of the diagnosis, the year of birth not being known
					else if (a !== undefined) c.age = a;
					o.conditions.push(c);
				});
			});
			// pregnancies
			var outcome = p.ectopic ? 'ectopic' : p.miscarriage ? 'miscarriage' : p.termination ? 'termination' : p.stillbirth ? 'stillbirth' : null;
			var weeks = (term.exec(str(p.comment)) || [])[1];
			if (outcome) {
				o.terminated = true;
				o.terminated_type = {miscarriage: 'SAB', termination: 'TOP', stillbirth: 'SB', ectopic: 'ectopic'}[outcome];
				o.pregnancy_outcome = {miscarriage: 'miscarriage', termination: 'induced_termination', stillbirth: 'stillbirth', ectopic: 'ectopic'}[outcome];
				if (outcome === 'ectopic') o.ectopic = true;
				if (outcome === 'stillbirth') o.status = 1;
			} else if ((p.ongoing === true || o.sex === 'U' && p.ongoing !== false) && father && mother) o.foetus = true;		// GeneTree's "Grossesse"
			if (weeks && (outcome || o.foetus)) { o.pregnancy_weeks = +weeks; o.terminated_age = +weeks; }
			if (p.mztwin || p.dztwin || p.utwin) {		// (utwin, zygosity unknown: GeneTree's own)
				var kind = p.mztwin ? 'mztwin' : p.dztwin ? 'dztwin' : 'utwin', key = kind + '|' + father + '|' + mother;
				if (!twinGroup[key]) twinGroup[key] = {mztwin: 'mz', dztwin: 'dz', utwin: 'u'}[kind] + (nextTwin++);
				o[kind] = twinGroup[key];
			}
			if (p.adopted_out) o.adoption_type = 'out';
			else if (p.adopted_in) o.adoption_type = p.adoption_type === 'foster' ? 'foster' : 'in';
			if (p.consultand) o.consultand = true;
			if (p.carrier || p.obligate) o.carrier = true;
			if (COPY_MCP[p.copy_number]) { o.copy_number = p.copy_number; o.gene_copy_number = COPY_MCP[p.copy_number]; }
			if (/^(TM|TF|NB|GNC)$/.test(str(p.gender_identity))) { o.gender_identity = p.gender_identity; o.gender = p.gender_identity; if (/^[MF]$/.test(str(p.sex))) o.sex_assigned_at_birth = p.sex; }
			if (DONOR_MCP[p.donor_type]) { o.donor_type = p.donor_type; o.art_type = DONOR_MCP[p.donor_type]; }
			if (num(p.ashkenazi) === 1) o.ashkenazi = 1;
			// gene tests: the list, and the "<gene>_gene_test" of pedigree-mcp kept beside it
			var tests = [];
			Object.keys(p).forEach(function (k) {
				var m = /^(.+)_gene_test$/.exec(k);
				if (!m || !p[k] || typeof p[k] !== 'object') return;
				var t = {gene: m[1].toUpperCase(), type: str(p[k].type || '-'), result: str(p[k].result || '-')};
				if (Object.keys(p[k]).some(function (d) { return d !== 'type' && d !== 'result' && d !== 'hom'; }) || t.result === 'V') {
					o.gene_test_details = o.gene_test_details || {};
					o.gene_test_details[k] = p[k];
				}
				if (t.result === 'V') t.result = '-';		// pedigree-mcp has P and N only
				if (t.type === '-' && t.result === '-') return;
				tests.push(t);
				o[k] = {type: t.type, result: t.result};
			});
			if (tests.length) o.gene_tests = tests;
			// the CanRisk questionnaire: what it was, with what GeneTree's CanRisk and pathology tabs say now
			var cr = canriskOf(p);
			if (Object.keys(cr).length) o.canrisk = cr;
			if (parseFloat(p.hgt) > 0) o.height = parseFloat(p.hgt);
			if (parseFloat(p.wgt) > 0) o.weight = parseFloat(p.wgt);
			// divorce, consanguinity: flags (on the person; on the children of the couple)
			if (has(p.divorced) && p.divorced !== false) o.divorced = true;
			if (p.comment) o.comment = str(p.comment);
			if (p.phenotype && ((p.phenotype.hpo || []).length || (p.phenotype.diseases || []).length)) o.phenotype = p.phenotype;
			if (p.neurodev && typeof p.neurodev === 'object') o.neurodev = p.neurodev;
			if (has(p.Position)) {
				var mv = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(str(p.Position));
				if (mv && (+mv[1] || +mv[2])) positions[id] = {dx: Math.round(+mv[1] * POSITION_UNIT), dy: Math.round(+mv[2] * POSITION_UNIT)};
			}
			if (p.yod && !o.yod) o.yod = num(p.yod);
			// the rest as it is (fields of the file read and kept, the table's own)
			Object.keys(p).forEach(function (k) {
				if (k in o || WRITTEN.indexOf(k) >= 0 || /_diagnosis_age$|_gene_test$|^__/.test(k)) return;
				if (p[k] !== undefined && p[k] !== null && p[k] !== '') o[k] = p[k];
			});
			return o;
		});
		// consanguinity: the children of a couple whose partners are marked related (GeneTree: one names the other)
		rows.forEach(function (p) {
			list(p.consanguineous).forEach(function (other) {
				individuals.forEach(function (c) {
					if ((c.father === str(p.name) && c.mother === str(other)) || (c.mother === str(p.name) && c.father === str(other))) c.consanguineous = true;
				});
			});
		});
		// an ongoing pregnancy: the mother "pregnant" too
		individuals.forEach(function (f) {
			if (!f.foetus || !f.mother) return;
			var m = individuals.filter(function (q) { return q.name === f.mother; })[0];
			if (m) { m.pregnant = true; if (f.pregnancy_weeks) m.pregnancy_weeks = f.pregnancy_weeks; }
		});
		// no children: pedigree-mcp's mark on both partners
		rows.forEach(function (p, i) {
			if (p.__nochild) { individuals[i].no_children_by_choice = true; delete p.__nochild; }
			if (p.__infertile) { individuals[i].infertility = true; delete p.__infertile; }
		});
		var out = {familyId: famid, individuals: individuals};
		if (Object.keys(positions).length) out._positions = positions;
		return out;
	}

	return {isDataset: isDataset, fromDataset: fromDataset, coloursOf: coloursOf, toDataset: toDataset, outcomeOf: outcomeOf, cancerKey: cancerKey};
});
