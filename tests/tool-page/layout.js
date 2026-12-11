// Layout tests: draws the 20 families of fixtures/layout/ on the screen ("normal") and in "Format A4" (compact),
// measures the drawing (crossings, overlaps, Bennett conventions) and compares it with layout-baseline/baseline.json.
//
//   node layout.js http://localhost:8000/GeneTree/tool.html            measure, compare with the baseline, write layout-output/
//   node layout.js http://localhost:8000/GeneTree/tool.html --update   measure and write the new baseline (layout-baseline/)
//   options: --only 07,13   --mode normal|a4
//
// A family fails when one of its defects is worse than in the baseline. The target (fixtures/layout/index.json,
// target_crossings) is what a good layout should reach: it is reported, not enforced, until the layout meets it.
//
// The measure reads the SVG only through extract() below, written for the current drawing (pedigreejs: one <g> per
// person, one <path> per couple and per link to a child). A new layout engine needs only its own extract().
const fs = require('fs');
const path = require('path');
const { chromium, openTool } = require('./harness');

const args = process.argv.slice(2);
const url = args.find(a => /^https?:/.test(a)) || 'http://localhost:8000/GeneTree/tool.html';
const update = args.includes('--update');
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only') ? opt('--only').split(',') : null;
const modes = opt('--mode') ? [opt('--mode')] : ['normal', 'a4'];

const FIX = path.join(__dirname, 'fixtures', 'layout');
const BASE = path.join(__dirname, 'layout-baseline');
const OUT = update ? BASE : path.join(__dirname, 'layout-output');
const index = require(path.join(FIX, 'index.json')).filter(f => !only || only.some(o => f.file.startsWith(o)));

// defects: lower is better, a regression fails the test
const DEFECTS = ['crossings', 'overlaps', 'through_symbol', 'symbol_overlap', 'label_overlap', 'label_on_symbol',
  'separated_couples', 'partners_not_level', 'child_not_below', 'twins_apart', 'missing'];
// conventions and readability: reported, never failing
const INFO = ['label_on_line', 'man_right', 'sibling_order', 'copies', 'width', 'height', 'people'];
const LABELS = {
  crossings: 'croisements de traits', overlaps: 'traits superposés', through_symbol: 'traits sur un symbole',
  symbol_overlap: 'symboles chevauchés', label_overlap: 'libellés chevauchés', label_on_symbol: 'libellé sur un symbole',
  separated_couples: 'couples séparés', partners_not_level: 'conjoints décalés', child_not_below: 'enfant pas sous ses parents',
  twins_apart: 'jumeaux séparés', missing: 'personnes absentes', label_on_line: 'libellé barré par un trait', man_right: 'homme à droite',
  sibling_order: 'fratrie hors ordre de naissance', copies: 'personnes dessinées deux fois (Bennett)', width: 'largeur', height: 'hauteur', people: 'personnes dessinées'
};

// ---------- in the page: geometry of the drawing, in the coordinates of .diagram ----------
function extract() {
  const diag = document.querySelector('#pedigree .diagram');
  const inv = diag.getScreenCTM().inverse();
  const box = el => {   // bounding box of an element in .diagram coordinates
    const b = el.getBBox(), m = inv.multiply(el.getScreenCTM());
    const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const persons = [], labels = [], paths = [];
  diag.querySelectorAll(':scope > g').forEach(g => {
    const d = g.__data__;
    if (!d || !d.data || d.data.hidden || d.data.no_children) return;   // "SansEnfant": a bar, not a person
    const shape = g.querySelector(':scope > path');
    const b = shape ? box(shape) : null;
    persons.push({ id: d.data.name, x: d.x, y: d.y, half: b ? Math.max(b[2] - b[0], b[3] - b[1]) / 2 : opts.symbol_size / 2 });
    g.querySelectorAll('text.ped_label').forEach(t => {
      if (!t.textContent.trim() || getComputedStyle(t).display === 'none' || +getComputedStyle(t).opacity === 0) return;
      labels.push({ owner: d.data.name, text: t.textContent.trim(), box: box(t) });
    });
  });
  // a person drawn twice (Bennett): the copy, in its sibship
  diag.querySelectorAll(':scope > g.ghost').forEach(g => {
    const id = g.getAttribute('data-ghost-of'), shape = g.querySelector(':scope > path'), b = shape ? box(shape) : null;
    const m = g.transform.baseVal.consolidate().matrix;
    persons.push({ id, ghost: true, x: m.e, y: m.f, half: b ? Math.max(b[2] - b[0], b[3] - b[1]) / 2 : opts.symbol_size / 2 });
    g.querySelectorAll('text.ped_label').forEach(t => { if (t.textContent.trim()) labels.push({ owner: id, text: t.textContent.trim(), box: box(t) }); });
  });
  diag.querySelectorAll(':scope > path').forEach(p => {
    const d = p.__data__;
    if (!d || !p.getAttribute('d')) return;
    if (d.mother && d.father && d.mother.data && d.father.data)
      paths.push({ kind: 'partner', couple: [d.father.data.name, d.mother.data.name], members: [], d: p.getAttribute('d') });
    else if (d.source && d.target && d.source.data && d.source.data.mother && d.source.data.father)
      paths.push({ kind: 'child', couple: [d.source.data.father.name, d.source.data.mother.name], members: [d.target.data.name], d: p.getAttribute('d') });
  });
  // pedigreejs gives a partner without parents the parents of their partner (noparents: true) to place them: not real parents
  const dataset = opts.dataset.map(p => ({ id: p.name, sex: p.sex, father: (!p.noparents && p.father) || null, mother: (!p.noparents && p.mother) || null, yob: p.yob ? +p.yob : null,
    twin: p.mztwin ? 'mz' : (p.dztwin ? 'dz' : null) }));
  return { persons, labels, paths, dataset };
}

// the drawing as a standalone SVG, framed on the family, without the editing widgets
function exportSvg() {
  const svg = document.querySelector('#pedigree svg').cloneNode(true);
  svg.querySelectorAll('.popup_selection, .indi_rect, .line_drag_selection').forEach(e => e.remove());
  svg.querySelectorAll('.diagram > g text:not(.ped_label)').forEach(e => e.remove());
  svg.querySelectorAll('text').forEach(e => { if (!e.textContent.trim()) e.remove(); });
  svg.querySelectorAll('line').forEach(e => { if (!e.getAttribute('x1') && !e.getAttribute('x2')) e.remove(); });
  // frame: the people, their labels and the lines (not the hidden widgets)
  const live = document.querySelector('#pedigree .diagram');
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  live.querySelectorAll(':scope > path, :scope > line, :scope > g').forEach(el => {
    if (el.tagName === 'g' && (!el.__data__ || !el.__data__.data || el.__data__.data.hidden)) return;
    const parts = el.tagName === 'g' ? [...el.querySelectorAll(':scope > path, text.ped_label')] : [el];
    parts.forEach(p => {
      const bb = p.getBBox(), tr = el.tagName === 'g' ? el.transform.baseVal.consolidate() : null;
      const dx = tr ? tr.matrix.e : 0, dy = tr ? tr.matrix.f : 0;
      if (!bb.width && !bb.height) return;
      x0 = Math.min(x0, bb.x + dx); y0 = Math.min(y0, bb.y + dy); x1 = Math.max(x1, bb.x + bb.width + dx); y1 = Math.max(y1, bb.y + bb.height + dy);
    });
  });
  const b = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  const diag = svg.querySelector('.diagram');
  diag.setAttribute('transform', 'translate(' + (20 - b.x) + ',' + (20 - b.y) + ')');
  svg.querySelectorAll(':scope > rect').forEach(r => r.remove());
  const w = Math.ceil(b.width + 40), h = Math.ceil(b.height + 40);
  svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.insertBefore(Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'rect'), {}), svg.firstChild)
    .setAttribute('style', 'fill:#fff;width:100%;height:100%');
  svg.firstChild.setAttribute('width', w); svg.firstChild.setAttribute('height', h);
  svg.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
  // numbers to 1 decimal: smaller files, readable diffs
  return new XMLSerializer().serializeToString(svg).replace(/(\d+\.\d)\d+/g, '$1');
}

// ---------- geometry ----------
function segments(d) {   // M, L, H, V (absolute) to segments
  const tok = d.match(/[MLHVZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || [];
  const segs = []; let i = 0, cmd = 'M', x = 0, y = 0, sx = 0, sy = 0;
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === 'Z') { segs.push([x, y, sx, sy]); x = sx; y = sy; continue; }
    if (i >= tok.length) break;
    if (cmd === 'M') { x = sx = num(); y = sy = num(); cmd = 'L'; continue; }
    let nx = x, ny = y;
    if (cmd === 'L') { nx = num(); ny = num(); } else if (cmd === 'H') nx = num(); else if (cmd === 'V') ny = num(); else { i++; continue; }
    if (Math.hypot(nx - x, ny - y) > 0.01) segs.push([x, y, nx, ny]);
    x = nx; y = ny;
  }
  return segs;
}
// proper crossing of two segments, away from their ends (eps pixels): the point, or null
function cross(a, b, eps = 1.5) {
  const [x1, y1, x2, y2] = a, [x3, y3, x4, y4] = b;
  const den = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / den, u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / den;
  const la = Math.hypot(x2 - x1, y2 - y1), lb = Math.hypot(x4 - x3, y4 - y3);
  if (t * la <= eps || (1 - t) * la <= eps || u * lb <= eps || (1 - u) * lb <= eps) return null;
  return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
}
// length shared by two collinear horizontal or vertical segments
function overlap(a, b) {
  const H = s => Math.abs(s[1] - s[3]) < 0.5, V = s => Math.abs(s[0] - s[2]) < 0.5;
  if (H(a) && H(b) && Math.abs(a[1] - b[1]) < 1)
    return Math.min(Math.max(a[0], a[2]), Math.max(b[0], b[2])) - Math.max(Math.min(a[0], a[2]), Math.min(b[0], b[2]));
  if (V(a) && V(b) && Math.abs(a[0] - b[0]) < 1)
    return Math.min(Math.max(a[1], a[3]), Math.max(b[1], b[3])) - Math.max(Math.min(a[1], a[3]), Math.min(b[1], b[3]));
  return 0;
}
function segHitsBox(s, [x0, y0, x1, y1]) {   // Liang-Barsky
  let t0 = 0, t1 = 1; const dx = s[2] - s[0], dy = s[3] - s[1];
  for (const [p, q] of [[-dx, s[0] - x0], [dx, x1 - s[0]], [-dy, s[1] - y0], [dy, y1 - s[1]]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 < t1;
}
const boxesMeet = (a, b, m = 0) => a[0] + m < b[2] && b[0] + m < a[2] && a[1] + m < b[3] && b[1] + m < a[3];
const shrink = (b, m) => [b[0] + m, b[1] + m, b[2] - m, b[3] - m];

function measure(g, rows) {
  const P = new Map(g.persons.filter(p => !p.ghost).map(p => [p.id, p]));
  const asChild = new Map(g.persons.filter(p => p.ghost).map(p => [p.id, p]));   // where someone drawn twice is a child
  const childPos = id => asChild.get(id) || P.get(id);
  const sbox = (p, k = 1) => [p.x - p.half * k, p.y - p.half * k, p.x + p.half * k, p.y + p.half * k];
  // lines grouped by couple: a couple's line and the links to its children may touch or overlap each other
  const groups = new Map();
  for (const p of g.paths) {
    const key = p.couple.join('|');
    if (!groups.has(key)) groups.set(key, { members: new Set(p.couple), segs: [] });
    const G = groups.get(key);
    p.members.forEach(m => G.members.add(m));
    segments(p.d).forEach(s => G.segs.push(s));
  }
  const G = [...groups.values()];
  const m = {};
  // crossings and superpositions between two groups
  let crossings = 0, overlaps = 0;
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
    const pts = []; let ov = 0;
    for (const a of G[i].segs) for (const b of G[j].segs) {
      const c = cross(a, b);
      if (c && !pts.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 6)) pts.push(c);
      const o = overlap(a, b); if (o > 3) ov++;
    }
    crossings += pts.length; overlaps += ov ? 1 : 0;
  }
  m.crossings = crossings; m.overlaps = overlaps;
  // a line drawn over the symbol of someone who is not part of it
  let through = 0;
  for (const grp of G) for (const p of g.persons) {
    if (grp.members.has(p.id)) continue;
    if (grp.segs.some(s => segHitsBox(s, sbox(p, 0.8)))) through++;
  }
  m.through_symbol = through;
  // symbols and labels
  let so = 0;
  for (let i = 0; i < g.persons.length; i++) for (let j = i + 1; j < g.persons.length; j++)
    if (boxesMeet(sbox(g.persons[i]), sbox(g.persons[j]), 1)) so++;
  m.symbol_overlap = so;
  let lo = 0, ls = 0, ll = 0;
  for (let i = 0; i < g.labels.length; i++) for (let j = i + 1; j < g.labels.length; j++)
    if (g.labels[i].owner !== g.labels[j].owner && boxesMeet(g.labels[i].box, g.labels[j].box, 1)) lo++;
  for (const l of g.labels) {
    for (const p of g.persons) if (p.id !== l.owner && boxesMeet(l.box, sbox(p), 1)) ls++;
    for (const grp of G) if (!grp.members.has(l.owner) && grp.segs.some(s => segHitsBox(s, shrink(l.box, 1)))) ll++;
  }
  m.label_overlap = lo; m.label_on_symbol = ls; m.label_on_line = ll;
  // couples, generations, conventions
  const couples = new Map();
  g.dataset.forEach(p => { if (p.father && p.mother) couples.set(p.father + '|' + p.mother, [p.father, p.mother]); });
  let sep = 0, notLevel = 0, manRight = 0;
  for (const [fa, mo] of couples.values()) {
    const a = P.get(fa), b = P.get(mo);
    if (!a || !b) continue;
    if (Math.abs(a.y - b.y) > 1) notLevel++;
    const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
    if (g.persons.some(p => p !== a && p !== b && Math.abs(p.y - a.y) < 1 && p.x > lo + 1 && p.x < hi - 1)) sep++;
    if (a.x > b.x + 1) manRight++;
  }
  m.separated_couples = sep; m.partners_not_level = notLevel; m.man_right = manRight;
  let below = 0;
  for (const c of g.dataset) {
    if (!c.father) continue;
    const pc = childPos(c.id);
    for (const par of [c.father, c.mother]) if (pc && P.get(par) && pc.y <= P.get(par).y + 1) below++;
  }
  m.child_not_below = below;
  let inv = 0;   // birth order inside each full sibship (Bennett: the eldest on the left)
  for (const [fa, mo] of couples.values()) {
    const sib = g.dataset.filter(p => p.father === fa && p.mother === mo && p.yob && childPos(p.id)).map(p => [childPos(p.id).x, p.yob]);
    for (let i = 0; i < sib.length; i++) for (let j = 0; j < sib.length; j++)
      if (sib[i][0] < sib[j][0] && sib[i][1] > sib[j][1]) inv++;
  }
  m.sibling_order = inv;
  let tw = 0;   // twins of a sibship drawn side by side: no other sibling between them
  for (const [fa, mo] of couples.values()) {
    const sib = g.dataset.filter(p => p.father === fa && p.mother === mo && childPos(p.id));
    for (const kind of ['mz', 'dz']) {
      const xs = sib.filter(p => p.twin === kind).map(p => childPos(p.id).x);
      if (xs.length < 2) continue;
      const lo = Math.min(...xs), hi = Math.max(...xs);
      tw += sib.filter(p => p.twin !== kind && childPos(p.id).x > lo && childPos(p.id).x < hi).length;
    }
  }
  m.twins_apart = tw;
  const ids = new Set(g.persons.map(p => p.id));
  m.copies = g.persons.filter(p => p.ghost).length;
  m.missing = Math.max(0, rows.filter(r => !/^(SansEnfant|no children)$/i.test(r.Option)).length - ids.size);   // a person duplicated (Bennett) is drawn twice: counted once here
  const xs = g.persons.map(p => p.x), ys = g.persons.map(p => p.y);
  m.width = Math.round(Math.max(...xs) - Math.min(...xs)); m.height = Math.round(Math.max(...ys) - Math.min(...ys));
  m.people = g.persons.filter(p => !p.ghost).length;
  return m;
}

// ---------- run ----------
async function draw(browser, fx, mode) {
  const rows = JSON.parse(fs.readFileSync(path.join(FIX, fx.file), 'utf8'));
  const { ctx, page, errors, alerts } = await openTool(browser, url, 'fr');
  const logs = [];
  page.on('console', msg => logs.push(msg.text()));
  try {
    await page.evaluate(r => { hot.loadData(r); $('#loadFromHot').click(); }, rows);
    await page.waitForTimeout(800);
    if (mode === 'a4') {
      await page.evaluate(() => { if (!opts.a4) $('#a4_toggle').click(); });
      await page.waitForFunction(() => !window.a4Busy && opts.a4, null, { timeout: 30000 });
      await page.waitForTimeout(300);
    }
    // measured at scale 1: the drawing is fitted to the screen after loading, and text measured at
    // another scale differs by a pixel (font hinting)
    await page.evaluate(() => document.querySelector('#pedigree .diagram').setAttribute('transform', 'translate(0,0)'));
    const g = await page.evaluate(extract);
    const m = measure(g, rows);
    m.clash_logs = logs.filter(l => /CLASH/.test(l)).length;
    const svg = await page.evaluate(exportSvg);
    return { m, svg, errors: errors.concat(alerts) };
  } catch (e) {
    return { m: null, svg: null, errors: errors.concat(alerts, [String(e.message || e)]) };
  } finally { await ctx.close(); }
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sumDefects = m => m ? DEFECTS.reduce((s, k) => s + (m[k] || 0), 0) : Infinity;

function writeReports(results) {
  // README.md (GitHub) and index.html (local gallery, the SVGs inline)
  const head = '| # | Famille | Pers. | Mode | Croisements (cible) | Défauts | Détail |\n|---|---|---|---|---|---|---|\n';
  let md = '# Mesures de mise en page\n\nÉcrit par `node layout.js URL --update`. Défauts = somme de : ' +
    DEFECTS.map(k => LABELS[k]).join(', ') + '.\n\n' + head;
  let html = '<!doctype html><meta charset="utf-8"><title>GeneTree — arbres tests de mise en page</title><style>body{font:14px Arial,sans-serif;margin:20px;color:#222}' +
    'section{border-top:1px solid #ccc;padding:12px 0}h2{font-size:16px;margin:0 0 4px}.t{color:#555;margin:0 0 8px}.row{display:flex;gap:16px;flex-wrap:wrap}' +
    '.card{flex:1 1 560px;min-width:400px}.card img{max-width:100%;border:1px solid #ddd}.bad{color:#b00020;font-weight:bold}.ok{color:#1b7f3a;font-weight:bold}' +
    'table{border-collapse:collapse;font-size:12px}td{padding:1px 6px;border-bottom:1px solid #eee}</style><h1>GeneTree — arbres tests de mise en page</h1>';
  for (const fx of index) {
    html += '<section><h2>' + esc(fx.file.replace('.json', '')) + ' — ' + esc(fx.title) + '</h2><p class="t">' + esc(fx.tests) +
      ' — ' + fx.people + ' personnes, cible : ≤ ' + fx.target_crossings + ' croisement(s)</p><div class="row">';
    for (const mode of modes) {
      const r = results[fx.file] && results[fx.file][mode];
      const name = fx.file.replace('.json', '') + '.' + mode + '.svg';
      const m = r && r.m;
      const detail = m ? DEFECTS.concat(INFO).filter(k => m[k]).map(k => LABELS[k] + ' ' + m[k]).join(', ') : 'échec : ' + (r ? r.errors.join(' ; ') : '');
      md += '| ' + fx.file.slice(0, 2) + ' | [' + esc(fx.title) + '](' + name + ') | ' + fx.people + ' | ' + mode + ' | ' +
        (m ? m.crossings + ' (≤ ' + fx.target_crossings + ')' : '—') + ' | ' + (m ? sumDefects(m) : '—') + ' | ' + esc(detail) + ' |\n';
      html += '<div class="card"><b>' + (mode === 'a4' ? 'Format A4 (compact)' : 'Écran (normal)') + '</b> — ' +
        (m ? '<span class="' + (m.crossings + m.overlaps <= fx.target_crossings ? 'ok' : 'bad') + '">' + m.crossings + ' croisement(s), ' + m.overlaps +
          ' superposition(s)</span>, défauts ' + sumDefects(m) : '<span class="bad">échec</span>') +
        '<br><img src="' + name + '"><table>' + (m ? DEFECTS.concat(INFO).map(k => '<tr><td>' + LABELS[k] + '</td><td>' + m[k] + '</td></tr>').join('') : '') + '</table></div>';
    }
    html += '</div></section>';
  }
  fs.writeFileSync(path.join(OUT, 'README.md'), md);
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const baseFile = path.join(BASE, 'baseline.json');
  const baseline = fs.existsSync(baseFile) ? JSON.parse(fs.readFileSync(baseFile, 'utf8')) : {};
  const browser = await chromium.launch();
  const results = {}; let failed = 0, improved = 0, onTarget = 0, total = 0;
  for (const fx of index) {
    results[fx.file] = {};
    for (const mode of modes) {
      const r = await draw(browser, fx, mode);
      results[fx.file][mode] = r;
      total++;
      if (r.svg) fs.writeFileSync(path.join(OUT, fx.file.replace('.json', '') + '.' + mode + '.svg'), r.svg);
      const b = baseline[fx.file] && baseline[fx.file][mode];
      const tag = fx.file.replace('.json', '') + ' [' + mode + ']';
      if (!r.m) { failed++; console.log('FAIL  ' + tag + ' : ' + r.errors.join(' ; ')); continue; }
      if (r.m.crossings + r.m.overlaps <= fx.target_crossings) onTarget++;
      const worse = b ? DEFECTS.filter(k => (r.m[k] || 0) > (b[k] || 0)) : [];
      const better = b ? DEFECTS.filter(k => (r.m[k] || 0) < (b[k] || 0)) : [];
      if (better.length) improved++;
      const line = tag + ' : défauts ' + sumDefects(r.m) + (b ? ' (référence ' + sumDefects(b) + ')' : '') +
        ', croisements ' + r.m.crossings + '/' + fx.target_crossings + (r.errors.length ? ', erreurs : ' + r.errors.join(' ; ') : '');
      if (!update && worse.length) { failed++; console.log('FAIL  ' + line + ' — pire : ' + worse.map(k => LABELS[k] + ' ' + b[k] + '→' + r.m[k]).join(', ')); }
      else console.log((better.length && !update ? 'MIEUX ' : 'ok    ') + line);
    }
  }
  await browser.close();
  writeReports(results);
  if (update) {
    const out = {};
    for (const [f, byMode] of Object.entries(results)) { out[f] = Object.assign({}, baseline[f] || {}); for (const [mode, r] of Object.entries(byMode)) if (r.m) out[f][mode] = r.m; }
    fs.writeFileSync(baseFile, JSON.stringify(Object.assign({}, baseline, out), null, 1) + '\n');
  }
  console.log('\n' + (total - failed) + '/' + total + ' sans régression, ' + improved + ' améliorés, ' + onTarget + '/' + total + ' à la cible de croisements' +
    (update ? ' — référence écrite dans layout-baseline/' : ' — galerie : layout-output/index.html'));
  process.exit(failed ? 1 : 0);
})();
