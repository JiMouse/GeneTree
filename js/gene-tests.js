// Genetic tests of the family: what each one looked for, what it found, and who carries each variant.
//
// In the data of a person, one key per gene, "<gene>_gene_test", as in the CanRisk file, with more details:
//   {type:   'S' the whole gene, 'T' a known variant only, '-' not said
//    result: 'P' positive (class 4 or 5), 'V' variant of uncertain significance (class 3), 'N' negative, '-' none
//    pending: true         the result is awaited (result '-')
//    variant: 'c.68_69del' as in the report of the laboratory
//    acmg:    1 to 5       the class of the variant: the same for everyone who was tested for it
//    present: true         a benign variant (class 1 or 2) that the person does carry (result 'N')
//    method, panel ('sein-ovaire, Nancy': which panel, where; only with the method 'panel')
//    year, repeats ('17/42'), gene (its name when the key cannot hold it: 'NKX2-5')
//    hom: true             a homozygous carrier (HOXB13 of a CanRisk file)
//    note                  what the pasted result said besides ("hétérozygote, VAF 48 %")
//    more: [{...}]}        the other variants of the same gene looked for in this person, each as above. The first one is
//                          the one that counts for CanRisk: a variant the person carries comes before one that is absent.
// A result is typed or pasted as the laboratory wrote it, "NM_000059.4(BRCA2):c.1234dup p.(Leu412ProfsTer9) classe 5": parse()
// The tests that are not of one gene are a list, "genetic_analyses": [{method, panel, year, result, pending, note}].
// The method 'panel_nancy' is the cancer panel of the Nancy hospital: negative, it says so of NANCY_GENES in the CanRisk and
// BOADICEA files (testOf). These genes are not written in the data, nor on the drawing.
// A diagnosis: "<disease>_diagnosis_proof", 'doc' (the report was seen) or 'said' (told by the family).
//
// Nothing is interpreted: who carries a variant is listed beside the diseases, without a conclusion.
// Runs in the page (window.gtTests) and in Node (module.exports), for tests/tool-page/gene_tests.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory(root);
	else root.gtTests = factory(root);
})(this, function (root) {
	'use strict';

	var KEY = /^(.+)_gene_test$/;
	var METHODS = ['sanger', 'panel', 'clinical_exome', 'exome', 'genome', 'mlpa', 'repeats', 'rna', 'other'];		// of a gene
	// not of one gene ('methylation', no longer offered, is still read in the families saved with it)
	var ANALYSES = ['panel_nancy', 'panel', 'cma', 'karyotype', 'clinical_exome', 'exome', 'genome', 'other'];
	// the genes of the CanRisk file that the panel of Nancy reads and reports, whatever the indication (HOXB13 is not among them)
	var NANCY_GENES = ['BRCA1', 'BRCA2', 'PALB2', 'CHEK2', 'ATM', 'RAD51C', 'RAD51D', 'BRIP1', 'BARD1'];
	// the genes of a cancer predisposition: a test of another gene does not make the family a cancer family
	var CANCER_GENES = /^(BRCA[12]|PALB2|ATM|CHEK2|BARD1|BRIP1|RAD51[BCD]|HOXB13|TP53|PTEN|CDH1|CTNNA1|STK11|MLH1|MSH[236]|PMS2|EPCAM|APC|MUTYH|NTHL1|POLE|POLD1|AXIN2|GREM1|BMPR1A|SMAD4|CDKN2A|CDK4|BAP1|MITF|POT1|VHL|FLCN|FH|MET|MEN1|RET|SDH[ABCD]|SDHAF2|MAX|DICER1|NF[12]|SMARC[AB][14]|SMARCB1|RB1|WT1)$/;

	function str(v) { return v === undefined || v === null ? '' : String(v); }
	function isTest(t) { return !!t && typeof t === 'object' && !Array.isArray(t) && ('type' in t || 'result' in t); }
	function L() { return (typeof lang !== 'undefined' && lang) || {}; }

	// "brca2_gene_test" -> "BRCA2"; "c9orf72_gene_test" -> "C9orf72"
	function geneOf(key, t) {
		if (t && t.gene) return str(t.gene);
		var g = str(key).replace(/_gene_test$/, '').toUpperCase();
		return g.replace(/^(C(?:\d+|X))ORF(\d+)$/, '$1orf$2');
	}
	// a test that says something
	function filled(t) { return isTest(t) && (/^[ST]$/.test(t.type) || /^[PNV]$/.test(t.result) || !!t.pending || !!t.variant || !!t.repeats); }
	function result(t) { return /^[PNV]$/.test(t && t.result) ? t.result : t && t.pending ? 'W' : '-'; }
	// the person has the variant: positive, uncertain, or a benign one
	function carries(t) { return t.result === 'P' || t.result === 'V' || !!t.present; }
	function classOf(t) { var c = parseInt(t && t.acmg, 10); return c >= 1 && c <= 5 ? c : null; }

	// each variant looked for, in a gene: the test itself, then `more`
	function entriesOf(t) { return !isTest(t) ? [] : [t].concat(Array.isArray(t.more) ? t.more.filter(isTest) : []); }
	// the same for a person, one line for each: [{key, n (0: the test itself), gene, type, result, t}]
	function entries(p) {
		var out = [];
		list(p).forEach(function (x) {
			entriesOf(x.t).forEach(function (t, n) { out.push({key: x.key, n: n, gene: x.gene, type: t.type || '-', result: result(t), t: t}); });
		});
		return out;
	}
	// the tests of a person, one for each gene: [{key, gene, type, result ('W': awaited), t}]
	function list(p) {
		return Object.keys(p || {}).filter(function (k) { return KEY.test(k) && filled(p[k]); }).map(function (k) {
			return {key: k, gene: geneOf(k, p[k]), type: p[k].type || '-', result: result(p[k]), t: p[k]};
		});
	}
	function analyses(p) {
		return p && Array.isArray(p.genetic_analyses) ? p.genetic_analyses.filter(function (a) { return a && typeof a === 'object'; }) : [];
	}

	// The test that counts for a gene: the one written for it, else the negative panel of Nancy when it reads this gene
	function testOf(p, key) {
		var t = p && p[key];
		if (isTest(t) && (result(t) !== '-' || t.variant || t.repeats)) return t;
		return panelNegative(p) && NANCY_GENES.some(function (g) { return keyOf(g) === key; }) ? {type: 'S', result: 'N'} : t;
	}
	function panelNegative(p) { return analyses(p).some(function (a) { return a.method === 'panel_nancy' && a.result === 'N'; }); }
	// the genes that are negative by this panel alone: ['BRCA1', ...]
	function byPanel(p) { return !panelNegative(p) ? [] : NANCY_GENES.filter(function (g) { return testOf(p, keyOf(g)) !== p[keyOf(g)]; }); }

	// the same variant written in two ways: "NM_007294.4:c.68_69delAG p.(Glu23fs)" and "c.68_69del"
	function variantKey(v) {
		var s = str(v).replace(/\s+/g, ' ').trim();
		var c = /(?:^|[^a-z])([cgmn]\.[^\s,;()]+)/i.exec(s);
		s = c ? c[1] : s;
		return s.toLowerCase().replace(/\s+/g, '').replace(/(del|dup)[acgt]+$/, '$1');
	}
	function sameVariant(a, b) { return !!variantKey(a) && variantKey(a) === variantKey(b); }

	// the variants already found in someone of the family, for this gene or (no key) for all of them:
	// [{key, symbol, gene (when the key cannot hold it), variant, acmg}]
	function familyVariants(ds, key, exceptName) {
		var found = [];
		(ds || []).forEach(function (p) {
			if (p.name === exceptName || p.hidden) return;
			entries(p).forEach(function (x) {
				if ((key && x.key !== key) || !x.t.variant || !carries(x.t)) return;
				var had = found.filter(function (v) { return v.key === x.key && sameVariant(v.variant, x.t.variant); })[0];
				if (had) had.acmg = had.acmg || classOf(x.t);
				else found.push({key: x.key, symbol: x.gene, gene: p[x.key].gene, variant: x.t.variant, acmg: classOf(x.t)});
			});
		});
		return found;
	}
	// The variants that the legend of the drawing names: pathogenic, uncertain or without a class, a benign one left out.
	// Each as it was written the most completely. n: 1, 2… when the family has several of the same gene, else 0; the same
	// number is then under the symbols. [{key, symbol, variant, vus, n}]
	function legendVariants(ds) {
		var found = [], count = {};
		(ds || []).forEach(function (p) {
			if (p.hidden || p.no_children) return;
			entries(p).forEach(function (x) {
				if (!x.t.variant || !/^[PV]$/.test(x.result)) return;
				var had = found.filter(function (v) { return v.key === x.key && sameVariant(v.variant, x.t.variant); })[0];
				if (!had) found.push(had = {key: x.key, symbol: x.gene, variant: x.t.variant, vus: true});
				if (x.t.variant.length > had.variant.length) had.variant = x.t.variant;
				if (x.result === 'P') had.vus = false;
			});
		});
		// the genes of a pathogenic variant first; in a gene, by the place in the gene: not by who was entered first, the numbers
		// would change when people are moved
		var at = {}, sure = {}, place = function (v) { var m = /\d+/.exec(variantKey(v.variant)); return m ? +m[0] : Infinity; };
		found.forEach(function (v) { count[v.key] = (count[v.key] || 0) + 1; if (!v.vus) sure[v.key] = true; });
		found.sort(function (a, b) {
			if (a.key !== b.key) return (sure[a.key] ? 0 : 1) - (sure[b.key] ? 0 : 1) || (a.symbol < b.symbol ? -1 : 1);
			var x = place(a), y = place(b);
			return x === y ? (variantKey(a.variant) < variantKey(b.variant) ? -1 : 1) : x < y ? -1 : 1;
		});
		found.forEach(function (v) { at[v.key] = (at[v.key] || 0) + 1; v.n = count[v.key] > 1 ? at[v.key] : 0; });
		return found;
	}
	function familyVariant(ds, key, exceptName) { return familyVariants(ds, key, exceptName)[0] || null; }
	// the variants of the family that this person was not tested for, a benign one left out. The whole gene already read
	// in this person has answered for all of its variants
	function toLookFor(ds, name) {
		var p = person(ds, name);
		return !p ? [] : familyVariants(ds, null, name).filter(function (v) {
			if (v.acmg !== null && v.acmg < 3) return false;
			return !entriesOf(testOf(p, v.key)).some(function (t) { return sameVariant(t.variant, v.variant) || (t.type === 'S' && /^[PNV]$/.test(t.result) && (t.variant || t.result === 'N')); });
		});
	}
	function person(ds, name) { return (ds || []).filter(function (q) { return String(q.name) === String(name); })[0]; }
	// "NM_000059.4(BRCA2):c.1234dup p.(Leu412ProfsTer9)" beside the name of its gene: "c.1234dup p.(Leu412ProfsTer9)"
	function shortVariant(v) { var m = /(?:^|[\s:)])([cgmnrp]\.[^]*)$/i.exec(str(v)); return m ? m[1] : str(v); }
	// in a text that names the gene already: "NM_000059.4:c.1234dup p.(Leu412ProfsTer9)"
	function plainVariant(v) { return str(v).replace(/^((?:N[MRGCPTW]|X[MR]|ENS[TGP]|LRG)_?\d[\w.]*)\s*\([A-Za-z][\w-]*\)\s*:/, '$1:'); }

	// ---------- variant-toolbox ----------
	// The address that opens a variant in variant-toolbox, another site of the same author that asks public databases about it:
	// the gene, the variant and its class, nothing of the person. null for what that site does not read: an exon deletion,
	// a protein change alone, two alleles in brackets, an Ensembl transcript (the numbering of another one could differ).
	// Without a transcript in the result, variant-toolbox counts on the MANE Select of the gene, and says so.
	var TOOLBOX = 'https://jimouse.github.io/variant-toolbox/';
	var TOOLBOX_READS = /^(?:(?:([NX][MR]_\d+(?:\.\d+)?)(?:\([\w-]*\))?|(NC_\d+\.\d+|chr(?:\d{1,2}|[XYM]))):)?(([cgn])\.[\w*+>=.-]+)(?:\s|$)/i;
	function toolboxUrl(gene, t) {
		var said = t && t.variant ? parseOne(t.variant, gene) : null, m = said && TOOLBOX_READS.exec(str(said.variant));
		if (!m || /hg19|grch37/i.test(t.variant + ' ' + str(t.note))) return null;		// variant-toolbox counts on hg38
		if ((m[4].toLowerCase() === 'g') !== !!m[2]) return null;		// "g." goes with a chromosome, "c." with a transcript or a gene
		var ref = m[1] || m[2] || (/^[A-Za-z][A-Za-z0-9-]*$/.test(str(gene)) ? gene : ''), c = classOf(t);
		if (!ref) return null;
		return TOOLBOX + '?v=' + encodeURIComponent(ref + ':' + m[3]) + (c >= 3 ? '&class=' + c : '') + '&lang=' + (root.GT_LANG === 'eng' ? 'en' : 'fr');
	}

	// ---------- a change of the form ----------
	function clean(t) {
		Object.keys(t).forEach(function (k) { if (k !== 'type' && k !== 'result' && (t[k] === '' || t[k] === undefined || t[k] === null || t[k] === false)) delete t[k]; });
		if (!/^[ST]$/.test(t.type)) t.type = '-';
		if (!/^[PNV]$/.test(t.result)) t.result = '-';
		return t;
	}
	// the result that goes with a class, for someone who carries the variant
	function followClass(t, c) {
		if (c === null) delete t.acmg; else t.acmg = c;
		if (c === null || !carries(t)) return;
		t.result = c >= 4 ? 'P' : c === 3 ? 'V' : 'N';
		if (c <= 2) t.present = true; else delete t.present;
	}
	// The class of a variant, for the whole family: the others tested for it follow. -> names of the others changed
	function setClass(ds, key, variant, value, exceptName) {
		var c = classOf({acmg: value}), changed = [];
		(ds || []).forEach(function (p) {
			if (p.name === exceptName) return;
			var was = JSON.stringify(p[key]);
			entriesOf(p[key]).forEach(function (t) { if (sameVariant(t.variant, variant)) followClass(t, c); });
			if (JSON.stringify(p[key]) !== was) { settle(p, key); changed.push(p.name); }
		});
		return changed;
	}
	// the variant that counts for the gene first: positive, then VUS, then the others in the order they were typed
	function settle(p, key) {
		if (!isTest(p[key])) return;
		var gene = p[key].gene, all = entriesOf(p[key]).map(function (t) { t = Object.assign({}, t); delete t.more; delete t.gene; return t; });
		var rank = function (t) { return t.result === 'P' ? 0 : t.result === 'V' ? 1 : 2; };
		all = all.map(function (t, n) { return [rank(t), n, t]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
		var first = all.shift();
		if (gene) first.gene = gene;
		if (all.length) first.more = all;
		p[key] = first;
	}
	// One of the variants of a gene taken off; the gene goes with the last one
	function remove(p, key, n) {
		var all = entriesOf(p[key]), gene = p[key] && p[key].gene;
		all.splice(n || 0, 1);
		if (!all.length) { delete p[key]; return; }
		p[key] = Object.assign({}, all[0], {more: all.slice(1)});
		if (gene) p[key].gene = gene;
		settle(p, key);
	}
	// 'yes', 'no', 'W' (awaited) or '-': is the variant looked for there? The class says if it is positive, a VUS or benign
	function foundIn(t) { return carries(t) ? 'yes' : t.result === 'N' ? 'no' : t.pending ? 'W' : '-'; }
	function setFound(t, value) {
		delete t.pending; delete t.present;
		t.result = '-';
		if (value === 'W') t.pending = true;
		if (value === 'no') t.result = 'N';
		if (value === 'yes') { t.result = 'P'; followClass(t, classOf(t)); }
		if (value !== 'yes') delete t.hom;
	}
	// One field of a test changed: 'type', 'result' ('W': awaited), 'variant', 'acmg', 'method', 'panel', 'year', 'repeats', 'note',
	// or 'found' ('yes', 'no', 'W', '-'). n: which variant of the gene (0, or none said: the first).
	// The result and the class are kept in agreement. -> names of the relatives whose class followed
	function set(ds, name, key, field, value, n) {
		var p = person(ds, name);
		if (!p) return [];
		var t = p[key] = Object.assign({type: '-', result: '-'}, isTest(p[key]) ? p[key] : {}), others = [];
		if (t.more) t.more = t.more.map(function (x) { return Object.assign({}, x); });
		if (n) t = t.more && t.more[n - 1];
		if (!t) return [];
		value = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
		if (field === 'found') setFound(t, value);
		else if (field === 'result') {
			delete t.pending; delete t.present;
			if (value !== 'P') delete t.hom;
			t.result = /^[PNV]$/.test(value) ? value : '-';
			if (value === 'W') t.pending = true;
			var c = classOf(t);
			// "positive" and a class 3: the class was not of this result. "VUS" is the class 3
			if (value === 'P' && c !== null && c < 4) delete t.acmg;
			if (value === 'V' && c !== 3) { t.acmg = 3; if (t.variant) others = setClass(ds, key, t.variant, 3, name); }
		} else if (field === 'acmg') {
			var k = classOf({acmg: value});
			// a class chosen before the result: the variant was found (but in a search for a known variant)
			if (k !== null && t.type !== 'T' && t.result === '-') { t.result = k >= 4 ? 'P' : 'V'; delete t.pending; }
			followClass(t, k);
			if (t.variant) others = setClass(ds, key, t.variant, value, name);
		} else if (field === 'variant') {
			t.variant = value;
			var known = null;
			if (value) ds.forEach(function (q) { if (q !== p) entriesOf(q[key]).forEach(function (x) { if (!known && classOf(x) && sameVariant(x.variant, value)) known = x; }); });
			if (known) followClass(t, classOf(known));
		} else if (field === 'year') {
			t.year = isYear(value) ? value : '';
		} else t[field] = value;
		if (field === 'repeats' && value) delete t.pending;		// their number is the result
		if (t.method !== 'panel') delete t.panel;
		clean(t);
		settle(p, key);
		return others;
	}
	// One field of an analysis: 'result' ('W': awaited), 'panel', 'year', 'note'
	function setAnalysis(p, n, field, value) {
		var list = analyses(p).map(function (a) { return Object.assign({}, a); }), a = list[n];
		if (!a) return;
		if (field === 'result') { delete a.pending; a.result = /^[PNV]$/.test(value) ? value : '-'; if (value === 'W') a.pending = true; }
		else if (field === 'year' && !isYear(value)) delete a.year;
		else if (value) a[field] = value; else delete a[field];
		p.genetic_analyses = list;
	}
	function isYear(v) { return /^(19[89]\d|20\d\d)$/.test(v) && +v <= new Date().getFullYear() + 1; }
	// A gene added to a person, its result awaited: the whole gene, or the variants of the family when some are known, each on its line
	function add(ds, name, key, symbol) {
		var p = person(ds, name);
		if (!p || filled(p[key])) return;
		var known = familyVariants(ds, key, name), all = known.map(function (v) { return clean({type: 'T', result: '-', pending: true, variant: v.variant, acmg: v.acmg}); });
		p[key] = all[0] || {type: 'S', result: '-', pending: true};
		if (all.length > 1) p[key].more = all.slice(1);
		var s = str(symbol).trim().toUpperCase();
		if (known[0] && known[0].gene) p[key].gene = known[0].gene; else if (/^[A-Z0-9]+-[A-Z0-9-]+$/.test(s) && s.length <= 15) p[key].gene = s;		// HLA-B, NKX2-5
	}

	// ---------- a result as the laboratory wrote it ----------
	// "BRCA 2", "brca2" -> "brca2_gene_test"; null for what is not a gene name
	function keyOf(gene) {
		var g = str(gene).toLowerCase().replace(/[^a-z0-9]+/g, '');
		return /^[a-z][a-z0-9]{0,14}$/.test(g) ? g + '_gene_test' : null;
	}
	var REF = '(?:(?:N[MRGCPTW]|X[MR]|ENS[TGP]|LRG)_?\\d[\\w.]*|chr[\\dXYM]{1,2}(?:\\([^)]*\\))?)';
	var HGVS = new RegExp('(?:(' + REF + ')\\s*\\)?\\s*(?:\\(\\s*([A-Za-z][\\w-]*)\\s*\\))?\\s*:?\\s*)?(?:^|[^A-Za-z0-9_.]|(?=[cgmnr]\\.))([cgmnr]\\.\\s?(?:\\[[^\\]]+\\](?:\\s*;\\s*\\[[^\\]]+\\])?|(?=[\\d*(?-])[^\\s,;:]+(?:\\s?[ACGT]?\\s?>\\s?[ACGT])?))(?:\\s*[,;:]?\\s*(\\(?p\\.\\s?(?:\\([^)]*\\)|\\[[^\\]]*\\]|[^\\s,;)]+)\\)?))?', 'i');
	var PROTEIN = /(?:^|[^A-Za-z0-9_.])(\(?p\.\s?(?:\([^)]*\)|[^\s,;)]+)\)?)/;
	var NOT_GENE = /^(?:N[MRGCPTW]|X[MR]|LRG|ENS\w*|HGVS|ACMG|VUS|HET|HOM|DEL|DUP|INS|INV|EXONS?|INTRONS?|CLASS\w*|VARI\w+|MUTATION\w*|GENES?|PATHO\w*|HG\d+|GRCH\d+|CHR\w*|VAF|ADN|DNA|ARN|RNA|C[1-5]|DU|DE|LA|LE|DES|ET|IN|THE|OF|NGS|RAS|[IVX]+)$/;
	// words of a result, taken off once read. [what they say, how they are written (no accent)]
	var WORD = function (w) { return new RegExp('(^|[^a-z0-9])(?:' + w + ')(?![a-z0-9])'); };
	var CLASSES = [[4, WORD('(?:variants?|variations?|mutations?)?\\s*(?:probablement|likely) patho?gen(?:e|es|ique|ic)')], [2, WORD('(?:probablement|likely) benin?(?:e|gn)?')], [2, WORD('likely benign')],
		[3, WORD('vus|vsi|(?:variants?|variations?)? ?(?:de|of)? ?(?:signification (?:clinique )?(?:incertaine|inconnue|indeterminee)|uncertain significance)')], [5, WORD('(?:variants?|variations?|mutations?)?\\s*patho?gen(?:e|es|ique|ic)')], [1, WORD('benin(?:e)?|benign')]];
	var ANSWERS = [['no', WORD('absente?s?|non (?:retrouvee?|detectee?|identifiee?|portee?|porteuse|porteur)|not (?:found|detected|present|identified)|negati(?:f|ve)')],
		['W', WORD('en attente|en cours|pending|awaited')], ['yes', WORD('presente?s?|retrouvee?s?|detectee?s?|identifiee?s?|positi(?:f|ve)|present|detected|found|identified|porteuse|porteur|carrier')]];

	function flat(v) { return str(v).toLowerCase().replace(/[àâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[îï]/g, 'i').replace(/[ôö]/g, 'o').replace(/[ûüù]/g, 'u').replace(/ç/g, 'c'); }		// same length
	// One result of a text. gene: the one named before it. -> {gene, variant, acmg, hom, found, note}, else null
	function parseOne(text, gene) {
		var out = {}, s = str(text).replace(/[\u2010-\u2012]/g, '-').replace(/\s+/g, ' ').trim(), m = HGVS.exec(s), c = m && m[3], p, before, rest;
		if (m) {
			var from = m.index + (m[1] ? 0 : m[0].toLowerCase().indexOf(c.toLowerCase()));
			before = s.slice(0, from); rest = s.slice(m.index + m[0].length);
			c = c.replace(/\s/g, '').replace(/\.+$/, '');
			while ((c.match(/\)/g) || []).length > (c.match(/\(/g) || []).length && /\)$/.test(c)) c = c.slice(0, -1);
			p = m[4];
			if (m[2]) out.gene = m[2].toUpperCase();
		} else if ((m = PROTEIN.exec(s))) { p = m[1]; before = s.slice(0, m.index); rest = s.slice(m.index + m[0].length); }
		else { before = s; rest = ''; }
		if (p) { p = p.replace(/\s/g, ''); if (/^\(p\./.test(p)) p = p.replace(/^\(/, '').replace(/\)$/, ''); if (/\)$/.test(p) && p.indexOf('(') < 0) p = p.slice(0, -1); }
		if (m) out.variant = (m[1] && m[3] ? m[1].trim() + (m[2] ? '(' + m[2] + ')' : '') + ':' : '') + [c, p].filter(Boolean).join(' ');
		// the class and the answer, in the words around
		var around = [before, rest].map(function (w) {
			var take = function (re, fn) { var k = re.exec(flat(w)); if (!k) return; var at = k.index + (k[1] || '').length; if (fn(k) === false) return; w = w.slice(0, at) + ' ' + w.slice(k.index + k[0].length); };
			take(/(^|[^a-z0-9])(?:(?:variants?|variations?) (?:de )?)?(?:(?:classe?|class|acmg|cl\.?)\s*(?:acmg)?\s*[:=]?\s*([1-5])|c([1-5]))(?![a-z0-9.])/, function (k) { out.acmg = +(k[2] || k[3]); });
			CLASSES.forEach(function (x) { take(x[1], function () { if (!out.acmg) out.acmg = x[0]; }); });
			ANSWERS.forEach(function (x) { take(x[1], function () { if (!out.found) out.found = x[0]; }); });
			take(/(^|[^a-z0-9])(?:a l'?etat )?homozygote?s?(?![a-z0-9])/, function () { out.hom = true; });
			return w;
		});
		before = around[0]; rest = around[1];
		// the gene: "gène BRCA2", just before the variant, or the first word written as a gene is
		if (!out.gene) {
			var words = /(?:^|[^A-Za-z0-9])g[eè]nes?\s+([A-Za-z][\w-]*)/i.exec(before + ' ' + rest), all = (before + ' ' + rest).match(/[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*/g) || [];
			var symbol = function (w) { return w.length > 1 && w.length < 16 && !NOT_GENE.test(w.toUpperCase()) && (w === w.toUpperCase() || /^C(?:\d+|X)orf\d+$/i.test(w)); };
			if (words && !NOT_GENE.test(words[1].toUpperCase())) out.gene = words[1];
			else out.gene = all.filter(symbol)[0];
			var near = /([A-Za-z][\w-]*)\s*[:(]?\s*$/.exec(before);		// "brca2 c.68_69del"
			if (!out.gene && out.variant && near && /\d/.test(near[1]) && !NOT_GENE.test(near[1].toUpperCase())) out.gene = near[1];
			if (out.gene) {
				var cut = new RegExp('(?:g[eè]nes?\\s+)?' + out.gene.replace(/[^\w]/g, '\\$&'), 'i');
				if (cut.test(before)) before = before.replace(cut, ' '); else rest = rest.replace(cut, ' ');
				out.gene = /^C(?:\d+|X)orf\d+$/i.test(out.gene) ? 'C' + out.gene.slice(1).toLowerCase() : out.gene.toUpperCase();
			}
		}
		var sign = !out.variant && !out.found && /^\s*([+\u2212-])\s*$/.exec(before + rest);		// "BRCA2+"
		if (sign) { out.found = sign[1] === '+' ? 'yes' : 'no'; before = rest = ''; }
		var left = (before + ' ' + rest).replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/(^|\s)(?:g[eè]nes?|variants?|variations?|mutations?|r[ée]sultats?|du|de la|de|the|of|in|:|,|;|=|-|\/|\.|\()(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:.()]+|[\s,;:.(]+$/g, '');
		// "BRCA2 délétion des exons 3 à 5": the words are the variant
		if (!out.variant && out.gene && /exons?|d[ée]l[ée]tion|duplication|insertion|inversion|r[ée]arrangement|(?:^|\s)(?:del|dup|ins|inv)|rs\d+/i.test(left)) { out.variant = left; left = ''; }
		if (left) out.note = left;
		if (!out.gene && gene) out.gene = gene;
		if (!out.gene) delete out.gene;
		return out.variant || out.gene ? out : null;
	}
	// A result typed or pasted, one or several ("… ; …", "… et …"): [{gene, variant, acmg, hom, found, note}]
	function parse(text) {
		var parts = [], s = str(text);
		(/\[/.test(s) ? [s] : s.split(/\s*[;\n\r]\s*|\s+(?:et|and)\s+/i)).forEach(function (x) {
			if (!x.trim()) return;
			var alone = parseOne(x), starts = alone && alone.gene && alone.found && !alone.note;
			// "c.1234dup ; p.(Leu412ProfsTer9) ; classe 5": the rest of the one before
			if (parts.length && !/(^|[^A-Za-z0-9])[cgmnr]\.\s?[\d*(?[-]/i.test(x) && !starts) parts[parts.length - 1] += ' ' + x; else parts.push(x);
		});
		var out = [], gene;
		parts.forEach(function (x) { var o = parseOne(x, gene); if (o) { gene = o.gene || gene; out.push(o); } });
		return out;
	}
	// A result written for a person: r as parse() gives it, with `type`, `method`, `panel`, `year` when they are known.
	// Someone else has the variant: it was looked for, the test is targeted. -> {key, n, others (whose class followed)}, null without a gene
	function record(ds, name, r) {
		var p = person(ds, name), known = null, key = r.key || keyOf(r.gene);
		if (!p) return null;
		(ds || []).forEach(function (q) {
			if (q === p || !r.variant) return;
			entries(q).forEach(function (x) { if ((!key || x.key === key) && sameVariant(x.t.variant, r.variant) && (!known || (!known.acmg && classOf(x.t)))) known = {key: x.key, gene: q[x.key].gene, acmg: classOf(x.t)}; });
		});
		if (!key) key = known && known.key;
		if (!key) return null;
		var was = p[key], all = entriesOf(was).map(function (t) { return Object.assign({}, t); }), found = r.found || (r.variant && r.type !== 'T' ? 'yes' : '');
		var symbol = (was && was.gene) || (known && known.gene) || (/-/.test(r.gene || '') ? r.gene : '');
		var t = all.filter(function (x) { return r.variant && sameVariant(x.variant, r.variant); })[0] ||
		        all.filter(function (x) { return !x.variant && (!r.variant || (x.result === '-' && !x.repeats) || foundIn(x) === found); })[0];
		if (!t) { t = {type: '-', result: '-'}; all.push(t); }
		if (r.variant && (!t.variant || r.variant.length > t.variant.length)) t.variant = r.variant;
		t.type = r.type || (/^[ST]$/.test(t.type) && (t.result !== '-' || t.pending) ? t.type : known ? 'T' : 'S');
		['method', 'panel', 'year', 'note'].forEach(function (k) { if (r[k]) t[k] = r[k]; });
		if (r.acmg || (known && known.acmg)) t.acmg = r.acmg || known.acmg;
		if (found) setFound(t, found);
		if (r.hom && carries(t)) t.hom = true;
		if (!r.variant && r.acmg && !r.found) setFound(t, 'yes');		// "BRCA2 VUS"
		if (result(t) === '-' && !t.repeats) t.pending = true;		// no answer said: awaited
		clean(t);
		p[key] = Object.assign({}, all[0]);
		delete p[key].more;
		if (all.length > 1) p[key].more = all.slice(1);
		if (symbol) p[key].gene = symbol;
		var others = r.acmg && t.variant ? setClass(ds, key, t.variant, r.acmg, name) : [];
		settle(p, key);
		var n = entriesOf(p[key]).map(function (x) { return x.variant || ''; }).indexOf(t.variant || '');
		return {key: key, n: Math.max(0, n), others: others};
	}
	// A result written in words in an analysis that names a variant and its gene ("Panel, positif, NM_000059.4(BRCA2):c.1234dup"):
	// what it says, else null. Not a microarray nor a karyotype, nor an analysis where nothing was found
	function variantIn(a) {
		if (!a || !a.note || a.result === 'N' || /^(?:cma|karyotype|methylation)$/.test(a.method)) return null;
		var said = parse(a.note);
		return said.length && said.every(function (r) { return r.variant && r.gene && keyOf(r.gene); }) ? said : null;
	}
	// ... put with its gene. typed: the result was just written, the analysis is no longer awaited. -> true when done
	function fileAnalysis(ds, name, n, typed) {
		var p = person(ds, name), a = p && analyses(p)[n], said = variantIn(a);
		if (!said) return false;
		p.genetic_analyses = analyses(p).filter(function (x, k) { return k !== n; });
		if (!p.genetic_analyses.length) delete p.genetic_analyses;
		said.forEach(function (r) {
			var x = {gene: r.gene, variant: r.variant, acmg: r.acmg || (a.result === 'V' ? 3 : undefined), hom: r.hom, note: r.note, year: a.year, found: r.found || (a.pending && !typed ? 'W' : 'yes')};
			// a panel, an exome read the whole gene; "Autre" does not say it, unless the variant is already known in the family
			if (a.method === 'panel_nancy') { x.type = 'S'; x.method = 'panel'; x.panel = L().gt_panel_nancy || 'oncogénétique Nancy'; }
			else if (METHODS.indexOf(a.method) >= 0 && a.method !== 'other') { x.type = 'S'; x.method = a.method; x.panel = a.panel; }
			else if (!familyVariants(ds, keyOf(r.gene), name).some(function (v) { return sameVariant(v.variant, r.variant); })) x.type = '-';
			record(ds, name, x);
		});
		return true;
	}
	// how many of them in the family; all put with their gene, those that read the whole gene first
	function toFile(ds) { return (ds || []).reduce(function (n, p) { return n + analyses(p).filter(variantIn).length; }, 0); }
	function fileAll(ds) {
		var done = 0;
		[function (a) { return a.method !== 'other'; }, function () { return true; }].forEach(function (which) {
			(ds || []).forEach(function (p) {
				for (var n = analyses(p).length - 1; n >= 0; n--) if (which(analyses(p)[n]) && fileAnalysis(ds, p.name, n)) done++;
			});
		});
		return done;
	}

	// ---------- CanRisk and BOADICEA ----------
	// What the file can say: {type, result} (S or T, P or N), else null: not tested. CanRisk has no code for a VUS, and
	// takes a negative test as "no potentially pathogenic VUS" (Easton et al., 2026): a VUS is not written as negative.
	// Nor is the search for a VUS or a benign variant of the family: it says nothing of the rest of the gene.
	function canrisk(t) {
		if (!isTest(t) || !/^[ST]$/.test(t.type) || !/^[PN]$/.test(t.result)) return null;
		if (t.type === 'T' && t.result === 'N' && classOf(t) !== null && classOf(t) < 4) return null;
		// one variant of the family is absent, the answer for another one is awaited
		if (t.type === 'T' && t.result === 'N' && entriesOf(t).some(function (x) { return x.result === '-'; })) return null;
		return {type: t.type, result: t.result, hom: !!t.hom};
	}
	// said after the file is saved: ["Marie : BRCA2 VUS"]
	function notForCanrisk(people, genes) {
		var out = [];
		people.forEach(function (p) {
			var left = list(p).filter(function (x) {
				return genes.indexOf(x.key.replace(/_gene_test$/, '')) >= 0 && (x.result === 'V' || (/^[ST]$/.test(x.type) && x.result === 'N' && !canrisk(x.t)));
			}).map(function (x) { return x.gene + ' ' + (x.result === 'V' ? 'VUS' : L().gt_targeted_vus || 'VUS −'); });
			if (left.length) out.push((p.display_name || p.name) + ' : ' + left.join(', '));
		});
		return out;
	}

	// ---------- words ----------
	function word(prefix, k) { return L()[prefix + k] || k; }
	function repeatsText(t) { return t.repeats ? ' ' + t.repeats : ''; }
	// under the symbol: "BRCA2+", "PALB2 VUS", "HTT+ 17/42", "ATM en cours"; the negative ones counted from three.
	// variants: those of the legend (legendVariants), when it is shown. A gene that has several there: "CFTR+ (1)", "CFTR+ (1, 2)",
	// "CFTR\u2212 (2)" (a targeted test, the other one was not looked for), "CFTR (2) en cours"
	function labels(p, variants) {
		var which = function (x, results, targeted) {
			var n = (variants || []).filter(function (v) {
				return v.n && v.key === x.key && entriesOf(x.t).some(function (t) { return results.indexOf(result(t)) >= 0 && (!targeted || t.type === 'T') && sameVariant(t.variant, v.variant); });
			}).map(function (v) { return v.n; });
			return n.length ? ' (' + n.join(', ') + ')' : '';
		};
		var pos = [], vus = [], neg = [], wait = [];
		list(p).forEach(function (x) {
			var n = x.gene, r = repeatsText(x.t);
			var also = entriesOf(x.t).slice(1).map(result);			// the other variants of the gene: what they add
			if (x.result === 'P') pos.push(n + '+' + which(x, 'P') + r + (x.t.hom ? ' ' + (L().gt_hom_short || 'hom') : ''));
			else if (x.result === 'V') vus.push(n + ' VUS' + which(x, 'V') + r);
			else if (x.result === 'N') neg.push(n + '\u2212' + which(x, 'N', true) + r);
			if (x.result === 'P' && also.indexOf('V') >= 0) vus.push(n + ' VUS' + which(x, 'V'));
			if (x.result === 'W' || also.indexOf('W') >= 0) wait.push(n + which(x, 'W'));
			else if (/^[PVN]$/.test(x.result)) return;
			else if (r) pos.push(n + r);
		});
		analyses(p).forEach(function (a) {
			var n = word('gt_short_', a.method || 'other'), r = result(a);
			if (r === 'P') pos.push(n + '+'); else if (r === 'V') vus.push(n + ' VUS'); else if (r === 'N') neg.push(n + '\u2212'); else if (r === 'W') wait.push(n);
		});
		if (vus.length > 2) vus = [vus.length + ' VUS'];
		if (neg.length > 2) neg = [(L().gene_panel_neg || 'Panel \u2212, {n} genes').replace('{n}', neg.length)];
		wait = wait.length > 2 ? [(L().gt_wait_n || '{n} tests en cours').replace('{n}', wait.length)] : wait.map(function (n) { return n + ' ' + (L().gt_wait || 'en cours'); });
		return pos.concat(vus, neg, wait);
	}
	function label(p) { var all = labels(p); return all.length ? all.join(', ') : undefined; }
	// the result in words: of a variant looked for, "présente", "absente"; of a whole gene, "positif", "négatif"
	function resultText(t) {
		if (t.type !== 'T' || !t.variant || result(t) === 'W' || result(t) === '-') return result(t) === '-' ? '' : word('ed_gene_result_', result(t));
		return word('gt_found_', foundIn(t)) + (t.result === 'V' ? ' (VUS)' : '');
	}
	// of an analysis: a microarray, a karyotype are normal or not; a panel, an exome find something or not ("RAS")
	function analysisWords(method) { return /^(?:cma|karyotype|methylation)$/.test(method) ? 'gt_analysis_' : 'gt_search_'; }
	// "Panel (sein-ovaire, Nancy)"
	function methodText(t) { return word('gt_method_', t.method || 'other') + (t.method === 'panel' && t.panel ? ' (' + t.panel + ')' : ''); }
	// the panels already named in the family, offered for the next one
	function panels(ds) {
		var seen = {};
		(ds || []).forEach(function (p) {
			entries(p).map(function (x) { return x.t; }).concat(analyses(p)).forEach(function (t) { if (t.method === 'panel' && t.panel) seen[t.panel] = true; });
		});
		return Object.keys(seen).sort();
	}
	// the details of a test on one line: "c.68_69del · classe 5 · Panel · 2024"
	function details(t, withResult) {
		var c = classOf(t), out = [];
		if (withResult && result(t) !== '-') out.push(resultText(t));
		if (t.variant) out.push(plainVariant(t.variant));
		if (c) out.push((L().gt_class || 'classe {n}').replace('{n}', c));
		if (t.repeats) out.push((L().gt_repeats || '{n} répétitions').replace('{n}', t.repeats));
		if (t.method) out.push(methodText(t));
		if (t.year) out.push(t.year);
		if (t.hom) out.push(L().gt_hom || 'homozygote');
		if (t.note) out.push(t.note);
		return out.join(' · ');
	}
	// in the clinical history, after the gene: "c.68_69del, classe 5", and the other variants that the person carries
	function inStory(t) {
		return entriesOf(t).filter(function (x, n) { return !n || (x.variant && carries(x)); }).map(function (x, n) {
			return [oneInStory(x), n && x.result === 'V' ? 'VUS' : ''].filter(Boolean).join(', ');
		}).filter(Boolean).join(' ; ');
	}
	function oneInStory(t) {
		var c = classOf(t);
		return [plainVariant(t.variant), t.hom ? L().gt_hom || 'homozygote' : '', c && c !== 3 ? (L().gt_class || 'classe {n}').replace('{n}', c) : '', t.repeats ? (L().gt_repeats || '{n} répétitions').replace('{n}', t.repeats) : ''].filter(Boolean).join(', ');
	}

	// ---------- who carries what ----------
	// Each variant of the family: {key, gene, variant, acmg, carriers: [names], without: [names], origin}. The people tested
	// without a variant being named count when the family has a single one for the gene.
	// origin, for a carrier whose two parents were tested for it: {name: 'father' / 'mother' / 'both' / 'none'}
	function segregation(ds) {
		var by = {}, order = [], people = (ds || []).filter(function (p) { return p && !p.hidden; });
		people.forEach(function (p) {
			entries(p).forEach(function (x) {
				if (!x.t.variant || !carries(x.t)) return;
				var id = x.key + '|' + variantKey(x.t.variant);
				if (!by[id]) { by[id] = {key: x.key, gene: x.gene, variant: x.t.variant, acmg: null, carriers: [], without: [], origin: {}}; order.push(id); }
				by[id].acmg = by[id].acmg || classOf(x.t);
				by[id].carriers.push(p.name);
			});
		});
		var out = order.map(function (id) { return by[id]; });
		out.forEach(function (v) {
			var alone = out.filter(function (w) { return w.key === v.key; }).length === 1;
			people.forEach(function (p) {
				var t = testOf(p, v.key);
				if (!isTest(t) || v.carriers.indexOf(p.name) >= 0) return;
				if (entriesOf(t).some(function (x) { return /^[PNV]$/.test(x.result) && (x.variant ? sameVariant(x.variant, v.variant) || x.type === 'S' : x.result === 'N' && (x.type === 'S' || alone)); })) v.without.push(p.name);
				else if (!t.variant && t.result === 'P' && alone && v.acmg !== 3) v.carriers.push(p.name);		// "BRCA2+", the variant not typed
			});
			var at = {};
			people.forEach(function (p) { at[p.name] = p; });
			v.carriers.forEach(function (n) {
				var p = at[n], f = !p.noparents && at[p.father], m = !p.noparents && at[p.mother];
				if (!f || !m) return;
				var has = function (q) { return v.carriers.indexOf(q.name) >= 0 ? 1 : v.without.indexOf(q.name) >= 0 ? 0 : null; }, a = has(f), b = has(m);
				if (a === null || b === null) return;
				v.origin[n] = a && b ? 'both' : a ? 'father' : b ? 'mother' : 'none';
			});
		});
		return out;
	}
	// every test of the family, those awaited first: [{name, key or at (of an analysis), gene, result, t}]
	function all(ds) {
		var out = [];
		(ds || []).forEach(function (p) {
			if (!p || p.hidden) return;
			entries(p).forEach(function (x) { out.push({name: p.name, key: x.key, gene: x.gene, result: x.result, t: x.t}); });
			analyses(p).forEach(function (a, n) { out.push({name: p.name, at: n, gene: methodText(a), result: result(a), t: a}); });
		});
		var rank = {W: 0, V: 1, P: 2, '-': 3, N: 4};
		return out.map(function (x, n) { return [rank[x.result], n, x]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
	}

	// ---------- Phenopacket ----------
	// the variants of a person as interpretations (js/phenotype-core.js). The contribution to the disease stays unknown:
	// GeneTree has the class of the laboratory, not a causal diagnosis.
	var ACMG = {1: 'BENIGN', 2: 'LIKELY_BENIGN', 3: 'UNCERTAIN_SIGNIFICANCE', 4: 'LIKELY_PATHOGENIC', 5: 'PATHOGENIC'};
	var ZYGOSITY = {het: ['GENO:0000135', 'heterozygous'], hom: ['GENO:0000136', 'homozygous'], compound_het: ['GENO:0000402', 'compound heterozygous']};
	function genomic(p, id) {
		var found = entries(p).filter(function (x) { return carries(x.t); });
		return found.map(function (x, n) {
			var t = x.t, hgvs = /(?:^|\s)((?:[A-Z]{2}_[\d.]+(?:\([^)]*\))?:)?([cgmnp])\.[^\s,;]+)/.exec(str(t.variant));
			var d = {
				id: 'variant-' + id + '-' + (n + 1),
				label: x.gene + (t.variant ? ' ' + t.variant : '') + (t.repeats ? ' ' + t.repeats + ' repeats' : ''),
				geneContext: {valueId: 'hgnc.symbol:' + x.gene, symbol: x.gene},
				moleculeContext: hgvs ? {c: 'transcript', n: 'transcript', p: 'protein'}[hgvs[2]] || 'genomic' : 'unspecified_molecule_context'
			};
			if (hgvs) d.expressions = [{syntax: 'hgvs.' + hgvs[2], value: hgvs[1]}];
			var z = t.hom ? ZYGOSITY.hom : found.length === 1 ? ZYGOSITY[p.copy_number] : null;
			if (z) d.allelicState = {id: z[0], label: z[1]};
			return {subjectOrBiosampleId: id, interpretationStatus: 'UNKNOWN_STATUS',
				variantInterpretation: {acmgPathogenicityClassification: ACMG[classOf(t)] || (t.result === 'V' ? ACMG[3] : 'NOT_PROVIDED'), variationDescriptor: d}};
		});
	}

	// ---------- in the page: the button above the drawing and its list ----------
	function diseasesOf(p) {
		return typeof storyDiseases !== 'function' ? '' : storyDiseases(p).map(function (k) {
			var name = cleanDiseaseText(k.replace(/_diagnosis_age$/, '')), age = str(p[k]).trim();
			return name + (age ? ' ' + age : '');
		}).join(', ');
	}
	// The list moved by its title, where it covers the family: kept while the page is open, a double-click puts it back. It stays
	// in the drawing; lower down it is shorter and scrolls, down to its title alone.
	var placed = null;
	function place(panel) {
		if (!panel.is(':visible')) return;
		if (!placed) { panel.css({left: '', right: '', top: '', maxHeight: ''}); return; }
		var area = panel.parent(), head = panel.find('.gt-checks-head').outerHeight() + 2;
		var top = Math.max(0, Math.min(placed.y, area.innerHeight() - head));
		panel.css({left: Math.max(0, Math.min(placed.x, area.innerWidth() - panel.outerWidth())), right: 'auto', top: top,
			maxHeight: Math.min(window.innerHeight * .7, area.innerHeight() - top)});
	}
	function movable(panel) {
		var from = null;
		panel.on('pointerdown', '.gt-checks-head', function (e) {
			if (e.button || $(e.target).closest('button').length) return;
			var at = panel.position();
			from = {x: e.clientX - at.left, y: e.clientY - at.top, cx: e.clientX, cy: e.clientY, moved: false};
			this.setPointerCapture(e.originalEvent.pointerId);
		}).on('pointermove', '.gt-checks-head', function (e) {
			if (!from) return;
			if (!from.moved && Math.abs(e.clientX - from.cx) < 4 && Math.abs(e.clientY - from.cy) < 4) return;	// a click that shakes
			from.moved = true;
			placed = {x: e.clientX - from.x, y: e.clientY - from.y};
			place(panel);
		}).on('pointerup pointercancel', '.gt-checks-head', function () {
			if (from && from.moved) { var at = panel.position(); placed = {x: at.left, y: at.top}; }
			from = null;
		}).on('dblclick', '.gt-checks-head', function (e) {
			if ($(e.target).closest('button').length) return;
			placed = null;
			place(panel);
		});
		// the record of a person opened beside the drawing, the window made smaller
		if (window.ResizeObserver) new ResizeObserver(function () { place(panel); }).observe(panel.parent()[0]);
	}
	function show(opts) {
		if (typeof $ === 'undefined' || !opts || opts.preview || opts.measure_only) return;
		var bar = $('#' + (opts.btn_target || 'pedigree_history'));
		if (!bar.length || !document.getElementById('dataTable')) return;		// the tool only
		var T = L(), ds = opts.dataset || [], rows = all(ds), wait = rows.filter(function (r) { return r.result === 'W'; }).length, at = {};
		ds.forEach(function (p) { at[p.name] = p; });
		var nameOf = function (n) { return (!opts.hide_names && at[n] && at[n].display_name) || n; };		// "Hide all the names": the Id.
		var btn = bar.find('.gt-tests-btn');
		if (!btn.length) {
			btn = $('<button type="button" class="gt-tests-btn"><i class="fa fa-flask" aria-hidden="true"></i> <span></span></button>')
				.appendTo(bar).on('click', function (e) { e.stopPropagation(); $('#gtChecksPanel').hide(); place($('#gtTestsPanel').toggle()); });
		}
		btn.toggle(rows.length > 0).toggleClass('gt-tests-wait', wait > 0).attr('title', T.gt_title)
			.find('span').text(T.gt_button + (wait ? ' (' + T.gt_wait_count.replace('{n}', wait) + ')' : ''));
		var panel = $('#gtTestsPanel');
		if (!panel.length) {
			panel = $('<div id="gtTestsPanel" class="gt-checks-panel gt-tests-panel" role="dialog" style="display:none"></div>');
			$('#' + opts.targetDiv).before(panel);
			movable(panel);
		}
		var open = panel.is(':visible'), scroll = panel.scrollTop();
		panel.empty().attr('aria-label', T.gt_title);
		var head = $('<div class="gt-checks-head"></div>').attr('title', T.gt_move).append($('<span></span>').text(T.gt_title)).appendTo(panel);
		$('<button type="button" class="gt-icon-btn"><i class="fa fa-times" aria-hidden="true"></i></button>').attr({title: T.nm_close, 'aria-label': T.nm_close})
			.appendTo(head).on('click', function () { panel.hide(); });
		var link = function (n) {
			return $('<button type="button" class="gt-tests-person"></button>').text(nameOf(n)).on('click', function () {
				if (!root.gtNodes || !gtNodes.current) return;
				var d = gtNodes.current.people().filter(function (x) { return x.data && String(x.data.name) === String(n); })[0];
				if (d) { panel.hide(); gtNodes.current.open(d); }
			});
		};
		var table = $('<table></table>').append($('<thead></thead>').append($('<tr></tr>').append(['gt_person', 'gt_test', 'ed_gene_result', 'gt_details'].map(function (k) { return $('<th scope="col"></th>').text(T[k]); }))));
		var body = $('<tbody></tbody>').appendTo(table);
		rows.forEach(function (r) {
			var kind = r.t.type === 'S' || r.t.type === 'T' ? T['gt_type_' + r.t.type] : '';
			$('<tr></tr>').attr('data-result', r.result).append($('<td></td>').append(link(r.name)), $('<td></td>').text(r.gene + (kind ? ' (' + kind + ')' : '')),
				$('<td class="gt-tests-result"></td>').text(r.result === '-' ? '?' : r.at === undefined ? resultText(r.t) : word(analysisWords(r.t.method), r.result)),
				$('<td></td>').text([r.at === undefined ? details(r.t) : r.t.note, r.at === undefined ? '' : r.t.year].filter(Boolean).join(' · '))).appendTo(body);
		});
		panel.append(table);
		// results of a family saved before, written in the words of an analysis
		var words_ = toFile(ds);
		if (words_) $('<p class="gt-tests-file"></p>').text((words_ > 1 ? T.gt_file_n : T.gt_file_1).replace('{n}', words_) + ' ').append($('<button type="button" class="nm-btn"></button>').text(T.gt_file).on('click', function () {
			change(function (now) { return fileAll(now); });
		})).appendTo(panel);
		// one change of the family, one Undo step; the form follows when it is open
		function change(fn) {
			var now = ptree.copy_dataset(gtHistory.current(opts));
			if (!fn(now)) return;
			opts.dataset = now;
			ptree.rebuild(opts);
			if ($('#id_name').length && $('#person_details').is(':visible')) gtNodes.refreshEditor(opts, $('#id_name').val());
		}
		var variants = segregation(ds);
		if (variants.length) $('<div class="nm-section"></div>').text(T.gt_variants).appendTo(panel);
		variants.forEach(function (v) {
			var box = $('<div class="gt-tests-variant"></div>').appendTo(panel);
			var pick = $('<select class="nm-input"></select>').attr('aria-label', T.gt_acmg + ' : ' + v.gene + ' ' + v.variant).append($('<option value=""></option>').text(T.gt_acmg_));
			[5, 4, 3, 2, 1].forEach(function (c) { pick.append($('<option></option>').val(c).text(T['gt_acmg_' + c])); });
			pick.val(v.acmg || '').on('change', function () {		// reclassified: everyone tested for it follows, in one Undo step
				var c = this.value;
				change(function (now) { return setClass(now, v.key, v.variant, c).length; });
			});
			$('<div class="gt-tests-variant-head"></div>').append($('<b></b>').text(v.gene + ' ' + shortVariant(v.variant)).attr('title', v.gene + ' ' + v.variant), pick).appendTo(box);
			var typed = entries(at[v.carriers[0]]).filter(function (x) { return x.key === v.key && sameVariant(x.t.variant, v.variant); })[0];
			var site = toolboxUrl(v.gene, {variant: v.variant, acmg: v.acmg, note: typed && typed.t.note});
			if (site) $('<a class="gt-toolbox" target="_blank" rel="noopener noreferrer"></a>').attr({href: site, title: T.gt_toolbox_hint}).text(T.gt_toolbox + ' ')
				.append('<i class="fa fa-external-link" aria-hidden="true"></i>').appendTo(box);
			if (root.gtSegregation) $('<button type="button" class="gt-toolbox gt-tests-seg"></button>').text(T.gt_segregation).on('click', function () { gtSegregation.open(gtHistory.current(opts), opts, v); }).appendTo(box);
			[['carriers', T.gt_carriers], ['without', T.gt_without]].forEach(function (g) {
				if (!v[g[0]].length) return;
				var line = $('<div></div>').append($('<span class="gt-tests-group"></span>').text(g[1])).appendTo(box);
				v[g[0]].forEach(function (n, k) {
					var said = [diseasesOf(at[n]) || T.gt_no_disease, v.origin[n] ? T['gt_origin_' + v.origin[n]] : ''].filter(Boolean).join(' ; ');
					line.append(k ? ', ' : ' ', link(n), document.createTextNode(' (' + said + ')'));
				});
			});
			// someone else tested for it: who, then the answer
			var rest = ds.filter(function (p) { return !p.hidden && !p.no_children && toLookFor(ds, p.name).some(function (w) { return w.key === v.key && sameVariant(w.variant, v.variant); }); });
			if (!rest.length) return;
			var who = $('<select class="nm-input"></select>').attr('aria-label', T.gt_tell + ' : ' + v.gene + ' ' + v.variant).append($('<option value=""></option>').text(T.gt_tell));
			rest.forEach(function (p) { who.append($('<option></option>').val(p.name).text(nameOf(p.name) === String(p.name) ? T.gt_id.replace('{n}', p.name) : nameOf(p.name))); });
			var tell = $('<div class="gt-tests-tell"></div>').append(who).appendTo(box);
			['yes', 'no', 'W'].forEach(function (k) {
				$('<button type="button" class="nm-btn"></button>').attr('data-found', k).prop('disabled', true).text(T['gt_found_' + k]).appendTo(tell).on('click', function () {
					var n = who.val();
					if (n) change(function (now) { return record(now, n, {key: v.key, variant: v.variant, type: 'T', found: k}); });
				});
			});
			who.on('change', function () { tell.find('button').prop('disabled', !who.val()); });
		});
		$('<p class="gt-checks-hint"></p>').text(T.gt_hint).appendTo(panel);
		panel.toggle(open && rows.length > 0);
		place(panel);
		panel.scrollTop(scroll);
	}

	return {
		METHODS: METHODS, ANALYSES: ANALYSES, CANCER_GENES: CANCER_GENES,
		geneOf: geneOf, isTest: isTest, filled: filled, result: result, classOf: classOf, carries: carries, list: list, analyses: analyses, testOf: testOf, byPanel: byPanel,
		sameVariant: sameVariant, familyVariant: familyVariant, set: set, setClass: setClass, setAnalysis: setAnalysis, add: add,
		canrisk: canrisk, notForCanrisk: notForCanrisk, labels: labels, label: label, details: details, panels: panels, inStory: inStory,
		entries: entries, familyVariants: familyVariants, legendVariants: legendVariants, toLookFor: toLookFor, shortVariant: shortVariant, plainVariant: plainVariant, foundIn: foundIn, resultText: resultText,
		analysisWords: analysisWords, remove: remove, keyOf: keyOf, parse: parse, record: record, variantIn: variantIn, fileAnalysis: fileAnalysis, toFile: toFile, fileAll: fileAll,
		toolboxUrl: toolboxUrl, segregation: segregation, all: all, genomic: genomic, show: show
	};
});
