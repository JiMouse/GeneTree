// A Word template (.docx, .dotx) with tags between double braces, {{nom}}, filled in this browser: nothing is sent.
//
//   GeneTreeDocx.read(bytes)               -> Promise of { tags: [every tag, as written between the braces, in the order of the letter],
//                                             passages: [{ title, lead, text, other }] }: the words of each passage, those after {{sinon}}
//                                             (undefined without one), and the start of its sentence when it is inside one
//   GeneTreeDocx.fill(bytes, value, keep)  -> Promise of { blob, tags: [], missing: [], byDefault: [] }
//     value(tag) -> { text } | { text, byDefault: true } | { missing: true }
//     keep(title) -> true when the passage is kept
//
// A passage kept or left out: {{si Lynch}} ... {{sinon}} ... {{fin}}, or {{if Lynch}} ... {{else}} ... {{end}}. Each of the
// three alone in its paragraph (they leave with their paragraph), or all in the same paragraph. One may hold another.
//
// The tags are filled in the body, the tables, the text boxes, the headers, the footers and the notes, and take the
// look of the words around them. A tag without a value stays in the letter, on yellow: a blank would not be seen.
// Everything else of the file (styles, images, logo) is copied as it is.
(function (root) {
  'use strict';

  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
  var XML = 'http://www.w3.org/XML/1998/namespace';
  var PARTS = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
  var TAG = /\{\{\s*([^{}]{1,500}?)\s*\}\}/g;
  var AFTER_HIGHLIGHT = /^(?:u|effect|bdr|shd|fitText|vertAlign|rtl|cs|em|lang|eastAsianLayout|specVanish|oMath|rPrChange)$/;   // the order Word wants in <w:rPr>

  var BLOCK = /^(?:(?:si|if)\s+([\s\S]+)|(sinon|else)|(fin|end))$/i;

  function fail(code) { var e = new Error(code); e.code = code; return e; }

  // ------------------------------------------------------------------ zip

  var CRC = null;
  function crc32(bytes) {
    if (!CRC) CRC = Array.from({ length: 256 }, function (_, n) { for (var k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  async function deflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return { method: 8, crc: crc32(bytes), length: bytes.length, data: new Uint8Array(await new Response(stream).arrayBuffer()) };
  }
  // files: [{ name, raw: { method, crc, length, data } }]
  function zip(files) {
    var parts = [], directory = [], at = 0;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), r = f.raw;
      var header = function (size, signature, o) {
        var b = new Uint8Array(size), v = new DataView(b.buffer);
        v.setUint32(0, signature, true);
        v.setUint16(4, 20, true);
        if (o === 6) v.setUint16(6, 20, true);
        else o = 4;
        v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, r.method, true);
        v.setUint16(o + 8, 0x21, true);                               // 1 January 1980, as Word writes it
        v.setUint32(o + 10, r.crc, true); v.setUint32(o + 14, r.data.length, true); v.setUint32(o + 18, r.length, true);
        v.setUint16(o + 22, name.length, true);
        if (size === 46) v.setUint32(42, at, true);
        return b;
      };
      directory.push(header(46, 0x02014b50, 6), name);
      parts.push(header(30, 0x04034b50), name, r.data);
      at += 30 + name.length + r.data.length;
    });
    var size = directory.reduce(function (n, b) { return n + b.length; }, 0), end = new Uint8Array(22), v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
    v.setUint32(12, size, true); v.setUint32(16, at, true);
    return new Blob(parts.concat(directory, [end]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  // ------------------------------------------------------------------ the words of a paragraph

  function up(node, name) { while (node && node.localName !== name) node = node.parentNode; return node; }
  // its <w:t>, not those of the paragraphs of a text box inside it, nor what a tracked change removed
  function textsOf(p) {
    return Array.prototype.filter.call(p.getElementsByTagNameNS(W, 't'), function (t) {
      if (up(t, 'p') !== p) return false;
      for (var n = t.parentNode; n && n !== p; n = n.parentNode) if (n.localName === 'del' || n.localName === 'moveFrom') return false;
      return true;
    });
  }
  function element(doc, name) { return doc.createElementNS(W, 'w:' + name); }
  function setText(t, s) { t.textContent = s; t.setAttributeNS(XML, 'xml:space', 'preserve'); }
  function look(run) { return Array.prototype.filter.call(run.childNodes, function (k) { return k.localName === 'rPr'; })[0]; }

  // The run of <w:t> cut in two at `offset`: returns the second one
  function splitRun(t, offset) {
    var run = up(t, 'r'), next = run.cloneNode(false), rPr = look(run), rest = t.cloneNode(false);
    if (rPr) next.appendChild(rPr.cloneNode(true));
    setText(rest, t.textContent.slice(offset));
    next.appendChild(rest);
    while (t.nextSibling) next.appendChild(t.nextSibling);
    setText(t, t.textContent.slice(0, offset));
    run.parentNode.insertBefore(next, run.nextSibling);
    return next;
  }
  function newRun(like, text, yellow) {
    var doc = like.ownerDocument, run = element(doc, 'r'), rPr = look(like);
    rPr = rPr ? rPr.cloneNode(true) : null;
    if (yellow) {
      rPr = rPr || element(doc, 'rPr');
      Array.prototype.slice.call(rPr.childNodes).forEach(function (k) { if (k.localName === 'highlight') rPr.removeChild(k); });
      var mark = element(doc, 'highlight'), before = Array.prototype.filter.call(rPr.childNodes, function (k) { return AFTER_HIGHLIGHT.test(k.localName); })[0];
      mark.setAttributeNS(W, 'w:val', 'yellow');
      rPr.insertBefore(mark, before || null);
    }
    if (rPr) run.appendChild(rPr);
    text.split('\n').forEach(function (line, i) {
      if (i) run.appendChild(element(doc, 'br'));
      var t = element(doc, 't'); setText(t, line); run.appendChild(t);
    });
    return run;
  }

  function fillParagraph(p, value, found) {
    var texts = textsOf(p), all = texts.map(function (t) { return t.textContent; }).join('');
    if (all.indexOf('{{') < 0) return;
    var tags = [], m;
    TAG.lastIndex = 0;
    while ((m = TAG.exec(all))) tags.push({ from: m.index, to: m.index + m[0].length, name: m[1], whole: m[0] });
    tags.forEach(function (tag) { tag.value = value(tag.name); });
    tags.reverse().forEach(function (tag) {                          // from the last one: the places before it do not move
      var v = tag.value, text = !v.missing ? String(v.text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\r\n?/g, '\n') : null;
      if (found.tags.indexOf(tag.name) < 0) {
        found.tags.push(tag.name);
        if (v.missing) found.missing.push(tag.name); else if (v.byDefault) found.byDefault.push(tag.name);
      }
      var at = 0, first = null, offset = 0;
      textsOf(p).forEach(function (t) {                             // Word may have cut the tag into several runs
        var s = t.textContent, a = Math.max(tag.from - at, 0), b = Math.min(tag.to - at, s.length);
        at += s.length;
        if (a >= b) return;
        if (!first) { first = t; offset = a; }
        setText(t, s.slice(0, a) + s.slice(b));
      });
      var run = up(first, 'r');
      // several lines, and the tag alone in its paragraph: one paragraph a line, as if typed there
      if (text !== null && text.indexOf('\n') >= 0 && alone(p)) {
        text.split('\n').forEach(function (line) {
          var copy = p.cloneNode(false), pPr = look2(p);
          if (pPr) copy.appendChild(pPr.cloneNode(true));
          copy.removeAttributeNS('http://schemas.microsoft.com/office/word/2010/wordml', 'paraId');   // one of a kind in the file
          copy.appendChild(newRun(run, line));
          p.parentNode.insertBefore(copy, p);
        });
        p.parentNode.removeChild(p);
        return;
      }
      var rest = splitRun(first, offset);
      if (text !== '') rest.parentNode.insertBefore(newRun(run, text === null ? tag.whole : text, text === null), rest);
    });
  }
  // ------------------------------------------------------------------ the passages

  // the opening of a passage -> { title }, its other two marks -> { other } and { end }, any other tag -> null
  function mark(tag) { var m = BLOCK.exec(String(tag).trim()); return m && { title: m[1], other: !!m[2], end: !!m[3] }; }

  // The marks of the file, by passage: [{ title, from, other, to, inside: the same paragraph for all }]
  function passages(doc) {
    var open = [], list = [];
    Array.prototype.forEach.call(doc.getElementsByTagNameNS(W, 'p'), function (p) {
      var all = textsOf(p).map(function (t) { return t.textContent; }).join(''), m, found;
      if (all.indexOf('{{') < 0) return;
      TAG.lastIndex = 0;
      while ((m = TAG.exec(all))) {
        if (!(found = mark(m[1]))) continue;
        var at = { p: p, from: m.index, to: m.index + m[0].length, alone: all.trim() === m[0] }, last = open[open.length - 1];
        if (found.title) open.push({ title: found.title, from: at });
        else if (!last || (found.other && last.other)) throw fail('blocks');
        else if (found.other) last.other = at;
        else { last.to = at; list.push(open.pop()); }
      }
    });
    if (open.length) throw fail('blocks');
    list.forEach(function (b) {
      var marks = [b.from, b.other, b.to].filter(Boolean);
      b.inside = marks.every(function (x) { return x.p === b.from.p; });
      if (!b.inside && !marks.every(function (x) { return x.alone && x.p.parentNode === b.from.p.parentNode; })) throw fail('blocks');
    });
    return list;
  }
  // The words of a passage, with their tags as written, for the choice of the user
  function wording(b) {
    var all = function (p) { return textsOf(p).map(function (t) { return t.textContent; }).join(''); };
    var between = function (a, z) {
      if (b.inside) return all(a.p).slice(a.to, z.from);
      var out = [];
      for (var n = a.p.nextSibling; n && n !== z.p; n = n.nextSibling) {
        if (n.localName === 'p') out.push(all(n));
        else if (n.nodeType === 1) Array.prototype.forEach.call(n.getElementsByTagNameNS(W, 'p'), function (p) { out.push(all(p)); });
      }
      return out.join('\n');
    };
    var lead = b.inside ? /[^.!?]*$/.exec(all(b.from.p).slice(0, b.from.from))[0] : '', m;
    TAG.lastIndex = 0;
    while ((m = TAG.exec(lead))) if (mark(m[1])) { lead = ''; break; }                // the start of another passage
    if (/[{}]/.test(lead.replace(TAG, ''))) lead = '';                               // a tag cut at a full stop
    return { title: b.title, lead: lead, text: between(b.from, b.other || b.to), other: b.other ? between(b.other, b.to) : undefined };
  }
  function cutPassages(doc, keep) {
    var ranges = [], gone = [];                                       // ranges: inside a paragraph; gone: whole paragraphs and tables
    passages(doc).forEach(function (b) {
      var kept = keep(b.title), first = kept ? b.other : b.from, last = kept ? b.to : b.other || b.to;
      if (b.inside) {
        if (first) ranges.push({ p: b.from.p, from: first.from, to: last.to });
        [b.from, b.other, b.to].forEach(function (x) { if (x) ranges.push(x); });
        return;
      }
      if (first) for (var n = first.p; n && n !== last.p; n = n.nextSibling) if (/^(p|tbl|sdt)$/.test(n.localName)) gone.push(n);
      [b.from, b.other, b.to].forEach(function (x) { if (x) gone.push(x.p); });
    });
    ranges.forEach(function (r) {                                     // emptied, then taken out: the places after it do not move
      if (gone.indexOf(r.p) >= 0) return;
      r.p.gtCut = (r.p.gtCut || []).concat([r]);
    });
    ranges.forEach(function (r) {
      var cut = r.p.gtCut, at = 0;
      if (!cut) return;
      delete r.p.gtCut;
      textsOf(r.p).forEach(function (t) {
        var s = t.textContent, start = at;
        at += s.length;
        setText(t, s.split('').filter(function (c, i) { return !cut.some(function (x) { return start + i >= x.from && start + i < x.to; }); }).join(''));
      });
    });
    gone.forEach(function (n) {
      var parent = n.parentNode;
      if (!parent) return;
      if (n.localName === 'p' && n.getElementsByTagNameNS(W, 'sectPr').length) {      // the end of a section stays, without its words
        textsOf(n).forEach(function (t) { setText(t, ''); });
        return;
      }
      parent.removeChild(n);
      // a cell, a text box: never without a paragraph
      if (parent.localName !== 'body' && !Array.prototype.some.call(parent.childNodes, function (k) { return k.localName === 'p'; })) parent.appendChild(element(doc, 'p'));
    });
  }

  function look2(p) { return Array.prototype.filter.call(p.childNodes, function (k) { return k.localName === 'pPr'; })[0]; }
  function alone(p) {
    var pPr = look2(p);
    return !textsOf(p).some(function (t) { return t.textContent.trim(); }) && !(pPr && pPr.getElementsByTagNameNS(W, 'sectPr').length) &&
      !['drawing', 'pict', 'object', 'br', 'fldChar', 'txbxContent'].some(function (n) { return p.getElementsByTagNameNS(W, n).length; });
  }

  // A box of Word (content control) whose sign was written by a passage, {{si x}}☒{{sinon}}☐{{fin}}: its state follows the
  // sign, else the first click on it in Word would do nothing
  function checkBoxes(doc) {
    Array.prototype.forEach.call(doc.getElementsByTagNameNS(W14, 'checkbox'), function (box) {
      var part = function (n) { return box.getElementsByTagNameNS(W14, n)[0]; }, control = up(box, 'sdt'), state = part('checkedState'), on = part('checked');
      if (!control || !state || !on) return;
      var sign = String.fromCharCode(parseInt(state.getAttributeNS(W14, 'val'), 16)), words = Array.prototype.map.call(control.getElementsByTagNameNS(W, 't'), function (t) { return t.textContent; }).join('').trim();
      if (words) on.setAttributeNS(W14, 'w14:val', words === sign ? '1' : '0');
    });
  }

  // ------------------------------------------------------------------ the file

  async function fill(bytes, value, keep) {
    if (typeof CompressionStream === 'undefined') throw fail('browser');
    if (bytes[0] === 0xD0 && bytes[1] === 0xCF) throw fail('doc');
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) throw fail('type');
    var files = root.GeneTreeTextFile.unzip(bytes), found = { tags: [], missing: [], byDefault: [], passages: [] }, out = [];
    if (!files['word/document.xml']) throw fail('type');
    if (files['word/vbaProject.bin']) throw fail('macros');
    for (var name of Object.keys(files)) {
      var raw = files[name].raw();
      if (PARTS.test(name)) {
        var source = new TextDecoder().decode(await files[name]());
        var doc = new DOMParser().parseFromString(source, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw fail('damaged');
        if (!keep) found.passages = found.passages.concat(passages(doc).map(wording));       // only read: refused now when a {{fin}} is missing
        else { var before = doc.getElementsByTagNameNS(W, 'p').length; cutPassages(doc, keep); if (doc.getElementsByTagNameNS(W, 'p').length < before) found.cut = true; }
        Array.prototype.slice.call(doc.getElementsByTagNameNS(W, 'p')).forEach(function (p) { fillParagraph(p, value, found); });
        checkBoxes(doc);
        var text = new XMLSerializer().serializeToString(doc);
        if (!/^<\?xml/.test(text)) text = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + text;
        raw = await deflate(new TextEncoder().encode(text));
      } else if (name === '[Content_Types].xml') {                    // a template (.dotx) gives a document
        var types = new TextDecoder().decode(await files[name]());
        if (types.indexOf('template.main+xml') >= 0) raw = await deflate(new TextEncoder().encode(types.replace(/template\.main\+xml/g, 'document.main+xml')));
      }
      out.push({ name: name, raw: raw });
    }
    if (!found.tags.length && !found.cut) throw fail('notags');
    found.blob = zip(out);
    return found;
  }

  // in the order of the letter; all of them, so that report.js knows which are inside a passage
  async function read(bytes) {
    var list = [], found = await fill(bytes, function (name) { list.push(name); return { missing: true }; });
    return { tags: list, passages: found.passages };
  }

  root.GeneTreeDocx = { fill: fill, read: read, mark: mark };
})(window);
