/**
 * The 21 families of GeneTree's layout tests (../tests/tool-page/fixtures/layout/, index.json gives what
 * each one tests), drawn by GenoTree without a browser:
 *   - read as GenoTree reads a GeneTree file (src/utils/geneTreeFormat.js),
 *   - placed as on the screen (layoutNodes, symbol_size 36 as GenoTree's default),
 *   - measured on the lines GenoTree draws (src/renderer/relationship-geometry.js).
 *
 * Defects (lower is better; worse than test-layout-baseline.json fails):
 *   crossings          two lines of different families crossing
 *   overlaps           two lines of different families lying on each other
 *   through_symbol     a line through the symbol of someone who is not on it
 *   symbol_overlap     two symbols overlapping
 *   separated_couples  someone standing between two partners
 *   partners_not_level partners on two heights
 *   child_not_below    a child not below its parents
 *   twins_apart        someone between twins
 *   missing / extra    people not drawn / drawn but not in the file ("SansEnfant" is not a person)
 * Reported only: target_crossings of index.json (what a good layout should reach), copies (people drawn
 * twice, Bennett), width, height.
 *
 * Each family is drawn twice: as by default, a person drawn twice when that avoids a crossing (a copy is
 * a symbol like the others for the measures), and with that setting off ("no copies").
 *
 *   node test-layout.mjs            measure and compare
 *   node test-layout.mjs --update   measure and write test-layout-baseline.json
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { parseGeneTreeRows, toGeneTreeRows, isNoChildren } from './src/utils/geneTreeFormat.js';
import { layoutNodes } from './src/renderer/pedigree-renderer.js';
import { relationshipGeometry } from './src/renderer/relationship-geometry.js';

const here = dirname(fileURLToPath(import.meta.url));
const FIX = join(here, '..', 'tests', 'tool-page', 'fixtures', 'layout');
const BASE = join(here, 'test-layout-baseline.json');
const HALF = 18;   // half a symbol: symbol_size 36

export const DEFECTS = ['crossings', 'overlaps', 'through_symbol', 'symbol_overlap', 'separated_couples',
  'partners_not_level', 'child_not_below', 'twins_apart', 'missing', 'extra'];

// ---------- geometry ----------
const E = 1;
function crossPoint(s, t) {   // the two segments cross, away from their ends
  const d = (s.x2 - s.x1) * (t.y2 - t.y1) - (s.y2 - s.y1) * (t.x2 - t.x1);
  if (Math.abs(d) < 1e-9) return null;
  const u = ((t.x1 - s.x1) * (t.y2 - t.y1) - (t.y1 - s.y1) * (t.x2 - t.x1)) / d;
  const v = ((t.x1 - s.x1) * (s.y2 - s.y1) - (t.y1 - s.y1) * (s.x2 - s.x1)) / d;
  const ls = Math.hypot(s.x2 - s.x1, s.y2 - s.y1), lt = Math.hypot(t.x2 - t.x1, t.y2 - t.y1);
  if (u * ls > E && (1 - u) * ls > E && v * lt > E && (1 - v) * lt > E) return [s.x1 + u * (s.x2 - s.x1), s.y1 + u * (s.y2 - s.y1)];
  return null;
}
function onEachOther(s, t) {   // two horizontal or two vertical segments sharing more than a few pixels
  const h = a => Math.abs(a.y1 - a.y2) < 0.5, v = a => Math.abs(a.x1 - a.x2) < 0.5;
  const shared = (a1, a2, b1, b2) => Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2));
  if (h(s) && h(t) && Math.abs(s.y1 - t.y1) < 1.5) return shared(s.x1, s.x2, t.x1, t.x2) > 3;
  if (v(s) && v(t) && Math.abs(s.x1 - t.x1) < 1.5) return shared(s.y1, s.y2, t.y1, t.y2) > 3;
  return false;
}
function throughBox(s, b) {   // the segment runs through the box (Liang-Barsky), more than 2 px
  let t0 = 0, t1 = 1;
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  for (const [p, q] of [[-dx, s.x1 - b[0]], [dx, b[2] - s.x1], [-dy, s.y1 - b[1]], [dy, b[3] - s.y1]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return (t1 - t0) * Math.hypot(dx, dy) > 2;
}

// ---------- one family ----------
export function drawFamily(rows, duplicate = true) {
  const data = parseGeneTreeRows(rows);
  const nodes = layoutNodes(data, { symbol_size: 36, duplicate });
  return { data, nodes, fams: relationshipGeometry(nodes, data) };
}

export function measure(rows, duplicate = true) {
  const { data, nodes, fams } = drawFamily(rows, duplicate);
  const persons = nodes.filter(n => !n.individual?.no_children);
  // the symbols drawn: the people and the copies of those drawn twice (of: the person copied)
  const people = persons.concat(persons.filter(n => n.ghost).map(n => ({ id: `${n.id}#copy`, of: n.id, x: n.ghost.x, y: n.ghost.y })));
  const byId = new Map(nodes.map(n => [n.id, n]));
  const m = {};

  // lines of each family, and who is on them (partners, children)
  const lines = fams.map(f => ({
    segs: f.segments,
    on: new Set([f.partners[0].id, f.partners[1].id, ...f.kids.map(k => k.id)]),
  }));
  let crossings = 0, overlaps = 0;
  const points = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++)
    for (const s of lines[i].segs) for (const t of lines[j].segs) {
      const p = crossPoint(s, t);
      if (p && !points.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 2)) { crossings++; points.push(p); }
      if (onEachOther(s, t)) overlaps++;
    }
  m.crossings = crossings;
  m.overlaps = overlaps;

  let through = 0;
  for (const l of lines) for (const s of l.segs) for (const n of people) {
    if (l.on.has(n.of || n.id)) continue;
    const h = HALF * 0.85;
    if (throughBox(s, [n.x - h, n.y - h, n.x + h, n.y + h])) through++;
  }
  m.through_symbol = through;

  let so = 0;
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++)
    if (Math.hypot(people[i].x - people[j].x, people[i].y - people[j].y) < 2 * HALF - 2) so++;
  m.symbol_overlap = so;

  let sep = 0, level = 0;
  for (const f of fams) {
    const [a, b] = f.partners;
    if (Math.abs(a.y - b.y) > 1) level++;
    const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
    if (people.some(n => n !== a && n !== b && Math.abs(n.y - a.y) < 5 && n.x > lo + 1 && n.x < hi - 1)) sep++;
  }
  m.separated_couples = sep;
  m.partners_not_level = level;

  let below = 0;
  for (const ind of data.individuals) {
    const c = byId.get(ind.name);
    if (!c) continue;
    for (const p of [ind.father, ind.mother]) if (p && byId.get(p) && c.y <= byId.get(p).y + 1) below++;
  }
  m.child_not_below = below;

  let twins = 0;
  for (const f of fams) for (const ks of f.twinGroups.values()) {
    const xs = ks.map(k => k.n.x), y = ks[0].n.y;
    const lo = Math.min(...xs), hi = Math.max(...xs), ids = new Set(ks.map(k => k.id));
    twins += people.filter(n => !ids.has(n.id) && Math.abs(n.y - y) < 5 && n.x > lo + 1 && n.x < hi - 1).length;
  }
  m.twins_apart = twins;

  const expected = data.individuals.filter(i => !isNoChildren(i)).map(i => i.name);
  const drawn = new Set(persons.map(n => n.id));
  m.missing = expected.filter(id => !drawn.has(id)).length;
  m.extra = persons.filter(n => !expected.includes(n.id)).length;
  m.copies = people.length - persons.length;

  const xs = people.map(n => n.x), ys = people.map(n => n.y);
  m.width = Math.round(Math.max(...xs) - Math.min(...xs));
  m.height = Math.round(Math.max(...ys) - Math.min(...ys));
  m.people = persons.length;
  return m;
}

// ---------- run ----------
export async function testFamilies() {
  const update = process.argv.includes('--update');
  console.log('=== GeneTree layout families (../tests/tool-page/fixtures/layout) ===');
  if (!existsSync(join(FIX, 'index.json'))) {
    console.log('  ⚠  fixtures not found: run from genotree-src inside the GeneTree repository');
    return 1;
  }
  const index = JSON.parse(readFileSync(join(FIX, 'index.json'), 'utf8'));
  const baseline = existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : {};
  const out = {};
  let failed = 0, onTarget = 0;
  for (const fx of index) for (const duplicate of [true, false]) {
    const rows = JSON.parse(readFileSync(join(FIX, fx.file), 'utf8'));
    const key = duplicate ? fx.file : `${fx.file} (no copies)`;
    const tag = fx.file.replace('.json', '') + (duplicate ? '' : ' (no copies)');
    let m;
    try {
      const t0 = Date.now();
      m = measure(rows, duplicate);
      const ms = Date.now() - t0;
      const again = measure(rows, duplicate);   // the same drawing twice
      if (JSON.stringify(again) !== JSON.stringify(m)) throw new Error('not the same drawing twice');
      m.ms = ms;
    } catch (e) {
      failed++;
      console.log(`  ❌ ${tag}: ${e.message}`);
      continue;
    }
    const { ms, ...kept } = m;
    out[key] = kept;
    if (duplicate && m.crossings <= fx.target_crossings) onTarget++;
    const b = baseline[key];
    const worse = b ? DEFECTS.filter(k => (m[k] || 0) > (b[k] || 0)) : [];
    const better = b ? DEFECTS.filter(k => (m[k] || 0) < (b[k] || 0)) : [];
    const detail = DEFECTS.filter(k => k !== 'crossings' && m[k]).map(k => `${k} ${m[k]}`).join(', ') || 'no other defect';
    if (!b && !update) {
      failed++;
      console.log(`  ❌ ${tag}: not in the baseline (node test-layout.mjs --update)`);
    } else if (worse.length && !update) {
      failed++;
      console.log(`  ❌ ${tag}: worse than the baseline (${worse.map(k => `${k} ${b[k] || 0} → ${m[k]}`).join(', ')})`);
    } else {
      console.log(`  ✓  ${tag}: ${detail}${better.length ? ` (better: ${better.join(', ')})` : ''}, ` +
        `crossings ${m.crossings} (target ≤ ${fx.target_crossings})${m.copies ? `, ${m.copies} drawn twice` : ''}, ${m.people} people, ${ms} ms`);
    }
  }
  if (update) {
    writeFileSync(BASE, JSON.stringify(out, null, 1) + '\n');
    console.log(`  baseline written: ${BASE}`);
  }
  console.log(`\n=== Families: ${2 * index.length - failed}/${2 * index.length} passed (with and without copies), ${onTarget}/${index.length} on target ===\n`);
  return failed;
}

// ---------- reading GeneTree's file ----------
// every disease (1 to 3) and every Option of the 21 files read, and written back the same
export function testImport() {
  console.log('=== Reading the 21 GeneTree files (src/utils/geneTreeFormat.js) ===');
  const index = JSON.parse(readFileSync(join(FIX, 'index.json'), 'utf8'));
  let failed = 0;
  const check = (ok, what) => { if (!ok) { failed++; console.log(`  ❌ ${what}`); } };
  const count = { diseases: 0, options: {} };
  for (const fx of index) {
    const rows = JSON.parse(readFileSync(join(FIX, fx.file), 'utf8'));
    const { individuals } = parseGeneTreeRows(rows);
    const byId = new Map(individuals.map(i => [i.name, i]));
    for (const r of rows) {
      const ind = byId.get(String(r.IndivID));
      const tag = `${fx.file} ${r.Name}`;
      const diseases = [1, 2, 3].filter(i => r['Disease' + i]);
      count.diseases += diseases.length;
      check(ind.conditions.length === diseases.length, `${tag}: ${diseases.length} disease(s) in the file, ${ind.conditions.length} read`);
      diseases.forEach((d, k) => {
        if (r['Age' + d]) check(ind.conditions[k].age === parseInt(r['Age' + d], 10), `${tag}: age of disease ${d}`);
      });
      const o = r.Option || '';
      if (o) count.options[o] = (count.options[o] || 0) + 1;
      if (o === 'JumMZ') check(ind.mztwin, `${tag}: JumMZ not an identical twin`);
      if (o === 'JumDZ') check(ind.dztwin, `${tag}: JumDZ not a twin`);
      if (o === 'FCS') check(ind.terminated && ind.terminated_type === 'SAB', `${tag}: FCS not a miscarriage`);
      if (o === 'IMG') check(ind.terminated && ind.terminated_type === 'TOP', `${tag}: IMG not a termination`);
      if (o === 'Adopté') check(ind.adoption_type === 'in', `${tag}: not adopted`);
      if (o === 'Grossesse') check(ind.foetus && byId.get(ind.mother)?.pregnant, `${tag}: not a foetus of a pregnant mother`);
      if (o === 'SansEnfant') check(isNoChildren(ind), `${tag}: SansEnfant read as a person`);
    }
    // twins of one sibship share a group, twins of two sibships do not
    for (const kind of ['mztwin', 'dztwin']) {
      const groups = new Map();
      individuals.filter(i => i[kind]).forEach(i => {
        const g = groups.get(i[kind]) || new Set(); g.add(`${i.father}|${i.mother}`); groups.set(i[kind], g);
      });
      for (const [g, sibships] of groups) check(sibships.size === 1, `${fx.file}: twin group ${g} over ${sibships.size} sibships`);
    }
    // and written back: same people, parents, diseases and options
    const back = toGeneTreeRows({ individuals });
    const key = r => [r.IndivID, r.FathID, r.MothID, r.Option || '',
      ...[1, 2, 3].map(i => `${r['Disease' + i] || ''}:${r['Age' + i] || ''}`)].join(',');
    const a = rows.map(key).sort(), b = back.map(key).sort();
    const diff = a.filter((x, i) => x !== b[i]);
    check(diff.length === 0, `${fx.file}: written back differently (${diff.slice(0, 2).join(' / ')})`);
  }
  console.log(`  ${count.diseases} diseases, options ${JSON.stringify(count.options)}`);
  console.log(`\n=== Reading: ${failed ? `❌ ${failed} problem(s)` : '✅ all read and written back'} ===\n`);
  return failed;
}
