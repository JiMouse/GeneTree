// The text of a letter (.txt, Word .docx and .doc, PDF), for the family history in free text (tool.html) and
// for the free text of the HPO signs (js/phenotype-ui.js). The file is read in this browser: nothing
// is sent, and the file is not kept.
//
//   GeneTreeTextFile.read(file)          -> Promise of { text, unread: [pages of a PDF without text] };
//                                           refused: an Error whose `code` is a key of MESSAGES
//   GeneTreeTextFile.load(files, target) reads the files and adds their text to a box, with messages
//   GeneTreeTextFile.bind(selector, target) the same for the files dropped on a box
//
// Word: the .docx is a zip of XML, opened with the browser's own DecompressionStream, no library.
// Word 97 to 2003: the .doc is read by js/old-word.js.
// PDF: PDF.js (package/vendor/pdfjs/), downloaded from GeneTree's own site at the first PDF only.
// A PDF has lines, not paragraphs: joinLines() puts them back together, otherwise "un cancer du"
// and "sein" are read as two sentences.
(function (root) {
  'use strict';

  var MAX_SIZE = 20 * 1024 * 1024, MAX_PAGES = 50, MAX_XML = 60 * 1024 * 1024;

  function fail(code, detail) { var e = new Error(code + (detail ? ': ' + detail : '')); e.code = code; return e; }

  // ------------------------------------------------------------------ .txt

  // UTF-8, UTF-16 with its mark, otherwise the encoding of Windows ("Texte (ANSI)")
  function decodeText(bytes) {
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  // ------------------------------------------------------------------ .docx

  async function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') throw fail('browser');
    var stream;
    try { stream = new DecompressionStream('deflate-raw'); } catch (e) { throw fail('browser'); }
    var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [], size = 0;
    for (;;) {
      var step = await reader.read();
      if (step.done) break;
      size += step.value.length;
      if (size > MAX_XML) { reader.cancel(); throw fail('size'); }
      parts.push(step.value);
    }
    var out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }

  // The files of a zip, read from its directory (at the end): { name: function () -> Promise of its bytes };
  // `raw` of each: as it is kept in the zip, for js/docx-template.js to write it again unchanged
  function unzip(bytes) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length - 22, files = {};
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw fail('damaged');
    var count = view.getUint16(end + 10, true), p = view.getUint32(end + 16, true);
    for (var i = 0; i < count; i++) {
      if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw fail('damaged');
      (function (p) {
        var method = view.getUint16(p + 10, true), size = view.getUint32(p + 20, true), local = view.getUint32(p + 42, true);
        var name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + view.getUint16(p + 28, true)));
        files[name] = async function () {
          var start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
          var data = bytes.subarray(start, start + size);
          if (method === 0) return data;
          if (method !== 8) throw fail('damaged');
          return inflate(data);
        };
        files[name].raw = function () {
          var start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
          return { method: method, crc: view.getUint32(p + 16, true), length: view.getUint32(p + 24, true), data: bytes.subarray(start, start + size) };
        };
      })(p);
      p += 46 + view.getUint16(p + 28, true) + view.getUint16(p + 30, true) + view.getUint16(p + 32, true);
    }
    return files;
  }

  // The words of the letter: neither what a tracked change removed, nor the hidden text, nor the grey
  // prompt of a field left empty, nor the headers, footers, notes and comments.
  var SKIP = { del: 1, moveFrom: 1, Fallback: 1, instrText: 1, delText: 1, pPr: 1, sectPr: 1, tblPr: 1, tcPr: 1, trPr: 1 };
  function kids(node, name) { return Array.prototype.filter.call(node.childNodes, function (k) { return k.nodeType === 1 && (!name || k.localName === name); }); }
  function kid(node, name) { return node && kids(node, name)[0]; }
  function isOn(node) {   // <w:vanish/>, but not <w:vanish w:val="0"/>
    return !!node && !Array.prototype.some.call(node.attributes, function (a) { return a.localName === 'val' && /^(0|false|off)$/.test(a.value); });
  }
  function paragraphText(p) {
    var line = '', boxes = [];
    (function walk(node) {
      kids(node).forEach(function (k) {
        var n = k.localName;
        if (SKIP[n]) return;
        if (n === 'r' && isOn(kid(kid(k, 'rPr'), 'vanish'))) return;
        if (n === 'sdt' && isOn(kid(kid(k, 'sdtPr'), 'showingPlcHdr'))) return;
        if (n === 't') line += k.textContent;
        else if (n === 'tab') line += '\t';
        else if (n === 'br' || n === 'cr') line += '\n';
        else if (n === 'noBreakHyphen') line += '-';
        else if (n === 'txbxContent') boxes.push(blockText(k));   // a text box: after the paragraph it is fixed to
        else walk(k);
      });
    })(p);
    var pr = kid(p, 'pPr');
    if (kid(pr, 'numPr') && line.trim()) line = '- ' + line;
    return [line].concat(boxes).join('\n');
  }
  function blockText(node) {
    var out = [];
    kids(node).forEach(function (k) {
      var n = k.localName;
      if (SKIP[n]) return;
      if (n === 'p') out.push(paragraphText(k));
      else if (n === 'tbl') out.push(tableText(k));
      else if (n === 'sdt') { if (!isOn(kid(kid(k, 'sdtPr'), 'showingPlcHdr'))) out.push(blockText(kid(k, 'sdtContent') || k)); }
      else if (kids(k).length && n !== 'sdtPr') { var t = blockText(k); if (t) out.push(t); }
    });
    return out.join('\n');
  }
  // One line per row, its cells separated by a tab; a table of one column (a frame): its paragraphs
  function tableText(tbl) {
    return kids(tbl, 'tr').map(function (tr) {
      var cells = kids(tr, 'tc').map(blockText);
      return cells.length < 2 ? cells.join('') : cells.map(function (c) { return c.trim().replace(/\s*\n\s*/g, ' '); }).join('\t').trim();
    }).join('\n');
  }
  async function readDocx(bytes) {
    var files = unzip(bytes), main = files['word/document.xml'];
    if (!main) throw fail('type');
    var xml = new DOMParser().parseFromString(new TextDecoder().decode(await main()), 'application/xml');
    var body = kid(xml.documentElement, 'body');
    if (!body) throw fail('damaged');
    return blockText(body);
  }

  // ------------------------------------------------------------------ PDF: from lines to paragraphs

  // "grand-" at the end of a line, "mère" on the next: the hyphen is part of the word
  var COMPOUND = /(?:^|[^\p{L}])(?:grands?|arri[èe]re|demi|beau|beaux|belles?|petite?s?|non|peut|apr[èe]s|sous|vingt|trente|quarante|cinquante|soixante|quatre|dix|half|step|great|self|follow|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|first|third|two|three|high|short|early|(?:vingt|trente|quarante|cinquante|soixante)-et|c['’]est|c['’]est-[àa]|celui|celle|ceux)$/iu;
  var SECOND_PART = /^(?:in-laws?\b|laws?\b|degree\b|trimester\b|onset\b|old\b)/;   // "mother-" "in-law", "second-" "degree"
  var NEW_ITEM = /^(?:[\ue000-\uf8ff]|G[PM][PM]\b|[-–—•●▪◦*·○■□☐☒✓]\s|\(?\d{1,2}[.)]\s|[A-ZÀ-Ý][^.:;,]{0,40}?\s?:(?:\s|$))/;   // a bullet (Word's come as private characters), "GPP …", "2)", "Mère : …"
  var PAGE_NUMBER = /^(?:page\s*)?\d{1,3}(?:\s*(?:\/|sur|of|de)\s*\d{1,3})?$/i;

  function median(list) { var s = list.slice().sort(function (a, b) { return a - b; }); return s.length ? s[s.length >> 1] : 0; }

  // Left out: the page numbers, and what is printed at the same place on several pages. At the top (letterhead)
  // the first one is kept, it may name the patient; at the bottom none is, it would cut the sentence that goes
  // on to the next page.
  function withoutRepeats(pages) {
    var count = {}, seen = {};
    var marked = pages.map(function (page) {
      var sorted = page.slice().sort(function (a, b) { return b.y - a.y; });
      return page.map(function (l) {
        var rank = sorted.indexOf(l), fromEnd = sorted.length - 1 - rank, s = l.s.trim();
        var m = { line: l, top: rank < 4 && rank < fromEnd, end: rank === 0 || fromEnd === 0, s: s, key: '' };
        if (rank < 4 || fromEnd < 4) {
          m.key = s.replace(/\bpage\s*\d+.*$/i, '') + '|' + Math.round(l.y / 4);
          count[m.key] = (count[m.key] || 0) + 1;
        }
        return m;
      });
    });
    return marked.map(function (page) {
      return page.filter(function (m) {
        if (!m.key) return true;
        if (PAGE_NUMBER.test(m.s) && (/^page\b/i.test(m.s) || (m.end && pages.length > 1))) return false;
        if (count[m.key] < 2) return true;
        var first = m.top && !seen[m.key];
        seen[m.key] = true;
        return first;
      }).map(function (m) { return m.line; });
    });
  }

  // pages: [[{ s, x (left), r (right), y (baseline, upwards), h (height) }]], the lines as printed.
  // A line that goes to the right edge of its column is followed by the next one, unless that one
  // starts an item; the others end as printed.
  function joinLines(pages) {
    pages = withoutRepeats(pages.map(function (page) { return page.filter(function (l) { return l.s.trim(); }); }));
    var out = '', last = null;
    pages.forEach(function (page) {
      var gaps = [];
      page.forEach(function (l, i) { var g = i ? page[i - 1].y - l.y : 0; if (g > 0 && g < 4 * l.h) gaps.push(g); });
      var pitch = median(gaps);
      var column = page.map(function (l) { return page.filter(function (c) { return Math.abs(c.x - l.x) <= 4 * l.h; }); });
      var full = page.map(function (l, i) {   // the first word of the next line had no room left
        var next = page[i + 1];
        if (!next || l.s.trim().length < 30) return false;
        var edge = Math.max.apply(null, column[i].map(function (c) { return c.r; }));
        var first = next.s.trim().split(/\s/)[0];
        var word = first.length * (next.r - next.x) / Math.max(1, next.s.trim().length) * (/^[\p{Lu}\d\W]+$/u.test(first) ? 1.4 : 1);   // capitals are wider
        return l.r + word + 0.25 * l.h > edge - 0.5 * l.h;
      });
      var goesOn = function (s) { return /^[\p{Ll}\d(«"–—-]/u.test(s.trim()); };
      var near = function (i) {
        var a = page[i], b = page[i + 1], g = a.y - b.y;
        return g > 0 && g <= 1.35 * pitch && Math.abs(a.x - b.x) <= 4 * a.h;
      };
      // a column where a sentence goes on from one line to the next is running text, not a list
      var running = page.map(function (l, i) {
        return column[i].some(function (c) { var j = page.indexOf(c); return full[j] && near(j) && /^\p{Ll}/u.test(page[j + 1].s.trim()); });
      });
      page.forEach(function (l, i) {
        var s = l.s.replace(/^[ \u00a0]+|\s+$/g, '').replace(/[ \u00a0]+/g, ' '), between = last ? '\n' : '';
        if (last) {
          var item = NEW_ITEM.test(s), a = page[i - 1];
          // "son frère – né en 1950 / – a deux filles": a dash alone in its column, after a sentence not ended, is no bullet
          if (item && a && full[i - 1] && /^[-–—]\s/.test(s) && !/[.:;]$/.test(last) && column[i].filter(function (c) { return /^\s*[-–—]\s/.test(c.s); }).length < 2) item = false;
          if (/[\t|]/.test(s) || /[\t|]/.test(last) || l.row || (a && a.row)) item = true;   // the rows of a table
          var cut = /\p{L}-$/u.test(last) && /^\p{L}/u.test(s) && !item;
          if (a && near(i - 1)) {
            if (cut) between = '-';
            else if (!item && full[i - 1] && (goesOn(s) || running[i - 1] || (last.length > 70 && /[\p{L},]$/u.test(last)))) between = ' ';
          } else if (cut && /^\p{Ll}/u.test(s)) between = '-';
          else if (!a || l.y > a.y) between = /^\p{Ll}/u.test(s) && !/[.:;!?]$/.test(last) ? ' ' : '\n';   // next page, next column
          else if (pitch && a.y - l.y > 1.45 * pitch && !(a.row && l.row)) between = '\n\n';
          if (between === '-') {
            if (/^\p{Ll}/u.test(s) && !COMPOUND.test(last.slice(0, -1)) && !SECOND_PART.test(s)) out = out.slice(0, -1);
            between = '';
          }
        }
        out += between + s;
        last = s;
      });
    });
    return out;
  }

  // The pieces of text of a page, as PDF.js gives them -> its lines, the rows of its tables on one line each
  function linesOf(items) {
    var lines = [], l = null;
    items.forEach(function (it) {
      if (typeof it.str !== 'string') return;
      var t = it.transform, x = t[4], y = t[5], h = it.height || Math.hypot(t[2], t[3]) || 10;
      if (!it.str.trim()) { if (l && it.str && !it.hasEOL) l.space = true; return; }
      if (Math.abs(t[1]) > Math.abs(t[0]) * 0.2) return;            // written aslant or upwards: a watermark, a margin
      var same = l && Math.abs(l.y - y) < 0.5 * Math.max(l.h, h) && x >= l.r - 0.3 * h;   // also a cell on the right, "2" and its raised "e"
      if (same) {
        var gap = x - l.r, cell = l.cells[l.cells.length - 1];
        if (gap > 0.9 * h) { cell = { s: '', x: x, y: l.y, h: h, far: gap > 1.8 * h }; l.cells.push(cell); }
        cell.s += ((gap > 0.12 * h || l.space) && cell.s && !/\s$/.test(cell.s) && !/^\s/.test(it.str) ? ' ' : '') + it.str;
        cell.r = l.r = x + it.width; l.h = Math.max(l.h, h);
      } else {
        l = { x: x, r: x + it.width, y: y, h: h };
        l.cells = [{ s: it.str, x: x, y: y, h: h, r: l.r, far: true }];
        lines.push(l);
      }
      l.space = false;
    });
    lines.forEach(function (l) { l.s = l.cells.map(function (c, i) { return (i ? (c.far ? '\t' : ' ') : '') + c.s.trim(); }).join(''); });
    return withTables(lines);
  }

  // A PDF knows no table, only words at places, cell after cell: the lines of a cell go down, then the next cell
  // starts again at the top of the row. Each row becomes one line, each cell under its column: an empty cell stays
  // empty, otherwise the age of the next column would be read in its place.
  function withTables(lines) {
    var rows = [], i = 0;
    var level = function (a, b) { return Math.abs(a.y - b.y) < 0.5 * Math.max(a.h, b.h); };
    var under = function (l, c) { var g = c.last - l.y; return l.cells.length === 1 && Math.abs(l.x - c.x) < 0.5 * l.h && g > 0.5 * l.h && g < 1.8 * l.h; };
    while (i < lines.length) {
      var top = lines[i], row = { from: i, y: top.y, h: top.h, cells: top.cells.map(function (c) { return { s: c.s.trim(), x: c.x, r: c.r, far: c.far, last: top.y }; }) };
      i++;
      for (;;) {
        var cell = row.cells[row.cells.length - 1], j = i;
        while (j < lines.length && under(lines[j], { x: cell.x, last: j === i ? cell.last : lines[j - 1].y })) j++;
        var next = lines[j], goesUp = next && level(next, row) && next.x > cell.x + next.h;
        if (!goesUp && (row.cells.length < 2 || !row.up)) break;      // plain lines one under the other
        for (; i < j; i++) { cell.s += (/\p{L}-$/u.test(cell.s) ? '' : ' ') + lines[i].s.trim(); cell.last = lines[i].y; cell.r = Math.max(cell.r, lines[i].r); }
        if (!goesUp) break;
        row.up = true;
        next.cells.forEach(function (c) { row.cells.push({ s: c.s.trim(), x: c.x, r: c.r, far: true, last: next.y }); });
        i++;
      }
      row.to = i;
      rows.push(row);
    }
    var out = [];
    for (var k = 0; k < rows.length; k++) {
      var end = k;
      while (end < rows.length && rows[end].cells.length > 1) {
        end++;
        // a row with its first cell only, between two others
        if (rows[end] && rows[end].cells.length === 1 && rows[end + 1] && rows[end + 1].cells.length > 1 && Math.abs(rows[end].cells[0].x - rows[k].cells[0].x) < 0.5 * rows[end].h && rows[end].to - rows[end].from === 1) end++;
      }
      var table = rows.slice(k, end), columns = columnsOf(table);
      if (!columns) {
        for (var n = rows[k].from; n < rows[k].to; n++) out.push(lines[n]);
        continue;
      }
      table.forEach(function (r) { out.push({ s: inColumns(r, columns), x: r.cells[0].x, r: Math.max.apply(null, r.cells.map(function (c) { return c.r; })), y: r.y, h: r.h, row: true }); });
      k = end - 1;
    }
    return out;
  }
  // The left of each column, from the row with the most cells; null when these rows are no table (a single one,
  // two columns of text, the wide spaces of justified lines)
  function columnsOf(table) {
    if (table.length < 2) return null;
    var far = function (r) { return r.cells.filter(function (c) { return c.far; }); }, best = [];
    table.forEach(function (r) { if (far(r).length > best.length) best = far(r); });
    if (best.length < 2) return null;
    var shared = best.slice(1).some(function (c) {
      return table.filter(function (r) { return r.cells.some(function (d) { return Math.abs(d.x - c.x) < 0.5 * r.h; }); }).length > 1;
    });
    return shared || best.length > 2 ? best.map(function (c) { return c.x; }) : null;
  }
  function inColumns(r, columns) {
    var cells = [];
    r.cells.forEach(function (c) {
      var ofColumn = columns.some(function (x) { return Math.abs(x - c.x) < 0.5 * r.h; });
      if (c.far || ofColumn || !cells.length) cells.push({ s: c.s, x: c.x }); else cells[cells.length - 1].s += ' ' + c.s;
    });
    if (cells.length > columns.length) return cells.map(function (c) { return c.s; }).join('\t');
    var out = columns.map(function () { return ''; }), from = 0;
    cells.forEach(function (c, k) {
      var best = from, last = columns.length - (cells.length - k);   // room left for the cells that follow
      for (var j = from; j <= last; j++) if (Math.abs(columns[j] - c.x) < Math.abs(columns[best] - c.x)) best = j;
      out[best] = c.s; from = best + 1;
    });
    return out.join('\t');
  }

  var pdfjs = null;
  var SELF = root.document && document.currentScript ? document.currentScript.src : '';
  function pdfLibrary() {
    if (!pdfjs) {
      var at = new URL('../package/vendor/pdfjs/', SELF || document.baseURI);
      pdfjs = import(new URL('pdf.min.mjs', at).href).then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', at).href;
        return lib;
      }).catch(function (e) { pdfjs = null; console.error(e); throw fail('library'); });
    }
    return pdfjs;
  }
  async function readPdf(bytes) {
    var lib = await pdfLibrary(), task = lib.getDocument({ data: bytes, isEvalSupported: false, useWasm: false });
    try {
      var doc;
      try { doc = await task.promise; }
      catch (e) { throw fail(e && e.name === 'PasswordException' ? 'password' : 'damaged', e && e.message); }
      if (doc.numPages > MAX_PAGES) throw fail('pages');
      var pages = [], unread = [];
      for (var n = 1; n <= doc.numPages; n++) {
        var page = await doc.getPage(n), lines = linesOf((await page.getTextContent()).items);
        if (!lines.length) {                                        // an image and no text: a scanned page, not a blank one
          var ops = (await page.getOperatorList()).fnArray;
          if ([lib.OPS.paintImageXObject, lib.OPS.paintInlineImageXObject, lib.OPS.paintImageMaskXObject].some(function (o) { return ops.indexOf(o) >= 0; })) unread.push(n);
        }
        pages.push(lines);
      }
      var text = joinLines(pages);
      if (!/\p{L}{2}/u.test(text)) throw fail(unread.length ? 'scan' : 'empty');
      // letters without their code in the file: unreadable once copied, even from a PDF reader
      if ((text.match(/[\ufffd\ue000-\uf8ff\u0000-\u0008]/g) || []).length > 0.1 * text.length) throw fail('scan');
      return { text: text, unread: unread };
    } finally { task.destroy(); }
  }

  // ------------------------------------------------------------------ one file

  function tidy(text) {
    return text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/[\u00ad\u200b\u0000]/g, '').replace(/[ \t\u00a0]+\n/g, '\n').replace(/^[ \t]*[\ue000-\uf8ff]\s*/gm, '- ').replace(/\n{3,}/g, '\n\n').trim();
  }
  // By what the file holds, then by its name: a PDF renamed .txt is still a PDF
  async function read(file) {
    if (file.size > MAX_SIZE) throw fail('size');
    var bytes = new Uint8Array(await file.arrayBuffer()), name = String(file.name || '').toLowerCase(), result;
    var starts = function (list) { return list.every(function (b, i) { return bytes[i] === b; }); };
    var head = String.fromCharCode.apply(null, bytes.subarray(0, 1024));
    if (/%PDF-/.test(head)) result = await readPdf(bytes);
    else if (starts([0xD0, 0xCF, 0x11, 0xE0])) result = { text: root.GeneTreeOldWord(bytes) };   // .doc; also a .docx with a password, refused there
    else if (starts([0x50, 0x4B, 3, 4])) result = { text: await readDocx(bytes) };
    else if (/^\{\\rtf/.test(head)) throw fail('doc');
    else if (/\.(txt|text|md)$/.test(name) || /^text\/plain/.test(file.type || '')) result = { text: decodeText(bytes) };
    else throw fail(/\.(pdf|docx)$/.test(name) ? 'damaged' : 'type');
    var text = tidy(result.text);
    if (!text) throw fail('empty');
    return { text: text, unread: result.unread || [] };
  }

  // ------------------------------------------------------------------ the messages, and the box

  var MESSAGES = {
    fr: {
      reading: 'Lecture de « {name} »…',
      done: '« {name} » chargé. Relisez le texte{next}.',
      added: '« {name} » ajouté à la suite du texte déjà présent : vérifiez qu\'il s\'agit du même patient. Relisez le texte{next}.',
      unread: ' Attention : aucun texte dans la page {pages} (page scannée ?), à lire vous-même.',
      unreadMany: ' Attention : aucun texte dans les pages {pages} (pages scannées ?), à lire vous-même.',
      type: '« {name} » : format non reconnu. Formats lus : PDF, Word (.docx, .doc) et .txt.',
      doc: '« {name} » : RTF, ou Word 95 et plus ancien. Ouvrez-le dans Word, puis « Enregistrer sous » au format .docx.',
      password: '« {name} » est protégé par un mot de passe : enregistrez-en une copie sans mot de passe.',
      scan: '« {name} » ne contient pas de texte lisible : c\'est sans doute un document scanné. Copiez-le après une reconnaissance de texte (OCR), ou dictez-le.',
      empty: '« {name} » ne contient aucun texte.',
      damaged: '« {name} » ne peut pas être lu : le fichier semble abîmé.',
      size: '« {name} » est trop gros (20 Mo au plus).',
      pages: '« {name} » est trop long (50 pages au plus).',
      library: 'Le lecteur de PDF n\'a pas pu être chargé. Vérifiez la connexion, ou utilisez un navigateur récent.',
      browser: 'Ce navigateur est trop ancien pour lire un fichier Word : copiez et collez le texte.',
      error: '« {name} » n\'a pas pu être lu.'
    },
    en: {
      reading: 'Reading "{name}"…',
      done: '"{name}" loaded. Read the text through{next}.',
      added: '"{name}" added after the text already there: check that it is the same patient. Read the text through{next}.',
      unread: ' Warning: no text on page {pages} (scanned?), read it yourself.',
      unreadMany: ' Warning: no text on pages {pages} (scanned?), read them yourself.',
      type: '"{name}": unknown format. Formats read: PDF, Word (.docx, .doc) and .txt.',
      doc: '"{name}": RTF, or Word 95 and older. Open it in Word, then "Save as" .docx.',
      password: '"{name}" is protected by a password: save a copy without it.',
      scan: '"{name}" holds no readable text: it is probably a scanned document. Copy it after text recognition (OCR), or dictate it.',
      empty: '"{name}" holds no text.',
      damaged: '"{name}" cannot be read: the file seems damaged.',
      size: '"{name}" is too big (20 MB at most).',
      pages: '"{name}" is too long (50 pages at most).',
      library: 'The PDF reader could not be loaded. Check the connection, or use a recent browser.',
      browser: 'This browser is too old to read a Word file: copy and paste the text.',
      error: '"{name}" could not be read.'
    }
  };
  function message(code, language, values) {
    var set = MESSAGES[language === 'fr' ? 'fr' : 'en'];
    return (set[code] || set.error).replace(/\{(\w+)\}/g, function (m, k) { return values[k] == null ? '' : values[k]; });
  }

  // target: { language() 'fr' | 'en', get() the text of the box, set(text, from) writes it (`from`: where the
  // new part starts), say(message, kind) kind '' | 'ok' | 'warn' | 'error', next: what to do then ({fr, en}),
  // ticket() a value that changes when the box is emptied or shows another person: the text read
  // meanwhile is then dropped, never put in the wrong place }
  async function load(files, target) {
    files = Array.prototype.slice.call(files || []);
    var ticket = target.ticket(), said = [], kind = 'ok';
    for (var i = 0; i < files.length; i++) {
      var values = { name: files[i].name, next: (target.next || {})[target.language()] || '' };
      target.say(said.concat(message('reading', target.language(), values)).join(' '), '');
      try {
        var got = await read(files[i]);
        if (target.ticket() !== ticket) return;
        var before = String(target.get() || '').replace(/\s+$/, '');
        target.set((before ? before + '\n\n' : '') + got.text, before ? before.length + 2 : 0);
        values.pages = got.unread.join(', ');
        said.push(message(before ? 'added' : 'done', target.language(), values) +
          (got.unread.length ? message(got.unread.length > 1 ? 'unreadMany' : 'unread', target.language(), values) : ''));
        if (got.unread.length && kind === 'ok') kind = 'warn';
      } catch (e) {
        if (target.ticket() !== ticket) return;
        if (!e.code || !MESSAGES.fr[e.code]) console.error(e);
        said.push(message(e.code, target.language(), values));
        kind = 'error';
      }
    }
    if (files.length) target.say(said.join(' '), kind);
  }

  // A PED file: family, person, father, mother, sex (0 to 2), status (0 to 2, -9), separated by tabs or spaces. Not a letter, and
  // not read by the tool, which says so (js/main_front.js)
  function isPed(text) { return /^\S{1,40}[\t ]+\S{1,40}[\t ]+\S{1,40}[\t ]+\S{1,40}[\t ]+[0-2][\t ]+(?:-9|[0-2])[\t ]*(?:\r?\n|$)/.test(String(text)); }

  // A letter, or a family file (GeneTree, FHIR, CanRisk, BOADICEA, GEDCOM)? A CanRisk file is a .txt too: its first line tells.
  async function isLetter(file) {
    var name = String(file.name || '').toLowerCase();
    if (/\.(pdf|docx|docm|doc)$/.test(name)) return true;
    if (!/\.(txt|text|md)$/.test(name)) return false;
    var start = decodeText(new Uint8Array(await file.slice(0, 400).arrayBuffer())).replace(/^\ufeff/, '').trim();
    return !/^(##|BOADICEA|0 HEAD|[\[{])/.test(start) && !isPed(start);
  }

  // A file dropped on the box is loaded (without this the browser opens it in place of the page)
  function bind($holder, selector, target) {
    var hasFiles = function (e) { var d = e.originalEvent.dataTransfer; return d && Array.prototype.indexOf.call(d.types || [], 'Files') >= 0 ? d : null; };
    $holder.on('dragover', selector, function (e) {
      var d = hasFiles(e);
      if (d) { e.preventDefault(); d.dropEffect = 'copy'; }
    }).on('drop', selector, function (e) {
      var d = hasFiles(e);
      if (d) { e.preventDefault(); load(d.files, target); }
    });
  }

  var api = { unzip: unzip, read: read, load: load, bind: bind, isLetter: isLetter, isPed: isPed, joinLines: joinLines, linesOf: linesOf, decodeText: decodeText, tidy: tidy, MESSAGES: MESSAGES, ACCEPT: '.pdf,.docx,.docm,.doc,.txt' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;   // Node tests
  else root.GeneTreeTextFile = api;
})(typeof window !== 'undefined' ? window : this);
