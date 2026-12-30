// A PDF template (a prescription, a consent form) filled in this browser: nothing is sent.
// Words cannot be moved in a PDF as in Word. The tags are the names of the fields of its form, put once over the page of
// the hospital; the page itself is not changed, and the PDF made can still be corrected in any PDF reader.
//
//   a text field    nom, date_naissance, prescripteur RPPS, motif | texte par défaut      (a tag, with or without its {{ }})
//   a box to tick   si Sein | sein          ticked beforehand as a passage of the Word templates (js/report.js, WHEN)
//                   Sang EDTA               any other name: a box, not ticked
//   a list          a tag; its value is chosen when it is one of the options
// "_" at the start of a name: a field that GeneTree leaves as it is, to fill in by the user in the PDF.
// "#2" at the end of a name is left out: two fields for one tag, for the software that wants different names.
// The words already in a field are its default text. Signatures, buttons and radio buttons are left as they are.
//
//   GeneTreePdf.is(bytes)                  -> a PDF ?
//   GeneTreePdf.read(bytes)                -> Promise of { type: 'pdf', tags: [], passages: [] }, as GeneTreeDocx.read: a box to tick
//                                             is a passage without words, "si title | words" then "fin"
//   GeneTreePdf.fill(bytes, value, keep)   -> Promise of { blob, tags, missing, byDefault, tooLong: [], changed: [] }
//     tooLong: does not fit in its field even in small letters; changed: letters that the font of the PDF does not have (ş -> s)
(function (root) {
  'use strict';

  var SELF = document.currentScript ? document.currentScript.src : '';
  var LARGEST = 11, SMALLEST = 6;                                     // size of the letters, in points
  var LETTERS = { 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ı': 'i', 'ħ': 'h', 'Ħ': 'H', 'ŧ': 't', 'Ŧ': 'T', 'ə': 'e', 'Ə': 'E', '≥': '>=', '≤': '<=', '→': '->', '−': '-', '‑': '-', '‐': '-' };

  function fail(code) { var e = new Error(code); e.code = code; return e; }

  var library = null;
  function pdfLib() {
    if (!library) library = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = new URL('../package/vendor/pdf-lib/pdf-lib.min.js', SELF || document.baseURI).href;
      s.onload = function () { resolve(root.PDFLib); };
      s.onerror = function () { library = null; s.remove(); reject(fail('library')); };
      document.head.appendChild(s);
    });
    return library;
  }

  function is(bytes) {                                                // "%PDF-", sometimes after a few other bytes
    for (var i = 0; i < Math.min(bytes.length - 4, 1024); i++) if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46) return true;
    return false;
  }

  // The fields to fill in, in the order of the page: [{ field, kind: 'text' | 'list' | 'box', tag }]
  async function open(bytes) {
    var L = await pdfLib(), doc;
    try { doc = await L.PDFDocument.load(bytes, { updateMetadata: false }); }
    catch (e) { console.error(e); throw fail(e instanceof L.EncryptedPDFError ? 'locked' : 'damaged'); }
    var place = new Map();
    doc.getPages().forEach(function (page, n) {
      var list = page.node.Annots();
      for (var i = 0; list && i < list.size(); i++) place.set(list.lookup(i), n);
    });
    var fields = doc.getForm().getFields().map(function (field) {
      var kind = field instanceof L.PDFTextField ? 'text' : field instanceof L.PDFDropdown ? 'list' : field instanceof L.PDFCheckBox ? 'box' : '';
      var tag = field.getName().replace(/#\d+\s*$/, '').replace(/^\s*\{\{|\}\}\s*$/g, '').trim(), w = field.acroField.getWidgets()[0];
      if (!kind || !tag || !w || tag.charAt(0) === '_') return null;
      if (kind === 'text' && tag.indexOf('|') < 0) {
        var written = '';
        try { written = field.getText() || ''; } catch (e) {}
        if (written.trim()) tag += ' | ' + written.trim();
      }
      var r = w.getRectangle();
      return { field: field, kind: kind, tag: tag, page: place.has(w.dict) ? place.get(w.dict) : 0, top: -(r.y + r.height), left: r.x };
    }).filter(Boolean);
    if (!fields.length) throw fail('nofields');
    fields.sort(function (a, b) { return a.page - b.page || a.top - b.top; });
    for (var i = 0, row = null; i < fields.length; i++) {              // the same line, a few points apart: from left to right
      if (!row || row.page !== fields[i].page || fields[i].top - row.top > 5) row = fields[i];
      fields[i].row = row.top;
    }
    fields.sort(function (a, b) { return a.page - b.page || a.row - b.row || a.left - b.left; });
    return { L: L, doc: doc, fields: fields };
  }

  function title(tag) { return tag.replace(/^(?:si|if)\s+/i, ''); }

  async function read(bytes) {
    var tags = [];
    (await open(bytes)).fields.forEach(function (f) {
      if (f.kind === 'box') tags.push('si ' + title(f.tag), 'fin'); else tags.push(f.tag);
    });
    return { type: 'pdf', tags: tags, passages: [] };
  }

  function plain(text) {                                              // the spaces and the line ends, the same for all
    return String(text).normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f\t]/g, ' ').replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/\r\n?/g, '\n');
  }
  // The words as the font can write them; null when it cannot (another alphabet)
  function writable(text, known) {
    var out = '', ok = true;
    Array.from(plain(text)).forEach(function (c) {
      var has = function (s) { return Array.from(s).every(function (x) { return known.has(x.codePointAt(0)); }); };
      if (c === '\n' || has(c)) { out += c; return; }
      var other = LETTERS[c] || c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (other && has(other)) out += other; else ok = false;
    });
    return ok ? out : null;
  }

  function fits(text, size, font, width, height, multiline) {
    var wide = function (s) { return font.widthOfTextAtSize(s, size); };
    if (!multiline) return wide(text) <= width && font.heightAtSize(size) <= height + 3;
    var lines = 0, ok = true;
    text.split('\n').forEach(function (paragraph) {
      var line = '';
      lines++;
      paragraph.split(' ').forEach(function (word) {
        if (wide(word) > width) ok = false;
        if (line && wide(line + ' ' + word) > width) { lines++; line = word; } else line = line ? line + ' ' + word : word;
      });
    });
    return ok && lines * font.heightAtSize(size) * 1.2 <= height;
  }

  // -> false when the text does not fit
  function write(L, field, text, font) {
    var acro = field.acroField, many = field.isMultiline(), max = field.getMaxLength();
    if (!many) text = text.replace(/\s*\n\s*/g, ' ');
    if (max !== undefined && text.length > max) return false;
    var asked = Number((/([\d.]+)\s+Tf/.exec(acro.getDefaultAppearance() || (acro.getWidgets()[0].getDefaultAppearance() || '')) || [])[1]) || LARGEST;
    var room = acro.getWidgets().map(function (w) {
      var r = w.getRectangle(), turn = w.getAppearanceCharacteristics(), side = turn && turn.getRotation() % 180 !== 0;
      return { width: (side ? r.height : r.width) - 4, height: (side ? r.width : r.height) - 4 };
    });
    var size = asked, fit = function () { return room.every(function (r) { return fits(text, size, font, r.width, r.height, many); }); };
    while (!fit() && size > SMALLEST) size = Math.max(SMALLEST, size - 0.5);
    if (!fit()) return false;
    var look = '/Helv ' + size + ' Tf 0 g';
    acro.setDefaultAppearance(look);
    acro.getWidgets().forEach(function (w) { if (w.getDefaultAppearance()) w.setDefaultAppearance(look); });
    if (field.isRichFormatted()) field.disableRichFormatting();
    field.setText(text);
    field.updateAppearances(font);
    return true;
  }

  // The fonts among those of the form: a reader draws the field again with them when the user corrects it
  function listFonts(L, doc, fonts) {
    var name = function (n) { return L.PDFName.of(n); }, form = doc.getForm().acroForm.dict;
    var dict = function (parent, key) {
      var d = parent.lookup(name(key));
      if (!(d instanceof L.PDFDict)) parent.set(name(key), d = doc.context.obj({}));
      return d;
    };
    var list = dict(dict(form, 'DR'), 'Font');
    Object.keys(fonts).forEach(function (n) { if (!list.has(name(n))) list.set(name(n), fonts[n].ref); });
  }

  function same(s) { return String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  async function fill(bytes, value, keep) {
    var got = await open(bytes), L = got.L, font = await got.doc.embedFont(L.StandardFonts.Helvetica), known = new Set(font.getCharacterSet());
    var found = { tags: [], missing: [], byDefault: [], tooLong: [], changed: [] };
    got.fields.forEach(function (f) {
      if (f.kind === 'box') { if (keep(title(f.tag))) f.field.check(); else f.field.uncheck(); return; }
      var v = value(f.tag);
      found.tags.push(f.tag);
      if (v.missing) return found.missing.push(f.tag);
      if (v.byDefault) found.byDefault.push(f.tag);
      if (f.kind === 'list') {
        var option = f.field.getOptions().filter(function (o) { return same(o) === same(v.text); })[0];
        if (option !== undefined) f.field.select(option); else if (v.text) found.missing.push(f.tag);
        return;
      }
      var text = writable(v.text, known);
      if (text === null) return found.missing.push(f.tag);
      if (!write(L, f.field, text, font)) return found.tooLong.push(f.tag);
      if (text !== plain(v.text)) found.changed.push(f.tag);
    });
    var fonts = { ZaDb: await got.doc.embedFont(L.StandardFonts.ZapfDingbats) };
    fonts[font.name] = font;
    listFonts(L, got.doc, fonts);
    found.blob = new Blob([await got.doc.save()], { type: 'application/pdf' });
    return found;
  }

  root.GeneTreePdf = { is: is, read: read, fill: fill };
})(window);
