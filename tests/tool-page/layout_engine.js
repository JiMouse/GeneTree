// Tests of the layered layout (js/layout.js) without a browser, on the families of fixtures/layout/.
//   node layout_engine.js
// For each family: everyone placed, partners on one generation, a child below its parents, nobody closer
// than the gap between siblings, twins side by side, at most the target number of crossings (index.json),
// the same result twice. A person drawn twice (Bennett) counts as one crossing avoided.
const path = require('path');
const fs = require('fs');
const L = require('../../js/layout.js');
const FIX = path.join(__dirname, 'fixtures', 'layout');
const index = require(path.join(FIX, 'index.json'));

// GeneTree rows to the data of the drawing (as main.js does: names = IndivID, options to flags)
function toDataset(rows) {
  return rows.map(r => {
    const p = { name: r.IndivID, sex: r.Option === 'SansEnfant' ? 'U' : r.Sex, yob: r.Yob };
    if (r.FathID !== '0') { p.father = r.FathID; p.mother = r.MothID; }
    if (r.Option === 'JumMZ') p.mztwin = '1';
    if (r.Option === 'JumDZ') p.dztwin = '1';
    if (r.Option === 'Jum?') p.utwin = '1';
    if (r.Option === 'SansEnfant') p.no_children = true;
    if (r.proband) p.proband = true;
    return p;
  });
}

let failed = 0;
for (const fx of index) {
  const rows = JSON.parse(fs.readFileSync(path.join(FIX, fx.file), 'utf8'));
  const ds = toDataset(rows), errs = [];
  L.clear();
  const t0 = Date.now(), r = L.compute(ds), ms = Date.now() - t0;
  L.clear();
  const again = L.compute(ds);
  const by = Object.fromEntries(ds.map(p => [p.name, p]));
  const ghosts = r.ghosts || {};
  const childX = id => (ghosts[id] ? ghosts[id].x : r.x[id]), childGen = id => (ghosts[id] ? ghosts[id].gen : r.gen[id]);
  for (const p of ds) if (r.x[p.name] === undefined || r.gen[p.name] === undefined) errs.push(p.name + ' not placed');
  for (const p of ds) {
    if (!p.father) continue;
    if (r.gen[p.father] !== r.gen[p.mother]) errs.push('partners ' + p.father + '/' + p.mother + ' on two generations');
    if (!(childGen(p.name) > r.gen[p.father])) errs.push(p.name + ' not below its parents');
  }
  // gaps: everyone (copies included) at least the sibling gap apart on a generation
  const spots = ds.map(p => [r.gen[p.name], r.x[p.name], p.name]).concat(Object.keys(ghosts).map(k => [ghosts[k].gen, ghosts[k].x, k + ' (copy)']));
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (let i = 1; i < spots.length; i++)
    if (spots[i][0] === spots[i - 1][0] && spots[i][1] - spots[i - 1][1] < 1.2 - 1e-6) errs.push(spots[i - 1][2] + ' and ' + spots[i][2] + ' too close');
  // twins side by side: nobody between them
  const sibs = {};
  ds.forEach(p => { if (p.father) (sibs[p.father + '|' + p.mother] = sibs[p.father + '|' + p.mother] || []).push(p); });
  Object.values(sibs).forEach(sib => ['mztwin', 'dztwin', 'utwin'].forEach(k => {
    const tw = sib.filter(p => p[k]);
    if (tw.length < 2) return;
    const xs = tw.map(p => childX(p.name)), lo = Math.min(...xs), hi = Math.max(...xs), g = childGen(tw[0].name);
    spots.forEach(([sg, x, name]) => { if (sg === g && x > lo + 1e-6 && x < hi - 1e-6 && !tw.some(t => t.name === name)) errs.push('someone (' + name + ') between twins'); });
  }));
  // a person drawn twice: both on one generation (the same person)
  Object.keys(ghosts).forEach(k => { if (ghosts[k].gen !== r.gen[k]) errs.push(k + ': copy on generation ' + ghosts[k].gen + ', person on ' + r.gen[k]); });
  if (r.crossings > fx.target_crossings) errs.push(r.crossings + ' crossings, target ' + fx.target_crossings);
  if (JSON.stringify(r.x) !== JSON.stringify(again.x)) errs.push('not the same result twice');
  const tag = fx.file.replace('.json', '');
  if (errs.length) { failed++; console.log('FAIL ' + tag + '\n     ' + errs.slice(0, 5).join('\n     ')); }
  else console.log('PASS ' + tag + ' — ' + r.crossings + ' crossing(s), ' + Object.keys(ghosts).length + ' copy(ies), ' + ms + ' ms');
  void by;
}
console.log(`${index.length - failed}/${index.length} passed`);
process.exit(failed ? 1 : 0);
