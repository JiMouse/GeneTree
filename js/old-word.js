// The text of an old Word file (.doc, Word 97 to 2003), for js/text-file.js. No library, nothing is sent.
//
//   GeneTreeOldWord(bytes) -> the text; refused: an Error whose `code` is 'password', 'doc' (older than Word 97) or 'damaged'
//
// A .doc is a small disk (a FAT and named streams). The text is in pieces, in any order; which words are deleted or
// hidden, and which mark ends the row of a table, is written elsewhere, by place in the file. Those are read too:
// a "cancer du côlon" removed with tracked changes must not come back, nor an age move to the next column.
// Format: [MS-DOC] and [MS-CFB], published by Microsoft.
(function (root) {
  'use strict';

  function fail(code) { var e = new Error(code); e.code = code; return e; }

  // ------------------------------------------------------------------ the disk: { name: bytes of the stream }

  function streams(bytes) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), size = 1 << v.getUint16(30, true), small = 1 << v.getUint16(32, true);
    if (size !== 512 && size !== 4096) throw fail('damaged');
    var END = 0xFFFFFFFA, per = size / 4, fat = [];
    var place = function (n) { return (n + 1) * size; };
    var table = [];                                                   // the sectors of the FAT: 109 in the header, then a chain
    for (var i = 0; i < 109; i++) table.push(v.getUint32(76 + 4 * i, true));
    for (var next = v.getUint32(68, true), seen = 0; next < END && seen < 10000; seen++) {
      for (i = 0; i < per - 1; i++) table.push(v.getUint32(place(next) + 4 * i, true));
      next = v.getUint32(place(next) + 4 * (per - 1), true);
    }
    table.forEach(function (n) {
      if (n >= END || place(n) + size > bytes.length + size) return;
      for (var k = 0; k < per; k++) { var at = place(n) + 4 * k; fat.push(at + 4 <= bytes.length ? v.getUint32(at, true) : 0xFFFFFFFF); }
    });
    var chain = function (from, links, unit, source, offset, length) {
      var parts = [], got = 0;
      for (var n = from, steps = 0; n < END && got < length; n = links[n]) {
        if (++steps > links.length || n === undefined) throw fail('damaged');
        var part = source.subarray(offset(n), offset(n) + unit);
        parts.push(part); got += part.length;
      }
      var out = new Uint8Array(Math.min(got, length)), at = 0;
      parts.forEach(function (p) { p = p.subarray(0, out.length - at); out.set(p, at); at += p.length; });
      return out;
    };
    var big = function (from, length) { return chain(from, fat, size, bytes, place, length); };
    var directory = big(v.getUint32(48, true), bytes.length), d = new DataView(directory.buffer), entries = [];
    for (var at = 0; at + 128 <= directory.length; at += 128) {
      var n = d.getUint16(at + 64, true), name = '';
      for (i = 0; i + 2 < n && i < 64; i += 2) name += String.fromCharCode(d.getUint16(at + i, true));
      entries.push({ name: name, type: n ? directory[at + 66] : 0, left: d.getUint32(at + 68, true), right: d.getUint32(at + 72, true), child: d.getUint32(at + 76, true), start: d.getUint32(at + 116, true), size: d.getUint32(at + 120, true) });
    }
    var top = entries.filter(function (e) { return e.type === 5; })[0];
    if (!top) throw fail('damaged');
    var mini = null, miniFat = null, limit = v.getUint32(56, true);
    var read = function (e) {
      if (e.size >= limit) return big(e.start, e.size);
      if (!mini) {
        mini = big(top.start, top.size);
        var f = big(v.getUint32(60, true), v.getUint32(64, true) * size), fv = new DataView(f.buffer);
        miniFat = [];
        for (var k = 0; k + 4 <= f.length; k += 4) miniFat.push(fv.getUint32(k, true));
      }
      return chain(e.start, miniFat, small, mini, function (n) { return n * small; }, e.size);
    };
    // the files at the top of the disk: not those of a document placed inside the letter, which have the same names
    var files = {}, todo = [top.child], known = {};
    while (todo.length) {
      var k = todo.pop(), entry = entries[k];
      if (!entry || known[k]) continue;
      known[k] = true;
      if (entry.type === 2) files[entry.name.toLowerCase()] = entry;
      todo.push(entry.left, entry.right);
    }
    return function (name) {
      var e = files[name.toLowerCase()];
      return e ? read(e) : null;
    };
  }

  // ------------------------------------------------------------------ the properties ("sprm")

  var DELETED = 0x0800, HIDDEN = 0x083C, ROW_END = 0x2417, IN_TABLE = 0x2416, IN_LIST = 0x460B;
  var LENGTH = [1, 1, 2, 4, 2, 2, 0, 3];
  // a list of properties -> { property: value } for those above
  function properties(bytes, from, to, into) {
    var out = into || {};
    while (from + 2 <= to) {
      var sprm = bytes[from] | bytes[from + 1] << 8, n = LENGTH[sprm >> 13];
      from += 2;
      if (n === 0) {
        n = bytes[from] + 1;
        if (sprm === 0xD608) n = (bytes[from] | bytes[from + 1] << 8) + 1;                    // a table: its length on two bytes
        else if (sprm === 0xC615 && bytes[from] === 255) n = 2 + 4 * bytes[from + 1] + 1 + 3 * bytes[from + 2 + 4 * bytes[from + 1]];
      }
      if (sprm === DELETED || sprm === HIDDEN || sprm === ROW_END || sprm === IN_TABLE) out[sprm] = bytes[from] & 1;   // 0x81: the contrary of the style, i.e. on
      else if (sprm === IN_LIST) out[sprm] = bytes[from] | bytes[from + 1] << 8;
      from += n;
    }
    return out;
  }
  // The places of the file that have properties: [{ from, to, is }], from the pages of 512 bytes listed in the table stream
  function runs(word, table, at, length, paragraphs) {
    var t = new DataView(table.buffer), w = new DataView(word.buffer), out = [], n = (length - 4) / 8;
    for (var i = 0; i < n; i++) {
      var page = (t.getUint32(at + 4 * (n + 1) + 4 * i, true) & 0x3FFFFF) * 512;
      if (page + 512 > word.length) continue;
      var count = word[page + 511], step = paragraphs ? 13 : 1;
      if (4 * (count + 1) + step * count > 511) continue;
      for (var k = 0; k < count; k++) {
        var p = word[page + 4 * (count + 1) + step * k] * 2, is = {};
        if (p) {
          p += page;
          var size = word[p++];
          if (paragraphs) { size = size ? 2 * size - 1 : 2 * word[p++]; is = properties(word, p + 2, Math.min(p + size, page + 511)); }   // after the number of the style
          else is = properties(word, p, Math.min(p + size, page + 511));
        }
        out.push({ from: w.getUint32(page + 4 * k, true), to: w.getUint32(page + 4 * k + 4, true), is: is });
      }
    }
    return out.sort(function (a, b) { return a.from - b.from; });
  }
  // shift: some files add to these places the start of the text, written in the header
  function finder(list, start, header) {
    var shift = list.length && list[0].from - start === header ? header : 0;
    return function (place) {
      place += shift;
      var a = 0, b = list.length - 1;
      while (a <= b) { var m = (a + b) >> 1; if (place < list[m].from) b = m - 1; else if (place >= list[m].to) a = m + 1; else return list[m].is; }
      return {};
    };
  }

  // ------------------------------------------------------------------ the text

  var ANSI = null;
  function oldWord(bytes) {
    try { return read(bytes); }
    catch (e) { if (e.code) throw e; if (root.document) console.warn('.doc', e); throw fail('damaged'); }
  }
  function read(bytes) {
    var stream = streams(bytes), word = stream('WordDocument');
    if (!word) throw fail(stream('EncryptedPackage') ? 'password' : 'damaged');   // a .docx with a password is kept in such a disk
    if (word.length < 0x200) throw fail('damaged');
    var fib = new DataView(word.buffer), flags = fib.getUint16(10, true);
    if (fib.getUint16(0, true) !== 0xA5EC || fib.getUint16(2, true) < 0xC1) throw fail('doc');   // Word 6 and 95
    if (flags & 0x0100) throw fail('password');
    var table = stream(flags & 0x0200 ? '1Table' : '0Table');
    if (!table) throw fail('damaged');
    var t = new DataView(table.buffer);

    // the pieces, after the changes kept aside by a quick save
    var at = fib.getUint32(0x1A2, true), end = at + fib.getUint32(0x1A6, true), changes = [];
    while (table[at] === 1) { var n = t.getUint16(at + 1, true); changes.push([at + 3, at + 3 + n]); at += 3 + n; }
    if (table[at] !== 2) throw fail('damaged');
    var length = t.getUint32(at + 1, true), count = (length - 4) / 12, pieces = [];
    at += 5;
    if (at + length > end + 8 || count !== Math.floor(count)) throw fail('damaged');
    for (var i = 0; i < count; i++) {
      var d = at + 4 * (count + 1) + 8 * i, fc = t.getUint32(d + 2, true), prm = t.getUint16(d + 6, true), ansi = !!(fc & 0x40000000), is = {};
      if (prm & 1) { var c = changes[prm >> 1]; if (c) is = properties(table, c[0], c[1]); }
      else if ((prm >> 1 & 0x7F) === 0x41) is[DELETED] = prm >> 8 & 1;
      else if ((prm >> 1 & 0x7F) === 0x5C) is[HIDDEN] = prm >> 8 & 1;
      pieces.push({ from: t.getUint32(at + 4 * i, true), to: t.getUint32(at + 4 * i + 4, true), at: ansi ? (fc & 0x3FFFFFFF) / 2 : fc & 0x3FFFFFFF, ansi: ansi, is: is });
    }
    var first = Math.min.apply(null, pieces.map(function (p) { return p.at; })), header = fib.getUint32(0x18, true);
    var looks = finder(runs(word, table, fib.getUint32(0xFA, true), fib.getUint32(0xFE, true), false), first, header);
    var paragraphs = finder(runs(word, table, fib.getUint32(0x102, true), fib.getUint32(0x106, true), true), first, header);
    if (!ANSI) { var all = new Uint8Array(256); for (i = 0; i < 256; i++) all[i] = i; ANSI = new TextDecoder('windows-1252').decode(all); }

    // the characters from..to, as Word counts them
    function part(from, to) {
      var out = [], start = 0, row = [], cell = 0, fields = [];
      var closeCell = function () { row.push(out.splice(cell).join('')); };
      var noRowEnd = function () { if (row.length) out.splice(cell, 0, row.map(function (c) { return c.trim(); }).join('\n') + '\n'); row = []; };   // cells whose row is not marked: where they were
      pieces.forEach(function (p) {
        for (var cp = Math.max(from, p.from); cp < Math.min(to, p.to); cp++) {
          var place = p.at + (cp - p.from) * (p.ansi ? 1 : 2);
          if (place + (p.ansi ? 1 : 2) > word.length) throw fail('damaged');
          var code = p.ansi ? word[place] : word[place] | word[place + 1] << 8;
          if (code === 0x13) { fields.push(true); continue; }          // a field: its instructions, then what it shows
          if (code === 0x14) { if (fields.length) fields[fields.length - 1] = false; continue; }
          if (code === 0x15) { fields.pop(); continue; }
          if (fields.indexOf(true) >= 0) continue;
          var look = looks(place), gone = p.is[DELETED] !== undefined ? p.is[DELETED] : look[DELETED], hidden = p.is[HIDDEN] !== undefined ? p.is[HIDDEN] : look[HIDDEN];
          if (code === 7) {
            var ends = paragraphs(place)[ROW_END];
            if (!ends) { closeCell(); cell = out.length; continue; }
            // one line per row, its cells separated by a tab, as for a .docx; a single cell is a frame: its paragraphs
            out.push(row.length < 2 ? row.join('') : row.map(function (c) { return c.trim().replace(/\s*\n\s*/g, ' '); }).join('\t').trim(), '\n');
            row = []; start = cell = out.length;
            continue;
          }
          if (gone || hidden) continue;
          if (code === 13) {
            var is = paragraphs(place);
            if (is[IN_LIST] && out.slice(start).join('').trim()) out.splice(start, 0, '- ');
            out.push('\n'); start = out.length;
            if (!is[IN_TABLE]) { noRowEnd(); cell = start = out.length; }            // the first cell of a table starts after the text before it
          } else if (code === 11 || code === 12) out.push('\n');
          else if (code === 0x1E) out.push('-');
          else if (code === 9 || code >= 32) out.push(p.ansi ? ANSI[code] : String.fromCharCode(code));
          if (start < cell) start = cell;
        }
      });
      noRowEnd();
      return out.join('');
    }
    var sizes = [0x4C, 0x50, 0x54, 0x58, 0x5C, 0x60, 0x64].map(function (o) { return fib.getUint32(o, true); });
    var boxes = sizes.slice(0, 6).reduce(function (a, b) { return a + b; }, 0);   // after the text: notes, headers, comments (not read), then the text boxes
    return part(0, sizes[0]) + (sizes[6] ? '\n' + part(boxes, boxes + sizes[6]) : '');
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = oldWord;   // Node tests
  else root.GeneTreeOldWord = oldWord;
})(typeof window !== 'undefined' ? window : this);
