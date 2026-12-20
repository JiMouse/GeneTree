/**
 * Geometry of the lines between people: partners, the line down to the children (the "rail"), each
 * child's line, twins, and Bennett's bar for a couple with no children ("SansEnfant" mark).
 *
 * Pure (no React, no DOM): shared by GeneTree's tool.html and GenoTree (genotree-src/src/renderer/
 * relationship-geometry.js re-exports it); relationship-renderer.jsx draws these segments, test-layout.mjs measures them.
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
 * (or year of birth, or age at death), each genetic test, then the block of conditions. Used by the
 * drawing (PedigreeCanvas.jsx) and here, so that the line to the children passes under the text.
 * opts: { nodeSize (drawn size of the symbols, 50 in GenoTree's canvas), hideNames, nameMaxChars }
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
    // the block's first baseline is 6 below its top, then one line every 12 (PedigreeCanvas.jsx)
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
 */
function relationshipGeometry(nodes, data, opts = {}) {
    if (!nodes || nodes.length === 0 || !data || !data.individuals) return [];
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
        const midY = (p1.y + p2.y) / 2;
        fams.push({
            id: rel.id, partners: [p1, p2], kids,
            midX: kids.length ? dropX(p1, p2) : (p1.x + p2.x) / 2, midY,
            consanguineous: kids.some(k => k.ind && k.ind.consanguineous),
            divorced: (ind1?.divorced || ind2?.divorced) === true,
            informal: (ind1?.informal || ind2?.informal) === true,
        });
    }

    // x of each line hanging from the rail: one per child, one per group of twins
    for (const f of fams) {
        const points = [], groups = new Map();
        for (const k of f.kids) {
            const g = k.ind?.mztwin ? `mz:${k.ind.mztwin}` : k.ind?.dztwin ? `dz:${k.ind.dztwin}` : null;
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

    for (const f of fams) {
        const { partners: [p1, p2] } = f;
        const seg = [];
        const add = (key, kind, x1, y1, x2, y2) => seg.push({ key, kind, x1, y1, x2, y2 });
        add('partner', 'partner', p1.x, p1.y, p2.x, p2.y);
        if (f.consanguineous) add('partner2', 'partner2', p1.x, p1.y + 4, p2.x, p2.y + 4);
        f.segments = seg;
        if (!f.kids.length) continue;

        // the rail: at the usual height, the families below it one step lower each
        const kidTop = f.kidY - NODE_SIZE / 2;
        let railY = f.midY + RAIL;
        // under the text of the parents' generation, but well above the children
        const below = (textBottom.get(Math.round(f.midY)) ?? -Infinity) + RAIL_GAP;
        if (below > railY) railY = Math.max(f.midY + RAIL, Math.min(below, kidTop - RAIL_ABOVE_KIDS));
        const max = f.group !== undefined ? top.get(f.group) || 0 : 0;
        if (max) {
            const room = (kidTop - 4) - railY;
            const step = Math.max(0, Math.min(LEVEL_STEP, room / max));
            railY += (max - (f.level || 0)) * step;
        }
        f.railY = railY;

        add('drop', 'drop', f.midX, f.midY, f.midX, railY);
        add('rail', 'rail', Math.min(f.midX, ...f.points), railY, Math.max(f.midX, ...f.points), railY);

        const twinIds = new Set([...f.twinGroups.values()].flat().map(k => k.id));
        for (const k of f.kids) {
            if (twinIds.has(k.id)) continue;
            if (k.ind?.no_children) {
                // Bennett: no children, a line ending in a bar, no symbol
                const y = k.n.y - NODE_SIZE / 2;
                add(`nc-${k.id}`, 'child', k.n.x, railY, k.n.x, y);
                add(`ncbar-${k.id}`, 'nochild', k.n.x - BAR, y, k.n.x + BAR, y);
                continue;
            }
            add(k.id, 'child', k.n.x, railY, k.n.x, k.n.y - NODE_SIZE / 2);
        }

        for (const [g, ks] of f.twinGroups) {
            const mz = g.startsWith('mz:');
            const twinMidX = ks.reduce((s, k) => s + k.n.x, 0) / ks.length;
            const tops = ks.map(k => ({ id: k.id, x: k.n.x, y: k.n.y - NODE_SIZE / 2 }));
            const avgTopY = tops.reduce((s, t) => s + t.y, 0) / tops.length;
            const vertexY = (railY + avgTopY) / 2;
            add(`${g}-vert`, 'twin', twinMidX, railY, twinMidX, vertexY);
            for (const t of tops) add(`${g}-obl-${t.id}`, 'twin', twinMidX, vertexY, t.x, t.y);
            if (mz) {
                // identical twins: a bar between the two lines
                const barY = (vertexY + avgTopY) / 2;
                const barXs = tops.map(t => {
                    const span = t.y - vertexY;
                    return Math.abs(span) < 0.001 ? twinMidX : twinMidX + (t.x - twinMidX) * (barY - vertexY) / span;
                });
                add(`${g}-bar`, 'twin', Math.min(...barXs), barY, Math.max(...barXs), barY);
            }
        }
    }
    return fams;
}

/**
 * People drawn twice (Bennett): a dashed curve from the person to the copy, over both symbols.
 * @returns [{ id, d, from: {x, y}, to: {x, y} }]
 */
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
