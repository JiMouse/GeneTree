// Editing a family on its list of people (GeneTree's tool.html, the pages of docs/): add parents, a partner,
// a brother or sister, children, twins; delete a person with the branch that would be left hanging.
//
// The list is the drawing's dataset
// (keys: name, sex, father, mother, mztwin, dztwin, proband...). Its "noparents" people may carry the
// parents of their partner, given to place them (FormatToDrawing): those are not real parents, and
// every function here reads them as none. The people it adds have only real parents: a person without parents is
// written top_level (the first generation) or noparents (married in), with no parents given.
//
//   family.realParents(ds, p)        [father, mother] names, or null
//   family.childrenOf(ds, name)      the real children
//   family.partnersOf(ds, name)      the names of his/her partners (a couple: a child in common)
//   family.relation(ds, from, to)    how they are related by blood: {up, down, side, full, double}, or null
//   family.addChild / addSibling / addParents / addPartner
//   family.deletePlan(ds, name)      {remove, extra, locked}: as the table deletes (js/hotTable.js)
//   family.remove(ds, names)         the dataset without them, twins checked
//   family.consanguineous(ds, a, b)  an ancestor in common
//   family.mergePlan(ds, a, b)       two people who are one (entered twice): {error} or {keep, remove, conflicts, children}
//   family.expandGroups(ds)         several people in one symbol ("3"): one entry for each, for the files
//   family.merge(ds, keep, remove, choices)  the dataset with one person: the other's details added
(function (root, factory) {
	var api = factory();
	if (typeof module === 'object' && module.exports) module.exports = api;
	if (root) root.family = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
	'use strict';

	function idx(ds, name) {
		for (var i = 0; i < ds.length; i++) if (ds[i].name === name) return i;
		return -1;
	}
	function get(ds, name) { var i = idx(ds, name); return i < 0 ? null : ds[i]; }
	// The Id. of someone new: the highest number of the family + 1, as in the table (newName, js/main.js), so that the
	// table keeps it as it is. A family whose Ids. are not numbers (tests, a file of another program) starts at 1.
	function makeId(ds) {
		var max = ds.reduce(function (m, p) { return /^\d+$/.test(String(p.name)) ? Math.max(m, Number(p.name)) : m; }, 0);
		return String(max + 1);
	}

	// [father, mother] when both are in the list and are real parents (not those of a partner)
	function realParents(ds, p) {
		if (!p || p.noparents || !p.father || !p.mother) return null;
		return get(ds, p.father) && get(ds, p.mother) ? [p.father, p.mother] : null;
	}
	function childrenOf(ds, name) {
		return ds.filter(function (c) {
			var pr = realParents(ds, c);
			return pr && (pr[0] === name || pr[1] === name);
		});
	}
	function partnersOf(ds, name) {
		var out = [];
		childrenOf(ds, name).forEach(function (c) {
			var other = (c.father === name ? c.mother : c.father);
			if (out.indexOf(other) < 0) out.push(other);
		});
		return out;
	}
	function siblingsOf(ds, p) {
		var pr = realParents(ds, p);
		if (!pr) return [];
		return ds.filter(function (q) {
			var qp = realParents(ds, q);
			return q !== p && qp && qp[0] === pr[0] && qp[1] === pr[1];
		});
	}
	function ancestors(ds, name) {
		var seen = {}, todo = [name];
		while (todo.length) {
			var n = todo.pop(), p = get(ds, n), pr = realParents(ds, p);
			if (!pr) continue;
			pr.forEach(function (a) { if (!seen[a]) { seen[a] = true; todo.push(a); } });
		}
		return seen;
	}
	function consanguineous(ds, a, b) {
		var A = ancestors(ds, a), B = ancestors(ds, b);
		return Object.keys(A).some(function (n) { return B[n]; });
	}

	// a new id of twins (1..9, A)
	function twinId(ds, type) {
		var ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'A'];
		ds.forEach(function (p) { if (p[type]) { var k = ids.indexOf(p[type]); if (k > -1) ids.splice(k, 1); } });
		return ids.length ? ids[0] : undefined;
	}
	function makeTwins(ds, p, q, type) {
		if (!p[type]) p[type] = twinId(ds, type);
		if (!p[type]) return false;
		q[type] = p[type];
		['yob', 'dbirth', 'yob_from_age'].forEach(function (k) { if (p[k]) q[k] = p[k]; });
		if (p.age && (p.status == 0 || !p.status)) q.age = p.age;
		return true;
	}
	// what twins share, from p to his/her twins: the sex of identical twins, the year of birth, the age while alive
	// (the ids of twins are those of a sibship: the table writes 1 for all of them, js/main.js)
	var TWINS = ['mztwin', 'dztwin', 'utwin'];		// identical, fraternal, zygosity unknown ("?" on the drawing, Bennett 2022)
	function twinKind(p) { return TWINS.filter(function (k) { return p && p[k]; })[0] || null; }
	function twinOf(p, q, type) {
		var same = function (k) { return (p.noparents ? '' : p[k] || '') === (q.noparents ? '' : q[k] || ''); };
		return q !== p && q.name !== p.name && !!q[type] && q[type] == p[type] && same('father') && same('mother');
	}
	function syncTwins(ds, p) {
		var type = twinKind(p);
		if (!type) return;
		ds.forEach(function (q) {
			if (!twinOf(p, q, type)) return;
			if (type === 'mztwin') q.sex = p.sex;
			if (p.yob) {
				var another = String(q.yob || '') !== String(p.yob);
				q.yob = p.yob;
				if (another && typeof diagnosisAgesAgain === 'function') Object.assign(q, diagnosisAgesAgain(q));
				if (p.yob_from_age) q.yob_from_age = p.yob_from_age; else delete q.yob_from_age;
				// the full date too, unless the other twin has one of that year (born on each side of midnight)
				if (p.dbirth && String(q.dbirth || '').slice(-4) !== String(p.dbirth).slice(-4)) q.dbirth = p.dbirth;
			}
			if (p.age && alive(p) && alive(q)) q.age = p.age;		// the age at death of a twin is his/her own
		});
	}
	function alive(p) { return p.status == 0 || !p.status; }
	// two brothers or sisters already in the family made twins ('mztwin', 'dztwin', 'utwin'), or no longer (null). Nothing known
	// is overwritten: why it cannot be done is returned ('sex': identical twins of two sexes; 'sexes': zygosity unknown, of two sexes, so dizygotic; 'yob': two years of birth)
	function linkTwins(ds, p, q, type) {
		if (!type) {
			TWINS.forEach(function (k) { delete q[k]; });
			checkTwins(ds);
			return null;
		}
		if (type === 'mztwin' && p.sex !== q.sex) return 'sex';
		if (type === 'utwin' && /^[MF]$/.test(p.sex) && /^[MF]$/.test(q.sex) && p.sex !== q.sex) return 'sexes';
		if (p.yob && q.yob && String(p.yob) !== String(q.yob)) return 'yob';
		TWINS.forEach(function (k) { if (k !== type) { delete p[k]; delete q[k]; } });
		if (!p[type] && q[type]) p[type] = q[type];
		if (!p.yob && q.yob) { p.yob = q.yob; if (q.yob_from_age) p.yob_from_age = q.yob_from_age; }
		if (!p.dbirth && q.dbirth && String(p.yob) === String(q.dbirth).slice(-4)) p.dbirth = q.dbirth;
		if (!p.age && q.age && alive(p) && alive(q)) p.age = q.age;
		if (!p[type]) p[type] = twinId(ds, type);
		if (!p[type]) return 'full';
		q[type] = p[type];
		syncTwins(ds, p);
		checkTwins(ds);
		return null;
	}
	// an ongoing pregnancy ("Grossesse"), not a loss: said so (ongoing true), whatever is known of the sex of the fetus, or someone of
	// unknown sex of whom nothing is said (ongoing false: a brother, a child... whose sex is not given)
	function isOngoing(p) { return !!p && (p.ongoing === true || (p.sex === 'U' && p.ongoing !== false)); }
	function isPregnancy(ds, p) {
		return isOngoing(p) && !p.no_children && !p.hidden && !!realParents(ds, p) &&
			!p.miscarriage && !p.termination && !p.stillbirth && !p.ectopic;
	}

	// Gender identity and sex assigned at birth (Bennett 2022, figure 1). `sex` stays the sex assigned at birth, read by CanRisk,
	// the parents and the list of cancers; the symbol, and the words of a letter, follow the gender identity ("gender_identity").
	// The sex whose symbol is drawn: a square for a trans man, a circle for a trans woman, a diamond for someone non-binary
	function shownSex(p) { return {TM: 'M', TF: 'F', NB: 'U', GNC: 'U'}[p && p.gender_identity] || (p && p.sex); }
	// the words for a person ("il", "Madame"): as the symbol, but those of `sex` for someone neither man nor woman, for whom French has none
	function saidSex(p) { return {TM: 'M', TF: 'F'}[p && p.gender_identity] || (p && p.sex); }
	// "AFAB", "AMAB" under the symbol; '' without a gender identity, or when both say the same (a trans man, sex M): to be corrected
	function assignedAtBirth(p) {
		if (!p || !/^(TM|TF|NB|GNC)$/.test(p.gender_identity || '') || sexClash(p)) return '';
		return {F: 'AFAB', M: 'AMAB'}[p.sex] || '';
	}
	function sexClash(p) { return !!p && (p.gender_identity === 'TM' && p.sex === 'M' || p.gender_identity === 'TF' && p.sex === 'F'); }

	// Two men or two women: a couple (Bennett 2022, figures 3 to 5). The tree holds the genetic parents, so what they have together is the
	// row that ties them ("SansEnfant", no bar drawn) or a child they adopted; a child by donation is of one of them and the donor
	function sameSex(ds, a, b) {
		var A = get(ds, a), B = get(ds, b);
		return !!A && !!B && a !== b && A.sex === B.sex && /^[MF]$/.test(A.sex);
	}

	// assisted reproduction ("donor_type"; Bennett 2022, figure 5): 'D' for a donor of eggs, sperm or an embryo, 'S' for a surrogate
	function artLetter(p) { return {egg: 'D', sperm: 'D', embryo: 'D', surrogate: 'S'}[p && p.donor_type] || ''; }

	// Several people in one symbol (Bennett 2022, figure 1), all alike: `count`, "3" or "n" when the number is not known.
	// 'n', a number from 2 to 99, or 1 (also for the index case, who is always one person)
	function groupSize(p) {
		var c = p && !isProband(p) && !p.no_children ? String(p.count === undefined || p.count === null ? '' : p.count).trim() : '';
		return /^n$/i.test(c) ? 'n' : /^[1-9]\d?$/.test(c) ? Number(c) : 1;
	}
	// someone who can stand for several: nobody who is named by another one of the family (a partner, a child, a twin), nor a consultand
	function canGroup(ds, p) {
		return !!p && !isProband(p) && !p.no_children && !p.hidden && !p.consultand && !p.index_case && !twinKind(p) && !p.donor_type &&
			!p.miscarriage && !p.termination && !p.stillbirth && !p.ectopic && !isPregnancy(ds, p) &&
			!ds.some(function (c) { return c.father === p.name || c.mother === p.name; });
	}
	// The family with one entry for each person, for the files of other programs and the clinical history. It works on the drawing's people
	// (name, display_name) and on the rows of the table (IndivID, Name). "n": o.many people (1 if not given). o.mark: `groupOf`
	// (the first one) and `groupSize` left on each, to tell them together. The list itself when nobody stands for several
	function expandGroups(ds, o) {
		o = o || {};
		if (!ds || !ds.some(function (p) { return groupSize(p) !== 1; })) return ds;
		var rows = ds.some(function (p) { return p.IndivID !== undefined; }), id = rows ? 'IndivID' : 'name', label = rows ? 'Name' : 'display_name', out = [];
		var next = ds.reduce(function (m, p) { return /^\d+$/.test(String(p[id])) ? Math.max(m, Number(p[id])) : m; }, 0);
		ds.forEach(function (p) {
			var size = groupSize(p), n = size === 'n' ? o.many || 1 : size;
			if (size === 1) { out.push(p); return; }
			for (var k = 0; k < n; k++) {
				var c = JSON.parse(JSON.stringify(p));
				delete c.count;
				if (k) { c[id] = String(++next); delete c.Position; delete c.Labels; }
				if (n > 1 && c[label]) c[label] += '-' + (k + 1);
				if (o.mark) { c.groupOf = p[id]; c.groupSize = size; }
				out.push(c);
			}
		});
		return out;
	}
	// one symbol made as many people (not "n"): the first keeps the name, the others come after with none
	function splitGroup(ds, name) {
		var p = get(ds, name), n = groupSize(p);
		if (n === 'n' || n < 2) return;
		delete p.count;
		for (var k = 1; k < n; k++) {
			var c = JSON.parse(JSON.stringify(p));
			c.name = makeId(ds);
			delete c.display_name; delete c.Position; delete c.Labels;
			ds.splice(idx(ds, name) + k, 0, c);
		}
	}

	// How a person is related to another one by blood: {up, down, side, full}: `up` generations from `from` to the common
	// ancestor, `down` from there; side 'pat' / 'mat'; full: both parents of the line in common. null: not by blood
	function relation(ds, from, to) {
		function above(name) {
			var out = {}, todo = [{name: name, up: 0, side: ''}];
			out[name] = todo[0];
			while (todo.length) {
				var n = todo.shift(), pr = realParents(ds, get(ds, n.name));
				if (pr) pr.forEach(function (a, i) {
					if (out[a]) return;
					out[a] = {name: a, up: n.up + 1, side: n.side || (i ? 'mat' : 'pat')};
					todo.push(out[a]);
				});
			}
			return out;
		}
		var A = above(from), B = above(to), best = null, shared = Object.keys(A).filter(function (n) { return B[n]; });
		shared.forEach(function (n) { if (!best || A[n].up + B[n].up < best.up + best.down) best = {up: A[n].up, down: B[n].up, side: A[n].side}; });
		// how many ancestors in common, that far: a couple (full), one of them (half), two couples (double first cousins)
		var common = best ? shared.filter(function (n) { return A[n].up === best.up && B[n].up === best.down; }).length : 0;
		if (best) { best.full = common > 1; best.double = common > 3; }
		return best;
	}

	// the index case: proband set and not false
	function isProband(p) { return !!p && p.proband !== undefined && p.proband !== false; }
	// the place of the index case in the list, undefined without one
	function probandIndex(ds) {
		for (var i = 0; i < ds.length; i++) if (isProband(ds[i])) return i;
		return undefined;
	}

	// a twin alone (the other deleted): no longer a twin
	function checkTwins(ds) {
		TWINS.forEach(function (type) {
			ds.forEach(function (p) {
				if (p[type] && !ds.some(function (q) { return twinOf(p, q, type); })) delete p[type];
			});
		});
	}

	// a person without parents of his/her own: the first generation (top_level) or married in (noparents)
	function founder(sex, like) {
		var p = {name: null, sex: sex};
		if (like && like.top_level) p.top_level = true; else p.noparents = true;
		return p;
	}

	// a brother or sister, next to the person (lhs: on the left); a twin with twin 'mztwin', 'dztwin' or 'utwin'
	function addSibling(ds, name, sex, lhs, twin) {
		var p = get(ds, name), pr = realParents(ds, p);
		var s = {name: makeId(ds), sex: sex};
		if (pr) { s.father = pr[0]; s.mother = pr[1]; }
		else if (p.top_level) s.top_level = true;
		else s.noparents = true;
		if (twin) makeTwins(ds, p, s, twin);
		var i = idx(ds, name);
		ds.splice(lhs ? Math.max(i, 0) : i + 1, 0, s);
		return s;
	}

	// n children (a twin: 'mztwin', 'dztwin' or 'utwin'), with the partner named (several unions), else the partner of the first
	// children, else a new partner. The couple is no longer one with no children (its "SansEnfant" row goes)
	function addChild(ds, name, sex, n, twin, withPartner) {
		var p = get(ds, name), kids = childrenOf(ds, name), partner, at;
		n = n || 1;
		if (withPartner) {
			var theirs = kids.filter(function (c) { return c.father === withPartner || c.mother === withPartner; });
			if (theirs.length) kids = theirs;
		}
		if (!kids.length) {
			var q = founder(p.sex === 'F' ? 'M' : 'F', p);
			q.name = makeId(ds);
			ds.splice(idx(ds, name) + 1, 0, q);
			partner = q.name;
			at = idx(ds, name) + 1;
		} else {
			partner = (kids[0].father === name ? kids[0].mother : kids[0].father);
			at = idx(ds, kids[0].name);
		}
		var id = twin ? twinId(ds, twin) : undefined, out = [];
		for (var k = 0; k < n; k++) {
			var c = {name: makeId(ds), sex: sex,
				mother: p.sex === 'F' ? name : partner, father: p.sex === 'F' ? partner : name};
			if (sameSex(ds, name, partner)) { c.mother = kids[0].mother; c.father = kids[0].father; c.adopted_in = true; }
			if (twin) c[twin] = id;
			ds.splice(at, 0, c);
			out.push(c);
		}
		for (var j = ds.length - 1; j >= 0; j--)
			if (ds[j].no_children && ds[j].father === out[0].father && ds[j].mother === out[0].mother) ds.splice(j, 1);
		return out;
	}
	// a couple with no children (Bennett: a barred line), the row that ties two partners: "SansEnfant" in the table
	function noChildren(ds, a, b) {
		var A = get(ds, a);
		return {name: makeId(ds), sex: 'U', no_children: true, mother: A.sex === 'F' ? a : b, father: A.sex === 'F' ? b : a};
	}

	// the row of a couple with no children: null when they have some, or are not a couple
	function noChildrenOf(ds, a, b) {
		var kids = ds.filter(function (c) { return !c.hidden && !c.noparents && (c.father === a && c.mother === b || c.father === b && c.mother === a); });
		return kids.length && kids.every(function (c) { return c.no_children; }) ? kids[0] : null;
	}

	// (the people added come after the person, as in the table: the index case stays on its first row)
	// a father and a mother for someone who has none (or only those of a partner)
	function addParents(ds, name) {
		var p = get(ds, name);
		if (realParents(ds, p)) return null;
		var mo = {name: makeId(ds), sex: 'F', top_level: true}, fa;		// the mother numbered first, as in the table
		ds.splice(idx(ds, name) + 1, 0, mo);
		fa = {name: makeId(ds), sex: 'M', top_level: true};
		ds.splice(idx(ds, name) + 1, 0, fa);
		p.father = fa.name;
		p.mother = mo.name;
		delete p.noparents;
		delete p.top_level;
		return [fa, mo];
	}

	// a partner, married in, and a son: a couple is drawn through a child; without: true,
	// a partner and no child
	function addPartner(ds, name, without, same) {
		var p = get(ds, name);
		if (same) without = true;		// a man for a man, a woman for a woman
		var q = founder((p.sex === 'F') === !same ? 'M' : 'F', p);
		q.name = makeId(ds);
		if (q.top_level) { delete q.top_level; q.noparents = true; }
		ds.splice(idx(ds, name) + 1, 0, q);
		var c = without ? noChildren(ds, name, q.name) : {name: makeId(ds), sex: 'M',
			mother: p.sex === 'F' ? name : q.name, father: p.sex === 'F' ? q.name : name};
		ds.splice(idx(ds, name) + 1, 0, c);
		return [q, c];
	}

	// the index case and all his/her ancestors: they cannot be deleted (the tree could no longer be drawn)
	function indexLine(ds) {
		var start = ds.filter(function (p) { return p.proband; })[0] || ds[0], keep = {};
		if (!start) return keep;
		keep[start.name] = true;
		Object.keys(ancestors(ds, start.name)).forEach(function (n) { keep[n] = true; });
		return keep;
	}
	// what deleting these people takes with them, as the table does (js/hotTable.js, beforeRemoveRow): their
	// descendants, then the partners without parents all of whose children go
	function deletePlan(ds, names) {
		names = [].concat(names);
		var line = indexLine(ds), locked = names.filter(function (n) { return line[n]; });
		if (locked.length) return {locked: locked, remove: [], extra: []};
		var remove = {};
		names.forEach(function (n) { remove[n] = true; });
		var queue = names.slice();
		while (queue.length) {
			childrenOf(ds, queue.shift()).forEach(function (c) {
				if (!remove[c.name] && !line[c.name]) { remove[c.name] = true; queue.push(c.name); }
			});
		}
		var more = true;
		while (more) {
			more = false;
			ds.forEach(function (p) {
				if (remove[p.name] || line[p.name] || realParents(ds, p)) return;
				var kids = childrenOf(ds, p.name);
				if (kids.length && kids.every(function (k) { return remove[k.name]; })) { remove[p.name] = true; more = true; }
			});
		}
		var all = ds.filter(function (p) { return remove[p.name]; }).map(function (p) { return p.name; });
		return {locked: [], remove: all, extra: all.filter(function (n) { return names.indexOf(n) < 0; })};
	}
	function remove(ds, names) {
		var gone = {};
		[].concat(names).forEach(function (n) { gone[n] = true; });
		var out = ds.filter(function (p) { return !gone[p.name]; });
		// a partner whose parents were those of someone deleted: no longer given them
		out.forEach(function (p) {
			if (p.noparents && ((p.father && gone[p.father]) || (p.mother && gone[p.mother]))) { delete p.father; delete p.mother; }
		});
		checkTwins(out);
		return out;
	}

	// ---------- merging two people who are one ----------
	// the keys that place a person, not details of him/her
	var PLACE = ['name', 'father', 'mother', 'top_level', 'noparents', 'proband', 'id', 'parent_node', 'level', 'children', 'Position'];
	function empty(v) { return v === undefined || v === null || v === '' || v === false || (isTest(v) && !/^[PNV]$/.test(v.result) && !v.pending && !v.variant && !v.repeats); }
	// a genetic test, "<gene>_gene_test": {type, result}; one without a result says nothing
	function isTest(v) { return !!v && typeof v === 'object' && 'type' in v && 'result' in v; }
	var TEST = ['type', 'result', 'hom', 'pending', 'variant', 'acmg', 'present', 'method', 'panel', 'year', 'repeats', 'note'];
	function sameTest(a, b) { return TEST.every(function (k) { return String(a[k] || '') === String(b[k] || ''); }) && JSON.stringify(a.more || []) === JSON.stringify(b.more || []); }

	// errors: 'same', 'sex' (a man and a woman), 'lineage' (an ancestor of the other), 'couple' (they have a child
	// together), 'parents' (each has parents, not the same ones). The index case is always the one kept.
	// conflicts: the details both have, different: [{key, keep, remove}]; children: the remove's children (names)
	function mergePlan(ds, a, b) {
		var A = get(ds, a), B = get(ds, b);
		if (!A || !B || a === b) return {error: 'same'};
		if (A.sex !== B.sex && A.sex !== 'U' && B.sex !== 'U') return {error: 'sex'};
		if (ancestors(ds, a)[b] || ancestors(ds, b)[a]) return {error: 'lineage'};
		if (partnersOf(ds, a).indexOf(b) >= 0) return {error: 'couple'};
		var pa = realParents(ds, A), pb = realParents(ds, B);
		if (pa && pb && (pa[0] !== pb[0] || pa[1] !== pb[1])) return {error: 'parents'};
		var keep = isProband(B) ? B : A, remove = keep === A ? B : A;
		var conflicts = [];
		Object.keys(remove).forEach(function (k) {
			if (PLACE.indexOf(k) >= 0 || k === 'sex') return;
			var x = keep[k], y = remove[k];
			if (!empty(x) && !empty(y) && isTest(x) && isTest(y)) { if (!sameTest(x, y)) conflicts.push({key: k, keep: x, remove: y}); return; }
			if (empty(x) || empty(y) || typeof x === 'object' || typeof y === 'object' || String(x) === String(y)) return;
			conflicts.push({key: k, keep: x, remove: y});
		});
		return {keep: keep.name, remove: remove.name, conflicts: conflicts,
		        children: childrenOf(ds, remove.name).map(function (c) { return c.name; })};
	}

	// choices: {key: 'remove'} for the conflicts settled the other way. The details of the removed person that the
	// kept one lacks are added; HPO signs and Orphanet diseases put together; his/her parents if the kept one had
	// none; his/her children (and the partners' links) go to the kept one.
	function merge(ds, keepName, removeName, choices) {
		choices = choices || {};
		var plan = mergePlan(ds, keepName, removeName);
		if (plan.error) throw new Error('merge: ' + plan.error);
		var out = ds.map(function (p) { var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; }); return q; });
		var k = get(out, plan.keep), r = get(out, plan.remove);
		if (k.sex === 'U' && r.sex !== 'U') k.sex = r.sex;
		Object.keys(r).forEach(function (key) {
			if (PLACE.indexOf(key) >= 0 || key === 'sex') return;
			var y = r[key];
			if (key === 'phenotype' && y && typeof y === 'object') {
				var x = k.phenotype || {}, union = function (a, b) {
					var seen = {}, list = [];
					(a || []).concat(b || []).forEach(function (t) { var id = t && (t.id || t.name); if (id && !seen[id]) { seen[id] = 1; list.push(t); } });
					return list;
				};
				k.phenotype = Object.assign({}, y, x, {hpo: union(x.hpo, y.hpo), diseases: union(x.diseases, y.diseases)});
				return;
			}
			// the analyses that are not of one gene, the operations, the tumours, the measurements of the past: those of both, the same one once
			if (/^(genetic_analyses|surgeries|tumours|earlier_measures)$/.test(key) && Array.isArray(y)) {
				var had = (Array.isArray(k[key]) ? k[key] : []).map(function (a) { return JSON.stringify(a); });
				k[key] = (Array.isArray(k[key]) ? k[key] : []).concat(y.filter(function (a) { return had.indexOf(JSON.stringify(a)) < 0; }));
				return;
			}
			// the NeuroDev tab, the pregnancy and the birth: what the kept person does not say is taken from the other
			if ((key === 'neurodev' || key === 'birth') && y && typeof y === 'object' && k[key] && typeof k[key] === 'object') {
				var nd = Object.assign({}, k[key]);
				Object.keys(y).forEach(function (f) { if (empty(nd[f])) nd[f] = y[f]; });
				k[key] = nd;
				return;
			}
			if (choices[key] === 'remove' || empty(k[key])) { if (!empty(y)) k[key] = y; }
		});
		if (!realParents(out, k) && realParents(out, r)) {
			k.father = r.father; k.mother = r.mother;
			delete k.noparents; delete k.top_level;
		}
		out.forEach(function (p) {
			if (p.father === r.name) p.father = k.name;
			if (p.mother === r.name) p.mother = k.name;
		});
		out.splice(idx(out, r.name), 1);
		checkTwins(out);
		return out;
	}

	// Someone said to have no disease: "Pas de maladie connue", "Pas de cancer", or explored with a normal result
	// (the record of the drawing, the patient's questionnaire, the free text). Nothing entered is not "healthy".
	function saidHealthy(p) { return !!p && (p.no_disease === true || p.no_cancer === true || p.normal_workup === true); }

	return {
		mergePlan: mergePlan, merge: merge, saidHealthy: saidHealthy,
		get: get, idx: idx, makeId: makeId, realParents: realParents, childrenOf: childrenOf, partnersOf: partnersOf,
		siblingsOf: siblingsOf, ancestors: ancestors, consanguineous: consanguineous, indexLine: indexLine,
		addSibling: addSibling, addChild: addChild, addParents: addParents, addPartner: addPartner, noChildren: noChildren, noChildrenOf: noChildrenOf,
		deletePlan: deletePlan, remove: remove, TWINS: TWINS, twinKind: twinKind, checkTwins: checkTwins, makeTwins: makeTwins, syncTwins: syncTwins,
		linkTwins: linkTwins, twinOf: twinOf, isPregnancy: isPregnancy, isOngoing: isOngoing, relation: relation,
		shownSex: shownSex, saidSex: saidSex, assignedAtBirth: assignedAtBirth, sexClash: sexClash, artLetter: artLetter, sameSex: sameSex,
		groupSize: groupSize, canGroup: canGroup, expandGroups: expandGroups, splitGroup: splitGroup,
		isProband: isProband, probandIndex: probandIndex
	};
}));
