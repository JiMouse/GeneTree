/**
 * Layout tests of the pedigree renderer, without a browser.
 *
 * 1. complex_example1.json: siblings of a person to the LEFT of that person's spouse.
 * 2. The 21 families of GeneTree's layout tests (../tests/tool-page/fixtures/layout/), read as GenoTree
 *    reads a GeneTree file, placed by the renderer and measured on the lines that GenoTree draws
 *    (src/renderer/relationship-geometry.js). A family fails when one of its defects is worse than in
 *    test-layout-baseline.json; `node test-layout.mjs --update` rewrites the baseline once a change is
 *    better. The labels (text) are not measured here: they need a browser.
 * 3. The same 21 files read (every disease, every Option) and written back unchanged.
 *
 * Layout crossing test for complex_example1.json
 *
 * Verifies that siblings of a person are placed to the LEFT of that person's spouse,
 * not sandwiched between them (which would cause the sibship line to cross the couple line).
 *
 * Expected layout for gen 1 (paternal side): p12 | p14 | p1 — p2
 * (p12, p14 are p1's siblings; p2 is p1's spouse)
 *
 * Run with: node test-layout.mjs
 */

import { readFileSync } from 'fs';
import { PedigreeRenderer } from './src/renderer/pedigree-renderer.js';
import { testFamilies, testImport } from './test-layout-families.mjs';

const json = JSON.parse(readFileSync('./examples/complex_example1.json', 'utf8'));

const renderer = new PedigreeRenderer(json, { width: 1400, height: 800, symbol_size: 30 });
renderer.calculatePositions();

const positions = renderer.nodePositions;

console.log('\n=== Node positions ===');
for (const [name, pos] of positions) {
  const ind = pos.individual;
  console.log(
    `  ${name.padEnd(6)} (${(ind.display_name || name).padEnd(18)}) ` +
    `gen=${pos.generation}  x=${Math.round(pos.x).toString().padStart(4)}  y=${Math.round(pos.y)}`
  );
}

// --- helpers ---

// Gather all partnership horizontal lines (partner1 ↔ partner2)
const partnerLines = [];
for (const ps of renderer.partnerships) {
  const p1 = positions.get(ps.partner1);
  const p2 = positions.get(ps.partner2);
  if (!p1 || !p2) continue;
  partnerLines.push({ label: `${ps.partner1}↔${ps.partner2}`, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
}

console.log('\n=== Partnership lines ===');
for (const l of partnerLines) {
  console.log(`  ${l.label.padEnd(12)}  from x=${Math.round(l.x1)} to x=${Math.round(l.x2)}  (y=${Math.round(l.y1)})`);
}

// Check: is any node symbol sitting ON a partnership line that it doesn't belong to?
console.log('\n=== Crossing checks ===');
let crossingsFound = 0;

for (const [name, pos] of positions) {
  for (const l of partnerLines) {
    // Skip lines that involve this node
    if (l.label.includes(name)) continue;
    // Check if the node's x is on the horizontal segment (same y, between x1 and x2)
    if (Math.abs(pos.y - l.y1) < 1) { // same generation row
      const minX = Math.min(l.x1, l.x2);
      const maxX = Math.max(l.x1, l.x2);
      const symbolRadius = 15; // symbol_size / 2
      if (pos.x > minX + symbolRadius && pos.x < maxX - symbolRadius) {
        console.log(
          `  ❌ CROSSING: ${name} (x=${Math.round(pos.x)}) sits ON partnership line ${l.label}` +
          ` (x: ${Math.round(minX)}–${Math.round(maxX)})`
        );
        crossingsFound++;
      }
    }
  }
}

if (crossingsFound === 0) {
  console.log('  ✓  No node sits on an unrelated partnership line');
}

// Specific regression check for the reported bug:
// p12 and p14 (siblings of p1) must be LEFT of p1; p2 (spouse) must be RIGHT of p1
console.log('\n=== Sibling/spouse placement check (p1 family) ===');
const checkPairs = [
  { main: 'p1', shouldBeLeft: ['p12', 'p14'], shouldBeRight: ['p2'] }
];

for (const { main, shouldBeLeft, shouldBeRight } of checkPairs) {
  const mainPos = positions.get(main);
  if (!mainPos) { console.log(`  ⚠  ${main} not found in positions`); continue; }
  for (const name of shouldBeLeft) {
    const p = positions.get(name);
    if (!p) { console.log(`  ⚠  ${name} not found`); continue; }
    if (p.x >= mainPos.x) {
      console.log(`  ❌ WRONG: ${name} (x=${Math.round(p.x)}) should be LEFT of ${main} (x=${Math.round(mainPos.x)}) but is to the right`);
      crossingsFound++;
    } else {
      console.log(`  ✓  ${name} (x=${Math.round(p.x)}) is LEFT of ${main} (x=${Math.round(mainPos.x)})`);
    }
  }
  for (const name of shouldBeRight) {
    const p = positions.get(name);
    if (!p) { console.log(`  ⚠  ${name} not found`); continue; }
    if (p.x <= mainPos.x) {
      console.log(`  ❌ WRONG: ${name} (x=${Math.round(p.x)}) should be RIGHT of ${main} (x=${Math.round(mainPos.x)}) but is to the left`);
      crossingsFound++;
    } else {
      console.log(`  ✓  ${name} (x=${Math.round(p.x)}) is RIGHT of ${main} (x=${Math.round(mainPos.x)})`);
    }
  }
}

console.log(`\n=== Result: ${crossingsFound === 0 ? '✅ No crossings detected' : `❌ ${crossingsFound} crossing(s) found`} ===\n`);

const familiesFailed = await testFamilies();
const importFailed = testImport();
process.exit(crossingsFound === 0 && familiesFailed === 0 && importFailed === 0 ? 0 : 1);
