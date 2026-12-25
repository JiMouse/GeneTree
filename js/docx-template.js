// A Word template (.docx, .dotx) with tags between double braces, {{nom}}, filled in this browser: nothing is sent.
//
//   GeneTreeDocx.tags(bytes)         -> Promise of [every tag, as written between the braces]
//   GeneTreeDocx.fill(bytes, value)  -> Promise of { blob, tags: [], missing: [], byDefault: [] }
//     value(tag) -> { text } | { text, byDefault: true } | { missing: true }
//
// The tags are filled in the body, the tables, the text boxes, the headers, the footers and the notes, and take the
// look of the words around them. A tag without a value stays in the letter, on yellow: a blank would not be seen.
// Everything else of the file (styles, images, logo) is copied as it is.
(function (root) {
  'use strict';

  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var XML = 'http://www.w3.org/XML/1998/namespace';
  var PARTS = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
  var TAG = /\{\{\s*([^{}]{1,500}?)\s*\}\}/g;
  var AFTER_HIGHLIGHT = /^(?:u|effect|bdr|shd|fitText|vertAlign|rtl|cs|em|lang|eastAsianLayout|specVanish|oMath|rPrChange)$/;   // the order Word wants in <w:rPr>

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
  function look2(p) { return Array.prototype.filter.call(p.childNodes, function (k) { return k.localName === 'pPr'; })[0]; }
  function alone(p) {
    var pPr = look2(p);
    return !textsOf(p).some(function (t) { return t.textContent.trim(); }) && !(pPr && pPr.getElementsByTagNameNS(W, 'sectPr').length) &&
      !['drawing', 'pict', 'object', 'br', 'fldChar', 'txbxContent'].some(function (n) { return p.getElementsByTagNameNS(W, n).length; });
  }

  // ------------------------------------------------------------------ the file

  async function fill(bytes, value) {
    if (typeof CompressionStream === 'undefined') throw fail('browser');
    if (bytes[0] === 0xD0 && bytes[1] === 0xCF) throw fail('doc');
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4B) throw fail('type');
    var files = root.GeneTreeTextFile.unzip(bytes), found = { tags: [], missing: [], byDefault: [] }, out = [];
    if (!files['word/document.xml']) throw fail('type');
    if (files['word/vbaProject.bin']) throw fail('macros');
    for (var name of Object.keys(files)) {
      var raw = files[name].raw();
      if (PARTS.test(name)) {
        var source = new TextDecoder().decode(await files[name]());
        var doc = new DOMParser().parseFromString(source, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) throw fail('damaged');
        Array.prototype.slice.call(doc.getElementsByTagNameNS(W, 'p')).forEach(function (p) { fillParagraph(p, value, found); });
        var text = new XMLSerializer().serializeToString(doc);
        if (!/^<\?xml/.test(text)) text = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + text;
        raw = await deflate(new TextEncoder().encode(text));
      } else if (name === '[Content_Types].xml') {                    // a template (.dotx) gives a document
        var types = new TextDecoder().decode(await files[name]());
        if (types.indexOf('template.main+xml') >= 0) raw = await deflate(new TextEncoder().encode(types.replace(/template\.main\+xml/g, 'document.main+xml')));
      }
      out.push({ name: name, raw: raw });
    }
    if (!found.tags.length) throw fail('notags');
    found.blob = zip(out);
    return found;
  }

  // in the order of the letter
  async function tags(bytes) {
    var list = [];
    await fill(bytes, function (name) { list.push(name); return { missing: true }; });
    return list.filter(function (n, i) { return list.indexOf(n) === i; });
  }

  root.GeneTreeDocx = { fill: fill, tags: tags };
})(window);
