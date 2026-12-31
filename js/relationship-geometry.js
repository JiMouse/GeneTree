/**
 * Geometry of the lines between people: partners, the line down to the children (the "rail"), each
 * child's line, twins, and Bennett's bar for a couple with no children ("SansEnfant" mark).
 *
 * Pure (no DOM): js/pedigree.js draws these segments.
 *
 * A person drawn twice (Bennett, node.ghost): the line from the parents ends on the copy, which stands in
 * the sibship; ghostLinks() gives the dashed line joining the copy to the person.
 *
 * Two families whose rails would lie on each other at the same height are drawn on two heights, as in
 * GeneTree's tool.html (js/pedigree.js, sibship_levels): the family whose line comes down over the
 * other's children is drawn higher, so that lines never overlap and cross only where they must. Unlike
 * tool.html, only the families that clash move: in each group of them the highest at the usual height,
 * the others one step lower each; a family that clashes with none keeps the usual height.
 */

(function (root, factory) {
	var api = factory();
	if (typeof module === 'object' && module.exports) module.exports = api;
	if (root) root.pedigree_geometry = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

const NODE_SIZE = 30;      // matches symbol_size in PedigreeRenderer
const RAIL = 60;                  // usual height of the rail under the couple
const LEVEL_STEP = 12;            // between two rails drawn one under the other
const BAR = 12;                   // half width of the "no children" bar
const RAIL_GAP = 8;               // between the lowest line of text and the rail
const RAIL_ABOVE_KIDS = 16;       // the rail stays at least this far above the children's symbols

const NAME_CHAR_PX = 8;           // width of a character of a name (bold capitals, 11 px): 7.5 measured
const NAME_LINE = 13;             // between two lines of a name
const NAME_MAX_LINES = 3;

/**
 * How many characters of a name fit on one line under each symbol: a name may be as wide as the
 * distance to the nearest symbol of the same row (both names then take half of it at most), less a
 * margin. A symbol alone in its row gets a long line.
 * @returns Map id -> characters per line
 */
function nameMaxChars(nodes) {
  const pts = [];
  for (const n of nodes || []) {
    if (typeof n.x === 'number' && typeof n.y === 'number') pts.push({ id: n.id, x: n.x, y: n.y });
    if (n.ghost) pts.push({ id: null, x: n.ghost.x, y: n.ghost.y });   // a copy takes its room too
  }
  const out = new Map();
  for (const p of pts) {
    if (p.id === null) continue;
    let gap = Infinity;
    for (const q of pts) if (q !== p && Math.abs(q.y - p.y) < 1) gap = Math.min(gap, Math.abs(q.x - p.x));
    const chars = gap === Infinity ? 30 : Math.floor((gap - 10) / NAME_CHAR_PX);
    out.set(p.id, Math.max(6, Math.min(30, chars)));
  }
  return out;
}

/**
 * A name cut into lines of at most maxChars characters, between words or after a hyphen
 * ("ÉPOUSE GRAND-ONCLE" -> "ÉPOUSE", "GRAND-ONCLE"); a word longer than a line is cut; at most 3 lines,
 * the last ending with "…" when the name is longer.
 */
function wrapName(text, maxChars) {
  const name = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (!maxChars || name.length <= maxChars) return name ? [name] : [];
  // pieces: words, and the parts of a hyphenated word (the hyphen stays at the end of its part)
  const pieces = [];
  for (const word of name.split(' ')) {
    const parts = word.split(/(?<=-)/);
    parts.forEach((part, i) => pieces.push({ text: part, space: i === 0 && pieces.length > 0 }));
  }
  const lines = [];
  let line = '';
  for (const piece of pieces) {
    let t = piece.text;
    const joined = line ? line + (piece.space ? ' ' : '') + t : t;
    if (joined.length <= maxChars) { line = joined; continue; }
    if (line) lines.push(line);
    while (t.length > maxChars) { lines.push(t.slice(0, maxChars)); t = t.slice(maxChars); }
    line = t;
  }
  if (line) lines.push(line);
  if (lines.length > NAME_MAX_LINES) {
    const kept = lines.slice(0, NAME_MAX_LINES);
    const last = kept[NAME_MAX_LINES - 1];
    kept[NAME_MAX_LINES - 1] = (last.length >= maxChars ? last.slice(0, maxChars - 1) : last) + '…';
    return kept;
  }
  return lines;
}

/**
 * Where the text under a symbol goes, from the centre of the symbol (y down, in px): the name, the age
 * (or year of birth, or age at death), each genetic test, then the block of conditions. The line to
 * the children passes under this text.
 * opts: { nodeSize (drawn size of the symbols), hideNames, nameMaxChars }
 * @returns { nameY, nameLines: [], ageY|null, geneYs: [], genes: [], conditionsY|null, bottom }
 *   nameY: baseline of the name's first line (one line every 13 below); ageY, geneYs: baselines; conditionsY: top of the conditions block (its first baseline is 6
 *   lower, then one line every 12); bottom: lowest point of the text
 */
function labelLayout(person, opts = {}) {
    const p = person || {};
    const half = (opts.nodeSize || NODE_SIZE) / 2;      // the size the symbols are drawn at
    const shift = p.terminated_type === 'SB' ? 10 : 0;      // the stillbirth's "SB 26 wk" under the symbol
    const nameY = half + 20 + shift;
    const nameLines = opts.hideNames ? [] : wrapName(p.display_name || p.name || '', opts.nameMaxChars);
    // the lines under the name move down with it when it takes more than one line
    const nameLast = nameY + Math.max(0, nameLines.length - 1) * NAME_LINE;
    let last = opts.hideNames ? half + 6 + shift : nameLast;
    const deceasedAge = (p.yod && p.yob) ? p.yod - p.yob : null;
    const isDeceased = p.status === 1 || p.terminated_type === 'SB';
    const hasAgeOrYob = Boolean(p.age || p.yob);
    const foetusWeeks = p.foetus === true && !p.terminated && p.pregnancy_weeks;   // "28 SA" under a pregnancy
    const ageY = (hasAgeOrYob || (isDeceased && deceasedAge !== null) || foetusWeeks) ? nameLast + 15 : null;
    if (ageY !== null) last = ageY;
    const genes = geneTestLabels(p);
    const geneYs = genes.map((_, i) => (ageY !== null ? ageY + 14 : nameLast + 15) + i * 13);
    if (geneYs.length) last = geneYs[geneYs.length - 1];
    const n = (p.conditions || []).length;
    // the block's first baseline is 6 below its top, then one line every 12
    const conditionsY = n ? (ageY !== null || genes.length ? last + 15 : nameLast + 15) : null;
    const bottom = n ? conditionsY + (n - 1) * 12 + 10 : last + 4;
    return { nameY, nameLines, ageY, geneYs, genes, conditionsY, bottom };
}

/** The genetic tests written under a symbol: "BRCA1+", "BRCA2-", "HTT~" (in progress). */
function geneTestLabels(p) {
    const labels = [];
    if (p?.gene_tests?.length) {
        for (const gt of p.gene_tests) {
            if (!gt.gene || gt.type === '-') continue;
            if (gt.type === 'T') labels.push(gt.result === 'P' ? `${gt.gene}+` : `${gt.gene}-`);
            else if (gt.type === 'S') labels.push(`${gt.gene}~`);
        }
    }
    if (!p?.gene_tests) {     // older format
        for (const [key, gene] of [['brca1_gene_test', 'BRCA1'], ['htt_gene_test', 'HTT']]) {
            const gt = p?.[key];
            if (!gt) continue;
            if (gt.type === 'T') labels.push(gt.result === 'P' ? `${gene}+` : `${gene}-`);
            else if (gt.type === 'S') labels.push(`${gene}~`);
        }
    }
    return labels;
}

/** Relationships from direct parent references: one per couple with its children. */
function buildRelationships(individuals) {
    const relationships = [];
    const processed = new Set();
    individuals.forEach(child => {
        if (child.father && child.mother && !processed.has(child.name)) {
            const siblings = individuals.filter(ind => ind.father === child.father && ind.mother === child.mother);
            siblings.forEach(sib => processed.add(sib.name));
            relationships.push({
                id: `rel_${child.father}_${child.mother}`,
                partners: [child.father, child.mother],
                children: siblings.map(sib => ({ id: sib.name })),
            });
        }
    });
    return relationships;
}

// where the line to the children leaves the couple: the engine's point (a fraction of the way from the
// first partner to the second, kept when someone is dragged), otherwise half way
function dropX(p1, p2) {
    const t = p1.drops?.[p2.id] ?? (p2.drops?.[p1.id] !== undefined ? 1 - p2.drops[p1.id] : 0.5);
    return p1.x + (p2.x - p1.x) * t;
}

/**
 * @returns [{ id, partners: [p1, p2], midX, midY, railY, consanguineous, divorced, informal,
 *             segments: [{ key, kind, x1, y1, x2, y2 }] }]
 *   kind: partner, partner2 (consanguinity), drop (couple to rail), rail, child, twin, nochild (bar)
 *   dashed: true on the line to a child adopted into the family (Bennett)
 *
 * The line of a couple goes over the symbols standing between the partners (GeneTree's rule), and the
 * line to the children then leaves it from above them when it starts over one.
 *
 * opts (from js/pedigree.js, which draws the symbols and texts; all may be left out):
 *   symbolSize        the size of a symbol (NODE_SIZE)
 *   railY(f)          the usual height of a family's rail (default: under the parents' texts, labelLayout)
 *   levelStep         between two rails drawn one under the other (LEVEL_STEP)
 *   apart(a, b)       whether the partners a and b (ids) are of two generations, a parent and a child: the line goes
 *                     round, beside the younger one (default: never)
 *   consanguineous(a, b)  whether the partners a and b (ids) are related (default: a child marked consanguineous)
 */
function relationshipGeometry(nodes, data, opts = {}) {
    if (!nodes || nodes.length === 0 || !data || !data.individuals) return [];
    const S = opts.symbolSize || NODE_SIZE;
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const individualMap = new Map(data.individuals.map(i => [i.name, i]));
    const relationships = data.relationships || buildRelationships(data.individuals);

    const fams = [];
    for (const rel of relationships) {
        const p1 = nodeMap.get(rel.partners[0]);
        const p2 = nodeMap.get(rel.partners[1]);
        if (!p1 || !p2) continue;
        const ind1 = individualMap.get(rel.partners[0]);
        const ind2 = individualMap.get(rel.partners[1]);
        // a child drawn twice: its line from the parents ends on the copy
        const kids = rel.children.map(c => {
            const n = nodeMap.get(c.id);
            return { ...c, n: n && n.ghost ? { ...n, x: n.ghost.x, y: n.ghost.y } : n, ind: individualMap.get(c.id) };
        }).filter(k => k.n);
        const apart = typeof opts.apart === 'function' && !!opts.apart(p1.id, p2.id);
        const midY = apart ? Math.max(p1.y, p2.y) : (p1.y + p2.y) / 2;
        // divorced: true, or the name of the partner, or a list of names
        const div = (a, b) => a && (a.divorced === true || (b && [].concat(a.divorced ?? []).map(String).includes(String(b.name))));
        fams.push({
            id: rel.id, partners: [p1, p2], kids, apart,
            midX: kids.length ? dropX(p1, p2) : (p1.x + p2.x) / 2, midY,
            consanguineous: typeof opts.consanguineous === 'function' ? !!opts.consanguineous(p1.id, p2.id) : kids.some(k => k.ind && k.ind.consanguineous),
            divorced: !!(div(ind1, ind2) || div(ind2, ind1)),
            informal: (ind1?.informal || ind2?.informal) === true,
        });
    }

    // x of each line hanging from the rail: one per child, one per group of twins
    for (const f of fams) {
        const points = [], groups = new Map();
        for (const k of f.kids) {
            const g = k.ind?.mztwin ? `mz:${k.ind.mztwin}` : k.ind?.dztwin ? `dz:${k.ind.dztwin}` : k.ind?.utwin ? `u:${k.ind.utwin}` : null;
            if (!g) { points.push(k.n.x); continue; }
            if (!groups.has(g)) groups.set(g, []);
            groups.get(g).push(k);
        }
        // a twin "group" of one is drawn as a single child
        for (const [g, ks] of [...groups]) if (ks.length < 2) { points.push(ks[0].n.x); groups.delete(g); }
        for (const ks of groups.values()) points.push(ks.reduce((s, k) => s + k.n.x, 0) / ks.length);
        f.points = points;
        f.twinGroups = groups;
        f.kidY = f.kids.length ? Math.min(...f.kids.map(k => k.n.y)) : null;
    }

    // levels: families whose rails share a height and overlap
    const bars = fams.filter(f => f.kids.length);
    const above = bars.map(() => []);
    for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
        const a = bars[i], b = bars[j];
        if (Math.abs(a.kidY - b.kidY) > 1 || Math.abs(a.midY - b.midY) > 1) continue;
        const alo = Math.min(a.midX, ...a.points), ahi = Math.max(a.midX, ...a.points);
        const blo = Math.min(b.midX, ...b.points), bhi = Math.max(b.midX, ...b.points);
        if (Math.min(ahi, bhi) - Math.max(alo, blo) <= 1) continue;
        const aOverB = a.midX > blo - 1 && a.midX < bhi + 1, bOverA = b.midX > alo - 1 && b.midX < ahi + 1;
        if (aOverB && !bOverA) above[i].push(j);
        else if (bOverA && !aOverB) above[j].push(i);
        else if (a.midX < b.midX) above[i].push(j);
        else above[j].push(i);
    }
    const level = [], seen = [];
    const lvl = (i) => {
        if (level[i] !== undefined) return level[i];
        if (seen[i]) return 0;      // a cycle: keep it simple
        seen[i] = true;
        let l = 0;
        for (const j of above[i]) l = Math.max(l, lvl(j) + 1);
        return (level[i] = l);
    };
    // families tied by clashes: in each group the highest level at the usual height, the others below it;
    // a family that clashes with none keeps the usual height
    const group = bars.map((_, i) => i);
    const find = (i) => (group[i] === i ? i : (group[i] = find(group[i])));
    above.forEach((js, i) => js.forEach(j => { group[find(i)] = find(j); }));
    const top = new Map();
    bars.forEach((b, i) => { b.level = lvl(i); b.group = find(i); top.set(b.group, Math.max(top.get(b.group) || 0, b.level)); });

    // lowest text of each generation (by the y of its symbols): the rails of that generation go under it,
    // all at one height, so that families which clash still share their usual height (levels above)
    const textBottom = new Map();
    const chars = nameMaxChars(nodes);
    for (const n of nodes) {
        if (typeof n.y !== 'number') continue;
        const ind = individualMap.get(n.id) || n.individual || n;
        const key = Math.round(n.y);
        const bottom = labelLayout(ind, { ...opts, nameMaxChars: chars.get(n.id) }).bottom;
        textBottom.set(key, Math.max(textBottom.get(key) ?? -Infinity, n.y + bottom));
    }

    // symbols standing on the line of a couple, between the partners: the line goes over them, one step
    // higher for each couple of the same row that already goes over some (GeneTree's tool.html)
    const overDepth = new Map();
    const detours = (f) => {
        const [p1, p2] = f.partners;
        if (Math.abs(p1.y - p2.y) > 1) return [];
        const lo = Math.min(p1.x, p2.x), hi = Math.max(p1.x, p2.x);
        // the symbols of the row, the copies of people drawn twice included
        const pts = [];
        nodes.forEach(n => {
            if (n !== p1 && n !== p2 && typeof n.x === 'number') pts.push({ x: n.x, y: n.y });
            if (n.ghost) pts.push({ x: n.ghost.x, y: n.ghost.y });
        });
        const xs = pts.filter(n => Math.abs(n.y - p1.y) < 1 && n.x > lo + S / 2 && n.x < hi - S / 2).map(n => n.x).sort((a, b) => a - b);
        if (!xs.length) return [];
        const row = Math.round(p1.y), depth = (overDepth.get(row) || 0) + 4;
        overDepth.set(row, depth);
        const dx = depth + S / 2 + 2, top = p1.y - depth - S / 2 - 3;
        const spans = [];
        for (const x of xs) {
            const last = spans[spans.length - 1];
            if (last && x - dx <= last.hi) last.hi = x + dx;
            else spans.push({ lo: x - dx, hi: x + dx });
        }
        spans.forEach(sp => { sp.y = top; });
        // the whole line raised as well, so that it never lies on the line of another couple of the row, and well apart from
        // it: 4 px above, the two lines read as the double line of related partners. It still ends on the side of the symbols
        spans.lift = Math.min(depth + 0.2 * S, 0.45 * S);
        return spans;
    };

    for (const f of fams) {
        const { partners: [p1, p2] } = f;
        const seg = [];
        const add = (key, kind, x1, y1, x2, y2, more) => seg.push(Object.assign({ key, kind, x1, y1, x2, y2 }, more));
        const spans = detours(f);
        // the partners' line, over the symbols between them: pieces from left to right
        const line = (kind, shift) => {
            const [a, b] = p1.x <= p2.x ? [p1, p2] : [p2, p1];
            if (!spans.length) { add(kind, kind, a.x, a.y + shift, b.x, b.y + shift); return; }
            let x = a.x, i = 0;
            const y = a.y + shift - spans.lift;
            for (const sp of spans) {
                const top = sp.y + shift;
                add(`${kind}-${i++}`, kind, x, y, sp.lo, y);
                add(`${kind}-${i++}`, kind, sp.lo, y, sp.lo, top);
                add(`${kind}-${i++}`, kind, sp.lo, top, sp.hi, top);
                add(`${kind}-${i++}`, kind, sp.hi, top, sp.hi, y);
                x = sp.hi;
            }
            add(`${kind}-${i}`, kind, x, y, b.x, y);
        };
        // a parent and a child: from the elder to the side, down, and back to the younger one
        const round = (kind, shift) => {
            const [up, low] = p1.y < p2.y ? [p1, p2] : [p2, p1], side = f.midX < low.x ? -1 : 1;
            const x = (side < 0 ? Math.min(2 * f.midX - low.x, up.x - S) : Math.max(2 * f.midX - low.x, up.x + S)) - side * shift;
            add(`${kind}-0`, kind, up.x, up.y + shift, x, up.y + shift);
            add(`${kind}-1`, kind, x, up.y + shift, x, low.y - shift);
            add(`${kind}-2`, kind, x, low.y - shift, low.x, low.y - shift);
        };
        if (f.apart) { round('partner', 0); round('partner2', 4); }
        else line('partner', 0);
        if (f.consanguineous && !f.apart) line('partner2', Math.abs(p1.y - p2.y) > 1 || spans.length ? -3 : 4);
        f.segments = seg;
        f.overSpans = spans;
        if (!f.kids.length) continue;
        // the line to the children starts from the line of the couple, over a symbol if it is there
        const over = spans.find(sp => f.midX > sp.lo && f.midX < sp.hi);
        const startY = over ? over.y : f.midY - (spans.lift || 0);
        f.startY = startY;

        // the rail: at the usual height, the families below it one step lower each
        const kidTop = f.kidY - S / 2;
        let railY;
        if (typeof opts.railY === 'function') railY = opts.railY(f);
        else {
            railY = f.midY + RAIL;
            // under the text of the parents' generation, but well above the children
            const below = (textBottom.get(Math.round(f.midY)) ?? -Infinity) + RAIL_GAP;
            if (below > railY) railY = Math.max(f.midY + RAIL, Math.min(below, kidTop - RAIL_ABOVE_KIDS));
        }
        const max = f.group !== undefined ? top.get(f.group) || 0 : 0;
        if (max) {
            const room = (kidTop - 4) - railY;
            const step = Math.max(0, Math.min(opts.levelStep || LEVEL_STEP, room / max));
            railY += (max - (f.level || 0)) * step;
        }
        f.railY = railY;

        // an only child nearly under the couple, on no other level: straight down, no small step
        const only = f.kids.length === 1 && f.twinGroups.size === 0 && !max && !f.kids[0].ind?.no_children;
        if (only && Math.abs(f.points[0] - f.midX) < S * 0.2) {
            const k = f.kids[0];
            add(k.id, 'child', k.n.x, startY, k.n.x, k.n.y - S / 2, adoptedIn(k.ind) ? { dashed: true } : undefined);
            f.straight = true;
            continue;
        }

        // a couple with no children (Bennett): a short line down from the couple, a step to the mark, a bar
        // as wide as a symbol; no rail
        if (f.kids.length === 1 && f.kids[0].ind?.no_children) {
            const k = f.kids[0], dy = k.n.y - f.midY;
            const y1 = f.midY + 0.2 * dy, ybar = f.midY + 0.4 * dy;
            add(`nc-${k.id}-a`, 'child', f.midX, startY, f.midX, y1);
            add(`nc-${k.id}-b`, 'child', f.midX, y1, k.n.x, y1);
            add(`nc-${k.id}-c`, 'child', k.n.x, y1, k.n.x, ybar);
            add(`ncbar-${k.id}`, 'nochild', k.n.x - S / 2, ybar, k.n.x + S / 2, ybar);
            // infertility (Bennett 2022, figure 3): a second bar under the first
            if (k.ind.infertility) add(`ncbar2-${k.id}`, 'nochild', k.n.x - S / 2, ybar + 0.13 * S, k.n.x + S / 2, ybar + 0.13 * S);
            f.noChild = { id: k.id, x: k.n.x, y1, ybar, bottom: ybar + (k.ind.infertility ? 0.13 * S : 0) };
            continue;
        }

        add('drop', 'drop', f.midX, startY, f.midX, railY);
        add('rail', 'rail', Math.min(f.midX, ...f.points), railY, Math.max(f.midX, ...f.points), railY);

        const twinIds = new Set([...f.twinGroups.values()].flat().map(k => k.id));
        for (const k of f.kids) {
            if (twinIds.has(k.id)) continue;
            if (k.ind?.no_children) {
                // Bennett: no children, a line ending in a bar, no symbol
                const y = k.n.y - S / 2;
                add(`nc-${k.id}`, 'child', k.n.x, railY, k.n.x, y);
                add(`ncbar-${k.id}`, 'nochild', k.n.x - BAR, y, k.n.x + BAR, y);
                continue;
            }
            add(k.id, 'child', k.n.x, railY, k.n.x, k.n.y - S / 2, adoptedIn(k.ind) ? { dashed: true } : undefined);
        }

        for (const [g, ks] of f.twinGroups) {
            const mz = g.startsWith('mz:');
            const twinMidX = ks.reduce((s, k) => s + k.n.x, 0) / ks.length;
            const tops = ks.map(k => ({ id: k.id, x: k.n.x, y: k.n.y - S / 2 }));
            const avgTopY = tops.reduce((s, t) => s + t.y, 0) / tops.length;
            // Bennett: both lines start from one point of the rail (a V), no line straight down first
            const vertexY = railY;
            for (const t of tops) add(`${g}-obl-${t.id}`, 'twin', twinMidX, vertexY, t.x, t.y);
            if (mz) {
                // identical twins: a bar between the two lines
                const barY = vertexY + (avgTopY - vertexY) * 2 / 3;   // nearer the twins: off the rails above
                const barXs = tops.map(t => {
                    const span = t.y - vertexY;
                    return Math.abs(span) < 0.001 ? twinMidX : twinMidX + (t.x - twinMidX) * (barY - vertexY) / span;
                });
                add(`${g}-bar`, 'twin', Math.min(...barXs), barY, Math.max(...barXs), barY);
            }
            // zygosity unknown: a "?" between the two lines (Bennett 2022, figure 3), low enough to have room
            if (g.startsWith('u:')) (f.unknownTwins = f.unknownTwins || []).push({ ids: ks.map(k => k.id), x: twinMidX, y: vertexY + (avgTopY - vertexY) * 0.72 });
        }
    }
    return fams;
}

/**
 * People drawn twice (Bennett): a dashed curve from the person to the copy, over both symbols.
 * @returns [{ id, d, from: {x, y}, to: {x, y} }]
 */
// a child adopted into the family (Bennett: a dashed line to the parents who adopted): adopted_in in the
// drawing's data, adoption_type "in" in a pedigree-mcp file
function adoptedIn(ind) { return !!ind && (ind.adopted_in === true || ind.adoption_type === 'in'); }

function ghostLinks(nodes) {
    return (nodes || []).filter(n => n.ghost).map(n => {
        const g = n.ghost, s = NODE_SIZE;
        const up = Math.min(n.y, g.y) - s * 1.4;
        return {
            id: n.id,
            d: `M${n.x},${n.y - s / 2}C${n.x},${up} ${g.x},${up} ${g.x},${g.y - s / 2}`,
            from: { x: n.x, y: n.y }, to: { x: g.x, y: g.y },
        };
    });
}

return { NODE_SIZE, nameMaxChars, wrapName, labelLayout, geneTestLabels, buildRelationships, relationshipGeometry, ghostLinks };
}));
