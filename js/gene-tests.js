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
//    hom: true}            a homozygous carrier (HOXB13 of a CanRisk file)
// The tests that are not of one gene are a list, "genetic_analyses": [{method, panel, year, result, pending, note}].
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
	var METHODS = ['sanger', 'panel', 'exome', 'genome', 'mlpa', 'repeats', 'rna', 'other'];		// of a gene
	var ANALYSES = ['cma', 'karyotype', 'panel', 'exome', 'genome', 'methylation', 'other'];	// not of one gene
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

	// the tests of a person: [{key, gene, type, result ('W': awaited), t}]
	function list(p) {
		return Object.keys(p || {}).filter(function (k) { return KEY.test(k) && filled(p[k]); }).map(function (k) {
			return {key: k, gene: geneOf(k, p[k]), type: p[k].type || '-', result: result(p[k]), t: p[k]};
		});
	}
	function analyses(p) {
		return p && Array.isArray(p.genetic_analyses) ? p.genetic_analyses.filter(function (a) { return a && typeof a === 'object'; }) : [];
	}

	// the same variant written in two ways: "NM_007294.4:c.68_69delAG p.(Glu23fs)" and "c.68_69del"
	function variantKey(v) {
		var s = str(v).replace(/\s+/g, ' ').trim();
		var c = /(?:^|[^a-z])([cgmn]\.[^\s,;()]+)/i.exec(s);
		s = c ? c[1] : s;
		return s.toLowerCase().replace(/\s+/g, '').replace(/(del|dup)[acgt]+$/, '$1');
	}
	function sameVariant(a, b) { return !!variantKey(a) && variantKey(a) === variantKey(b); }

	// the variant already found in someone of the family for this gene: {gene, variant, acmg}, else null
	function familyVariant(ds, key, exceptName) {
		var found = null;
		(ds || []).forEach(function (p) {
			var t = p[key];
			if (found || p.name === exceptName || !isTest(t) || !t.variant || !carries(t)) return;
			found = {gene: t.gene, variant: t.variant, acmg: classOf(t)};
		});
		return found;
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
			var t = p[key];
			if (p.name === exceptName || !isTest(t) || !sameVariant(t.variant, variant)) return;
			var was = JSON.stringify(t);
			followClass(t, c);
			if (JSON.stringify(t) !== was) changed.push(p.name);
		});
		return changed;
	}
	// One field of a test changed: 'type', 'result' ('W': awaited), 'variant', 'acmg', 'method', 'panel', 'year', 'repeats'.
	// The result and the class are kept in agreement. -> names of the relatives whose class followed
	function set(ds, name, key, field, value) {
		var p = (ds || []).filter(function (q) { return q.name === name; })[0];
		if (!p) return [];
		var t = p[key] = Object.assign({type: '-', result: '-'}, isTest(p[key]) ? p[key] : {}), others = [];
		value = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
		if (field === 'result') {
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
			if (k !== null && t.type !== 'T' && t.result === '-' && !t.pending) t.result = k >= 4 ? 'P' : 'V';
			followClass(t, k);
			if (t.variant) others = setClass(ds, key, t.variant, value, name);
		} else if (field === 'variant') {
			t.variant = value;
			var known = null;
			if (value) ds.forEach(function (q) { if (!known && q !== p && isTest(q[key]) && classOf(q[key]) && sameVariant(q[key].variant, value)) known = q[key]; });
			if (known) followClass(t, classOf(known));
		} else if (field === 'year') {
			t.year = isYear(value) ? value : '';
		} else t[field] = value;
		if (t.method !== 'panel') delete t.panel;
		clean(t);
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
	// A gene added to a person: the whole gene, or the variant of the family if one is known
	function add(ds, name, key, symbol) {
		var p = (ds || []).filter(function (q) { return q.name === name; })[0];
		if (!p || filled(p[key])) return;
		var known = familyVariant(ds, key, name), t = {type: known ? 'T' : 'S', result: '-'};
		if (known) { t.variant = known.variant; if (known.acmg) t.acmg = known.acmg; }
		var s = str(symbol).trim().toUpperCase();
		if (known && known.gene) t.gene = known.gene; else if (/^[A-Z0-9]+-[A-Z0-9-]+$/.test(s) && s.length <= 15) t.gene = s;		// HLA-B, NKX2-5
		p[key] = t;
	}

	// ---------- CanRisk and BOADICEA ----------
	// What the file can say: {type, result} (S or T, P or N), else null: not tested. CanRisk has no code for a VUS, and
	// takes a negative test as "no potentially pathogenic VUS" (Easton et al., 2026): a VUS is not written as negative.
	// Nor is the search for a VUS or a benign variant of the family: it says nothing of the rest of the gene.
	function canrisk(t) {
		if (!isTest(t) || !/^[ST]$/.test(t.type) || !/^[PN]$/.test(t.result)) return null;
		if (t.type === 'T' && t.result === 'N' && classOf(t) !== null && classOf(t) < 4) return null;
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
	// under the symbol: "BRCA2+", "PALB2 VUS", "HTT+ 17/42", "ATM en cours"; the negative ones counted from three
	function labels(p) {
		var pos = [], vus = [], neg = [], wait = [];
		list(p).forEach(function (x) {
			var n = x.gene, r = repeatsText(x.t);
			if (x.result === 'P') pos.push(n + '+' + r);
			else if (x.result === 'V') vus.push(n + ' VUS' + r);
			else if (x.result === 'N') neg.push(n + '\u2212' + r);
			else if (x.result === 'W') wait.push(n);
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
	// "Panel (sein-ovaire, Nancy)"
	function methodText(t) { return word('gt_method_', t.method || 'other') + (t.method === 'panel' && t.panel ? ' (' + t.panel + ')' : ''); }
	// the panels already named in the family, offered for the next one
	function panels(ds) {
		var seen = {};
		(ds || []).forEach(function (p) {
			list(p).map(function (x) { return x.t; }).concat(analyses(p)).forEach(function (t) { if (t.method === 'panel' && t.panel) seen[t.panel] = true; });
		});
		return Object.keys(seen).sort();
	}
	// the details of a test on one line: "c.68_69del · classe 5 · Panel · 2024"
	function details(t, withResult) {
		var c = classOf(t), out = [];
		if (withResult && result(t) !== '-') out.push(word('ed_gene_result_', result(t)));
		if (t.variant) out.push(t.variant);
		if (c) out.push((L().gt_class || 'classe {n}').replace('{n}', c));
		if (t.repeats) out.push((L().gt_repeats || '{n} répétitions').replace('{n}', t.repeats));
		if (t.method) out.push(methodText(t));
		if (t.year) out.push(t.year);
		return out.join(' · ');
	}
	// in the clinical history, after the gene: "c.68_69del, classe 5"
	function inStory(t) {
		var c = classOf(t);
		return [t.variant, c && c !== 3 ? (L().gt_class || 'classe {n}').replace('{n}', c) : '', t.repeats ? (L().gt_repeats || '{n} répétitions').replace('{n}', t.repeats) : ''].filter(Boolean).join(', ');
	}

	// ---------- who carries what ----------
	// Each variant of the family: {key, gene, variant, acmg, carriers: [names], without: [names], origin}. The people tested
	// without a variant being named count when the family has a single one for the gene.
	// origin, for a carrier whose two parents were tested for it: {name: 'father' / 'mother' / 'both' / 'none'}
	function segregation(ds) {
		var by = {}, order = [], people = (ds || []).filter(function (p) { return p && !p.hidden; });
		people.forEach(function (p) {
			list(p).forEach(function (x) {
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
				var t = p[v.key];
				if (!isTest(t) || v.carriers.indexOf(p.name) >= 0 || !/^[PNV]$/.test(t.result)) return;
				if (t.variant ? sameVariant(t.variant, v.variant) || (t.type === 'S' && t.result !== '-') : t.result === 'N' && (t.type === 'S' || alone)) v.without.push(p.name);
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
			list(p).forEach(function (x) { out.push({name: p.name, key: x.key, gene: x.gene, result: x.result, t: x.t}); });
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
		var found = list(p).filter(function (x) { return carries(x.t); });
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
				.appendTo(bar).on('click', function (e) { e.stopPropagation(); $('#gtChecksPanel').hide(); $('#gtTestsPanel').toggle(); });
		}
		btn.toggle(rows.length > 0).toggleClass('gt-tests-wait', wait > 0).attr('title', T.gt_title)
			.find('span').text(T.gt_button + (wait ? ' (' + T.gt_wait_count.replace('{n}', wait) + ')' : ''));
		var panel = $('#gtTestsPanel');
		if (!panel.length) {
			panel = $('<div id="gtTestsPanel" class="gt-checks-panel gt-tests-panel" role="dialog" style="display:none"></div>');
			$('#' + opts.targetDiv).before(panel);
		}
		var open = panel.is(':visible'), scroll = panel.scrollTop();
		panel.empty().attr('aria-label', T.gt_title);
		var head = $('<div class="gt-checks-head"></div>').append($('<span></span>').text(T.gt_title)).appendTo(panel);
		$('<button type="button" class="gt-icon-btn"><i class="fa fa-times" aria-hidden="true"></i></button>').attr({title: T.nm_close, 'aria-label': T.nm_close})
			.appendTo(head).on('click', function () { panel.hide(); });
		var person = function (n) {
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
			$('<tr></tr>').attr('data-result', r.result).append($('<td></td>').append(person(r.name)), $('<td></td>').text(r.gene + (kind ? ' (' + kind + ')' : '')),
				$('<td class="gt-tests-result"></td>').text(r.result === '-' ? '?' : word('ed_gene_result_', r.result)),
				$('<td></td>').text([r.at === undefined ? details(r.t) : r.t.note, r.at === undefined ? '' : r.t.year].filter(Boolean).join(' · '))).appendTo(body);
		});
		panel.append(table);
		var variants = segregation(ds);
		if (variants.length) $('<div class="nm-section"></div>').text(T.gt_variants).appendTo(panel);
		variants.forEach(function (v) {
			var box = $('<div class="gt-tests-variant"></div>').appendTo(panel);
			var pick = $('<select class="nm-input"></select>').attr('aria-label', T.gt_acmg + ' : ' + v.gene + ' ' + v.variant).append($('<option value=""></option>').text(T.gt_acmg_));
			[5, 4, 3, 2, 1].forEach(function (c) { pick.append($('<option></option>').val(c).text(T['gt_acmg_' + c])); });
			pick.val(v.acmg || '').on('change', function () {		// reclassified: everyone tested for it follows, in one Undo step
				var now = ptree.copy_dataset(gtHistory.current(opts));
				if (!setClass(now, v.key, v.variant, this.value).length) return;
				opts.dataset = now;
				ptree.rebuild(opts);
				if ($('#id_name').length && $('#person_details').is(':visible')) gtNodes.refreshEditor(opts, $('#id_name').val());
			});
			$('<div class="gt-tests-variant-head"></div>').append($('<b></b>').text(v.gene + ' ' + v.variant), pick).appendTo(box);
			[['carriers', T.gt_carriers], ['without', T.gt_without]].forEach(function (g) {
				if (!v[g[0]].length) return;
				var line = $('<div></div>').append($('<span class="gt-tests-group"></span>').text(g[1])).appendTo(box);
				v[g[0]].forEach(function (n, k) {
					var said = [diseasesOf(at[n]) || T.gt_no_disease, v.origin[n] ? T['gt_origin_' + v.origin[n]] : ''].filter(Boolean).join(' ; ');
					line.append(k ? ', ' : ' ', person(n), document.createTextNode(' (' + said + ')'));
				});
			});
		});
		$('<p class="gt-checks-hint"></p>').text(T.gt_hint).appendTo(panel);
		panel.toggle(open && rows.length > 0).scrollTop(scroll);
	}

	return {
		METHODS: METHODS, ANALYSES: ANALYSES, CANCER_GENES: CANCER_GENES,
		geneOf: geneOf, isTest: isTest, filled: filled, result: result, classOf: classOf, carries: carries, list: list, analyses: analyses,
		sameVariant: sameVariant, familyVariant: familyVariant, set: set, setClass: setClass, setAnalysis: setAnalysis, add: add,
		canrisk: canrisk, notForCanrisk: notForCanrisk, labels: labels, label: label, details: details, panels: panels, inStory: inStory,
		segregation: segregation, all: all, genomic: genomic, show: show
	};
});
