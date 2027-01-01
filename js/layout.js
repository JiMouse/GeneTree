// Layered layout of a pedigree (Sugiyama-style).
//
//   pedigree_layout.compute(dataset, options) -> {x: {name: units}, gen: {name: generation}, ngen, span, score}
//
// dataset: the data of the drawing (name, sex, father, mother, yob, noparents, mztwin, dztwin, utwin, proband).
// A partner with noparents has been given the parents of their partner by UpdateLevels (js/main.js): not real parents.
//
// 1. Generations: a child one generation below its parents, partners on the same generation, people
//    without parents placed just above their children.
// 2. Blocks: on each generation, people joined by unions form one block (a couple, or a chain of
//    unions W1 – P – W2), drawn side by side.
// 3. Order of the blocks on each generation: under their parents (barycentre), sweeps down and up,
//    then swaps of neighbours kept when they lower the score: crossings first, then Bennett's
//    conventions (twins side by side, the eldest on the left, the man on the left of his wife).
// 4. Coordinates: each block as close as possible to its parents and to its children, the order
//    kept and a minimum gap between blocks (isotonic regression, pool adjacent violators).
// Loaded as a plain script (tool.html: window.pedigree_layout), by require() (the tests) or as an ES module's
// import (globalThis.pedigree_layout).
(function (root, factory) {
	var api = factory();
	if (typeof module === 'object' && module.exports) module.exports = api;
	if (root) root.pedigree_layout = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
	'use strict';

	var W_CROSS = 1000, W_TWINS = 2000, W_SIB = 10, W_SPOUSE = 5, W_SEX = 1;   // twins apart: worse than a crossing

	// Bennett: someone may be drawn twice, joined by a dashed line, when that avoids crossings (a partner
	// whose own family is drawn far away, a loop of consanguinity). Tried for each person with parents who
	// has a partner with parents; kept when the score falls by more than the cost of a copy.
	var W_DUP = 600, cache = {};
	function compute(dataset, options) {
		options = options || {};
		var key = JSON.stringify([options, dataset.map(function (p) { return [p.name, p.sex, p.father, p.mother, p.noparents, p.yob, p.mztwin, p.dztwin, p.utwin, p.proband]; })]);
		if (cache[key]) return cache[key];
		var best = computeOne(dataset, options);
		if (!best) throw new Error('loop');		// someone among his or her own ancestors
		best.ghosts = {};
		if (options.duplicate !== false) {
			var byName = {};
			dataset.forEach(function (p) { byName[p.name] = p; });
			var real = function (p) { return p && !p.noparents && p.father && byName[p.father] && byName[p.mother]; };
			var cands = dataset.filter(function (p) {
				if (!real(p) || p.mztwin || p.dztwin || p.utwin) return false;
				return dataset.some(function (c) {
					if (!real(c)) return false;
					var other = c.father === p.name ? byName[c.mother] : (c.mother === p.name ? byName[c.father] : null);
					return other && real(other);
				});
			}).map(function (p) { return p.name; });
			// the index case and its ancestors are copied last: a copy is easier to read on a side branch
			var line = {}, stack = dataset.filter(function (p) { return p.proband; }).map(function (p) { return p.name; });
			while (stack.length) {
				var q = byName[stack.pop()];
				if (!q || line[q.name]) continue;
				line[q.name] = true;
				if (real(q)) stack.push(q.father, q.mother);
			}
			var dups = [];
			for (var round = 0; round < 3 && cands.length; round++) {
				var found = null;
				cands.forEach(function (name) {
					if (dups.indexOf(name) >= 0) return;
					var r = computeOne(duplicated(dataset, dups.concat([name])), options);
					if (!r) return;		// this one cannot be drawn twice
					var cost = r.score + W_DUP * (dups.length + 1) + (line[name] ? 300 : 0);
					var bestCost = (found ? found.cost : best.score + W_DUP * dups.length);
					if (r.crossings < (found ? found.r : best).crossings && cost < bestCost) found = {name: name, r: r, cost: cost};
				});
				if (!found) break;
				dups.push(found.name);
				best = found.r;
			}
			best.ghosts = {};
			dups.forEach(function (name) {
				var g = name + GHOST;
				best.ghosts[name] = {x: best.x[g], gen: best.gen[g]};
				delete best.x[g]; delete best.gen[g];
			});
		}
		cache[key] = best;
		return best;
	}
	var GHOST = '\u00a7copy';
	// the dataset with these people drawn twice: beside their partner (without parents) and in their
	// sibship (a copy, without partner nor children)
	function duplicated(dataset, names) {
		var out = [];
		dataset.forEach(function (p) {
			if (names.indexOf(p.name) < 0) { out.push(p); return; }
			var spouse = Object.assign({}, p);
			delete spouse.father; delete spouse.mother; delete spouse.proband;
			if (p.proband) spouse.proband = true;
			out.push(spouse);
			var copy = {name: p.name + GHOST, sex: p.sex, yob: p.yob, father: p.father, mother: p.mother, copy_of: p.name};
			out.push(copy);
		});
		return out;
	}

	function computeOne(dataset, options) {
		var o = Object.assign({partner: 2.4, sibling: 1.2, family: 2.2, sweeps: 8, childWeight: 8}, options || {});
		var P = {}, ids = [];
		dataset.forEach(function (p, i) {
			if (!p || !p.name || P[p.name]) return;
			P[p.name] = {id: p.name, sex: p.sex, yob: (p.yob && !isNaN(+p.yob)) ? +p.yob : null, idx: i,
				father: (!p.noparents && p.father) || null, mother: (!p.noparents && p.mother) || null,
				twin: p.mztwin ? 'mz' + p.mztwin : (p.dztwin ? 'dz' + p.dztwin : (p.utwin ? 'u' + p.utwin : null)), proband: !!p.proband,
				copy_of: p.copy_of || null, couples: []};
			ids.push(p.name);
		});
		ids.forEach(function (id) {   // parents not in the dataset: none
			var p = P[id];
			if (!P[p.father] || !P[p.mother]) { p.father = null; p.mother = null; }
		});

		// couples, from the children
		var C = {}, couples = [];
		ids.forEach(function (id) {
			var p = P[id];
			if (!p.father) return;
			var key = p.father + '|' + p.mother;
			if (!C[key]) {
				C[key] = {key: key, f: p.father, m: p.mother, children: []};
				couples.push(C[key]);
				P[p.father].couples.push(C[key]);
				P[p.mother].couples.push(C[key]);
			}
			C[key].children.push(id);
		});
		couples.forEach(function (c) {   // children in birth order: year of birth, then order of the table
			c.children.sort(function (a, b) { return byBirth(P[a], P[b]); });
			c.children.forEach(function (id, r) { P[id].rank = r; });
			c.first = Math.min.apply(null, c.children.map(function (id) { return P[id].yob || 9999; }));
		});
		var parentCouple = function (p) { return p.father ? C[p.father + '|' + p.mother] : null; };

		// ---------- 1. generations ----------
		// a child below its parents, partners and siblings on the same generation (siblings: given up
		// when a loop makes it impossible, e.g. an uncle married to his niece), then people without
		// parents pulled down just above their children
		// A parent and a child with a child together: on two generations, whatever the couple (the last call)
		var above = {};		// ids -> everyone above them
		function ancestorsOf(id) {
			if (above[id]) return above[id];
			var up = above[id] = {};
			if (P[id].father) [P[id].father, P[id].mother].forEach(function (q) { up[q] = 1; Object.keys(ancestorsOf(q)).forEach(function (k) { up[k] = 1; }); });
			return up;
		}
		function lineal(c) { return !!(ancestorsOf(c.f)[c.m] || ancestorsOf(c.m)[c.f]); }
		var gen = generations(true) || generations(false) || generations(false, true);
		if (!gen) return null;
		if (o.check) return true;
		function generations(siblings, apart) {
			var gen = {}, n = ids.length, it, changed;
			ids.forEach(function (id) { gen[id] = 0; });
			function settle() {
				for (it = 0; it < 4 * n + 10; it++) {
					changed = false;
					ids.forEach(function (id) {
						var p = P[id];
						if (!p.father) return;
						var g = Math.max(gen[p.father], gen[p.mother]) + 1;
						if (gen[id] < g) { gen[id] = g; changed = true; }
					});
					ids.forEach(function (id) {   // a copy (Bennett) on the generation of the person it copies
						var o = P[id].copy_of;
						if (!o || gen[o] === undefined) return;
						var g = Math.max(gen[id], gen[o]);
						if (gen[id] !== g || gen[o] !== g) { gen[id] = gen[o] = g; changed = true; }
					});
					couples.forEach(function (c) {
						if (apart && lineal(c)) return;
						var g = Math.max(gen[c.f], gen[c.m]);
						if (gen[c.f] !== g || gen[c.m] !== g) { gen[c.f] = gen[c.m] = g; changed = true; }
						if (siblings) {
							var k = Math.max.apply(null, c.children.map(function (x) { return gen[x]; }));
							c.children.forEach(function (x) { if (gen[x] !== k) { gen[x] = k; changed = true; } });
						}
					});
					if (!changed) return true;
				}
				return false;
			}
			if (!settle()) return null;
			for (var round = 0; round < 2 * n + 10; round++) {
				var moved = false;
				ids.forEach(function (id) {
					var p = P[id];
					if (p.father || !p.couples.length) return;
					var fixed = null, low = Infinity;
					p.couples.forEach(function (c) {
						var other = P[c.f === id ? c.m : c.f];
						if (apart && lineal(c)) return;
						if (other.father || otherHasParentPartner(other, id)) fixed = Math.max(fixed === null ? -Infinity : fixed, gen[other.id]);
						c.children.forEach(function (k) { low = Math.min(low, gen[k] - 1); });
					});
					var g = fixed !== null ? fixed : low;
					if (g !== Infinity && g > gen[id]) { gen[id] = g; moved = true; }
				});
				if (!moved) break;
				if (!settle()) return null;
			}
			return gen;
		}
		function otherHasParentPartner(person, except) {   // a chain of unions anchored by someone with parents
			return person.couples.some(function (c) { var q = P[c.f === person.id ? c.m : c.f]; return q.id !== except && !!q.father; });
		}
		var gmin = Math.min.apply(null, ids.map(function (id) { return gen[id]; }));
		ids.forEach(function (id) { gen[id] -= gmin; });
		var ngen = 1 + Math.max.apply(null, ids.map(function (id) { return gen[id]; }));

		// ---------- 2. blocks ----------
		var layers = [];
		for (var g = 0; g < ngen; g++) layers.push([]);
		var inBlock = {};
		ids.forEach(function (id) {
			if (inBlock[id]) return;
			var comp = [], stack = [id];
			inBlock[id] = true;
			while (stack.length) {
				var q = stack.pop();
				comp.push(q);
				P[q].couples.forEach(function (c) {
					var other = c.f === q ? c.m : c.f;
					if (!inBlock[other] && gen[other] === gen[q]) { inBlock[other] = true; stack.push(other); }
				});
			}
			var block = {members: linearize(comp), gen: gen[id]};
			block.alts = alternatives(comp, block.members);
			block.members.forEach(function (m) { P[m].block = block; });
			layers[block.gen].push(block);
		});
		function partnersOf(id) {
			return P[id].couples.map(function (c) { return c.f === id ? c.m : c.f; }).filter(function (q) { return gen[q] === gen[id]; });
		}
		// a chain of unions in a line: a couple, W1 – P – W2, A – B – C – D...
		function linearize(comp) {
			if (comp.length === 1) return comp;
			var deg = {};
			comp.forEach(function (q) { deg[q] = partnersOf(q).length; });
			var edges = comp.reduce(function (s, q) { return s + deg[q]; }, 0) / 2;
			var isPath = edges === comp.length - 1 && comp.every(function (q) { return deg[q] <= 2; });
			if (isPath) {
				var start = comp.filter(function (q) { return deg[q] === 1; }).sort(function (a, b) { return P[a].idx - P[b].idx; })[0];
				var line = [start], prev = null, cur = start;
				while (line.length < comp.length) {
					var next = partnersOf(cur).filter(function (q) { return q !== prev; })[0];
					prev = cur; cur = next; line.push(cur);
				}
				return line;
			}
			var trees = treeOrders(comp);
			if (trees) return trees[0];
			// one person with several partners (or a more tangled group): the first union on the left,
			// the others on the right, in the order of their children
			var center = comp.slice().sort(function (a, b) { return deg[b] - deg[a]; })[0];
			var partners = P[center].couples.slice().sort(function (a, b) { return a.first - b.first; })
				.map(function (c) { return c.f === center ? c.m : c.f; }).filter(function (q) { return comp.indexOf(q) >= 0; });
			var out = [partners[0], center].concat(partners.slice(1));
			comp.forEach(function (q) { if (out.indexOf(q) < 0) out.push(q); });
			return out;
		}

		// Both parents married again, one of them twice or more: a line from one end to the other, everyone else beside
		// his or her partner. null for a simple line, a person with all the others as partners, or a loop of unions.
		// All the orders, those where the fewest lines go over someone first
		function treeOrders(comp) {
			var near = {}, edges = 0;
			comp.forEach(function (q) { near[q] = partnersOf(q); edges += near[q].length; });
			if (edges / 2 !== comp.length - 1 || comp.some(function (q) { return near[q].length === comp.length - 1; }) || comp.every(function (q) { return near[q].length <= 2; })) return null;
			var way = function (a, b, from) {		// the only way from a to b
				if (a === b) return [a];
				for (var i = 0; i < near[a].length; i++) {
					var w = near[a][i] === from ? null : way(near[a][i], b, a);
					if (w) return [a].concat(w);
				}
				return null;
			};
			var ends = comp.filter(function (q) { return near[q].length === 1; }), out = [];
			ends.forEach(function (a, i) {
				ends.slice(i + 1).forEach(function (b) {
					[1, 0].forEach(function (after) {
						var line = way(a, b, null), waiting = line.slice();
						while (waiting.length) {
							var q = waiting.shift();
							var more = near[q].filter(function (x) { return line.indexOf(x) < 0; });
							more.sort(function (x, y) { return (P[x].idx - P[y].idx) * (after ? 1 : -1); });
							line.splice.apply(line, [line.indexOf(q) + after, 0].concat(more));
							waiting = waiting.concat(more);
						}
						out.push({line: line, over: comp.reduce(function (n, q) { return n + near[q].reduce(function (m, x) { return m + Math.abs(line.indexOf(x) - line.indexOf(q)) - 1; }, 0); }, 0)});
					});
				});
			});
			return out.map(function (o, i) { o.i = i; return o; }).sort(function (a, b) { return a.over - b.over || a.i - b.i; }).slice(0, 60).map(function (o) { return o.line; });
		}

		// other orders of a block that is not a simple line (one person with 3 partners or more): each
		// partner in turn on the left of the centre, the others on the right (a few dozen at most)
		function alternatives(comp, line) {
			if (comp.length < 4) return null;
			var deg = {};
			comp.forEach(function (q) { deg[q] = partnersOf(q).length; });
			var center = comp.slice().sort(function (a, b) { return deg[b] - deg[a]; })[0];
			if (deg[center] !== comp.length - 1) return treeOrders(comp);   // not a person with all the others as partners
			var others = comp.filter(function (q) { return q !== center; }), out = [];
			permutations(others).slice(0, 120).forEach(function (perm) { out.push([perm[0], center].concat(perm.slice(1))); });
			return out;
		}
		function permutations(a) {
			if (a.length <= 1) return [a.slice()];
			var out = [];
			a.forEach(function (v, i) { permutations(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (p) { out.push([v].concat(p)); }); });
			return out;
		}

		// ---------- 3. order ----------
		// first order: a walk from the index case, the father's side first (on the left)
		var visit = {}, order = 0, queue = [];
		var proband = ids.filter(function (id) { return P[id].proband; })[0] || ids[0];
		queue.push(proband); visit[proband] = order++;
		while (queue.length) {
			var q = queue.shift(), p = P[q], next = [];
			if (p.father) next.push(p.father, p.mother);
			if (p.father) parentCouple(p).children.forEach(function (k) { next.push(k); });
			p.couples.slice().sort(function (a, b) { return a.first - b.first; }).forEach(function (c) {
				next.push(c.f === q ? c.m : c.f);
				c.children.forEach(function (k) { next.push(k); });
			});
			next.forEach(function (k) { if (visit[k] === undefined) { visit[k] = order++; queue.push(k); } });
		}
		ids.forEach(function (id) { if (visit[id] === undefined) visit[id] = order++; });
		layers.forEach(function (layer) {
			layer.forEach(function (b) { b.visit = Math.min.apply(null, b.members.map(function (m) { return visit[m]; })); });
			layer.sort(function (a, b) { return a.visit - b.visit; });
			layer.forEach(orientDefault);
		});

		// positions on a layer when packed from the left (used to order)
		function pack(layer) {
			var x = 0, pos = {};
			layer.forEach(function (b, i) {
				if (i > 0) x += gapBetween(layer[i - 1], b);
				b.members.forEach(function (m, k) { pos[m] = x + k * o.partner; });
				x += (b.members.length - 1) * o.partner;
			});
			return {pos: pos, width: Math.max(x, 1)};
		}
		function gapBetween(a, b) {
			var pa = {};   // siblings and half-siblings: the gap of a sibship
			a.members.forEach(function (m) { if (P[m].father) { pa[P[m].father] = 1; pa[P[m].mother] = 1; } });
			return b.members.some(function (m) { return P[m].father && (pa[P[m].father] || pa[P[m].mother]); }) ? o.sibling : o.family;
		}
		function packAll() { return layers.map(pack); }
		// normalised position (0..1) of each person
		function norm(packs) {
			var r = {};
			packs.forEach(function (pk) { Object.keys(pk.pos).forEach(function (m) { r[m] = pk.pos[m] / pk.width; }); });
			return r;
		}
		// where the line to the children leaves the couple: half way between the partners; when someone
		// stands between them (a third partner), half way between the outer partner and its neighbour,
		// so that the line does not seem to come from the person in between
		function coupleMid(c, pos) {
			var b = P[c.f].block;
			if (b && b === P[c.m].block) {
				var i = b.members.indexOf(c.f), j = b.members.indexOf(c.m);
				if (Math.abs(i - j) > 1) {
					var outer = P[c.f].couples.length <= P[c.m].couples.length ? i : j, inner = outer === i ? j : i;
					var next = b.members[outer + (inner > outer ? 1 : -1)];
					return (pos[b.members[outer]] + pos[next]) / 2;
				}
			}
			return (pos[c.f] + pos[c.m]) / 2;
		}

		// a parent and a child with a child together (two generations): the line comes from the side, and the line to
		// the children leaves beside the younger one, away from the elder's other partners
		function dropOf(c, pos) {
			if (gen[c.f] === gen[c.m]) return coupleMid(c, pos);
			return pos[youngerOf(c)] + sideOf(c) * 1.1;
		}
		function youngerOf(c) { return gen[c.f] > gen[c.m] ? c.f : c.m; }
		function sideOf(c) {		// -1: the left
			var up = youngerOf(c) === c.f ? c.m : c.f, line = P[up].block.members, others = partnersOf(up).map(function (q) { return line.indexOf(q); });
			return others.length && avg(others) < line.indexOf(up) ? 1 : -1;
		}
		var apart = couples.filter(function (c) { return gen[c.f] !== gen[c.m]; });

		function parentKey(b, pos) {
			var ks = b.members.filter(function (m) { return P[m].father; }).map(function (m) { return coupleMid(parentCouple(P[m]), pos); });
			return ks.length ? avg(ks) : null;
		}
		function childKey(b, pos) {
			var ks = [];
			b.members.forEach(function (m) {
				P[m].couples.forEach(function (c) {
					if (b.members.indexOf(c.f) < 0 || b.members.indexOf(c.m) < 0) return;
					c.children.forEach(function (k) { ks.push(pos[k]); });
				});
			});
			ks = ks.filter(function (v) { return v !== undefined; });
			return ks.length ? avg(ks) : null;
		}
		function anchorRank(b) {
			var r = b.members.filter(function (m) { return P[m].father; }).map(function (m) { return P[m].rank; });
			return r.length ? Math.min.apply(null, r) : 0;
		}
		function sweep(down) {
			var gs = [];
			for (var g = 0; g < ngen; g++) gs.push(g);
			if (!down) gs.reverse();
			gs.forEach(function (g) {
				var pos = norm(packAll()), layer = layers[g];
				layer.forEach(function (b, i) {
					var pk = parentKey(b, pos), ck = childKey(b, pos);
					b.key = down ? (pk !== null ? pk : (ck !== null ? ck : pos[b.members[0]]))
						: (ck !== null && pk === null ? ck : (pk !== null ? pk : pos[b.members[0]]));
					b.rank = anchorRank(b);
					b.prev = i;
					orientByParents(b, pos);
				});
				layer.sort(function (a, b) {
					return (a.key - b.key) || (a.rank - b.rank) || (a.prev - b.prev);
				});
			});
		}
		// the layers below g sorted again under their parents (after a move on layer g)
		function resortBelow(g) {
			for (var h = g + 1; h < ngen; h++) {
				var pos = norm(packAll()), layer = layers[h];
				layer.forEach(function (b, i) {
					var pk = parentKey(b, pos);
					b.key = pk !== null ? pk : pos[b.members[0]];
					b.rank = anchorRank(b); b.prev = i;
				});
				layer.sort(function (a, b) { return (a.key - b.key) || (a.rank - b.rank) || (a.prev - b.prev); });
			}
		}
		function orientDefault(b) {
			if (b.members.length < 2) return;
			if (sexScore(b.members.slice().reverse()) < sexScore(b.members)) b.members.reverse();
		}
		// the members who have parents in the order of their parents; otherwise the man on the left
		function orientByParents(b, pos) {
			if (b.members.length < 2) return;
			var keyed = b.members.map(function (m, i) { return P[m].father ? {i: i, k: coupleMid(parentCouple(P[m]), pos)} : null; }).filter(Boolean);
			if (keyed.length >= 2) {
				var first = keyed[0], last = keyed[keyed.length - 1];
				if (first.k > last.k + 1e-9) b.members.reverse();
				else if (Math.abs(first.k - last.k) < 1e-9) orientDefault(b);
			} else orientDefault(b);
		}
		function sexScore(members) {   // couples drawn with the woman on the left
			var s = 0;
			for (var i = 0; i + 1 < members.length; i++) {
				var a = P[members[i]], b = P[members[i + 1]];
				if (a.sex === 'F' && b.sex === 'M') s++;
			}
			return s;
		}

		// score of the whole drawing: crossings, twins apart, siblings out of birth order, men on the right
		function score() {
			var packs = packAll(), s = 0;
			for (var g = 0; g + 1 < ngen; g++) s += W_CROSS * crossings(g, packs);
			layers.forEach(function (layer, g) { s += layerConventions(layer, packs[g].pos); });
			return s;
		}
		function crossings(g, packs) {   // links from the couples of layer g to their children on layer g+1
			var up = packs[g].pos, low = packs[g + 1].pos, e = [];
			layers[g].forEach(function (b) {
				b.members.forEach(function (m) {
					P[m].couples.forEach(function (c) {
						if (c.f !== m) return;
						if (up[c.m] === undefined) return;
						var x = coupleMid(c, up);
						c.children.forEach(function (k) { if (low[k] !== undefined) e.push([x, low[k]]); });
					});
				});
			});
			var n = 0;
			for (var i = 0; i < e.length; i++) for (var j = i + 1; j < e.length; j++)
				if ((e[i][0] - e[j][0]) * (e[i][1] - e[j][1]) < -1e-9) n++;
			// a partner's line over someone else of the block
			(g + 2 === ngen ? layers[g].concat(layers[g + 1]) : layers[g]).forEach(function (b) {
				b.members.forEach(function (m, i) {
					P[m].couples.forEach(function (c) {
						if (c.f !== m) return;
						var j = b.members.indexOf(c.m);
						if (j >= 0) n += Math.max(0, Math.abs(i - j) - 1);
					});
				});
			});
			return n;
		}
		function layerConventions(layer, pos) {
			var s = 0;
			// siblings: the eldest on the left; twins side by side
			var bySib = {};
			layer.forEach(function (b) { b.members.forEach(function (m) { if (P[m].father) (bySib[P[m].father + '|' + P[m].mother] = bySib[P[m].father + '|' + P[m].mother] || []).push(m); }); });
			Object.keys(bySib).forEach(function (k) {
				var sib = bySib[k];
				for (var i = 0; i < sib.length; i++) for (var j = 0; j < sib.length; j++) {
					var a = P[sib[i]], b = P[sib[j]];
					if (pos[sib[i]] < pos[sib[j]] && byBirth(a, b) > 0) s += W_SIB;
				}
				var twins = {};
				sib.forEach(function (m) { if (P[m].twin) (twins[P[m].twin] = twins[P[m].twin] || []).push(pos[m]); });
				Object.keys(twins).forEach(function (t) {
					var xs = twins[t];
					if (xs.length < 2) return;
					var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
					// nobody between twins, not even someone of another family: their lines leave from one point
					layer.forEach(function (bl) { bl.members.forEach(function (m) { if (P[m].twin !== t && pos[m] > lo + 1e-9 && pos[m] < hi - 1e-9) s += W_TWINS; }); });
				});
			});
			layer.forEach(function (b) { s += W_SEX * sexScore(b.members); });
			// a parent and a child with a child together: nobody on the side where their line comes down
			apart.forEach(function (c) {
				var low = youngerOf(c), side = sideOf(c);
				if (pos[low] !== undefined) Object.keys(pos).forEach(function (m) { if ((pos[m] - pos[low]) * side > 1e-9) s += 3 * W_SIB; });
			});
			// a partner without parents in the drawing between someone and that person's siblings: the
			// sibship is cut and the drawing spreads (worse than the woman on the left, not than birth order)
			layer.forEach(function (b) {
				if (b.members.length < 2) return;
				b.members.forEach(function (m) {
					if (!P[m].father) return;
					var sib = bySib[P[m].father + '|' + P[m].mother] || [];
					var cut = b.members.some(function (q) {
						if (P[q].father) return false;
						return sib.some(function (x) { return x !== m && ((pos[q] - pos[m]) * (pos[x] - pos[q]) > 0); });
					});
					if (cut) s += W_SPOUSE;
				});
			});
			return s;
		}
		// swaps of neighbouring blocks, flips of blocks and other orders of a block, kept when the score is
		// lower; after each move the layers below follow (sorted again under their parents)
		function transpose() {
			var best = score(), improved = true, rounds = 0;
			function attempt(g, move, undo) {
				var keep = snapshot();
				move();
				resortBelow(g);
				var s = score();
				if (s < best) { best = s; improved = true; return true; }
				restore(keep);
				return false;
			}
			while (improved && rounds++ < 20) {
				improved = false;
				for (var g = 0; g < ngen; g++) {
					for (var i = 0; i + 1 < layers[g].length; i++) {
						(function (g, i) { attempt(g, function () { swap(layers[g], i); }); })(g, i);
					}
					for (i = 0; i < layers[g].length; i++) {
						var b = layers[g][i];
						if (b.members.length < 2) continue;
						attempt(g, function () { b.members.reverse(); });
						if (b.alts) b.alts.forEach(function (alt) { attempt(g, function () { b.members = alt.slice(); }); });
					}
				}
			}
			return best;
		}
		function swap(layer, i) { var t = layer[i]; layer[i] = layer[i + 1]; layer[i + 1] = t; }
		function snapshot() { return layers.map(function (l) { return l.map(function (b) { return {b: b, m: b.members.slice()}; }); }); }
		function restore(s) { layers = s.map(function (l) { return l.map(function (e) { e.b.members = e.m.slice(); return e.b; }); }); }

		var bestScore = score(), best = snapshot();
		for (var k = 0; k < o.sweeps; k++) {
			sweep(true);
			sweep(false);
			sweep(true);
			var s = transpose();
			if (s < bestScore) { bestScore = s; best = snapshot(); }
			else if (k > 1) break;
		}
		restore(best);
		bestScore = transpose();
		// the whole drawing mirrored, if that is better (often: the man on the left, the eldest on the left)
		var plain = snapshot();
		layers.forEach(function (l) { l.reverse(); l.forEach(function (b) { b.members.reverse(); }); });
		var mirrored = score();
		if (mirrored < bestScore) bestScore = transpose();
		else restore(plain);

		// ---------- 4. coordinates ----------
		var X = {};
		layers.forEach(function (layer) { var pk = pack(layer); Object.keys(pk.pos).forEach(function (m) { X[m] = pk.pos[m]; }); });
		for (var round = 0; round < 60; round++) {
			var gs = [];
			for (g = 0; g < ngen; g++) gs.push(g);
			if (round % 2) gs.reverse();
			gs.forEach(function (g) { place(layers[g]); });
		}
		function place(layer) {
			if (!layer.length) return;
			var items = layer.map(function (b, i) {
				var off = {};
				b.members.forEach(function (m, k) { off[m] = k * o.partner; });
				var ds = [], ws = [];
				b.members.forEach(function (m) {   // under the parents
					if (P[m].father) { ds.push(dropOf(parentCouple(P[m]), X) - off[m]); ws.push(1); }
				});
				b.members.forEach(function (m) {   // above the children
					P[m].couples.forEach(function (c) {
						if (c.f !== m || b.members.indexOf(c.m) < 0) return;
						var kx = c.children.map(function (kid) { return X[kid]; });
						ds.push(avg(kx) - coupleMid(c, off)); ws.push(o.childWeight);
					});
				});
				var cur = X[b.members[0]];
				var wsum = ws.reduce(function (a, v) { return a + v; }, 0);
				var d = wsum ? ds.reduce(function (a, v, j) { return a + v * ws[j]; }, 0) / wsum : cur;
				return {b: b, d: d, w: wsum || 0.01, width: (b.members.length - 1) * o.partner, gap: i ? gapBetween(layer[i - 1], b) : 0};
			});
			var xs = isotonic(items);
			items.forEach(function (it, i) { it.b.members.forEach(function (m, k) { X[m] = xs[i] + k * o.partner; }); });
		}
		var xmin = Math.min.apply(null, ids.map(function (id) { return X[id]; }));
		var xmax = -Infinity;
		ids.forEach(function (id) { X[id] -= xmin; xmax = Math.max(xmax, X[id]); });
		var drop = {};
		couples.forEach(function (c) { drop[c.key] = dropOf(c, X); });
		var packs = packAll(), ncross = 0;
		for (g = 0; g + 1 < ngen; g++) ncross += crossings(g, packs);
		return {x: X, gen: gen, ngen: ngen, span: xmax, score: bestScore, crossings: ncross, drop: drop,
			order: layers.map(function (l) { return l.map(function (b) { return b.members.slice(); }); })};
	}

	// x of each item: as close as possible to its wish d (weight w), in order, at least width + gap apart
	function isotonic(items) {
		var c = [], acc = 0;
		items.forEach(function (it, i) {
			if (i) acc += items[i - 1].width + it.gap;
			c.push(acc);
		});
		var blocks = [];   // pool adjacent violators on y = x - c
		items.forEach(function (it, i) {
			blocks.push({v: it.d - c[i], w: it.w, n: 1});
			while (blocks.length > 1 && blocks[blocks.length - 2].v > blocks[blocks.length - 1].v) {
				var b = blocks.pop(), a = blocks.pop();
				blocks.push({v: (a.v * a.w + b.v * b.w) / (a.w + b.w), w: a.w + b.w, n: a.n + b.n});
			}
		});
		var xs = [], i = 0;
		blocks.forEach(function (b) { for (var k = 0; k < b.n; k++, i++) xs.push(b.v + c[i]); });
		return xs;
	}

	function byBirth(a, b) {
		if (a.yob && b.yob && a.yob !== b.yob) return a.yob - b.yob;
		return a.idx - b.idx;
	}
	function avg(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }

	// can the family be drawn: a generation found for each one (not, for instance, someone who is a partner of the partner of a parent)
	function drawable(dataset) { return !!computeOne(dataset, {check: true}); }

	return {compute: compute, drawable: drawable, isotonic: isotonic, clear: function () { cache = {}; }};
}));
