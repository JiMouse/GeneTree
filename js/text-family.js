// Free-text family history -> rows of the GeneTree table.
// Runs entirely in the browser: rules, no model, no network.
//
//   var parsed = parseFamilyText("Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. "
//                              + "Son père a un demi-frère paternel.");
//   var plan = planFamilyText(hot.getSourceData(), parsed, { L: lang, cancerKeys: onco_full(), year: 2026 });
//   plan.rows       the new table (nothing is changed until the caller loads it)
//   plan.lines      what will be added or changed, for the preview: {name, isNew, details, sources, at}
//                   sources[i]: where detail i was read in the text, [[start, end], …] ([] when it is worked out);
//                   at: where the person is named; childOfIndex: a child of the index case, to confirm (js/free-text-check.js)
//   plan.unhandled  pieces of text that could not be placed, for the user to enter by hand: {text, reason, places}
//
// parseFamilyText() is pure and does not depend on the page; planFamilyText() only needs
// the language object (lang) for the names of the new rows.

(function (root) {
    'use strict';

    // Shown beside the "beta" label in GeneTree: change it with the rules.
    var UPDATED = '2027-01-02';

    // ------------------------------------------------------------------ text

    // Lower case, no accents, "œ" -> "oe", single spaces, "l'" -> "l ".
    // map[i] = position in the original text of normalised character i, so that
    // disease names and unplaced relatives are shown in the user's own words.
    function normalise(text) {
        var src = String(text || ''), out = '', map = [], starts = lostLineBreaks(src);
        for (var i = 0; i < src.length; i++) {
            if (starts[i]) { if (out.slice(-1) === ' ') { out = out.slice(0, -1); map.pop(); } out += '\n'; map.push(i); }
            // a word cut at the end of a line ("can-\ncer", text copied from a PDF): joined again
            var cut = src[i] === '-' && i > 0 && /[A-Za-zÀ-ÿ]/.test(src[i - 1]) && src.slice(i, i + 6).match(/^-[ \t]*\r?\n[ \t]*(?=[a-zà-ÿ])/);
            if (cut) { i += cut[0].length - 1; continue; }
            // "M. Lucas D." (Monsieur): "mr", same length
            // not "38yo M. Father had …": the sex, then the end of the sentence
            var saidSex = /[M.]/.test(src[i]) && (src[i] === 'M' ? /(?:^|[^\w\/.-])\d{1,3}(?:\s?(?:y\/?o|yrs?(?: old)?|y)\s?)?$/i : /(?:^|[^\w\/.-])\d{1,3}(?:\s?(?:y\/?o|yrs?(?: old)?|y)\s?)?[MF]$/i).test(src.slice(Math.max(0, i - 14), i));   // not "le 12 M. Dupont"
            if (!saidSex && src[i] === 'M' && src[i + 1] === '.' && (i === 0 || /[\s(,:;]/.test(src[i - 1])) && /^\s+[A-ZÀ-Ý]/.test(src.slice(i + 2, i + 5))) { out += 'mr'; map.push(i, i + 1); i++; continue; }
            // "Ms. Karen Whitlow", "Dr. Smith": not the end of a sentence
            if (src[i] === '.' && /(?:^|[\s(,])(?:Mrs?|Ms|Dr|Prof|Mme|Mlle)$/.test(src.slice(Math.max(0, i - 5), i)) && /^\s+[A-ZÀ-Ý]/.test(src.slice(i + 1, i + 4))) { out += ' '; map.push(i); continue; }
            // the dot of an initial ("Madame Sophie M., née le…", "Monsieur K., 47 ans") when the sentence goes on
            if (!saidSex && src[i] === '.' && i > 1 && /[A-Z]/.test(src[i - 1]) && /[\s(]/.test(src[i - 2]) && /^\s*[,;:(a-zà-ÿ0-9]/.test(src.slice(i + 1, i + 4))) { out += ' '; map.push(i); continue; }
            var c = src[i].toLowerCase();
            c = c === 'œ' ? 'oe' : c === 'æ' ? 'ae' : c.normalize('NFD').replace(/[̀-ͯ]/g, '');
            c = c.replace(/ﬀ/g, 'ff').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/ﬃ/g, 'ffi').replace(/ﬄ/g, 'ffl');   // "ﬁlle", copied from a PDF
            if (/[’`´]/.test(c)) c = "'";
            if (c === '@' && /^\s*\d/.test(src.slice(i + 1, i + 4))) c = 'at';        // "breast ca @ 45"
            // a line break inside a sentence (text pasted from a letter or a PDF: "a eu un
            // \ncancer du côlon") is a space; before a capital, a dash or a bullet it ends the line
            if (c === '\n' && softBreak(src, i)) c = ' ';
            if (/\s/.test(c) && c !== '\n') { if (out.slice(-1) === ' ') continue; c = ' '; }
            for (var j = 0; j < c.length; j++) { out += c[j]; map.push(i); }
        }
        out = out.replace(/\b([jdlnsc]|qu)'/g, function (m, a) { return a + ' '; }); // same length
        out = out.replace(/([a-z0-9])_(?=[a-z0-9])/g, '$1 ').replace(/\|/g, ',');      // "Age_deces: 51 | Cause_deces", same length
        out = out.replace(/\(\s*[ivx]{1,4}\s*[.:-]\s*\d{1,3}(?:\s*(?:,|;|&|and|et)+\s*[ivx]{1,4}\s*[.:-]\s*\d{1,3})*\s*\)/g, function (m) { return m.replace(/./g, ' '); });   // "(III.2)", "(III-2, III-3)": same length
        out = out.replace(/(\d)\.(?=\d)/g, '$1/');                                    // "21.11.1960", same length
        out = out.replace(/\b(d)\.(?=\s*\d)/g, '$1 ');                                 // "d. 75": died at 75, same length
        out = out.replace(/\b(pat|mat)\.(?=\s*[:,(a-z0-9])/g, '$1 ');                    // "oncle pat. : leucémie", same length
        out = out.replace(/\b(canal|lob|inf|sup|bilat|controlat|homolat|gche|dte|ant|post|env|cf|vs)\.(?=\s*[(a-z0-9])/g, '$1 ');   // "sein canal. inf. (36 ans)"
        // frequent typos, same length: "soeure" -> "soeur", "tantte" -> "tante", "poumonn" -> "poumon", "cancer du sien" -> "du sein"
        out = out.replace(/\bsoeure(s?)\b/g, function (m, pl) { return 'soeur' + pl + ' '; });
        out = out.replace(/\btantte(s?)\b/g, function (m, pl) { return 'tante' + pl + ' '; });
        out = out.replace(/\bpoumonn\b/g, 'poumon ');
        out = out.replace(/\b(nee?s?) ne ((?:19|20)\d\d)\b/g, '$1 en $2');                 // "née ne 1939" (a typo), same length
        out = out.replace(/\b(cancers?|k|ca|carcinome) du sien\b/g, function (m, w) { return w + ' du sein'; });
        out = out.replace(/\b(brca|palb|mlh|msh|pms|chek) ([1-6])\b(?!\s*(?:ans?|fois|cas|patient|freres?|soeurs?|enfants?|x)\b)/g, '$1$2 ');   // "BRCA 1", same length
        // English: "passed away" -> "died", "dx 47", "dx at 47" -> "at 47", "ages 15 and 12" -> "aged", same length
        out = out.replace(/\bpassed(?: away\b|(?= (?:at|aged) (?:the age of |age )?\d))/g, function (m) { return new Array(m.length - 3).join(' ') + 'died'; });   // not "passed on the gene"
        out = out.replace(/\bdx(?:'?d)?(?: at| age| @)?(?= \d{1,3}\b(?!\s*\/))/g, function (m) { return new Array(m.length - 1).join(' ') + 'at'; });
        out = out.replace(/\bwhen (?:he|she) was(?: aged)?(?= \d{1,3}\b)/g, function (m) { return new Array(m.length - 1).join(' ') + 'at'; });   // "diagnosed when she was 38"
        out = out.replace(/\bages(?= \d{1,3}\b)/g, 'aged');
        out = out.replace(/\b[cp]\.\(?[a-z*]*\d[\w*>+=-]*\)?/g, function (m) { return m.replace(/./g, ' '); });   // "c.5266dupC", "p.(Gln1756fs)": its dot is not the end of the sentence
        out = out.replace(/\b((?:rob|inv|ins|der|t)\((?:\d{1,2}|x|y));(?=(?:\d{1,2}|x|y)\))/g, '$1/');                 // "t(13;14)": not the end of the sentence
        // "t(11/22)(q23;q11)", "inv(9)(p12q13)": one word, neither an age nor the end of the sentence (same length)
        out = out.replace(/\b(?:rob|inv|ins|der|del|dup|t|r|i)\((?:\d{1,2}|x|y)(?:\/(?:\d{1,2}|x|y))*\)(?:\([pq][\dpq.;\/]*\))?/g, function (m) { return m[0] + new Array(m.length).join('x'); });
        var english = isEnglish(out), extra = null, french = null;
        if (english) { var en = englishNotes(out, map, src); out = en.text; map = en.map; extra = en.extra; }
        else { french = frenchNotes(out, map, src); out = french.text; map = french.map; }
        var each = eachOfList(out, map, src, english); out = each.text; map = each.map;
        out = dashBrackets(out);
        map.push(src.length);
        return { text: out, map: map, src: src, english: english, extra: extra, french: french || {} };
    }

    // D103: "trois enfants : Paul, 35 ans, Julie, 32 ans, et Marc, 28 ans", "3 sœurs : 60 ans, RAS ; 57 ans, mélanome à 40 ans ;
    // 52 ans": what is said after each age is of that one, not of the three. Written again as the rules below read it: "un enfant, Paul,
    // 35 ans, un enfant, Julie, 32 ans…". Only when as many people are described as were counted, all with a name or none, and before
    // another relative is named; in a sentence that names nobody before them, or only whose they are, or brothers and sisters. -> {text, map}
    var EACH = {
        fr: { head: /\b(\d|deux|trois|quatre|cinq|six|sept|huit|neuf)\s+(?:(?:petite?s?|grande?s?|jeunes|autres)\s+)?(enfants|garcons|fils|filles|freres|soeurs|oncles|tantes)((?:\s+(?:paternel|maternel)(?:le)?s)?)(\s*[:,(]\s*)/g,
              one: { enfants: 'un enfant', garcons: 'un garcon', fils: 'un fils', filles: 'une fille', freres: 'un frere', soeurs: 'une soeur', oncles: 'un oncle', tantes: 'une tante' },
              kin: /\b(?:meres?|peres?|parents|freres?|soeurs?|demi-\w+|oncles?|tantes?|cousine?s?|grands?[- ]\w+|gp[pm]|gm[pm]|fratrie|fils|filles?|garcons?|enfants?|nieces?|neveux?|jumeaux?|jumelles?|conjointe?|mari|epouse?|epoux|compagn(?:on|e))\b/,
              age: '(?:agee?s? de\\s+)?\\d{1,3}\\s*ans\\b|nee?s?\\s+(?:en\\s+(?:19|20)\\d\\d|le\\s+\\d)', dead: 'decede?e?\\s+(?:a\\s+\\d|en\\s+(?:19|20)\\d\\d)|dcde?e?\\s+a\\s+\\d' },
        en: { head: /\b(\d|two|three|four|five|six|seven|eight|nine)\s+(?:(?:older|younger|other|healthy)\s+)?((?:maternal |paternal )?)(children|kids|sons|daughters|brothers|sisters|uncles|aunts)(\s*[:,(]\s*)/g,
              one: { children: 'a child', kids: 'a child', sons: 'a son', daughters: 'a daughter', brothers: 'a brother', sisters: 'a sister', uncles: 'uncle', aunts: 'aunt' },
              kin: /\b(?:mother|father|mom|mum|dad|parents|brothers?|sisters?|half-\w+|sibs?|siblings?|aunts?|uncles?|grand\w+|m[gm][mf]|pg[mf]|sons?|daughters?|children|child|kids?|cousins?|husband|wife|partner|nephews?|nieces?|twins?)\b/,
              age: '(?:aged?\\s+)?\\d{1,3}\\s*(?:-?\\s*years?(?:[ -]old)?|y\\/?o|yrs?(?: old)?|y)\\b|aged?\\s+\\d{1,3}\\b|born\\s+(?:in\\s+)?(?:19|20)\\d\\d', dead: 'died\\s+(?:at|in)\\s+(?:the age of\\s+)?\\d',
              bare: '\\d{1,3}(?=\\s*(?:[,;)]|\\.(?:\\s|$)|$))' }        // "Jane, 50, … and Mary, 47": after a first name only
    };
    function eachOfList(text, map, src, english) {
        var W = english ? EACH.en : EACH.fr, m, todo = [];
        W.head.lastIndex = 0;
        while ((m = W.head.exec(text)) !== null) {
            var word = m[english ? 3 : 2], side = m[english ? 2 : 3].trim(), n = toNumber(m[1]), from = m.index + m[0].length, sep = m[4].trim();
            var start = Math.max(text.lastIndexOf('\n', m.index), text.lastIndexOf('. ', m.index), text.lastIndexOf(';', m.index)) + 1, before = text.slice(start, m.index);
            var sibs = /^(?:freres|soeurs|brothers|sisters)$/.test(word) && !W.kin.test(before.replace(/\b(?:(?:un|une|\d|deux|trois|an?|one|two|three)\s+)(?:freres?|soeurs?|brothers?|sisters?)\b/g, ' '));
            // "Sa tante maternelle a deux filles : …": one relative, whose they are
            var kins = before.match(new RegExp(W.kin.source, 'g')) || [], owner = kins.length === 1 && /\s(?:a|avait|has|had)\s+$/.test(before);
            if (!(n > 1) || (kins.length && !sibs && !owner)) continue;
            var end = from + text.slice(from).search(sep === '(' ? /[)\n]|$/ : /\.(?=\s|$)|\n|$/), close = sep === '(' && text[end] === ')' ? end : -1;
            var other = text.slice(from, end).search(W.kin);
            if (other >= 0) { end = from + other; close = -1; if (sep === '(') continue; }
            // where each one begins: after a comma, a semicolon or "et", a first name or not, then an age or a birth
            var found = null;
            [W.age, W.age + '|' + W.dead].concat(W.bare || []).some(function (what) {
                var re = new RegExp('(^|[,;]\\s*(?:(?:et|and)\\s+)?|\\b(?:et|and)\\s+)((?:([a-z][a-z\'-]+(?: [a-z][a-z\'-]+)?)\\s*(?:[,:(]\\s*|\\s))?)(?=' + what + ')', 'g'), body = text.slice(from, end), x, list = [];
                while ((x = re.exec(body)) !== null) {
                    if (!x[0].length) re.lastIndex++;
                    var at = from + x.index + x[1].length, name = x[3] || '';
                    // a first name: each word with a capital in the text, and only the first letter
                    var real = name && name.split(' ').every(function (w, i) { var o = src.slice(map[at + (i ? name.indexOf(' ') + 1 : 0)]); return new RegExp('^[' + UP + '][' + LOW + "'’-]").test(o); });
                    if (name && !real) return false;
                    list.push({ at: at, named: !!real, semi: x[1][0] === ';' ? from + x.index : -1,
                                bare: what === W.bare ? from + x.index + x[0].length + body.slice(x.index + x[0].length).match(/^\d+/)[0].length : -1 });
                }
                if (list.length === n && list[0].at === from && list.every(function (y) { return y.named === list[0].named && (y.named || y.bare < 0); })) found = list;
                return !!found;
            });
            if (!found) continue;
            var one = (english && side ? (/^(?:uncles|aunts)$/.test(word) ? 'a ' + side + ' ' : '') : '') + W.one[word] + (!english && side ? ' ' + side.replace(/s$/, '') : '') + ', ';
            todo.push({ a: m.index, b: from, w: one });
            found.forEach(function (y) { if (y.bare >= 0) todo.push({ a: y.bare, b: y.bare, w: ' years old' }); });
            found.slice(1).forEach(function (y) {
                todo.push({ a: y.at, b: y.at, w: one });
                if (y.semi >= 0) todo.push({ a: y.semi, b: y.semi + 1, w: ',' });        // the same sentence: whose they are is still known
            });
            if (close >= 0) todo.push({ a: close, b: close + 1, w: ' ' });
            W.head.lastIndex = end;
        }
        todo.sort(function (x, y) { return y.a - x.a; }).forEach(function (t) {
            // the comma put before a first name has the place of the name: read there in the text as it was written
            var at = []; for (var i = 0; i < t.w.length; i++) at.push(map[t.w.length > 2 && i >= t.w.length - 2 ? t.b : Math.min(t.a + i, t.b)]);
            text = text.slice(0, t.a) + t.w + text.slice(t.b);
            map = map.slice(0, t.a).concat(at, map.slice(t.b));
        });
        return { text: text, map: map };
    }

    // A letter copied from a PDF with all its line breaks lost ("… GMP décédée d'une typhoïde Mère CORDIER Jeanne née en
    // 1917 … GPM décédé … deux filsEnfants : …"): the positions where its lines began. Only for a line with at least
    // three parents or grandparents that start without any punctuation before them.
    function lostLineBreaks(src) {
        var at = {}, lineRe = /[^\r\n]+/g, line;
        var HEAD = /(Histoire (?:personnelle|familiale)|(?:Ant[ée]c[ée]dents?|ATCD) (?:personnels?|familiaux|familial))(?![a-zà-ÿ])|(G[PM][PM]|Grand[- ]?(?:p[èe]re|m[èe]re) (?:paternel|maternel)(?:le)?)(?![A-Za-zà-ÿ])|(P[èe]re|M[èe]re)(?= +(?!de (?:Mme|Madame|M\.|Monsieur))\S| *:)|(Fratrie)(?= *:| de ?\d| de [a-z])|(Enfants)(?= *:| +(?:une?|deux|trois|quatre|cinq|six|\d)\b)/g;
        while ((line = lineRe.exec(src)) !== null) {
            var heads = [], bare = 0, lastGrand = -1, h;
            HEAD.lastIndex = 0;
            while ((h = HEAD.exec(line[0])) !== null) {
                var before = line[0].slice(0, h.index);
                // "deux filsEnfants", "RPHistoire personnelle": stuck to the word before; "grand-Père", "son Père", "GPP et GMP": not a start
                if (/[-–'’(]\s*$/.test(before) || /[A-ZÀ-Ý]$/.test(before) && !h[1] || /(?:^|[^A-Za-zà-ÿ])(?:et|ou|de|du|des|d|la|le|les|son|sa|ses|leurs?|chez|pour|par|cette|ce|grande?)\s+$/i.test(before)) continue;
                if (h[2]) lastGrand = heads.length;
                if ((h[2] || h[3]) && /[^\s.;:,!?•*]\s*$/.test(before)) bare++;
                heads.push({ at: h.index, fratrie: !!h[4] });
            }
            if (bare < 3) continue;
            heads.forEach(function (x, k) {
                // "Fratrie de 3" after a parent is the parent's; after the last grandparent of the letter, the index case's
                if (x.at > 0 && (!x.fratrie || (lastGrand >= 0 && k > lastGrand && k === lastGrand + 1))) at[line.index + x.at] = true;
            });
        }
        return at;
    }

    // "un frère né en 1950 – deux filles- ; deux sœurs nées en 1956 –cancer du col- - une fille- et 1963 – deux fils": dashes
    // used as brackets after a year of birth, same length. The last one may be left open.
    function dashBrackets(text) {
        return text.replace(/[^\n]+/g, function (line) {
            if (!/(?:19|20)\d\d\s+[–—-]/.test(line)) return line;
            var c = line.split(''), m, closedOnce = false;
            var OPEN = /(?:19|20)\d\d\s+([–—-])\s*(?=[a-z])/g;
            if (!/\bnee?s? en [^.;()]*?(?:19|20)\d\d\s+[–—-]\s*[a-z]/.test(line)) return line;
            while ((m = OPEN.exec(line)) !== null) {
                var o = m.index + m[0].search(/[–—-]/), q = OPEN.lastIndex, end = -1, joins = [];
                for (; q < line.length && !/[;.()]/.test(line[q]); q++) {
                    if (!/[–—-]/.test(line[q]) || !/[a-z0-9]/.test(line[q - 1])) continue;
                    var join = line.slice(q).match(/^[–—-]\s*[–—-]\s*(?=[a-z])/);
                    if (join) { joins.push([q, q + join[0].search(/[–—-]\s*$/)]); q += join[0].length - 1; continue; }   // "- - une fille-"
                    if (/^[–—-]\s*(?:$|[;,.)]|et\b|and\b)/.test(line.slice(q))) { end = q; break; }
                }
                if (end < 0 && !(closedOnce && q >= line.length)) continue;
                c[o] = '(';
                joins.forEach(function (j) { c[j[0]] = ' '; c[j[1]] = ','; });
                if (end >= 0) { c[end] = ')'; closedOnce = true; OPEN.lastIndex = end; }
            }
            return c.join('');
        });
    }

    // ------------------------------------------------------------------ English clinical shorthand
    // "Pt 38yo F, BC dx 36", "MGM: dec. 61, ovarian ca", "G1P0, 21w3d": rewritten into the words the rules below read.
    // Only for a text in English (french letters are never touched); map keeps the place of each word in the
    // original text, so that the names of diseases and the passages not added are shown as the user wrote them.

    var EN_WORDS = /\b(?:the|and|her|his|with|had|has|was|died|healthy|well|mother|father|mom|mum|dad|brothers?|sisters?|sibs?|siblings?|aunt|uncle|maternal|paternal|patient|pt|(?:\d{1,3}\s?)?y\/?o|proband|breast|ovarian|bowel|born|deceased|diagnosed|b(?=\.?\s(?:19|20)\d\d)|pmh|fh|dx|dec|unaffected|female|male|old|weeks?|couple|children|kids|alive|partner|years|at|of|is|are|were|who|she|he|they|now|not|no|for|from|by|cousins?|daughters?|sons|dau|bro|sis|m[gm][mf]|pg[mf]|\d{1,3}[mf])\b/g;
    var FR_WORDS = /\b(?:le|la|les|un|une|du|des|de|et|est|son|sa|ses|avec|elle|il|mere|pere|freres?|soeurs?|tante|oncle|chez|ans|decedee?|dcd|fille|fils|cote|enfants|atcd|patiente|sans|pas)\b/g;
    function isEnglish(text) {
        var en = (text.match(EN_WORDS) || []).length, fr = (text.match(FR_WORDS) || []).length;
        return en >= 2 && en > 2 * fr;
    }

    var EN_NUM = '(\\d{1,2}|an?|one|two|three|four|five|six|seven|eight|nine|ten)';
    // the acronyms of cancers, in capitals in the text
    var EN_CANCERS = { bc: 'breast cancer', tnbc: 'breast cancer', dcis: 'breast cancer', idc: 'breast cancer', oc: 'ovarian cancer', crc: 'colorectal cancer', rcc: 'renal cancer',
                       hcc: 'liver cancer', pdac: 'pancreatic cancer', nsclc: 'lung cancer', sclc: 'lung cancer' };
    var EN_LOSS = '(sab|spontaneous abortion|miscarriage|biochemical(?: pregnancy)?|chemical pregnancy|mab)';
    var EN_IUFD = '(iufd|iud|stillbirth|stillborn|(?:intrauterine )?f?o?etal (?:demise|death))';
    var EN_TOP = '(top|termination(?: of pregnancy)?|tfmr)';
    var EN_KIN = /\b(?:mother|father|mom|mum|dad|parents|brothers?|sisters?|sibs?|siblings?|aunts?|uncles?|grand\w+|m[gm][mf]|pg[mf]|sons?|daughters?|children|kids?|cousins?|husband|wife|partner|nephews?|nieces?)\b/;

    var EN_TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
    var EN_TEENS = { thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
    // where a denied list ends: "never had cancer, died at 50", "no history of cancer but her sister…"
    var EN_AFTER_LIST = /\s*,?\s*\b(?:but|however|although|though|except|apart from|and (?:he|she|his|her|is|was|died|has|had|there|the)|who|whose|he|she|his|her|their|died|is|was|has|had|now|aged?|alive|deceased|mother|father|mum|mom|dad|parents|brothers?|sisters?|aunts?|uncles?|sons?|daughters?|children|on (?:the|her|his)|in (?:the|her|his|either|this)|at \d|\d+ ?yo)\b|\s*,\s*\d|\s+-\s/;
    // common first names, for the sex of someone who writes "I'm Mark, I'm 48"
    var EN_MEN = /^(?:Adam|Adrian|Alan|Albert|Alexander|Alfie|Andrew|Anthony|Arthur|Barry|Ben|Benjamin|Brian|Callum|Carl|Charles|Christopher|Colin|Craig|Daniel|Darren|David|Dean|Dennis|Derek|Donald|Douglas|Edward|Eric|Ethan|Finn|Frank|Fred|Gareth|Gary|Geoffrey|George|Gerald|Graham|Harold|Harry|Henry|Hugh|Ian|Isaac|Jack|Jacob|James|Jason|Jeffrey|Jeremy|Joe|John|Jonathan|Joseph|Joshua|Keith|Ken|Kenneth|Kevin|Larry|Leo|Liam|Louis|Lucas|Luke|Malcolm|Mark|Martin|Matthew|Michael|Mike|Mohammed|Muhammad|Nathan|Neil|Nicholas|Nigel|Noah|Oliver|Oscar|Owen|Patrick|Paul|Peter|Philip|Ralph|Raymond|Richard|Robert|Roger|Ronald|Ryan|Samuel|Scott|Sean|Simon|Stephen|Steven|Stuart|Theo|Thomas|Tim|Timothy|Toby|Tom|Tony|Trevor|Tyler|Victor|Vincent|Walter|William|Zachary|Greg|Gregory|Jeff|Josh|Max|Phil|Rob|Bob|Bill|Dan|Dave|Nick|Steve|Rick|Aaron|Elliot|Harvey|Marcus|Julian|Felix|Hugo)$/;
    var EN_WOMEN = /^(?:Abigail|Agnes|Alice|Alison|Amanda|Amelia|Amy|Andrea|Angela|Ann|Anna|Anne|Ava|Barbara|Beth|Betty|Brenda|Carol|Caroline|Catherine|Charlotte|Chloe|Christine|Claire|Clare|Danielle|Deborah|Debra|Diana|Diane|Donna|Dorothy|Eleanor|Elizabeth|Ella|Emily|Emma|Eva|Evelyn|Fatima|Fiona|Florence|Frances|Freya|Georgia|Gillian|Grace|Hannah|Heather|Helen|Holly|Isabella|Isla|Jane|Janet|Janice|Jean|Jennifer|Jessica|Joan|Joanna|Joanne|Judith|Judy|Julia|Julie|Karen|Kate|Katherine|Kathleen|Kelly|Kimberly|Laura|Lauren|Leah|Lily|Linda|Lisa|Louise|Lucy|Margaret|Maria|Marie|Martha|Mary|Megan|Melissa|Mia|Michelle|Molly|Nancy|Natalie|Nicola|Nicole|Olivia|Pamela|Patricia|Paula|Pauline|Phoebe|Poppy|Rachel|Rebecca|Rose|Ruby|Ruth|Samantha|Sandra|Sarah|Sharon|Sheila|Shirley|Sophia|Sophie|Stephanie|Susan|Tracey|Tracy|Vanessa|Victoria|Wendy|Zoe|Olga|Clara|Irene|Ellen|Jenny|Monica|Rosa|Sara|Naomi|Esther|Miriam|Nina|Vera|Elena|Audrey|Camille)$/;
    var EN_KEYWORDS = ['mother', 'father', 'brother', 'sister', 'daughter', 'uncle', 'maternal', 'paternal', 'grandmother', 'grandfather', 'cancer', 'breast', 'ovarian', 'colon', 'polyps', 'prostate', 'pancreatic', 'colorectal', 'endometrial', 'melanoma', 'healthy', 'deceased', 'diagnosed', 'unaffected'];
    var EN_NOT_TYPOS = /^(?:color|colons|colony|colonic|polyp|bother|farther|further|fathered|mothered|cancel|cancels|health|decreased|diagnoses|diagnose|affected|prostatic|ovaries|breasts|breadth|uncles|melanomas|moth|motherly|fatherly|brotherly|sisterly)$/;
    // the word meant, one keystroke away (a letter missing, added, changed, or two swapped), same first letter; null when the word is right or unknown
    function enTypo(w) {
        if (/[^s]s$/.test(w) && w.length > 6 && EN_KEYWORDS.indexOf(w.slice(0, -1)) < 0) { var one_ = EN_NOT_TYPOS.test(w) ? null : enTypo(w.slice(0, -1)); if (one_ && /^(?:daughter|brother|sister|uncle)$/.test(one_)) return one_ + 's'; }
        if (EN_KEYWORDS.indexOf(w) >= 0 || EN_KEYWORDS.indexOf(w.replace(/s$/, '')) >= 0 || EN_NOT_TYPOS.test(w)) return null;
        for (var i = 0; i < EN_KEYWORDS.length; i++) {
            var k = EN_KEYWORDS[i], d = w.length - k.length;
            if (k[0] !== w[0] || d < -1 || d > 1) continue;
            var a = 0, b = 0;
            while (a < w.length && a < k.length && w[a] === k[a]) a++;
            while (b < w.length - a && b < k.length - a && w[w.length - 1 - b] === k[k.length - 1 - b]) b++;
            var x = w.slice(a, w.length - b), y = k.slice(a, k.length - b);
            if ((x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0])) return k;
        }
        return null;
    }

    // Replaces a match by other words (rep: a string or a function returning one, null for no change); the place of
    // the new words is that of the words replaced. A blank keeps its length. -> {text, map}
    function replaceWords(text, map, src, re, rep, ok) {
        var out = '', m2 = [], last = 0, m;
        re = new RegExp(re.source || re, 'g');
        while ((m = re.exec(text)) !== null) {
            if (!m[0].length) { re.lastIndex++; continue; }
            var a = m.index, b = a + m[0].length;
            if (ok && !ok(src.slice(map[a], map[b - 1] + 1), m, a)) continue;
            var w = typeof rep === 'function' ? rep(m, a) : rep.replace(/\$(\d)/g, function (x, n) { return m[+n] || ''; });
            if (w == null || w === m[0]) continue;
            out += text.slice(last, a); m2 = m2.concat(map.slice(last, a));
            var p0 = map[a], p1 = map[b - 1];
            // the words kept at the start and at the end of the match keep their exact place
            var same0 = 0, same1 = 0, short_ = Math.min(w.length, b - a);
            while (same0 < short_ && w[same0] === m[0][same0]) same0++;
            while (same1 < short_ - same0 && w[w.length - 1 - same1] === m[0][b - a - 1 - same1]) same1++;
            for (var i = 0; i < w.length; i++) { out += w[i]; m2.push(!i && same1 === w.length ? p0 : i < same0 ? map[a + i] : i >= w.length - same1 ? map[b - (w.length - i)] : w.length === b - a ? map[a + i] : i === w.length - 1 ? p1 : p0 + Math.floor(i * (p1 - p0) / w.length)); }
            last = b;
        }
        return { text: out + text.slice(last), map: m2.concat(map.slice(last)) };
    }

    // The cancers of "antécédents familiaux de cancer du sein" are told of relatives further on in the text: nothing to list
    function toldLater(phrase, after, kin) {
        if (!kin.test(after)) return false;
        if (/\batteinte?s?\b/.test(after)) return true;            // of it: the disease of the family
        var words = (phrase.match(/[a-z]{4,}/g) || []).filter(function (w) {
            return !/^(?:antecedents?|atcds?|histoire|contexte|heredite|famil\w+|dans|maternel\w*|paternel\w*|maternal|paternal|proches?|important\w*|evocat\w+|suspect\w*|compatible|fort\w*|faveur|multiples?|plusieurs|cancers?|maladies?|syndromes?|history|strong|significant|positive|known|suggestive|with|both|other|types?|disease)$/.test(w);
        });
        return words.length ? words.every(function (w) { return after.indexOf(w.replace(/s$/, '')) >= 0; }) : /\b(?:cancer|carcinom|tume?o|melanom|neo|leucemi|leukaemi|leukemi|lymphom)/.test(after);
    }
    // French letters outside cancer genetics, put in the words the rules below read. -> {text, map, sex, months, firstName, asked, listed}
    //   sex, months, firstName: of the index case, said by the first words ("Garçon de 5 ans adressé pour…", "Nourrisson de 4 mois",
    //   "Léo est né le…"); asked: the disease of a presymptomatic test, which the index case does not have (D51); listed: suspected (D31)
    var NAMED_DISEASE = '(?:maladie|syndrome|myopathie|dystrophie|ataxie|amyotrophie|neuropathie|cardiomyopathie|neurofibromatose|mucoviscidose|drepanocytose|hemophilie|hemochromatose|polykystose|sclerose|retinite|osteogenese)';
    // what a sentence made of a disease alone begins with
    var ALONE = '(?:trisomie|monosomie|syndrome|maladie|myopathie|(?:amyo|dys)trophie|neuropathie|ataxie|mucoviscidose|drepanocytose|thalassemie|hemophilie|neurofibromatose|surdite|retinite|cardiomyopathie|cardiopathie|epilepsie|encephalopathie|deficience intellectuelle|autisme|micro(?:deletion|duplication)|achondroplasie|osteogenese|craniostenose|albinisme|phenylcetonurie|leucodystrophie|polykystose)';
    function frenchNotes(text, map, src) {
        var out = { sex: '', months: null, firstName: '', asked: '', listed: [] }, m;
        function sub(re, rep, ok) { var r = replaceWords(text, map, src, re, rep, ok); text = r.text; map = r.map; }
        var original = function (a, b) { return src.slice(map[a], map[b - 1] + 1).replace(/\s+/g, ' ').trim(); };
        var sexOf = function (w) { return /^(?:garcon|garconnet|homme|h|jeune homme|adolescent|patient|petit garcon)$/.test(w) ? 'M' : /^(?:fille|fillette|petite fille|femme|f|jeune femme|jeune fille|adolescente|patiente)$/.test(w) ? 'F' : ''; };
        // the first pronoun, "il" or "elle", before any relative is named
        var pronoun = function (from) {
            var p = text.slice(from).match(/\b(il|elle)\b(?! (?:s agit|existe|y a|n y a|est (?:note|retrouve)))/), k = text.slice(from).search(/\b(?:mere|pere|parents|freres?|soeurs?|oncles?|tantes?|cousine?s?|grand|fratrie|conjointe?|mari|epouse?)\b/);
            return p && (k < 0 || p.index < k) ? (p[1] === 'il' ? 'M' : 'F') : '';
        };
        // D9: "dans la soixantaine", "cancer du sein 60aine", "fin de la quarantaine": 60, 60, 47 ("a", "vers": as an age)
        sub(/(?:\b(debut|milieu|fin) )?(?:\b(?:dans|vers|a|de|au|en) )*(?:\b(la|sa) )?\b(vingtaine|trentaine|quarantaine|cinquantaine|soixantaine|[2-9]0 ?aine)\b(?: d annees)?(?! (?:de|d)\b(?! (?:une?|la|l|son|sa)\b))/, function (m_, a) {
            if (!m_[2] && !/\d/.test(m_[3])) return null;               // "une trentaine", "mise en quarantaine"
            var ten = /^\d/.test(m_[3]) ? +m_[3][0] : { v: 2, t: 3, q: 4, c: 5, s: 6 }[m_[3][0]];
            return (/\bau $/.test(text.slice(0, a)) ? '' : 'a ') + (ten * 10 + ({ milieu: 5, fin: 7 }[m_[1]] || 0)) + ' ans';
        });
        sub(/\b(\d{1,2} ans) et demi\b/, '$1');
        // "Enfant issu d'un don de sperme, 4 ans, …": how he or she was conceived in the comment, then the age as usual
        sub(/^(\s*(?:garcon|fille|enfant|homme|femme|patiente?|nourrisson|bebe))\s+((?:nee?|issue?|concue?)\s+(?:d une?|de|par|apres)\s+(?:don\b|fiv\b|fecondation in vitro|pma\b|amp\b|icsi\b|insemination)[^,.;\n]{0,40})(?=,)/, function (m_, a) {
            out.note = original(a + m_[0].length - m_[2].length, a + m_[0].length);
            return m_[1] + m_[0].slice(m_[1].length).replace(/./g, ' ');
        });
        // "Nouveau-né garçon, J5, adressé pour": his sex and his age in days
        sub(/^(\s*nouveau-ne)e?\s+(?:de sexe\s+)?(garcon|fille|masculin|feminin)(\s*,?\s*)(?:a\s+|de\s+)?j\s?(\d{1,2})\b/, function (m_) {
            out.sex = /^(?:garcon|masculin)$/.test(m_[2]) ? 'M' : 'F';
            return m_[1] + ' de ' + m_[4] + ' jours';
        });
        // "Garçon de 5 ans adressé pour", "Enfant de 3 ans, vu pour", "Femme de 35 ans suivie pour", "Patient de 42 ans": the first words
        m = text.match(/^\s*(?:(?:il s agit d|c est|voici|je vois ce jour|je vois)\s+)?(?:(?:une?|le|la|l|ce|cette|cet)\s+)?(petit garcon|petite fille|jeune homme|jeune femme|jeune fille|garconnet|garcon|fillette|fille|enfant|nourrisson|bebe|nouveau-nee?|adolescente?|homme|femme|h|f|patiente?)\s*,?\s+(?:agee?\s+)?(?:de\s+)?(\d{1,3})\s*(ans?|mois|semaines?|jours?)\b/);
        // "Fille de 12 ans : asthme" opens a list of relatives: a verb is needed
        if (m && /^(?:garcon|fille|enfant)$/.test(m[1]) && !/^[^.;\n]{0,80}\b(?:adressee?|vue?|suivie?|consult\w*|hospitalisee?|amenee?|presentant|presente|qui|chez|atteinte?|porteu\w+|ne|nee)\b/.test(text.slice(m[0].length))
            // "Garçon de 5 mois. Amyotrophie spinale. Un frère de 3 ans": what follows is a disease alone, not another child
            && !new RegExp('^\\s*\\.\\s*' + ALONE + '\\b[^.;:,\\n]{0,70}(?:[.\\n]|$)').test(text.slice(m[0].length))
            // "Garçon de 6 ans, TSA. Mère, 36 ans, …": the mother, and no other child, named after
            && !(/^\s*[,.]/.test(text.slice(m[0].length)) && /\b(?:mere|pere|parents)\b/.test(text) && !/\b(?:enfants?|fils|filles?|garcons?)\b/.test(text.slice(m[0].length).split(/\b(?:mere|pere|parents|grands?-\w+|oncles?|tantes?|freres?|soeurs?)\b/)[0]))) m = null;
        if (m) {
            var at = m[0].lastIndexOf(m[1]), age = +m[2], unit = m[3];
            var said_ = text.match(/^[^\n]{0,400}?\b(?:(?:de )?sexe (masculin|feminin)|(fils|fille) unique)\b/);       // "Bébé de 5 semaines… Fille unique"
            out.at = [map[at + m[1].length], map[m[0].length - 1] + 1];
            out.sex = out.sex || sexOf(m[1]) || (/^\s*(?:enfant|bebe|nourrisson)$/.test(m[1]) && /(?:^|[.;\n])\s*(il|elle) (?:a|avait) (?:une?|\d|deux|trois|quatre) (?:petite?s? |grande?s? )?(?:demi-)?(?:freres?|soeurs?)\b/.test(text) ? (RegExp.$1 === 'il' ? 'M' : 'F') : '') || (/^nouveau-nee$/.test(m[1]) ? 'F' : '') || (said_ ? (/^(?:masculin|fils)$/.test(said_[1] || said_[2]) ? 'M' : 'F') : '') || pronoun(m[0].length);
            if (!/^an/.test(unit)) out.months = /^mois/.test(unit) ? age : /^sem/.test(unit) ? Math.floor(age / 4.35) : 0;
            var head = m[0].slice(0, at), rest = m[0].slice(at);
            sub(new RegExp('^' + m[0].replace(/[()\[\].*+?^${}|\\]/g, '\\$&')), function () {
                return head + (out.sex === 'F' ? 'patiente' : 'patient') + (out.months == null ? ' de ' + age + ' ans' : rest.slice(m[1].length).replace(/./g, ' '));
            });
        } else if ((m = text.match(/^\s*([a-z][a-z'-]+)(?:\s+[a-z]\.?)?\s*(?:,\s*(?=(?:nee?|agee?)\s|\d{1,3}\s*(?:ans|mois)\b)|\s+(?=(?:est|etait)?\s*(?:nee? le|agee? de)\b))/))
            && new RegExp('^[' + UP + '][' + LOW + "'-]+").test(original(m[0].search(/\S/), m[0].search(/\S/) + m[1].length)) && !NOT_FIRST_NAME.test(m[1]) && !NOT_A_NAME.test(m[1]) && !/^(?:enfant|garcon|homme|femme|bebe|nourrisson|adolescente?|proposite|cas|index|dr|pr|docteur|cher|chere|consultation|grossesse|foetus|couple)$/.test(m[1])) {
            // "Léo est né le 12/03/2019, il consulte pour", "Léo, 7 ans, adressé pour"
            var i0 = m[0].search(/\S/), said = text.slice(m[0].length).match(/^\s*(?:est\s+|etait\s+)?(ne|nee|age|agee)\b/);
            out.firstName = original(i0, i0 + m[1].length);
            out.sex = said ? (/ee$/.test(said[1]) ? 'F' : 'M') : pronoun(m[0].length);
            var inMonths = text.slice(m[0].length).match(/^\s*(?:agee?\s+de\s+)?(\d{1,3})\s*mois\b/);
            if (inMonths) { out.months = +inMonths[1]; out.at = [map[m[0].length], map[m[0].length + inMonths[0].length - 1] + 1]; }
            var name_ = m[1];
            sub(new RegExp('^\\s*' + name_ + '\\b(?:\\s+[a-z]\\b\\.?(?=\\s*,))?'), function () { return out.sex === 'F' ? 'patiente' : 'patient'; });
        }
        // "Enfant Yanis, né le 03/05/2023, adressé pour…", "La petite Lina MOREL, 4 ans, …": the same, after the word
        if (!out.at && !out.firstName) sub(new RegExp("^(\\s*(?:(?:l|le|la)\\s+)?(?:enfant|bebe|nourrisson|petite?|jeune|garcon|fille)\\s+)([a-z][a-z'-]+(?:\\s+[a-z][a-z'-]+){0,2})(?=\\s*,\\s*(?:nee?\\b|agee?\\b|\\d{1,3}\\s*(?:ans|mois)\\b))"), function (m_, a) {
            var from = a + m_[1].length, words = original(from, a + m_[0].length).split(' ');
            if (words.some(function (w) { return !new RegExp('^[' + UP + "][A-Za-zÀ-ÿ'’-]*$").test(w) || NOT_A_NAME.test(normalise(w).text.trim()); })) return null;
            var caps = words.filter(function (w) { return w.length > 1 && w === w.toUpperCase(); }), given = words.filter(function (w) { return caps.indexOf(w) < 0; });
            var rest = text.slice(a + m_[0].length), said = rest.match(/^\s*,\s*(nee?|agee?)\b/), months_ = rest.match(/^\s*,\s*(?:agee?\s+de\s+)?(\d{1,3})\s*mois\b/);
            out.firstName = caps.concat(given).join(' ');
            out.sex = /\b(?:petite|fille)\b/.test(m_[1]) ? 'F' : /\b(?:petit|garcon)\b/.test(m_[1]) ? 'M' : said ? (/ee$/.test(said[1]) ? 'F' : 'M') : pronoun(a + m_[0].length);
            var agreed = !out.sex && rest.match(/^[^.;\n]*?[\s,](?:adopte|suivi|adresse|vu|atteint|connu|traite|opere)(e?)\b/);      // "Enfant Maël, 9 mois, adopté"
            if (agreed) out.sex = agreed[1] ? 'F' : 'M';
            if (months_) { out.months = +months_[1]; out.at = [map[a + m_[0].length], map[a + m_[0].length + months_[0].length - 1] + 1]; }
            return (out.sex === 'F' ? 'patiente' : 'patient');
        });
        // "Petite fille de 3 ans. Syndrome de Williams.": a disease alone in a sentence, before any relative is named: the index
        // case's. It was left out without a word
        if (out.at || out.firstName) {
            var until = text.search(/\b(?:meres?|peres?|parents|freres?|soeurs?|oncles?|tantes?|cousine?s?|grands?-|fratrie|fils|jumeaux?|jumelles?|conjointe?|mari|epouse?|enfants)\b/);
            sub(new RegExp('([.\\n]\\s*)(' + ALONE + '\\b[^.;:,\\n]{0,70}?)(?=\\s*(?:[.\\n]|$))'), function (m_, a) {
                if ((until >= 0 && a > until) || /\b(?:est|sont|a|ont|pas|sans|non|ni|exclue?|ecartee?|eliminee?|recherche|chez|suspectee?|possible|probable|familiale?)\b/.test(m_[2])) return null;
                return m_[1] + (out.sex === 'F' ? 'elle est atteinte de ' : 'il est atteint de ') + m_[2];
            });
        }
        // "décédé subitement à 41 ans": said in the comment, as "mort subite"
        sub(/\b(decedee?|mort|morte) (?:subitement|brutalement|de facon (?:subite|brutale))\b(?=\s*(?:$|[,.;)\n]|(?:a|vers) (?:l age de )?\d{1,3} ans\s*(?:$|[,.;)\n])))/, 'decede de mort subite');
        // "grossesse gémellaire monochoriale … le jumeau": monozygotic
        if (/\bgemellaire\s+mono-?chori|\bjumeaux? monochori|\bjumelles? monochori/.test(text)) sub(/\b(jumeau|jumelle)\b(?!\s+(?:mono|homo|di|bi|hetero)\w)/, '$1 monozygote');
        // "un premier enfant": one child
        sub(/\b(une?|leur|son|sa) (?:premiere?|deuxieme|seconde?|troisieme|quatrieme) (?=(?:enfant|fils|fille|garcon)\b(?! (?:d une?|issue?|du) ))/, function (m_) { return m_[1] + ' '; });
        // "Ils ont perdu un enfant à 7 mois": a child, deceased
        sub(/\b(a|ont|avait|avaient) perdu (une?|deux|trois|\d) (enfants?|fils|filles?|garcons?|bebes?|freres?|soeurs?)\b(?![^.;]{0,30}\b(?:decede|mort))/, function (m_) {
            return m_[1] + ' eu ' + m_[2] + ' ' + m_[3] + ' decede' + (/^(?:fille|soeur)/.test(m_[3]) ? 'e' : '') + (/^une?$/.test(m_[2]) ? '' : 's');
        });
        // "Le père du fœtus a 40 ans": the partner of the woman seen, not her father; "la mère du fœtus": herself
        var OF_FETUS = '(?:du (?:foetus|futur bebe|bebe a venir)|de (?:l|cet) enfant a (?:naitre|venir)|de (?:la|cette) grossesse)';
        sub(new RegExp('\\b(?:(?:le|au) )?(?:pere|papa) ' + OF_FETUS + '\\b'), 'son conjoint');
        sub(new RegExp('\\b(?:(?:la|a la) )?(?:mere|maman) ' + OF_FETUS + '\\b'), 'la patiente');
        // D102: what is said of the child she expects goes to the pregnancy, never to a child already born: "enceinte d'une fille", "Elle attend un
        // garçon", "(16 SA, fœtus féminin)", "de jumelles". Put after the word "enceinte", the term first: "enceinte 16 sa foetus feminin"
        var KID = '(?:(?:premiere?|deuxieme|seconde?|troisieme|quatrieme|cinquieme|futur|petite?) )*', BORN = '(?!\\s*,?\\s*\\(?\\s*(?:agee? (?:de )?|de )?\\d{1,2} (?:ans|mois)\\b)(?!\\s*,?\\s*(?:nee?|decedee?|en bonne)\\b)(?! d une (?:autre|premiere|precedente|deuxieme) )';
        sub(new RegExp('\\b(attend|attendent) (?=(?:(?:une?|des|deux) ' + KID + '(?:enfants?|bebes?|garcons?|fils|filles?|jumeaux|jumelles)|(?:son|leur) (?:(?:premier|deuxieme|second|troisieme|quatrieme|cinquieme) )?(?:enfant|bebe))\\b' + BORN + ')'), 'est enceinte de ');
        sub(/\bils est enceinte\b/, 'la patiente est enceinte');
        // "Grossesse en cours (12 SA)", "Enceinte de 14 SA" alone at the start of a sentence: hers
        sub(/(^\s*|[.;\n]\s*)(enceinte|(?:une )?grossesse (?:en cours|evolutive|actuelle))\b(?!\s*:?\s*\(?\s*(?:non|aucune?|pas|0|\?))/, '$1elle est enceinte');
        out.fetus = { findings: [], sex: 'U', twins: 0, twinSex: {}, after: [] };
        var SEX_ = function (w) { return /^(?:masc|garc|fils)/.test(w) ? 'masculin' : /^(?:fem|fille)/.test(w) ? 'feminin' : ''; };
        var KIDS = '(enfant|bebe|foetus|garcon|fils|fillette|fille)\\b(?: (?:unique|singleton))?(?: (?:de )?(?:sexe )?(masculin|feminin)\\b)?', OPEN = '^\\s*[,:;(-]?\\s*\\(?\\s*', CLOSE = '\\s*\\)?';
        var EXPECTED = [
            ['term', new RegExp(OPEN + '(?:(?:a|de|au terme de|terme) ?:? ?)?(\\d{1,2})(?: ?\\+ ?\\d)?\\s*(?:sa|semaines?(?: d amenorrhee)?|sem)\\b' + CLOSE)],
            ['months', /^\s*\(?\s*(?:de )?\d{1,2} mois(?: et demi)?\b\s*\)?(?=\s*,?\s*(?:de |d )(?:une?|son|jum|deux)\b)/],
            ['twins', new RegExp(OPEN + '(?:de |d )(?:des )?(?:(?:deux|vrais|vraies|faux|fausses) )*(jumeaux|jumelles)\\b(?: (?:(?:mono|di|bi)[a-z]+))*(?:\\s*[,:(]\\s*(?:(?:(un garcon et une fille|une fille et un garcon)|(deux garcons)|(deux filles))\\b))?' + CLOSE)],
            ['twins', new RegExp(OPEN + '(?:de |d )(?:(?:(un garcon et d une fille|un garcon et une fille|une fille et un garcon|une fille et d un garcon)|(deux garcons)|(deux filles))\\b)' + CLOSE)],
            ['kid', new RegExp(OPEN + '(?:de |d |du )(?:(?:une?|son|sa|leur|l|cet|cette) )?' + KID + KIDS + BORN + CLOSE)],
            // "C'est un garçon", "Il s'agit d'une fille", in the next sentence too
            ['said', new RegExp('^\\s*[.,:;(-]?\\s*(?:et )?(?:c est|il s agit|ce sera) (?:de |d )?(?:une? |le )?' + KID + KIDS + BORN + CLOSE)],
            ['said', new RegExp('^\\s*[.,:;(-]?\\s*\\(?\\s*(?:(?:le|un|ce) )?(foetus)(?: unique)?(?: est| serait)?(?: apparemment)? (?:de )?(?:sexe )?(masculin|feminin)\\b' + CLOSE)],
            ['said', new RegExp(OPEN + '(?:de )?(sexe)(?: du foetus| foetal)?\\s*:? (masculin|feminin)\\b' + CLOSE)],
            ['said', new RegExp('^\\s*,?\\s*(?:\\(\\s*)?(garcon|fille)(?=\\s*(?:\\)|[.;\\n]|$|,\\s*\\d{1,2} ?sa\\b))' + CLOSE)],
            ['bare', /^\s*[.,:;(-]?\s*\(?\s*(?:(?:le|un) )?foetus(?= (?:avec|presentant|presente|porteur|atteint) (?!(?:une? |des |d une? )?(?:croissance|morphologie|biometrie|bonne?|aucune?|pas|normal\w*|mouvements|activite)\b))/],
            // not sure: to be said by the reader
            ['unsure', new RegExp('^\\s*[.,:;(-]?\\s*\\(?\\s*(?:c est |il s agit )?(?:tres )?(?:probablement|a priori|sans doute|peut-etre|vraisemblablement|plutot|semble-t-il) (?:de |d )?(?:une? )?' + KID + KIDS + BORN + CLOSE)]
        ];
        var ILL = /^\s*,?\s*(?:(?:avec|presentant|presente|porteur d|porteur de|atteint d|atteint de)\s+(?!(?:une? |des |d une? )?(?:croissance|morphologie|biometrie|bonne?|aucune?|pas|normal\w*|mouvements|activite)\b)(?:une? |des |d une? )?)([^.;,()\n]{3,70}?)(?=\s*(?:[.;,()\n]|$|\b(?:consulte|adressee?|vue?)\b))/;
        var readAt = [], from_h = 0, HEAD = /\b(?:enceinte|grossesse (?:en cours|evolutive|actuelle))\b/g, h_;
        while (HEAD.lastIndex = from_h, (h_ = HEAD.exec(text)) !== null) {
            var start_ = h_.index + h_[0].length, at_h = start_, term_ = '', sexes = [], kid_ = false, twins_ = false, go = true, open_ = 0;
            from_h = start_;
            if (/\b(?:pas|jamais|non|ni)(?: ete)? $/.test(text.slice(Math.max(0, h_.index - 12), h_.index))) continue;
            while (go) {
                go = false;
                for (var e_ = 0; e_ < EXPECTED.length && !go; e_++) {
                    var kind_ = EXPECTED[e_][0], x_ = EXPECTED[e_][1].exec(text.slice(at_h));
                    // "un deuxième enfant, une fille"
                    if (!x_ && kind_ === 'said' && kid_ && !sexes.length) x_ = new RegExp('^\\s*,\\s*une? ' + KID + '(garcon|fille)\\b(?=\\s*(?:[.,;)\\n]|$))' + BORN).exec(text.slice(at_h));
                    if (!x_ || (kind_ === 'term' && term_) || (!/^(?:term|unsure|bare|months)$/.test(kind_) && sexes.length) || (kind_ === 'kid' && (kid_ || twins_)) || (kind_ === 'twins' && kid_)) continue;
                    if (kind_ === 'bare' && kid_) continue;
                    x_[0] = x_[0].replace(/\s+$/, '');
                    if (kind_ === 'term') term_ = x_[1];
                    else if (kind_ === 'bare') kid_ = true;
                    else if (kind_ === 'months') { /* not weeks: left to be typed */ }
                    else if (kind_ === 'twins') {
                        twins_ = true;
                        var both_ = x_.length > 4 ? x_.slice(2) : x_.slice(1), girls = x_[1] === 'jumelles';
                        sexes = both_[0] ? ['masculin', 'feminin'] : both_[1] ? ['masculin', 'masculin'] : both_[2] || girls ? ['feminin', 'feminin'] : ['inconnu', 'inconnu'];
                    }
                    else if (kind_ === 'unsure') out.listed.push({ start: map[at_h + x_[0].search(/[a-z]/)], end: map[at_h + x_[0].replace(/[\s)]+$/, '').length - 1] + 1, reason: 'sex' });
                    else {
                        var sx = SEX_(x_[2] || '') || SEX_(x_[1]);
                        if (!sx && kind_ === 'said') continue;
                        if (sx) sexes = [sx];
                        kid_ = true;
                    }
                    open_ += (x_[0].match(/\(/g) || []).length - (x_[0].match(/\)/g) || []).length;
                    at_h += x_[0].length; go = true;
                }
            }
            // "fœtus masculin avec agénésie rénale": of the pregnancy, not hers (D32)
            var ill = ILL.exec(text.slice(at_h));
            if (ill && kid_) {
                var ill0 = at_h + ill[0].lastIndexOf(ill[1]);
                out.fetus.findings.push({ start: map[ill0], end: map[ill0 + ill[1].length - 1] + 1, twin: '' });
                at_h += ill[0].length;
            }
            // what follows the fetus up to the end of the sentence, or to someone else: whose sign it is is not said
            if (/\bfoetus\b/.test(text.slice(start_, at_h))) {
                var tail_ = /^[^.;\n]*/.exec(text.slice(at_h))[0], cut_ = tail_.search(/\b(?:elle|il|qui|consulte|suivie|adressee?|son|sa|ses|la patiente|frere|soeur|mere|pere|tante|oncle|mari|conjoint)\b/);
                if (cut_ >= 0) tail_ = tail_.slice(0, cut_);
                if (tail_.trim()) out.fetus.after.push({ start: map[at_h], end: map[at_h + tail_.length - 1] + 1 });
            }
            // "L'échographie montre un fœtus masculin", in the same sentence or the next one, no loss in between
            if (!sexes.length) {
                var later = /^([^.;\n]*(?:[.;\n][^.;\n]*)?)/.exec(text.slice(at_h))[1], seen_ = /\b(?:(?:le |un |d un )?foetus(?: est)?|bebe) (?:de )?(?:sexe )?(masculin|feminin)\b/.exec(later);
                if (seen_ && !/\b(?:img|mfiu|fcs|fausses?|interruption|mort|deces|decede|perdu|soeur|belle-soeur|cousine|fille)\b/.test(later.slice(0, seen_.index))) { sexes = [seen_[1]]; readAt.push(map[at_h + seen_.index + seen_[0].lastIndexOf(seen_[1])]);
                    // "a montré un fœtus de sexe masculin, porteur d'une hernie diaphragmatique"
                    var p0 = at_h + seen_.index + seen_[0].length, ill2 = ILL.exec(text.slice(p0));
                    if (ill2) {
                        var ill20 = p0 + ill2[0].lastIndexOf(ill2[1]);
                        out.fetus.findings.push({ start: map[ill20], end: map[ill20 + ill2[1].length - 1] + 1, twin: '' });
                        text = text.slice(0, p0) + ' '.repeat(ill2[0].length) + text.slice(p0 + ill2[0].length);
                    }
                }
            }
            if (at_h === start_ && !sexes.length) continue;
            var whole = text.slice(h_.index, at_h), past = /\b(?:etait|a ete|avait ete|fut|est tombee)(?: alors| deja)? $/.test(text.slice(Math.max(0, h_.index - 22), h_.index)), put;
            if (past && (kid_ || twins_ || sexes.length)) {          // "elle était enceinte d'une fille": born, or lost? Not told
                out.listed.push({ start: map[h_.index], end: map[at_h - 1] + 1, reason: 'orphan' });
                put = ' '.repeat(whole.length);
            }
            else put = h_[0] + (term_ ? ' ' + term_ + ' sa' : '') + (sexes.length ? ' foetus ' + sexes.join(' et foetus ') : '') + (open_ > 0 ? ' (' : '');
            if (put === whole) continue;
            var here = h_.index;
            sub(new RegExp(whole.replace(/[()\[\].*+?^${}|\\]/g, '\\$&')), function (m_, a) { return a === here ? put : null; });
            from_h = here + put.length;
        }
        // "Le fœtus est de sexe masculin", further on: of the only pregnancy under way; else to be said by the reader. That of a loss: read with it
        var told_ = (text.match(/\b(?:enceinte|grossesse (?:en cours|evolutive|actuelle))\b(?:\s*,?\s*\(?\s*(?:a |de )?\d{1,2} ?sa\b\s*\)?)?(?!\s*foetus)/g) || []).length;
        if (told_) text.split(/([.;\n])/).reduce(function (at_, part) {
            var f_ = /\b(?:foetus|bebe a (?:naitre|venir))(?: est)? (?:de )?(?:sexe )?(masculin|feminin)\b/.exec(part), LOST = /\b(?:img|mfiu|fcs|fausses?|interruption|morts?|deces|decede|perdu|enceinte|grossesse)\b/;
            if (f_ && !LOST.test(part.slice(0, f_.index)) && readAt.indexOf(map[at_ + f_.index + f_[0].lastIndexOf(f_[1])]) < 0)
                out.fetus.later = (out.fetus.later || []).concat({ sex: f_[1], start: map[at_ + f_.index], end: map[at_ + f_.index + f_[0].length - 1] + 1 });
            return at_ + part.length;
        }, 0);
        var later_ = out.fetus.later || [], elsewhere = /\b(?:img|mfiu|fcs|fausses?[- ]couches?|interruption|mort-nee?|mort foetale)\b/.test(text);
        if (later_.length === 1 && told_ === 1 && !elsewhere && !/\benceinte\b[^.;\n]* foetus /.test(text))
            sub(/\b(?:enceinte|grossesse (?:en cours|evolutive|actuelle))\b(?:\s*,?\s*\(?\s*(?:a |de )?\d{1,2} ?sa\b\s*\)?)?/, function (m_) { return m_[0] + ' foetus ' + later_[0].sex; });
        else later_.forEach(function (x) { out.listed.push({ start: x.start, end: x.end, reason: 'sex' }); });
        // "Couple adressé pour… Madame, 34 ans… Monsieur, 36 ans": she is the index case, he is her partner
        // "Mme LEROY Sarah, née le…, et M. LEROY Kévin, né le…": the same
        var couple = /^\s*(?:(?:un|ce|le)\s+)?couple\b/.test(text) || /^\s*(?:madame|mme)\b[^.;\n]{0,120}?\bet (?:monsieur|mr)\b/.test(text);
        if (couple && /\b(?:madame|mme)\b/.test(text) && /\b(?:monsieur|mr)\b/.test(text)) {
            sub(/\b(?:monsieur|mr)\b(?:\s+[a-z][a-z'-]+){0,3}(?=\s*(?:[,:(]|\d|a\b|est\b))/, 'son conjoint', function (s_, m_) {
                return !/\s/.test(s_) || s_.split(/\s+/).slice(1).every(function (w) { return /^[A-ZÀ-Ý]/.test(w); });
            });
            sub(/\b(?:(?:un|ce|le) )?couple\b/, 'la patiente');         // "le couple a eu deux fausses couches": hers
            // "les deux parents sont porteurs": these two, not the parents of the index case
            sub(/(^|[.;\n]\s*)((?:les|leurs) (?:deux |futurs )?parents\b[^.;\n]*)/, function (m_, a) {
                out.listed.push({ start: map[a + m_[1].length], end: map[a + m_[0].length - 1] + 1, reason: 'relative' });
                return m_[1] + m_[2].replace(/./g, ' ');
            });
        }
        // The family of the partner has no place in the tree: listed, never given to the index case. "Le frère de son conjoint a…";
        // in the letter of a couple, "Le frère de Monsieur…", and "Sa sœur…", "Il a une sœur…" after what is said of him
        var KIN = '(?:(?:demi|belles?|beaux?|petite?s?|arriere)-)?(?:meres?|peres?|parents|grands?-(?:peres?|meres?|parents)|freres?|soeurs?|oncles?|tantes?|cousine?s?|neveux?|nieces?|fratrie)';
        var KIN_OF = new RegExp('\\b' + KIN + '(?:\\s+(?:paternel|maternel|germain)(?:le)?s?)?\\s+(?:de |d )(?:son (?:conjoint|mari|epoux|compagnon)|sa (?:conjointe|femme|epouse|compagne)' + (couple ? '|monsieur|mr' : '') + ')\\b');
        var said_of = 'F', from_ = 0, blanks = [], kinSex = null, gap_ = '';
        text.split(/([.;\n]+)/).forEach(function (part, i) {
            var start = from_;
            from_ += part.length;
            if (i % 2) { gap_ = part; return; }
            if (!part.trim()) return;
            var kinOf = KIN_OF.test(part), he = part.search(/\b(?:son conjoint|monsieur|mr)\b/), she = Math.max(part.search(/\b(?:madame|mme|la patiente)\b(?!\s*(?:adressee?|vue?|consult))/), -1);
            var his = couple && said_of === 'M' && he < 0 && she < 0 && new RegExp('^\\s*(?:(?:son|sa|ses|leurs?)\\s+' + KIN + '\\b|il (?:a|avait|est issu d)\\s[^,]*?\\b' + KIN + '\\b)').test(part);
            if (kinOf || his) {
                var kin_ = (part.match(new RegExp('\\b' + KIN + '\\b')) || [''])[0];
                kinSex = /s$/.test(kin_) ? null : /(?:mere|soeur|tante|cousine|niece)$/.test(kin_) ? 'elle' : /fratrie/.test(kin_) ? null : 'il';
                blanks.push([start, start + part.length]);
                return;
            }
            // "Le père de son conjoint a eu un cancer. Il est décédé à 45 ans.": the same man (D99)
            if (kinSex && new RegExp('^\\s*(?:et |puis |mais )?' + kinSex + ' (?!vient\\b|souhait|consult)').test(part) && !new RegExp('\\b(?:' + KIN + '|enfants?|fils|filles?|consulte\\w*|adressee?|vue?)\\b').test(part)
                && (!/\n/.test(gap_) || /\bdeced|\bmorte?\b|\bdcd\b/.test(part))) { blanks.push([start, start + part.length]); return; }
            kinSex = null;
            if (he >= 0 || she >= 0) said_of = he > she ? 'M' : 'F';
            else if (/^\s*elle\b/.test(part)) said_of = 'F';
        });
        blanks.forEach(function (b) {
            var lead = text.slice(b[0], b[1]).search(/\S/);
            out.listed.push({ start: map[b[0] + lead], end: map[b[1] - 1] + 1, reason: 'relative' });
            text = text.slice(0, b[0]) + text.slice(b[0], b[1]).replace(/./g, ' ') + text.slice(b[1]);
        });
        // "fausses couches à répétition": the reason of the consultation, how many is said elsewhere; else listed
        var losses_ = (text.match(/\b(?:fausses?[- ]couches?|fcs)\b/g) || []).length;
        sub(/\b(?:fausses[- ]couches(?: spontanees)?(?: precoces)?|fcs) (?:a repetition|repetees|recurrentes)\b(?!\s*\(\s*\d)/, function (m_, a) {
            if (/\d\s*$|\b(?:deux|trois|quatre|cinq|six)\s*$/.test(text.slice(Math.max(0, a - 8), a))) return null;
            if (losses_ < 2) out.listed.push({ start: map[a], end: map[a + m_[0].length - 1] + 1, reason: 'orphan' });
            return m_[0].replace(/./g, ' ');
        });
        // D100: "vue pour des antécédents familiaux de cancer du sein": of the family, never of the person seen. "chez sa mère" in it: read
        // as written. "antécédents personnels et familiaux de…": hers too
        var KIN_FR = /\b(?:meres?|peres?|parents|freres?|soeurs?|oncles?|tantes?|cousine?s?|grands?[- ]\w+|fratrie|fils|filles?|nieces?|neveux?|jumeaux?|jumelles?)\b/;
        var FAM_LINK = '(?:(?:maternel|paternel|proche|charge|important|evocat(?:eur|rice)|suspect|compatible|fort|multiple|en faveur)(?:le)?e?s?\\s+)*(?:de |d |du |des |avec )(?:(?:la |le |l |les |une? |plusieurs |multiples )+)?';
        var FAM_END = '((?:(?!\\s+(?:et|mais|avec|qui|pour|ainsi que)\\s+(?:elle|il|a|ont|avait|est|pour|une?|ses|son|sa|antecedents?|personnels?|vue?|consulte|souhaite|demande)\\b)'
            + '(?!,(?!\\s*(?:de|du|des|d|l|et|ou|ovaires?|colon|pancreas|prostate|endometre|estomac|rectum|reins?|thyroide|melanomes?|digestifs?)\\b))[^.;:()\\n])+)(\\s*\\([^()\\n]*\\))?';
        var ofFamily = function (m_, a, said) {
            if (KIN_FR.test(m_[2] === undefined ? m_[0] : m_[0].slice(0, -m_[2].length)) || /^\s*:/.test(text.slice(a + m_[0].length)) || /\b(?:heredite|transmission) (?:auto|domin|recess|liee|mendel|mater|pater|mito)/.test(m_[0])) return null;
            var part = m_[2] && !KIN_FR.test(m_[2]) ? m_[0].slice(0, -m_[2].length) : m_[0];       // "(mère à 50 ans, tante maternelle)": what they had is said before: all of it listed
            if (said && !/,|\b(?:et|ou)\b/.test(said)) out.told = out.told || said;
            if (!toldLater(part, text.slice(a + m_[0].length), KIN_FR) && !NEGATION.test(text.slice(Math.max(0, a - 15), a))) out.listed.push({ start: map[a], end: map[a + part.trim().length - 1] + 1, reason: 'orphan' });
            return part.replace(/./g, ' ') + m_[0].slice(part.length);
        };
        sub(new RegExp('\\b(?:antecedents?|atcds?|histoire|contexte|heredite)\\s+famili(?:al|ale|aux|ales)\\s+' + FAM_LINK + FAM_END), function (m_, a) {
            var end = a + m_[0].length - (m_[2] || '').length;
            return ofFamily(m_, a, original(end - m_[1].length, end));
        });
        sub(/\b(?:antecedents?|atcds?|histoire)\s+(?:de |d |du )(?:(?!personnel)[^.,;:()\n]){3,60}?\s(?:dans (?:la|sa) famille|familia(?:ux|le))\b(?!\s+et personnel)(\s*\([^()\n]*\))?/, function (m_, a) { return ofFamily([m_[0], '', m_[1]], a, ''); });
        // D51: "test présymptomatique de la maladie de Huntington": asked for, the index case does not have it. D31: "suspicion de
        // syndrome de Marfan", before any relative is named: listed, not entered
        var DIS = NAMED_DISEASE + '(?:[^\\S\\n]+(?:de |d |du |des |type )?(?!(?:chez|dans|depuis|pour|avec|a|en|et|ou|qui|son|sa|ses)\\b)[a-z0-9-]+){0,4}';
        sub(new RegExp('\\b((?:tests?|diagnostics?|depistages?|conseil|consultation|demarche)\\s+(?:genetique\\s+)?(?:pre-?symptomatiques?|predicti\\w+|genetiques?)\\s+(?:de|d|du|pour|concernant)\\s+(?:(?:la|le|l|une?)\\s+)?)(' + DIS + ')'), function (m_, a) {
            var s0 = a + m_[1].length;
            out.asked = out.asked || original(s0, s0 + m_[2].length);
            return m_[1] + m_[2].replace(/./g, ' ');
        });
        var kin = text.search(/\b(?:mere|pere|parents|freres?|soeurs?|oncles?|tantes?|cousine?s?|grands?-|fratrie|fils|filles?)\b/);
        sub(new RegExp('\\b(?:suspicion|suspecter|recherche|hypothese|on evoque|evoquant|evoque|eliminer)\\s+(?:de |d |du |des )?(?:(?:la|le|l|une?)\\s+)?(' + DIS + ')'), function (m_, a) {
            if (kin >= 0 && a > kin) return null;
            out.listed.push({ start: map[a], end: map[a + m_[0].length - 1] + 1 });
            return m_[0].replace(/./g, ' ');
        });
        out.text = text; out.map = map;
        return out;
    }

    function englishNotes(text, map, src) {
        var extra = { fetus: { findings: [], sex: 'U', twins: 0, twinSex: {} }, listed: [], newPartner: false };
        function sub(re, rep, ok) { var r = replaceWords(text, map, src, re, rep, ok); text = r.text; map = r.map; }
        var blank = function (m) { return m[0].replace(/[^\n]/g, ' '); };
        var capitals = function (s) { return s === s.toUpperCase(); };
        // a table copied with its headings ("Relative, Sex, Age, Status, Diagnosis, Age at dx"; tabs, bars or commas): one sentence per row
        function table() {
            var HEAD_ = { rel: /^(?:relative|relationship|relation|family member|member|person)(?: to .*)?$/, sex: /^(?:sex|gender)$/, status: /^(?:status|vital status|alive|alive\/deceased|living)$/, age: /^(?:age|current age|age now|age\/age at death|age or age at death)$/,
                dx: /^(?:diagnos[ie]s|condition|conditions|disease|cancer|cancers|cancer type|phenotype|affected with|medical history|history)$/, onset: /^(?:age (?:at|of) (?:dx|diagnosis|onset)|onset|age dx|dx age|age at dx|onset age)$/ };
            var lines = [], re = /[^\r\n]+/g, l, cols = null, delim = '', pieces = [], first = -1, last = -1;
            while ((l = re.exec(src)) !== null) lines.push({ at: l.index, s: l[0] });
            var cells = function (line) { var p = line.at, out_ = line.s.split(delim).map(function (c) { var x = { at: p, end: p + c.length, s: c.trim() }; p += c.length + 1; return x; }); return out_; };
            var idx = function (pos) { var a = 0, b = map.length; while (a < b) { var c = (a + b) >> 1; if (map[c] < pos) a = c + 1; else b = c; } return a; };
            for (var i = 0; i < lines.length; i++) {
                if (!cols) {
                    ['\t', '|', ';', ','].some(function (d) {
                        delim = d;
                        var found = {}, n = 0;
                        cells(lines[i]).forEach(function (c, k) { Object.keys(HEAD_).forEach(function (h) { if (found[h] == null && HEAD_[h].test(c.s.toLowerCase())) { found[h] = k; n++; } }); });
                        if (found.rel != null && n >= 3) cols = found;
                        return !!cols;
                    });
                    if (cols) { first = idx(lines[i].at); last = idx(lines[i].at + lines[i].s.length); }
                    continue;
                }
                var c = cells(lines[i]);
                if (c.length < 2) break;
                var get = function (h) { var x = cols[h] != null ? c[cols[h]] : null; return x && x.s && !/^(?:-|–|none|nil|n\/a|na|unknown|unaffected|healthy|normal|no|well|\?)$/i.test(x.s) ? x : null; };
                var rel = get('rel'), age = get('age'), dx = get('dx'), on = get('onset'), st = get('status'), sx = get('sex');
                if (!rel) continue;
                var dead = st && /^(?:dead|deceased|died|dec|d|no)\b/i.test(st.s), ageN = age && age.s.match(/\d{1,3}/), onN = on && on.s.match(/\d{1,3}/);
                pieces.push('\n', rel);
                if (dead) pieces.push(', died' + (ageN ? ' at ' + ageN[0] : '')); else if (ageN) pieces.push(' (' + ageN[0] + ' yo' + (sx && /^[mf]/i.test(sx.s) ? (/^m/i.test(sx.s) ? ' male' : ' female') : '') + ')');
                if (dx) { pieces.push(' with ', dx); if (onN) pieces.push(' at ' + onN[0]); }
                pieces.push('.');
                last = idx(lines[i].at + lines[i].s.length);
            }
            if (!cols || !pieces.length) return;
            var t2 = text.slice(0, first), mm = map.slice(0, first), at_ = map[first];
            pieces.forEach(function (p) {
                if (typeof p === 'string') { for (var q = 0; q < p.length; q++) { t2 += p[q]; mm.push(at_); } return; }
                for (var j = idx(p.at); j < idx(p.end); j++) { if (/[\n]/.test(text[j])) continue; t2 += text[j]; mm.push(map[j]); at_ = map[j]; }
            });
            text = t2 + text.slice(last); map = mm.concat(map.slice(last));
        }
        function indexSexSaid() {
            if (extra.indexName && extra.indexName.sex) return extra.indexName.sex;
            // "The patient, a 24-year-old man, …", "the patient himself": also after the relatives
            var own_ = text.match(/\b(?:patient|proband|consultand|index case)(?:,? an? \d{1,3}[- ]years?[- ]old (?:[a-z-]+ ){0,2}?(man|gentleman|boy|male|woman|lady|girl|female)| (himself|herself))\b/);
            if (own_) return /^(?:man|gentleman|boy|male|himself)$/.test(own_[1] || own_[2]) ? 'M' : 'F';
            var kin = text.search(EN_KIN), lead = kin < 0 ? text : text.slice(0, kin);
            var m = lead.match(/\b(mr|mrs|ms|miss)\b|\b\d{1,3}[- ]?(?:years?[- ]old|yo|yr old|months?[- ]old|weeks?[- ]old)?,?\s+(?:[a-z-]+ ){0,2}?(male|man|boy|gentleman|female|woman|girl|lady)\b|\b(?:this|a|the) (?:[a-z-]+ )?(man|boy|gentleman|woman|girl|lady)\b/);
            if (m) return /^(?:mr|male|man|boy|gentleman)$/.test(m[1] || m[2] || m[3]) ? 'M' : 'F';
            var raw_ = src.slice(0, kin < 0 ? src.length : map[kin]).match(/\b\d{1,3}\s?(?:y\/?o\s?|yrs?\s?|y\s?)?([MF])\b/);
            return raw_ ? raw_[1] : '';
        }
        function possessives() {
            var idx = indexSexSaid(), man = '', woman = '', bareF = false, bareM = false;
            // "Father (70) and his brother (66) both had …": the father's brother
            sub(/\b(father|dad|mother|mum|mom)((?: \([^()]*\))?,? and )(his|her) (brother|sister|mother|father|mum|mom|dad)\b/, function (m, a) {
                if (new RegExp('\\b' + m[3] + ' (?:late |own )?$').test(text.slice(Math.max(0, a - 12), a))) return null;      // "her mother and her sister": the patient's sister
                return /^[fd]/.test(m[1]) === (m[3] === 'his') ? m[1] + m[2] + 'the ' + (/^[fd]/.test(m[1]) ? 'father' : 'mother') + "'s " + m[4] : null; });
            if (!idx) return;
            var side_ = function (parent, w) { return (parent === 'father' ? 'paternal ' : 'maternal ') + ({ brother: 'uncle', sister: 'aunt' }[w] || 'other'); };
            var KIN_W = '(mother|mum|mom|father|dad|brothers?|sisters?|sibs?|siblings?|sons?|daughters?|children|kids|aunts?|uncles?|grandmother|grandfather|grandma|grandpa|grandad|husband|wife|partner|cousins?|nieces?|nephews?|parents)';
            sub(new RegExp('(?:\\b(his|her|their) )?((?:(?:maternal|paternal|older|younger|elder|eldest|oldest|youngest|only|late|full|other|two|three|four|five|six|seven|\\d) )*)' + KIN_W + "\\b(?!'s)"), function (m, a) {
                if (/\b(?:says|said|reports|reported|states|mentions|mentioned)(?: that)? $/.test(text.slice(Math.max(0, a - 20), a))) return null;      // "Mom says her brother": hers, read below
                // "his father's sister had …; her son …": the aunt's son
                var of_ = !m[1] && text.slice(Math.max(0, a - 12), a).match(/\b(father|dad|mother|mum|mom)'s $/);
                if (of_ && /^(?:brother|sister|father|mother|mum|mom|dad)$/.test(m[3])) { var tg = side_(/^[fd]/.test(of_[1]) ? 'father' : 'mother', m[3]); if (/^(?:brother|father|dad)$/.test(m[3])) man = tg; else woman = tg; return null; }
                var w = m[3], poss = m[1] === 'his' ? 'M' : m[1] === 'her' ? 'F' : '', out = null, own = !poss || poss === idx;
                if (poss && !own) {
                    var who = poss === 'M' ? man : woman;
                    if (/^(?:father|mother)$/.test(who) && /^(?:brothers?|sisters?|sibs?|siblings?|mother|mum|mom|father|dad|parents)$/.test(w) && !/ternal/.test(m[2])) out = (idx === 'M' ? 'his ' : 'her ') + who + "'s " + m[2].replace(/\b(?:only|older|younger|elder|eldest|oldest|youngest|late|full|other) /g, '') + w;
                    else if (/^(?:sister|brother|(?:maternal |paternal )?(?:aunt|uncle)|son|daughter)$/.test(who) && /^(?:son|daughter)$/.test(w)) out = (idx === 'M' ? 'his ' : 'her ') + who + "'s " + m[2].replace(/\b(?:only|older|younger|elder|eldest|oldest|youngest|late|full|other) /g, '') + w;
                }
                // "Dad had melanoma at 50. His dad had melanoma at 70.": the father's father ("Dad", not "his dad", the first time)
                if (own && poss && m[2] === '' && ((bareF && man === 'father' && /^(?:father|dad)$/.test(w)) || (bareM && woman === 'mother' && /^(?:mother|mum|mom)$/.test(w))) && poss === (/^[fd]/.test(w) ? 'M' : 'F')) {
                    out = 'the ' + (/^[fd]/.test(w) ? 'father' : 'mother') + "'s " + w; own = false;
                }
                if (/^(?:father|dad)$/.test(w)) bareF = !m[1]; if (/^(?:mother|mum|mom)$/.test(w)) bareM = !m[1];
                if (!/s$|^children$/.test(w)) {
                    var plain = { mum: 'mother', mom: 'mother', dad: 'father' }[w] || w, tag = own ? (/^(?:aunt|uncle)$/.test(plain) && /(maternal|paternal)/.test(m[2]) ? m[2].match(/(?:maternal|paternal)/)[0] + ' ' : '') + plain : out && /'s /.test(out) && /^(?:father|mother)$/.test(who) ? side_(who, plain) : 'other';
                    if (/^(?:father|brother|son|uncle|grandfather|grandpa|grandad|husband|nephew)$/.test(plain)) man = tag;
                    else if (/^(?:mother|sister|daughter|aunt|grandmother|grandma|wife|niece)$/.test(plain)) woman = tag;
                    else if (plain === 'partner') { if (idx === 'F') man = 'other'; else woman = 'other'; }
                }
                return out;
            });
        }
        // "Clara and Simon's first child, Peter, died … Their second son, Martin, … was diagnosed with MSUD. … Clara's mother …":
        // the child who is ill is the index case, the couple the parents, the other children brothers and sisters
        function coupleOfChild(W, NOT) {
            var KID = '(child|son|daughter|baby|boy|girl)', ORD = '(?:(?:first|second|third|fourth|fifth|next|only|eldest|oldest|youngest|older|elder|younger|last)(?:[- ]born)? )?';
            var c = src.match(new RegExp('(?:^|[.\\n:]\\s*)(' + W + ') and (' + W + ")['’]s " + ORD + KID + '\\b'));
            if (!c || NOT.test(c[1]) || NOT.test(c[2])) return false;
            var a1 = c[1], a2 = c[2], mum = EN_WOMEN.test(a1) || EN_MEN.test(a2) ? a1 : EN_WOMEN.test(a2) || EN_MEN.test(a1) ? a2 : '', dad = mum === a1 ? a2 : a1;
            if (!mum) return false;
            var low = function (x) { return x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }, up = function (x) { return /^[A-Z]/.test(x); };
            var LEAD = '(?:' + low(a1) + ' and ' + low(a2) + "'s|their|the couple's|the)", kidRe = new RegExp('\\b' + LEAD + ' ' + ORD + KID + "\\b(?!'s)", 'g'), kids = [], k;
            while ((k = kidRe.exec(text)) !== null) kids.push({ at: k.index, end: k.index + k[0].length, word: k[1] });
            kids.forEach(function (x, i) {
                var said = text.slice(x.end, kids[i + 1] ? kids[i + 1].at : text.length).split(/[.;\n]/)[0];
                var nm = src.slice(map[x.end - 1] + 1).match(new RegExp('^\\s*,?\\s*(?:(?:is |was )?(?:called |named )\\s*)?(' + W + ')\\b'));
                x.name = nm && !NOT.test(nm[1]) ? nm[1] : '';
                var pro = said.match(/\b(he|his|she|her)\b/);
                x.sex = /^(?:son|boy)$/.test(x.word) ? 'M' : /^(?:daughter|girl)$/.test(x.word) ? 'F' : EN_MEN.test(x.name) ? 'M' : EN_WOMEN.test(x.name) ? 'F' : pro ? (/^h(?:e|is)$/.test(pro[1]) ? 'M' : 'F') : 'U';
                x.ill = /\b(?:diagnosed|developed|presented|suffer(?:s|ed)|has|had|affected)\b/.test(said) && !/\b(?:healthy|unaffected|not affected|no symptoms|well)\b/.test(said);
                x.dead = /\bdied|stillborn\b/.test(said);
            });
            var ill = kids.filter(function (x) { return x.ill; }), index = ill.length > 1 ? ill.filter(function (x) { return !x.dead; })[0] || ill[0] : ill[0] || (kids.length === 1 ? kids[0] : null);
            if (!index) return false;
            var his = index.sex === 'M' ? 'his ' : 'her ', at_ = {};
            kids.forEach(function (x) { at_[x.at] = x; });
            sub(new RegExp('\\b' + LEAD + ' ' + ORD + KID + "\\b(?!'s)"), function (m, a) {
                var x = at_[a];
                return !x ? null : x === index ? 'patient' : x.sex === 'U' ? 'patient has one sibling' : his + (x.sex === 'M' ? 'brother' : 'sister');
            });
            sub(new RegExp('\\b' + low(a1) + ' and ' + low(a2) + '\\b'), his + 'parents', up);
            sub(new RegExp('\\b' + low(mum) + '\\b(?!-)'), his + 'mother', up);
            sub(new RegExp('\\b' + low(dad) + '\\b(?!-)'), his + 'father', up);
            if (index.name) sub(new RegExp('(?<!\\bpatient,? )\\b' + low(index.name) + '\\b(?!-)'), 'patient', up);
            extra.indexName = { first: index.name, last: '', sex: index.sex === 'U' ? '' : index.sex };
            extra.parentNames = { mother: mum, father: dad };
            extra.kinNames = extra.kinNames.filter(function (n) { return n !== index.name; });
            kids.forEach(function (x) { if (x !== index && x.name && extra.kinNames.indexOf(x.name) < 0) extra.kinNames.push(x.name); });
            return true;
        }
        // the sentences of published reports: relatives counted by degree, an individual not said who, "respectively"
        function reports() {
            // pieces: words, or [start, end[ of the text kept with their place
            function rebuild(a, b, pieces) {
                var t2 = '', m2 = [], at = map[a];
                pieces.forEach(function (p) {
                    if (typeof p === 'string') { for (var i = 0; i < p.length; i++) { t2 += p[i]; m2.push(at); } return; }
                    for (var j = p[0]; j < p[1]; j++) { t2 += text[j]; m2.push(map[j]); at = map[j]; }
                });
                text = text.slice(0, a) + t2 + text.slice(b); map = map.slice(0, a).concat(m2, map.slice(b));
            }
            var DEGREE = '(?:(?:\\d{1,2}|an?|one|two|three|four|five|six|the) )?(?:affected )?(?:first|second|third|fourth|1st|2nd|3rd)[- ]degree (?:affected )?(?:relatives?|family members?)';
            // "the following relatives have CAD: 1 first-degree relative (patient's father), 2 second-degree relatives (…)"
            var f = text.match(/\bthe following (?:affected )?(?:relatives|family members|individuals|members)(?: of (?:the|this|his|her) family)? (?:(?:also )?(?:have|had|developed)|(?:are|were) (?:affected (?:with|by)|diagnosed with)|suffer(?:ed)? from) ([^:.;\n]{2,60}?)\s*:\s*([^.;\n]+)/);
            if (f) {
                var end = f.index + f[0].length, listAt = end - f[2].length, dAt = f.index + f[0].indexOf(f[1] + f[0].slice(f[0].indexOf(f[1]) + f[1].length)), groups_ = [], re = new RegExp(DEGREE + '\\s*\\(([^()]+)\\)', 'g'), g;
                while ((g = re.exec(f[2])) !== null) { var ge = listAt + g.index + g[0].length - 1; groups_.push([ge - g[1].length, ge]); }
                if (!groups_.length) groups_.push([listAt, end]);
                var pieces = [];
                groups_.forEach(function (x) { pieces.push('. ', x, / and |,|s\s*$/.test(text.slice(x[0], x[1])) ? ' have ' : ' has ', [dAt, dAt + f[1].length]); });
                rebuild(f.index, end, pieces);
            }
            // "two first-degree relatives (mother and sister) had breast cancer"
            sub(new RegExp('\\b' + DEGREE + '\\s*\\(([^()]+)\\)'), function (m) { var i = m[0].length - 1 - m[1].length; return EN_KIN.test(m[1]) ? m[0].slice(0, i).replace(/./g, ' ') + m[1] + ' ' : null; });
            // "reported a strong maternal family history of malignancy": the relatives are told next
            sub(/\b(?:reported|reports|reporting|describes|described|has|had|with|gave|there (?:is|was)) (?:(?:an?|the|his|her) )?(?:(?:strong|significant|positive|remarkable|extensive|known|clear|striking) )*(?:(?:maternal|paternal) )?family history (?:of|for) [^.,;:()\n]+/, function (m, a) {
                return !EN_KIN.test(m[0]) && EN_KIN.test(text.slice(a + m[0].length)) ? m[0].replace(/./g, ' ') : null;
            });
            // "A three-generation family with polycystic kidney disease was studied. … His mother was diagnosed at 40"
            var fam = text.match(/^\s*(?:(?:we (?:studied|report|describe|present|investigated)|this is) )?(?:an?|the|this) (?:(?:[a-z-]+) ){0,4}?(?:family|kindred|pedigree) (?:with|affected (?:by|with)|segregating|suffering from) ([^.;\n]+?)(?= (?:was|is|were|has been) (?:studied|investigated|described|reported|identified|analy[sz]ed|referred|seen|followed|recruited|ascertained)\b|\s*[.;\n])/);
            if (fam && !EN_KIN.test(fam[1])) {
                var fe = fam.index + fam[0].length, fs_ = fe - fam[1].length;
                var told = /\b(?:history|proband|patient)\b/.test(fam[1]) ? '' : src.slice(map[fs_], map[fe - 1] + 1);
                if (told) { extra.familyDisease = told; sub(/^[^.;\n]*/, blank); }
            }
            // "One individual presented with onset in his late 30s … This individual … died at 44": who is not said: listed, never the patient's
            sub(/(^|[.;\n]\s*)((?:each|all|every)(?: of the)? (?:affected )?(?:individuals?|members?|relatives?|patients?|persons?)\b)([^.;\n]*)/, function (m) { return EN_KIN.test(m[3]) ? null : m[1] + (m[2] + m[3]).replace(/./g, ' '); });
            sub(/(^|[.;\n]\s*)((?:one|another|a (?:second|third|fourth|further)|an? affected|several|some|two|three|four|other) (?:(?:affected|other|additional|further|deceased|older|younger|living|male|female|family) )*(?:individuals?|members?|relatives?|persons?)\b[^.;\n]*)((?:[.;]\s*(?:(?:this|that|the same|the latter) ?(?:individual|member|relative|person|patient)?\b|(?:he|she|they)\b|(?:his|her|their) (?:disease|symptoms|course|condition|onset|illness)\b)[^.;\n]*)*)/, function (m, a) {
                if (EN_KIN.test(m[2].replace(/\b(?:of|in|on|from) (?:the|his|her|their) [a-z]+(?:'s)? (?:generation|side|family|branch)\b/, '')) || /\b(?:healthy|unaffected|asymptomatic|normal|no other)\b/.test(m[2])) return null;
                var from = a + m[1].length, out = m[1] + m[2].replace(/./g, ' '), pos = from + m[2].length, stop = false;
                list(from, pos, 'relative');
                (m[3].match(/[.;][^.;]*/g) || []).forEach(function (x) {
                    if (EN_KIN.test(x)) stop = true;
                    if (!stop) { var l0 = x.match(/^[.;]\s*/)[0].length; list(pos + l0, pos + x.length, 'relative'); }
                    out += stop ? x : x[0] + x.slice(1).replace(/[^\n]/g, ' ');
                    pos += x.length;
                });
                return out;
            });
            // "Neither of the proband's two children is affected", "All three of her children have …"
            var OWN = "(?:his|her|the (?:proband|patient|consultand|index case|index patient)'s|patient's)", PL = '(children|sons|daughters|brothers|sisters|siblings)';
            sub('\\b(neither|none|both|all(?: (?:\\d|two|three|four|five|six|seven|eight))?) of ' + OWN + ' (?:(\\d|two|three|four|five|six|seven|eight) )?' + PL + '\\b([^.;,\\n]*)', function (m, a) {
                var n = m[2] || (m[1].match(/ (\w+)$/) || [])[1] || (/^(?:neither|both)$/.test(m[1]) ? 'two' : ''), no = /^n/.test(m[1]);
                if (!n || new RegExp('\\b' + m[3] + '\\b').test(text.slice(0, a))) return no ? m[0].replace(/./g, ' ') : null;
                return 'patient has ' + n + ' ' + m[3] + (no ? '' : m[4].replace(/^\s*(?:have|had|are|were)\b/, function (v) { return /have|had/.test(v) ? ' with' : ' who' + v; }));
            });
            // "premature ovarian insufficiency at ages 34 and 38, respectively"
            sub(/\b(?:at )?(?:the )?age[sd]?(?: of)? (\d{1,3})((?:, \d{1,3})*),? and (\d{1,3})(?: years?)?,? respectively\b/, 'at $1$2 and $3 years');
            sub(/\bat (\d{1,3})((?:, \d{1,3})*),? and (\d{1,3})(?: years?)?,? respectively\b/, 'at $1$2 and $3 years');
            sub(/\b(?:(?:recurrent|early|late|spontaneous|unexplained|first[- ]trimester|second[- ]trimester|consecutive) )+(?=(?:miscarriages?|abortions?|pregnancy loss(?:es)?)\b)/, function (m) { return /spontaneous $/.test(m[0]) && m[0] === 'spontaneous ' ? null : ''; });
            // "died 14 months later": not an age; "had died with dementia at 60": of it (D1); "father (sudden death at 42)"
            sub(/\bdied (?:(?:just|only|about|some|approximately|within) )?(?:\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|a few|several) (?:hours?|days?|weeks?|months?|years?) (?:later|after\b[^.,;\n]*|afterwards)/, 'died');
            sub(/\bdied with (?=(?!her|his|the|no|out|in|a)[a-z]{4,})/, 'died of ');
            sub(/((?:^|[(:,])\s*|\b(?:mother|father|brother|sister|uncle|aunt|son|daughter|grandfather|grandmother)\)? (?:had |with )?(?:an? )?)sudden (?:unexpected |unexplained )?death(?= (?:at|aged|in)\b|\s*[,.;)])/, '$1died');
            // "Julia's brother died of the same disease at 19": the disease said just before of someone else
            sub(/\b(mother|father|brother|sister|uncle|aunt|son|daughter|cousin|grandfather|grandmother)( \([^()]*\))? (?:had |has |also )*died (?:of|from) (?:the|this) same (?:disease|condition|illness|disorder)(?:,? (?:at|aged) (?:the age of |age |aged )?(\d{1,3})\b(?: years?(?: of age| old)?)?)?/, function (m) {
                return m[1] + (m[2] || '') + (m[3] ? ' died at ' + m[3] + ', had it at ' + m[3] : ' died, similarly affected');
            });
            // "A 33-year-old woman and her 35-year-old husband were referred …": her age, not his; the woman when a pregnancy is told (D29)
            sub(/\b(\d{1,3}[- ]years?[- ]old (?:[a-z-]+ ){0,2}?)(woman|lady|man|gentleman)( and (?:her|his) )(\d{1,3})([- ]years?[- ]old )(husband|partner|wife|spouse)\b/, function (m) {
                return prenatal && /^(?:man|gentleman)$/.test(m[2]) ? (m[1] + m[2] + m[3]).replace(/./g, ' ') + m[4] + '-year-old woman' : m[1] + m[2] + (m[3] + m[4] + m[5] + m[6]).replace(/./g, ' ');
            });
            // "a mild MI, but died of a second MI at 60": the same disease
            sub(/\b(?:mild|massive|second|first|fatal|major|minor|silent|further|another) (?=(?:mi|myocardial infarction|heart attack)\b)/, '');
        }
        // the index case by a name: every later "Joanna", "Joanna's" is the patient
        function names() {
            var W = "[A-Z][a-zà-ÿ]+(?:[-'’][A-Z][a-zà-ÿ]+)?", kin = text.search(EN_KIN), kinSrc = kin < 0 ? src.length : map[kin];
            var NOT = /^(?:Pts?|The|This|Both|Dear|Many|Thank|Family|History|Patient|Proband|Index|Consultand|Mother|Father|Mum|Mom|Dad|Parents?|Brothers?|Sisters?|Maternal|Paternal|Aunt|Uncle|Son|Daughter|Children|Cousins?|Referral|Hello|Hi|Male|Female|Age|Aged|Mrs?|Ms|Miss|Dr|Prof|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Grand\w+|Her|His|She|He|They|Their|Page|Test|Case|Note|Partner|Husband|Wife|Twin|Sister|Lynch|Huntington|Down|Currently|Diagnosed|Unaffected|Healthy|Alive|Deceased|Died)$/;
            var tries = [
                new RegExp("(?:\\b(?:see|seeing|seen|review|reviewing|reviewed|saw|met|assess|assessing|refer|referring|referred|regarding|introduce|about|discuss|patient,?)|\\b[Rr]e:?|[Rr]eferral[^:.\\n]{0,40}:)\\s+(?:(?:your|this|my) patient,?\\s+)?(" + W + ')( ' + W + ")?(?=\\s*[,(]\\s*(?:who\\b|aged?\\b|an?\\b|the\\b|born\\b|DOB\\b|\\d{1,3}\\b)|\\s+(?:who is|aged|is an?)\\b)"),
                new RegExp("\\b(?:see|seeing|saw|met|reviewed|review|assessed|refer|referring|referred)\\s+(" + W + ')( ' + W + ')\\b'),
                new RegExp("\\d[- ]year[- ]old\\s+(?:[a-z-]+\\s+){1,3}?,?\\s*(" + W + ')( ' + W + ')?(?=\\s*,)'.replace(',?', ',?')),
                new RegExp("\\d[- ]year[- ]old\\s+(?:[a-z-]+\\s*){1,3},\\s*(" + W + ')( ' + W + ')?(?=\\s*,)'),
                new RegExp("(?:[Mm]y name is|\\bI['’]m|\\bI am)\\s+(" + W + ')( ' + W + ')?(?=\\s*(?:,|\\.|and\\b|\\n))'),
                new RegExp("(?:^|[.\\n:]\\s*)(" + W + ')( ' + W + ')?(?=\\s*(?: is (?:now |aged )?(?:an? )?\\d{1,3}\\b|\\(\\s*\\d{1,3}\\s*\\)|,\\s*(?:aged\\s+)?\\d{1,3}\\s*[,.]))')
            ];
            // "her sister Lily", then "Lily has two sons": the sister's
            var named_ = new RegExp('\\b(?:[Mm]other|[Ff]ather|[Mm]um|[Mm]om|[Dd]ad|[Bb]rother|[Ss]ister|[Aa]unt|[Uu]ncle|[Ss]on|[Dd]aughter|[Cc]ousin|[Hh]usband|[Ww]ife|[Pp]artner|[Nn]iece|[Nn]ephew)(?:,? (?:is |was |called |named )*)(' + W + ')\\b', 'g'), nk;
            extra.kinNames = [];
            while ((nk = named_.exec(src)) !== null) if (!NOT.test(nk[1]) && extra.kinNames.indexOf(nk[1]) < 0) extra.kinNames.push(nk[1]);
            // "Anna and Ben are both 32 and are planning a pregnancy"
            var two = src.match(new RegExp('(?:^|[.\\n]\\s*)(' + W + ') and (' + W + ')(?= (?:are|were|have|attended|came|is)\\b)'));
            if (two && !NOT.test(two[1]) && !NOT.test(two[2]) && two.index <= kinSrc) {
                var she = EN_WOMEN.test(two[2]) && !EN_WOMEN.test(two[1]) ? two[2] : two[1], he = she === two[1] ? two[2] : two[1];
                var capital = function (x) { return /^[A-Z]/.test(x); };
                sub(new RegExp('\\b' + he.toLowerCase() + '\\b'), 'partner', capital);
                sub(/\b([a-z]+|partner) and (partner|[a-z]+)(?= (?:are|were|have|attended|came)\b)/, function (m) { return m[1] === 'partner' && m[2] === she.toLowerCase() ? she.toLowerCase() + ' and partner' : null; });
            }
            if (coupleOfChild(W, NOT)) return;
            var found = null, civil = src.match(new RegExp('\\b(?:Mrs?|Ms|Miss)\\.?\\s+(' + W + ')\\s+(' + W + ')'));
            if (civil) found = { first: civil[1], last: civil[2], civil: true };
            if (she) found = { first: she, last: '' };
            for (var i = 0; i < tries.length && !found; i++) {
                var m = src.match(tries[i]);
                if (m && !NOT.test(m[1]) && !(m[2] && NOT.test(m[2].trim())) && (i < tries.length - 1 || m.index <= kinSrc)) found = { first: m[1], last: (m[2] || '').trim() };
            }
            // "Peter's brother Mark has haemophilia. Laura's uncle … Peter and Laura met …": Peter, and Laura his partner
            var opens = !found && src.match(new RegExp("^\\s*(" + W + ")['’]s (?:(?:older|younger|only|elder|late|maternal|paternal) )*(?:mother|father|brothers?|sisters?|parents|aunts?|uncles?|grand\\w+|sons?|daughters?|children|cousins?)\\b"));
            if (opens && !NOT.test(opens[1])) {
                found = { first: opens[1], last: '' };
                var pair_ = src.match(new RegExp('\\b(?:' + opens[1] + ' and (' + W + ')|(' + W + ') and ' + opens[1] + ')\\b')), other_ = pair_ && (pair_[1] || pair_[2]);
                if (other_ && !NOT.test(other_) && extra.kinNames.indexOf(other_) < 0) sub(new RegExp('\\b' + other_.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '\\b(?!-)'), 'partner', function (x) { return /^[A-Z]/.test(x); });
            }
            if (!found) return;
            if (found.last) sub(new RegExp("\\b(?:mrs?|ms|miss) " + found.last.toLowerCase() + "'s\\b"), /\bMr\b/.test(src) && !/\b(?:Mrs|Ms|Miss)\b/.test(src) ? 'his' : 'her');
            if (!found.civil) extra.indexName = found;
            // "Jack, 7, … He has two half-brothers": the first pronoun after his name
            var pr = src.slice(src.indexOf(found.first)).match(/\b(he|his|she|her)\b/i);
            if (!found.civil && EN_MEN.test(found.first)) found.sex = 'M'; else if (!found.civil && EN_WOMEN.test(found.first)) found.sex = 'F';
            else if (!found.civil && pr && !extra.ownVoice) found.sex = /^h(?:e|is)$/i.test(pr[1]) ? 'M' : 'F';
            var low = function (x) { return x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
            var name = low(found.first) + (found.last ? '(?: ' + low(found.last) + ')?' : '');
            var cap = function (s, m, a) { return /^[A-Z]/.test(s) && !/\b(?:mrs?|ms|miss)\s*\.?\s*$/.test(text.slice(Math.max(0, a - 6), a)); };
            var titled = found.civil && src.match(/\b(Mrs?|Ms|Miss)\b/);
            sub(new RegExp('\\b' + name + "'s\\b"), (titled ? titled[1] === 'Mr' : found.sex === 'M') ? 'his' : 'her', cap);
            sub(new RegExp('\\b' + name + '\\b(?!-)'), 'patient', cap);
        }
        function list(from, to, reason) { extra.listed.push({ start: map[from], end: map[to - 1] + 1, reason: reason || '' }); }

        // ---- signs and headers
        sub(/["“”«»]/, ' ');
        sub(/†\s*(?=(?:19|20)\d\d\b)/, 'died in '); sub(/†\s*(?=\d{1,3}\b)/, 'died ');
        // D102: "She is expecting a girl": a pregnancy, not a daughter already born
        sub(/\b(is|are) expecting (?=(?:twins|(?:an? |her |their )[a-z ]{0,24}\b(?:baby|child|boy|girl|son|daughter|twins))\b(?!,? aged|,? \(?\d{1,2} ?(?:yo|y\/o|years?)))/, '$1 pregnant with ');
        var prenatal = /\b(?:pregnan\w*|gestation\w*|prenatal|f?o?etal|f?o?etus|g\d\s?p\d|preconception|trimester|anatomy scan)\b/.test(text);
        // "Phone triage:", "Quick note from partner call:": the heading of the note, nobody of the family
        sub(/(?:^|\n)[ ]*(?:[a-z]+ ){0,2}(?:note|call|triage|referral|memo)(?: (?:from|with|by|of) [a-z ]{1,25})?\s*:/, blank);

        // ---- what letters, dictations and patients write in full
        sub(/\b(?:dide|deid|dyed)\b/, 'died'); sub(/\bour (?=(?:mum|mom|mother|dad|father|parents|brother|sister|grand\w+|nan|gran|aunt|uncle)\b)/, 'my ');
        sub(/\b(gene) (?:fault|change|alteration|error)\b/, 'mutation');
        // a word one keystroke away from a word of family histories: "brest", "ovarain", "sisiter", "matenal"
        sub(/\b[a-z]{5,12}\b/, function (m) { return enTypo(m[0]); });
        sub(/\b(\d{1,3})\s?y\.\s?o\.?(?=\s|,|$)/, '$1 yo');
        sub(/\bsis\b/, 'sister'); sub(/\bbro\b(?!\s?x)/, 'brother');
        sub(/\b(she|he)'s (?=(?:had|got|been)\b)/, '$1 has '); sub(/\b(she|he|who)'s\b/, '$1 is');
        sub(/(?<=\b(?:patient|pt|proband) (?:is )?)(\d{1,3}) ?(?:y\/?o ?)?([mf])\b/, function (m) { return m[1] + ' yo ' + (m[2] === 'm' ? 'male' : 'female'); });
        // "died in a nursing home at 79"
        sub(/\b(died|deceased)(?: (?:peacefully|sadly|recently|at home|in (?:an? |the |his |her )?(?:nursing home|care home|hospital|hospice|sleep|intensive care)))+(?=\s*,?\s*(?:at|aged)\b)/, '$1');
        // "her mothers sister", "my mum's only brother", "his birth mother": the relative, whatever is said of him or her
        sub(/\b(mother|father|mum|mom|dad|sister|brother|aunt|uncle)s (?=(?:(?:only|older|younger|elder|eldest|oldest|youngest|own|late|full|other|two|three|\d) )*(?:mother|father|mum|mom|dad|parents|brothers?|sisters?|sons?|daughters?|side|family)\b)/, "$1's ");
        sub(/\b(birth|biological|natural|late|dear) (?=(?:mother|father|mum|mom|dad|parents|brother|sister|husband|wife|grandmother|grandfather)\b)/, '');
        sub(/\b(mother|father|mum|mom|dad|mgm|mgf|pgm|pgf|grandmother|grandfather)'s (?:(?:only|older|younger|elder|eldest|oldest|youngest|own|full|other|middle|surviving) )+(?=(?:mother|father|brothers?|sisters?)\b)/, "$1's ");
        sub(/\b(?:her|his|the) (?:father|mother|dad|mum|mom) is (?:unknown|not known)\b/, blank);
        sub(/\b(mother|mum|mom|father|dad)'s (?:parents|side|family)\s*:/, function (m) { return (/^m/.test(m[1]) ? 'maternal' : 'paternal') + ' side:'; });
        sub(/\b(?:since|when) (?:i|he|she) was (?:aged |about |around )?(?=\d{1,3}\b)/, 'at ');
        // "His parents, Kate (30) and Dan (31)"
        sub(/\b(?:(?:his|her|their|the) )?parents,? ([a-z]+) (\(\d{1,3}\)) and ([a-z]+) (\(\d{1,3}\))/, function (m, a) {
            var n1 = src.slice(map[a + m[0].indexOf(m[1] + ' ' + m[2])]).match(/^[A-Z][a-z]+/), n2 = src.slice(map[a + m[0].lastIndexOf(m[3] + ' ' + m[4])]).match(/^[A-Z][a-z]+/);
            if (!n1 || !n2 || !(EN_WOMEN.test(n1[0]) || EN_MEN.test(n2[0]) || EN_MEN.test(n1[0]) || EN_WOMEN.test(n2[0]))) return null;
            var firstMan = EN_MEN.test(n1[0]) || EN_WOMEN.test(n2[0]);
            extra.parentNames = firstMan ? { father: n1[0], mother: n2[0] } : { mother: n1[0], father: n2[0] };
            return (firstMan ? 'father ' : 'mother ') + m[2] + ' and ' + (firstMan ? 'mother ' : 'father ') + m[4];
        });
        // the shortest notes: "F/52. Ov ca @ 50. M: br ca, F: 78 well. MA: …, Sibs x3, Ch: 1S 1D"
        sub(/\b([fm])\s?\/\s?(\d{1,3})\b/, function (m) { return m[2] + ' yo ' + (m[1] === 'm' ? 'male' : 'female'); }, capitals);
        sub(/\bbr\.? ca\b/, 'breast ca'); sub(/\bov\.? ca\b/, 'ovarian ca'); sub(/\bpr\.? ca\b/, 'prostate ca');
        sub(/(^|[\n.;,]\s*)(ma|mu|pa|pu|m|f|ch)\s*:/, function (m) { return m[1] + { m: 'mother', f: 'father', ma: 'maternal aunt', mu: 'maternal uncle', pa: 'paternal aunt', pu: 'paternal uncle', ch: 'children' }[m[2]] + ':'; }, function (x) { return /[A-Z]\w?\s*:$/.test(x); });
        sub(/\bsibs?(?:lings?)?\s?x\s?(\d)\b/, '$1 siblings'); sub(/\b(\d)\s?s\b[\s,&+]*(\d)\s?d\b/, '$1 sons, $2 daughters', capitals);
        // ages and decades in words: "forty two", "in her early forties", "aged eight and five"
        sub(/\b(twen|thir|for|fif|six|seven|eigh|nine)ties\b/, function (m) { return EN_TENS[m[1] + 'ty'] + 's'; });
        sub(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](one|two|three|four|five|six|seven|eight|nine)(?![- ](?:brothers?|sisters?|sons?|daughters?|children|kids|aunts?|uncles?)\b))?\b/, function (m) { return String(EN_TENS[m[1]] + (m[2] ? NUMBERS[m[2]] : 0)); });
        var UNIT_W = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';
        sub(new RegExp('\\b(aged?|at|now)(\\s+(?:' + UNIT_W + '|\\d{1,2})\\b,?(?:\\s+(?:and\\s+)?(?:' + UNIT_W.replace('one|', '') + '|\\d{1,2})\\b,?)*)(?!\\s*(?:brothers?|sisters?|sons?|daughters?|children|kids|of|weeks?|months?|time))'), function (m) {
            return m[1] + m[2].replace(new RegExp('\\b' + UNIT_W + '\\b', 'g'), function (w) { return EN_TEENS[w] || NUMBERS[w]; });
        });
        sub(new RegExp('\\b(' + UNIT_W + ')[- ](years?[- ]old|year[- ]history)\\b'), function (m) { return (EN_TEENS[m[1]] || NUMBERS[m[1]]) + '-' + m[2]; });
        // "b. 1957", "d. 2013", "born 1972", "breast cancer 2010": the years
        sub(/\bb\.?\s*(?=(?:19|20)\d\d\b)/, 'born in '); sub(/\bborn (?=(?:19|20)\d\d\b)/, 'born in ');
        sub(/\b(?:d\.?|died|deceased|dec\.?)\s+(?=(?:19|20)\d\d\b)/, 'died in ');
        sub(/\b(cancer|carcinoma|ca|melanoma|leuka?emia|lymphoma|sarcoma|bc|oc|crc)( \([lr]\))? (?=(?:19|20)\d\d\b)/, '$1 in ');

        table();

        // a dictation without any punctuation: a new sentence before each relative
        if (text.length > 100 && !/[.,;:()]/.test(text.replace(/[.\s]+$/, ''))) {
            var KIN_S = '(?:(?:maternal|paternal|older|younger|eldest|youngest|other|only|half|twin) )*(?:mother|father|mum|mom|dad|parents|brothers?|sisters?|aunts?|uncles?|grandmother|grandfather|grandparents|sons?|daughters?|children|cousins?|husband|wife|partner)';
            sub(new RegExp('(\\b[a-z0-9]+) (?=(?:and )?(?:(?:her|his|their|my) ' + KIN_S + '\\b|(?:she|he|i) (?:has|have|is|had|also)\\b))'), function (m) {
                return /^(?:of|by|with|for|from|like|than|that|to|as|and|in|on|had|has|have|is|was|whose|because|when|where|but|both|did|does)$/.test(m[1]) ? null : m[1] + '. ';
            });
        }

        // the patient writes: "my dad", "I'm 48", "my name is Laura"; "his mum" is then the last man's, never the patient's own
        if (/\bmy (?:(?:maternal|paternal|older|younger|elder|big|little|own|late|only) )*(?:mum|mom|mother|dad|father|sister|brother|aunt|uncle|nan|nana|gran|granny|grandmother|grandfather|grandad|son|daughter|children|kids|parents)\b/.test(text)) {
            extra.ownVoice = true;
            sub(/\bi (?:think|believe|guess|know|suppose|am not sure|was told|understand)(?: that)?\b/, blank);
            sub(/\bmy name is\b|\bi am called\b/, 'patient');
            sub(/\bi'm\b/, 'patient is'); sub(/\bi've (?:got|had)\b|\bi have got\b/, 'patient has'); sub(/\bi've\b/, 'patient has');
            sub(/\bi (?=(?:am|have|had|was|got|also|do|did|live|work)\b)/, 'patient ');
            sub(/\bpatient am\b/, 'patient is'); sub(/\bpatient have\b/, 'patient has');
            var lastMan = '', lastWoman = '';
            sub(/\b(my|his|her|their) ((?:(?:maternal|paternal|older|younger|elder|big|little|own|late|only) )*)(mum|mom|mother|dad|father|parents|brother|sister|aunt|uncle|nan|nana|gran|granny|grandmother|grandfather|grandad|son|daughter|children)\b/, function (m) {
                var w = m[3], man = /^(?:dad|father|brother|uncle|grandfather|grandad|son)$/.test(w), whose = m[1] === 'his' ? lastMan : m[1] === 'her' ? lastWoman : '', out = null;
                if (m[1] === 'my') out = 'her ' + m[2] + w;
                else if (/^(?:dad|father|mum|mom|mother)$/.test(whose)) out = 'the ' + (/^(?:dad|father)$/.test(whose) ? 'father' : 'mother') + "'s " + m[2] + w;
                else if (whose && /^(?:son|daughter)$/.test(w)) out = 'her ' + whose + "'s " + w;
                if (man) lastMan = m[1] === 'my' ? w : ''; else if (!/^(?:parents|children)$/.test(w)) lastWoman = m[1] === 'my' ? w : '';
                return out;
            });
            sub(/(\bthe (?:father|mother)'s (?:mum|mom|mother|dad|father)),? (?:the |my )(?:nan|nana|gran|granny|grandmother|grandfather|grandad)\b/, '$1');
        }
        sub(/\b(?:nan|nana|nanna|nanny|gran|grannie|gramma)\b/, 'grandmother'); sub(/\b(?:gramps|grampa|granddad)\b/, 'grandfather');
        // "gran on my mum's side", "grandmother on the maternal side", "half-brothers through his father"
        sub(/\b((?:great[- ])?(?:grandmother|grandfather|grandma|grandpa|grandad|granny|aunts?|uncles?|cousins?|half[- ]?(?:brothers?|sisters?|siblings?)))((?:\s*\([^()]*\))?)\s*,?\s*\(?(?:on|from|through|via|by)\s+(?:(?:my|her|his|the|their)\s+)?(mum|mom|mother|maternal|dad|father|paternal)(?:'s)?(?:\s+(?:side(?: of the family)?|family))?\b\)?/, function (m) { return (/^m/.test(m[3]) ? 'maternal ' : 'paternal ') + m[1] + m[2]; });

        reports();
        if (/\b(?:patient|proband|consultand|index case)(?:,? an? \d{1,3}[- ]years?[- ]old | (?:himself|herself)\b)/.test(text)) extra.sexSaid = indexSexSaid();
        // the index case by a first name: "to see Joanna Reeves, who is 39. Joanna's mother…", "Jack, 7, has…", "Emma (30)", "Mrs Helen Carter… Helen's father"
        names();

        // "his", "her" that cannot be the index case's: "Her father came from a family of eight; four of his sisters …" (the father's),
        // "Mr Archer … His mother had … Her brother …" (the mother's). Someone else's than a parent's: left, and listed by the parser
        if (!extra.ownVoice) possessives();

        // "a lady of 44", "a girl of 12", "a son of 22"
        sub(/\b(?:an? )?(man|woman|lady|gentleman) (?:of|aged) (\d{1,3})\b(?! weeks)/, '$2 yo $1');
        sub(/\b(?:this|the|an?) (gentleman|lady|man|woman|boy|girl), (?:aged )?(\d{1,3}),/, '$2 yo $1,');
        sub(/\b(boy|girl|son|daughter|brother|sister) (?:of|who is|who's) (\d{1,3})\b(?! (?:weeks|and has))/, '$1 ($2 yo)');
        // "Three siblings, all healthy: brothers 41 and 35, sister 33"
        sub(/(^|[^a-z0-9\s-]\s*|\b(?:and|her|his|the|has) )(brothers|sisters|sons|daughters|boys|girls)\s*,?\s*\(?(?:aged |are |of )?(\d{1,3})((?:,? (?:and )?\d{1,3})+)\b\)?/, function (m) { return m[1] + (m[4].match(/\d+/g).length + 1) + ' ' + m[2] + ' (' + m[3] + m[4] + ')'; });

        // ---- denied lists: "No family history of thyroid disease, phaeochromocytoma or hyperparathyroidism", "has never had breast, ovarian or bowel cancer"
        sub(/\b((?:no|without)(?: any| known| other| significant| relevant| personal| previous| past| family| and| or)* (?:history|evidence|diagnosis|record|signs?) of|(?:has|have|had) never had(?: any)?|never had(?: any)?|(?:has|have|had) neither|neither|(?:denies|denied)(?: any)?(?: (?:personal |family )?history of)?|(?:has|have) not had(?: any)?) ([^.;\n()]+)/, function (m) {
            if (/^(?:any |a )?(?:microsatellite|msi\b|mismatch|loss of |braf|mlh1|v600)/.test(m[2])) return null;       // a result of the tumour (tumourFacts)
            var stop = m[2].search(EN_AFTER_LIST), n = stop < 0 ? m[2].length : stop;
            return n ? m[1].replace(/./g, ' ') + ' ' + m[2].slice(0, n).replace(/./g, ' ') + m[2].slice(n) : null;
        });

        sub(/\b(?:nobody|no[- ]one|none)(?: else)? (?:in|on) (?:the|her|his|either|this) [^.;\n]*/, blank);
        // ---- families told in sentences
        sub(/\bon (?:her|his|the|their) (mother|mum|mom|father|dad)'s side(?: of the family)?\s*,?(?=\s*(?:his|her|their|the|an?|one|two|three) )/, function (m) { return 'on the ' + (/^m/.test(m[1]) ? 'maternal' : 'paternal') + ' side,'; });
        sub(/\bleft (?=(?:an?|one|two|three|\d) (?:young )?(?:sons?|daughters?|child|children)\b)/, 'has ');
        // "…, as were his mother and his maternal grandfather"
        sub(/,? as (?:were|was|are|is) ((?:his|her|their|the) (?:mother|father|brother|sister|maternal|paternal|mum|dad|aunt|uncle|son|daughter|grand\w+)\b[^.;,\n\d]{0,60})(?=\s*(?:[.;,\n]|$))/, '. $1 were similarly affected');
        sub(/\bone of whom\b/, 'one of them'); sub(/\b(two|three|\d) of whom\b/, 'including $1');
        sub(/\b(two|three|four|five|\d) (?:more|further|additional) (?=(?:healthy )?(?:children|sons|daughters|brothers|sisters|boys|girls|kids)\b)/, '$1 other ');
        sub(/\b(?:has|have) (?:since|also|now|then|subsequently|recently) had (?=(?:an?|one|two|three|four|\d)\b)/, 'had '); sub(/\bwent on to have (?=(?:an?|one|two|three|four|\d)\b)/, 'had ');
        // "one of his mother's brothers", "three of her mother's sisters"
        sub("\\b" + EN_NUM + " of (?:(?:her|his|the|their) )?(father|dad|mother|mom|mum)'s (?:(older|younger) )?(brother|sister)s\\b", function (m) { return m[1] + (/^[fd]/.test(m[2]) ? ' paternal ' : ' maternal ') + (m[4] === 'brother' ? 'uncle' : 'aunt') + (/^(?:one|1|an?)$/.test(m[1]) ? '' : 's'); });
        // "died of the disease": the cancer said just before
        sub(/\b(died|dead) (?:of|from|with) (?:(?:the|this|her|his|that) (?:same )?(?:disease|cancer|condition|illness|tumou?r)\b(?! of)|it\b)/, '$1');
        // "died of ovarian at 52", "BRCA1 result (positive)"
        sub(/\b(of|from|had|has|with|got) (ovarian|breast|prostate|pancreatic|bowel|colon|lung|stomach|cervical|womb|testicular)(?=\s+(?:at|aged|in|when|dx)\b|\s*[,.;)]|\s*$)/, '$1 $2 cancer');
        sub(new RegExp('\\b(' + GENES + ') (?:test |testing )?results?\\s*[(:]?\\s*(?:is |was |came back )?(positive|negative)\\b\\)?'), '$1 $2');
        // "negative for the familial variant", "carries it", "does not carry the variant": the gene, when only one was named before
        sub(/\b((?:tested |is |was |were )?(?:negative|positive) for|(?:do(?:es)?|did) not carry|(?:has|have) not inherited|carries|carry|inherited) (?:(?:the|this|her|his|that) (?:same )?(?:known )?(?:familial |family |maternal |paternal )?(?:pathogenic )?(?:variant|mutation|change)|it)\b(?! (?:in|of)\b)/, function (m, a) {
            var seen = (text.slice(0, a).match(new RegExp('\\b' + GENES + '\\b', 'g')) || []).filter(function (g, i, all) { return all.indexOf(g) === i; });
            return seen.length === 1 ? m[1] + ' the ' + seen[0] + ' variant' : null;
        });
        // alive and "in their 60s": an age; the others ("breast cancer in her 40s") are read below
        sub(/\b((?:parents|mother|father|mum|mom|dad|brother|sister|aunt|uncle)(?: (?:is|are))?(?: both)?(?: alive| well| healthy| living| and| now|,)*) in (?:his|her|their) (early |mid |late )?([1-9])0'?s\b/, function (m) { return m[1] + ' (' + (+m[3] * 10 + (m[2] === 'mid ' ? 5 : m[2] === 'late ' ? 7 : 0)) + ' yo)'; });
        // "the eldest of three sisters", "one of five", "the youngest of six"
        sub(/\b(?:is |was )?(?:the )?(?:one|eldest|oldest|youngest|middle|second|third|fourth|fifth|first|last)(?: child| born|-born)? of (\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (sisters|brothers|girls|boys|children|siblings))?\b(?! (?:her|his|them|years|weeks))/, function (m) { return /^(?:sisters|girls)$/.test(m[2]) ? 'one of ' + m[1] + ' siblings girls' : /^(?:brothers|boys)$/.test(m[2]) ? 'one of ' + m[1] + ' siblings boys' : 'one of ' + m[1] + ' siblings'; });
        // "my aunt, mum's younger sister, had it at 49"
        sub(/\b(?:(?:my|her|his|the) )?(?:other )?(aunt|uncle)\s*[,(]\s*(?:(?:her|his|my|the|on) )?(mum|mom|mother|dad|father)'s (?:(?:older|younger|elder|only|eldest|youngest) )?(?:sister|brother|side)\s*[,)]?/, function (m) { return (/^[fd]/.test(m[2]) ? 'paternal ' : 'maternal ') + m[1]; });
        // "MGF's brother and sister both had melanoma"
        sub(/\b((?:(?:her|his) )?(?:mother|mum|mom|father|dad|mgm|mgf|pgm|pgf|(?:maternal|paternal) grand(?:mother|father))'s )(brother|sister) and (brother|sister)\b/, '$1$2 and $1$3');
        // "Nephew (son of her sister)", "her niece, daughter of her brother": with "the", as "the son of her brother"
        sub(/([(,]\s*)(son|daughter) of (?=(?:her|his|the|their) (?:(?:late|deceased|older|younger|maternal|paternal) )*(?:sister|brother|aunt|uncle)\b)/, function (m) { return m[1] + 'the ' + m[2] + ' of '; });
        sub(/\b(?:her|his) (?:niece|nephew|cousin)\s*,\s*(?=(?:her|his|the) (?:\w+ belonging to|(?:maternal |paternal )?(?:sister|brother|aunt|uncle)'s) )/, '');
        // "at the age of 53 and again at 67", "a second primary in the other breast at 55"
        sub(/\b(?:at|aged)(?: the age of| age)? (\d{1,3})\s*,?\s*(?:and )?(?:then |once )?again (?:at|aged)(?: the age of| age)? (\d{1,3})\b/, 'at $1 and $2 years');
        sub(/\b(breast cancer[^.;\n]{0,40}?) and (?:then )?(?:an? )?(?:second|new|contralateral)(?: primary| breast| cancer| breast cancer| primary cancer)+(?: (?:in|of|on) (?:the|her|his) (?:other|contralateral|opposite|left|right)(?: breast| side)?)? (?=at |aged |in (?:19|20))/, '$1 and breast cancer ');
        sub(/\blived (?:to|until)(?: be)?(?: the age of)? (?=\d{2,3}\b)/, 'died at ');
        sub(/\((?:c\.? ?)?((?:19|20)\d\d)\s*[-–—]\s*((?:19|20)\d\d)\)/, ', born in $1, died in $2,'); sub(/\b(?:dob|d\.o\.b\.?):?\s+(?=(?:19|20)\d\d\b)/, 'born in ');
        sub(/\ba\s?&\s?w\b/, 'well'); sub(/\b(brother|sister|son|daughter|aunt|uncle|child|sibling) ?#\s?\d\b/, '$1');
        // "Anna and Ben are both 32": the woman, and her partner
        sub(/\bpatient and partner (?:are|were) (?:both )?(\d{1,3})\b/, 'patient is $1, partner is $1');
        // "early signs of the disease": not sure, listed
        sub(/\b(?:has|have|had|showing|shows|with) (?:some |early |possible |mild |subtle )+(?:signs|features|symptoms) of (?:the|this) (?:disease|condition)\b/, function (m, a) { list(a, a + m[0].length); return blank(m); });

        sub(/\bhas the following (?:(?:family|maternal|paternal|medical) )*(?:history|relatives|pedigree)\s*:/, blank);
        // "both her grandmothers had breast cancer: the maternal one at 52, the paternal one at 75"
        sub(/\bboth (?:of )?(?:her |his |the |their )?grand(mother|father)s (had|died of|died from) ([a-z ]{3,40}?)\s*[:,(]\s*(?:the )?(maternal|paternal)(?: one| grand\w+)?,? (?:at |aged )(\d{1,3})\s*,?\s*(?:and )?(?:the )?(maternal|paternal)(?: one| grand\w+)?,? (?:at |aged )(\d{1,3})\b\)?/, '$4 grand$1 $2 $3 at $5, $6 grand$1 $2 $3 at $7');
        sub(/\bboth (?:of )?(?:her |his |the |their )?grand(mother|father)s\b/, 'maternal grand$1 and paternal grand$1');
        sub(/,? (?:and )?(?:as|so) (?:did|had|has) ((?:her|his|their|the) [a-z' ]{3,40}?)(?=\s*(?:at \d|aged \d|[.,;]|$))/, ', $1 had it too');
        sub(/,? (?:and )?(?:as|so) (?:is|was) (?:her|his|their|the) (mother|father|mum|mom|dad|brother|sister)(?: at| aged|,)? (\d{1,3})\b/, ', her $1 is $2');
        sub(/\s*,?\s*(?:first |initially )?(?:noticed|symptomatic|presenting|starting|started|beginning|manifesting|with onset|onset) (?:at|aged|from|in)(?: the)?(?: age)?(?: of)?(?: about| around| approximately)? (?=\d{1,3}\b)/, ' at ');
        sub(/\bfirst[- ]cousin (parents|couple)\b/, '$1 are first cousins');

        // ---- the patient, and relatives said in other words
        sub(/\b(?:the )?(?:pts?|patients?|probands?|consultands?|index patients?)'s\b/, function () { return indexSexSaid() === 'M' ? 'his' : 'her'; });
        sub(/\bpts?\b/, 'patient');
        sub(/\bw\/\s*(?=[a-z])/, 'with ');
        // "Fa: d. 59", "Mo: 78", "Bro x2: 55, 49", "Dau: 25"
        sub(/(^|[\n.;,(]\s*)(fa|mo|dau|gson|gdau)(?=\s*(?:[:(]|-\s|\d))/, function (m) { return m[1] + { fa: 'father', mo: 'mother', dau: 'daughter', gson: 'grandson', gdau: 'granddaughter' }[m[2]]; });
        sub(/\b(bro|brother|sis|sister|son|daughter|dau)s?\s?x\s?(\d)\b\s*:?/, function (m) { return m[2] + ' ' + ({ bro: 'brother', sis: 'sister', dau: 'daughter' }[m[1]] || m[1]) + 's,'; });
        sub(/\bneg\b\.?(?=\s+(?:for|brca|test))/, 'negative'); sub(/\bpos\b\.?(?=\s+(?:for|brca|test))/, 'positive');
        sub(/\b(?:the )?(mother|father|brother|sister) of (?:the )?(?:patient|proband|consultand)\b/, function (m) { return (indexSexSaid() === 'M' ? 'his ' : 'her ') + m[1]; });
        sub(/\b(mom|mum|mother|dad|father) (?:says|said|reports|reported|states|mentions|mentioned)(?: that)? (?:her|his) (brother|sister|father|mother)\b/, "$1's $2");
        // "Her mother had 2 miscarriages and 1 healthy son (pt's brother, 25)": a brother of the patient
        sub(/\b(?:and )?(?:an?|one|1) (?:healthy )?(?:son|daughter) \((?:her|his) (brother|sister)\b\s*,?/, '; patient has one $1 (');
        sub(/\((?:her|his|(?:mother|father|mom|dad)'s|maternal|paternal)\s+(?:uncle|aunt|sister|brother|grandmother|grandfather)\s*,\s*/, '(');
        sub(/\b(maternal|paternal) (?:sister|brother) \((aunt|uncle)\)/, '$1 $2');
        sub("\\b(father|dad|mother|mom|mum)'s " + EN_NUM + ' (?:(older|younger) )?(brother|sister)s\\b', function (m) { return m[2] + (/^[fd]/.test(m[1]) ? ' paternal ' : ' maternal ') + (m[4] === 'brother' ? 'uncles' : 'aunts'); });
        sub(/\b(mat|pat)(?:ernal)?\.? (gf|gm)\b/, function (m) { return m[1] + 'ernal grand' + (m[2] === 'gf' ? 'father' : 'mother'); });
        sub(/\b(mat|pat)(?=\s+(?:first |half[- ])?(?:grand|aunt|uncle|cousin|half))/, '$1ernal');
        sub(/\banother (?=(?:older |younger |healthy )?(?:brother|sister|son|daughter|aunt|uncle|child)\b)/, 'one ');
        sub(/\(\s*(?:the )?(?:same|shared|sharing the same) (father|mother)\s*\)/, function (m) { return m[1] === 'father' ? ' paternal ' : ' maternal '; });
        sub(/\((maternal|paternal)\)/, ' $1 ');
        sub(/\b(had|has|have) (?:a|an|one|another) (?:(?:full[- ])?term |newborn |live |stillborn )?baby\b(?! (?:boy|girl))/, '$1 one child'); sub(/\b(had|has|have) (?:a|an|one|another) baby (boy|girl)\b/, '$1 one $2');
        sub(/\b(\d{1,3})\s?y\/?o (?:at|when)(?: the)?(?: time of)? diagnos(?:is|ed)(?: of| with)?\b/, 'at $1 years,');
        // "MGF d. MI 60"
        sub(/\bd\.\s+(?:of\s+)?(?=(?!in\b|at\b|aged?\b|when\b|from\b)[a-z]{2,})/, 'died of '); sub(/\bd\.\s+(?=(?:in|at|aged?|when|from)\b)/, 'died '); sub(/\bd\.?\s+([1-9])0'?s\b/, function (m) { return 'died at ' + m[1] + '0'; });
        sub(/\bbetween (?:the|her|these|those) (?:two|three|\d) (?:girls|boys|children|kids|sons|daughters|pregnancies)\b/, blank);

        // ---- age and sex: "38yo F", "33F", "(M, 52)"
        sub(/\((\d{1,3})\s*(?:yo)?\s*,\s*(male|female)\b/, '($1 yo $2'); sub(/\(\s*born in ((?:19|20)\d\d)((?:\s*(?:,|and)\s*(?:19|20)\d\d)+)\s*\)/, ' born in $1$2 ');
        sub(/\(\s*(male|female|m|f)\s*,\s*(\d{1,3})\s*(?:y\/?o)?\s*(?=[,)])/, function (m) { return '(' + m[2] + ' yo ' + (m[1][0] === 'm' ? 'male' : 'female'); });
        sub(/\b(\d{1,3})\s?(?:y\/?o|yrs?(?: old)?|y)?\s?([mf])\b(?!')/, function (m) { return +m[1] < 111 ? m[1] + ' yo ' + (m[2] === 'm' ? 'male' : 'female') : null; },
            function (s) { return /^\d{1,3}(?:[MF]|\s?y\S*(?: old)?\s?[MF])$/.test(s); });
        sub(/\b(\d{1,3})\s?(?:y\/o|yo|yrs?(?: old)?)\b/, '$1 yo');

        // ---- death, decades (D9: the lower bound)
        sub(/\bdec(?:'d|d|eased)?\.?\s*(?=\d{1,3}\b(?!\s*[\/\d]))/, 'died ');
        sub(/\bdied (?:at|aged?) \d+ (?:hours?|days?|weeks?|months?)(?: old)?\b|\bdied (?:in (?:early )?infancy|as an? (?:infant|baby|newborn)|(?:shortly )?after birth)\b/, 'died');
        sub(/\bdied (?:last|this) (?:year|month|week)\b/, 'died');
        sub(/\b(?:in|during|from|by|at)\s+(?:(?:his|her|their)\s+(early|mid|late)?|(early|mid|late))[- ]?([1-9])0'?s\b/, function (m) { var w = m[1] || m[2]; return 'at ' + (+m[3] * 10 + (w === 'mid' ? 5 : w === 'late' ? 7 : 0)); });

        sub(/\bas an? (?:young )?(?:child|toddler|teen|teenager|infant|baby|adult|adolescent)\b/, blank);
        sub(/(\bat |\bfrom |\bmaternal |\bpaternal )?\bage (\d{1,3})\b(?=\s*(?:[,;.)]|$))/, function (m) { return m[1] ? null : 'aged ' + m[2]; });
        // "No sibs on either side with skeletal issues", "No other affected relatives": nobody
        sub(/(^|[.\n;]\s*)no (?:(?:full|other|known|affected|living|further) )*(?:sibs?|siblings?|brothers?|sisters?|children|kids?|relatives?|family members?)\b[^.;\n]*/, function (m) { return m[1] + m[0].slice(m[1].length).replace(/./g, ' '); });

        // ---- history, diagnosis
        sub(/\b(?:fhx?|family hx)\b/, 'family history'); sub(/\bhx\b/, 'history');
        // D100: "seen for a family history of breast cancer": of the family, never of the person seen. "in her mother" in it: read as written
        sub(/\bpersonal (?:and|&|or) family history\b/, 'history');
        sub(/\b(?:(?:maternal|paternal) )?family history (?:of|for|suggestive of|suspicious for|consistent with) ((?:(?!\s+(?:and|but|as|with|who|which)\s+(?:she|he|an?|has|had|was|is|her|his|the|personal|no|one|two|wishes|wants)\b)(?!,(?!\s*(?:and|or|breast|ovarian|colon|colorectal|bowel|pancreatic|prostate|gastric|stomach|uterine|endometrial|lung|thyroid|kidney|melanoma)\b))[^.;:()\n])+)(\s*\([^()\n]*\))?/, function (m, a) {
            if (EN_KIN.test(m[1]) || /\b(?:no|not|without|denies|denied|unremarkable|negative|neither)\b[^.;]{0,40}$/.test(text.slice(Math.max(0, a - 60), a)) || /^(?:note|significance|interest)\b/.test(m[1])) return null;
            if (m[2] && EN_KIN.test(m[2])) { list(a, a + m[0].length, 'orphan'); return blank(m); }        // "(mother at 50, aunt at 45)": what they had is said before
            if (m[2]) m = [m[0].slice(0, -m[2].length), m[1], m[2]];
            if (!toldLater(m[0], text.slice(a + m[0].length), EN_KIN)) list(a, a + m[0].length, 'orphan');
            return blank(m) + (m[2] || '');
        });
        sub(/\b(?:with|after|has|had) an? \d{1,2}[- ]years?[- ]history of\b/, 'with');
        sub(/\bwith (?:an? )?(?:known |personal |past )?history of\b/, 'with');
        // "autism spectrum disorder (ASD)", "Huntington disease (HD)": the acronym of the words just before
        sub(/\(([a-z]{2,6})\)/, blank, function (s, m, a) {
            if (!/^\([A-Z]+\)$/.test(s)) return false;
            var before = text.slice(Math.max(0, a - 50), a), k = 0;
            for (var i = 0; i < before.length; i++) if (before[i] === m[1][k]) k++;
            return k >= m[1].length || (EN_CANCERS[m[1]] && /\b(?:cancer|carcinoma)\s*$/.test(before));
        });
        sub(/\bdcis\b/, 'ductal carcinoma in situ', capitals);       // D48
        sub(/\b(bc|tnbc|idc|oc|crc|rcc|hcc|pdac|nsclc|sclc)\b/, function (m) { return EN_CANCERS[m[1]]; }, capitals);
        sub(/\brenal cell (?=carcinoma|ca\b)/, 'renal ');
        sub(/\bcolon(?:ic)? adenomas?\b/, 'polyps');
        sub(new RegExp('\\b(' + GENES + ')\\s+(pos|neg)\\b\\.?'), function (m) { return m[1] + (m[2] === 'pos' ? ' positive' : ' negative'); });
        // "bilateral breast cancer (first at 45, second at 52)"
        sub(/\(?\s*(?:the )?first (?:one )?(?:at|aged?) (\d{1,3})\s*(?:,|;|and)+\s*(?:the )?second (?:one )?(?:at|aged?) (\d{1,3})\b/, ' at $1 and $2 years');
        sub(/\((?:(?:removed|repaired|resected|excised|operated|started|starting|onset|diagnosed|first noticed)\s+)(?:at |age |at age |aged )*(\d{1,3})\s*\)/, '(at $1)');
        sub(/\b(?:removed|repaired|resected|excised|starting|onset)\s+(?:at age |at |age |aged )(?=\d{1,3}\b)/, 'at ');
        sub(/\b(?:from|since)\s+(?:the )?age (?:of )?(?=\d{1,3}\b)/, 'at ');

        // "her sister's son": the son belonging to her sister
        sub(/\b(?:(?:her|his|the|their) )?((?:maternal |paternal |older |younger )*(?:sister|brother|aunt|uncle|son|daughter))'s (?:(?:older|younger|only|eldest) )*(son|daughter)\b/, 'the $2 belonging to her $1');

        // ---- a suspicion about the index case ("Li-Fraumeni suspected", "Suspect Rett/Angelman", "(suspected CMT)") is what is
        // to be tested, not a disease: listed (D31). Before the first relative named
        var kinAt = text.search(EN_KIN);
        sub(/(?<=[\s,(])\?\s?[a-z][^.,;()?\n]{2,40}|\b(?:suspect(?:ed|ing|s)?|suspicion of|rule out|r\/o|query)\s+[^.,;()\n]{2,60}|\b[a-z][a-z-]+(?: [a-z-]+)? (?:is )?suspected\b|\bhigh[- ](?:risk|chance)(?: [a-z]+){0,3} (?:result |chance |risk )?(?:for|of) [^.,;()\n]{2,50}|\bhigh[- ]risk nipt[^.,;()\n]{0,50}|\bnipt[^.,;()\n]{0,30}\b(?:high[- ]risk|positive) for [^.,;()\n]{2,40}/, function (m, a) {
            if (kinAt >= 0 && a > kinAt) return null;
            list(a, a + m[0].length);
            return blank(m);
        });

        // ---- pregnancies
        if (!prenatal) sub(/\bcouple\b(?=[^.]{0,60}\b(?:planning|preconception|consanguin\w*|cousins?))/, 'patient');
        if (prenatal) {
            // the couple's letter, the woman not named otherwise: "the mother" is the index case, "the father" her partner,
            // "maternal sister" her sister (D29)
            var intro = text.slice(0, 200);
            var named = /\b(?:patient|proband|consultand|index|mrs|ms|miss)\b/.test(text) || /^\s*(?:an? |this )?\d{1,3} ?(?:yo|years?[- ]old)/.test(intro);
            var ofCouple = !named && /\b(?:couple|twin pregnancy|(?:maternal|paternal) age|(?:current|this|ongoing|first|second|previous) pregnancy)\b/.test(text);
            if (ofCouple) {
                sub(/\b(?:the )?(?:father|dad|paternal family|paternal side)\b(?! of\b)/, 'partner'); sub(/\bpaternal age\b/, 'partner age');
                sub(/\bmaternal age\b/, 'patient age');
                sub(/\b(?:the )?maternal (sister|brother)\b/, 'her $1'); sub(/\bpaternal (sister|brother|grand\w+|aunt|uncle)\b/, "partner's $1");
                sub(/\b(?:maternal family|maternal side)\s*:/, blank);
                sub(/\b(?:the )?(?:mother|mom|mum)'s\b/, 'her');
                sub(/\b(?:the )?(?:mother|mom|mum)\b(?! of\b)/, 'patient');
                sub(/\b(?:the )?wife's\b/, 'her'); sub(/\b(?:the )?wife\b/, 'patient');
                extra.couple = true;
            }
            sub(/\b(?:the |this )?couple\b/, 'patient');
            // a patient who is pregnant and "Maternal side: … Paternal side: …": of the patient, or of the fetus? Listed (D29)
            extra.ofFetus = !ofCouple && /\bboth parents\b/.test(text) && /\bpaternal side\b/.test(text);
            extra.newPartner = /\bnew partner\b/.test(text);
            sub(/\bnew partner\b/, 'partner');

            // "14+2 weeks", "21w3d", "10w": whole weeks
            sub(/\b(\d{1,2})\s?\+\s?[0-6]\s*(?:weeks?|wks?|w)?(?:\s+(?:of )?gestation)?\b/, '$1 weeks');
            sub(/\b(\d{1,2})\s?(?:w|wks?|weeks?)(?:\s?[0-6]\s?d(?:ays?)?)?(?:\s+(?:of )?gestation)?\b/, '$1 weeks');
            // the pregnancies one by one: "G1: 8w SAB", "SA1 (2019): 7w", "P1 (2020): term male", "First pregnancy (2021) resulted in …"
            var ITEM = '(?:\\b(?:g|p|sa|top|ab)\\d\\s*(?:\\(\\s*((?:19|20)\\d\\d)\\s*\\))?\\s*:\\s*|\\b(?:the |her |their )?(?:first|second|third|fourth|fifth|previous|prior|last) pregnancy\\s*(?:\\(\\s*((?:19|20)\\d\\d)\\s*\\))?\\s*(?:resulted in|ended in|ended with|ended as|was|:)\\s*(?:an? )?)';
            var AT_W = '(?:(?:at )?(\\d{1,2}) weeks\\s*,?\\s*)?';
            // "Their first pregnancy was terminated at 21 weeks for anencephaly", "the second was lost at 9 weeks"
            sub(/\b(?:the |her |their )?(?:first|second|third|fourth|fifth|previous|prior|last)(?: pregnancy)? (?:was |had to be )(?:medically |electively )?(terminated|interrupted|lost|miscarried)\b/, function (m) { return 'patient had one ' + (/^[ti]/.test(m[1]) ? 'termination of pregnancy' : 'miscarriage'); });
            sub(new RegExp('\\bsa\\d\\s*(?:\\([^)]*\\))?\\s*:\\s*\\d{1,2} weeks\\b(?!\\s*(?:iufd|top))'), 'patient had one miscarriage');
            sub(new RegExp(ITEM + AT_W + EN_LOSS + '\\b(?:\\s+at \\d{1,2} weeks)?'), 'patient had one miscarriage');
            sub(new RegExp(ITEM + AT_W + EN_IUFD + '\\b(?:\\s+at (\\d{1,2}) weeks)?'), function (m) { var w = m[3] || m[5]; return 'patient had one stillbirth' + (w ? ' at ' + w + ' weeks' : ''); });
            sub(new RegExp(ITEM + AT_W + EN_TOP + '\\b(?:\\s+at (\\d{1,2}) weeks)?'), function (m) { var w = m[3] || m[5]; return 'patient had one termination of pregnancy' + (w ? ' at ' + w + ' weeks' : ''); });
            sub(new RegExp(ITEM + '(?:(?:full[- ])?term |preterm |healthy |live )*(male|female|boy|girl|son|daughter)\\b'), function (m) {
                return 'patient has one ' + (/^(?:male|boy|son)$/.test(m[3]) ? 'son' : 'daughter') + (m[1] || m[2] ? ' born in ' + (m[1] || m[2]) : '') + ' ';
            });
            sub(/\b(?:(?:the|her|their|an?|one) )?(?:first|second|third|older|elder|eldest|only|previous) (?:child|sibling)\s*(?:is|:)\s*(?:an? )?(?:healthy )?(\d{1,2})[- ](?:yo|years?[- ]old)\s+(?:healthy )?(male|female|boy|girl)\b/, function (m) {
                return 'patient has one ' + (/^(?:male|boy)$/.test(m[2]) ? 'son' : 'daughter') + ' (' + m[1] + ' yo)';
            });
            // "G4 P1 SA2 TOP0": the losses, when they are not listed one by one
            var one = /patient had one (?:miscarriage|termination)/.test(text);
            sub(/\b(g\s?\d\s?p\s?\d)((?:\s+(?:sa|ab|top|tab|sab)\s?\d)+)\b/, function (m) {
                var sa = m[2].match(/\b(?:sa|sab)\s?(\d)/), top = m[2].match(/\b(?:top|tab)\s?(\d)/), s = m[1];
                if (!one && sa && +sa[1]) s += ', patient had ' + sa[1] + ' miscarriages';
                if (!one && top && +top[1]) s += ', patient had ' + top[1] + ' termination of pregnancy';
                return s;
            });
            sub(new RegExp('\\b' + EN_NUM + ' (?:sabs?|spontaneous abortions?)\\b(?:\\s+at(?:\\s*(?:,|and)?\\s*\\d{1,2} weeks)+)?'), function (m) { return m[1] + ' miscarriages'; });
            // the pregnancy under way
            sub(/\b(\d{1,3} yo) pregnant (female|woman)\b/, function (m) { return /\bg\d\s?p\d\s*,\s*\d{1,2} weeks/.test(text) ? m[1] + ' ' + m[2] : null; });
            sub(/\btwin pregnancy\s*,?\s*\(?\s*(?:[a-z\/]{2,6}\s*,\s*)?(\d{1,2}) weeks\s*\)?/, function (m) { extra.fetus.twins = 2; return 'patient is pregnant ' + m[1] + ' weeks'; });
            sub(/\b(?:the )?(?:current|present|ongoing|this) pregnancy\s*(?:is |at |,|:)?\s*(?:at )?(\d{1,2}) weeks\b/, 'patient is pregnant $1 weeks');
            sub(/\b(g\s?\d\s?p\s?\d\s*[,;]\s*)(\d{1,2}) weeks\b/, '$1pregnant $2 weeks');
            sub(/\b(?:referred|seen|presents?|presenting|presented)( [a-z]+)? at (\d{1,2}) weeks\b/, 'seen, pregnant $2 weeks');
            sub(/\b(?:now|currently) (?:at )?(\d{1,2}) weeks\b(?! pregnant)/, 'patient is pregnant $1 weeks');

            // what is said of the fetus (D32): its disease, never the index case's
            var finding = function (from, to, twin) {
                var x = text.slice(from, to), lead = x.match(/^\s*(?:(?:an?|the|some|severe|isolated)\s+(?=severe|isolated)|(?:an?|the|some)\s+)?(?:f?o?etal\s+)?/)[0].length;
                from += lead; x = x.slice(lead);
                var tail = x.match(/\s*(?:\bon (?:the )?(?:us|uss|ultrasound|scan|mri|anatomy scan)\b.*)?\s*$/)[0].length;
                to -= tail; x = text.slice(from, to);
                if (!x.trim() || /^(?:normal|no|none|appropriate|good|unremarkable|consistent|growth|movements?|medicine|cardiac activity|heart rate|well)\b/.test(x)) return;
                extra.fetus.findings.push({ start: map[from], end: map[to - 1] + 1, twin: twin || '' });
            };
            var FIND = '([^.;,()\\n]{3,70})';
            sub(new RegExp('\\btwin ([ab12])\\s*(?:\\(\\s*(male|female|boy|girl)\\s*\\))?\\s*(?:has|had|with|shows?|:)?\\s*' + FIND), function (m, a) {
                if (m[2]) extra.fetus.twinSex[m[1]] = /^(?:male|boy)$/.test(m[2]) ? 'M' : 'F';
                finding(a + m[0].length - m[3].length, a + m[0].length, m[1]);
                return blank(m);
            });
            sub(new RegExp('\\b(?:singleton |single |(male|female) )*f(?:o)?etus\\b\\s*,?\\s*(?:with |has |having |shows )?' + FIND + '?'), function (m, a) {
                if (m[1]) extra.fetus.sex = m[1] === 'male' ? 'M' : 'F';
                if (m[2]) finding(a + m[0].length - m[2].length, a + m[0].length);
                return blank(m);
            });
            sub(new RegExp('\\b((?:anatomy |morphology |dating )?(?:scan|us|uss|ultrasound|f?o?etal mri|echocardiogra\\w+)(?: at \\d{1,2} weeks)? (?:shows?|showed|reveals?|revealed|found|identified|demonstrates?|with) )' + FIND), function (m, a) {
                finding(a + m[1].length, a + m[0].length); return blank(m);
            });
            sub(new RegExp('(\\bpregnant \\d{1,2} weeks\\s*(?:\\([^)]*\\))?\\s*(?:for|because of|due to) )(?!(?:genetic |carrier |advanced |counsel|screening|cvs|amnio|routine|maternal))' + FIND), function (m, a) {
                finding(a + m[1].length, a + m[0].length); return m[1].replace(/(?:for|because of|due to) $/, '') + m[2].replace(/./g, ' ');
            });
            sub(new RegExp('\\bf(?:o)?etal (?!(?:medicine|movement|growth|heart rate|sex|dna|loss|demise|death)\\b)' + FIND), function (m, a) {
                if (/\b(?:terminations?|top|tfmr)\b[^.;\n]*$/.test(text.slice(Math.max(0, a - 80), a))) return null;       // "termination for fetal hydrops": that pregnancy, not the one under way
                finding(a, a + m[0].length); return blank(m);
            });
            // D102: "16 weeks pregnant with a girl", "pregnant with twins, a boy and a girl": said of the pregnancy, as in French (frenchNotes)
            var KID_EN = '(?:(?:first|second|third|fourth|fifth|baby|healthy|little) )*', W_EN = '((?:\\s*,?\\s*\\(?\\s*(?:at )?\\d{1,2} weeks\\s*\\)?)?)';
            var CAN = function (w) { return /^(?:boy|son)/.test(w) ? 'masculin' : 'feminin'; };
            sub(new RegExp('\\b(pregnant)' + W_EN + ' with ' + KID_EN + 'twins\\b(?:\\s*[,:(]\\s*(?:an? )?(boy|girl) and (?:an? )?(boy|girl)\\b\\)?|\\s*[,:(]\\s*(?:two |both )?(boys|girls)\\b\\)?)?' + W_EN), function (m) {
                var w = ((m[2] || '') + (m[6] || '')).match(/\d+/);
                return m[1] + (w ? ' ' + w[0] + ' weeks' : '') + ' foetus ' + (m[3] ? CAN(m[3]) + ' et foetus ' + CAN(m[4]) : m[5] ? CAN(m[5]) + ' et foetus ' + CAN(m[5]) : 'inconnu et foetus inconnu');
            });
            sub(new RegExp('\\b(pregnant)' + W_EN + ' with (?:an? |her |their )?' + KID_EN + '(?:(?:child|baby)\\s*,\\s*an? )?(boy|girl|son|daughter)\\b(?!,? aged|,? \\(?\\d{1,2} ?(?:yo|y\\/o|years?))' + W_EN), function (m) {
                var w = ((m[2] || '') + (m[4] || '')).match(/\d+/);
                return m[1] + (w ? ' ' + w[0] + ' weeks' : '') + ' foetus ' + CAN(m[3]);
            });
        }
        return { text: text, map: map, extra: extra };
    }

    // The clinical words of English notes, read without a verb ("4yo girl, severe hypotonia and absent speech"). In capitals: the acronyms.
    var EN_QUALIFIER = '(?:(?:mild|moderate|severe|profound|(?:rapidly |slowly )?progressive|subclinical|early[- ]onset|late[- ]onset|early|bilateral|unilateral|chronic|recurrent|frequent|minor|major|childhood|juvenile|febrile|focal|generalized|refractory|congenital|primary|familial|isolated|complex|borderline|tonic[- ]clonic|tonic|clonic|myoclonic|atonic|absence|sensory|distal|proximal|episodic|hemiplegic|spastic|cerebellar|sensorineural|unknown|absence|global|gross|fine|motor|speech|language|delayed|absent|dilated|hypertrophic|premature|combined)\\s+)*?';
    var EN_HEADS = ['(?:developmental|speech|language|motor|psychomotor|cognitive|walking) (?:and (?:language|motor|speech) )?delay', 'delayed (?:walking|speech|milestones|puberty)', '(?:speech|language) (?:disorder|impairment)', 'developmental regression', 'intellectual disabilit(?:y|ies)', 'feeding (?:difficulties|problems)', 'failure to thrive', 'learning (?:disabilit(?:y|ies)|difficult(?:y|ies))', 'autism(?: spectrum disorder)?', 'attention deficit(?: hyperactivity)?(?: disorder)?',
        'absent speech', 'speech apraxia', 'stereotyp(?:ic|ed) (?:hand )?movements', 'stereotypies', 'borderline iq', 'low iq',
        'absence epilepsy', 'epilepsy', 'seizures?', 'epileptic encephalopathy', 'infantile spasms', 'microcephaly', 'macrocephaly', 'hydrocephalus', 'hypotonia', 'hypertonia', 'spasticity', '(?:gait )?ataxia', 'gait (?:disturbance|instability|problems)', 'bad balance', 'chorea', 'dystonia', '(?:essential )?tremors?', 'myoclonus', 'tics',
        'parkinsonism(?:\\/tremor)?', "parkinson'?s?(?: disease)?", "huntington'?s?(?: disease| chorea)?", 'motor neurone? disease', 'amyotrophic lateral sclerosis', 'frontotemporal dementia', 'dementia', "alzheimer'?s?(?: disease| dementia| symptoms)?", 'memory (?:loss|problems|difficulties|impairment)', 'hypermobility', 'ulcerative colitis', 'cognitive decline',
        'behaviou?ral (?:changes|problems|difficulties|disorder)', 'psychiatric (?:symptoms|disorder|illness)', 'schizophrenia', 'bipolar disorder', 'depression', 'psychosis',
        'migraines?', 'strokes?', '(?:(?:cerebral|intracranial|brain) )?aneurysms?', 'myotonia', 'myotonic dystrophy', '(?:duchenne |becker |limb[- ]girdle |facioscapulohumeral )?muscular dystrophy', 'duchenne', 'spinal muscular atrophy', '(?:peripheral |sensory |motor )?neuropathy', 'charcot[- ]marie[- ]tooth(?: disease)?', 'pes cavus', 'high arches', 'hammer ?toes', 'foot drop', '(?:(?:hand|leg|arm|limb|muscle|facial|foot|shoulder|proximal|distal)(?: (?:and|or) (?:hand|leg|arm|limb|facial|foot|shoulder|distal))? )?weakness', 'delayed relaxation of grip', 'spastic paraplegia', 'slurred speech', 'dysarthria', 'dysphagia',
        'cataracts?', 'glaucoma', 'retinitis pigmentosa', '(?:night )?blindness', '(?:vision|visual) (?:loss|impairment)', 'lost (?:(?:his|her|their) )?(?:vision|sight|hearing)', 'optic (?:atrophy|neuropathy)', 'hearing loss', 'hearing impairment', 'deaf(?:ness)?', 'cleft lip and palate', 'cleft (?:lip\\/palate|lip|palate)', 'club ?foot', 'club ?feet', 'skeletal dysplasia', 'osteogenesis imperfecta', 'polydactyly', 'syndactyly', 'craniosynostosis', 'neural tube defect', 'spina bifida', '(?:bilateral )?renal agenesis', 'polycystic kidney(?:s| disease)',
        'heart block', 'coronary (?:artery|heart) disease', 'polycystic kidney disease', 'cardiomyopathy', 'congenital heart (?:defects?|disease)', 'heart (?:failure|disease|attack)', 'arrhythmia', 'long qt syndrome', 'sudden cardiac death', 'aortic (?:dissection|aneurysm)', 'respiratory failure', '(?:kidney|renal|liver) failure', 'pancreatitis', 'cirrhosis', 'asthma', 'emphysema',
        'dysmorphic features', 'tall stature', 'short stature', 'tall build', 'obesity', 'cafe[- ]au[- ]lait (?:macules|spots)', 'neurofibromatosis(?: type (?:1|2))?', 'neurofibromas?', 'albinism', 'ichthyosis',
        'fragile x(?: syndrome)?', '(?:premature|primary) ovarian (?:insufficiency|failure)', '(?:down|turner|klinefelter|marfan|noonan|rett|angelman|prader[- ]willi|williams|lynch|cowden|ehlers[- ]danlos|li[- ]fraumeni|usher|alport|digeorge|22q11(?:\\/2)?(?: deletion)?) syndrome', 'li[- ]fraumeni', 'trisomy \\d{1,2}', 'cystic fibrosis', 'sickle cell (?:disease|anemia|anaemia)', 'thalass?emia', "h(?:a)?emophilia(?: (?:a|b|c)(?=\\s*[,.;:()]|\\s*$|\\s+(?:due|from|and|at|with|or|since|was|is|as|in)\\b))?", 'h(?:a)?emochromatosis', 'tuberous sclerosis', 'multiple sclerosis',
        'metabolic (?:disorder|disease)', 'mitochondrial disease', '(?:type (?:1|2) )?diabetes(?: type (?:1|2))?', 'hypertension', 'hyperparathyroidism', 'hypoparathyroidism', 'hypothyroidism', 'hyperthyroidism', 'ph(?:a)?eochromocytoma', 'paraganglioma', 'desmoid tumou?rs?', 'endometriosis', 'infertility'];
    var EN_ACRONYMS = 'gdd|id|idd|asd|adhd|pd|hd|als|mnd|ftd|ms|cmt|hsp|dmd|bmd|sma|dm1|dm2|fxtas|fxs|poi|nf1|nf2|cf|scd|htn|t1dm|t2dm|dm|mi|cad|chf|copd|tia|vte|dvt|oi|vsd|chd|hcm|dcm|arvc|pku|sca|edmd|fshd|lgmd|cjd|cadasil|esrd|pkd|adpkd';
    var EN_DISEASE = new RegExp('\\b' + EN_QUALIFIER + '(?:' + EN_HEADS.join('|') + ')(?![a-z])|\\b((?:mild|moderate|severe|profound|early[- ]onset|borderline)\\s+)?(' + EN_ACRONYMS + ')\\b', 'g');
    // "referred for Huntington disease testing", "concerned about colon cancer risk": what is asked, not a disease
    var EN_ASKED_AFTER = /^\s*(?:\([^()]*\)\s*)?(?:(?:\/|and|or)\s*[a-z]+\s+)?(?:predisposition |predictive |genetic |carrier |cancer |syndrome )?(?:testing|tests?|risks?|assessment|screening|screen|evaluation|eval|counsell?ing|work-?up|panel|genes?|predisposition|carrier screening|surveillance|clinic)\b/;
    var EN_ASKED_BEFORE = /\b(?:test(?:ing|ed|s)?|screen(?:ing|ed)?|risks?|evaluat\w+|assess\w+|counsel\w+|concern\w*|worr\w+|anxious|nervous|asks?|asking|normal|panel)\s+(?:of|for|about)\s+(?:(?:an?|the|her|his|possible|hereditary|familial|genetic)\s+)*$/;
    // no names of diseases, after "has" or "had"
    var EN_NOT_DISEASES = /^(?:(?:the |an? )?(?:normal|special|same|similar(?! (?:diseases?|symptoms?|illness(?:es)?|disorders?)$)|baby|son|daughter|child|(?:an? )?(?:un)?affected|as|one|traced|found|met|asked|moved|worked|lived|come|came|attended|requested|declined|good|average|clear|unremarkable|clean|no|his|her|been|become|passed|two|three|four|five|six|both|left|taken|had|done|undergone|genetic testing|negative|positive|healthy|relevant|unrelated|only|just|known|not|tested|testing|obligate|carrier|balanced|previous|new|partner|uncle|aunt)\b.*|.*\b(?:colonoscopy|mammogram|scan|mri|echo|ecg|biopsy|psa|pacemaker|icd|surgery|contact|testing|screening|classes|school|job|walker|cane)\b.*)$/;

    // the date or the age that opens a line of the personal history: "2024 octobre (44 ans) :", "Oct. 2024 :", "04/2025 (55 ans)", "38 ans :"
    var MONTH_WORD = '(?:janv(?:ier)?|f[ée]v(?:r(?:ier)?)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?)(?![a-zà-ÿ])\\.?';
    var DATED_LINE = new RegExp('^(?:(?:(?:19|20)\\d\\d(?:\\s+' + MONTH_WORD + ')?|(?:\\d{1,2}\\s+)?' + MONTH_WORD + '\\s+(?:19|20)\\d\\d|(?:\\d{1,2}\\/)?\\d{1,2}\\/(?:19|20)\\d\\d)[ \\t]*(?:\\([ \\t]*\\d{1,3}[ \\t]*ans?[ \\t]*\\)[ \\t]*(?::|,|-|(?=[A-Za-zÀ-ÿ]))|:)|\\d{1,3}[ \\t]*ans?[ \\t]*:)', 'i');

    var DATE_AWAITED = new RegExp('(?:^|[\\s\'’(])(?:en|le|la|les|de|du|des|d|à|a|au|vers|depuis|puis|et|ou|' + MONTH_WORD + '|\\d{1,2})$', 'i');
    // the last heading of the text before: "Histoire personnelle :", not "Histoire familiale :"
    function inPersonalHistory(before) {
        var last = null, re = /(?:^|\n)[ \t]*(?:histoire|ant[ée]c[ée]dents?|atcd|contexte)\s+(?:m[ée]dica[a-zà-ÿ]+\s+)?(personnel|famili)/gi, m, from = 0;
        while ((m = re.exec(before)) !== null) { last = m[1].toLowerCase(); from = re.lastIndex; }
        return last === 'personnel' && !/\n[ \t>*•-]*(?:(?:sa|son|ses|la|le|les|une?|\d)\s+)?(?:m[èe]re|p[èe]re|parents|fratrie|fr[èe]res?|s(?:œ|oe)urs?|grands?-|gpp|gmp|gpm|gmm|oncles?|tantes?|cousine?s?|enfants?|fils|filles?|c[ôo]t[ée])(?![a-zà-ÿ])/i.test(before.slice(from));
    }

    // A line break (or several, with blank lines: text copied from a PDF is often double
    // spaced) inside a sentence: the line before does not end a sentence and the next one
    // goes on in lower case, with a number or a bracket ("…cancer du sein\n(une fille, BRCA2+)").
    function softBreak(src, i) {
        var j = i + 1, b = i - 1;
        while (j < src.length && /\s/.test(src[j])) j++;
        while (b >= 0 && /\s/.test(src[b])) b--;
        var next = src[j] || '', last = b >= 0 ? src[b] : '';
        if (next === '' || last === '' || /[.!?;:]/.test(last)) return false;
        if (last === ',' && !/[-•*]/.test(next)) return true;
        // "Suspicion de … non confirmée\n2024 octobre (44 ans) : cancer du sein", "…\n1997 (12 ans) psoriasis": a line of its own, with its date,
        // unless the line before waits for that date ("cancer du sein en\n2010 (38 ans) : …"). Only in the personal history: elsewhere,
        // "Mère : cancer du sein\n52 ans : chimiothérapie" goes on
        if (DATED_LINE.test(src.slice(j, j + 60)) && !DATE_AWAITED.test(src.slice(Math.max(0, b - 20), b + 1)) && inPersonalHistory(src.slice(0, i))) return false;
        return /[\d(]/.test(next) || (next !== next.toUpperCase() && next === next.toLowerCase());
    }

    // A piece of normalised text, possibly made of several ranges (see "chez" below).
    function View(norm, ranges) {
        this.norm = norm;
        this.text = '';
        this.offs = [];
        for (var r = 0; r < ranges.length; r++) {
            if (this.text) { this.text += ' '; this.offs.push(ranges[r][0]); }
            for (var i = ranges[r][0]; i < ranges[r][1]; i++) { this.text += norm.text[i]; this.offs.push(i); }
        }
    }
    View.prototype.original = function (a, b) {
        while (a < b && this.text[a] === ' ') a++;
        while (b > a && this.text[b - 1] === ' ') b--;
        if (b <= a) return '';
        var s = this.norm.map[this.offs[a]], e = this.norm.map[this.offs[b - 1]] + 1;
        // a word rewritten (englishNotes): the whole word of the user's text
        if (this.norm.english) { while (s > 0 && /\w/.test(this.norm.src[s]) && /\w/.test(this.norm.src[s - 1])) s--; while (/\w/.test(this.norm.src[e] || '') && /\w/.test(this.norm.src[e - 1])) e++; }
        return this.norm.src.slice(s, e).replace(/([A-Za-zÀ-ÿ])-[ \t]*\r?\n[ \t]*(?=[a-zà-ÿ])/g, '$1').replace(/\s+/g, ' ').trim();   // "docu-\nmentée"
    };

    // The ranges of the original text this view is made of, [start, end[ each
    View.prototype.sourceRanges = function () {
        var out = [], map = this.norm.map;
        for (var i = 0; i < this.offs.length; i++) {
            var p = map[this.offs[i]], last = out[out.length - 1];
            if (p == null) continue;
            if (last && p >= last[0] && (p <= last[1] + 1 || (i && this.offs[i] === this.offs[i - 1] + 1))) last[1] = Math.max(last[1], p + 1);
            else out.push([p, p + 1]);
        }
        return out;
    };

    // The places in the original text of a part of this view, [start, end[ each
    View.prototype.placesOf = function (a, b) {
        while (a < b && !/\S/.test(this.text[a])) a++;
        while (b > a && !/\S/.test(this.text[b - 1])) b--;
        if (b <= a) return [];
        var part = Object.create(View.prototype), src = this.norm.src, english = this.norm.english;
        part.norm = this.norm; part.offs = this.offs.slice(a, b);
        return part.sourceRanges().map(function (q) {
            var i = q[0], j = q[1];
            if (english) { while (i > 0 && /\w/.test(src[i]) && /\w/.test(src[i - 1])) i--; while (/\w/.test(src[j] || '') && /\w/.test(src[j - 1])) j++; }   // a word rewritten: whole
            while (i < j && /[\s,;:(]/.test(src[i])) i++;
            while (j > i && /[\s,;:]/.test(src[j - 1])) j--;
            return [i, j];
        }).filter(function (q) { return q[1] > q[0]; });
    };

    function originalOf(norm, a, b) { return new View(norm, [[a, b]]).original(0, b - a); }

    // ------------------------------------------------------------------ words

    var NUMBERS = {
        un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
        onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
        a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, eight: 8, nine: 9, ten: 10,
        eleven: 11, twelve: 12
    };
    var NUM = '(\\d{1,2}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize'
            + '|an?|one|two|three|four|five|seven|eight|nine|ten|eleven|twelve)';
    function toNumber(w) { return /^\d+$/.test(w) ? parseInt(w, 10) : (NUMBERS[w] || 0); }

    // Relatives counted in groups ("3 frères"). Combined forms first.
    var KIN = [
        { re: 'freres? (?:et|ou) soeurs?|soeurs? (?:et|ou) freres?|brothers? (?:and|or) sisters?|sisters? (?:and|or) brothers?|siblings?', kind: 'sibling', sex: 'U' },
        { re: 'oncles? (?:et|ou) tantes?|tantes? (?:et|ou) oncles?|uncles? (?:and|or) aunts?|aunts? (?:and|or) uncles?', kind: 'parentSibling', sex: 'U' },
        { re: 'freres?|brothers?', kind: 'sibling', sex: 'M' },
        { re: 'soeurs?|sisters?', kind: 'sibling', sex: 'F' },
        { re: 'enfants?|children|child|kids?', kind: 'child', sex: 'U' },
        { re: 'fils|garcons?|sons?|boys?', kind: 'child', sex: 'M' },
        { re: 'filles?|daughters?|girls?', kind: 'child', sex: 'F' },
        { re: 'oncles?|uncles?', kind: 'parentSibling', sex: 'M' },
        { re: 'tantes?|aunts?', kind: 'parentSibling', sex: 'F' },
        { re: 'neveux|neveu|nieces?|nephews?|cousins?|cousines?', kind: 'other', sex: 'U' }
    ];
    var KIN_RE = KIN.map(function (k) { return '(' + k.re + ')'; }).join('|');
    function kinOf(m, first) {
        for (var i = 0; i < KIN.length; i++) if (m[first + i]) return KIN[i];
        return null;
    }

    // Before the relative: "2 autres petites sœurs" (adjectives), "un demi-frère" (prefixes).
    // "a healthy 4-year-old daughter", "a full brother", "two paternal half-brothers": the age and the side are read in the parser
    var AGED_EN = '(?:(?:healthy|unaffected|asymptomatic|well|adult|previous|full|living|\\d{1,3}[- ]years?[- ]old|\\d{1,3}\\s?yo)\\s+)*';
    var ADJ = '(autres?\\s+|other\\s+)?' + AGED_EN + '(?:(?:grande?s?|petite?s?|jeunes?|older|younger|elder|eldest|big|little)\\s+)?' + AGED_EN + '(?:(?:paternal|maternal)\\s+)?';
    function agedBefore(words) { var m = words.match(/\b(\d{1,3})(?:[- ]years?[- ]old|\s?yo)\s/); return m && +m[1] < 120 ? +m[1] : null; }
    var PREFIX = '(demi[- ]?|half[- ]?|step[- ]?|beaux?-|belles?-|petite?s?-|grande?s?-|great[- ]|arriere-)?';
    var DET = '(?:(?:de |chez |pour |a |et )?(?:son|sa|ses|le|la|les|l|du|des|leur|leurs|his|her|the|their|its)\\s+)?';
    var NOT_IN_WORD = '(?<![\\w-])';
    // "deux de ses oncles", "two of her brothers"
    var OF_HIS = '(?:(?:de|d) (?:ses|leurs|ces|nos|vos)\\s+|of (?:his|her|their|the)\\s+)?';

    var OF_HIS_OR_THE = OF_HIS.replace(')?', '|des (?=freres|soeurs))?');       // "une des sœurs"

    var SIDE_AFTER = {
        P: /^\s*,?\s*(?:paternel(?:le)?s?\b|pat\b\.?|(?:du )?cote (?:paternel|du pere|de (?:son|leur) pere)\b|par (?:son |le |leur )?pere\b|(?:de|du) meme pere\b|(?:on (?:the|his|her) )?father'?s side\b|paternal(?:ly)?\b)/,
        M: /^\s*,?\s*(?:maternel(?:le)?s?\b|mat\b\.?|(?:du )?cote (?:maternel|de (?:la|sa|leur) mere)\b|par (?:sa |la |leur )?mere\b|(?:de|du) meme mere\b|(?:on (?:the|his|her) )?mother'?s side\b|maternal(?:ly)?\b)/
    };
    var SIDE_BEFORE = { P: /\b(?:paternal|paternel(?:le)?|pat)\s+$/, M: /\b(?:maternal|maternel(?:le)?|mat)\s+$/ };
    function sideAt(sentence, start, end) {
        var after = sentence.slice(end), before = sentence.slice(0, start);
        for (var s in SIDE_AFTER) {
            var m = after.match(SIDE_AFTER[s]);
            if (m) return { side: s, start: start, end: end + m[0].length };
            var b = before.match(SIDE_BEFORE[s]);
            if (b) return { side: s, start: start - b[0].length, end: end };
        }
        return { side: '', start: start, end: end };
    }

    // ------------------------------------------------------------------ twins
    // "vrais jumeaux", "jumeaux monozygotes" -> MZ; "faux jumeaux", "dizygotes" -> DZ; nothing said -> "?"
    var ZYG = '(?:vraie?s?|fausse?s?|identical|fraternal|monozygotes?|homozygotes?|univitellin\\w*|identiques?|mz|dizygotes?|bivitellin\\w*|dz)';
    var TWIN_ZYG_BEFORE = '((?:vraie?s?|fausse?s?|identical|fraternal)\\s+)?';
    var TWIN_AFTER = new RegExp('^\\s+((?:vraie?s?|fausse?s?)\\s+)?(jumea(?:u|ux)|jumelles?|twins?)\\b(?:\\s+(' + ZYG + ')\\b)?');
    function zygosity(words) {
        if (/vrai|identi|monozyg|homozyg|univitell|monochori|\bmz\b/.test(words || '')) return 'MZ';
        if (/faux|fausse|fratern|dizyg|bivitell|\bdz\b/.test(words || '')) return 'DZ';
        return '?';                                                   // not said: "Jum?" in the table (dizygotic when they are of two sexes)
    }

    // ------------------------------------------------------------------ tokens
    // A sentence is cut into tokens (the relatives it names); the text between two
    // tokens describes the first one (diseases, death, age).

    function tokens(sentence, ctx) {
        var out = [];
        function scan(source, make) {
            var re = new RegExp(source, 'g'), m;
            while ((m = re.exec(sentence)) !== null) {
                var t = make(m);
                if (t) {
                    if (t.start == null) t.start = m.index;
                    if (t.end == null) t.end = m.index + m[0].length;
                    out.push(t);
                }
                if (!m[0].length) re.lastIndex++;
            }
        }
        var withSide = function (t, m) {
            var s = sideAt(sentence, m.index, m.index + m[0].length);
            t.side = s.side; t.start = s.start; t.end = s.end;
            return t;
        };

        if (ctx && ctx.english) {
            // "Pt 38 yo female", "4 yo girl, …", before any relative is named: the index case (checked at the end)
            scan('\\b(?:(?:this|the|an?)\\s+)?(\\d{1,3})[- ]?(?:years?[- ]old|yo|(?:months?|weeks?|days?)[- ]old)\\s+(?:(?!female|male)[a-z-]+\\s+){0,2}?(boy|girl|man|woman|lady|gentleman|male|female|infant)\\b', function (m) {
                return { type: 'person', roles: ['index'], intro: true, ageSaid: /month|week|day/.test(m[0]) || +m[1] > 119 ? null : +m[1], strongSex: m[2] !== 'infant', sexHint: /^(?:boy|man|gentleman|male)$/.test(m[2]) ? 'M' : m[2] === 'infant' ? '' : 'F' };
            });
            // "Lily has two sons", when "her sister Lily" was named before
            (ctx.kinNames || []).forEach(function (nm_) {
                scan('\\b' + nm_.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + "(?:'s)?\\b(?!-)", function (m) {
                    if (!ctx.capital(m.index) || /\b(?:mother|father|mum|mom|dad|brother|sister|aunt|uncle|son|daughter|cousin|husband|wife|partner|niece|nephew),? (?:is |was |called |named )*$/.test(sentence.slice(0, m.index)) || /'s$/.test(m[0]) && false) return null;
                    return { type: 'person', byName: nm_, role: 'byName', sex: 'U', ofName: /'s$/.test(m[0]) };
                });
            });
            // "this 29-year-old footballer, …", "a 63-year-old retired teacher with"
            scan('\\b(?:this|the|an?)\\s+(\\d{1,3})[- ]years?[- ]old\\s+(?!(?:[a-z-]+\\s+){0,3}(?:boy|girl|man|woman|lady|gentleman|male|female|infant|son|daughter|brother|sister|child)\\b)(?:[a-z-]+\\s+){0,2}?[a-z-]+(?=\\s*,|\\s+(?:who|with|has|presented|presenting|referred|patient)\\b)', function (m) {
                return { type: 'person', roles: ['index'], intro: true, ageSaid: +m[1] > 119 ? null : +m[1] };
            });
            // "two sons: the elder, 50, has …; the younger, 47, …"
            scan('\\bthe\\s+(?:elder|eldest|older|oldest|younger|youngest|middle|first|second|third|other)(?:\\s+one)?(?=\\s*(?:,|\\(|is\\b|was\\b|has\\b|had\\b|died\\b|aged\\b))', function () { return { type: 'subset', n: 1, sex: 'U', enumerated: true }; });
            // "Partner's mother (59)", "partner's parents": not placed, with all that is said of them
            scan(NOT_IN_WORD + DET + "(?:partner|husband|wife)'s (?:(?:older|younger|maternal|paternal|first)\\s+)*(?:mother|father|parents|brothers?|sisters?|sibs?|siblings?|aunts?|uncles?|cousins?|grand\\w+|family|side)\\b", function () { return { type: 'absorb', ofPartner: true }; });
            // "Children: Son (34), Daughter (31)", "2 kids: girl 18, boy 15", "(daughter 19, son 16)"
            scan('(?:^|[(,;:]|\\band)[\\s*•-]*(son|daughter|boy|girl)\\b(?=\\s*(?:[(:,]|-\\s|\\d{1,2}\\b)|(?<=son|daughter)\\s+(?:has|had|is|was|died|with|diagnosed|dx|aged|at|healthy|well)\\b)', function (m) {
                var at = m.index + m[0].lastIndexOf(m[1]);
                return { type: 'person', role: 'child', sex: /^(?:son|boy)$/.test(m[1]) ? 'M' : 'F', start: at, end: at + m[1].length, listedKid: true };
            });
            // "two sisters, one of them …", "three sisters: one died at 50, one is 68", "one with ADHD"
            scan('(?:[,:;(]|\\band)\\s*(one)\\b(?=\\s+(?:had|has|with|died|is|was|who|aged)\\b|\\s*\\()', function (m) { return { type: 'subset', n: 1, sex: 'U', start: m.index + m[0].lastIndexOf(m[1]), enumerated: true }; });
            // "MGM's sister", "two of her maternal grandmother's sisters", "PGF's mother"
            scan(NOT_IN_WORD + '(?:' + NUM + '\\s+(?:of\\s+)?)?(?:(?:her|his|the|their)\\s+)?(mgm|mgf|pgm|pgf|(?:maternal|paternal) grand ?(?:mother|father))\'s (?:' + NUM + '\\s+)?(?:(?:older|younger|own)\\s+)?(sisters?|brothers?|mother|father)\\b', function (m) {
                var g = { mgm: 'gmm', mgf: 'gpm', pgm: 'gmp', pgf: 'gpp' }[m[2]] || (/mother$/.test(m[2]) ? 'gm' : 'gp') + (/^p/.test(m[2]) ? 'p' : 'm');
                var n = toNumber(m[1] || m[3] || '') || (/s$/.test(m[4]) ? 0 : 1);
                if (!n) return { type: 'absorb' };                                  // "MGM's sisters": how many is not said
                return { type: 'person', role: /^(?:sister|brother)/.test(m[4]) ? 'siblingOfRole' : 'parentOfRole', ofRole: g, n: n, sex: /^(?:sister|mother)/.test(m[4]) ? 'F' : 'M' };
            });
            // "Two younger twin brothers (5yo)"
            scan('\\b' + NUM + '\\s+(?:(?:older|younger|healthy)\\s+)+(identical\\s+|fraternal\\s+)?twin (brothers|sisters|sons|daughters|boys|girls)\\b', function (m) {
                return { type: 'group', n: toNumber(m[1]), kind: /brothers|sisters/.test(m[3]) ? 'sibling' : 'child', sex: /sons|boys|brothers/.test(m[3]) ? 'M' : 'F', twin: zygosity(m[2]) };
            });
        }
        // "Hugo est décédé à un an.", "Bertrand a 2 fils.": one of those named before, by his first name
        if (ctx && !ctx.english) (ctx.givenNames || []).forEach(function (nm_) {
            var word = nm_.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z -]/g, '');
            if (word.length > 2) scan('^[\\s*•-]*(' + word + ')(?=\\s+(?:a|n a|est|n est|avait|etait|aurait|serait|va|vit)\\b)', function (m) {
                var at = m.index + m[0].length - m[1].length;
                return ctx.capital(at) ? { type: 'person', byName: nm_, role: 'byName', sex: 'U', start: at, end: at + m[1].length } : null;
            });
        });
        // "3 frères", "un demi-frère paternel", "2 autres enfants"
        scan('\\b' + NUM + '\\s+' + OF_HIS_OR_THE + ADJ + PREFIX + '(?:' + KIN_RE + ')\\b', function (m) {
            var kin = kinOf(m, 4), prefix = (m[3] || '').replace(/[- ]$/, '');
            var t = { type: 'group', n: toNumber(m[1]), kind: kin.kind, sex: kin.sex, other: !!m[2] };
            if (/^(demi|half)$/.test(prefix)) t.half = true;
            else if (prefix) t.kind = 'other';
            withSide(t, m);
            var sideIn = m[0].match(/\b(paternal|maternal)\s/);
            if (sideIn && !t.side) t.side = sideIn[1] === 'paternal' ? 'P' : 'M';
            t.ageSaid = agedBefore(m[0]);
            t.ofThe = t.kind === 'sibling' && !t.half && /^\S+\s+(?:of the|des)\s/.test(m[0]);
            // "trois frères des deux mêmes parents nés en …", "2 sœurs germaines": still the same brothers and sisters
            var same = t.kind === 'sibling' && !t.half && sentence.slice(t.end).match(/^\s*,?\s*(?:(?:des|de|issue?s? des?)\s+(?:deux\s+)?memes?\s+parents|germaine?s?|de meme pere et (?:de )?meme mere)\b/);
            if (same) t.end += same[0].length;
            return t;
        });
        // "Tante mat x2", "Frères x 3": as many
        scan(NOT_IN_WORD + DET + PREFIX + '(?:' + KIN_RE + ')(?:\\s+(?:mat|pat|maternel(?:le)?s?|paternel(?:le)?s?)\\b\\.?)?\\s*x\\s?([2-9]|1\\d)\\b', function (m) {
            var kin = kinOf(m, 2), prefix = (m[1] || '').replace(/[- ]$/, ''), n = +m[m.length - 1];
            var t = { type: 'group', n: n, kind: kin.kind, sex: kin.sex };
            if (/^(demi|half)$/.test(prefix)) t.half = true;
            else if (prefix) t.kind = 'other';
            var side = m[0].match(/\s(mat|pat)(?:ern\w*)?\b/);
            if (side) t.side = side[1] === 'pat' ? 'P' : 'M';
            return t;
        });
        // "dont 2 filles", "dont une", "l'une d'elles", ", l'un a eu…"
        scan('\\b(?:dont|including|of whom|of which)\\s+' + NUM + '(?:\\s+' + ADJ + '(?:' + KIN_RE + '))?\\b', function (m) {
            var kin = kinOf(m, 3);
            return { type: 'subset', n: toNumber(m[1]), sex: kin ? kin.sex : 'U' };
        });
        // "2 filles dont Laure Ricard qui…": one of them, by her name (checked in capitals in the parser)
        scan('\\b(?:dont|including)\\s+(?!(?:' + NUM.slice(1, -1) + ')\\b|(?:l|la|le|les|certaine?s?|plusieurs|aucune?|tous|toutes|some|none|all|both)\\b)([a-z][a-z-]{2,})(\\s+[a-z][a-z\'-]+)?(?=\\s+(?:qui|who)\\b|\\s*[,()]|\\s*$)', function (m) {
            var at = m.index + m[0].lastIndexOf(m[1] + (m[2] || ''));
            return { type: 'subset', n: 1, sex: 'U', nameAt: at, nameEnd: at + m[1].length + (m[2] || '').length, firstLen: m[1].length };
        });
        // "2 sœurs : l'une a eu…, l'autre…", "2 tantes. L'une est décédée…": not "l'une et l'autre", "l'une de ses sœurs"
        scan('(?:^\\s*|[:,;(-]\\s*|\\bdont\\s+)(l une?)\\b(?!\\s+(?:et|ou|de|des|du|d|comme|and)\\b)', function (m) {
            return { type: 'subset', n: 1, sex: 'U', start: m.index + m[0].length - m[1].length, oneOf: true };
        });
        // "…, une autre un cancer de l'ovaire à 50 ans": one more of them, not "une autre sœur"
        scan('(?:[,;]|\\bet)\\s*(une? autre)(?=\\s+(?:a|avait|est|etait|un|une|k|ca|cancer|decedee?|dcd|atteinte?|va|de|agee?)\\b)', function (m) {
            return { type: 'subset', n: 1, sex: 'U', start: m.index + m[0].length - m[1].length, oneOf: true };
        });
        // "3 filles (35, 32 et 28 ans), dont l'aînée a eu…", "2 frères, dont le plus jeune…": one of them, by rank
        // … "et la plus jeune un mélanome", "et le second 3 ans"
        scan('(?:\\bdont|[,:]|\\bet)\\s+(?:l (ainee?)|(?:la |le )(plus (?:vieux|vieille|agee?|grande?|jeune|petite?)|benjamine?|cadet(?:te)?|premiere?|deuxieme|seconde?|derniere?))\\b(?=\\s*(?:$|,|\\(|\\d|(?:a|n a|est|n est|avait|etait|atteinte?|decedee?|dcd|nee?|agee?|un|une|sans|porteu\\w+|suivie?|ayant|qui|en|va|vit)\\b))', function (m) {
            var w = m[1] || m[2];
            return { type: 'subset', n: 1, sex: 'U', start: /^[,:]/.test(m[0]) ? m.index + 1 : m.index, rank: /^(?:ainee?|premiere?|plus (?:v|a|g))/.test(w) ? 'first' : /^(?:cadet|deux|second)/.test(w) ? 'second' : 'last' };
        });
        scan('\\b(?:l )?(?:une|un) d (?:entre )?(?:elles|eux)\\b|\\bone of them\\b', function () { return { type: 'subset', n: 1, sex: 'U' }; });
        // "2 enfants dont son fils décédé par autolyse": one of them, a son
        scan('\\b(?:dont|including)\\s+(?:son|sa|leur|his|her|their)\\s+(fils|fille|son|daughter)\\b', function (m) { return { type: 'subset', n: 1, sex: /^(fils|son)$/.test(m[1]) ? 'M' : 'F' }; });
        scan('\\b(?:pour|chez|dont)\\s*,?\\s*l (un|une|autre)\\b|\\bl (autre)\\b|\\bthe other\\b|\\bfor (?:the )?one\\b', function () {
            return { type: 'subset', n: 1, sex: 'U' };
        });
        scan(',\\s*(?:l )?(une|un)\\b(?=\\s+(?:a|est|avait|etait|ayant|decede|atteinte?|morte?|souffr))', function (m) {
            return { type: 'subset', n: 1, sex: 'U', start: m.index + m[0].indexOf(m[1]), enumerated: true };
        });
        // "deux sœurs : l'une est atteinte depuis l'âge de 50 ans, l'autre a 58 ans", "l'une sourde, l'autre entendante"
        scan('\\bl (une?)\\b(?!\\s+(?:de|d|des|du)\\b)(?=[^;]*\\bl autre\\b)', function (m) {
            return /\b(?:pour|chez|dont)\s*,?\s*$/.test(sentence.slice(0, m.index)) ? null : { type: 'subset', n: 1, sex: 'U' };
        });
        scan('\\b(?:l )?(un|une)(?:\\s+autre)?(?=\\s+(?:de|d|age|agee|aged)\\s+\\d{1,3}\\s*(?:ans?|years?)\\b)', function (m) {
            return { type: 'subset', n: 1, sex: m[1] === 'une' ? 'F' : 'M', enumerated: true };
        });
        // "2 frères : 1 décédé à 82 ans (AVC, 4 fils) et 1 frère né en 1948": one of those listed
        scan('(?:[:,(]|\\bet)\\s*(1|une?)\\b(?=\\s+(?:decedee?|dcd|morte?\\b(?!\\s+f?oetal)|nee?\\b|agee?\\b|vivante?|en bonne|atteinte?|souffr|sans\\b|qui\\b))', function (m) {
            return { type: 'subset', n: 1, sex: 'U', start: m.index + m[0].lastIndexOf(m[1]), enumerated: true };
        });
        // "dont une née en 1922, née en 1925 une décédée à 88 ans, et la 3ème décédée vers 58 ans": one of those listed
        scan(',\\s*(nee?) en (?:19|20)\\d\\d (une?)\\b(?=\\s+(?:decedee?|dcd|morte?|vivante?|atteinte?)\\b)', function (m) {
            var at = m.index + m[0].indexOf(m[1]);
            return { type: 'subset', n: 1, sex: m[2] === 'une' ? 'F' : 'M', start: at, end: at, enumerated: true };
        });
        scan('\\b(?:la|le|the)\\s+(?:\\d(?:e|eme|nd|rd|th)|deuxieme|troisieme|quatrieme|derniere?|second|third|last)\\b(?=\\s+(?:decedee?|dcd|morte?|nee?|vivante?|died|born)\\b)', function () {
            return { type: 'subset', n: 1, sex: 'U', enumerated: true };
        });
        // "Père des enfants né en 1986": the index case's partner, never his or her father
        scan(NOT_IN_WORD + DET + '(pere|mere|papa|maman)\\s+(?:des|de ses|de leurs|de vos)\\s+(?:(?:deux|trois|quatre|\\d)\\s+)?(?:enfants|filles|fils|jumeaux|jumelles)\\b|' + NOT_IN_WORD + '(?:the )?(father|mother) of (?:her|his|the) (?:children|kids|sons|daughters)\\b', function (m) {
            return { type: 'person', role: 'partner', sex: /^(?:pere|papa|father)$/.test(m[1] || m[2]) ? 'M' : 'F' };
        });
        // "le frère de son père", "his mother's sister"
        scan(NOT_IN_WORD + DET + '(frere|soeur) (?:de (?:son|sa|leur)|du|de la) (pere|mere)\\b', function (m) {
            return { type: 'person', role: 'parentSibling', sex: m[1] === 'frere' ? 'M' : 'F', side: m[2] === 'pere' ? 'P' : 'M' };
        });
        scan(NOT_IN_WORD + DET + '(father|dad|mother|mum|mom)\'s (brother|sister)\\b', function (m) {
            return { type: 'person', role: 'parentSibling', sex: m[2] === 'brother' ? 'M' : 'F', side: /father|dad/.test(m[1]) ? 'P' : 'M' };
        });
        // "la mère de sa mère", "le père du père": a grandparent
        scan(NOT_IN_WORD + DET + '(pere|mere) (?:de (?:son|sa|leur)|du|de la) (pere|mere)\\b(?! (?:du|de la|de sa|de son|d un|d une)\\b)', function (m) {
            return { type: 'person', roles: [(m[1] === 'pere' ? 'gp' : 'gm') + (m[2] === 'pere' ? 'p' : 'm')] };
        });
        // "her mother's mother", "his father's father": a grandparent
        scan(NOT_IN_WORD + DET + '(father|dad|mother|mum|mom)\'s (father|dad|mother|mum|mom)\\b', function (m) {
            return { type: 'person', roles: [(/father|dad/.test(m[2]) ? 'gp' : 'gm') + (/father|dad/.test(m[1]) ? 'p' : 'm')] };
        });
        // grandparents
        scan(NOT_IN_WORD + DET + '(grand[- ]?pere|grand[- ]?mere|gd[- ]?pere|gd[- ]?mere|grandfather|grandmother|grandpa|grandma|grand[- ]?papa|grand[- ]?maman|papy|papi|pepe|mamie|mamy|mami|granny|grandad|aieule|aieul)\\b', function (m) {
            return withSide({ type: 'person', role: 'grandparent', sex: /pere|father|pa$|papa|papy|papi|pepe|grandad|aieul$/.test(m[1]) ? 'M' : 'F' }, m);
        });
        // "Côté paternel : - GP : DCD 80 ans", "- GM : …": the side of the branch
        scan('(?:^|[-:•*,;]\\s*)(gp|gm)\\b(?=\\s*[:,(]|\\s+(?:dcd|decede|nee?|k|cancer|\\d))', function (m) {
            return { type: 'person', role: 'grandparent', sex: m[1] === 'gp' ? 'M' : 'F', start: m.index + m[0].lastIndexOf(m[1]) };
        });
        // "sa GM mat DCD 50a", "GP pat."
        scan(NOT_IN_WORD + DET + '(gp|gm)\\b(?=\\s*,?\\s*(?:mat|pat|maternel(?:le)?|paternel(?:le)?)\\b)', function (m) {
            return withSide({ type: 'person', role: 'grandparent', sex: m[1] === 'gp' ? 'M' : 'F' }, m);
        });
        scan(NOT_IN_WORD + '(gpp|gmp|gpm|gmm|pgf|pgm|mgf|mgm)\\b', function (m) {
            return { type: 'person', roles: [{ pgf: 'gpp', pgm: 'gmp', mgf: 'gpm', mgm: 'gmm' }[m[1]] || m[1]] };
        });
        scan(NOT_IN_WORD + DET + '(?:grands?[- ]?parents|grandparents)\\b', function (m) {
            return withSide({ type: 'person', role: 'grandparents' }, m);
        });
        // half-siblings, uncles and aunts (one person, side needed)
        scan(NOT_IN_WORD + DET + '(?:demi[- ]?|half[- ]?)(frere|soeur|brother|sister)\\b', function (m) {
            return withSide({ type: 'person', role: 'half', sex: /frere|brother/.test(m[1]) ? 'M' : 'F' }, m);
        });
        scan('(?<![\\w-]|great |grand |grande )' + DET + '(oncle|tante|uncle|aunt)\\b', function (m) {
            return withSide({ type: 'person', role: 'parentSibling', sex: /oncle|uncle/.test(m[1]) ? 'M' : 'F' }, m);
        });
        // parents
        scan(NOT_IN_WORD + '(?<!grand |gd |meme |beau |belle )' + DET + '(pere|papa|father|dad|daddy|mere|maman|mother|mum|mom|genitrice|geniteur)\\b', function (m) {
            return { type: 'person', roles: [/pere|papa|father|dad|geniteur/.test(m[1]) ? 'father' : 'mother'] };
        });
        scan(NOT_IN_WORD + '(?<!memes? )' + DET + '(?:deux )?(?:parents|couple)\\b', function () { return { type: 'person', roles: ['father', 'mother'] }; });
        // one brother or sister, son or daughter
        scan(NOT_IN_WORD + DET + AGED_EN + '(?:(?:grande?|petite?|big|little|older|younger|elder|eldest|oldest|youngest|first|second|third|fourth|fifth)\\s+)?' + AGED_EN + '(frere|soeur|brother|sister)\\b(?!s)', function (m) {
            return { type: 'person', role: 'sibling', sex: /frere|brother/.test(m[1]) ? 'M' : 'F', ageSaid: agedBefore(m[0]), theOne: /^(?:le|la|the)\s/.test(m[0]) };
        });
        // "Sis - 44, healthy", "Bro: 41"
        scan(NOT_IN_WORD + DET + '(sis|bro)\\b(?=\\s*(?:[-–:,(]|\\d|had\\b|has\\b|with\\b|died\\b|d\\s))', function (m) {
            return { type: 'person', role: 'sibling', sex: m[1] === 'bro' ? 'M' : 'F' };
        });
        // "This 6-year-old boy has epilepsy", "a 39 year old lady" (at the start of the sentence, or "this", "the"): the index case
        scan('(?:^\\s*(?:an?\\s+)?|\\b(?:this|the)\\s+)(\\d{1,3})[- ]?(?:years?[- ]old|yo)\\s+(?:[a-z]+\\s+)?(boy|girl|man|woman|lady|gentleman|male|female|patient)\\b', function (m) {
            return { type: 'person', roles: ['index'], ageSaid: +m[1] < 120 ? +m[1] : null, strongSex: m[2] !== 'patient', sexHint: /^(?:boy|man|gentleman|male)$/.test(m[2]) ? 'M' : m[2] === 'patient' ? '' : 'F' };
        });
        scan(NOT_IN_WORD + '(?<!ses |les |des |petit |petits |petite |petites |grand |his |her )' + DET + '(fils|fille)\\b(?!s| uniques?)', function (m) {
            return { type: 'person', role: 'child', sex: m[1] === 'fils' ? 'M' : 'F' };
        });
        // "Fratrie_1: Sexe: F | Age: 38" (a record exported from the patient file): one brother or sister each
        scan('(?:^|[;,:]\\s*)(fratrie|sibling)\\s*\\d{1,2}\\b(?=\\s*:)', function (m) {
            var at = m.index + m[0].indexOf(m[1]);
            return { type: 'person', role: 'sibling', sex: 'U', start: at };
        });
        scan('(?:^|[:,;]\\s*)(\\d)\\s*(g|f)\\b(?=\\s*\\()', function (m) {
            var at = m.index + m[0].indexOf(m[1]);
            return { type: 'group', n: +m[1], kind: 'child', sex: m[2] === 'g' ? 'M' : 'F', start: at };
        });
        // "Enfants : * Garçon né en 2018 (8 ans)", "- Fille, 5 ans": a child, listed at the start of a line
        scan('(?:^|[(,;:])[\\s*•-]*(garcon|boy|girl)\\b(?=\\s*(?:nee?\\b|born\\b|\\(|,|de \\d|of \\d|:|\\d{1,2}\\s*(?:ans?|mois|years?)\\b))', function (m) {
            var at = m.index + m[0].lastIndexOf(m[1]);
            return { type: 'person', role: 'child', sex: /^(garcon|boy)$/.test(m[1]) ? 'M' : 'F', start: at, end: at + m[1].length };
        });
        // "son petit garçon Léo": her son
        scan(NOT_IN_WORD + '(?:son|sa|leur|his|her|their)\\s+(?:(?:petit|jeune|little|baby|young)\\s+)?(garcon|bebe|boy)\\b(?!s)', function (m) {
            return { type: 'person', role: 'child', sex: m[1] === 'bebe' ? 'U' : 'M' };
        });
        scan(NOT_IN_WORD + '(?:his|her|their|the) ' + AGED_EN + '(?:(?:older|younger|elder|eldest)\\s+)?' + AGED_EN + '(son|daughter)\\b(?!s)', function (m) {
            return { type: 'person', role: 'child', sex: m[1] === 'son' ? 'M' : 'F', ageSaid: agedBefore(m[0]) };
        });
        // the index case
        scan(NOT_IN_WORD + '(?:(?:le|la|du|de la|chez le|chez la|the)\\s+)?(patiente?|consultante?|probande?|propositus|proposita|cas index|index case|proband|index)\\b', function (m) {
            return { type: 'person', roles: ['index'], sexHint: ctx && ctx.english && !/^propos/.test(m[1]) ? '' : /e$|^proposita$/.test(m[1]) ? 'F' : (/^(patient|consultant|proband|propositus)$/.test(m[1]) ? 'M' : ''),
                     strongSex: /^proposit(?:us|a)$/.test(m[1]),        // "le propositus": a boy, "la proposita": a girl
                     indexWord: !/^(?:patient|consultant)/.test(m[1]), familyWord: /^(?:cas index|index case)$/.test(m[1]) };
        });
        scan(NOT_IN_WORD + '(?:de |chez )?(?:(la|le) jeune|l enfant|la fillette|le garconnet)\\b(?!\\s+(?:soeur|frere|fille|fils|cousine?|niece|neveu|oncle|tante|femme|homme|mere|pere|couple))', function (m) {
            return { type: 'person', roles: ['index'], sexHint: m[1] === 'la' || /fillette/.test(m[0]) ? 'F' : m[1] === 'le' || /garconnet/.test(m[0]) ? 'M' : '' };
        });
        scan(NOT_IN_WORD + '(?:l |le |la )?(ainee?|cadette?|benjamine?)(?=\\s+(?:de la|de sa|of the) (?:fratrie|famille|sibship|family)\\b)', function (m) {
            var e = m.index + m[0].length + sentence.slice(m.index + m[0].length).match(/^\s+(?:de la|de sa|of the) \w+/)[0].length;
            return { type: 'person', role: 'sibling', sex: /^(?:ainee|cadette|benjamine)$/.test(m[1]) ? 'F' : 'M', end: e };
        });
        scan(NOT_IN_WORD + '(monsieur|madame|mademoiselle|mme|mlle|mr|mrs|ms|miss)\\b', function (m) {
            return { type: 'person', roles: ['index'], civil: true, sexHint: /^(monsieur|mr)$/.test(m[1]) ? 'M' : 'F' };
        });
        scan(NOT_IN_WORD + '(?:je|j)\\b(?= )', function () { return { type: 'person', roles: ['index'] }; });
        // "Moi c'est Kévin, 31 ans": the one who writes
        scan('(?:^\\s*|[,:]\\s*)(moi)\\b(?=\\s*(?:,|:|c est|je|j |\\())', function (m) { var at = m.index + m[0].lastIndexOf(m[1]); return { type: 'person', roles: ['index'], start: at, end: at + 3 }; });
        // pronouns
        // not "elle-même", "lui-même" (said of the one already named: "une sœur … qui a elle-même deux filles")
        scan(NOT_IN_WORD + '(il|elle|he|she)\\b(?!-?\\s?memes?\\b|self\\b)', function (m) { return { type: 'pronoun', sex: /^(il|he)$/.test(m[1]) ? 'M' : 'F' }; });
        scan(NOT_IN_WORD + '(ils|elles|they)\\b', function () { return { type: 'pronoun', plural: true }; });
        // "décédés tous les deux, lui du poumon à 70 ans, elle du pancréas…": one of the two each
        scan(',\\s*(lui|elle|him|her|he|she)\\b(?=\\s+(?:du|de la|de l|des|d|a|at|of|from|en|in)\\b)', function (m) {
            return { type: 'pronoun', sex: /^(lui|him|he)$/.test(m[1]) ? 'M' : 'F', distrib: true, start: m.index };
        });
        // "Cousine germaine maternelle …, la mère de sa cousine …": the aunt or uncle, the cousin's parent
        scan(NOT_IN_WORD + DET + '(pere|mere|papa|maman) (?:de|d) (?:(?:sa|son|la|le|cette|ce|l)\\s+)?(cousine?)(?:\\s+germaine?)?\\b(?!s)', function (m) {
            return withSide({ type: 'person', role: 'parentSibling', sex: /^(?:pere|papa)$/.test(m[1]) ? 'M' : 'F', ofCousin: m[2] === 'cousine' ? 'F' : 'M' }, m);
        });
        // "ses enfants de 29 et 33 ans", "des filles de 3 et 5 ans": as many as there are ages
        scan(NOT_IN_WORD + '(?:ses|des|leurs|his|her|their)\\s+(enfants|fils|garcons|filles|children|sons|daughters)\\b(?=\\s*,?\\s*(?:(?:agee?s?\\s+)?(?:de|d)\\s+|aged\\s+|\\(\\s*)(?:\\d{1,3}\\s*(?:ans)?\\s*(?:,|et|and)\\s*)+\\d{1,3}\\s*(?:ans|years?)\\b)', function (m) {
            var n = sentence.slice(m.index + m[0].length).match(/^[^\d]*((?:\d{1,3}\s*(?:ans)?\s*(?:,|et|and)\s*)+\d{1,3})/)[1].match(/\d{1,3}/g).length;
            return { type: 'groupRef', kind: 'child', sex: /^(?:fils|garcons|sons)$/.test(m[1]) ? 'M' : /^(?:filles|daughters)$/.test(m[1]) ? 'F' : 'U', counted: n };
        });
        // "ses frères et sœurs", "ses enfants": the group already named
        scan(NOT_IN_WORD + '(?:ses|les|leurs|his|her|their|the)\\s+(?:' + KIN_RE + ')\\b', function (m) {
            var kin = kinOf(m, 1);
            return kin.kind === 'other' ? null : { type: 'groupRef', kind: kin.kind, sex: kin.sex };
        });
        // "issu d'une fratrie de quatre enfants", "Fratrie de 4 :", "one of three children": the
        // count includes the person; the brothers and sisters named next are taken from it
        scan('\\b(?:fratrie|sibship) (?:de|of)\\s*' + NUM + '(?:\\s+(?:enfants?|children|siblings?|freres? et soeurs?))?(?![\\w/])', function (m) {
            return { type: 'sibship', n: toNumber(m[1]) };
        });
        // "Fratrie de : Jean né en 1950 (…), 1 sœur…", "Fratrie : …": how many is not said, those named are brothers and sisters all the same
        scan('\\bfratrie(?: de| d)?(?=\\s*:\\s*[^\\s:])', function () { return { type: 'sibship', n: 0, open: true }; });
        scan('\\b(?:one|the (?:eldest|oldest|youngest|middle|second|third)(?: child)?) of ' + NUM + ' (?:children|siblings)\\b(?: (girls|boys)\\b)?', function (m) {
            return { type: 'sibship', n: toNumber(m[1]), sex: m[2] === 'girls' ? 'F' : m[2] === 'boys' ? 'M' : 'U' };
        });
        // "côté paternel :"
        scan('\\b(?:du )?cote (paternel|maternel|du pere|de (?:son|leur) pere|de (?:la|sa|leur) mere)\\b|\\bbranche (paternelle|maternelle|pat|mat)\\b|\\b(?:on the )?(paternal|maternal|father\'?s|mother\'?s) side\\b', function (m) {
            return { type: 'branch', side: /pat|pere|father/.test(m[0]) ? 'P' : 'M' };
        });
        // "Enfants de Mme Odette F. : Brigitte née en 1964 (…), 1 fille née en 1968 et Mme Claire V. née le …":
        // the children listed next, some by their first name
        scan('(?:^|[;:]\\s*)[\\s*•-]*(enfants?|children)(?=(?:\\s+(?:de|d|of)\\s+(?:(?:la |le |the )?(?:patiente?|consultante?|probande?|proband)\\b|(?:madame|monsieur|mademoiselle|mme|mlle|mr|mrs|ms|miss)\\b[^:]{0,60}))?\\s*:)', function (m) {
            var at = m.index + m[0].lastIndexOf(m[1]);
            return { type: 'childList', start: at, end: at + m[1].length };
        });
        // relatives the table cannot take from a sentence: listed for the user
        scan(NOT_IN_WORD + DET + '(beaux?[- ]?(?:peres?|freres?|fils)|belles?[- ]?(?:meres?|soeurs?|filles?)|step[- ]?\\w+|\\w+[- ]in[- ]law|cousins?|cousines?|neveux|neveu|nieces?|nephews?'
             + '|petite?s?[- ](?:fils|filles?|enfants?)|grand(?:sons?|daughters?|child(?:ren)?)|mari|epoux|epouse|conjointe?|compagnon|compagne|husband|wife|partner'
             + '|grands?[- ]?oncles?|grandes?[- ]?tantes?|great[- ]?(?:uncles?|aunts?|grand\\w*)|arriere[- ]?\\w+|(?:demi[- ]?|half[- ]?)(?:freres|soeurs|brothers|sisters))\\b', function (m) {
            // "avec son nouveau conjoint": the other parent of half-siblings, created with them
            if (/^(?:conjointe?|compagnon|compagne|mari|epoux|epouse|partner|husband|wife)$/.test(m[0].replace(/^.*\s/, '')) && /\b(?:nouve(?:au|l|lle)|second\w*|deuxieme|new|current)\s+$/.test(sentence.slice(Math.max(0, m.index - 14), m.index + m[0].length - m[0].replace(/^.*\s/, '').length))) return null;
            // "Mère AUBRY épouse TOURNIER Denise": the married name, not a relative
            if (/^epouse$/.test(m[1]) && ctx && ctx.upper && ctx.upper(m.index + m[0].length) && ctx.upper(m.index, true)) return null;
            var ab = { type: 'absorb' }, sa = sideAt(sentence, m.index, m.index + m[0].length);
            if (ctx && ctx.english && sa.side && sa.start < m.index) ab.start = sa.start;   // "maternal cousin"
            if (sa.side && sa.end > m.index + m[0].length) ab.end = sa.end;      // "Cousine mat." in the list of relatives not added
            return ab;
        });

        // twins named alone: "des jumeaux", "deux jumelles", "sa jumelle", "son jumeau", "twins"
        scan(NOT_IN_WORD + '(?:(' + NUM.slice(1, -1) + '|des|de|ses|les|his|her|their|the)\\s+)?' + TWIN_ZYG_BEFORE + '(jumeaux|jumelles|twins)\\b(?:\\s+(' + ZYG + ')\\b)?', function (m) {
            var n = toNumber(m[1] || '') || 2;
            return { type: 'group', n: n > 1 ? n : 2, kind: 'child', sex: m[3] === 'jumelles' ? 'F' : 'U', twin: zygosity((m[2] || '') + ' ' + (m[4] || '')), twinsOnly: true };
        });
        scan(NOT_IN_WORD + DET + '(?:(?:un|une|a)\\s+)?' + TWIN_ZYG_BEFORE + '(jumeau|jumelle|twin)\\b(?!s| (?:brother|sister|son|daughter|boy|girl)s?\\b)(?:\\s+(' + ZYG + ')\\b)?', function (m) {
            // "elle est jumelle": a twin of unknown sex; "sa jumelle": a sister
            var is = /(?:^|\s)(?:est|etait|is|was)\s+$/.test(sentence.slice(0, m.index + (m[0].match(/^\s*/)[0].length)));
            return { type: 'person', role: 'sibling', sex: is ? 'U' : m[2] === 'jumelle' ? 'F' : m[2] === 'jumeau' ? 'M' : 'U', twin: zygosity((m[1] || '') + ' ' + (m[3] || '')), twinWithOwner: true };
        });
        scan(NOT_IN_WORD + '(?:(?:his|her|their|the)\\s+)?(?:(' + NUM.slice(1, -1) + ')\\s+)?(identical\\s+|fraternal\\s+)?twin (sons|daughters|boys|girls|brothers|sisters|children)\\b', function (m) {
            var w = m[3], n = toNumber(m[1] || '') || 2;
            return { type: 'group', n: n > 1 ? n : 2, kind: /brothers|sisters/.test(w) ? 'sibling' : 'child', sex: /sons|boys|brothers/.test(w) ? 'M' : /daughters|girls|sisters/.test(w) ? 'F' : 'U', twin: zygosity(m[2]) };
        });
        scan(NOT_IN_WORD + DET + '(?:(?:a|an)\\s+)?(identical\\s+|fraternal\\s+)?twin (brother|sister)\\b', function (m) {
            return { type: 'person', role: 'sibling', sex: m[2] === 'brother' ? 'M' : 'F', twin: zygosity(m[1]), twinWithOwner: true };
        });

        // "Fratrie de 3 : Claire née en 1966 (…), Agnès née en 1968 et Thomas né en 1970": a first name
        // (scanned last: "Mère née en 1950" is the mother)
        // (checked in capitals in the parser), a brother or sister of the sibship being listed
        //   "Josette décédée à 61 ans …", "et Yvonne GARNIER née 12/05/1937": also with a surname, a date, a death
        scan('(?:^|[:,;(]|\\bet)[\\s*•-]*([a-z][a-z-]{2,})(\\s+[a-z][a-z\'-]+)?(?=\\s+(?:(?:nee|ne|born)\\s+(?:(?:en|le|in|on)\\b|\\d{1,2}\\s*[\\/-]\\s*\\d)|(?:decedee?|dcd|died|deceased)\\b))', function (m) {
            var at = m.index + m[0].lastIndexOf(m[1] + (m[2] || ''));
            var sexWord = sentence.slice(at + m[1].length + (m[2] || '').length).match(/^\s+(nee|ne|born|decedee|decede)\b/);
            return { type: 'named', sex: sexWord && /^(?:nee|decedee)$/.test(sexWord[1]) ? 'F' : sexWord && /^(?:ne|decede)$/.test(sexWord[1]) ? 'M' : 'U',
                     start: at, end: at + m[1].length + (m[2] || '').length, firstLen: m[1].length };
        });
        // "Bruno et Alain nés en 1958", "Chantal et Josiane nées en 1953": the year said of both
        if (!(ctx && ctx.english)) scan('(?:^|[:,;(]|\\bet)[\\s*•-]*([a-z][a-z-]{2,})\\s+et\\s+([a-z][a-z-]{2,})(?=\\s+(nee?s)\\s+en\\s+(?:19|20)\\d\\d\\b)', function (m) {
            var one = m.index + m[0].lastIndexOf(m[1] + ' '), two = m.index + m[0].length - m[2].length, sex = m[3] === 'nees' ? 'F' : 'M';
            if (ctx && ctx.capital && !(ctx.capital(one) && ctx.capital(two))) return null;
            out.push({ type: 'named', sex: sex, start: one, end: one + m[1].length, firstLen: m[1].length });
            return { type: 'named', sex: sex, start: two, end: two + m[2].length, firstLen: m[2].length, withNamed: true };
        });
        // a first name has a capital in the letter: ", est décédé" is not one
        //   nor "Elle est décédée", "Mère décédée": words of the letter
        out = out.filter(function (t) {
            if (t.type === 'named' && out.some(function (x) { return x.byName && x.start === t.start; })) return false;     // "Hugo est décédé": Hugo, named before
            if (!((t.type === 'named' && !t.civilOther) || t.nameAt != null)) return true;
            var at = t.type === 'named' ? t.start : t.nameAt, w = sentence.slice(at).match(/^[a-z-]+/)[0];
            return !(NOT_FIRST_NAME.test(w) || NOT_A_NAME.test(w) || (ctx && ctx.capital && !ctx.capital(at)));
        });
        // "il y a 5 ans", "il s'agit de", "il faut": nobody
        // "ablation des fils de suture", "fils résorbables": no son
        out = out.filter(function (t) {
            var said = sentence.slice(t.start, t.end), rest = sentence.slice(t.end);
            if (t.type === 'pronoun' && /\bil$/.test(said) && /^\s+(?:(?:n )?y a(?:vait|ura)?|s agi\w*|faut|faudra|convient|(?:n )?est (?:prevu|convenu|decide|note|a noter|important|possible|propose|recommande|conseille)|(?:lui |vous |nous )?(?:est|a ete|sera) (?:propose|prescrit|demande|remis|conseille|recommande))\b/.test(rest)) return false;
            if (/\bfils$/.test(said) && (/^\s+(?:de (?:suture|peau|soie|nylon)|(?:non )?resorbables?|a retirer|a enlever|cutanes?|metalliques?|electriques?|barbeles?)\b/.test(rest) || /\b(?:ablation|retrait|depose|enlever|retirer)(?: (?:des|du|de|les|ses|aux))?\s*$/.test(sentence.slice(0, t.start) + (said.match(/^(?:des|du|de|les|ses|aux) /) || [''])[0]))) return false;
            return true;
        });
        // "un demi-frère (d'une précédente union de la mère) qui a…": the mother only says whose union
        out = out.filter(function (t) {
            return !(t.type === 'person' && t.roles && t.roles.length === 1 && /^(father|mother)$/.test(t.roles[0]) && /^(?:de|d|du)\s/.test(sentence.slice(t.start, t.end))
                     && /\b(?:union|mariage|lit|marriage|relationship|couple)\s+$/.test(sentence.slice(0, t.start)));
        });
        out = out.filter(function (t) {
            return !(t.type === 'person' && t.roles && t.roles[0] === 'index' && !t.civil && /\benfants?\s+(?:du\s+|de la\s+|de l\s+)?$/.test(sentence.slice(0, t.start)));
        });
        // "Père de Mme Claire V.", "sous tutelle de Mme Claire V.", "… et Mme Claire V. née le …": someone else
        // than the index case, named by a title (the index case was named before, by another name)
        var others = [];
        out = out.filter(function (t) {
            if (!(t.type === 'person' && t.civil && ctx && ctx.otherCivil(t.start))) return true;
            others.push(t);
            return false;
        });
        others.forEach(function (t) {
            var ofWhom = /\b(?:de|d|of)\s+$/.test(sentence.slice(0, t.start));
            var whose = ofWhom && out.filter(function (k) {
                return k.end <= t.start && (k.type === 'absorb' || k.type === 'person' || k.type === 'group' || k.type === 'childList') && /^\s*(?:de|d|of)\s*$/.test(sentence.slice(k.end, t.start));
            })[0];
            if (whose) { whose.ofOther = true; whose.ofCivil = t.start; whose.end = t.end; }   // a relative of that person
            else if (!ofWhom) out.push({ type: 'named', civilOther: true, sex: t.sexHint || 'U', start: t.start, end: t.end });   // one of a list
            // else only named ("sous tutelle de Mme …"): nobody to add
        });
        // "la tante de la patiente", "the patient's aunt": the index case only says whose relative it is
        var droppedCivil = [];
        out = out.filter(function (t) {
            // "le conjoint de Mme A. (28a)": the partner's age, not the index case's
            if (!(t.type === 'person' && t.roles && t.roles[0] === 'index')) return true;
            var own = sentence.slice(t.start, t.end);
            if (!/^(?:de la|du|de l|d)\s/.test(own) && !/\b(?:de|d)\s+$/.test(sentence.slice(0, t.start))) return true;
            var whose = out.filter(function (k) {
                return k !== t && k.end <= t.start && (k.type === 'absorb' || k.type === 'person') && /^\s*(?:de|d)?\s*$/.test(sentence.slice(k.end, t.start));
            })[0];
            // "Les parents de Mme D. (65 et 67 ans)": what follows is theirs
            if (whose && t.civil) { whose.end = t.end; whose.ofCivil = t.start; }
            if (whose && t.civil) droppedCivil.push(t);   // "La sœur de Mme D. (34 ans)": still the index case's name
            return !whose;
        });
        // "a 6 yo boy" after a relative ("Her sister has a 6 yo boy"): not the index case
        out = out.filter(function (t) {
            return !t.intro || (!ctx.kinSeen && !out.some(function (k) { return k !== t && k.start < t.start && k.type !== 'branch' && k.type !== 'pronoun' && !(k.roles && k.roles[0] === 'index'); }));
        });
        // Keep the earliest, then the longest; drop overlaps.
        out.sort(function (a, b) { return a.start - b.start || (b.end - b.start) - (a.end - a.start); });
        var kept = [], end = -1;
        out.forEach(function (t) { if (t.start >= end) { kept.push(t); end = t.end; } });
        // "deux frères jumeaux", "sa sœur jumelle", "un frère jumeau monozygote"
        kept.forEach(function (t) {
            if (t.twin || !((t.type === 'person' && /^(sibling|child)$/.test(t.role)) || (t.type === 'group' && /^(sibling|child)$/.test(t.kind)))) return;
            var m = sentence.slice(t.end).match(TWIN_AFTER);
            if (!m) return;
            t.twin = zygosity((m[1] || '') + ' ' + (m[3] || ''));
            // "un fils et une fille jumeaux": the two named; "sa sœur jumelle": the sister and the one who has her
            if ((t.type === 'person' || t.n === 1) && /^(jumeaux|jumelles|twins)$/.test(m[2])) t.twinWithPrev = true;
            else t.twinWithOwner = (t.type === 'person' || t.n === 1);
            t.end += m[0].length;
        });
        kept = kept.filter(function (t, k) { return !k || t.start >= kept[k - 1].end; });
        kept.droppedCivil = droppedCivil;
        return kept;
    }

    // ------------------------------------------------------------------ diseases, death, age

    // Organ -> canonical cancer (the keys of the table: cancer_sein / breast_cancer…).
    var ORGANS = [
        { id: null, re: /\bcol\b|cervi/ },               // cervix: not the uterus, kept as written
        { id: 'breast', re: /sein|mammaire|breast/ },
        { id: 'ovary', re: /ovair|ovarien|ovar/ },
        { id: 'prostate', re: /prostat/ },
        { id: 'pancreas', re: /pancrea/ },
        { id: 'colon', re: /colon|colique|colo-?rect|rect|bowel|caecum|sigmoid|\bccr\b|intestin(?! grele)/ },
        { id: 'stomach', re: /estomac|gastri|stomach/ },
        { id: 'lung', re: /poumon|pulmon|bronch|lung/ },
        { id: 'uterus', re: /uter|endometr|womb/ },
        { id: 'kidney', re: /\breins?\b|renal|kidney/ },
        { id: 'liver', re: /foie|hepat|liver|\bchc\b/ },
        { id: 'melanoma', re: /melanom/ },
        { id: 'orl', re: /\borl\b|larynx|laryng|pharyn|amygdal|langue|buccal|bouche|\bvads\b|head and neck|throat|tongue|gorge/ },
        { id: 'polyps', re: /polyp/ }
    ];
    var CANCER_KEYS = {
        breast: ['cancer_sein', 'breast_cancer'], breast2: ['cancer_sein2', 'breast_cancer2'],
        ovary: ['cancer_ovaire', 'ovarian_cancer'], prostate: ['cancer_prostate', 'prostate_cancer'],
        pancreas: ['cancer_pancréas', 'pancreatic_cancer'], colon: ['cancer_colon', 'colon_cancer'],
        stomach: ['cancer_estomac', 'stomach_cancer'], lung: ['cancer_poumon', 'lung_cancer'],
        uterus: ['cancer_utérus', 'uterus_cancer'], kidney: ['cancer_rein', 'kidney_cancer'],
        liver: ['cancer_foie', 'liver_cancer'], melanoma: ['mélanome', 'melanoma'],
        orl: ['cancer_orl', 'head_cancer'], polyps: ['polypes', 'polypes']
    };

    var CANCER_WORD = /\b(osteosarcomas?|neuroblastomas?|retinoblastomas?|medulloblastomas?|glioblastomas?|gliomas?|cancers?|cancrs?|cnacers?|cacners?|k|ccr|ca(?=\.?\s+(?:(?:du|de la|de l|des|d)\s+)?(?:sein|ovair|colon|prostat|pancrea|poumon|pulmon|estomac|gastri|endometr|uter|rein|renal|foie|hepat|vessie|thyroid|rect|mammaire|orl)\w*\b)|neo|neoplasies?|carcinomes?|adenocarcinomes?|adk|ccis|cci|cli|tumeurs?(?: malignes?)?|carcinomas?|tumou?rs?|melanomes?|melanomas?|leucemies?|leukemias?|lymphomes?|lymphomas?|sarcomes?|sarcomas?|myelomes?|myelomas?|glioblastomes?|gliomes?|polypes?|polyps?)\b/g;
    var CANCER_ORGAN_FIRST = /\b(breast|ovarian|prostate|pancreatic|colon|colorectal|bowel|stomach|gastric|lung|uterine|endometrial|womb|throat|testicular|(?:o?esophageal)|abdominal|gallbladder|kidney|renal|liver|skin|(?:(?:medullary|papillary|follicular|anaplastic)\s+)?thyroid|bladder|brain|cervical|adrenocortical|desmoid)\s+(?:cancer|adenocarcinoma|carcinoma|tumou?r|ca)s?\b/g;
    var BARE_ORGAN = /(?:^\s*(?:[:,(–-]\s*)?|[:,;+(]\s*|\s(?:et|puis)\s+)(seins?|breast|ovaires?|ovary|prostate|pancreas|colon|rectum|estomac|poumons?|uterus|endometre|reins?|foie|thyroide|vessie)((?:\s+(?:droite?|gauche|dte?|gche|bilateral|bilat|controlateral|[dg])\b)*)(?=\s*,?\s*\(?\s*(?:(?:a|vers|at)\s+)?(?:l age de\s+)?\d{2}\s*(?:(?:ans|a|y|yo)\b|(?:et|puis|and)\s+\d{2}|$|[,;.)]))/g;
    var TRIGGER = /\b(?:atteinte?s?(?:\s+(?:d|de|du|des|par))?|porteu(?:r|se)s?\s+(?:d|de|du|des)|souffr\w*\s+(?:d|de|du|des)|(?:suivie?s?|traitee?s?|operee?s?|hospitalisee?s?)\s+pour|operee?s?\s+(?=(?:de|d|du|des)\s)|(?:a|ai|avait|avais|ont|avaient|aurait)\s+(?:eu|fait|presente|developpe|contracte)|(?:a|ai|avait|avais|ont|avaient)(?=\s+(?:(?:aussi|egalement|deja|also)\s+)?(?:un|une|des)\s)|presentait|presentant|presente|diagnostic\s+(?:d|de)|pathologies?\s*:|(?:decedee?s?|dcd|morte?s?|deces)(?:\s+(?:subitement|brutalement|brusquement|soudainement|accidentellement|suddenly))?(?:\s+(?:a|at)\s+\d{1,3}\s*ans?|\s+a\s+(?:quelques\s+(?:heures|jours|semaines|mois)(?:\s+de\s+vie)?|(?:un|1) an et demi))?\s+(?:d|de|des|du|des suites d|suite a|par)|(?:treated|followed|operated on|seen) for|diagnosed with|suffer\w* from|died(?:\s+(?:at|aged)(?:\s+(?:the )?age(?: of)?)?\s+\d{1,3}(?:\s*(?:years?(?: old)?|yo))?)?\s+(?:of|from)|affected by|(?:has|had|have)(?: had)?|with|avec(?=\s+(?!(?:son|sa|ses|le|la|les|l|leur|leurs|lui|elle|eux|deux|trois|quatre|cinq|nouve\w*|autre\w*)\b)[a-z]))\b/g;
    var ARTICLE = /^\s*(?:(?:un|une|des|d|de|du|la|le|l|les|a|an|the|aussi|egalement|deja|also|already)\s+)+/;
    // not "à cellules claires", "à petites cellules": part of the name of the disease
    var BOUNDARY = /\s+(?:peu (?:de temps )?(?:avant|apres)|juste avant|avant|apres|shortly|sans|a(?!\s+(?:petites? |grandes? )?cellules\b)|at|aged?|vers|entre|between|en|et|debutee?s?|commencee?s?|apparue?s?|and|dont|puis|depuis|diagnostiquee?s?|decedee?s?|dcd|morte?s?|died|chez|qui|mais|but|in(?! situ\b)|il|elle|ils|elles|donc|alors|euh|so)\b|[,;:()]|(?<=\bin situ)\s+\d|\s+\d+\s*(?:ans|an|a|years?|y|yo)\b|\s+\d{1,3}(?=\s*(?:ans\s*)?(?:,|et|and)\s*\d{1,3}\s*(?:ans|years?)\b)|\s+\d{2,3}\s*$/;
    var NOT_A_DISEASE = /^(?:(?:ma |cette |notre |l )?(?:tele-?)?(?:consultation|entretien|rendez-vous|rdv)\b.*|maladies?(?: (?:non|sans|inconnue|indeterminee)\b.*)?|depuis\b.*|debut\b.*|vieillesse|old age|old|ce jour|aujourd hui|(?:l )?objet\b.*|(?:suites? )?(?:(?:d |de |d une |une |des )*)blessures? de guerre|(?:un )?age (?:tres )?avance|(?:un |de |des )?faits? de guerre|(?:la )?guerre|developpement (?:psychomoteur )?normal|(?:ecg|eeg|irm|echographie|echocardiographie|echocardiogramme|caryotype|audiogramme|bilan|examen|scanner|holter)\b.*\bnorma(?:l|le|ux|les)|(?:la |cette |une )?mutation(?: familiale)?|(?:premier|premiere|second|seconde|deuxieme|autre)\s+(?:mariage|union)\b.*|paternal|maternal|paternel\w*|maternel\w*|good health|healthy|bonne sante|sante|rien|ras|neant|(?:une? |des )?(?:recidive|rechute|metastase|relapse|recurrence|suivi|surveillance|traitement|chimiotherapie)\w*\b.*|aucun\w*|pas|probleme\w*|antecedents?|(?:une? )?cause (?:non |in)\w+.*|(?:un )?age (?:inconnu|non connu|non precise|indetermine)\w*|complications?(?: (?:liees?|dues?))?|enfants?|ans?|age|frere|soeur|fils|fille|oncle|tante|pere|mere|vie|ete|\d.*)$/;
    // before "chez": a verb, a place, an examination, a treatment, not a disease ("vit chez sa mère", "bilan normal chez le père")
    var NOT_DISEASE_WORDS = /\b(?:vi[ts]|vivai[ts]|vivent|vivante?s?|habit\w+|va|vont|est|sont|etai[ts]|etaient|a|ont|avai[ts]|sera|loge\w*|heberge\w*|gardee?|sejour\w*|retour\w*|rentr\w+|sortie?|domicile|maison|vacances|week-?end|dor[ts]|mange|place|placee|passee?|reste\w*|partie?|consult\w+|visite|rendez-vous|rdv|trait\w+|suivi\w*|prise|bilan|dosage|recherche\w*|depistage|test\w*|examen\w*|echographie|irm|scanner|coloscopie|enquete|prelevement\w*|analyse\w*|sequencage|resultats?|normale?s?|histoire|risques?|mutations?|variants?|genes?|porteu\w+|transmi\w+|retrouvee?s?|identifiee?s?|detectee?s?|decelee?s?|confirmee?s?|connue?s?|pas|aucun\w*|sans|ni|absence|ras|rien|identiques?|similaires?|memes?|idem|bonne sante|decedee?s?|dcd|mort|deces|nee?s?|agee?s?|ans|mois|qui|que|dont|mais|puis|elle|il|je|on|nous|chez|avec|pour|lors|comme|depuis|apres|avant|suspicion|suspectee?s?|symptomes?|signes?|cas|autres?|maladies?$|pathologies?$|probleme\w*$)\b/;
    var NEGATION = /\b(?:pas|aucun\w*|sans|ni|jamais|no|not|without|never|denies|denied)\b[^,;]{0,12}$/;
    // "There is no family history of cancer"
    var NO_EVIDENCE = /\b(?:no|without|neither) (?:(?:clinical|known|obvious|other|any|current) )*(?:evidence|signs?|features|symptoms|diagnosis|suggestion|suspicion) (?:of|suggesting) (?:any |an? )?(?:[a-z ]{1,30} (?:or|nor|and) )?$|\bneither (?:[a-z ]{1,30} nor )?$/;
    var NO_HISTORY = /\b(?:no|without|denies|denied)\b(?: (?:any|known|personal|family|significant|previous|relevant|other|and|or)){0,4} history of (?:any |a )?$/;
    var DEATH = /\b(?:decedee?s?|dcd|morte?s?|deces|died|deceased|dead|dc(?=\s+(?:(?:a|vers|en|le)\s+)?\d)|d(?=\s+\d{1,3}\b))\b(?!-)(?!\s+f?oetal)/g;   // not "mort fœtale in utero"
    // "quarante-cinq", "soixante et onze", "quatre-vingt-deux": an age in words
    var TENS = { vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, octante: 80, huitante: 80, nonante: 90 };
    var UNITS_ = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, 'dix-sept': 17, 'dix-huit': 18, 'dix-neuf': 19 };
    var WORD_AGE = '(?:(?:vingt|trente|quarante|cinquante|soixante|septante|octante|huitante|nonante|quatre-vingts?)(?:[- ](?:et[- ])?(?:dix-sept|dix-huit|dix-neuf|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize))?)';
    function wordAge(w) {
        if (/^\d+$/.test(w)) return parseInt(w, 10);
        var m = w.match(/^(quatre-vingts?|[a-z]+)(?:[- ](?:et[- ])?(.+))?$/);
        if (!m) return 0;
        var t = /^quatre-vingt/.test(m[1]) ? 80 : TENS[m[1]] || 0;
        return t + (m[2] ? UNITS_[m[2]] || 0 : 0);
    }
    var AGE_AFTER = new RegExp('^\\s*,?\\s*(\\()?\\s*(?:(a|at|vers|aged?|entre|between|depuis(?= l age)|a partir de|since(?= (?:the )?age)|(?:diagnostiquee?s?|declaree?s?|survenue?s?|apparue?s?|debutee?s?|commencee?s?)\\s+(?:a|vers)|diagnosed\\s+(?:at|aged)|dx\\s+a)\\s+)?(?:environ\\s+|about\\s+|around\\s+|approximately\\s+)?(?:l age de\\s+|age\\s+|the age of\\s+)?'
        + '(\\d{1,3}|' + WORD_AGE + ')(?:\\s*(?:-|–|a|et|and|to)\\s*\\d{1,3}(?=\\s*(?:ans|an|years?)\\b))?\\s*(ans|an|a|years?|y|yo)?\\b');
    // after a disease, or "atteint": "début des symptômes à 45 ans", "premiers signes vers 45 ans"
    var ONSET = /^\s*[,(]?\s*(?:avec (?:un |des )?)?(?:debut|debutant|premiers? (?:symptomes?|signes?|troubles?)|apparition|symptomatique)(?: (?:des|de la|de ses|du|de) (?:symptomes?|signes?|troubles?|maladie))?(?: (?:moteurs?|cliniques?|cognitifs?))?\s+(?:a|vers|des|depuis)\s+(?:l age de\s+)?(\d{1,3})\s*ans\b/;
    var SIDED = /\b(?:seins?|mammaire|ccis?|cli|ovaires?|reins?|poumons?)\s+$/;      // organs with a side: "sein D", "K rein G"
    var AGE_ALONE = /\b(?:(?:agee?s?|age|aged)\s+(?:de\s+|of\s+)?)?(\d{1,3})(?:\s*(?:ans|an|-?\s?years?(?:[- ]old)?|yo)|a)\b/g;   // "45a": notes

    var ACCENTS = /[àâçéèêëîïôû]/i;
    var YEAR_AFTER = /^\s*,?\s*(?:en|in)\s+((?:19|20)\d\d)\b/;
    // after a disease: "diagnostiqué le 03/06/2022", "depuis 1999", "en avril 2021", "en cours de bilan débuté en avril 2021" (D22)
    var DATE_AFTER = /^\s*,?\s*\(?\s*(?:(?:en cours de bilan\s*,?\s*)?(?:diagnostiquee?s?|decouverte?s?|survenue?s?|apparue?s?|debutee?s?|diagnosed|found)\s+(?:en|le|in|on)|depuis|since|en|in)\s+(?:(\d{1,2})\s*[\/-]\s*(\d{1,2})\s*[\/-]\s*|(?:(\d{1,2})\s+)?([a-z]{3,9})\s+)?((?:19|20)\d\d)\b/;
    // "décembre", "déc", "sept": 12, 12, 9
    function monthNumber(word) {
        if (MONTHS[word]) return MONTHS[word];
        var full = String(word || '').length < 3 ? [] : ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'].filter(function (m) { return m.indexOf(word) === 0; });
        return full.length === 1 ? MONTHS[full[0]] : null;
    }
    // places of the skin after a first one: "et du cuir chevelu", ", de la joue et du front"
    var SKIN_PLACES = /^(?:\s*(?:,|,?\s+et)\s+(?:au niveau\s+)?(?:du|de la|de l|des|de|d)\s+(?:cuir chevelu|crane|visage|face|front|tempes?|nez|joues?|oreilles?|paupieres?|levres?|menton|cou|nuque|epaules?|bras|avant-bras|coudes?|mains?|doigts?|dos|tronc|thorax|decollete|cuisses?|jambes?|mollets?|pieds?|orteils?)(?![a-z-])(?:\s+(?:gauches?|droite?s?))?)+/;
    function dateAfter(text) {
        var m = text.match(DATE_AFTER);
        if (!m || (m[4] && !MONTHS[m[4]])) return null;
        return { year: parseInt(m[5], 10), month: m[2] ? parseInt(m[2], 10) : m[4] ? MONTHS[m[4]] : null, day: m[1] || m[3] ? parseInt(m[1] || m[3], 10) : null, length: m[0].length };
    }

    // genetic test results: "BRCA2+", "BRCA1 -", "MLH1 muté", "porteuse d'une mutation BRCA2",
    // "pas de mutation BRCA1/2", "BRCA2 mutation carrier"
    var GENES = '(?:brca1\\s*\\/\\s*2|brca[12]|brc[12]|palb2|atm|chek2|rad51[cd]|brip1|bard1|tp53|mlh1|msh[26]|pms2|epcam|apc|mutyh|cdh1|pten|stk11|cdkn2a|cdk4|bap1|mitf|men1|ret|vhl|sdh[abcdx]|nf1|nf2|rb1|wt1|pole|pold1|smad4|bmpr1a|flcn|fh|met|ptch1|sufu|dicer1|rad50|nbn|mre11|gjb2|gjb6|cftr|fbn1|pkd1|pkd2|dmd|smn1|fmr1|mecp2|scn1a|mybpc3|myh7|tnnt2|tnni3|lmna|scn5a|kcnq1|kcnh2|ryr2|pkp2|ttn|htt|dmpk|atxn\\d{1,2}|fxn|sod1|c9orf72|f8|f9|hbb|hfe|g6pd|col1a[12]|col3a1|col5a1|fgfr[23]|tsc[12]|spast|pmp22|gba|ldlr|acvrl1|ptpn11|chd7|kmt2d|notch3|col4a[1345]|actc1|tpm1|myl[23]|plp1|gjb1|mfn2|sos1|mid1|foxp3|cyp21a2|serpina1|slc26a4|ush2a|abca4|otof|brca)';
    var GENE_AFTER = new RegExp('\\b(' + GENES + ')\\s*(?:(\\+)|(-)(?![\\w])|\\s(?:\\s*(?:(positi\\w*|mute\\w*|carrier|(?:mutation |variant )carrier)|(negati\\w*|non mute\\w*|wild[- ]type))\\b))', 'g');
    var GENE_BEFORE = new RegExp('\\b(?:(pas d|pas de|aucune?|absence d|absence de|sans|no|without|negative for)\\s+)?'
        + '(?:(?:une|la|l|d une|de la|de l|a|the)\\s+)?(?:mutation|variant|variation|alteration|anomalie|pathogenic variant|mutated)s?'
        + '(?:\\s+(?:pathogenes?|probablement pathogenes?|delete\\w*|constitutionnel\\w*|germinal\\w*|heterozygote|familial\\w*|connue?|somatiques?|somatic|tumorale?s?))*'
        + '\\s+(?:(?:du|de|d|des|dans le|dans les|sur le|of the|in)\\s+)?(?:(?:genes?|gene)\\s+)?(' + GENES + ')\\b', 'g');
    var GENE_FIRST = new RegExp('\\b(' + GENES + ')\\s+(?:pathogenic\\s+)?(?:mutation|variant)s?\\b', 'g');
    var GENE_LIST = GENES + '(?:\\s*(?:,|et|and|or|ou|ni|nor|\\/)\\s*' + GENES + ')*';
    // "tested negative for BRCA1 and BRCA2", "positive for the familial BRCA2 variant", "négatif pour le variant familial BRCA1"
    var GENE_FOR = new RegExp('\\b(negati|positi)\\w*\\s+(?:for|pour)\\s+(?:(?:the|a|an|any|le|la|les|l|une?)\\s+)?(?:(?:known|familial\\w*|family|pathogen\\w*|same|meme|maternal|paternal|variants?|mutations?|genes?|in|of|de|du|des|d|sur|dans)\\s+(?:(?:le|la|les|the)\\s+)?)*('
        + GENE_LIST + ')\\b(?:\\s+(?:(?:familial\\w*|pathogen\\w*)\\s+)?(?:mutation|variant|gene)s?\\b)?(?:\\s+(?:familial\\w*|pathogen\\w*)\\b)?', 'g');
    // D26: a variant of uncertain significance is no result: "BRCA2 VUS" in the comment
    var VUS = '(?:(?:variant|variation|mutation)s?\\s+(?:of|de|a)\\s+(?:uncertain|unknown|undetermined|unclear|signification|significance)(?:\\s+(?:clinical\\s+)?(?:significance|clinique)|\\s+(?:clinique\\s+)?(?:incertaine|inconnue|indeterminee))*|vus|vsi|(?:variant|mutation)s?\\s+(?:de\\s+)?(?:classe?|class)\\s*(?:3|iii))';
    var VUS_AFTER = new RegExp('\\b(?:(?:variant|variation|mutation)s?\\s+(?:(?:of|in|de|du|dans|sur)\\s+(?:(?:le|the)\\s+)?(?:gene\\s+)?)?)?(' + GENES + ')\\s*[,(]?\\s*(?:' + VUS + '|(?:of|de|a)\\s+(?:uncertain|unknown|undetermined|unclear|signification)(?:\\s+(?:clinical\\s+)?significance|\\s+(?:clinique\\s+)?(?:incertaine|inconnue|indeterminee))|(?:de\\s+)?class(?:e)?\\s*(?:3|iii))(?![a-z])', 'g');
    var VUS_BEFORE = new RegExp('\\b' + VUS + '\\s*[,(:]?\\s*(?:(?:of|in|on|de|du|d|dans|sur)\\s+)?(?:(?:the|le|la|l)\\s+)?(?:genes?\\s+)?(' + GENES + ')\\b', 'g');
    // before a gene: "n'est pas porteuse de la", "does not carry the familial"; after it: "non retrouvé", "was not found", "absent"
    var NOT_CARRIED = /\b(?:pas|non|aucune?|jamais|sans|not|never|no|without|negati\w* (?:for|pour))(?:[\s-]+(?:ete|been|porteu\w+|carr\w+|have|has|had|herit\w*|inherit\w*|retrouve\w*|trouve\w*|identifi\w*|detect\w*|found|presente?|mis|en evidence|any|a|an|the|de|d|du|des|la|le|l|une?|known|connue?|familial\w*|pathogen\w*))*\s*$/;
    // D28: a benign variant (classes 1 and 2) is no result: "BRCA1 variation bénigne" ("BRCA1 benign variant") in the comment
    var BENIGN = '(?:(?:probablement|likely|probably)\\s+)?(?:benigne?s?|benins?|non[- ]pathogen\\w*|(?:de\\s+)?classe?\\s*(?:1|2|i|ii))(?![a-z0-9])';
    var VARIANT = '(?:variants?|variations?|mutations?|polymorphismes?|polymorphisms?)';
    var IN_GENE = '(?:(?:of|in|on|de|du|d|dans|sur)\\s+)?(?:(?:the|le|la|l)\\s+)?(?:genes?\\s+)?';
    var BENIGN_RES = [
        '\\b' + VARIANT + '\\s+' + IN_GENE + '(' + GENES + ')\\s*[,(:]?\\s*(?:(?:est|is|was)\\s+)?' + BENIGN,       // "mutation BRCA1 non pathogène"
        '\\b' + VARIANT + '\\s+' + BENIGN + '\\s+' + IN_GENE + '(' + GENES + ')\\b',                               // "variant bénin du gène BRCA2"
        '\\b' + BENIGN + '\\s+(?:' + VARIANT + '\\s+)?' + IN_GENE + '(' + GENES + ')\\b(?:\\s+' + VARIANT + '\\b)?',   // "benign BRCA2 variant", "benign variant in BRCA2"
        '\\b(' + GENES + ')\\s*[,(:]?\\s*(?:' + VARIANT + '\\s*[,(:]?\\s*)?(?:(?:est|is|was)\\s+)?' + BENIGN      // "BRCA2 variant, likely benign"
    ].map(function (x) { return new RegExp(x, 'g'); });
    var NOT_FOUND = /^\s*(?:familial\w*\s+|pathogen\w*\s+|connue?\s+|mutations?\s+|variants?\s+)*[,(:]?\s*(?:(?:n )?(?:a|est|was|is|were|has|have)\s+(?:ete\s+|been\s+)?)?(?:non|not|pas)\s+(?:ete\s+|been\s+)?(?:re?trouve\w*|identifi\w*|detect\w*|presente?|found|seen|herite\w*|inherited|porte\w*)\b|^\s*(?:familial\w*\s+|pathogen\w*\s+)*[,(:]?\s*(?:(?:est|was|is)\s+)?(?:absente?|excluded|exclue?|negati\w*)\b/;
    // "porteuse du variant familial BRCA2 identifié chez sa mère", "carries the BRCA2 variant identified in her mother": the end of the
    // words before the relative (1: she carries, 2: which variant, 3: where it was found)
    var FOUND_TOO = new RegExp('\\b((?:porteu(?:r|se)s?|heterozygotes?|carr(?:y|ies|ied|ying)|carriers?|(?:herite|inherit)\\w*)(?:\\s+(?:saine?s?|aussi|egalement|also))?\\s+)'
        + '((?:(?:du|de la|de l|de|d|des|le|la|l|les|un|une|pour|of|for|the|a|an|this|cette|ce|meme|same|familial\\w*|pathogen\\w*|' + GENES + ')\\s+){0,6}(?:variante?|variation|mutation|anomalie)s?\\b(?:\\s+(?!(?:cancers?|k|tumeurs?|maladie|syndrome|chez)\\b)[a-z0-9/-]+){0,9}?)'
        + '(\\s*,?\\s*(?:(?:qui|deja|a|ete|was|already|previously|non|not|pas) )*(?:identifie|retrouve|trouve|mise? en evidence|decouvert|detecte|connu|decrit|present|absent|found|identified|detected|known)e?s?\\s*,?\\s*)(?:(?:chez|in)(?:\\s+[a-z]+)?\\s*)?$');
    function geneLabel(g) { return g.replace(/\s+/g, '').toUpperCase().replace(/^BRC(?=[12])/, 'BRCA'); }   // "BRC1": a typo

    // "né le 14/03/1960", "née le 3 mars 1955", "née VIGNAL le 12/09/1944"
    var BORN_ON = /\b(?:nee?s?|born|dob\s*:?|date of birth\s*:?)\s*(?<=[\s:])(?:(?:[a-z'-]+\s+){0,2}?le\s+|on\s+(?:the\s+)?)?(\d{1,2})(?:er|st|nd|rd|th)?\s*(?:[\/-]\s*(\d{1,2})\s*[\/-]|\s+([a-z]+)\s+)\s*((?:19|20)\d\d)\b/;

    // diseases that are not cancers, named without a verb: "maladie d'Alzheimer (4 enfants)", "AVC"
    var OTHER_DISEASE = /\b(?:maladie d alzheimer|alzheimer(?:'s)?(?: disease)?|maladie de parkinson|parkinson(?:'s)?(?: disease)?|avc(?: (?:ischemique|hemorragique|sylvien))?|accident vasculaire cerebral(?: (?:ischemique|hemorragique))?|stroke|cirrhose(?: alcoolique| hepatique| biliaire)?|cirrhosis|(?:diabete|diabetique)(?:s(?= ))?(?: (?:de )?type (?:1|2|i|ii)\b| insulino-?dependante?| gestationnel)?|diabetes|fibromyalgie|fibromyalgia|infarctus(?: du myocarde)?|heart attack|problemes? cardiaques?|insuffisance (?:cardiaque|renale|respiratoire|hepatique|surrenalienne)(?: (?:chronique|terminale|aigue|severe))*|cardiopathie\w*(?: (?:ischemiques?|rythmiques?|valvulaires?|hypertensives?|congenitales?|hypertrophiques?|dilatees?))*|cardiomyopathie\w*(?: (?:hypertrophiques?|dilatees?|restrictives?))?|heart (?:disease|problems?)|demence(?: (?:vasculaire|fronto-?temporale|a corps de lewy|senile|precoce))?|dementia|sclerose en plaques|multiple sclerosis|sclerose laterale amyotrophique|epilepsie|epilepsy|hypothyroidie|hyperthyroidie|dysthyroidie|hypothyroidism|hyperthyroidism|hypertension(?: arterielle)?|hta|hypertendue?s?|retard (?:psychomoteur|mental|de developpement(?: global)?|du developpement|de langage|global(?: des acquisitions| d[eu] developpement)?|des acquisitions)|dysarthrie(?: discrete)?|endometriose|fibromes?(?: uterins?)?|goitres?(?: (?:multi-?)?nodulaires?| toxiques?)?|poliomyelites?|polio|mucoviscidose|hemochromatose|neurofibromatose(?: de type (?:1|2|i|ii))?|neurofibromes?(?: cutanes?| plexiformes?| sous-cutanes?)?|nodules de lisch|polypose(?: adenomateuse| colique| juvenile| hamartomateuse)?(?: familiale)?(?: attenuee)?|(?:familial |attenuated )?(?:adenomatous )?polyposis|(?<!\bdouleurs? )(?<!\bbruit )sourde?s?|surdite(?: de perception| de transmission| neurosensorielle| profonde| severe| congenitale)?|dt ?[12]|ep(?= (?:bilaterale|massive|a \d))(?: bilaterale| massive)?|myopathie|dystrophie (?:myotonique|musculaire)(?: congenitale| des ceintures)?|amyotrophie spinale(?: infantile| progressive)?|osteogenese imparfaite|retinite pigmentaire|chondrodysplasie|achondroplasie|hyperplasie congenitale des surrenales|bpco|troubles? (?:de la marche|de l equilibre|du rythme(?: cardiaque)?|cognitifs?|bipolaires?|psychiatriques?|depressifs?|anxieux|auditifs?|visuels?|neurocognitifs?(?: majeurs?)?)(?: similaires?)?|covid(?:[- ]?19)?|asthme(?: allergique)?|asthmatiques?|polyarthrite(?: rhumatoide)?|spondylarthrite(?: ankylosante)?|rhumatisme psoriasique|psoriasis|lupus(?: erythemateux)?(?: systemique| dissemine)*|sclerodermie|vitiligo|maladie c[oe]*liaque|rectocolite(?: hemorragique)?|rch|obesite(?: morbide| severe)?|obeses?|migraines?|migraineu(?:x|ses?)|epileptiques?|parkinsonien(?:ne)?s?|schizophrenie|schizophrenes?|trouble bipolaire|depression|dyslipidemie|hypercholesterolemie(?: familiale)?|hemophilie(?: [ab]\b)?|hemophiles?|drepanocytose|thalassemie|beta-?thalassemie|embolies? pulmonaires?|phlebites?|thrombophilie|thromboses?(?: veineuses?)?(?: profondes?)?|pneumothorax|coronaropathie|coronariens?|coronarienne|rgo|(?:ruptures? d )?anevrismes?(?: (?:cerebral|cerebraux|aortiques?|de l aorte(?: abdominale)?))?|aomi|glaucome|dmla|(?:fractures? [a-z ]{0,20}sur )?osteoporose|goutte(?! (?:a|par) )|polykystose(?: (?:renale|hepato-?renale|hepatique))?(?: autosomique dominante)?|(?:rhinite|conjonctivite) allergique|dermatite atopique|eczema(?: atopique)?|sarcoidose|tuberculose|narcolepsie|leucodystrophie|(?:maladie de )?crohn(?:'s disease)?|crohn disease|emphyseme(?: pulmonaire)?|emphysema|(?:syndrome (?:de l |du )?)?x[- ]fragile(?= *(?:$|[,.;:()]| et | avec ))|melas|merrf|(?<!\b(?:des|les) )tsa|tdah|troubles? du spectre (?:de l )?autis\w+|autisme|insuffisance ovarienne(?: (?:prematuree|precoce|primitive))?|iop|deficience intellectuelle(?: (?:congenitale|legere|moderee|severe|profonde))?|pathologies? (?:cardiaques?|cardio-?vasculaires?|respiratoires?|pulmonaires?|renales?|hepatiques?|neurologiques?|digestives?|thyroidiennes?))\b/g;
    var ADJECTIVES = [[/^[ée]pileptiques?/i, 'épilepsie'], [/^asthmatiques?/i, 'asthme'], [/^sourde?s?$/i, 'surdité'], [/^diab[ée]tiques?/i, 'diabète'], [/^hypertendue?s?/i, 'hypertension artérielle'], [/^h[ée]mophiles?/i, 'hémophilie'],
                      [/^schizophr[èe]nes?/i, 'schizophrénie'], [/^migraineu(?:x|ses?)/i, 'migraine'], [/^ob[èe]ses?/i, 'obésité'], [/^parkinsonien(?:ne)?s?/i, 'maladie de Parkinson'], [/^coronarien(?:ne)?s?/i, 'coronaropathie']];
    function diseaseOfAdjective(label) {
        if (/^x[- ]fragile$/i.test(label)) return "syndrome de l'X fragile";
        ADJECTIVES.forEach(function (x) { label = label.replace(x[0], x[1]); });
        return label;
    }
    // said in the comment: a cause of death that is not a disease, an operation
    var NOTE_WORD = /\b(?:(?:defibrillateur|pace-?maker)(?: (?:implante|automatique|implantable))*|avp|accident de la (?:voie publique|route|circulation)|accident (?:de|d) (?:moto|voiture|velo|scooter|travail|ski|montagne|avion|chasse|plongee)|(?:car|road|motorcycle|bike|work) accident|tentatives? de suicide|suicide attempt|suicide|autolyse|(?:transplantation|greffe) (?:(?:de |du |d )(?:moelle(?: osseuse)?|rein|foie|coeur|poumon|cornee)|[a-z]+(?:que|ale|aire|euse))|(?:kidney|renal|liver|heart|lung|cardiac|hepatic|corneal|bone marrow) transplant(?:ation)?|instabilite (?:des |de )?(?:micro-?satellites?|microsatellitaire)|microsatellite instability|noyade|(?<=\bdecedee?s? )in utero(?: (?:a|vers) \d{1,2} ?(?:sa|semaines?(?: d amenorrhee)?)\b)?|mort subite(?: (?:inexpliquee )?du nourrisson| cardiaque| inexpliquee| d origine cardiaque)?|msn|[a-z]+ectom(?:ies|ie|y)(?:\s+(?:prophylactiques?|preventives?|bilaterales?|totales?|partielles?|droite|gauche|prophylactic|risk[- ]reducing|bilateral))*(?:\s+(?:pour|for)\s+(?:une?\s+|des\s+)?[a-z]+(?:\s+[a-z]+)?)?)\b/g;
    // "(espacé de 5 cm de la première tumeur)": the tumour already said
    var SAID_BEFORE = /\b(?:de la|la|cette|sa|of the|the)\s+(?:premiere|1ere|seconde|deuxieme|precedente|meme|first|previous|same)\s+$/;

    // D25: "Chirurgie le 18/01/2021", "opérée en mars 2020", "Mastectomie gauche le 04/03/2022": the operation of a cancer and its date;
    // not "chirurgie bariatrique en 2010", "intervention pour hernie le …", "mastectomie prophylactique", "intervention prévue le …"
    var SURGERY = /(?<![\w-])(chirurgie|intervention|operation|operee?|surgery|mastectomie|mastectomy|tumorectomie|lumpectomy|quadrantectomie|(?:hemi)?colectomie|sigmoidectomie|prostatectomie|nephrectomie|gastrectomie|lobectomie|pneumonectomie|hysterectomie|annexectomie|ovariectomie)((?:\s+(?:a ete|est|was|realisee?|effectuee?|pratiquee?|faite?|performed|chirurgicale|carcinologique|tumorale|mammaire|conservatrice|partielle|totale|complete|elargie|bilaterale|gauche|droite?|left|right|du sein|du colon|de l ovaire|de la tumeur|du cancer))*)\s+(?:le|en|in|on)\s+(?=\d|[a-z]+\s+(?:19|20)\d\d)/g;
    var SURGERY_OF = [[/^(?:mast|tumorect|lumpect|quadrant)/, 'breast'], [/^(?:hemi)?colect|^sigmoid/, 'colon'], [/^prostat/, 'prostate'], [/^nephr/, 'kidney'],
                      [/^gastr/, 'stomach'], [/^(?:lobect|pneumon)/, 'lung'], [/^hyster/, 'uterus'], [/^(?:annex|ovari)/, 'ovary']];
    function surgeries(text) {
        var out = [], m;
        SURGERY.lastIndex = 0;
        while ((m = SURGERY.exec(text)) !== null) {
            var rest = ' en ' + text.slice(m.index + m[0].length), date = dateAfter(rest);
            if (!date || /\b(?:pas d|pas de|sans|avant|before|no)\s+(?:l |la |une? )?$/.test(text.slice(Math.max(0, m.index - 15), m.index))) continue;
            // "intervention en 2004 pour appendicite": for something else
            if (/^\s*,?\s*(?:pour|for)\s+(?!(?:(?:un|une|le|la|son|sa|ce|cette|a|the)\s+)?(?:cancer|carcinome|adenocarcinome|tumeur|neo|k\b|ablation|exerese|resection))/.test(rest.slice(date.length))) continue;
            var of = SURGERY_OF.filter(function (x) { return x[0].test(m[1]); })[0];
            out.push({ date: date, cancer: of ? of[1] : null });
        }
        return out;
    }

    // The operations with a type in the Chirurgies tab (js/oncology.js). The words before and after the operation: side, extent, aim.
    // "mastectomie bilatérale prophylactique", "risk-reducing bilateral mastectomy", "annexectomie bilat", "BSO", "ablation des deux ovaires"
    var OP_BEFORE = '(?:(?:double|bilateral|left|right|(?:sub)?total|partial|radical|modified|simple|prophylactic|preventative|preventive|risk[- ]reducing|(?:skin|nipple)[- ]sparing|laparoscopic)\\s+)*';
    var OP_AFTER = '(?:\\s+(?:(?:et|and)\\s+(?=prophylacti|preventi))?(?:prophylactiques?|preventives?|(?:a visee |de )(?:prophylactique|preventi(?:ve|on))|(?:pour |a visee )?(?:de )?reduction (?:de |du |d un |of )(?:son |sa )?risque|risk[- ]reducing|for risk reduction|prophylactic|bilaterales?|bilat|bilateral|(?:sub)?totales?|partielles?|completes?|elargies?|(?:non )?conservatrices?|carcinologiques?|radicales?|simples?|droite?s?|gauches?|dte?|gche|left|right|d|g|(?:des|aux) (?:deux|2) (?:cotes|seins)|du sein(?= (?:droit|gauche|d|g)\\b))(?![a-z0-9\'-]))*';
    var OPERATION = new RegExp('\\b' + OP_BEFORE + '(mastectom(?:ies|ie|y)|(?:bi-?)?annexectomies?|salpingo[- ]?(?:ovariectomies?|oophorectom(?:y|ies))|ovariectomies?|oophorectom(?:y|ies)|salpingectom(?:ies|ie|y)|hysterectom(?:ies|ie|y)|(?:hemi-?|(?:colo-?)?procto-?|pan)?colectom(?:ies|ie|y)|colo-?proctectom(?:ies|ie|y)|(?:mast|annex|ovari|salping|hyster|(?:hemi-?)?col)ectomisee?s?|(?:rr)?bso|rrso|tah(?=[ /+-]*bso)'     // "mastectomisée à 45 ans"
        + '|ablation (?:prophylactique |preventive )?(?:des (?:deux |2 )?(?:ovaires?(?: et (?:des )?(?:deux |2 )?trompes)?|trompes(?: et (?:des )?(?:deux |2 )?ovaires)?|seins)|(?:du|d un) (?:sein|colon)|(?:de l|d un) (?:uterus|ovaire)))' + OP_AFTER + '(?![a-z0-9])', 'g');
    var OP_TYPES = [[/\bmastectom|ablation .*\bseins?\b/, 'mastectomy'], [/annexectom|salpingo|bso|rrso|ablation .*(?:ovaires?.*trompes|trompes.*ovaires?)/, 'salpingo_oophorectomy'], [/ovariectom|oophorectom|ablation .*ovaire/, 'oophorectomy'],
                    [/salpingectom|ablation .*trompe/, 'salpingectomy'], [/hysterectom|^tah|ablation .*uterus/, 'hysterectomy'], [/colectom|proctectom|ablation .*colon/, 'colectomy']];
    // not done, or not yet: "souhaite une mastectomie", "a refusé", "declined"; "est prévue à 45 ans"
    var OP_NOT_DONE = /(?:^|[\s,(])((?:souhait\w*|envisag\w*|demand\w*|refus\w*|reflechi\w*|hesit\w*|discut\w*|discussion|propos\w*|programm\w*|prevue?s?|prevoi\w*|planifi\w*|indications?|en attente|candidate?s?|recommand\w*|a discuter|discuss\w*|consider\w*|declin\w*|wants?|wish\w*|would like|offered|planned|planning|scheduled|recommended|awaiting|refer\w* for|opted for)\s(?:[^,;:()]{0,30}\s)?)$/;
    var OP_NOT_DONE_AFTER = /^\s*,?\s*\(?\s*(?:(?:est|etait|sera|is|was|has been|a ete|en cours d)\s+)*(?:prevue?s?|programmee?s?|envisagee?s?|refusee?s?|discutee?s?|proposee?s?|recommandee?s?|souhaitee?s?|a discuter|a prevoir|a programmer|planned|scheduled|declined|discussed|offered|recommended|considered|refused)\b(?!\s*(?:et|puis|and|,)\s+(?:realis|effectu|fait|perform|done))/;
    // the return or the spread of a cancer, with its age or date (D82)
    var RELAPSE = /\b(?:(?:(?:liver|bone|lung|brain|distant|local|metastatic) )?(?:recurrences?|metastas[ei]s)|recidives?|rechutes?|(?:a|avait|ayant) (?:recidive|rechute)|recurred|relapsed?|progression|evolution metastatique)(?:\s+(?:du sein|du cancer|(?!(?:an?|at|vers|depuis|en|in|et|and|ou|or|des?|du|chez|avec|with|puis|pour|for|mais|but|non|not|pas|sans|s[ao]n?|la|le|est|etait|was|is|her|his|aged?|agee?|decede\w*|dcd|morte?|died|dead|deceased|ans|years?)\b)[a-z][a-z-]*)){0,3}(?![a-z0-9-])/g;
    var RELAPSE_WHEN = /^(?:\s*,?\s*\(?\s*(?:a|at|vers|around)\s+(?:l age de\s+|age\s+|the age of\s+)?\d{1,3}(?:\s*(?:ans?|years?)\b|(?=\s*(?:$|[,;.)]|(?:and|but|then|et|puis)\b)))|\s*\(?\s*\d{1,3}\s*(?:ans?|years?)\b|\s*,?\s*\(?\s*(?:en|in)\s+(?:[a-z]{3,9}\s+)?(?:19|20)\d\d\b)/;
    // a sentence that opens with the death, without saying whose (D84)
    var GONE_FIRST = /^[\s,:(–-]*(?:(?:est|etait|serait|is|was|has|puis|et|and|then)\s+)*(decedee?s?|dcd|dc|morte?s?|deces|died|deceased|dead|passed away)\b(?!-)/;
    var DIED_OF = /\b(?:decedee?s?|dcd|morte?s?|deces|died|deceased|death)\b[^,;.]{0,30}$/;
    var CANCER_REASON = /\b(?:cancers?|k|carcinom\w*|adenocarcinom\w*|tumeurs?|tumou?rs?|neo\w*|melanom\w*)\b/;

    // The tumour of a cancer: "perte d'expression de MLH1 et PMS2", "MSH2 et MSH6 conservées", "MSI", "BRAF V600E absente",
    // "méthylation du promoteur de MLH1". -> [{k, v, start, end}], k and v as in js/oncology.js
    var PROTEIN = '(?:mlh1|msh2|msh6|pms2)', PROTEINS = PROTEIN + '(?:\\s*(?:,|\\/|\\+(?=\\s*[mp])|-(?=\\s*[mp])|&|\\b(?:et|and|ni|nor|or|ou)\\b)+\\s*(?:(?:de|des|d|of)\\s+)?' + PROTEIN + ')*';
    var KEPT = '(?:conserve\\w*|preserve\\w*|maintenue?s?|retained|intact|preserved)', NORMAL = '(?:' + KEPT + '|normale?s?|normaux|present\\w*|positi\\w*)', GONE = '(?:perdue?s?|eteinte?s?|abolie?s?|lost)';
    var TO_COME = /\b(?:recherche|analyse|etude|test|testing|statut|status|dosage|en attente|awaiting|pending|for|si|if)\s*(?:de |d |du |des |of |for |la |l |une |the |mutations? |variations? |variants? )*$/, NOT_YET = /^[^.;,]{0,25}?\b(?:en cours|en attente|a faire|a realiser|a venir|non (?:faite?|realisee?|interpretable|contributi\w*)|pending|not (?:done|tested|performed|yet)|awaited|unknown|inconnue?)\b/;
    function tumourFacts(s) {
        var out = [], m;
        if (!/mlh1|msh2|msh6|pms2|\bmsi|\bmss\b|microsat|mmr|mismatch|braf|reparation de l adn/.test(s)) return out;
        var lab = /\b(?:ihc|immunohisto\w*|immunomarquages?|immunostain\w*|[pd]?mmr|marquages?|staining|immunochemistry)\b/.test(s);
        function add(k, v, i, j) {
            if (out.some(function (x) { return i < x.end && j > x.start && !(x.start === i && x.end === j); })) return;
            if (!out.some(function (x) { return x.start === i && x.end === j && x.k === k; })) out.push({ k: k, v: v, start: i, end: j });
        }
        function each(source, fn) { var re = new RegExp(source, 'g'); while ((m = re.exec(s)) !== null) if (fn(m, s.slice(Math.max(0, m.index - 70), m.index), s.slice(m.index + m[0].length)) === false) re.lastIndex = m.index + 1; }
        function proteins(list, v, i, j) { (list || 'mlh1 msh2 msh6 pms2').match(new RegExp(PROTEIN, 'g')).forEach(function (p) { add(p, v, i, j); }); }
        // what follows says no: "n'a pas été retrouvée" ('no'), or that nobody knows: "n'a pas été recherchée" ('?')
        var then = function (after) {
            if (NOT_YET.test(after) || /^\s*(?:(?:n|ne)\s+)?(?:(?:a|est|ont|etait|has|had|was|were|could)\s+)?(?:pas|jamais|not|non|never)\s+(?:encore |ete |been |be |yet )*(?:recherch\w*|realis\w*|test\w*|fait\w*|disponible|etudie\w*|analys\w*|determin\w*|perform\w*|done|availab\w*|assess\w*|interpret\w*|contributi\w*)/.test(after)) return '?';
            return /^\s*(?:(?:n|ne)\s+)?(?:(?:a|est|ont|etait|has|had|was|were)\s+)?(?:pas|not|non)\s+(?:ete |been )?(?:retrouv\w*|detect\w*|identif\w*|mis\w* en evidence|observ\w*|present\w*|found|seen|mute\w*|mutat\w*|objectiv\w*)/.test(after) ? 'no' : '';
        };
        // "Il n'a pas été retrouvé de perte d'expression", "sans argument en faveur d'une instabilité"
        var no = function (before) { return NEGATION.test(before) || /\b(?:pas|aucune?|sans|ni|jamais|absence|no|not|without|never)(?:\s+(?:ete|eu|de|d|du|des|la|l|une?|mise?|en|evidence|retrouve\w*|observe\w*|note\w*|identifie\w*|detecte\w*|objective\w*|montre\w*|constate\w*|arguments?|signes?|pour|faveur|been|found|seen|show\w*|reveal\w*|detect\w*|demonstrate\w*|identif\w*|any|of|for|the|a|an|significant))*\s*$/.test(before); };
        // "perte d'expression de MLH1 et PMS2", "loss of nuclear staining for MSH6"; "pas de perte d'expression des protéines MMR"
        var SAID = '(?:(?!\\b(?:' + KEPT + '|mutations?|variants?|variations?|heterozygotie|heterozygosity|fonctions?|function)\\b|' + PROTEIN + ')[^.;:])';
        each('\\b(?:perte|extinction|abolition|disparition|loss|(?:absence|defaut|absent|lack)(?= (?:isolee? |totale? |complete? |nucleaire |nuclear )*(?:de |d |of )?(?:nuclear )?(?:l )?(?:expression|marquage|immunomarquage|staining)))\\b(' + SAID + '{0,90}?)\\b(' + PROTEINS + ')\\b', function (x, before, after) {
            if (x[1].trim() && !/^\s*(?:isolee?|totale?|complete|partielle|focale|nucleaire|nuclear|conjointe|combinee|combined|simultanee|isolated)?\s*(?:d|de|des|du|of|in|for|expression|marquage|staining|nucleaire|nuclear)\b/.test(x[1] + ' ')) return false;
            var later = then(after);
            if (later !== '?') proteins(x[2], no(before) || later ? 'kept' : 'lost', x.index, x.index + x[0].length);
        });
        each('\\b(?:perte|extinction|loss)\\b' + SAID + '{0,40}?\\b(?:proteines? (?:du systeme )?(?:mmr|de reparation(?: de l adn)?)|mmr(?: proteins?)?|mismatch repair(?: proteins?)?)\\b(?!' + SAID + '{0,60}?\\b' + PROTEIN + ')', function (x, before) {
            if (no(before)) proteins(null, 'kept', x.index, x.index + x[0].length);
        });
        // "IHC MMR : pas de perte d'expression"
        if (lab && /mmr|mismatch|reparation de l adn/.test(s) && !new RegExp(PROTEIN).test(s) && !out.length) each('\\b(?:(?:perte|extinction) (?:d expression|de marquage|d immunomarquage)|loss of (?:nuclear )?(?:expression|staining))\\b', function (x, before) { if (no(before)) proteins(null, 'kept', x.index, x.index + x[0].length); });
        // the four of them: "expression conservée des quatre protéines MMR", "all four MMR proteins were retained", "pMMR", "IHC MMR normale"
        each('\\b(?:expression |marquage )?(?:normale?|' + KEPT + ')(?: expression| staining)?(?: (?:de|des|of|for|l ensemble|toutes?|les|all|the|quatre|four|4))* (?:proteines? (?:du systeme )?(?:mmr|de reparation(?: de l adn)?)|(?:mmr|mismatch repair) proteins?)\\b'
            + '|\\b(?:(?:expression (?:des |de ))?(?:toutes )?(?:les )?(?:quatre |4 )?proteines? (?:du systeme )?(?:mmr|de reparation(?: de l adn)?)|(?:all )?(?:four |4 )?(?:mmr|mismatch repair) proteins?)(?: (?:sont|est|etaient|were|was|are|is|all|toutes|tous|the))* ?[:=]? ?' + NORMAL + '\\b'
            + '|\\bpmmr\\b|\\bmmr[ -]*(?:(?:est|is|was|:)\\s*)?(?:conserve\\w*|preserve\\w*|proficient|stable|intact|normale?|retained)\\b|\\bmismatch repair[ -]proficient\\b|\\bihc(?: (?:des |du )?(?:proteines? |systeme )?mmr)?(?: est| :)? (?:normale|conservee|sans anomalie)\\b', function (x, before) {
            if (/^ihc (?:est |: )?(?:normale|conservee|sans anomalie)/.test(x[0]) && !/mmr|mlh1|msh2/.test(s)) return;
            if (!no(before)) proteins(null, 'kept', x.index, x.index + x[0].length);
        });
        // "expression conservée de MSH2 et MSH6", "intact MSH2 and MSH6"; "MSH2 et MSH6 conservées", "MLH1 +, PMS2 +, MSH2 -"
        each('\\b(?:expression |marquage )?' + (lab ? NORMAL : KEPT) + '(?: (?:nuclear )?(?:expression|staining|marquage))?(?: (?:de|des|of|for|pour|proteines?|the|les))* (' + PROTEINS + ')\\b', function (x, before) { proteins(x[1], no(before) ? 'lost' : 'kept', x.index, x.index + x[0].length); });
        each('\\b(' + PROTEINS + ')\\b\\s*[:=(]?\\s*(?:(?:etant|sont|est|etaient|were|was|are|is|being|toutes|tous|both|deux|les|,)\\s+)*(?:(' + (lab ? NORMAL : KEPT) + ')\\b|(' + GONE + (lab ? '|absente?s?|negati\\w*' : '') + ')\\b' + (lab ? '|(\\+)|(-)(?![a-z0-9])' : '') + ')', function (x, before) {
            // "MLH1 +": a protein when the laboratory is named just before, or with the other signs of the list; else the gene
            if ((x[4] || x[5]) && !/\b(?:ihc|immuno\w*|[pd]?mmr|marquages?|staining)\b/.test(before) && !out.some(function (y) { return x.index - y.end >= 0 && x.index - y.end < 5; })) return;
            proteins(x[1], x[2] || x[4] ? 'kept' : 'lost', x.index, x.index + x[0].length);
        });
        // the microsatellites
        each('\\b(?:(?:phenotype|statut|status|profil|tumeurs?|tumou?rs?)(?: (?:est|etait|was|is|de type|avec|with|:))* )?(?:(msi(?:[- ]?h(?:igh)?\\b|\\s?\\+)?|instabilite (?:des |de )?(?:micro-?satellit\\w+)|micro-?satellit\\w+ (?:instables?|instability|unstable)|microsatellite[- ]unstable)|(mss|(?:stabilite (?:des |de )?)micro-?satellit\\w+|micro-?satellit\\w+[ -](?:stables?|stability)))(?![a-z0-9]|[- ]?l(?:ow)?\\b)', function (x, before, after) {
            var later = then(after);
            if (TO_COME.test(before) || later === '?' || /^\s*(?:pcr|testing|test|analys\w*|status|statut)\b/.test(after)) return;
            var i = x.index, end = i + x[0].length;
            if (/^\s*(?:du|de la|de l|d|of the)\s/.test(after)) i += x[0].length - (x[1] || x[2]).length;          // "une tumeur MSI du côlon": the cancer is still to read
            var said = !!x[1];
            if (no(before) || later === 'no' || /\bnon[- ]$/.test(before) || (said && /^\s*(?:est |is |was |: ?)?(?:absente?|non (?:retrouvee?|detectee?)|not detected|negative)\b/.test(after))) { if (!said) return; said = false; }
            add('msi', said ? 'MSI' : 'MSS', i, end);
        });
        // BRAF V600E: present only when V600E is said (another variation of BRAF is not this one)
        each('\\b(?:(?:mutations?|variations?|variants?)\\s+(?:(?:somatiques?|de|du|gene|in)\\s+)*)?(?:p\\.?\\s?)?braf\\b\\s*\\(?(?:p\\.?\\s?)?(v\\s?600\\s?e?)?\\)?(?:\\s+(?:mutations?|variants?))?', function (x, before, after) {
            var later = then(after), given = /(?:\b(?:avec|et|presence (?:de|d)|with|and|presence of|portant|harbou?ring|a|une|la|the)\s|[,:;(+]\s?|^\s*)(?:l |la |une? |the |a )?$/.test(before);
            if (later === '?') return;
            var off = after.match(/^\s*(?:[:=]\s*)?(?:(?:est|etait|was|is)\s+)*(?:absente?s?|negati\w*|sauvages?|wild[- ]?type|wt\b|non (?:mutee?|retrouvee?|detectee?|identifiee?)|not (?:detected|found|mutated|identified|present)|-(?![a-z0-9]))/);
            var on = x[1] && after.match(/^\s*(?:[:=]\s*)?(?:(?:est|etait|was|is)\s+)*(?:presente?s?|positi\w*|mutee?|mutated|retrouvee?|detectee?|identifiee?|detected|found|\+)/), end = x.index + x[0].length;
            if (off) add('braf', 'N', x.index, end + off[0].length);
            else if (no(before) || later) add('braf', 'N', x.index, end);
            else if (on) add('braf', 'P', x.index, end + on[0].length);
            else if (x[1] && /\b(?:mutation|variant|variation)/.test(x[0]) && given && !TO_COME.test(before)) add('braf', 'P', x.index, end);
        });
        each('\\b(?:hyper-?)?methyl(?:ation|ee?|ated)(?: (?:du|de|of|the|promoteur|promoter|region|la|promotrice|gene|somatique))*(?: mlh1)\\b|\\bmlh1 (?:promoter |promoteur )?(?:hyper-?)?methyl(?:ation|ated|ee?)\\b|\\bpromoteur (?:de |du gene )?mlh1 (?:non )?(?:hyper-?)?methyle\\b', function (x, before, after) {
            var later = then(after), given = /(?:\b(?:avec|et|presence (?:de|d)|with|and|presence of|portant)\s|[,:;(+]\s?|^\s*)(?:l |la |une? |the |a |an )?$/.test(before);
            if (later === '?') return;
            var off = after.match(/^\s*(?:[:=]\s*)?(?:(?:est|etait|was|is)\s+)*(?:absente?|negative|non (?:retrouvee?|detectee?)|not (?:detected|found|present|identified))\b/), on = after.match(/^\s*(?:[:=]\s*)?(?:(?:est|etait|was|is)\s+)*(?:presente?|positive|retrouvee?|detectee?|detected|found)\b/), end = x.index + x[0].length;
            if (off || later || no(before) || /\bnon /.test(x[0])) add('methylation', 'N', x.index, end + (off ? off[0].length : 0));
            else if (on || (given && !TO_COME.test(before)) || /methyl(?:ated|ee?)\b/.test(x[0])) add('methylation', 'P', x.index, end + (on ? on[0].length : 0));
        });
        // "dMMR", "MMR déficient", "déficience du système MMR", "mismatch repair deficient": no protein named, a word for the comment
        each('\\b(?:(?:phenotype|statut|status|profil|tumeurs?|tumou?rs?)(?: (?:est|etait|was|is|de type|avec|with|:))* )?(?:d-?mmr\\b|(?:mmr|mismatch[ -]repair)[ -]*(?:(?:est|was|is) )?defici(?:ente?|t|ency)\\b|defici(?:ence|t) (?:du systeme |de (?:la )?|en |des (?:proteines|genes) )?(?:mmr|reparation des mesappariements)\\b|(?:deficient|defective) (?:mmr|mismatch repair)\\b)(?:\\s*\\(\\s*(?:d-?mmr|mmr)\\s*\\))?', function (x, before, after) {
            var later = then(after);
            if (no(before) || later || TO_COME.test(before) || /\bconstitutional\s$/.test(before) || /^\s*(?:constitutionnel|syndrome|testing|test|status|statut)/.test(after)) return;
            add('mmr', 'deficient', x.index, x.index + x[0].length);
        });
        return out.sort(function (x, y) { return x.start - y.start; });
    }
    // "une trentaine de polypes adénomateux coliques", "12 polypes dont 3 festonnés", "~50 polyps", ">100 colonic adenomas": as written
    var POLYP_KIND = '(?:petits?|gros|small|large|tiny|adenomat\\w+|hyperplasi\\w+|hamartomat\\w+|festonnes?|serrated|sessiles?|juveniles?|tubul\\w+|coliques?|colorecta\\w+|rectaux|rectal|duodena\\w+|gastriques?|gastric|colonic|colon|bowel|intestina\\w+)';
    var POLYPS = new RegExp('(?:(?:[<>~≈]|\\b(?:plus de|moins de|environ|pres de|au moins|a peu pres|more than|over|about|around|approximately|at least|nearly|fewer than|less than))\\s*)?(?:\\b(?:une?\\s+(?:dizaine|douzaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine|soixantaine|centaine)|(?:(?:des|plusieurs)\\s+)?(?:dizaines|centaines|milliers)|(?:dozens|hundreds|thousands)|\\d{1,4}(?:\\s?(?:\\/|-|a|ou)\\s?\\d{1,4})?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|innombrables|multiples?|nombreux|numerous|many|plusieurs|several)|\\d{1,4})\\s+(?:(?:de|d|of)\\s+)?(?:' + POLYP_KIND + '\\s+)*(polypes?|polyps?|adenomes?|adenomas?)(?![a-z])(?:(?:\\s*,\\s*|\\s+(?:et |and )?)' + POLYP_KIND + '(?![a-z]))*(?:\\s+(?:dont|including)\\s+\\d{1,3}(?:\\s+' + POLYP_KIND + '(?![a-z]))+)?', 'g');

    var EN_CARRIER = /\b(?:(?:obligate|known|confirmed|premutation|mutation|full mutation|translocation|sma|cf|dmd|fmr1|smn1|cftr|h(?:a)?emophilia|thalass?emia|sickle cell)\s+)+carrier\b(?!\s+(?:screening|testing|status|risk))|\bcarrier\b(?=\s*(?:$|[,;.)]|(?:and|but)\b))/g;

    function ageAfter(text, from) {
        var m = text.slice(from).match(AGE_AFTER);
        if (!m || !(m[1] || m[2] || m[4])) return null;
        if (!m[4] && /^\s*(?:sa|sem|semaines?|weeks?|wks?|mois|months?|jours?|days?)\b/.test(text.slice(from + m[0].length))) return null;   // "at 21 weeks"
        if (!m[4] && /^\s*(?:%|(?:cag|cgg|ctg|gaa|ggggcc)\b)/.test(text.slice(from + m[0].length))) return null;   // "(15 %)": a proportion; "(85 CGG)": repeats
        var n = wordAge(m[3]);
        if (!/^\d/.test(m[3]) && !m[4]) return null;                  // "à quarante-cinq": only with "ans"
        return n > 0 && n < 120 ? { age: n, end: from + m[0].length } : null;
    }

    function organOf(phrase) {
        for (var i = 0; i < ORGANS.length; i++) if (ORGANS[i].re.test(phrase)) return { id: ORGANS[i].id };
        return null;
    }

    // Where each thing was read, for the preview ("age 45": which words?). Every rule of attributes() puts the words it
    // has read in `used`, in the same step as it writes what they say: what has changed at that moment comes from them.
    // A new rule has nothing more to do. Places that do not hold the number they give are put right by settleSources().
    var TRACKED = ['onlyChild', 'deceased', 'deathAge', 'deathYear', 'age', 'yob', 'dbirth', 'adopted', 'miscarriages', 'sameDisease'], LOSSES = ['terminations', 'stillbirths', 'pregnancies'], TRACKED_LISTS = ['genes', 'analyses', 'notes'];
    function track(view, a, used) {
        var was = {}, words = [], places = {};
        function changes() {
            var out = [];
            TRACKED.forEach(function (k) { if (a[k] !== was[k]) { if (a[k] != null && a[k] !== false) out.push(k); was[k] = a[k]; } });
            LOSSES.forEach(function (k) { var n = (a[k] || []).length; for (var i = was[k] || 0; i < n; i++) out.push(k + i); was[k] = n; });
            TRACKED_LISTS.forEach(function (k) { (a[k] || []).forEach(function (x) { if (words.indexOf(x) < 0) { words.push(x); out.push('=' + x); } }); });
            return out;
        }
        function note(ranges) { changes().forEach(function (k) { places[k] = ranges.slice(); }); }
        changes();
        used.push = function () {
            Array.prototype.push.apply(this, arguments);
            note(Array.prototype.slice.call(arguments));
            return this.length;
        };
        return { mark: function (k, i, j) { changes(); places[k] = [[i, j]]; }, end: function () {      // the places, in the original text
            if (used.length) note([used[used.length - 1]]);
            var src = { where: view.sourceRanges() };
            Object.keys(places).forEach(function (k) { src[k] = [].concat.apply([], places[k].map(function (q) { return view.placesOf(q[0], q[1]); })); });
            LOSSES.forEach(function (k) { (a[k] || []).forEach(function (x, i) { if (src[k + i]) x.src = src[k + i]; delete src[k + i]; }); });
            return src;
        } };
    }

    // Diseases, death and age in a piece of text about one person (or a group).
    // afterKin: the text starts right after a relative ("Mother (71, alive)", "Dad 31")
    // lead: the length of the words before "chez" ("maladie de Raynaud chez sa mère"), a disease even when it is not in the lists
    function attributes(view, afterKin, lead, own) {
        var english = view.norm.english, s = view.text, used = [], a = { diseases: [], deceased: false, deathAge: null, age: null, yob: null }, sources = track(view, a, used);
        function free(i, j) { return !used.some(function (u) { return i < u[1] && j > u[0]; }); }
        function phraseEnd(from) {
            var rest = s.slice(from), m = rest.match(BOUNDARY), blank = rest.search(/\s*\u00a0(?!\s*(?:du|de la|de l|d|of the)\s)/);       // up to a result of the tumour, taken out
            return from + Math.min(m ? m.index : rest.length, blank < 0 ? rest.length : blank);
        }
        function addDisease(start, end, organ) {
            var n = a.diseases.length, stop = readDisease(start, end, organ);
            a.diseases.slice(n).forEach(function (d) { d.src = view.placesOf(d.from != null ? d.from : start, Math.max(end, stop || end)); delete d.from; });
            return stop;
        }
        function readDisease(start, end, organ) {
            if (!free(start, end)) return null;
            // reserved: "does not have breast cancer" is not a "cancer" either
            if (NEGATION.test(s.slice(Math.max(0, start - 15), start)) || NO_HISTORY.test(s.slice(Math.max(0, start - 60), start)) || (english && (NO_EVIDENCE.test(s.slice(Math.max(0, start - 80), start)) || /^\s*(?::|-|was|is)?\s*(?:absent|excluded|ruled out|negative)\b/.test(s.slice(end))))) { if (/^(?:[a-z]+ )(?:cancer|carcinoma|tumou?r|ca)s?$/.test(s.slice(start, end))) used.push([start, end]); return null; }
            if (english && (EN_ASKED_AFTER.test(s.slice(end)) || /\b(?:risks?|eval|evaluation|assessment|screening|testing|counsell?ing|clinic|predisposition|surveillance)\s*$/.test(s.slice(start, end)) || EN_ASKED_BEFORE.test(s.slice(Math.max(0, start - 60), start)))) { used.push([start, end]); return null; }
            // "recherche de prédisposition génétique au cancer du sein": the reason of the consultation, not a disease
            // "Indemne de tout cancer", "indemne de toute pathologie cancéreuse"
            if (!english && /(?<!\bnon |\bpas )\bindemnes? (?:de|d)\b[^,;:\d]{0,30}$/.test(s.slice(Math.max(0, start - 45), start))) { used.push([start, end]); return null; }
            if (organ && /\b(?:predisposition|risque|depistage|prevention)\w*(?:\s+(?:genetique|hereditaire|familial)\w*)?\s+(?:au|aux|a|de|du|d|des|a un|a une)\s*$/.test(s.slice(Math.max(0, start - 45), start))) { used.push([start, end]); return null; }
            var d = { label: view.original(start, end), cancer: organ ? organ.id : null, age: null, at: start };
            if (!d.label) return null;
            // "vue dans le contexte d'un cancer du sein": the reason of the consultation, told again with its date below (merge)
            if (!english && organ && organ.id && /\b(?:contexte|cadre|motif|pour|suite a|en raison|devant)\s+(?:(?:de|d|du|une?|son|sa|l)\s+)*$/.test(s.slice(Math.max(0, start - 40), start))) d.reason = true;
            // "Suspicion de lupus non confirmée", "lupus infirmé": listed when said of the index case (D31, D95)
            if (!english && (/\bsuspicions? (?:de |d |du |des )(?:(?:la|le|l|une?) )?$/.test(s.slice(Math.max(0, start - 25), start)) || /^\s*,?\s*\(?\s*(?:(?:finalement|non|pas)\s+)*(?:(?<=non\s+|pas\s+)(?:confirmee?s?|retenue?s?)|infirmee?s?|ecartee?s?|eliminee?s?|suspectee?s?)(?![a-z])/.test(s.slice(end)))) d.doubted = true;
            // "Syndrome de Williams." at the start of a sentence: one with "syndrome de Williams" in the legend
            if (!english && new RegExp('^' + ALONE + '\\b').test(s.slice(start, end))) d.label = d.label.replace(/^[A-Z](?=[a-zà-ÿ])/, function (c) { return c.toLowerCase(); });
            used.push([start, end]);
            // "K sein D 47 ans, K sein G 60 ans": the side, then the age
            var letter = !english && SIDED.test(s.slice(start, end) + ' ') && s.slice(end).match(/^\s*\(?(?:d|g|dt|dte|gche)\)?(?=\s*,?\s*(?:(?:a|en|vers|puis|et)\s+)?\d)/);
            if (letter) { used.push([end, end + letter[0].length]); end += letter[0].length; }
            // D30: "just diagnosed with prostate cancer", "newly diagnosed …": at the age of today
            if (english && /\b(?:just|newly|recently|now) (?:been )?diagnosed(?: with| as)?\s+(?:an? )?(?:[a-z-]+ ){0,3}$/.test(s.slice(Math.max(0, start - 60), start))) d.recent = true;
            // "deux mélanomes, le premier en 2016 à 56 ans et le second en 2022": one disease each
            //   "3 fois néo du sein", "a eu 2 fois un cancer du sein": as many
            var count = s.slice(Math.max(0, start - 18), start).match(/(?:^|\s)(\d|deux|trois|quatre|two|three|four)\s+(?:(?:fois|times)\s+(?:(?:une?|le|la|a)\s+)?)?$/);
            var n = count ? toNumber(count[1]) : 1;
            // "un cancer du sein à 60 et 85 ans": as many as there are ages
            var ages = s.slice(end).match(/^\s*,?\s*\(?\s*(?:(?:a|at|aux)\s+)?(?:l age de\s+|ages? de\s+)?(\d{1,3})\s*(?:(?:ans|a)\s*)?(?:,|et|and|(?:,\s*)?(?:et\s+|and\s+)?(?:puis|then))\s*(?:(?:de nouveau|a nouveau|again)\s+)?(?:(?:a|at)\s+)?(\d{1,3})\s*(?:ans|a|years?)\b/);
            if (ages && !(+ages[1] < +ages[2])) ages = null;
            if (d.cancer === 'polyps') n = 1;                 // "2 polypes": one line of the table, their number apart
            if (n === 1 && ages) n = 2;
            // "breast cancer, at 45, 51 and 60"
            var enAges = english && n === 1 && s.slice(end).match(/^\s*,?\s*\(?\s*(?:at|aged)\s+((?:\d{1,3}\s*(?:,|and)\s*(?:and\s+)?)+\d{1,3})\b(?=\s*(?:$|[,;.)]|years?\b|respectively\b|and\b))/);
            if (enAges) n = enAges[1].match(/\d{1,3}/g).length;
            // "Sa mère et sa sœur ont eu un cancer du sein, respectivement à 45 et 38 ans", "ses deux sœurs … à 45 et 38 ans": one each
            var frAges = !english && n === 1 && /\b(?:ont|avaient)\b/.test(s.slice(0, start)) && s.slice(end).match(/^(\s*,?\s*\(?\s*(?:respectivement\s+)?)(?:a|aux ages de)\s+((?:\d{1,3}\s*(?:ans\s*)?(?:,|et)\s*(?:a\s+)?)+\d{1,3})\s*ans\b/);
            if (frAges) { n = frAges[2].match(/\d{1,3}/g).length; end += frAges[1].length; }
            if (n > 1 && n < 6) {
                var many = occurrences(end, n);
                many.items.forEach(function (it) {
                    a.diseases.push({ label: d.label, cancer: d.cancer, age: it.age, year: it.year, at: start });
                });
                return many.end;
            }
            // "maladie de Steinert (120 CTG) diagnostiquée à 30 ans": the age said after the repeats
            var repeats = !english && s.slice(end).match(/^\s*\(\s*\d{1,4}\s*(?:cag|cgg|ctg|gaa)\b[^()]*\)(?=\s*,?\s*(?:diagnostiquee?|decouverte?|connue|depuis|a|vers)\s)/);
            if (repeats && ageAfter(s, end + repeats[0].length)) end += repeats[0].length;
            var age = ageAfter(s, end);
            // "frère diabétique, 34 ans": his age today
            if (age && !english && /^(?:diabetique|asthmatique|epileptique|hypertendue?|obese|migraineu|parkinsonien|hemophile|schizophrene|coronarien|sourde?|autisme|tsa|tdah|troubles? du spectre|(?:syndrome (?:de l |du )?)?x[- ]fragile)/.test(s.slice(start, end)) && /^\s*,\s*\d/.test(s.slice(end))) age = null;
            if (age && /^\s*(?:\(\s*(?:19|20)\d\d\s*\))?\s*:/.test(s.slice(age.end)) && !(/^\s*[a(\d]/.test(s.slice(end)) || facts.some(function (x) { return x.start > age.end && /^[\s:]*(?:ihc|immunohisto\w*|tumeur|tumou?r|avec|une|with|[\s:])*$/.test(s.slice(age.end, x.start)); }))) age = null;   // "…, à 52 ans (1991) : sigmoïdectomie"; not "cancer du côlon à 45 ans : perte de MSH2"
            // "Mère <tab> Cancer du sein <tab> 46" (a table copied from the patient record), "Mère : cancer du sein 46":
            // a number alone at the end of the line, right after the disease
            var lastNum = !age && s.slice(end).match(/^\s*(\d{1,3})\s*$/);
            if (english && !age && !lastNum) lastNum = s.slice(end).match(/^\s+(\d{2})(?=\s*[,;])/) || null;       // "ovarian ca 60, alive 71"
            if (lastNum && +lastNum[1] > 0 && +lastNum[1] < 110) age = { age: +lastNum[1], end: /^\s*\d{1,3}\s*$/.test(s.slice(end)) ? s.length : end + lastNum[0].length };
            // "goitre opéré à 45 ans": as the date of the operation of a cancer (D25)
            var operated = !english && !age && s.slice(end).match(/^\s+(?:operee?s?|traitee?s?)\s+(?:a|vers)\s+(?:l age de\s+)?(\d{1,3})\s*ans\b/);
            if (operated) age = { age: +operated[1], end: end + operated[0].length };
            // "Cousine à 50 ans néo sein", "Mère, à 50 ans, cancer du sein": the age said just before
            var ahead = !age && !dateAfter(s.slice(end)) && s.slice(0, start).match(/(?:^|[\s,:(])(?<!\by )(?:a|vers|at)\s+(?:l age de\s+)?(\d{1,3})\s*(?:ans|years?)\s*[,:]?\s*(?:(?:un|une|d un|a)\s+)?$/);
            // "Sa mère a 80 ans, HTA": the verb, her age today; "Mère, à 50 ans, cancer du sein": at 50. A text without accents: as before
            if (ahead && !english && ahead.index === 0 && /^\s*a\s+\d/.test(ahead[0]) && /[,:]\s*(?:(?:un|une|d un)\s+)?$/.test(ahead[0]) && /^a$/i.test(view.original(ahead[0].indexOf('a'), ahead[0].indexOf('a') + 1)) && ACCENTS.test(view.norm.src)) ahead = null;
            // "goitre opéré à 45 ans, maladie de Raynaud": 45 is the age of what comes before the comma
            if (ahead && !english && /[,:]\s*(?:(?:un|une|d un)\s+)?$/.test(ahead[0]) && /[a-z]/.test(s.slice(0, ahead.index).split(/[,;:()]/).pop().replace(/\b(?:germaine?|paternel(?:le)?|maternel(?:le)?|pat|mat|ainee?|cadet(?:te)?)\b/g, ''))) ahead = null;
            if (ahead && +ahead[1] > 0 && +ahead[1] < 110 && free(ahead.index, start)) { d.age = +ahead[1]; d.from = ahead.index + ahead[0].search(/[a-z0-9]/); used.push([ahead.index, start]); }
            if (age) { d.age = age.age; used.push([end, age.end]); end = age.end; }
            else if (d.age == null) {
                // "cancer du sein en 2010": the year, turned into an age with the year of birth
                var y = dateAfter(s.slice(end));
                if (y) {
                    d.year = y.year; if (y.month) { d.month = y.month; d.day = y.day; }
                    used.push([end, end + y.length]); end += y.length;
                    var age2 = ageAfter(s, end);
                    if (age2) { d.age = age2.age; used.push([end, age2.end]); end = age2.end; }
                }
            }
            // "maladie de Huntington, début des symptômes à 45 ans", "premiers signes vers 45 ans"
            var onset = !english && d.age == null && !d.year && s.slice(end).match(ONSET);
            if (onset) { d.age = +onset[1]; used.push([end, end + onset[0].length]); end += onset[0].length; }
            // "un cancer du sein il y a 10 ans", "10 years ago": from the age of today
            var ago = d.age == null && !d.year && (s.slice(end).match(/^\s*,?\s*\(?\s*il y a\s+(?:environ\s+)?(\d{1,2})\s*ans\b/) || (english && s.slice(end).match(/^\s*,?\s*\(?\s*(?:about\s+)?(\d{1,2}) years ago\b/)));
            if (ago) { d.ago = +ago[1]; used.push([end, end + ago[0].length]); end += ago[0].length; }
            // "diagnostic d'un cancer du sein peu de temps avant son décès vers 72 ans": the age at death (D23)
            if (d.age == null && !d.year && /^\s*,?\s*(?:(?:peu (?:de temps )?|juste )avant (?:son |sa |le |la )?(?:deces|mort)|shortly before (?:his |her )?death)\b/.test(s.slice(end))) { d.cause = true; d.beforeDeath = true; }
            // "cancer bilatéral du sein droit (tumorectomie) en 2007 et gauche en 2021": a year for each side
            var sides = d.cancer === 'breast' && d.age == null && /bilateral/.test(s.slice(start, end)) && s.slice(end).match(/^([^.;]{0,40}?)\ben ((?:19|20)\d\d)((?:\s*,)?\s+(?:et|puis|and)\s+(?:a |du cote |le |sein )*(?:gauche|droite?|left|right)\s+)en ((?:19|20)\d\d)\b/);
            if (sides) {
                var y1 = end + sides[1].length, y2 = y1 + 7 + sides[3].length;
                used.push([y1, y1 + 7], [y2, y2 + 7]);
                d.year = +sides[2];
                a.diseases.push(d, { label: d.label, cancer: 'breast2', age: null, year: +sides[4], at: start });
                return y2 + 7;
            }
            // "cancer du sein droit à 50 ans puis gauche à 62 ans", "sein D en 2007 et G en 2021": the other breast, with its own age
            var other = !english && d.cancer === 'breast' && (d.age != null || d.year) && s.slice(end).match(/^\s*,?\s*(?:et|puis|et puis)\s+(?:(?:a|du cote|au|du|le|sein)\s+)*(?:gauche|droite?|g|d)\s+(?:a\s+(\d{1,3})\s*ans\b|en\s+((?:19|20)\d\d)\b)/);
            if (other) {
                a.diseases.push(d, { label: d.label, cancer: 'breast2', age: other[1] ? +other[1] : null, year: other[2] ? +other[2] : null, at: start });
                used.push([end, end + other[0].length]);
                return end + other[0].length;
            }
            if (d.cancer === 'breast' && (/bilateral|controlateral|both breasts/.test(s.slice(start, end)) || (english && /\bbilateral (?:[a-z-]+ )?$/.test(s.slice(Math.max(0, start - 30), start))))) {
                var second = s.slice(end).match(/^\s*(?:,|et|and|puis)\s*(?:a\s+)?(\d{1,3})\s*(?:ans|years?)?\b/);
                var d2 = { label: d.label, cancer: 'breast2', age: second ? parseInt(second[1], 10) : d.age, at: start };
                if (second) { used.push([end, end + second[0].length]); end += second[0].length; }
                a.diseases.push(d, d2);
            } else a.diseases.push(d);
            return end;
        }

        function isCancer(d) { return d.cancer ? d.cancer !== 'polyps' : new RegExp('^(?:' + CANCER_WORD.source + ')').test(normalise(d.label).text) && !/^polyp/i.test(d.label); }
        function t0(fr, en) { return english ? en : fr; }

        // the words before "chez", between commas and "et" ("troubles de la marche et de l'équilibre": one), unless they are something else
        function unnamedDiseases(length) {
            var head = s.slice(0, Math.min(length, s.length)), from = Math.max(head.lastIndexOf(':') + 1, head.lastIndexOf('(') + 1), re = /(?:(?!\s*[,;]|\s+et\s+(?!(?:de|d|du|des)\s)).)+/g, m;
            head = head.slice(from);
            while ((m = re.exec(head)) !== null) {
                var piece = m[0], cut = piece.match(/^(?:[\s,;*•()-]|(?:et|un|une|des|du|de|d|la|le|l|les|notion|presence|antecedents?|atcd|familia(?:l|ux|les?)|aussi|egalement)\s)*/)[0].length;
                var i = from + m.index + cut, words = piece.slice(cut).replace(/[\s,;:-]+$/, '');
                if (!/[a-z]{4}|^[a-z]{2,3}$|^[a-z]{2,3}\s/.test(words) || words.split(/\s+/).length > 8 || NOT_DISEASE_WORDS.test(words.replace(/\ba (?=(?:type|petites?|grandes?|cellules?|predominance|forme)\b)/g, '')) || NOT_A_DISEASE.test(words)) continue;
                // two letters ("PR", "SEP"): in capitals in the text
                var first = view.original(i, i + words.split(/\s/)[0].length);
                if (words.split(/\s/)[0].length < 4 && first !== first.toUpperCase()) continue;
                addDisease(i, i + words.length, null);
            }
        }

        // D33: after "IMG", "termination of pregnancy": "à 22 SA pour polymalformations (fœtus masculin)", "(trisomie 21)": the sex of the
        // fetus and the reason, as written; the signs of the reason are the fetus's (norm.lossReasons), not the woman's
        function terminationDetails(from) {
            var d = { sex: 'U', reason: '', terms: [], end: from }, m;
            var WEEKS = '(?:\\+\\s*\\d\\s*)?(?:sa|sem|semaines?(?: d amenorrhee)?|weeks?|wks?|w)\\b(?:\\s*\\+\\s*\\d\\b)?';
            var SEX = /^\s*,?\s*\(?\s*(?:(?:foetus|fetus|de sexe)\s+)+(masculin|feminin|male|female|garcon|fille)\b\s*\)?|^\s*\(\s*(masculin|feminin|male|female|garcon|fille|boy|girl)\s*\)/;
            var skipped = function (re) { m = s.slice(d.end).match(re); if (m) d.end += m[0].length; return m; };
            var sexed = function () { if (skipped(SEX)) d.sex = /^(?:masculin|male|garcon|boy)$/.test(m[1] || m[2]) ? 'M' : 'F'; };
            var take = function (i, j) {
                j -= s.slice(i, j).match(/(?:[\s,:]|\b(?:et|and|puis|then|who|qui)(?=[\s,:]*$))*$/)[0].length;       // "for spina bifida and she …"
                d.reason = view.original(i, j);
                var at = view.norm.map[view.offs[i]];
                (view.norm.lossReasons = view.norm.lossReasons || []).push({ start: at, end: view.norm.map[view.offs[j - 1]] + 1 });
            };
            // the term, as for an MFIU: "à 22 SA", "at 20 weeks", "(22 SA)", "à 14 et 20 SA" (two of them); the year, and the woman's age then ("à 30 ans"), are not kept
            var when = function () {
                if (skipped(new RegExp('^\\s*,?\\s*(?:(?:vers|a|at|en|in|around)\\s+)?((?:\\d{1,2}\\s*(?:sa\\s*)?(?:,|et|and)\\s*)*\\d{1,2})\\s*' + WEEKS)) || skipped(new RegExp('^\\s*\\(\\s*(?:(?:vers|a|at)\\s+)?(\\d{1,2})\\s*' + WEEKS + '\\s*\\)'))) d.terms = m[1].match(/\d{1,2}/g).map(Number);
            };
            var dated = function () { skipped(/^\s*,?\s*(?:\(\s*(?:19|20)\d\d\s*\)|(?:en|in)\s+(?:19|20)\d\d\b|(?:a|at)\s+(?:l age de\s+)?\d\d\s*(?:ans|years?(?: old)?)\b)/); };
            when(); dated(); if (!d.terms.length) when();
            sexed();
            if (skipped(/^\s*,?\s*(?:pour|for|because of|due to|en raison d(?:e|u|es)?|suite a|devant)\s+(?:(?:une?|des|d une?|la|le|les|l|an?|the)\s+)?/)) {
                var i = d.end, j = i;
                // up to the end of the clause; "et une fausse couche", "et 2 enfants" is something else, "(fœtus masculin)" the sex
                while (j < s.length && !/[,;.]/.test(s[j])) {
                    var rest = s.slice(j);
                    if (/^\s*(?:et|and|puis|then)\s+(?:\d|une?|deux|trois|quatre|an?|one|two|three|four|fcs|img|mfiu|fausses?|il|elle|he|she|son|sa|ses|his|her|a)\b/.test(rest) || /^\s+(?:en|in)\s+(?:19|20)\d\d\b/.test(rest) || new RegExp('^\\s*\\(?\\s*(?:a|at|vers)?\\s*\\b\\d{1,2}\\s*' + WEEKS).test(rest) || /^\s*\)/.test(rest) || SEX.test(rest) && /^\s*\(/.test(rest)) break;
                    var br = rest.match(/^\([^()]*\)/);              // "(lethal, probable OI type II)": part of the reason
                    j += br ? br[0].length : 1;
                }
                if (/[a-z0-9]/.test(s.slice(i, j))) { take(i, j); d.end = j; }
            } else {
                // "IMG à 22 SA (trisomie 21)", "IMG (22 SA, trisomie 21)"
                var both = s.slice(d.end).match(new RegExp('^\\s*\\(\\s*(?:a\\s+)?(\\d{1,2})\\s*' + WEEKS + '\\s*[,:-]\\s*(?=[^()]+\\))'));
                if (both && !d.terms.length) { d.terms = [+both[1]]; d.end += both[0].length; m = s.slice(d.end).match(/^([^()]+)\)/); take(d.end, d.end + m[1].length); d.end += m[0].length; m = null; }
                else
                m = s.slice(d.end).match(/^\s*\(\s*([^()]*[a-z]{2}[^()]*|t\s?\d\d)\)/);
                if (m && !/^(?:img|top|mfiu|fcs)\b|\d\s*(?:sa|semaines?|weeks?)\b/.test(m[1])) { var k = d.end + m[0].indexOf(m[1]); take(k, k + m[1].length); d.end += m[0].length; }
            }
            if (!d.terms.length) { when(); dated(); if (!d.terms.length) when(); }      // "IMG pour trisomie 21 à 22 SA"
            if (d.sex === 'U') sexed();
            return d;
        }

        // n times the same disease: the ages and years that follow, one per occurrence
        //   "à 56 et 62 ans", "le premier en 2016 à l'âge de 56 ans … et le second en 2022"
        function occurrences(from, n) {
            var items = [], i, rest = s.slice(from), stop = from;
            var list = rest.match(/^\s*,?\s*\(?\s*(?:(?:diagnostique\w*|survenu\w*)\s+)?(?:(?:a|at|aux|at the ages? of)\s+)?(?:l age de\s+|ages? de\s+)?((?:\d{1,3}\s*(?:(?:ans|a)\s*)?(?:,|et|and|(?:,\s*)?(?:et\s+|and\s+)?(?:puis|then))\s*(?:(?:de nouveau|a nouveau|again)\s+)?(?:(?:a|at)\s+)?)+\d{1,3})\s*(?:ans|a|years?)?\b/);
            if (list) {
                var ages = list[1].match(/\d{1,3}/g).map(Number);
                for (i = 0; i < n; i++) items.push({ age: ages[i] != null ? ages[i] : null, year: null });
                used.push([from, from + list[0].length]);
                return { items: items, end: from + list[0].length };
            }
            var ORD = /(?:^|[\s,])(?:et\s+|puis\s+|and\s+)?(?:le|la|l|the)\s+(premier|premiere|1er|1ere|second|seconde|deuxieme|2e|2eme|2nd|troisieme|3e|3eme|3rd|first|second|third)\b/g, m, marks = [];
            while ((m = ORD.exec(rest)) !== null) marks.push({ at: m.index, end: m.index + m[0].length });
            if (marks.length && /^\s*,?\s*$/.test(rest.slice(0, marks[0].at))) {
                marks.slice(0, n).forEach(function (mk, k) {
                    var next = marks[k + 1] && k + 1 < n ? marks[k + 1].at : rest.length;
                    var seg = rest.slice(mk.end, next);
                    var yr = seg.match(/\b(?:en|in)\s+((?:19|20)\d\d)\b/);
                    var ag = seg.match(/\b(?:a|at)\s+(?:l age de\s+|the age of\s+|age\s+)?(\d{1,3})\s*(?:ans|years?|y|yo)?\b/);
                    items.push({ age: ag ? parseInt(ag[1], 10) : null, year: yr ? parseInt(yr[1], 10) : null });
                    stop = from + next;
                });
                used.push([from, stop]);
                while (items.length < n) items.push({ age: null, year: null });
                return { items: items, end: stop };
            }
            for (i = 0; i < n; i++) items.push({ age: null, year: null });
            return { items: items, end: from };
        }

        // "Age: 64", "Age_deces: 51", "Sexe: F", "Cause_deces: Carcinome mammaire" (a record exported from the patient file)
        var fd = s.match(/\bage (?:deces|au deces|de deces)\s*:\s*(\d{1,3})\b/);
        if (fd) { a.deceased = true; a.deathAge = +fd[1]; used.push([fd.index, fd.index + fd[0].length]); }
        var fa = s.match(/\bage\s*:\s*(\d{1,3})\b/);
        if (fa && free(fa.index, fa.index + fa[0].length)) { a.age = +fa[1]; used.push([fa.index, fa.index + fa[0].length]); }
        var fs_ = s.match(/\bsexe\s*:\s*([mf])\b/);
        if (fs_) { a.sexLetter = fs_[1].toUpperCase(); used.push([fs_.index, fs_.index + fs_[0].length]); }
        var fc = s.match(/\bcause (?:deces|du deces|of death)\s*:\s*/);
        if (fc) a.causeAt = fc.index + fc[0].length;
        // "Neoplasie: Non", "Neoplasie: Oui": a box ticked, not a disease
        var fn = /\b(?:neoplasies?|cancers?)\s*:\s*(?:non|oui|no|yes|ras|0|1)\b/g, fnm;
        while ((fnm = fn.exec(s)) !== null) used.push([fnm.index, fnm.index + fnm[0].length]);
        // "Mère (II.2) F 67 Atteinte K ovaire à 58 ans" (a table copied as one line): the Sexe and Âge columns
        var col = s.match(/^\s*([mf])\s+(\d{1,3})\b(?!\s*(?:ans|an|a|years?|sa)\b|\s*[%\/])/);
        if (col && +col[2] < 110) { a.age = +col[2]; a.sexLetter = col[1].toUpperCase(); a.columnAge = true; used.push([col.index, col.index + col[0].length]); }
        // year of birth: "né en 1972", "nées en 1968"; date of birth: "né le 14/03/1960"
        var m, born = s.match(/\b(?:nee?s?|born)\s+(?:en|in|vers|about|around)\s+((?:19|20)\d\d)\b/);
        // "née KELLERER en 1964": the maiden name, in capitals in the letter
        var maiden = !born && s.match(/\b(?:nee|born)\s+((?:[a-z'-]+\s+){1,3}?)(?:en|in)\s+((?:19|20)\d\d)\b/);
        if (maiden) {
            var mAt = maiden.index + maiden[0].indexOf(maiden[1]), mName = view.original(mAt, mAt + maiden[1].length);
            if (mName.length > 1 && mName === mName.toUpperCase()) { born = maiden; born[1] = maiden[2]; }
        }
        if (born) { a.yob = parseInt(born[1], 10); used.push([born.index, born.index + born[0].length]); }
        var bOn = !born && s.match(BORN_ON);
        if (bOn) {
            var bDay = parseInt(bOn[1], 10), bMonth = bOn[2] ? parseInt(bOn[2], 10) : MONTHS[bOn[3]], bYear = parseInt(bOn[4], 10);
            if (bMonth >= 1 && bMonth <= 12 && bDay >= 1 && bDay <= 31) {
                a.yob = bYear;
                if (bDay <= new Date(bYear, bMonth, 0).getDate()) {     // "le 31/02/1980": the year only
                    a.bday = bDay; a.bmonth = bMonth;
                    a.dbirth = (bDay < 10 ? '0' : '') + bDay + '/' + (bMonth < 10 ? '0' : '') + bMonth + '/' + bYear;
                }
                used.push([bOn.index, bOn.index + bOn[0].length]);
            }
        }
        // D82: "cancer du sein à 48 ans, récidive à 55 ans", "métastases osseuses en 2015", "a rechuté à 55 ans", "recurrence at 55":
        // in the comment, never the age today nor the age of a disease; read first, then blank for the rest, as the results of the
        // tumour. As before: "décédée de métastases à 55 ans" (the death), "récidive à 55 ans d'un cancer du sein" (the diagnosis)
        var rm, spread = [], relapses = [];
        RELAPSE.lastIndex = 0;
        while ((rm = RELAPSE.exec(s)) !== null) {
            var rs = rm.index, rEnd = rs + rm[0].length, rBefore = s.slice(0, rs), rAfter = s.slice(rEnd);
            if (DIED_OF.test(rBefore) || /^(?:récidivé|rechuté)/i.test(view.original(rs, rEnd))) continue;      // "non récidivé, 60 ans"
            if (NEGATION.test(rBefore.slice(-15))) {        // "sans récidive à 5 ans": 5 years later, nobody's age
                var later = rAfter.match(/^\s+(?:a|at|apres|after)\s+\d{1,2}\s*(?:ans?|years?)\b/);
                if (later) spread.push([rs, rEnd + later[0].length]);
                continue;
            }
            if (/metastas|^(?:progress|evolution)/.test(rm[0]) && !CANCER_REASON.test(rBefore) && /\S/.test(rBefore)) continue;
            var rWhen = rAfter.match(RELAPSE_WHEN);
            if (!rWhen || /^\s*\)?\s*(?:,\s*)?(?:d une?|du|de|of|from)\s/.test(rAfter.slice(rWhen[0].length))) continue;
            rEnd += rWhen[0].length;
            spread.push([rs, rEnd]);
            used.push([rs, rEnd]);
            var relapse = view.original(rs, rEnd).replace(/\s*\(\s*/, ' ').trim();
            relapses.push({ said: relapse, at: rs, end: rEnd });
        }
        spread.forEach(function (x) { s = s.slice(0, x[0]) + s.slice(x[0], x[1]).replace(/[^]/g, '\u00a0') + s.slice(x[1]); });
        if (spread.length) s = s.replace(/(?:,\s*)?\b(?:avec|with|puis|then|et|and)\s+(?:une?\s+|a\s+)?(?=\u00a0)/g, function (x) { return x.replace(/[^]/g, '\u00a0'); });
        // the tumour (MMR, MSI, BRAF), before the genes: "MLH1 +" is there a protein seen, not a variation carried
        var facts = tumourFacts(s).filter(function (x) { return free(x.start, x.end); });
        facts.forEach(function (x) { x.words = view.original(x.start, x.end).trim(); x.src = view.placesOf(x.start, x.end); });
        facts.forEach(function (x) { (view.norm.tumourAt = view.norm.tumourAt || []).push([view.offs[x.start], view.offs[x.end - 1]]); });
        // read, then blank for the rest (no-break spaces, same length): "un cancer du côlon MSI à 50 ans", "colon cancer (MSI-H) at 50",
        // "cancer avec perte de MSH6 à 50 ans" are read as the cancer and its age
        if (facts.length) {
            var gone = function (x) { return x.replace(/[^]/g, '\u00a0'); }, was_;
            facts.forEach(function (x) { s = s.slice(0, x.start) + gone(s.slice(x.start, x.end)) + s.slice(x.end); });
            do {
                was_ = s;
                s = s.replace(/\b(?:avec|with|et|and|mais|but)\s+(?:une?\s+|an?\s+)?(?=\u00a0)/g, gone).replace(/\u00a0\s*[,;\/]\s*(?=\u00a0)/g, gone).replace(/\([\s,;]*\u00a0[\s,;]*\)/g, gone);
            } while (s !== was_);
            s = s.replace(/,(?=\s*\u00a0\s*,\s*(?:a|at|vers|en|in|diagnos\w*|decouvert\w*|aged)\s)/g, gone);
        }
        // genetic test results, before the diseases: "porteuse d'une mutation BRCA2" is not a disease
        a.genes = [];
        function gene(name, positive, i, j) {
            if (!free(i, j)) return;
            if (positive && (NOT_CARRIED.test(s.slice(Math.max(0, i - 90), i)) || NOT_FOUND.test(s.slice(j)))) positive = false;
            used.push([i, j]);
            // "mutation de BRCA1 au niveau tumoral", "mutation somatique BRCA2": found in the tumour, not a result of the person
            var som = positive && (s.slice(j).match(/^\s*,?\s*\(?\s*(?:(?:au niveau|en|sur|dans)\s+(?:la |le )?)?(tumoral\w*|tumeurs?|somatiques?|somatic|tumou?r)\b/) || s.slice(i, j).match(/\b(tumorale?s?|somatiques?|somatic)\b/));
            var label = geneLabel(name) + (positive ? '+' : '-') + (som ? (/^(?:somatic|tumou?r)$/.test(som[1]) ? ' (tumour)' : ' (tumeur)') : '');
            if (a.genes.indexOf(label) < 0) a.genes.push(label);
        }
        [VUS_AFTER, VUS_BEFORE].forEach(function (re) {
            re.lastIndex = 0;
            while ((m = re.exec(s)) !== null) {
                if (!free(m.index, m.index + m[0].length)) continue;
                used.push([m.index, m.index + m[0].length]);
                if (NOT_CARRIED.test(s.slice(Math.max(0, m.index - 90), m.index))) continue;    // "no VUS"
                var vl = geneLabel(m[1]) + ' VUS';
                if (a.genes.indexOf(vl) < 0) a.genes.push(vl);
            }
        });
        BENIGN_RES.forEach(function (re) {
            re.lastIndex = 0;
            while ((m = re.exec(s)) !== null) {
                if (!free(m.index, m.index + m[0].length)) continue;
                used.push([m.index, m.index + m[0].length]);
                var bl = geneLabel(m[1]) + (/\b(?:benign|pathogenic|class)\b/.test(m[0]) ? ' benign variant' : ' variation bénigne');
                if (a.genes.indexOf(bl) < 0) a.genes.push(bl);
            }
        });
        GENE_FOR.lastIndex = 0;
        while ((m = GENE_FOR.exec(s)) !== null) {
            var gfs = m.index, gfe = m.index + m[0].length;
            if (!free(gfs, gfe)) continue;
            m[2].split(/\s*(?:,|\b(?:et|and|or|ou|ni|nor)\b|\/(?!\s*2\b))\s*/).filter(Boolean).forEach(function (g) {
                var gfl = geneLabel(g) + (m[1] === 'positi' ? '+' : '-');
                if (a.genes.indexOf(gfl) < 0) a.genes.push(gfl);
            });
            used.push([gfs, gfe]);
        }
        GENE_AFTER.lastIndex = 0;
        while ((m = GENE_AFTER.exec(s)) !== null) gene(m[1], !!(m[2] || m[4]), m.index, m.index + m[0].length);
        GENE_BEFORE.lastIndex = 0;
        while ((m = GENE_BEFORE.exec(s)) !== null) {
            var gStart = m.index + (m[1] ? 0 : (m[0].match(/^\s*/)[0].length));
            if (/\b(?:recherche|analyse|test|testing|screening|panel)\w*\s+(?:de |d |for |of )?$/.test(s.slice(Math.max(0, m.index - 20), m.index)) && !m[1]) continue;  // "recherche de mutation BRCA": no result said
            var gNeg = !!m[1] || NEGATION.test(s.slice(Math.max(0, m.index - 15), m.index)), gEnd = m.index + m[0].length;
            gene(m[2], !gNeg, gStart, gEnd);
            // "pas de mutation BRCA1 ni BRCA2", "no mutation in BRCA1 or BRCA2": the others too
            var gMore;
            while (gNeg && (gMore = s.slice(gEnd).match(new RegExp('^\\s*(?:,|ou|or|ni|nor)\\s*(' + GENES + ')\\b(?!\\s*(?:\\+|positi|mute))')))) { gene(gMore[1], false, gEnd, gEnd + gMore[0].length); gEnd += gMore[0].length; }
        }
        GENE_FIRST.lastIndex = 0;
        while ((m = GENE_FIRST.exec(s)) !== null) {
            if (/\b(?:recherche|analyse|test|testing|screening|panel)\w*\s+(?:de |d |for |of )?$/.test(s.slice(Math.max(0, m.index - 20), m.index))) continue;
            gene(m[1], !NEGATION.test(s.slice(Math.max(0, m.index - 15), m.index)), m.index, m.index + m[0].length);
        }
        // "fille unique", "enfant unique", "an only child"; not "elle a une fille unique de 10 ans"
        var ONLY = /\b(?:(?:enfant|fils|fille) unique|only (?:child|son|daughter))\b/.exec(s);
        if (ONLY && free(ONLY.index, ONLY.index + ONLY[0].length) && !/\b(?:a|ont|avait|has|have|had|avec|with|d|leur|sa|son|her|his|their) (?:une?|an) $|\b(?:une?|leur|sa|son|her|his|their) $/.test(s.slice(0, ONLY.index)) && !/^\s+(?:de|of|from|of)\b/.test(s.slice(ONLY.index + ONLY[0].length))) {
            used.push([ONLY.index, ONLY.index + ONLY[0].length]);
            a.onlyChild = true;
        }
        // "est porteuse", "non porteur du variant familial", no gene said: the one gene of the text, else listed (carriersOf)
        var CARRIER_ALONE = /\b(?:(?:non|not?)[- ]+)?(?:porteu(?:r|se)s?(?:\s+(?:saine?s?|confirmee?s?|egalement|aussi))*|carriers?)(?:\s+(?:du|de la|de cette|de ce|of the)\s+(?:meme\s+|same\s+|familial\s+)?(?:variante?|variation|mutation|anomalie)s?(?:\s+(?:familial\w*|pathogen\w*|connue?s?|identifiee?s?|retrouvee?s?))*(?:\s+(?:(?:delta\s?)?f508(?:\s?del)?|[cp]\.\s?\(?[a-z0-9_*>+-]+\)?|[a-z]\d{2,4}(?:[a-z]{1,3}|\*)|\d{2,5}(?:del|ins|dup)[a-z0-9]*|[a-z]{3}\d{2,4}[a-z]{3}))?)?(?!\s*(?:saine?s?\s+)?(?:d|de|du|des|of|for|frequency|screening|testing|status)\b)(?![\w-])/g, ca;
        while ((ca = CARRIER_ALONE.exec(s)) !== null) {
            if (!free(ca.index, ca.index + ca[0].length) || a.genes.length || (/carrier/.test(ca[0]) && !/\b(?:is|was|also|not)\s+(?:also\s+|not\s+)?an?\s+$/.test(s.slice(0, ca.index)))) continue;
            used.push([ca.index, ca.index + ca[0].length]);
            a.carrier = { positive: !/^non?t?\b/.test(ca[0]) && !/\b(?:pas|non|not|jamais|ni|never|isn t)\b[^,;]{0,18}$/.test(s.slice(0, ca.index)), text: view.original(ca.index, ca.index + ca[0].length).trim() };
            sources.mark('carrier', ca.index, ca.index + ca[0].length);
        }
        // the receptors of a breast cancer: "triple négatif", "RH+ HER2-", "RO+/RP-", "ER-positive", "RO 90 %", "HER2 3+"
        (function () {
            var out = {}, first = Infinity, last = 0, seen = function (x) { first = Math.min(first, x.index); last = Math.max(last, x.index + x[0].length); }, SIGN = '\\s*[:=]?\\s*(?:sont |est |are |is )?(?:(\\+{1,3})|(-)(?![a-z0-9])|[- ]?(positi|amplifi|surexprim)|[- ]?(negati|non (?:amplifi|surexprim))|([0-3])\\s?\\+|(\\d{1,3})\\s?%|(0)(?![.,\\d]))';
            function read(name, keys) {
                var x = s.match(new RegExp('\\b(?:' + name + ')' + SIGN));
                if (!x || (keys[0] === 'her2' && (x[1] === '++' || x[5] === '2'))) return;      // HER2 2+: not known yet
                seen(x);
                var plus = !!(x[1] || x[3] || (x[5] && x[5] >= (keys[0] === 'her2' ? 3 : 1)) || (x[6] && +x[6] > 0));
                keys.forEach(function (k) { out[k] = plus ? 'P' : 'N'; });
            }
            var tn = s.match(/\btriple[- ]+negati\w*|\btnbc\b/);
            if (tn) { seen(tn); out = { er: 'N', pr: 'N', her2: 'N' }; }
            read('rh|hr|recepteurs? hormonaux|hormone[- ]receptors?', ['er', 'pr']);
            read('ro|re|er|recepteurs? (?:a |aux |des |d )?o?estrogen\\w*|o?estrogen[- ]receptors?', ['er']);
            read('rp|pr|pgr|recepteurs? (?:a |de |a la |de la )?progesterone|progesterone[- ]receptors?', ['pr']);
            read('her[- ]?2(?:[/ -]?neu)?|erbb2', ['her2']);
            read('(?:rh|hr|recepteurs? hormonaux) (?:et|and) her[- ]?2', ['er', 'pr', 'her2']);
            if (Object.keys(out).length) { a.receptors = out; sources.mark('receptors', first, last); }
        })();
        // "Sa mère est conductrice (délétion du gène DMD)", "a une prémutation FMR1": no disease, in the comment
        // "porteuse d'une délétion de SMN1": a carrier, not a disease
        var CONDUCT = new RegExp('\\b(?:porteu(?:rs?|ses?) (?:saine?s? |heterozygotes? )*d une (?:deletion|duplication)(?: heterozygote| (?:des? |de l )?exons? [\\d a-z-]+?)?(?: (?:de|du|sur|dans)(?: le)?(?: gene)? )[a-z0-9]{2,9}\\b|conductrices?|transmettrices?)(?:\\s+(?:obligatoires?|certaines?|probables?|potentielles?))?(?:\\s*\\([^()]{2,80}\\))?|\\bpremutations?(?:\\s+(?:(?:du|de|sur|dans)\\s+(?:le\\s+)?)?(?:gene\\s+)?' + GENES + ')?\\b', 'g'), cd;
        while (!english && (cd = CONDUCT.exec(s)) !== null) {
            if (!free(cd.index, cd.index + cd[0].length) || NEGATION.test(s.slice(Math.max(0, cd.index - 15), cd.index))) continue;
            used.push([cd.index, cd.index + cd[0].length]);
            var cdText = view.original(cd.index, cd.index + cd[0].length).replace(/\s*\(\s*(.*?)\s*\)$/, ' : $1');      // no brackets: the clinical history puts the comment in some
            a.analyses = (a.analyses || []).concat([cdText]);
            sources.mark('=' + cdText, cd.index, cd.index + cd[0].length);
        }
        // "analyse des gènes BRCA1 et BRCA2 en 2016", no result said: in the comment ("analyse BRCA1/BRCA2 (2016)")
        var ANALYSIS = new RegExp('\\b(?:analyse|sequencage|etude)s?\\s+(?:(?:des|du|de|d)\\s+)?(?:genes?\\s+)?(' + GENES + '(?:\\s*(?:,|et|and|\\/)\\s*' + GENES + ')*)(?:\\s+(?:en|in)\\s+((?:19|20)\\d\\d))?\\b', 'g');
        ANALYSIS.lastIndex = 0;
        var am_;
        while ((am_ = ANALYSIS.exec(s)) !== null) {
            if (!free(am_.index, am_.index + am_[0].length) || NEGATION.test(s.slice(Math.max(0, am_.index - 15), am_.index))) continue;
            used.push([am_.index, am_.index + am_[0].length]);
            a.analyses = (a.analyses || []).concat(['analyse ' + am_[1].split(/\s*(?:,|et|and|\/)\s*/).map(geneLabel).join('/') + (am_[2] ? ' (' + am_[2] + ')' : '')]);
        }
        if (/\badopte(?:e|s|es)?\b|\badopted\b/.test(s) && !/\b(?:a|ont|avait|have|has|had)\s+adopte/.test(s)) a.adopted = true;
        // D8: "deux fausses couches", "une FCS", "two miscarriages": one FCS row each, not a comment
        var mc, MISC = /\b(?:(\d{1,2}|une?|deux|trois|quatre|cinq|a|one|two|three|four|five)\s+)?(?:(fausses?[- ]couches?(?: spontanees?)?(?: precoces?| tardives?)?|fcs|miscarriages?)|(?:interruptions? medicales? de (?:la )?grossesses?(?:\s*\(\s*img\s*\))?|img|terminations?(?: of pregnancy)?|top))(?![a-z])/g;
        while ((mc = MISC.exec(s)) !== null) {
            if (!free(mc.index, mc.index + mc[0].length) || NEGATION.test(s.slice(Math.max(0, mc.index - 15), mc.index))) continue;
            var nmc = mc[1] ? toNumber(mc[1]) || 1 : 1, mEnd = mc.index + mc[0].length;
            var inBr = mc[2] && !mc[1] && s.slice(mEnd).match(/^\s*(?:a repetition|recurrent\w*)?\s*\(\s*(\d{1,2})\s*(?:fcs|fausses?[- ]couches?|miscarriages?)\s*\)/);
            if (inBr) { nmc = +inBr[1]; mEnd += inBr[0].length; }
            // "à 22 SA pour polymalformations (fœtus masculin)", "précoce à 8 SA": details of the pregnancy
            var mDet = s.slice(mEnd).match(/^\s*(?:a\s+\d{1,2}\s*(?:sa|semaines?)\b)?\s*(?:(?:pour|for)\s+[^,;()]{1,40}?)?\s*(?:\(\s*(?:foetus\s+)?(masculin|feminin|male|female|garcon|fille)\s*\))?(?=\s*(?:,|;|et\b|and\b|$))/);
            var tDet = mc[2] ? null : terminationDetails(mEnd);
            if (tDet) mEnd = tDet.end; else if (mDet) mEnd += mDet[0].length;
            if (mc[2]) a.miscarriages = (a.miscarriages || 0) + nmc;
            else { a.terminations = (a.terminations || []); for (var ti = 0; ti < nmc; ti++) a.terminations.push({ sex: tDet.sex, reason: tDet.reason, term: tDet.terms.length === nmc ? tDet.terms[ti] : tDet.terms.length === 1 ? tDet.terms[0] : null }); }
            used.push([mc.index, mEnd]);
        }
        // "son frère est mort-né", "une sœur mort-née à 37 SA": a stillbirth, on the row of that child
        var bornDead = !english && s.match(/(?:^|[\s,(])(?:(?:est|etait|sont)\s+)?morte?s?[- ]nee?s?(?![a-z])(?:\s*,?\s*\(?\s*(?:a|de)?\s*(\d{1,2})\s*(?:sa|semaines?(?: d amenorrhee)?)\b\s*\)?)?/);
        if (bornDead && !/\b(?:enfants?|bebes?)\s*$/.test(s.slice(0, bornDead.index)) && free(bornDead.index, bornDead.index + bornDead[0].length)) {
            a.bornDead = { term: bornDead[1] ? +bornDead[1] : null };
            used.push([bornDead.index, bornDead.index + bornDead[0].length]);
        }
        // D11: "une mort fœtale in utero (MFIU) à 26 SA (fœtus féminin)", "stillbirth at 30 weeks": an MFIU row each, the term in its comment
        // D12: "enceinte de 14 SA", "1 grossesse en cours à 18 SA", "pregnant (20 weeks)": a Grossesse row, the term in its comment
        var TERM = '(?:\\s*,?\\s*\\(?\\s*(?:a|de|at)?\\s*(\\d{1,2})\\s*(?:sa|semaines?(?: d amenorrhee)?|sem|weeks?|wks?)\\b\\s*\\)?)?';
        var SB = new RegExp('\\b(?:(\\d{1,2}|une?|deux|trois|a|one|two|three)\\s+)?(?:morts? f?oetales? in utero|deces f?oetal in utero|mfiu|stillbirths?|enfants? mort-nee?s?|bebes? mort-nee?s?|stillborn(?: (?:babys?|childs?|sons?|daughters?))?)(?:\\s*\\(\\s*mfiu\\s*\\))?(?![a-z-])' + TERM
                          + '(?:\\s*\\(\\s*(?:foetus\\s+|fetus\\s+|de sexe\\s+)?(masculin|feminin|male|female|garcon|fille|boy|girl)\\b[^)]*\\))?', 'g');
        while ((mc = SB.exec(s)) !== null) {
            if (!free(mc.index, mc.index + mc[0].length) || NEGATION.test(s.slice(Math.max(0, mc.index - 15), mc.index))) continue;
            var nsb = mc[1] ? toNumber(mc[1]) || 1 : 1;
            a.stillbirths = a.stillbirths || [];
            for (var si = 0; si < nsb && si < 6; si++) a.stillbirths.push({ sex: mc[3] ? (/^(masculin|male|garcon|boy)$/.test(mc[3]) ? 'M' : 'F') : 'U', term: mc[2] ? parseInt(mc[2], 10) : null });
            // "two stillbirths at 30 and 32 weeks": a term each
            var sbTerms = english && !mc[2] && nsb > 1 && s.slice(mc.index + mc[0].length).match(/^\s*,?\s*(?:at|\()\s*((?:\d{1,2}(?: weeks)?\s*(?:,|and)\s*)+\d{1,2})\s*weeks\b\s*\)?/);
            var sbList = sbTerms ? sbTerms[1].match(/\d{1,2}/g) : [];
            if (sbList.length === nsb) a.stillbirths.slice(-nsb).forEach(function (x, i) { x.term = +sbList[i]; }); else sbTerms = null;
            // "stillbirth at 28 weeks with multiple congenital anomalies": of that pregnancy, as the reason of a termination (D33)
            var sbEnd = mc.index + mc[0].length + (sbTerms ? sbTerms[0].length : 0), sbWhy = english && s.slice(sbEnd).match(/^\s*,?\s*(?:with|for|due to|because of) (?:an? )?(?!(?:no|normal|unknown|her|his|the)\b)([^.;,()\n]{3,80}?)\s*(?=[.;,()\n]|$)/);
            if (sbWhy) { var sbAt = sbEnd + sbWhy[0].indexOf(sbWhy[1]); a.stillbirths.slice(-nsb).forEach(function (x) { x.reason = view.original(sbAt, sbAt + sbWhy[1].length); }); sbEnd = sbAt + sbWhy[1].length; }
            used.push([mc.index, sbEnd]);
        }
        // (what is known of the fetus: put there by frenchNotes, D102)
        var FET = '(?:\\s*foetus (masculin|feminin|inconnu)(?: et foetus (masculin|feminin|inconnu))?)?';
        var PREG = new RegExp('\\b(?:enceinte|pregnant)\\b' + TERM + FET + '|\\b(?:(?:1|une|a|one)\\s+)?(?:grossesse (?:en cours|evolutive|actuelle)|ongoing pregnancy|current pregnancy)\\b' + TERM + FET
                              + '|\\b(\\d{1,2})[- ]weeks?\'?[- ]pregnant\\b' + FET, 'g');
        while ((mc = PREG.exec(s)) !== null) {
            if (!free(mc.index, mc.index + mc[0].length) || NEGATION.test(s.slice(Math.max(0, mc.index - 15), mc.index)) || a.pregnancies) continue;
            var weeks_ = mc[1] || mc[4] || mc[7], sexes_ = [mc[2] || mc[5] || mc[8], mc[3] || mc[6] || mc[9]].filter(Boolean);
            a.pregnancies = (sexes_.length ? sexes_ : ['']).map(function (x) {
                var one_ = { sex: 'U', term: weeks_ ? parseInt(weeks_, 10) : null };
                if (/^(?:masculin|feminin)$/.test(x)) one_.fetusSex = x === 'masculin' ? 'M' : 'F';
                return one_;
            });
            used.push([mc.index, mc.index + mc[0].length]);
        }
        // death first: "décédé à 60 ans", "DCD 70 ans"
        DEATH.lastIndex = 0;
        while ((m = DEATH.exec(s)) !== null) {
            var after = m.index + m[0].length;
            if (NEGATION.test(s.slice(Math.max(0, m.index - 6), m.index)) || /^-?ne\b/.test(s.slice(after, after + 3))) continue;
            if (/^mort subite\b/.test(s.slice(m.index))) continue;   // in the comment, below
            if (m[0] === 'd' && !english && SIDED.test(s.slice(0, m.index))) continue;           // "K sein D 47 ans": the right breast
            a.deceased = true;
            if (/^(?:decedes|decedees|morts|mortes)$/.test(m[0])) a.deathPlural = true;   // "également décédés": all of them
            var adv = s.slice(after).match(/^\s*(?:subitement|brutalement|brusquement|soudainement|accidentellement|suddenly)\b/);
            if (adv) after += adv[0].length;
            used.push([m.index, after]);
            // "décédée en 1950, vers 40 ans"
            var dy = s.slice(after).match(YEAR_AFTER);
            if (dy) { a.deathYear = parseInt(dy[1], 10); used.push([after, after + dy[0].length]); after += dy[0].length; }
            // "décédé à 7 mois d'une amyotrophie spinale": 0 years; the months are kept in the comment
            var inMonths = !english && s.slice(after).match(/^\s*,?\s*\(?\s*(?:a|vers)\s+(?:l age de\s+)?(\d{1,2})\s*(mois|jours?|semaines?|heures?)\b(?!\s+(?:de grossesse|d amenorrhee))/);
            if (inMonths) {
                a.deathAge = inMonths[2] === 'mois' ? Math.floor(+inMonths[1] / 12) : 0;
                a.deathMonths = view.original(after, after + inMonths[0].length).replace(/^[\s,(]*(?:(?:à|a|vers)\s+)?(?:l['’]âge de\s+)?/i, '');
                used.push([after, after + inMonths[0].length]); after += inMonths[0].length;
            }
            // "décédé à un an et demi": 1 year, in the same way
            var half_ = !english && !inMonths && s.slice(after).match(/^\s*,?\s*\(?\s*a\s+((?:un|1) an et demi)\b/);
            if (half_) {
                var ha = after + half_[0].length - half_[1].length;
                inMonths = half_; a.deathAge = 1; a.deathMonths = view.original(ha, ha + half_[1].length);
                used.push([after, after + half_[0].length]); after += half_[0].length;
            }
            // "décédé en période néonatale", "à la naissance", "à J3", "dans les premiers jours de vie": 0 years, in the same way
            var newborn = !english && !inMonths && s.slice(after).match(/^\s*,?\s*\(?\s*((?:en|pendant la|a la|dans la|lors de la)\s+periode\s+(?:neo|peri)-?\s?natale(?:\s+(?:precoce|tardive))?|(?:a la|des la)\s+naissance|a\s+j\s?\d{1,2}\b|a\s+quelques\s+(?:minutes|heures|jours|semaines|mois)(?:\s+de\s+vie)?|dans (?:ses|les) premier(?:s jours|s mois|es heures|es semaines)(?:\s+de\s+(?:la\s+)?vie)?)(?![a-z])/);
            if (newborn) {
                var nb = after + newborn[0].length - newborn[1].length;
                a.deathAge = 0; a.deathMonths = view.original(nb, nb + newborn[1].length); a.deathWhen = true;
                used.push([after, after + newborn[0].length]); after += newborn[0].length;
            }
            var age = inMonths || newborn ? null : ageAfter(s, after);
            // "d. 75", "DCD 70": a number alone right after the death
            var dn = !age && !inMonths && !newborn && s.slice(after).match(/^\s*(\d{1,3})\b(?![\/\d])/);
            if (dn && +dn[1] > 0 && +dn[1] < 120) age = { age: +dn[1], end: after + dn[0].length };
            if (age) { a.deathAge = age.age; used.push([after, age.end]); after = age.end; }
            // "décédé d'un cancer du côlon (à 52 ans)", "décédé à 70 ans d'un cancer", "died of …": the cause
            var cause = s.slice(after).match(/^\s*,?\s*(?:d|de|des|du|des suites d|des suites de|suite a|of|from|following)\s/);
            if (cause && a.causeAt == null) a.causeAt = after + cause[0].length;
            // D17: "décédé à 68 ans, cancer de l'intestin", "décédé à 64 ans, infarctus": the disease said right after
            // ("décédé à 74 ans cancer du pancréas", "décédée vers 55 ans – pathologie cardiaque": without the comma too)
            var comma = !cause && age && s.slice(after).match(/^\s*[,–—-]?\s*(?:(?:un|une|d un|d une)\s+)?/);
            // "décédé pathologie respiratoire vers 62 ans", "DCD cancer de l'estomac vers 65 ans": the cause, and its age the age at death
            var direct = !cause && !age && a.deathAge == null && a.deathYear == null && s.slice(after).match(new RegExp('^\\s+(?=' + OTHER_DISEASE.source + '|' + CANCER_WORD.source + ')'));
            if (direct && a.causeAt == null) a.causeAt = after + direct[0].length;
            if (comma && a.causeAt == null) { a.causeAt = after + comma[0].length; a.causeNext = true; }
            // "d. 80 MI", "died at 80 of an MI": only right after a death ("MI" also "membres inférieurs")
            var mi = s.slice(after).match(/^\s*,?\s*\(?\s*(?:(?:of|from)\s+)?(?:an?\s+)?(mi)\b/);
            if (mi) { var mAt_ = after + mi[0].length - 2; addDisease(mAt_, mAt_ + 2, null); }
        }
        // "breast cancer": organ first (English)
        CANCER_ORGAN_FIRST.lastIndex = 0;
        while ((m = CANCER_ORGAN_FIRST.exec(s)) !== null) {
            addDisease(m.index, m.index + m[0].length, organOf(m[1]) || { id: null });
        }
        // cancers named by a word: "cancer du sein", "K sein", "mélanome"
        // D48: an in situ cancer is entered as the cancer, its words in the comment
        function inSituNote(words, start, end) {
            if (!words || (a.analyses || []).indexOf(words) >= 0) return;
            a.analyses = (a.analyses || []).concat([words]);
            sources.mark('=' + words, start, end);
        }
        CANCER_WORD.lastIndex = 0;
        while ((m = CANCER_WORD.exec(s)) !== null) {
            // "ductal carcinoma in situ": the word before
            var ductal = /\b(?:ductal|lobular)\s+(?:breast\s+)?$/.exec(s.slice(Math.max(0, m.index - 20), m.index));
            var start = m.index - (ductal ? ductal[0].length : 0), end = phraseEnd(m.index + m[0].length), phrase = s.slice(start, end);
            if (SAID_BEFORE.test(s.slice(Math.max(0, start - 25), start))) continue;
            // "tumeur cérébrale (glioblastome ?)": the same one, more precisely
            var same_ = !english && a.diseases[a.diseases.length - 1], closes = same_ && !same_.cancer && same_.end_ != null && /^\s*\(\s*$/.test(s.slice(same_.end_, start)) && s.slice(start).match(/^[^(),]{0,40}?(?=\s*\))/);
            if (closes) { same_.label += ' (' + view.original(start, start + closes[0].length) + ')'; used.push([start, start + closes[0].length]); continue; }
            // "CCI sein D 41 ans", "CLI", "CCIS": carcinome canalaire (lobulaire) infiltrant, canalaire in situ, of the breast; not the
            // CCI that is a port ("pose d'un CCI", "chimiothérapie sur CCI")
            var breast = /^(?:ccis?|cli)$/.test(m[1]);
            if (breast && !/\b(?:sein|mammaire)/.test(phrase) && (!/^[A-Z]+$/.test(view.original(start, start + m[1].length)) || /\b(?:pose|ablation|retrait|changement|infection|thrombose|mise en place|port|sur|via|par)\s+(?:(?:d|de|du|un|le|l|son)\s+)*$/.test(s.slice(Math.max(0, start - 40), start)))) continue;
            var organ = /^polyp/.test(m[1]) ? { id: 'polyps' } : breast ? { id: 'breast' } : organOf(phrase) || { id: null };
            // "carcinome au niveau de la joue et du front": both places, in the words of the disease
            var places = !english && !organ.id && !breast && /\b(?:du|de la|de l|des|au|aux)\b/.test(phrase) && s.slice(end).match(SKIN_PLACES);
            if (places) { end += places[0].length; phrase = s.slice(start, end); }
            // "carcinome canalaire infiltrant", no organ written: the breast; said after the breast cancer, its type and not one more
            var inSitu = m[1] === 'ccis' ? 'carcinome canalaire in situ' : /\bin situ\b/.test(phrase) ? view.original(start, start + phrase.search(/\bin situ\b/) + 7) : '';
            if (breast || (!organ.id && /\b(?:canalaire|lobulaire|ductal|lobular)\b/.test(phrase) && !/\bcol\b|cervi/.test(phrase))) {
                // "cancer du sein (CCI) à 50 ans": the age after the brackets is the one of that cancer
                var closed = s.slice(end).match(/^\s*\)/), itsAge = ageAfter(s, end + (closed ? closed[0].length : 0)),
                    said = a.diseases.filter(function (d) { return d.cancer === 'breast' && (!itsAge || d.age === itsAge.age || (closed && d.age == null)); })[0];
                if (said && (itsAge || !dateAfter(s.slice(end)))) {
                    if (itsAge) said.age = itsAge.age;
                    used.push([start, itsAge ? itsAge.end : end]); inSituNote(inSitu, start, end);
                    continue;
                }
                organ = { id: 'breast' };
            }
            var n1 = a.diseases.length, stop = addDisease(start, end, organ);
            if (stop && organ.id) inSituNote(inSitu, start, end);
            if (stop && a.diseases.length) a.diseases[a.diseases.length - 1].end_ = stop;
            // "néo sein BRCA1", "cancer du sein à 50 ans, BRCA1": the gene named with the cancer, no result written: as written in the comment
            if (stop) {
                var withGene = s.slice(start, stop).match(new RegExp('\\b(' + GENES + ')\\s*$')) || s.slice(stop).match(new RegExp('^\\s*[,(]?\\s*(' + GENES + ')\\b(?=\\s*(?:[,)]|$))'));
                var gl = withGene ? geneLabel(withGene[1]) : '';
                if (gl && !a.genes.some(function (g) { return g.indexOf(gl) === 0; })) a.genes.push(gl);
            }
            // "cancer du sein et de l'ovaire"
            while (stop) {
                var more = s.slice(stop).match(/^\s*(?:et|and|,)\s+(?:du|de la|de l|des|d|of the|of)\s+/);
                if (!more) break;
                var s2 = stop + more[0].length, e2 = phraseEnd(s2), o2 = organOf(s.slice(s2, e2));
                if (!o2 || !o2.id) break;
                var n2 = a.diseases.length;
                stop = addDisease(s2, e2, o2);
                // "cancer du sein et des ovaires à 48 ans", "cancer du sein, du côlon et de l'ovaire en 1995": the age, or the year, of
                // all (D93); not "cancer du sein, de l'ovaire à 45 ans", nor one that has its own ("cancer du sein à 40 ans, du côlon et de…")
                var last_ = stop && /^\s*(?:et|and)\b/.test(more[0]) && a.diseases.length === n2 + 1 && a.diseases[n2], others_ = [];
                for (var no = n2 - 1; no >= n1 && a.diseases[no].age == null && !a.diseases[no].year && !a.diseases[no].ago; no--) others_.push(a.diseases[no]);
                if (last_ && (last_.age != null || last_.year || last_.ago))
                    others_.forEach(function (d) {
                        ['age', 'year', 'month', 'day', 'ago'].forEach(function (k) { if (last_[k] != null) d[k] = last_[k]; });
                        d.src = (d.src || []).concat(last_.src || []);
                    });
            }
        }
        // D57: "Mère : sein 45 ans", "GMM : pancréas 70 ans, DCD 71 ans": the organ alone, then its age, in a note: the cancer. Another
        // organ ("thyroïde 45 ans") is written as it is. Not after an operation or an examination ("ovariectomie, ovaire 45 ans").
        BARE_ORGAN.lastIndex = 0;
        while (!/\b(?:\w*ectomie|chirurgie|ablation|biopsie|irm|echo\w*|mammo\w*|scanner|surveillance|depistage|kystes?|douleurs?)\b/.test(s) && (m = BARE_ORGAN.exec(s)) !== null) {
            var bs = m.index + m[0].length - m[2].length - m[1].length, bo = organOf(m[1]);
            addDisease(bs, bs + m[1].length + m[2].length, /^(?:rein|foie|thyroide|vessie)/.test(m[1]) || !bo ? { id: null } : bo);
        }
        // D18: "adénocarcinome moyennement différencié … développé sur un adénome tubulovilleux", no organ written: the colon
        if (/\badenomes?\s+(?:[a-z]+\s+){0,2}?(?:tubul\w*|villeu\w*|tubulo-?villeu\w*|festonne\w*)|\b(?:developpee?|survenue?)\s+sur\s+(?:un\s+)?(?:polype|adenome)/.test(s))
            a.diseases.forEach(function (d) { if (!d.cancer && /^(?:adeno)?carcinome|^adk\b|^cancer|^tumeur/i.test(normalise(d.label).text)) d.cancer = 'colon'; });
        // "lui du poumon à 70 ans" (the cancer said of both just before): the organ alone
        if (!a.diseases.length) {
            var el = s.match(/^\s*,?\s*(?:du|de la|de l|des|of the|of)\s+([a-z]+(?:\s+[a-z]+)?)/);
            var elo = el && organOf(el[1]);
            if (elo && elo.id) {
                var es = el.index + el[0].length - el[1].length, ee = phraseEnd(es);
                addDisease(es, ee, elo);
                if (a.diseases.length) { a.diseases[a.diseases.length - 1].cause = true; a.diseases[a.diseases.length - 1].elided = true; }
            }
        }
        // the words of English notes: "severe hypotonia and absent speech", "PD", "HTN" (the acronyms in capitals)
        if (english) {
            EN_DISEASE.lastIndex = 0;
            while ((m = EN_DISEASE.exec(s)) !== null) {
                var es_ = m.index, ee_ = es_ + m[0].length;
                if (m[2]) { var ac = view.original(ee_ - m[2].length, ee_); if (ac !== ac.toUpperCase() || ac.toLowerCase() !== m[2]) continue;
                    // "congenital heart defect (VSD)": the same one
                    if (/\(\s*$/.test(s.slice(0, es_)) && used.some(function (u) { return /^\s*\(\s*$/.test(s.slice(u[1], es_)); }) && /^\s*\)/.test(s.slice(ee_))) continue; }
                if (/^\s+carriers?\b/.test(s.slice(ee_))) continue;       // "SMA carrier": in the comment
                var again_ = view.original(es_, ee_).toLowerCase();
                if (a.diseases.some(function (d) { return !d.cancer && d.label.toLowerCase() === again_; }) && !ageAfter(s, ee_)) { used.push([es_, ee_]); continue; }
                addDisease(es_, ee_, null);
            }
            EN_CARRIER.lastIndex = 0;
            while ((m = EN_CARRIER.exec(s)) !== null) {
                if (!free(m.index, m.index + m[0].length) || NEGATION.test(s.slice(Math.max(0, m.index - 15), m.index))) continue;
                used.push([m.index, m.index + m[0].length]);
                a.analyses = (a.analyses || []).concat([view.original(m.index, m.index + m[0].length)]);
            }
        }
        // other diseases named without a verb: "maladie d'Alzheimer", "AVC"
        OTHER_DISEASE.lastIndex = 0;
        while ((m = OTHER_DISEASE.exec(s)) !== null) {
            // "myopathie de Duchenne", "myopathie facio-scapulo-humérale", "surdité congénitale bilatérale profonde": the whole name
            var oEnd = m.index + m[0].length;
            if (!english && /^(?:myopathie|dystrophie|epilepsie|cardiomyopathie|surdite|polykystose|leucodystrophie|drepanocytose|neurofibromatose)/.test(m[0])) {
                var named2 = s.slice(oEnd).match(/^\s+(?:de |d )([a-z][a-z-]{3,})/), more2 = s.slice(oEnd).match(/^(?:\s+(?:congenitales?|bilaterales?|unilaterales?|profondes?|severes?|moderees?|legeres?|neurosensorielles?|syndromiques?|isolees?|des ceintures|facio-?scapulo-?humerale|myotonique|mitochondriale|obstructive|homozygotes?|heterozygotes?|non syndromiques?)\b)+/);
                if (named2 && new RegExp('^[' + UP + ']').test(view.original(oEnd + named2[0].length - named2[1].length, oEnd + named2[0].length))) oEnd += named2[0].length;
                else if (more2) oEnd += more2[0].length;
            }
            // "amyotrophie spinale de type 1", "dystrophie myotonique type 2": the type said, it was left out
            var type_ = !english && s.slice(oEnd).match(/^\s+(?:de\s+)?type\s+(?:\d{1,2}[a-c]?|i{1,3}|iv|vi{0,3})(?![a-z0-9])/);
            if (type_) oEnd += type_[0].length;
            var before2 = a.diseases.length;
            addDisease(m.index, oEnd, null);
            // "épileptique", "diabétique de type 2": the disease, one with "épilepsie", "diabète de type 2" in the legend and the letter
            if (!english) for (var di = before2; di < a.diseases.length; di++) a.diseases[di].label = diseaseOfAdjective(a.diseases[di].label);
        }
        if (english) a.diseases = a.diseases.filter(function (d) { return d.cancer || d.age != null || d.year || !a.diseases.some(function (x) { return x !== d && x.age != null && x.label.toLowerCase() === d.label.toLowerCase(); }); });
        // "maladie de Raynaud", "syndrome de Marfan": any name with a capital
        if (!english) {
            var NAMED = /\b(?:maladie|syndrome) (?:de |d |du )?([a-z][a-z-]{2,}(?: et [a-z]{4,}(?=\s*(?:$|[,.;)])))?)/g;
            while ((m = NAMED.exec(s)) !== null) {
                var nameAt_ = m.index + m[0].length - m[1].length;
                if (new RegExp('^[' + UP + ']').test(view.original(nameAt_, nameAt_ + 1))) addDisease(m.index, m.index + m[0].length, null);
            }
        }
        // the comment: "(AVP, pas d'enfant)", "à 52 ans (1991) : sigmoïdectomie pour inflammation"
        a.notes = (a.analyses || []).slice();
        relapses.forEach(function (x) {
            (a.opNotes = a.opNotes || []).push(x.said);           // "Récidive à 55 ans.", alone: of the person of the sentence before (D78)
            if (a.notes.indexOf(x.said) < 0) { a.notes.push(x.said); sources.mark('=' + x.said, x.at, x.end); }
        });
        // "45 CAG repeats", "expansion de 45 répétitions CAG": with the gene named before, in the comment ("HTT 45 CAG")
        var REP = /\b(\d{1,4})\s+(?:(cag|cgg|ctg|gaa|ggggcc)(?:\s+(?:trinucleotide\s+)?(?:repeats?|repetitions?|triplets?))|(?:repeats?|repetitions?|triplets?)\s+(?:de\s+|of\s+)?(?:(?:triplets?|trinucleotides?)\s+)?(cag|cgg|ctg|gaa|ggggcc)|(cag|cgg|ctg|gaa|ggggcc))\b/g;
        while ((m = REP.exec(s)) !== null) {
            if (!free(m.index, m.index + m[0].length)) continue;
            var genes_ = view.norm.text.slice(Math.max(0, (view.offs[m.index] || 0) - 160), view.offs[m.index] || 0).match(/\b(?:htt|fmr1|dmpk|atxn\d{1,2}|cacna1a|fxn|c9orf72|tbp|cnbp|ar)\b(?=\s+(?:gene|test|analys|repeat|expansion|:)|\s*[,;:(.])|\bgene\s+(?:htt|fmr1|dmpk|atxn\d{1,2}|cacna1a|fxn|c9orf72|tbp|cnbp|ar)\b/g);
            var gene_ = genes_ ? genes_[genes_.length - 1].replace(/^gene\s+/, '').toUpperCase().replace('ORF', 'orf') + ' ' : '';
            used.push([m.index, m.index + m[0].length]);
            a.notes.push(gene_ + m[1] + ' ' + (m[2] || m[3] || m[4]).toUpperCase());
            sources.mark('=' + a.notes[a.notes.length - 1], m.index, m.index + m[0].length);
        }
        delete a.analyses;
        // the operations with a type: a note with what it says in a.ops (written in the Chirurgies tab, not in the comment)
        var op, done = [];
        // "le 12/01/2022", "en mars 2024", "(2015)"
        function opDate(from) {
            var d = dateAfter(s.slice(from)), on = !d && s.slice(from).match(/^\s*,?\s*\(?\s*(?:(?:realisee?s?|faites?|effectuee?s?|pratiquee?s?|performed|done)\s+)?(?:le |on |du |en |in )?(?=\d{1,2}(?:er)?\s*[\/ -]|(?:19|20)\d\d\b|[a-z]{3,9}\s+(?:19|20)\d\d)/);
            if (on) { d = dateAfter(' en ' + s.slice(from + on[0].length)); if (d) d.length += on[0].length - 4; }
            return d;
        }
        OPERATION.lastIndex = 0;
        while ((op = OPERATION.exec(s)) !== null) {
            var os = op.index, oe = os + op[0].length, noun = op[1], ahead = s.slice(Math.max(0, os - 60), os);
            if (/^(?:rr)?bso|^rrso|^tah/.test(noun) && !/^[A-Z]/.test(view.original(oe - op[0].length + op[0].indexOf(noun), oe))) continue;
            // "mastectomie G 45 ans", "mastectomie d'un sein": a letter alone only before a date, a stop or another operation
            var lone = op[0].match(/\s(?:d|g)$/);
            if (lone && !/^\s*(?:$|[,;.:()+]|\(?(?:a|en|le|vers)?\s*\d|(?:et|puis)\s)/.test(s.slice(oe))) oe -= lone[0].length;
            if (!free(os, oe) || NEGATION.test(ahead.slice(-15)) || (/isee?s?$/.test(noun) && /\bnon[\s-]+$/.test(ahead))) continue;
            var words = s.slice(os, oe), oAge = ageAfter(s, oe), oDate = !oAge && opDate(oe), oLabel = view.original(os, oe), oEnd2 = oAge ? oAge.end : oe;
            var planned = ahead.match(OP_NOT_DONE), plannedAfter = !planned && s.slice(oe).match(OP_NOT_DONE_AFTER);
            if (planned || plannedAfter) {      // in the comment, with the word that says so
                var from_ = planned ? os - planned[1].length : os, to_ = plannedAfter ? oe + plannedAfter[0].length : oe, pAge = ageAfter(s, to_);
                if (planned && /(?:^|\s)a\s$/.test(s.slice(0, from_)) && free(from_ - 2, from_)) from_ -= 2;            // "a refusé une mastectomie"
                if (pAge) to_ = pAge.end;
                if (!free(from_, to_)) from_ = os;
                used.push([from_, to_]);
                oLabel = view.original(from_, to_);
                (a.opNotes = a.opNotes || []).push(oLabel);
                if (a.notes.indexOf(oLabel) < 0) { a.notes.push(oLabel); sources.mark('=' + oLabel, from_, to_); }
                continue;
            }
            var one = { type: OP_TYPES.filter(function (x) { return x[0].test(noun); })[0][1] }, more = [];
            var both_ = /\b(?:double|bilat\w*)\b|^bi-?annex|bso|^rrso|\b(?:deux|2|seins|ovaires|trompes)\b/.test(words) || /^bi-?annex|bso$|^rrso$/.test(noun), right = /\b(?:droites?|dte?|d|right)\b/.test(words.replace(/\bd un\b/, '')), left = /\b(?:gauches?|gche|g|left)\b/.test(words);
            if (/^(?:hyst|col|hemi|.*colect|.*proctect|tah|.*uterus|.*colon)/.test(noun)) { if (right || left) more.push(right ? t0('droite', 'right') : t0('gauche', 'left')); }
            else if (both_ || (right && left)) one.side = 'B'; else if (right || left) one.side = right ? 'R' : 'L';
            var extent = view.original(os, oe).match(/(?:sub)?tota(?:les?|l)\b|partie(?:lles?|l)\b|partial\b/i), whole = view.original(os, oe).match(/(?:h[ée]mi-?|(?:colo-?)?procto-?|pan)colectom(?:ies?|y)|colo-?proctectom(?:ies?|y)/i);
            if (whole) more.unshift(whole[0].toLowerCase()); else if (extent) more.unshift(extent[0].toLowerCase());
            var risky = /prophyla|preventi|preventa|risk|risque|^rr/;
            if (risky.test(words) || /\b(?:chirurgies?|surgery|operations?|gestes?)\s+(?:prophylactiques?|preventives?|de (?:la )?reduction (?:de |du )(?:risque)|prophylactic)\s*:[^.;]*$/.test(s.slice(0, os)) || /\b(?:prophylactic|risk[- ]reducing|preventive) surgery\s*:[^.;]*$/.test(s.slice(0, os))) one.aim = 'risk';
            if (oAge) {
                one.age = String(oAge.age);
                oLabel += ' (' + view.original(oe, oAge.end).replace(/^[\s,(]+/, '').replace(/^(?:à|a|at|vers)\s+/i, '') + ')';
            } else if (oDate) { one.year = oDate.year; one.month = oDate.month; one.day = oDate.day; }
            var opened_ = !oAge && !oDate && ahead.match(/\b(?:a|at|vers)\s+(\d{1,3})\s*(ans?|years?)\s*(?:\(\s*((?:19|20)\d\d)\s*\))?\s*:\s*$/);
            if (opened_) { one.age = opened_[1]; used.push([os - opened_[0].length, os]); oLabel += ', ' + opened_[1] + ' ' + opened_[2] + (opened_[3] ? ' (' + opened_[3] + ')' : ''); }
            used.push([os, oe]);
            if (oAge) used.push([oe, oAge.end]);
            // why: "de réduction de risque", "pour un cancer du sein", "pour kyste"
            var past = oAge ? oAge.end : oDate ? oe + oDate.length : oe, tail = s.slice(past).match(/^\s*,?\s*\(?\s*(?:(?:a visee |dans un but |a titre |de |pour |for |as )?(?:prophylactique|preventif|preventive|prevention|(?:de |la )*reduction (?:de |du |d un )(?:son |sa )?risque|risk[- ]reduc\w+|prophyla\w+))\b/);
            if (tail) { one.aim = 'risk'; used.push([past, past + tail[0].length]); past += tail[0].length; }
            var why_ = s.slice(past).match(/^\s*,?\s*(?:pour|for)\s+(?:(?:son|sa|une?|des|d|de la|de l|la|le|l|a|an|her|his)\s+)*/);
            if (why_) {
                var ws_ = past + why_[0].length, we_ = Math.max(ws_, phraseEnd(ws_)), reason = s.slice(ws_, we_);
                if (CANCER_REASON.test(reason)) one.aim = 'treatment';
                if (oAge || oDate) { var nWhy = a.diseases.length; addDisease(ws_, we_, CANCER_REASON.test(reason) || /poly/.test(reason) ? organOf(reason) : null); a.diseases.forEach(function (d, i) { if (i >= nWhy || (d.at >= ws_ && d.at < we_)) d.why = true; }); }
                else if (reason && free(past, we_) && !organOf(reason) && !CANCER_REASON.test(reason)) {
                    oLabel += ' ' + view.original(past, we_).replace(/^[\s,]+/, ''); more.push(view.original(past, we_).replace(/^[\s,]+/, ''));
                    used.push([past, we_]); oEnd2 = we_;
                    var lateAge = ageAfter(s, we_), lateDate = !lateAge && opDate(we_);       // "ovariectomie pour kyste à 30 ans"
                    if (lateAge) { one.age = String(lateAge.age); used.push([we_, lateAge.end]); oLabel += ' (' + view.original(we_, lateAge.end).replace(/^[\s,(]+/, '').replace(/^(?:à|a|at|vers)\s+/i, '') + ')'; oEnd2 = lateAge.end; }
                    else if (lateDate) { one.year = lateDate.year; one.month = lateDate.month; one.day = lateDate.day; }
                }
            }
            if (more.length) one.note = more.join(', ').replace(/(colectom[a-z]+), (droite|gauche|right|left)$/i, '$1 $2');
            // "hystérectomie totale avec annexectomie bilatérale en juillet 2024": the same day
            var last = done[done.length - 1], link = last && last.op.age == null && !last.op.year && (one.age != null || one.year) && s.slice(last.end, os).match(/^\s*(?:(avec|with|\/|-)|et|and)\s*(?:une?\s+|a\s+)?$/);
            if (link && (link[1] || (last.op.aim || one.aim) === one.aim)) {
                ['age', 'year', 'month', 'day'].forEach(function (k) { if (one[k] != null) last.op[k] = one[k]; });
                if (link[1] && !last.op.aim && one.aim) last.op.aim = one.aim;
            }
            done.push({ op: one, end: oe });
            a.ops = a.ops || {}; a.ops[oLabel] = one;
            (a.opNotes = a.opNotes || []).push(oLabel);
            if (a.notes.indexOf(oLabel) < 0) { a.notes.push(oLabel); sources.mark('=' + oLabel, os, oEnd2); }
        }
        NOTE_WORD.lastIndex = 0;
        while ((m = NOTE_WORD.exec(s)) !== null) {
            var ns = m.index, ne = m.index + m[0].length;
            if (!free(ns, ne) || NEGATION.test(s.slice(Math.max(0, ns - 15), ns)) || (english && /^(?:defib|pace)/.test(m[0]))) continue;
            var label = view.original(ns, ne), nAge = ageAfter(s, ne);
            if (/^mort subite$/.test(m[0]) && !/mort subite/i.test(label)) label = 'mort subite';           // written "décédé subitement"
            var opened = !nAge && s.slice(Math.max(0, ns - 30), ns).match(/\b(?:a|at|vers)\s+(\d{1,3})\s*(ans?|years?)\s*(?:\(\s*((?:19|20)\d\d)\s*\))?\s*:\s*$/);
            // "décédé de mort subite à 39 ans": 39 ans is the age at death, said there
            if (nAge && /^mort subite(?! (?:inexpliquee )?du nourrisson)/.test(m[0])) used.push([ne, nAge.end]);
            else if (nAge) {
                used.push([ne, nAge.end]);
                label += ' (' + view.original(ne, nAge.end).replace(/^[\s,(]+/, '').replace(/^(?:à|a|at|vers)\s+/i, '') + ')';
                var why = s.slice(nAge.end).match(/^\s*,?\s*(?:pour|for)\s+(?:(?:une?|des|d|de la|de l|a|an)\s+)?/);
                if (why) { var ws = nAge.end + why[0].length; addDisease(ws, phraseEnd(ws), organOf(s.slice(ws, phraseEnd(ws)))); }
            }
            else if (opened) { used.push([ns - opened[0].length, ns]); label += ', ' + opened[1] + ' ' + opened[2] + (opened[3] ? ' (' + opened[3] + ')' : ''); }
            used.push([ns, ne]);
            // "suicide en 2011": the year of the death; "transplantation rénale en 2001": as written
            var nYear = !nAge && !opened && s.slice(ne).match(YEAR_AFTER);
            if (nYear && /^(?:suicide|autolyse)$/.test(m[0])) { a.deceased = true; if (a.deathYear == null) a.deathYear = +nYear[1]; used.push([ne, ne + nYear[0].length]); }
            else if (nYear && /^(?:transplantation|greffe)/.test(m[0])) { label += ' ' + view.original(ne, ne + nYear[0].length).replace(/^[\s,]+/, ''); used.push([ne, ne + nYear[0].length]); }
            if (nAge && a.deceased && a.deathAge == null && !/ectom|transplant|greffe|tentative|attempt/.test(m[0])) a.deathAge = ageAfter(s, ne).age;   // "mort dans un accident de moto à 25 ans"
            if (/^(?:mort subite|msn)/.test(m[0])) a.deceased = true;                      // "mort subite du nourrisson": dead, said in the comment
            if (label && a.notes.indexOf(label) < 0) { a.notes.push(label); sources.mark('=' + label, opened ? ns - opened[0].length : ns, nAge ? nAge.end : nYear ? ne + nYear[0].length : ne); }
        }
        // "dialysée depuis l'âge de 52 ans", "greffée à 56 ans": in the comment, not the age today
        var TREATED = /\b(?:dialyse|greffe|transplante|appareille|implante|[a-z]+ectomise)e?s?(?:\s+(?:d|de|du|des|un|une|renale?|cardiaque|hepatique|rein|foie|coeur|poumons?)\b){0,3}\s+(?:a|vers|depuis)\s+(?:l age de\s+)?\d{1,3}\s*ans\b/g;
        while (!english && (m = TREATED.exec(s)) !== null) {
            if (!free(m.index, m.index + m[0].length) || NEGATION.test(s.slice(Math.max(0, m.index - 15), m.index)) || /depuis \d/.test(m[0])) continue;
            used.push([m.index, m.index + m[0].length]);
            var treated = view.original(m.index, m.index + m[0].length);
            if (a.notes.indexOf(treated) < 0) { a.notes.push(treated); sources.mark('=' + treated, m.index, m.index + m[0].length); }
        }
        // "dialysé depuis 2 ans pour la même chose", "la même maladie": the disease named just before (in the parse)
        var sameAs = s.match(/\b(?:la meme (?:chose|maladie|pathologie|atteinte|affection)|le meme probleme|the same (?:thing|disease|condition|problem)|similarly affected|(?:is |was |are |were )?(?:also |equally )affected(?: too| as well)?(?!\s+(?:with|by|and))|affected (?:too|as well)|(?<=\b(?:had|has) )(?:it|one)(?: too| as well)?(?=\s*(?:at|aged|too|as well|[,;.)]|$)))\b/);
        if (sameAs && free(sameAs.index, sameAs.index + sameAs[0].length) && !NEGATION.test(s.slice(Math.max(0, sameAs.index - 15), sameAs.index))) {
            a.sameDisease = true; used.push([sameAs.index, sameAs.index + sameAs[0].length]);
            var itAge = /^(?:it|one)\b/.test(sameAs[0]) && ageAfter(s, sameAs.index + sameAs[0].length);         // "my nan had it at 60"
            if (itAge) { a.sameAge = itAge.age; used.push([sameAs.index + sameAs[0].length, itAge.end]); }
        }
        // "présente le même tableau", "les mêmes symptômes": all that was said of the person before
        var sameAll = !english && s.match(/\b(?:(?:le|un|du) (?:meme tableau|tableau (?:similaire|identique|semblable|comparable))(?: clinique)?|(?:les|des) (?:memes (?:symptomes|troubles|signes|anomalies|difficultes)|(?:symptomes|troubles|signes|anomalies|difficultes) (?:similaires|identiques|semblables|comparables)))\b/);
        if (sameAll && free(sameAll.index, sameAll.index + sameAll[0].length) && !NEGATION.test(s.slice(Math.max(0, sameAll.index - 15), sameAll.index))) {
            a.sameDiseases = view.original(sameAll.index, sameAll.index + sameAll[0].length); used.push([sameAll.index, sameAll.index + sameAll[0].length]);
            sources.mark('sameDiseases', sameAll.index, sameAll.index + sameAll[0].length);
        }
        // "Son père est atteint", "l'une est atteinte depuis l'âge de 50 ans", no disease said: the one of the family (D52, in the parse)
        var ill = !english && !a.sameDisease && s.match(/(?:^|[\s,(])((?:est|etait|sont|etaient|serait|seraient|aussi|egalement)\s+(?:(?:lui|elle|eux)(?:-meme)?s?\s+)?(?:(?:aussi|egalement|probablement|cliniquement)\s+)?atteinte?s?|(?<=^\s*|[,(]\s*|\bans\s+)atteinte?s?(?=\s*(?:$|[,;)])))\b(?!\s+(?:d|de|du|des|par|au|aux)\b)/);
        if (ill && !/\b(?:n|ne|pas|non|jamais|ni|si|cancer|cas)\s*$/.test(s.slice(Math.max(0, ill.index - 8), ill.index + ill[0].length - ill[1].length)) && !/^\s*(?:pas|non|jamais)\b/.test(s.slice(ill.index + ill[0].length))) {
            var illAt = ill.index + ill[0].length - ill[1].length, illEnd = ill.index + ill[0].length;
            if (free(illAt, illEnd)) {
                a.affected = { age: null };
                var illAge = ageAfter(s, illEnd), illOnset = !illAge && s.slice(illEnd).match(ONSET);
                if (illAge) { a.affected.age = illAge.age; illEnd = illAge.end; } else if (illOnset) { a.affected.age = +illOnset[1]; illEnd += illOnset[0].length; }
                used.push([illAt, illEnd]);
                sources.mark('affected', illAt, illEnd);
                // "est atteinte (cataracte à 40 ans, myotonie)": her signs; 40 years is not her age
                var signs = s.slice(illEnd).match(/^\s*\(([^()]{3,120})\)/), signAt = signs && illEnd + signs[0].indexOf('(') + 1;
                if (signs) a.affected.signs = view.placesOf(illEnd, illEnd + signs[0].length);
                // "(diagnostic à 52 ans)": the age of the disease
                var foundAt = signs && a.affected.age == null && signs[1].match(/(?:^|[,;]\s*)(?:diagnosti\w*|debut\w*|decouverte?)\s+(?:a|vers|des)\s+(?:l age de\s+)?(\d{1,3})\s*ans\b/);
                if (foundAt) { a.affected.age = +foundAt[1]; used.push([signAt + foundAt.index, signAt + foundAt.index + foundAt[0].length]); }
                (signs ? signs[1].match(/(?:(?!,|;|\set\s)[^])+/g) || [] : []).forEach(function (piece) {
                    var at_ = s.indexOf(piece, signAt), cut_ = piece.match(/^(?:\s|et\s|un\s|une\s|des\s)*/)[0].length;
                    signAt = at_ + piece.length;
                    var name_ = piece.slice(cut_).replace(/\s+(?:(?:diagnostiquee?s?|operee?s?|apparue?s?)\s+)?(?:a|vers|des|depuis|en)\s+(?:l age de\s+)?\d[^]*$/, '').trim();
                    if (!/^[a-z][a-z' -]{3,50}$/.test(name_) || NOT_A_DISEASE.test(name_) || NOT_DISEASE_WORDS.test(name_)
                        || /^(?:diagnosti|debut|depuis|forme|stade|confirm|genotyp|mutation|variant|test|suivi|traite|premier|apparition|decede|cliniquement|moderee?|severe|legere)/.test(name_)) return;
                    var n_ = a.diseases.length;
                    addDisease(at_ + cut_, at_ + cut_ + name_.length, null);
                    a.diseases.slice(n_).forEach(function (d) { d.sign = true; });
                });
            }
        }
        // other diseases, after a verb: "atteint d'une myopathie", "a eu un AVC", "décédé d'une crise cardiaque"
        TRIGGER.lastIndex = 0;
        while ((m = TRIGGER.exec(s)) !== null) {
            var from = m.index + m[0].length, art = s.slice(from).match(ARTICLE);
            var ps = from + (art ? art[0].length : s.slice(from).match(/^\s*/)[0].length), pe = phraseEnd(ps);
            if (s.slice(from, ps).indexOf('\u00a0') >= 0) continue;            // "présentant une perte de MLH1": a result of the tumour, taken out
            var words = s.slice(ps, pe).trim();
            // "with progressive gait ataxia, slurred speech and nystagmus": the first read already, the rest of the list still to read
            var readAlready = english && words && m[0] === 'with' && !free(ps, pe);
            if (!readAlready) if (!words || words.length > 60 || NOT_A_DISEASE.test(words) || !free(ps, pe)) continue;
            if (english && EN_NOT_DISEASES.test(words)) continue;
            // "ne présente pas de pathologie cancéreuse", "n'a eu aucun cancer"
            if (/^(?:pas|plus|aucun\w*|jamais|ni|no|not|never|nothing)\b/.test(words) || /\bn(?:e|')?\s*$/.test(s.slice(Math.max(0, m.index - 3), m.index))) continue;
            var named_ = /^(?:problemes?|soucis?|ennuis?|troubles?|problems?|issues?)\s+(?:de|d|du|des|aux|au|with)\s/.test(words) && s.slice(pe).match(/^\s*\(\s*([a-z][a-z -]{3,40}?)\s*\)/);
            if (named_) { var ns_ = pe + s.slice(pe).indexOf(named_[1]); used.push([ps, pe]); addDisease(ns_, ns_ + named_[1].length, null); continue; }
            var dEnd = readAlready ? pe : addDisease(ps, pe, null);
            // "avec severe intellectual disability et hypotonia": each of them
            while (dEnd && /^(?:avec|with)$/.test(m[0])) {
                var more2 = s.slice(dEnd).match(/^\s*(?:et|and|,)\s+(?!(?:un|une|des|son|sa|ses|le|la|les|l|a|an|the|his|her|qui|who|il|elle|he|she)\b)(?=[a-z])/);
                if (!more2) break;
                var ms = dEnd + more2[0].length, me = phraseEnd(ms), mw = s.slice(ms, me).trim();
                if (!mw || mw.length > 60 || NOT_A_DISEASE.test(mw) || (english && (EN_NOT_DISEASES.test(mw) || /^(?:has|had|is|was|wears|uses|needs|takes|lives|works|walks|attends|now|then|mild|healthy|well|alive)\b/.test(mw)))) break;
                dEnd = english && !free(ms, me) ? me : addDisease(ms, me, null);
            }
        }
        // "Maladie de Raynaud chez sa mère", "PR séronégative chez la mère": as written, when nothing was read in those words
        if (lead) unnamedDiseases(lead);
        // "Mother (71, alive)", "Dad 31, healthy", "Tante (52)": the number right after the relative, said without "ans"
        var kinAge = afterKin && a.age == null && s.match(/^\s*[,:(–-]?\s*(?:(?:now|aged?|alive|living|deceased|decedee?|dcd)\s*,?\s*)?(\d{1,3})\s*(?=$|[;)]|,(?!\s*(?:and\s+)?\d{1,3}\b)|[–-]\s|(?:and|et|with|is|has|had|ok|okay|healthy|well|fine|alive|unaffected|living|no)\b)/);
        // "mum 77 wel", "brother 48 polyps"
        if (!kinAge && english && afterKin && a.age == null) kinAge = s.match(/^\s*[,:(–-]?\s*(1[6-9]|[2-9]\d)\s+(?!(?:brothers?|sisters?|sons?|daughters?|children|kids|aunts?|uncles?|siblings?|weeks?|days?|months?|cm|kg|mg|times|cancers?|other|more|of|or|years?|yo)\b)(?=[a-z])/);
        if (kinAge && free(kinAge.index, kinAge.index + kinAge[0].length) && +kinAge[1] > 0 && +kinAge[1] < 111 && !(+kinAge[1] < 10 && /\d\s*(?:ans?|yo|years?)\b/.test(s.slice(kinAge[0].length)))) {
            // "His older brother (64) … passed away at 61": the age at death is written
            if (a.deceased) { if (a.deathAge == null) a.deathAge = +kinAge[1]; } else a.age = +kinAge[1];
            used.push([kinAge.index, kinAge.index + kinAge[0].length]);
        }
        // "his brother Sam, 12, had …", "sister Claire (45)": after the name
        var nameAge = english && afterKin && a.age == null && s.match(/^\s*([a-z][a-z'-]+)\s*(?:,\s*(\d{1,3})\s*(?=,|$)|\(\s*(\d{1,3})\s*(?=[,)]))/);
        if (nameAge && /^[A-Z]/.test(view.original(s.indexOf(nameAge[1]), s.indexOf(nameAge[1]) + nameAge[1].length)) && free(nameAge.index, nameAge.index + nameAge[0].length)) {
            var na = +(nameAge[2] || nameAge[3]);
            if (na > 0 && na < 111) { if (a.deceased) { if (a.deathAge == null) a.deathAge = na; } else a.age = na; used.push([nameAge.index, nameAge.index + nameAge[0].length]); }
        }
        // "encore en vie âgé de 77, hypertendu": without "ans"
        var bareAge = !english && a.age == null && s.match(/\bagee? de (\d{1,3})(?=\s*(?:[,;)]|$))/);
        if (bareAge && +bareAge[1] < 111 && free(bareAge.index, bareAge.index + bareAge[0].length)) {
            if (a.deceased) { if (a.deathAge == null) a.deathAge = +bareAge[1]; } else a.age = +bareAge[1];
            used.push([bareAge.index, bareAge.index + bareAge[0].length]);
        }
        // age: "45 ans", "âgée de 45 ans"
        AGE_ALONE.lastIndex = 0;
        while ((m = AGE_ALONE.exec(s)) !== null) {
            if (!free(m.index, m.index + m[0].length)) continue;
            if (/\b(?:depuis|pendant|il y a|durant|since|for)\s+(?:(?:environ|pres de|plus de|moins de|maintenant|au moins)\s+)*(?:l age de\s+|l\s+)?$/.test(s.slice(Math.max(0, m.index - 36), m.index))) continue;   // "dialysé depuis 2 ans"
            // "Mère réglée à 12 ans", "puberté vers 14 ans", "ménopausée à 50 ans"
            if (!english && /\b(?:reglee?s?|regles|menarche|puberte|menopause\w*|marche acquise|marche)\s+(?:spontanement\s+)?(?:a|vers)\s+(?:l age de\s+)?$/.test(s.slice(Math.max(0, m.index - 45), m.index))) { used.push([m.index, m.index + m[0].length]); continue; }
            // "greffée à 56 ans", "opérée d'un goitre à 50 ans": when it was done, not the age today
            if (!english && /\b(?:greffee?|dialysee?|operee?|transplantee?|appareillee?|implantee?|amputee?|hospitalisee?|hysterectomisee?|stentee?|pontee?)s?\b[^,;]{0,40}\b(?:a|vers)\s+(?:l age de\s+|l\s+)?$/.test(s.slice(Math.max(0, m.index - 70), m.index))) { used.push([m.index, m.index + m[0].length]); continue; }
            // "chez ce patient de plus de 60 ans", "demi-dose si âge > 80 ans": not the age of the index case (of a relative: "décédé à plus de 80 ans", as before)
            if (own && /(?:\b(?:plus de|moins de|superieur a|inferieur a|jusqu a|pres de)\s+|[<>]\s*)$/.test(s.slice(Math.max(0, m.index - 16), m.index))) continue;
            var n = parseInt(m[1], 10);
            if (!(n >= 0 && n < 120)) continue;
            if (a.deceased && a.deathAge == null) a.deathAge = n;
            else if (a.age == null) a.age = n;
            used.push([m.index, m.index + m[0].length]);
        }
        var WA = new RegExp('\\b(?:(?:agee?s?|age)\\s+de\\s+|de\\s+|a\\s+|(?:l age de)\\s+)?(' + WORD_AGE + '|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|dix-sept|dix-huit|dix-neuf)\\s+(?:ans|an|printemps)\\b', 'g'), wm;
        while ((wm = WA.exec(s)) !== null) {
            if (!free(wm.index, wm.index + wm[0].length)) continue;
            var wn = wordAge(wm[1]) || toNumber(wm[1]) || UNITS_[wm[1]] || 0;
            if (!(wn > 0 && wn < 120)) continue;
            if (a.deceased && a.deathAge == null) a.deathAge = wn; else if (a.age == null) a.age = wn; else continue;
            used.push([wm.index, wm.index + wm[0].length]);
        }
        var agedN = a.age == null && s.match(/\baged\s+(\d{1,3})\b(?!\s*(?:years?|y|yo)\b)/);
        if (agedN && free(agedN.index, agedN.index + agedN[0].length) && +agedN[1] < 120) {
            if (a.deceased && a.deathAge == null) a.deathAge = +agedN[1]; else a.age = +agedN[1];
            used.push([agedN.index, agedN.index + agedN[0].length]);
        }
        var bareAge = a.age == null && !a.deceased && s.match(/(?:^|[:,]|^\s*[-–—])\s*(\d{1,3})\s*(?:,\s*(?:well|healthy|alive|en bonne sante|bien portante?|va bien|ras)\s*)?$/);
        if (bareAge && free(bareAge.index, s.length) && +bareAge[1] > 0 && +bareAge[1] < 110) { a.age = +bareAge[1]; used.push([bareAge.index, s.length]); }
        // "Her mother, 72, had breast cancer", "Mère, 72, …"; "alive and well at 72", "alive 70", "is now 84"
        var letter = english && s.match(/^[^;]{0,40}?\b\d{1,3} yo (male|female)\b/);
        if (letter) a.sexLetter = letter[1] === 'male' ? 'M' : 'F';
        var commaAge = a.age == null && !a.deceased && s.match(/^\s*,\s*(\d{1,3})\s*,(?!\s*\d)/);
        if (commaAge && free(commaAge.index, commaAge.index + commaAge[0].length) && +commaAge[1] > 0 && +commaAge[1] < 110) { a.age = +commaAge[1]; used.push([commaAge.index, commaAge.index + commaAge[0].length]); }
        var aliveAge = a.age == null && !a.deceased && s.match(/\b(?:alive|living|well|healthy|unaffected|now|currently)\s*,?\s*(?:(?:at|aged?)\s+)?(?:(?:the )?age (?:of )?)?(\d{1,3})(?=\s*(?:$|[,;.)]|years?\b|yo\b|and\b|with\b))/);   // not "well, 3 children"
        if (aliveAge && free(aliveAge.index, aliveAge.index + aliveAge[0].length) && +aliveAge[1] > 0 && +aliveAge[1] < 120) { a.age = +aliveAge[1]; used.push([aliveAge.index, aliveAge.index + aliveAge[0].length]); }
        var isAge = a.age == null && !a.deceased && s.match(/\b(?:is|est)\s+(\d{1,3})\b(?=\s*(?:$|,|and|et|\.|now\b|with\b))/);
        if (isAge && free(isAge.index, isAge.index + isAge[0].length) && +isAge[1] < 120) a.age = +isAge[1];
        if (a.columnAge && a.deceased && a.deathAge == null) { a.deathAge = a.age; a.age = null; }   // "Oncle mat. M 60 Décédé"
        a.diseases.sort(function (x, y) { return x.at - y.at; });
        // "(décédés), lui d'un infarctus à 80 ans": the cause of the death said just before (D1, in the merge)
        if (/^\s*,?\s*(?:d|de|du|des|of|from)\s/.test(s) && a.diseases.length && a.diseases[0].at <= 14) { a.diseases[0].elided = true; a.diseases[0].cause = true; }
        // the disease that caused the death: its age is the age at death, and the other way round (D1)
        if (a.causeAt != null) {
            // (after a comma, only a cancer or a sudden event: "décédé à 79 ans, maladie d'Alzheimer" did not start then)
            var cd = a.diseases.filter(function (d) { return d.at >= a.causeAt && d.at - a.causeAt <= (a.causeNext ? 0 : 25)
                && (!a.causeNext || d.cancer || new RegExp('^(?:' + CANCER_WORD.source + ')').test(normalise(d.label).text) || /^(?:infarctus|avc|accident|crise cardiaque|arret cardiaque|embolie|heart attack|stroke|mi$)/.test(normalise(d.label).text)); })[0];
            if (cd) cd.cause = true;
            if (cd && cd.age == null && a.deathAge != null) {
                // "décédée à 54 ans d'un cancer du sein bilatéral": both
                a.diseases.forEach(function (d) { if (d.at === cd.at && d.age == null) { d.age = a.deathAge; d.fromDeath = true; } });
            }
            else if (cd && cd.age != null && a.deathAge == null && !cd.year) a.deathAge = cd.age;
        }
        delete a.causeAt; delete a.causeNext;
        // "cancer du sein à 50 ans, décédée à 60 ans de ce cancer du sein": one cancer
        // "décédée à 57 ans de ce cancer", "des suites de sa maladie": the one said before (in the merge)
        a.diseases.forEach(function (d) { if (d.cause && !d.cancer && /^(?:cancers?|k|tumeurs?|tumou?rs?|maladie|disease|illness)$/i.test(d.label) && /\b(?:ce|cette|son|sa|this|that|his|her)\s+$/.test(s.slice(0, d.at))) d.already = true; });
        a.diseases = a.diseases.filter(function (d, i) { return !(d.cause && sameCancerBefore(a.diseases.slice(0, i), d)); });
        // "L'examen de la tumeur montrait une instabilité", "tumeur MMR stable": the tumour of the cancer, not one more disease
        if (facts.length) a.diseases = a.diseases.filter(function (d) { return d.cancer || d.age != null || d.year || !/^(?:la |une |the )?(?:tumeur|tumou?r)s?(?:\s+(?:montr\w*|present\w*|retrouv\w*|est|etait|was|is|were|show\w*|avec|with|une?|a|testing|tests?|analysis|sample))*\s*$/.test(normalise(d.label).text); });
        // each fact of a tumour, with the cancer said just before; the only one of these words when it comes first
        if (facts.length) {
            var own_ = a.diseases.filter(isCancer), plural = /\b(?:tous (?:les )?deux|toutes (?:les )?deux|les deux (?:tumeurs|cancers)|both)\b/.test(s);
            facts.forEach(function (x) {
                var said = own_.filter(function (d) { return d.at < x.start; }), of_ = own_.length === 1 ? own_[0] : said[said.length - 1], fact = { k: x.k, v: x.v, words: x.words, src: x.src };
                // "un cancer du côlon à 50 ans et un cancer de l'endomètre à 55 ans ; tumeur MSI": which one is not said
                if (of_ && own_.length > 1 && (plural || /[;.\n]/.test(s.slice(of_.at, x.start)))) of_ = null;
                if (of_) (of_.facts = of_.facts || []).push(fact); else (a.facts = a.facts || []).push(fact);
            });
        }
        // the polyps counted: their words, with the disease "polypes" or alone
        POLYPS.lastIndex = 0;
        while ((m = POLYPS.exec(s)) !== null) {
            var pAt = m.index + m[0].match(/^\s*/)[0].length, pEnd = m.index + m[0].length;
            if (NEGATION.test(s.slice(Math.max(0, pAt - 15), pAt)) || /^\s*(?:nasa|nasosin|uterin|endometria|endocervic|vesicul|gallbladder|des cordes|du col|de l endometre|hypophys|pituitar|thyroid|parathyroid|surren|adrenal|hepati|mammair|prostat|de (?:l )?hypophyse|de la (?:thyroide|prostate|vesicule))/.test(s.slice(pEnd))) continue;
            // "brother 48 polyps": his age; "1 polype": nothing more than the disease
            var many_ = m[0].match(/\d{1,4}/);
            if (many_ && (+many_[0] < 2 || !free(m.index + many_.index, m.index + many_.index + many_[0].length))) continue;
            // "deux adénomes": of the colon only when the colon is there
            if (/^aden/.test(m[1]) && !/polyp|colos|coli|colon|colo-?rect|colect|rect(?:um|al|aux)|fap\b|paf\b|adenomat/.test(view.norm.text.slice(Math.max(0, (view.offs[pAt] || 0) - 200), view.offs[pEnd - 1] + 1))) continue;
            var pWords = view.original(pAt, pEnd).trim();
            // "12 polypes dont 3 festonnés": cut at "dont"
            var on_ = view.norm.text.slice((view.offs[pEnd - 1] || 0) + 1), dont = !/\bdont\b/.test(m[0]) && on_.match(new RegExp('^\\s+(?:dont|including)\\s+(?:\\d{1,3}|une?|deux|trois)(?:\\s+' + POLYP_KIND + '(?![a-z]))+'));
            if (dont) pWords += ' ' + dont[0].trim().replace(/^[^]*$/, function () { var o_ = view.offs[pEnd - 1] + 1; return view.norm.src.slice(view.norm.map[o_], view.norm.map[o_ + dont[0].length - 1] + 1).trim(); });
            a.polyps = a.polyps ? (a.polyps.indexOf(pWords) < 0 ? a.polyps + ' ; ' + pWords : a.polyps) : pWords;
            sources.mark('polyps', pAt, pEnd);
            // "a eu une dizaine d'adénomes coliques": the disease of the list, not these words
            a.diseases.forEach(function (d) { if (!d.cancer && d.at >= pAt - 4 && d.at < pEnd && /ad[ée]nom/i.test(d.label)) { d.cancer = 'polyps'; d.label = 'polypes'; } });
        }
        a.diseases.forEach(function (d) { delete d.at; delete d.end_; });
        // the HPO signs read in this piece of text (parseFamilyText with a phenotype engine): this person's
        if (view.norm.hpo && view.norm.hpo.length) {
            var mine = view.sourceRanges();
            a.hpo = view.norm.hpo.filter(function (sp) {
                return mine.some(function (r) { return sp.start >= r[0] && sp.end <= r[1] + 1; });
            });
        }
        // "en bonne santé", "RAS", "healthy": no known disease; "pas de cancer", "indemne de tout cancer": no cancer (D105)
        if (!a.diseases.length) {
            if ((english ? WELL_EN : WELL_FR).test(s)) a.well = 'disease';
            else if ((english ? NO_CANCER_EN : NO_CANCER_FR).test(s)) a.well = 'cancer';
        }
        a.src = sources.end();
        return a;
    }
    var WELL_FR = /(?<!\b(?:pas|plus|non)\s(?:en\s)?)\b(?:(?:en )?(?:tres )?bonne sante(?! avant)|bien portante?s?|saine?s?(?= ?(?:$|[,;.)]|et\b|porteu|conduct))|va(?:nt)? bien|vont bien|r\.?a\.?s\b\.?|indemnes?(?! (?:de|d)\b)|asymptomatiques?|sans (?:aucun )?(?:antecedents?|maladie|pathologie)(?: (?:particuliere?s?|notables?|medica(?:l|ux)|connue?s?))*(?= ?(?:$|[,;.)]))|(?:pas d|aucune?) ?(?:antecedents?|maladie|pathologie|probleme de sante)(?: (?:particuliere?s?|notables?|medica(?:l|ux)|connue?s?))*(?= ?(?:$|[,;.)])))/;
    var NO_CANCER_FR = /\b(?:indemnes? (?:de tout|de|d) ?(?:cancers?|pathologies? cancereuses?|neoplasies?)|(?:pas de|aucun|sans|n a jamais eu de|pas eu de) (?:cancers?|pathologies? cancereuses?)(?= ?(?:$|[,;.)]|connus?)))/;
    var WELL_EN = /(?<!\b(?:not|un)\s?)\b(?:healthy|unaffected|asymptomatic|(?:alive and |fit and |is |are |, ?)well(?= ?(?:$|[,;.)]|at\b|and\b))|(?:in )?good health|no (?:known |significant |notable |relevant )*(?:medical (?:history|problems?|issues?)|health (?:problems?|issues?)|diseases?)(?= ?(?:$|[,;.)])))/;
    var NO_CANCER_EN = /\b(?:(?:no|never had|without)(?: any| known| history of)* cancers?|cancer[- ]free)(?= ?(?:$|[,;.)]))/;

    function hasAttributes(a) { return !!a.polyps || !!a.facts || !!a.bornDead || !!a.carrier || !!a.onlyChild || (a.hpo || []).length > 0 || a.deceased || a.adopted || a.miscarriages || (a.terminations && a.terminations.length) || (a.stillbirths && a.stillbirths.length) || (a.pregnancies && a.pregnancies.length) || a.age != null || a.yob != null || a.civil || a.diseases.length > 0 || (a.genes || []).length > 0 || (a.notes || []).length > 0; }
    // the cancer that caused the death, when it was said before: the same one, not a second ("Elle a eu un cancer du sein à 50 ans.
    // Elle est décédée à 60 ans de son cancer du sein.")
    function sameCancerBefore(list, d) {
        if (!d.cancer || !d.cause || d.year || (d.age != null && !d.fromDeath)) return false;
        var first = list.filter(function (x) { return x.cancer === d.cancer; })[0];
        if (!first) return false;
        if (first.age == null && !first.year) { first.age = d.age; first.cause = true; }
        return true;
    }
    function merge(into, a) {
        if (into.diseases.length) a.diseases = a.diseases.filter(function (d) { return !d.already || !into.diseases.some(function (x) { return x.cancer || !/cancer|tum/i.test(d.label); }); });
        if (a.diseases.some(function (d) { return d.cancer; }))
            into.diseases = into.diseases.filter(function (d) { return d.cancer || !/^(?:cancers?|k|tumeurs?|tumou?rs?|néo|neo)$/i.test(d.label); });
        // "Cancer du côlon chez sa mère à 45 ans. … Antécédent de cancer colique chez sa mère à 45 ans": the same cancer, said again
        a.diseases = a.diseases.filter(function (d) {
            var same = d.cancer && d.age != null && into.diseases.filter(function (x) { return x.cancer === d.cancer && x.age === d.age; })[0];
            if (same && d.facts) same.facts = (same.facts || []).concat(d.facts);
            return !same;
        });
        // "30yo F with ataxia. … Ataxia since childhood.": said again, not one more
        var saidBefore = into.diseases.slice(), label_ = function (d) { return String(d.label || '').toLowerCase().trim(); };
        a.diseases = a.diseases.filter(function (d) { return d.cancer || d.age != null || d.year || !saidBefore.some(function (x) { return !x.cancer && label_(x) === label_(d); }); });
        // "… dans le contexte d'un cancer du côlon. Histoire personnelle : 2019 (47 ans) : cancer du côlon": one cancer, with its date
        a.diseases = a.diseases.filter(function (d) {
            var dated = function (x) { return x.age != null || x.year; }, organ_ = function (x) { return String(x.cancer || '').replace(/2$/, ''); };
            if (!d.cancer) return true;
            if (d.reason && !dated(d) && into.diseases.some(function (x) { return organ_(x) === organ_(d); })) return false;
            // told again in the personal history without its date: still one
            var again = d.personal && !dated(d) && into.diseases.filter(function (x) { return x.cancer === d.cancer && !dated(x) && x.reason; })[0];
            if (again) { if (d.facts) again.facts = (again.facts || []).concat(d.facts); delete again.reason; return false; }
            var told = dated(d) && into.diseases.filter(function (x) { return x.cancer === d.cancer && !dated(x) && (x.reason || d.personal); })[0];
            if (!told) return true;
            ['age', 'year', 'month', 'day', 'src', 'recent'].forEach(function (k) { if (d[k] != null) told[k] = d[k]; });
            if (d.facts) told.facts = (told.facts || []).concat(d.facts);
            delete told.reason;
            return false;
        });
        a.diseases.forEach(function (d) { if (!sameCancerBefore(into.diseases, d)) into.diseases.push(JSON.parse(JSON.stringify(d))); });
        if (a.diseases.some(function (d) { return d.elided && d.age != null; }) && into.deceased && into.deathAge == null)
            into.deathAge = a.diseases.filter(function (d) { return d.elided && d.age != null; })[0].age;   // D1
        (a.genes || []).forEach(function (g) { into.genes = into.genes || []; if (into.genes.indexOf(g) < 0) into.genes.push(g); });
        if (a.carrier) into.carrier = a.carrier;
        if (a.well && into.well !== 'disease') into.well = a.well;
        if (a.onlyChild) into.onlyChild = true;
        if (a.receptors) into.receptors = Object.assign({}, into.receptors, a.receptors);
        (a.notes || []).forEach(function (g) { into.notes = into.notes || []; if (into.notes.indexOf(g) < 0) into.notes.push(g); });
        if (a.ops) into.ops = Object.assign({}, into.ops, a.ops);
        if (a.facts) into.facts = (into.facts || []).concat(a.facts);
        if (a.polyps && (!into.polyps || into.polyps.indexOf(a.polyps) < 0)) into.polyps = (into.polyps ? into.polyps + ' ; ' : '') + a.polyps;
        (a.hpo || []).forEach(function (sp) { into.hpo = into.hpo || []; if (into.hpo.indexOf(sp) < 0) into.hpo.push(sp); });
        if (a.dbirth) { into.dbirth = a.dbirth; into.bday = a.bday; into.bmonth = a.bmonth; }
        if (a.deceased) into.deceased = true;
        if (a.bornDead) into.bornDead = a.bornDead;
        if (a.adopted) into.adopted = true;
        if (a.miscarriages) into.miscarriages = (into.miscarriages || 0) + a.miscarriages;
        if (a.terminations) into.terminations = (into.terminations || []).concat(a.terminations);
        if (a.stillbirths) into.stillbirths = (into.stillbirths || []).concat(a.stillbirths);
        if (a.pregnancies && !into.pregnancies) into.pregnancies = a.pregnancies;
        if (a.deathAge != null) { into.deathAge = a.deathAge; into.deathMonths = a.deathMonths; into.deathWhen = a.deathWhen; }
        if (a.deathYear != null) into.deathYear = a.deathYear;
        if (a.age != null) into.age = a.age;
        if (a.yob != null) into.yob = a.yob;
        if (a.civil && !into.civil) into.civil = a.civil;
        if (!a.src) return;
        var to = into.src = into.src || { where: [] };
        to.where = to.where.concat(a.src.where || []);
        TRACKED.forEach(function (k) {
            if (a[k] == null || a[k] === false) return;
            if (k === 'miscarriages' && to[k]) to[k] = to[k].concat(a.src[k] || []);
            else if (a.src[k] || !to[k]) to[k] = a.src[k] || a.src.where;       // the last one said, as for the value
        });
        Object.keys(a.src).forEach(function (k) { if ((k[0] === '=' || k === 'carrier' || k === 'receptors' || k === 'polyps') && !to[k]) to[k] = a.src[k]; });
    }

    // ---- where a value was read: a place that holds it, or the nearest one that does among the words about the person
    // 45: "45", "quarante-cinq", "forty five", and for a decade (D9) "la quarantaine", "her mid-forties"
    var ONES_FR = ['', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
    var ONES_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var TENS_FR = { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante', 7: 'soixante', 8: 'quatre-vingts?', 9: 'quatre-vingts?' };
    var TENS_EN = { 2: 'twent', 3: 'thirt', 4: 'fort', 5: 'fift', 6: 'sixt', 7: 'sevent', 8: 'eight', 9: 'ninet' };
    var DECADES_FR = { 2: 'vingtaine', 3: 'trentaine', 4: 'quarantaine', 5: 'cinquantaine', 6: 'soixantaine' };
    function numberSource(n) {
        n = +n;
        var out = [n + '(?!\\d)(?:\\s*(?:ans?|years?(?: old)?|yo?)(?![a-zà-ÿ]))?'];
        if (n > 0 && n < 100) {
            var d = Math.floor(n / 10), u = n % 10, fr = d < 2 ? ONES_FR[n] : TENS_FR[d], en = d < 2 ? ONES_EN[n] : TENS_EN[d] + 'y' + (u ? '[- ]' + ONES_EN[u] : '');
            var rest = d < 2 ? '' : ONES_FR[d === 7 || d === 9 ? n - (d - 1) * 10 : u];
            if (rest) fr += '[- ](?:et[- ])?' + rest;
            if (n > 1) out.push('(?:' + fr + '|' + en + ')(?![a-zà-ÿ]|[- ](?:et[- ])?(?:' + ONES_FR.concat(ONES_EN).filter(Boolean).join('|') + ')(?![a-zà-ÿ]))(?:\\s+(?:ans|years?(?: old)?)(?![a-zà-ÿ]))?');
            if (d > 1) out.push('(?:(?:early|mid|late)[- ])?(?:' + d + "0['’]?s|" + TENS_EN[d] + 'ies' + (DECADES_FR[d] ? '|' + DECADES_FR[d] : '') + '|' + d + '0 ?aine)(?![a-zà-ÿ])');
        }
        return '(?<![\\dA-Za-zà-ÿ])(?:' + out.join('|') + ')';
    }
    function saysNumber(words, n) { return new RegExp(numberSource(n), 'i').test(words); }
    function textOf(src, places) { return (places || []).map(function (q) { return src.slice(q[0], q[1]); }).join(' '); }
    function findNumber(src, ranges, n, near) {
        var best = null, re = new RegExp(numberSource(n), 'gi');
        (ranges || []).forEach(function (q) {
            var m, part = src.slice(q[0], q[1]);
            re.lastIndex = 0;
            while ((m = re.exec(part)) !== null) {
                var i = q[0] + m.index, far = Math.abs(i - near);
                if (!best || far < best.far) best = { at: [i, i + m[0].length], far: far };
            }
        });
        return best && best.at;
    }
    // the words of `name`, the nearest to `near`: "polykystose", "DUPONT Marie" written "Marie DUPONT"
    function findWords(src, name, near) {
        var words = String(name || '').split(/\s+/).filter(Boolean).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); });
        if (!words.length) return null;
        var one = '(?:' + words.join('|') + ')', re = new RegExp('(?<![A-Za-zÀ-ÿ])' + one + '(?:[\\s,]+' + one + ')*(?![A-Za-zÀ-ÿ])', 'gi'), m, best = null;
        while ((m = re.exec(src)) !== null) {
            var n = m[0].split(/[\s,]+/).length, far = near == null ? m.index : Math.abs(m.index - near);
            if (!best || n > best.n || (n === best.n && far < best.far)) best = { n: n, far: far, at: [m.index, m.index + m[0].length] };
        }
        return best && best.n >= Math.min(words.length, 2) ? best.at : null;
    }
    var DEATH_SAID = /(?<![a-zà-ÿ])(?:d[ée]c[ée]d\w*|d[ée]c[èe]s|mort\w*|dcd|dead|died|deceased|dec\b|d\.|d\b|passed away|passed|death|killed|lost|late|feue?|suicide|autolyse|msn|†)/i;
    function settleSources(persons, src) {
        // the row of a table, when the words of the person do not hold the value: its columns are read in another order
        function rowsOf(ranges) {
            return ranges.map(function (q) { var i = src.lastIndexOf('\n', q[0]) + 1, j = src.indexOf('\n', q[0]); return [i, j < 0 ? src.length : j]; })
                .filter(function (q) { return q[1] - q[0] < 250 && /[\t|]|,[^,]*,[^,]*,/.test(src.slice(q[0], q[1])); });
        }
        persons.forEach(function (p) {
            var a = p.attrs, s = a.src = a.src || { where: [] }, around = (s.where || []).concat(p.near || []), rows = rowsOf((p.at || []).concat(around));
            var start = p.at && p.at.length ? p.at[0][0] : around.length ? around[0][0] : 0;
            var number = function (n, near) { return findNumber(src, around, n, near) || findNumber(src, rows, n, near); };
            var settle = function (key, n) {
                var places = s[key];
                if (n == null || (places && saysNumber(textOf(src, places), n))) return;
                var at = number(n, places && places.length ? places[0][0] : start);
                if (at) s[key] = [at]; else delete s[key];
            };
            if (a.ageMonths == null) settle('age', a.age); if (!a.deathMonths) settle('deathAge', a.deathAge); settle('deathYear', a.deathYear); settle('yob', a.yob);
            if (a.deceased && !DEATH_SAID.test(textOf(src, s.deceased))) {
                var gone = null;
                (s.where || []).concat(rows, p.near || []).some(function (q) { var m = DEATH_SAID.exec(src.slice(q[0], q[1])); if (m) gone = [q[0] + m.index, q[0] + m.index + m[0].length]; return !!m; });
                if (gone) s.deceased = [gone];
            }
            a.diseases.forEach(function (d) {
                if (!d.src || !d.src.length) { var named = findWords(src, d.label, start); if (named) d.src = [named]; else return; }
                var n = d.age != null ? d.age : d.year;
                if (n == null || saysNumber(textOf(src, d.src), n)) return;
                var at = d.cause && d.age != null && d.age === a.deathAge && s.deathAge ? s.deathAge[0] : number(n, d.src[0][0]);
                if (at) d.src = d.src.concat([at]);
            });
            // "BRCA2+", "sigmoïdectomie": their first word is there, or it is looked for
            Object.keys(s).forEach(function (k) {
                var first = k[0] === '=' && (k.slice(1).match(/[A-Za-zÀ-ÿ0-9]{3,}/) || [])[0];
                if (!first || textOf(src, s[k]).replace(/\s+/g, '').toLowerCase().indexOf(first.toLowerCase()) >= 0) return;
                var at = findWords(src, first, s[k].length ? s[k][0][0] : start);
                if (at) s[k] = [at];
            });
        });
    }

    // "1 sœur Zoé MORO, cancer du sein": the name right after the relative, "MORO Zoé"
    var NOT_NAMES = /^(?:GPP|GMP|GPM|GMM|ADN|DCD|ATCD|BRCA\d?|HNPCC|MSI|PALB2|TP53|IRM|CA|K|CCR|CHC|ORL|VADS|ADK|AVC|AVP|HTA|BPCO|RAS|SEP|SLA|CRC|BC|OC|TNBC|RCC|DCIS|IDC|CCIS?|CLIS?|HCC|PDAC|GBM|MI|HTN|COPD|CAD|CHF|TIA|PD|HD|ALS|MND|FTD|CMT|HSP|DMD|BMD|SMA|ASD|ADHD|ID|GDD|FXTAS|POI|VSD|NF1|T1DM|T2DM|DM|CF|MS|AFO|IQ|BRCA|DOB|NAD|FH|PMH|FHX|DD|LD|NT|UK|US|NIPT|CVS|TSA|TED|TDAH?|TDC|TOC|DI|MELAS|MERRF|NARP|LHON|DM[12]|NF2|STB|VHL|HNPP|SOPK|IOP|CMH|CMD|DVDA|HTAP|SEDh?|HHT|MPS|PKR[AD]?|NEM[12]?|PAF|RCIU|SHU|DMLA|TOF|CIA|CIV|CAV|FIV|PMA|AMP|GPA|FCS|IMG|MFIU|GEU|RPM|SA|QI|EEG|ECG)$/;
    function nameAfter(src) {
        // "CORDIER ep VASSELIN Jeanne Lucie": the birth name, as "JACQUEMIN Odette ep PERRIN"
        src = src.replace(new RegExp('^([ \\t]*(?:,\\s*)?[' + UP + '][' + UP + "'’-]+(?:[ \\t]+[" + UP + '][' + UP + "'’-]+)?)[ \\t]+(?:[ée]p(?:ouse|se)?\\.?|EP\\.?)[ \\t]+[" + UP + '][' + UP + "'’-]+(?=[ \\t]+[" + UP + '][' + LOW + '])'), '$1');
        var m = src.match(new RegExp('^[ \\t]*(?:,\\s*)?(' + NAME_WORD() + '(?:[ \\t]+' + NAME_WORD() + '){0,2})'));
        if (!m || /^[\d+\/]/.test(src.slice(m[0].length))) return '';            // "PALB2+", "MSH6": a gene, not a name
        var words = m[1].split(/\s+/), isUpper = function (w) { return w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase(); };
        var upper = words.filter(isUpper), other = words.filter(function (w) { return !isUpper(w) && !/^(?:Madame|Mademoiselle|Monsieur|Mme|Mlle|Mr|Mrs|Ms|Miss)$/.test(w); });
        // "une fille, Lucienne décédée à 46 ans": a first name alone
        if (!upper.length && other.length === 1) {
            var plain = normalise(other[0]).text.trim();
            return NOT_FIRST_NAME.test(plain) || NOT_A_NAME.test(plain) || new RegExp('^(?:' + OTHER_DISEASE.source + '|' + CANCER_WORD.source + ')').test(plain) ? '' : other[0];
        }
        if (!upper.length || upper.some(function (w) { return NOT_NAMES.test(w); }) || other.length > 2) return '';
        // "Anne Sophie VASSELIN", "CORDIER Jeanne Lucie née en": two first names, when the name ends there
        if (other.length === 2 && !/^\s*(?:n[ée]+e?s?\b|\(|,|;|\.|$|[ée]p\b|[ée]pouse|ex\b|d[ée]c[ée]d|DCD)/.test(src.slice(m[0].length)) && isUpper(words[0])) other = other.slice(0, 1);
        return upper.join(' ') + (other.length ? ' ' + other.join(' ') : '');
    }

    // ------------------------------------------------------------------ parse

    // capitalised words before "né(e) en" that are not a first name
    var NOT_A_NAME = /^(?:decedee?s?|dcd|nee?s?|agee?s?|vivante?s?|atteinte?s?|suivie?s?|sans|pas|aucun\w*|en|a|au|aux|de|du|des|le|la|les|un|une|et|ou|mais|puis|fratrie|cote|branche|maladie|alzheimer|parkinson|avc|avp|cirrhose|diabete|deces|mort|morte|age|vers|cousin\w*|neveux?|nieces?|petite?s?-\w+|arriere-\w+|conjointe?|epoux|epouse|mari|femme|homme|garcon|bebe|enfant|deceased|died|born|aged|healthy|alive|with|and|the|both|eldest|oldest|youngest|older|younger|first|second|third|fourth|fifth|only|another|other|one|two|three|four|sadly|also|who)$/;
    // D83: "Sa fille de 36 ans va bien, son fils de 33 ans aussi": 33 is not the age of a child of hers, he is the patient's son.
    // The ages written right after each of the two; false when one of them is not said.
    var AGE_OF_KIN = /^\s*,?\s*\(?\s*(?:(?:est |is )?agee?d? (?:de |of )?|de |a |is |has )?(\d{1,3})(?:\s*ans?\b|\s*(?=[,)])|\s*years?\b)/;
    function tooOldFor(parent, child, sentence) {
        var p = sentence.slice(parent.end).match(AGE_OF_KIN), c = sentence.slice(child.end).match(AGE_OF_KIN);
        return !!p && !!c && +p[1] - +c[1] < 12;
    }
    var NOT_FIRST_NAME = /^(?:pere|mere|freres?|soeurs?|fils|filles?|enfants?|oncles?|tantes?|cousine?s?|neveux?|nieces?|patiente?|madame|monsieur|mme|mlle|elle|il|lui|celle|celui|jumeaux|jumelles?|jumeau|gpp|gmp|gpm|gmm|grand-\w+|demi-\w+|tous|toutes|ils|elles|est|etait|non|puis|father|mother|brother|sister|son|daughter|she|he)$/;
    var ROLE_SEX = { index: '', father: 'M', mother: 'F', gpp: 'M', gmp: 'F', gpm: 'M', gmm: 'F' };
    // "… de ses frères", "… of his brothers", in the words of the group itself
    var OF_THEIRS = /\b(?:(?:de|d entre) (?:ses|leurs)|of (?:his|her|their))\s+\w+$/;
    var POSSESS = /(?:^|\s)(?:a eu|a|avait|aurait|ont|avaient|has|had|have)\s+(?:aussi\s+|egalement\s+|also\s+|encore\s+)?$|^\s*:?\s*$/;
    var AND = /^\s*(?:,\s*(?:et|and)?|et|and|ainsi que)?\s*$/;
    // "a eu deux fausses couches et un garçon": the child is hers too
    var LOSSES_THEN = /(?:^|\s)(?:a eu|avait eu|ont eu|has had|had)\s+[^()]*?\b(?:fausses?[- ]couches?|fcs|img|interruptions? medicales?|mfiu|miscarriages?)\b[^()]*?\s(?:et|and|,)\s+$/;
    // "Sa mère s'est remariée et a eu une fille", "deux filles avec son nouveau conjoint": the parent's other union
    var NEW_UNION = /\b(?:s est remariee?|remariee?|remarried|(?:avec|with) (?:son|sa|her|his) (?:nouve(?:au|l|lle)|second\w*|deuxieme|new|current) (?:conjointe?|compagnon|compagne|mari|epouse?|femme|partner|husband|wife))\b/;
    var EN_OTHER_UNION = /\b(?:with|from|by) (?:an? |his |her )?(?:previous|former|earlier|prior|first|ex[- ]?|different|another|new|second)\s*(?:partner|wife|husband|marriage|relationship|union|spouse)\b/;
    var UNION = /\b(?:autres?|other|d une autre union|d un (?:premier|autre|precedent|second|deuxieme) (?:mariage|lit|union|conjoint|compagnon)|d une (?:premiere|autre|precedente|seconde|deuxieme) (?:union|compagne|conjointe)|from (?:another|a previous|an earlier) (?:marriage|relationship|partner))\b/;

    // ------------------------------------------------------------------ identity
    // "Madame DUPONT Marie, née MARTIN le 21/11/1960 (65 ans)": the index case's
    // "Nom Prénom" (surname in capitals first, as in the table's field) and date of birth.

    var MONTHS = { janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
                   january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
    var UP = "A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ", LOW = "a-zàâäçéèêëîïôöùûüÿœæ";
    var CIVIL = new RegExp('(?:^|[^\\w])(Madame|Mademoiselle|Monsieur|Mme|Mlle|M\\.|Mr\\.?|Mrs\\.?|Ms\\.?|Miss|madame|mademoiselle|monsieur)\\s+(?:(?:le |la )?(?:Dr|Docteur|Pr|Professeur)\\.?\\s+)?'
        + '(' + NAME_WORD() + '(?:[ \\t]+' + NAME_WORD() + '){0,3})');
    // "DUPONT", "LE-GALL", "Marie", "Anne-Sophie", "O'Neil"
    // or an initial: "Madame Sophie M.", "Monsieur K."
    function NAME_WORD() { return '(?:[' + UP + '][' + UP + "'’-]+(?![" + LOW + '])|[' + UP + '][' + LOW + "'’]+(?:-[" + UP + '][' + LOW + "'’]+)*" + '|[' + UP + ']\\.(?=\\s*[,;)]|\\s+[a-zà-ÿ0-9(]))'; }
    var BIRTH = /^[^.;\n]{0,80}?(?:^|[^\wéè])(?:n[ée]{1,2}e?|born|dob|d\.o\.b\.?|date of birth)(?=[\s,(:])(?:\s+(?:on\s+)?[^\d.;\n]{0,40}?)?\s*(?:le\s+|on\s+)?(\d{1,2})(?:er)?\s*(?:[\/.-]\s*(\d{1,2})\s*[\/.-]|\s+([a-zéû]+)\s+)\s*(\d{4})\b/i;

    function identity(src) {
        var m = CIVIL.exec(src);
        if (!m) return null;
        var title = m[1].toLowerCase().replace(/\./g, '');
        var sex = /^(monsieur|m|mr)$/.test(title) ? 'M' : 'F';
        var words = m[2].trim().split(/\s+/);
        // stop at a word that starts a sentence ("Madame Dupont Consulte"): names only
        var isUpper = function (w) { return w === w.toUpperCase() && w !== w.toLowerCase(); };
        var upper = words.filter(isUpper), other = words.filter(function (w) { return !isUpper(w); });
        // "madame Chloé Viguier" (first name, then surname, as said): "Viguier Chloé" in the Nom Prénom field
        if (!upper.length && words.length === 2 && words.every(function (w) { return !/\.$/.test(w); })) upper = [words[1]], other = [words[0]];
        else if (!upper.length) return { sex: sex };                // "Madame Martin": not sure which is the surname
        var out = { sex: sex, civilName: upper.join(' ') + (other.length ? ' ' + other.join(' ') : '') };
        var b = src.slice(m.index + m[0].length).match(BIRTH);
        if (b) {
            var day = parseInt(b[1], 10), month = b[2] ? parseInt(b[2], 10) : MONTHS[String(b[3] || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')], yr = parseInt(b[4], 10);
            if (month >= 1 && month <= 12 && day >= 1 && day <= new Date(yr, month, 0).getDate() && yr >= 1900 && yr <= 2100) {
                out.dbirth = (day < 10 ? '0' : '') + day + '/' + (month < 10 ? '0' : '') + month + '/' + yr;
                out.yob = yr; out.month = month; out.day = day;
            }
        }
        return out;
    }

    // "Nom : MARVELIN   Prénom : Lucas   DDN : 07/07/1978   Sexe masculin …": the header of a form, copied on one
    // line or one field per line. Returns the index case's identity and where the header starts and ends,
    // or null (no such header, or the one of a relative).
    var LETTER = 'A-Za-zÀ-ÖØ-öø-ÿŒœ';
    var FORM_FIELDS = [
        // "Nom :" needs its colon (or a tab, or a wide space): "nom" is also a word of the language
        { key: 'both', re: "(?:nom\\s*(?:et|,|\\/|-)?\\s*pr[ée]noms?|(?:full |patient |patient's )?name)", sep: 1 },
        { key: 'usual', re: "(?:nom (?:usuel|marital|d['’ ]usage|d['’ ][ée]pouse))", sep: 1 },
        { key: 'birthName', re: '(?:nom (?:de naissance|de jeune fille|patronymique)|maiden name)', sep: 1 },
        { key: 'name', re: '(?:nom(?: de famille)?|surname|last name|family name)', sep: 1 },
        { key: 'first', re: '(?:pr[ée]noms?|first names?|given names?)', sep: 1 },
        { key: 'dbirth', re: '(?:ddn|d\\.d\\.n\\.?|date de naissance|n[ée]\\(e\\)(?: le)?|n[ée]e? le|dob|date of birth)' },
        { key: 'sex', re: '(?:sexe|sex|genre|gender)' },
        { key: 'age', re: '(?:[âa]ge)', sep: 1 },
        { key: 'number', re: '(?:ipp|nip|nda|n° ?(?:de )?dossier)', sep: 1 }
    ].map(function (f) { f.re = new RegExp('^' + f.re + '(?![' + LETTER + '])' + (f.sep ? '(?:[ \\t]*:|[ \\t]*\\t|[ \\t]{2,})' : '[ \\t]*:?') + '[ \\t]*', 'i'); return f; });
    var FORM_NAME = new RegExp('^[' + LETTER + "][" + LETTER + "'’-]*(?: (?:(?:de|du|des|la|le|van|von|el|ben) |d['’])*[" + UP + '][' + LETTER + "'’-]*){0,4}");
    var FORM_DATE = new RegExp('^(\\d{1,2})(?:er)?(?:[ \\t]*[\\/.-][ \\t]*(\\d{1,2})[ \\t]*[\\/.-][ \\t]*|[ \\t]+([' + LETTER + ']+)[ \\t]+)(\\d{4})(?!\\d)');
    function formFieldAt(rest) {
        for (var i = 0; i < FORM_FIELDS.length; i++) {
            var m = rest.match(FORM_FIELDS[i].re);
            if (m) return { key: FORM_FIELDS[i].key, length: m[0].length };
        }
        return null;
    }
    function formHeader(src) {
        src = String(src || '');
        var start = -1, line = /(?:^|\n)[ \t>*•-]*/g, m;
        while (start < 0 && (m = line.exec(src)) !== null) {
            var at = m.index + m[0].length, first = formFieldAt(src.slice(at));
            if (first && /^(?:both|usual|birthName|name|first)$/.test(first.key)) start = at;
            if (!m[0].length) line.lastIndex++;
        }
        // after a relative ("Mère\nNom : …"): not the index case's
        if (start < 0 || new RegExp('\\b(?:peres?|meres?|parents?|father|mother|conjointe?|' + KIN.map(function (k) { return k.re; }).join('|') + ')\\b').test(normalise(src.slice(0, start)).text)) return null;
        var got = {}, pos = start, end = start, bad = '';
        for (;;) {
            pos += src.slice(pos).match(/^[\s,;.|•*-]*/)[0].length;
            var field = formFieldAt(src.slice(pos));
            if (!field || got[field.key] !== undefined) break;       // a second "Nom :": someone else's form
            pos += field.length;
            var rest = src.slice(pos), v = null;
            if (field.key === 'dbirth') {
                v = rest.match(FORM_DATE);
                var month = v && (v[2] ? parseInt(v[2], 10) : MONTHS[normalise(v[3]).text]), day = v && parseInt(v[1], 10), yr = v && parseInt(v[4], 10);
                // a date that does not exist ("31/02/1978"): listed for the user
                if (/^\d/.test(rest) && !(v && month >= 1 && month <= 12 && day >= 1 && day <= new Date(yr, month, 0).getDate() && yr >= 1900 && yr <= 2100)) {
                    v = rest.match(/^[\d\/.-]+/);
                    bad = src.slice(pos - field.length, pos + v[0].length).trim();
                    got.dbirth = null;
                } else got.dbirth = v ? { day: day, month: month, yob: yr } : null;
            } else if (field.key === 'sex') {
                v = rest.match(new RegExp('^(masculin|homme|male|man|f[ée]minin|femme|female|woman|[mhf])(?![' + LETTER + '])(?![ \\t]*[\\/☐☑☒□■][ \\t]*[mhf]?)', 'i'));   // not "M / F", a box to tick
                got.sex = v ? (/^(?:m$|h|ma)/i.test(v[1]) ? 'M' : 'F') : '';
            } else if (field.key === 'age') { v = rest.match(/^\d{1,3}(?:[ \t]*ans?\b)?/i); got.age = v ? parseInt(v[0], 10) : null; }
            else if (field.key === 'number') { v = rest.match(/^[\w.\/-]+/); got.number = ''; }
            else {
                // an empty field ("Nom usuel :  Prénom : Lucie") is followed by the next one
                if (!formFieldAt(rest)) v = rest.match(FORM_NAME);
                // the next label is not part of the name ("Nom : MARVELIN Prénom : Lucas")
                if (v) for (var i = 1; i < v[0].length; i++) if (v[0][i - 1] === ' ' && formFieldAt(rest.slice(i))) { v = [v[0].slice(0, i)]; break; }
                got[field.key] = v ? v[0].trim() : '';
            }
            pos += v ? v[0].length : 0;
            end = pos;
        }
        var surname = got.usual || got.name || got.birthName || '', given = got.first || '';
        if (got.both) {                                              // surname in capitals, as after "Madame"
            var words = got.both.split(/\s+/), caps = words.filter(function (w) { return w === w.toUpperCase(); });
            surname = caps.length && caps.length < words.length ? caps.join(' ') : got.both;
            given = caps.length && caps.length < words.length ? words.filter(function (w) { return caps.indexOf(w) < 0; }).join(' ') : '';
            if (!caps.length && words.length === 2 && /^\W*(?:full |patient |patient's )?name\b/i.test(src.slice(start))) { surname = words[1]; given = words[0]; }      // "Name: Rachel Stone"
        }
        // at least two fields of an identity; "Lien : mère" next: the form of a relative
        if (!surname && !given) return null;
        if (!(surname && given) && !got.both && !got.dbirth) return null;
        if (/^[\s,;|•*-]*(?:lien|parent[ée]|relation)/i.test(src.slice(end))) return null;
        var id = { sex: got.sex || '', civilName: (surname + ' ' + given).trim() }, two = function (n) { return (n < 10 ? '0' : '') + n; };
        if (got.dbirth) {
            id.day = got.dbirth.day; id.month = got.dbirth.month; id.yob = got.dbirth.yob;
            id.dbirth = two(id.day) + '/' + two(id.month) + '/' + id.yob;
        }
        return { start: start, end: end, identity: id, age: got.age || null, bad: bad };
    }
    // grade, stage, size, margins: kept in the comment, the table has only the name of the disease
    var PATHOLOGY = /\b(?:grades?|stades?|stage|gleason|sbr|isup|fuhrman|[cpy]{0,3}t[0-4](?:[a-d]|is)?(?:n[0-3x])?(?:m[01x])?|r[0-2]|her2|rh[+-]?|\d+(?:[.,\/]\d+)?\s*[mc]m)(?![a-z])/;

    // options.phenotype: the HPO engine (js/phenotype-core.js) with its catalogue loaded, options.lang 'fr' or 'en':
    // the signs of the text are read too, each given to the person whose words hold it (attrs.hpo)
    function parseFamilyText(text, options) {
        options = options || {};
        // D27: "born on 03/14/1975": month first, no other reading (swapped, same length); "born on 03/04/1975": read as day/month, listed to check
        var dateOrder = [];
        var given = String(text || '');
        text = given.replace(/(\b(?:born|dob|d\.o\.b\.?|date of birth|diagnosed)\b[^\d\n;]{0,12})(\d{1,2})([\/-])(\d{1,2})(?=[\/-](?:19|20)\d\d\b)/gi, function (m, w, d1, sep, d2, at, all) {
            if (+d2 > 12 && +d1 >= 1 && +d1 <= 12 && +d2 <= 31) return w + d2 + sep + d1;
            if (!/^diagnosed/i.test(w) && +d1 >= 1 && +d1 <= 12 && +d2 >= 1 && +d2 <= 12 && +d1 !== +d2) dateOrder.push(m + all.slice(at + m.length, at + m.length + 5));
            return m;
        });
        // the header of a form is read apart, then left blank (same length: the positions stay those of the text)
        var form = formHeader(text);
        if (form) text = text.slice(0, form.start) + text.slice(form.start, form.end).replace(/./g, ' ') + text.slice(form.end);
        var norm = normalise(text);
        var unhandled = [];
        dateOrder.forEach(function (x) { unhandled.push({ text: x, reason: 'dateOrder' }); });
        var hpoSpans = readHpo(text, options);
        norm.hpo = hpoSpans;
        var persons = [], groups = [], indexSex = '', branch = '';
        // the last man / woman named and the person the previous sentence was about, for
        // "Il est décédé." after "Son père a eu un lymphome."
        var lastBySex = {}, prevSubject = null, subject = null;
        var civilOfIndex = null, twins = 0, civilSex = '';   // "Monsieur ne présente pas…": a man, whatever the table says
        // telegraphic letters, one relative per line: "GPM décédé à 92 ans. Fratrie de 3 : 2 frères…
        // Mère décédée en 1950": the brothers and the mother are the grandfather's
        var lineSubject = null;
        // "le conjoint de Claire, Julien… ; il a été élevé par sa mère biologique": the partner's family, not placed
        var partnerTalk = false, partnerSkip = null, lastDisease = null, tableSex = '';
        var roles = {};
        // "Père de Mme Claire V. né en 1938 … Cancer du côlon à 62 ans. Fratrie de 3 : …": the rest of the line is about him
        var otherLine = false;
        var prevVerb = false, saidVerb = false;      // the sentence before had a verb: not notes, one relative per sentence
        // the line is about the partner; it names two parents; a letter with one line for each parent and grandparent
        var partnerLine = null, lineMixed = false, lineKids = false, noKids = false, ownSibs = 0;
        var perLine = !norm.english && (norm.text.match(/^[ *•-]*(?:pere|mere|gpp|gmp|gpm|gmm)\b(?! des\b)/gm) || []).length > 1;
        // "Fratrie de 10 :" then one line each ("-  Monique née en 1939", "-  Deux frères et deux sœurs décédés…"): the same sibship
        var pendingSibship = null, semiSibship = null, prevLineSubject = null, lineSibship = false;
        // "Histoire personnelle :" then "38 ans : cancer du sein gauche (…)", "2025 (55 ans) adénocarcinome…": the index case's,
        // until "Histoire familiale :"
        var personal = false;
        // English notes: the sentences before the first relative ("Pt 48M. Just diagnosed with …") are about the index case
        // "cas index", "propositus": the person seen, unless the text says it of a relative ("Sa sœur, cas index, …")
        var familyIndex = null, indexIsSeen = false, seenNamed = false, unnamedIndex = false, lastToks = null;
        var semiGroup = null, kinSeen = false, introduced = false, stillIndex = false, partnerAll = false;
        if (norm.extra && norm.extra.indexName && norm.extra.indexName.sex) civilSex = norm.extra.indexName.sex;
        else if (norm.extra && norm.extra.sexSaid) civilSex = norm.extra.sexSaid;
        // "Garçon de 5 ans adressé pour…", "Léo est né le…" (frenchNotes)
        if (!civilSex && norm.french.sex) civilSex = norm.french.sex;
        (norm.french.listed || []).forEach(function (x) { unhandled.push({ text: norm.src.slice(x.start, x.end).replace(/\s+/g, ' ').trim(), reason: x.reason || 'suspected' }); });
        var before_ = {};                   // the person said just before: ill, with which disease ("son frère aussi", "le même tableau")
        var familyDisease = null;           // D52: the disease of the presymptomatic test, else the only one named so far
        var askedOf = norm.french.asked || norm.french.told;        // "vue pour une histoire familiale de…": until another one is named
        if (askedOf) { var fdn = normalise('Il est atteint de ' + askedOf), fdd = attributes(new View(fdn, [[0, fdn.text.length]])).diseases[0]; familyDisease = fdd ? { label: fdd.label, cancer: fdd.cancer, asked: !!norm.french.asked } : { label: askedOf, cancer: null, asked: !!norm.french.asked }; }
        // "He was adopted at birth …": the text begins with the index case
        var opens = norm.english && !civilSex && norm.text.match(/^\s*(he|she) (?:is|was|has|had)\b/);
        if (opens) civilSex = opens[1] === 'he' ? 'M' : 'F';
        if (norm.extra) norm.extra.listed.forEach(function (x) { unhandled.push({ text: norm.src.slice(x.start, x.end).replace(/\s+/g, ' ').trim(), reason: x.reason || 'suspected' }); });
        // the operations written about the index case, until a relative is named (D25)
        var indexTalk = false, operations = [], lastWho = null, lastSaid = [];
        // after the header of a form, "carcinome rénal … pT1a R0" alone is the index case's, until a relative is named
        var formLead = !!form;
        if (form && form.bad) unhandled.push({ text: form.bad, reason: 'date' });
        // the words of the name after a title ("Mme Claire VERNOUX"), to tell the index case from someone else
        function civilWords(at) {
            var m = CIVIL.exec(norm.src.slice(Math.max(0, at - 1)));
            if (!m || m.index > 1) return null;
            var words = function (x) { return normalise(x).text.replace(/\./g, ' ').trim().split(/\s+/).filter(Boolean); };
            var all = words(m[2]);
            all.given = words(m[2].split(/\s+/).filter(function (w) { return w !== w.toUpperCase(); }).join(' '));
            return all;
        }
        function otherCivil(sentenceBase) {
            return function (i) {
                if (!civilOfIndex) return false;
                var mine = civilWords(civilOfIndex.at), here = civilWords(norm.map[sentenceBase + i]);
                if (!(mine && here && mine.length && here.length)) return false;
                if (!here.some(function (w) { return mine.indexOf(w) >= 0; })) return true;
                if (/\b(?:conjointe?|epoux|epouse|mari|compagnon|compagne|partner|husband|wife)\s*[:,]?\s*$/.test(norm.text.slice(Math.max(0, sentenceBase + i - 20), sentenceBase + i))) return false;   // "son conjoint, M. …": the partner
                // "Mme le Dr VASSELIN Anne Sophie" when the index case is "Mme VASSELIN Huguette": the same surname, another first name
                return !!(mine.given.length && here.given.length && mine.length > mine.given.length && here.length > here.given.length && !here.given.some(function (w) { return mine.given.indexOf(w) >= 0; }));
            };
        }

        function person(p) {
            p.id = persons.length;
            p.attrs = { diseases: [], deceased: false, deathAge: null, age: null, yob: null };
            if (lineKids && p.role === 'child') p.fromList = true;
            persons.push(p);
            return p;
        }
        function role(r) { return roles[r] || (roles[r] = person({ role: r, sex: ROLE_SEX[r], match: true })); }
        // "son frère": the first brother named before and not yet described, else a new one
        // name: the first name said of him or her: never someone who has another one
        function claim(roleName, sex, side, name) {
            for (var i = 0; i < persons.length; i++) {
                var p = persons[i];
                if (p.role === roleName && !p.claimed && (p.side || '') === (side || '') && (p.sex === sex || p.sex === 'U' || sex === 'U') && !otherName(p, name)) {
                    p.claimed = true;
                    if (p.fromSibship) p.pooled = true;      // "one of seven. Eldest brother died … Three sisters …": the brother is taken
                    if (p.sex === 'U') p.sex = sex;
                    return p;
                }
            }
            return person({ role: roleName, sex: sex, side: side, match: true, claimed: true });
        }
        // "3 sœurs nées en 1968 (…), 1956 (…) et 1963 (…)": a year and a bracket each
        function bornYears(t, members) {
            var sentence_ = t.sentence;
            var bornList = t.n > 1 && sentence_.slice(t.end).match(/^\s*,?\s*(?:nee?s?|born)\s+(?:en|in)\s+/);
            if (!bornList) return;
            var pos = t.end + bornList[0].length, segs = [], im;
            while (segs.length < t.n && (im = sentence_.slice(pos).match(/^((?:19|20)\d\d)\s*/))) {
                var sg0 = { year: parseInt(im[1], 10), start: -1, end: -1 };
                pos += im[0].length;
                // "(1 coloscopie en 2019, polype … (origine inflammatoire ?) …, 2 fils)": up to its closing bracket
                if (sentence_[pos] === '(') {
                    var depth = 0, q = pos;
                    for (; q < sentence_.length; q++) { if (sentence_[q] === '(') depth++; else if (sentence_[q] === ')' && --depth === 0) break; }
                                        sg0.start = pos + 1; sg0.end = q; pos = Math.min(q + 1, sentence_.length);   // left open ("– deux fils"): to the end
                }
                segs.push(sg0);
                pos += sentence_.slice(pos).match(/^\s*(?:,|et|and)?\s*/)[0].length;
            }
            if (segs.length === t.n) {
                segs.forEach(function (sg, i) { sg.member = members[i]; members[i].attrs.yob = sg.year; });
                t.segments = segs;
            }
        }
        // "Cette tante": the last one named with that role (and sex, and side when said)
        // "her sister" a second time, with nothing that tells her from the first: no "older", "another", no second age
        function sameAgain(t, k, toks, sentence) {
            if (!/^(?:sibling|child)$/.test(t.role) || t.ageSaid != null || t.listedKid) return null;
            var own = /\b(?:his|her|the)\s+(?:sister|brother|son|daughter)$/, said = sentence.slice(0, t.end);
            if (!own.test(said)) return null;
            var all = persons.filter(function (p) { return !p.dropped && p.role === t.role && (p.sex === t.sex || p.sex === 'U'); });
            if (all.length !== 1 || !all[0].ownNamed || all[0].attrs.age != null && /^\s*,?\s*\(?\s*(?:is |aged |now )*\d/.test(sentence.slice(t.end)) || all[0].attrs.deceased) return null;
            // "Her sister (40) is well, her sister (37) …": an age each
            var first = toks.slice(0, k).filter(function (x) { return x.targets && x.targets.indexOf(all[0]) >= 0; })[0];
            if (first && /^\s*,?\s*\(?\s*(?:is |aged |now )*\d/.test(sentence.slice(first.end)) && /^\s*,?\s*\(?\s*(?:is |aged |now )*\d/.test(sentence.slice(t.end))) return null;
            return all[0];
        }
        // D104: "Elle a deux filles : Anne, 20 ans, et Lise, 17 ans. Sa fille Lise a une épilepsie.": the first name says which one. The first
        // name written right after a relative, '' when there is none
        function givenAfter(sentence, base, end) {
            var m = sentence.slice(end).match(/^\s*,?\s*([a-z][a-z'-]+)(?![a-z'-])/), at = m && norm.map[base + end + m[0].length - m[1].length];
            return m && new RegExp('^[' + UP + '][' + LOW + "'’-]").test(norm.src.slice(at, at + 2)) && !NOT_FIRST_NAME.test(m[1]) && !NOT_A_NAME.test(m[1]) ? m[1] : '';
        }
        function namesOf(p) { return normalise(p.attrs.civil || p.firstName || '').text.split(/\s+/).filter(Boolean); }
        function otherName(p, name) { var had = name ? namesOf(p) : []; return had.length > 0 && !had.some(function (w) { return w === name || w.split('-')[0] === name.split('-')[0]; }); }
        // the one who was given it: null when nobody was, or two were
        function givenBefore(t, name) {
            var who = !name ? [] : persons.filter(function (p) { return !p.dropped && p.role === t.role && (p.sex === t.sex || p.sex === 'U') && (!t.side || !p.side || p.side === t.side) && namesOf(p).indexOf(name) >= 0; });
            if (who.length !== 1) return null;
            if (who[0].sex === 'U') who[0].sex = t.sex;
            who[0].inSubset = who[0].claimed = true;
            return who[0];
        }
        function namedBefore(roleName, sex, side) {
            for (var i = persons.length - 1; i >= 0; i--) {
                var p = persons[i];
                if (!p.dropped && p.role === roleName && (!side || (p.side || '') === side) && (p.sex === sex || p.sex === 'U' || sex === 'U')) return p;
            }
            return null;
        }
        // "Sa mère est issue d'une fratrie de quatre : deux sœurs et un frère. Une des sœurs a eu…, le frère est décédé…",
        // "One of the sisters…, the brother…": of the mother's sibship, the last one named, not the index case's
        function lastSibship(sex, n) {
            var g = groups.filter(function (x) { return x.kind === 'sibling'; }).pop();
            if (!g || !g.members.length || !g.members.every(function (p) { return /^(?:parentSibling|siblingOf)$/.test(p.role); })) return null;
            var all = [];
            groups.forEach(function (x) { if (x.kind === 'sibling') x.members.forEach(function (p) { if (all.indexOf(p) < 0 && p.role === g.members[0].role && p.side === g.members[0].side && p.ownerId === g.members[0].ownerId) all.push(p); }); });
            var free = all.filter(function (p) { return !p.dropped && !p.inSubset && !hasAttributes(p.attrs) && p.sex === sex; });
            return free.length >= n ? free.slice(0, n) : null;
        }
        function ownSiblings(sex, n) {
            var free = persons.filter(function (p) { return p.role === 'sibling' && !p.dropped && !p.inSubset && !p.claimed && !hasAttributes(p.attrs) && p.sex === sex; });
            return free.length >= n ? free.slice(0, n) : null;
        }
        function skip(t, reason) { if (t) unhandled.push({ text: t, reason: reason }); }
        function lineFirstAt(at) { while (at > 0 && norm.text[at - 1] === ' ') at--; return at === 0 || norm.text[at - 1] === '\n'; }
        // The sentence begins with "elle", "il", and the last person of the one before is a relative who has no place in the tree
        // (a cousin, the partner, a great-uncle), of that sex. On a new line, or after "Elle a une cousine…", only a death. "Elle a une sœur", "Elle consulte": the patient
        function saidOfUnplaced(before, toks, sentence, newLine) {
            var t = toks[0], who = before.filter(function (x) { return x.type !== 'branch'; }).pop();
            if (!t || t.type !== 'pronoun' || t.plural || t.distrib || !/^\s*(?:(?:et|puis|mais|and|but|then)\s+)?$/.test(sentence.slice(0, t.start))) return false;
            if (!who || !(who.type === 'absorb' || who.ofOther || who.type === 'group' && who.kind === 'other' && who.n === 1) || who.targets && who.targets.length) return false;
            var said = who.sentence.slice(who.start, who.end), word = said.match(/\b(?:(cousine|tante|niece|fille|soeur|mere|epouse|conjointe|femme|compagne|marraine|aunt|sister|mother|wife|daughter|grandmother)|(cousin|oncle|neveu|fils|frere|pere|epoux|conjoint|mari|compagnon|uncle|nephew|brother|father|husband|son|grandfather))\b(?!s)/);
            if (!word || /\b(?:deux|trois|quatre|cinq|six|plusieurs|des|les|two|three|four|several)\b/.test(said)) return false;
            if (word[0] === 'cousin' && norm.english ? false : (word[1] ? 'F' : 'M') !== t.sex) return false;
            if (/\b(?:consult|vient|souhait|adress|demand|vue?\b|seeks?|wish|refer|attend|present(?:s|ed)\b)/.test(sentence)) return false;
            var others = toks.slice(1), partner = /^(?:epouse|conjointe?|femme|compagne|epoux|mari|compagnon|wife|husband)$/.test(word[0]);
            if (others.some(function (x) { return !(x.type === 'group' && x.kind === 'child' && !partner) && x.type !== 'pronoun'; })) return false;
            return !newLine && !before.some(function (x) { return x !== who && (x.type === 'pronoun' || x.type === 'person' && x.roles && x.roles[0] === 'index'); }) || /\b(?:decedee?|morte?|dcd|died|deceased|dead)\b/.test(sentence);
        }
        // Whose word is "cas index", "propositus", "index case"? Of the relative it is said of ("Sa sœur, cas index, a eu…", "Le cas
        // index est sa tante"), here and in the rest of the text. "Patiente de 40 ans. … chez le cas index", who is not said to
        // be the patient: a relative the text does not name, listed (D97). Otherwise the person seen.
        function whoIsIndex(toks, sentence, base) {
            var SAID = '(?:(?:qui |who |elle meme |lui meme )?(?:est|etait|etant|is|was|being)\\s+(?:(?:donc|aussi|egalement|also)\\s+)?(?:considere\\w* comme\\s+)?)?(?:(?:le|la|l|the|our)\\s+)?';
            var AGED = '(?:\\(?\\s*(?:de\\s+|agee?\\s+de\\s+|aged\\s+)?\\d{1,3}\\s*(?:ans|a|yo|years?(?: old)?)?\\b\\s*\\)?|\\(?\\s*nee? (?:en|le) [\\d/ .-]+\\)?)?';
            var AFTER = new RegExp('^\\s*[,:(-]?\\s*' + AGED + '\\s*[,:(-]?\\s*' + SAID + '$'), AGE_FIRST = /^\s*:?\s*\(?\s*\d{1,3}\s*(?:ans|a|yo|years?)\b/;
            var BEFORE = /^\s*(?:,|:|\(|-)?\s*(?:(?:qui |who )?(?:est|etait|serait|is|was)\s+(?:donc\s+)?)?$/, LATE = /(?:^|[\s,;(])(?:c est|c etait|il s agit de|it is|this is)\s*$/, JOINED = /^\s*,?\s*(?:(?:et|and|ainsi que)\s*)?(?:(?:chez|sa|son|le|la|l|her|his|the)\s*)*$/;
            var isSeen = function (t) { return !!t && t.type === 'person' && !!t.roles && t.roles[0] === 'index' && !t.indexWord; };
            var kin = function (t) { return !!t && !isSeen(t) && !t.indexWord && (/^(?:person|absorb|named|pronoun)$/.test(t.type) || (t.type === 'group' && t.n === 1)); };
            var between = function (x, y) {        // without the name: "Sa sœur Julie, cas index"
                var g = sentence.slice(x.end, y.start), named = !norm.english && norm.src.slice(norm.map[base + x.end], norm.map[base + y.start]).match(/^\s*(?:(?:Mme|Mlle|M\.|Mr)\s+)?((?:[A-ZÀ-Þ][\wÀ-ÿ'-]*\s*){1,3})(?=[,:(]|est\b|$)/);
                return named ? g.replace(new RegExp('^\\s*(?:(?:mme|mlle|m|mr)\\b\\.?\\s*)?(?:[\\w-]+\\s*){' + named[1].trim().split(/[\s'-]+/).length + '}'), '') : g;
            };
            var out = toks.slice();
            toks.forEach(function (t, k) {
                if (!t.indexWord) return;
                var p = toks[k - 1], n = toks[k + 1], q = toks[k + 2], to = n ? sentence.slice(t.end, n.start) : '', rest = sentence.slice(t.end);
                var gap = p ? between(p, t) : '', listed = n && JOINED.test(to) && /^\s*(?:,|et\b|and\b|ainsi\b)/.test(rest);
                if (p && (isSeen(p) || kin(p)) && AFTER.test(gap) && !(listed && /^\s*,?\s*$/.test(gap.replace(/\b(?:le|la|l|the)\s*$/, ''))) && !(/\d/.test(gap) && AGE_FIRST.test(rest))) {
                    if (isSeen(p)) { indexIsSeen = true; return; }
                    familyIndex = p; out.splice(out.indexOf(t), 1);
                    return;
                }
                if (n && isSeen(n) && BEFORE.test(to)) { indexIsSeen = true; return; }
                if (/\b(?:comme|en tant que|as|as the|as an)\s*$/.test(sentence.slice(0, t.start))) { if (p && isSeen(p)) indexIsSeen = true; return; }
                var others = q && JOINED.test(sentence.slice(n.end, q.start));
                var aChild = n && n.type === 'group' && n.kind === 'child' && !/\b(?:sa|son|her|his)\s*$/.test(to);       // "Le proband est un garçon de 4 ans"
                if (kin(n) && n.type !== 'pronoun' && !aChild && ((BEFORE.test(to) && !(/^\s*,?\s*$/.test(to) && others)) || (LATE.test(to) && !/\d\s*(?:enfants|children)/.test(to)))) {
                    familyIndex = n; t.sexHint = ''; t.strongSex = false;
                    // "Le cas index est sa mère, qui a eu…": her line; "Elle…" after it is the mother
                    if (k === 0 && BEFORE.test(to) && !/[a-z]/.test(sentence.slice(0, t.start))) { out.splice(out.indexOf(t), 1); n.start = t.start; return; }
                    // "identifiée chez le cas index, sa tante paternelle, …": one person; "Le cas index a eu …, c'est sa sœur": all of it hers
                    if (/^(?:chez|in)\b/.test(sentence.slice(t.start, t.end)) || /\b(?:chez|in)\s*(?:the\s*)?$/.test(sentence.slice(0, t.start))) { n.start = t.start; out.splice(out.indexOf(t), 1); }
                    else if (LATE.test(to)) t.sameAs = n;
                    return;
                }
                if (familyIndex) {
                    var who = (familyIndex.targets || [])[0];
                    if (who && who.role === 'index') { familyIndex = null; indexIsSeen = true; return; }
                    if (who) { t.type = 'back'; t.of = familyIndex; t.kids = {}; t.roles = null; } else { t.type = 'absorb'; t.roles = null; }
                } else if (t.familyWord && !indexIsSeen && (seenNamed || toks.slice(0, k).some(isSeen))) {
                    t.type = 'absorb'; t.roles = null; t.why = 'familyIndex'; unnamedIndex = true;
                }
            });
            if (toks.some(isSeen)) seenNamed = true;
            return out;
        }
        // the father or mother of any relative: one each
        function parentOf(owner, sex) {
            for (var i = 0; i < persons.length; i++) if (persons[i].role === 'parentOf' && persons[i].ownerId === owner.id && persons[i].sex === sex) return persons[i];
            return person({ role: 'parentOf', ownerId: owner.id, sex: sex, match: true });
        }
        var GRANDPARENT = /^g[pm][pm]$/;
        // D61: "Neveu (fils de la sœur décédée) : cancer du pancréas à 39 ans", "Nièce, fille du frère décédé, cancer du sein à 41 ans",
        // "Le fils de sa sœur décédée a 20 ans": where what is said of the parent ends, and where what is said of the child begins
        // (in the sentence); null: as "le fils de sa sœur a eu un cancer" (the child) or "fils de son frère de 35 ans" (the brother)
        function childOrParent(rest, before, first, ctSex, parSex, verbAt) {
            var GONE = /^\s*(,)?\s*(decedee?|morte?|dcd|deceased|died)\b/, gone = rest.match(GONE);
            // whose death: by the agreement ("fils de sa sœur décédée"), else the nearest, unless a comma comes before
            var ofKid = function (part, near) {
                if (/^\s*,?\s*(?:a|est|avait|etait|has|had|is|was)\b/.test(part)) return true;
                var g = part.match(GONE), sex = g && (/ee$|morte$/.test(g[2]) ? 'F' : /^(?:decede|mort)$/.test(g[2]) ? 'M' : '');
                return !!g && (sex && ctSex !== parSex ? sex === ctSex : !!g[1] || !near);
            };
            if (/\(\s*$/.test(before)) {
                var close = rest.indexOf(')');
                if (close < 0 || /\(/.test(rest.slice(0, close))) return null;
                return ofKid(rest.slice(0, close), true) ? [0, 0] : [close, close + 1];
            }
            if (/,\s*$/.test(before)) {
                if (ofKid(rest, true)) return [0, 0];
                var after = gone ? gone[0].length : 0, c = rest.slice(after).search(/[,:]/);
                return c >= 0 ? [after + c, after + c] : gone ? [rest.length, rest.length] : null;
            }
            if (gone) {
                var v = verbAt(gone[0].length);
                if (ofKid(rest, v >= 0)) return [0, 0];
                return v >= 0 ? [v, v] : [rest.length, rest.length];
            }
            return /^\s*:/.test(rest) || (first && /^\s*,/.test(rest)) ? [0, 0] : null;
        }

        // D92: "K œsophage père", "Cancer du sein : mère à 50 ans", "K côlon du père, K sein mère": the disease before the relative, without "chez".
        // Only when the words just before begin with a disease, and nothing but an age or a death follows up to the comma
        function diseaseBefore(t, k, toks, sentence, base) {
            var AGED = '\\(?\\s*(?:(?:a|vers)\\s+)?(?:l age de\\s+)?\\d{1,3}\\s*(?:ans|a)\\b\\s*\\)?', SAID = '^(?:\\s*(?:' + AGED + '|\\(?\\s*(?:decedee?|dcd|morte?|vivante?|nee? en (?:19|20)\\d\\d)\\b\\s*\\)?))*\\s*\\)?\\s*';
            var ONLY = new RegExp(SAID + '(?:porteu(?:r|se)\\b.*)?$');
            var kin = function (x) { return x && /^(?:person|group)$/.test(x.type) && !(x.roles && x.roles[0] === 'index') && !x.byName; };
            // "K sein sœur (2 filles), K côlon père": still in this order after the bracket of her children
            if (k && toks[k - 1].before && t.type === 'group' && t.kind === 'child' && /^\s*\(\s*(?:\w+\s+)?$/.test(sentence.slice(toks[k - 1].end, t.start))) { t.before = true; return; }
            // "1 frère, infarctus (2 fils)": the brother's
            if (!kin(t) || (t.type === 'group' && t.kind === 'child') || (k && !toks[k - 1].before && /\(\s*(?:\w+\s+)?$/.test(sentence.slice(toks[k - 1].end, t.start)))) return;
            var lead = function (x, q) {
                var from = q ? toks[q - 1].end : 0, said = sentence.slice(from, x.start).replace(/[\s(:]*(?:(?:du|de la|de l|de sa|de son|de ses|des)\s+)?$/, '');
                var own = said.slice(0, said.length), cut = own.search(/[^,;+\/:]*$/), before = own.slice(0, cut);
                // "K sein mère 50 ans et K côlon père": the age is the mother's
                if (q && toks[q - 1].before) cut = Math.max(cut, own.match(new RegExp(SAID + '(?:[,;+\\/]\\s*)?(?:et\\s+)?'))[0].length);
                if (q && !cut) { if (!toks[q - 1].before) return null; }
                else if (q && !toks[q - 1].before && !/[a-z\d]/.test(before)) return null;          // "Mère, K sein père"
                var art = own.slice(cut).match(/^\s*(?:(?:et|un|une|le|la|les|l|antecedents?|atcd|notion|diagnostic|decouverte|de|d|du|des)\s+)*/)[0].length, first = from + cut + art, end = from + own.length;
                if (end <= first || /\b(?:a eu|ont|est|sont|avait|etait|pas|sans|aucun|chez)\b/.test(sentence.slice(first, end))) return null;
                var found = attributes(new View(norm, [[base + first, base + end]])).diseases, word = sentence.slice(first, end).split(/\s+/)[0];
                if (!found.length || !(/^(?:cancers?|k|kc|ca|neo\w*|carcinomes?|adk|adeno\w*|tumeurs?)$/.test(word) || normalise(found[0].label).text.trim().indexOf(word) === 0)) return null;
                return { from: from + cut, to: end };
            };
            var next = toks[k + 1], after = sentence.slice(t.end, next ? next.start : sentence.length), upTo = after.replace(/^((?:[^(),;]|\(\s*\d+\s*ans\s*\))*)\([^()\d][^()]*\)/, '$1').replace(/\(\s*$/, '').split(/[,;+\/]|\bet\b/)[0];
            var mine = lead(t, k);
            if (!mine) return;
            // "K sein mère K ovaire tante maternelle": all of them in this order, up to the last
            var all = !k ? toks.every(function (x, q) { return kin(x) && /[a-z]/.test(sentence.slice(q ? toks[q - 1].end : 0, x.start)); }) && toks.length > 1 && ONLY.test(sentence.slice(toks[toks.length - 1].end)) : toks[k - 1].before && toks[k - 1].allBefore;
            if (!ONLY.test(upTo) && !all) return;
            t.chez = t.before = true; t.allBefore = all; t.leadFrom = mine.from; t.leadTo = mine.to;
        }
        // the words about a person, for the list of what is not added
        function wordsOf(p) {
            var at = (p.at || [])[0], ends = ((p.attrs.src || {}).where || []).filter(function (q) { return at && q[0] >= at[0] && q[0] - at[1] < 40; });
            if (!at) return '';
            var end = ends.length ? ends[0][1] : at[1], text_ = norm.src.slice(at[0], Math.max(at[1], end)).replace(/\s+/g, ' ').replace(/^(?:et|and)\s+/i, '').replace(/[\s,;:(]+$/, '');
            return text_.length > 140 ? text_.slice(0, 140).replace(/\s\S*$/, '') + ' …' : text_;
        }
        // not in the tree, and nobody hanging from him or her
        function leaveOut(p, reason) {
            if (reason && wordsOf(p)) skip(wordsOf(p), reason);
            p.dropped = true;
            persons.forEach(function (x) { if (x.ownerId === p.id && !x.dropped) leaveOut(x, reason && hasAttributes(x.attrs) ? reason : ''); });
        }
        // "Sa fille Léa était présente. … Enfants : 1 fils né en 2001 et 1 fille née en 2004": the list names them all, Léa is one
        // of them. "Avec son frère et sa sœur … Fratrie de 3 : …": the same. When it cannot be told which one: listed, never one more person
        function sameAsListed() {
            var fits = function (p, q) {
                var a = p.attrs, b = q.attrs, name_ = function (x) { return normalise(x.firstName || x.attrs.civil || '').text.trim().split(/\s+/).filter(Boolean); };
                if (p.sex !== q.sex && p.sex !== 'U' && q.sex !== 'U') return false;
                if (['yob', 'age', 'deathAge', 'deathYear'].some(function (k) { return a[k] != null && b[k] != null && a[k] !== b[k]; })) return false;
                if ((a.deceased && b.age != null) || (b.deceased && a.age != null)) return false;
                var m = name_(p), n = name_(q);
                return !m.length || !n.length || m.some(function (w) { return n.indexOf(w) >= 0; });
            };
            var settle = function (listed, others, reason) {
                var taken = [];
                others.forEach(function (p) {
                    var who = listed.filter(function (q) { return taken.indexOf(q) < 0 && fits(p, q); });
                    var said = hasAttributes(p.attrs) || p.firstName;
                    if (who.length === 1 || (who.length && !said)) {
                        var q = who[0];
                        taken.push(q);
                        if (q.sex === 'U') q.sex = p.sex;
                        q.firstName = q.firstName || p.firstName;
                        if (p.twin && !q.twin) q.twin = p.twin;
                        q.at = (q.at || []).concat(p.at || []); q.near = (q.near || []).concat(p.near || []);
                        merge(q.attrs, p.attrs);
                        persons.forEach(function (x) { if (x.ownerId === p.id) x.ownerId = q.id; });
                        p.dropped = true;
                    } else if (reason) leaveOut(p, said || !listed.length ? reason : '');
                });
            };
            var of = function (r) { return persons.filter(function (p) { return p.role === r && !p.dropped; }); };
            var kids = of('child'), listed = kids.filter(function (p) { return p.fromList; });
            if (listed.length || noKids) settle(listed, kids.filter(function (p) { return !p.fromList; }), 'childList');
            var sibs = of('sibling'), counted = sibs.filter(function (p) { return p.fromSibship; }), before = sibs.filter(function (p) { return !p.fromSibship; });
            if (ownSibs && sibs.length > ownSibs && counted.length) settle(counted, before, '');
        }
        // born before the parent he or she is given, or less than 12 years after: somebody else's child, listed
        function tooOld() {
            var year = new Date().getFullYear(), born = function (p) { return !p ? null : p.attrs.yob != null ? p.attrs.yob : p.attrs.age != null && !p.attrs.deceased ? year - p.attrs.age : null; };
            persons.slice().forEach(function (p) {
                if (p.dropped || born(p) == null) return;
                var of = p.role === 'child' ? [roles.index] : p.role === 'childOf' ? [persons[p.ownerId]] : p.role === 'sibling' ? [roles.mother, roles.father]
                    : p.role === 'half' ? [p.side === 'P' ? roles.father : roles.mother] : [];
                if (of.some(function (q) { return born(q) != null && born(p) - born(q) < 12; })) leaveOut(p, 'generation');
            });
        }

        function remember(p) { if (p && p.role !== 'index' && (p.sex === 'M' || p.sex === 'F')) lastBySex[p.sex] = p; }

        // "elle n'a pas de sœur", "ni frère ni sœur", "sans frère ni sœur": nobody to add (the text keeps its length); neither
        // one nor the other: "enfant unique". "Aucun frère atteint" says that there are brothers: left as it is
        norm.text = norm.text.replace(/\b(?:n\W?(?:a|ont|avait|avaient)\s+)?(?:pas|plus|aucune?|sans|ni)\s+(?:(?:de|d|une?)\s+)?(freres?|soeurs?)\b(?:\s*(?:,|et|ou|ni)\s*(?:(?:de|d|aucune?)\s+)?(freres?|soeurs?)\b)?(?=\s*(?:$|[,.;:)\n]|(?:mais|et|ni|ou|elle|il)\b))/g, function (said, one, other) {
            var words = other && one[0] !== other[0] ? (said[0] === 'n' && said.length > 16 && !/^ni/.test(said) ? 'est enfant unique' : 'enfant unique') : '';
            return words + said.slice(words.length).replace(/[^\n]/g, ' ');
        });
        var splitter = /(?:[^.;!?\n]|[?!](?=\s*\)))+/g, sm;   // "(origine inflammatoire ?)": a doubt, not the end of the sentence
        while ((sm = splitter.exec(norm.text)) !== null) {
            var sentence = sm[0], base = sm.index;
            var toks = tokens(sentence, { english: norm.english, kinSeen: kinSeen, kinNames: norm.extra ? norm.extra.kinNames : null,
                                            givenNames: persons.map(function (p) {      // "DUPONT Marie": Marie
                                                var given_ = String(p.firstName || p.attrs.civil || '').split(/\s+/).filter(function (w) { return !/^[A-ZÀ-Ý]{2}/.test(w); }).join(' ');
                                                return p.role !== 'index' && !p.dropped ? given_ : '';
                                            }).filter(Boolean), otherCivil: otherCivil(base), capital: function (i) { return new RegExp('^[' + UP + ']').test(norm.src[norm.map[base + i]] || ''); },
                                            // a word in capitals right after (right before) this position
                                            upper: function (i, before) { var p = norm.map[base + i]; return before ? new RegExp('[' + UP + "'’-]{2,}\\s*$").test(norm.src.slice(Math.max(0, p - 20), p)) : new RegExp('^\\s*[' + UP + '][' + UP + "'’-]").test(norm.src.slice(p, p + 5)); } });
            if (toks.droppedCivil.length && !civilOfIndex) civilOfIndex = { at: norm.map[base + toks.droppedCivil[0].start] };
            toks.forEach(function (t) { t.sentence = sentence; });
            var unnamedBefore = unnamedIndex; unnamedIndex = false;
            toks = whoIsIndex(toks, sentence, base);
            // the index case of the family is not named: "Le cas index a deux sœurs", or "Elle est décédée à 45 ans." after it, neither of the patient
            if (unnamedIndex ? toks[0].why && toks.length > 1 && /^\s*(?:a|avait|has|had|:)\s/.test(sentence.slice(toks[0].end))
                : unnamedBefore && toks[0] && toks[0].type === 'pronoun' && !toks[0].plural && toks.length === 1 && !/\b(?:consult|vient|souhait|adress|demand|vue?\b|seeks?|wish|refer)/.test(sentence)) {
                skip(originalOf(norm, base, base + sentence.length).trim(), 'familyIndex');
                unnamedIndex = true; subject = null;
                continue;
            }
            // "Sa cousine a eu un cancer du sein à 38 ans. Elle est décédée à 45 ans.": the cousin, who is listed, never the patient (D99)
            if (lastToks && saidOfUnplaced(lastToks, toks, sentence, lineFirstAt(base))) {
                skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                subject = null;
                continue;
            }
            if (toks.some(function (x) { return x.type !== 'branch'; })) lastToks = toks;
            // "… et la plus jeune": after "dont l'aînée", in the same sentence, or right after the group ("2 filles : la première a eu…, la seconde…")
            toks.forEach(function (t, k) {
                if (!t.rank) return;
                var g_ = toks[k - 1];
                t.ranked = /^dont\b/.test(sentence.slice(t.start, t.end)) || toks.slice(0, k).some(function (x) { return x.ranked; })
                        || !!g_ && g_.type === 'group' && g_.n > 1 && /^\s*(?:\([^()]*\)\s*)?[:,]\s*$/.test(sentence.slice(g_.end, t.start));
            });
            toks = toks.filter(function (t) { return !t.rank || t.ranked; });
            // "Cousine germaine maternelle à 50 ans néo sein, la mère de sa cousine …": both placed, the side being said of one or the other
            toks.forEach(function (t, k) {
                if (!t.ofCousin) return;
                var c = toks.slice(0, k).reverse().filter(function (x) { return x.type === 'absorb' && /\bcousine?$/.test(sentence.slice(x.start, x.end).replace(/\s*,?\s*(?:(?:du )?cote )?(?:pat|mat)\w*\.?$/, '')); })[0];
                if (!c || /\bcousine\b/.test(sentence.slice(c.start, c.end)) !== (t.ofCousin === 'F')) return;
                var germain = sentence.slice(c.end).match(/^\s+germaine?\b/);
                if (germain) { c.end += germain[0].length; var gs = sideAt(sentence, c.start, c.end); if (gs.side) { c.side = gs.side; c.end = gs.end; } }
                else c.side = c.side || sideAt(sentence, c.start, c.end).side || (/\bpat(?:ernel(?:le)?)?\.?$/.test(sentence.slice(c.start, c.end)) ? 'P' : /\bmat(?:ernel(?:le)?)?\.?$/.test(sentence.slice(c.start, c.end)) ? 'M' : '');
                // "le père de sa cousine (côté paternel) …"
                var sb = toks[k + 1];
                if (!t.side && sb && sb.type === 'branch' && /^\s*\(?\s*$/.test(sentence.slice(t.end, sb.start))) { t.side = sb.side; t.end = sb.end + sentence.slice(sb.end).match(/^\s*\)?/)[0].length; toks.splice(k + 1, 1); }
                c.type = 'person'; c.role = 'cousin'; c.sex = t.ofCousin; c.parentTok = t; t.cousinTok = c;
            });
            // "le fils de sa sœur", "fille de son frère", "fils d'un oncle": a child of the relative named next
            toks.forEach(function (t, k) {
                var n = toks[k + 1];
                // "2 frères de la mère (54 et 50 ans)", "la sœur de son père": brothers and sisters of the parent named next
                if (t.type === 'group' && t.kind === 'sibling' && !t.half && n && n.type === 'person' && n.roles && n.roles.length === 1 && /^(father|mother)$/.test(n.roles[0])
                    && /^\s*$/.test(sentence.slice(t.end, n.start)) && /^(?:de|d|du)\s/.test(sentence.slice(n.start, n.end))) {
                    t.side = n.roles[0] === 'father' ? 'P' : 'M'; t.kind = 'parentSibling'; n.describesPrev = t;
                }
                if (!(t.type === 'person' && t.role === 'child' && n && ((n.type === 'person' && !n.civil) || (n.type === 'group' && n.n === 1 && !n.half)))) return;
                var gap = sentence.slice(t.end, n.start), own = sentence.slice(n.start, n.end);
                if ((/^\s*$/.test(gap) && /^(?:de|d|du)\s/.test(own)) || /^\s*(?:de|d)\s+(?:une?|cette|cet|ce)?\s*$/.test(gap) || (norm.english && /^\s*(?:belonging to|of)\s*(?:her|his|their|the)?\s*(?:(?:late|deceased)\s*)?$/.test(gap)) || (n.type === 'group' && /^\s*(?:de|d)\s*$/.test(gap))) { t.childOfNext = true; n.parentOfPrev = t; }
            });
            // "Son oncle, père de 3 filles, a eu un cancer du côlon à 50 ans": what follows the children is said of the uncle
            // (and "père" there is the uncle himself, not the index case's father)
            for (var fk = toks.length - 1; fk > 1; fk--) {
                var ft = toks[fk], fd_ = toks[fk - 1], fp = toks[fk - 2];
                if (!(ft.type === 'group' && ft.kind === 'child' && !ft.half && fd_.type === 'person' && fd_.roles && fd_.roles.length === 1 && /^(?:father|mother)$/.test(fd_.roles[0])
                    && /^(?:pere|mere|papa|maman|father|mother|dad|mum|mom)$/.test(sentence.slice(fd_.start, fd_.end))
                    && (/^\s*(?:de|d|of)\s*$/.test(sentence.slice(fd_.end, ft.start)) || (/^\s*$/.test(sentence.slice(fd_.end, ft.start)) && /^(?:de|d|of)\s/.test(sentence.slice(ft.start, ft.end)))))) continue;
                var fSex = fd_.roles[0] === 'father' ? 'M' : 'F', fOf = fp.roles && fp.roles.length === 1 ? { father: 'M', mother: 'F' }[fp.roles[0]] || fp.sex : fp.sex;
                if (!/^(?:person|group|pronoun|named|subset|absorb)$/.test(fp.type) || fp.n > 1 || (/^[MF]$/.test(fOf || '') && fOf !== fSex)) continue;
                if (!/(?:,|\(|\b(?:est|etait|is|was|le|la|the|and|et))\s*$/.test(sentence.slice(fp.end, fd_.start))) continue;
                ft.parentOf = true;
                toks.splice(fk - 1, 1); fk--;
                // "d'un fils de 20 ans et d'une fille de 18 ans": both
                var fl = fk, fMany = ft.n > 1;
                while (toks[fl + 1] && toks[fl + 1].type === 'group' && toks[fl + 1].kind === 'child' && !toks[fl + 1].half && /^[^,;()]*(?:,|\bet|\band)\s*(?:de|d|of)\s*$/.test(sentence.slice(toks[fl].end, toks[fl + 1].start))) {
                    fl++; toks[fl].parentOf = true; toks[fl].withPrev = true; fMany = true;
                }
                var fRest = sentence.slice(toks[fl].end, toks[fl + 1] ? toks[fl + 1].start : sentence.length);
                var fBack = fRest.match(fMany ? /,\s*(?!(?:dont|qui|tous|toutes|en|et|ages?|agees?|nee?s|ayant|sans|sains?|all|both|aged|who|one|une?|deux|ras|bien|bonne|healthy)\b|\d{1,3}\s*(?:ans\s*)?(?:,|et|and)|$)/ : /,\s*(?=(?:a|est|avait|etait|has|had|is|was|died)\b)/);
                if (fBack) { var fAt = toks[fl].end + fBack.index + fBack[0].length; toks.splice(fl + 1, 0, { type: 'back', of: fp, kids: ft, start: fAt, end: fAt }); }
            }
            // "Mère de deux enfants, elle consulte pour …": the patient, not her mother
            if (toks.length > 2 && toks[0].roles && toks[0].roles.length === 1 && /^(?:father|mother)$/.test(toks[0].roles[0]) && /^\s*(?:pere|mere|father|mother)$/.test(sentence.slice(0, toks[0].end))
                && toks[1].type === 'group' && toks[1].kind === 'child' && /(?:^|\s)(?:de|d|of)\s*$/.test(sentence.slice(toks[0].end, toks[1].start)) && toks[2].type === 'pronoun' && !toks[2].plural
                && toks[2].sex === (toks[0].roles[0] === 'father' ? 'M' : 'F') && /^\s*,\s*$/.test(sentence.slice(toks[1].end, toks[2].start)) && !(prevSubject && prevSubject.role !== 'index') && !(lineSubject && lineSubject.role !== 'index')) toks.shift();
            var lastSingle = null, lastGroup = null, prev = null, prevOwner = null, lastSingleSince = false;
            var sibship = null;   // "fratrie de 4 : une sœur, un frère…": the siblings still to be named
            var skipKidsUntil = -1;
            var kidsOf = null;    // "(4 enfants : 2 filles nées en…, Julie née le… et Marc né le…)": the children counted, listed by name
            var enumGroup = null; // "2 frères : 1 décédé…, 1 frère né en 1948": the group being listed
            var unlisted = function (p) { return !p.inSubset; };
            // one more brother or sister than "Fratrie de 3" counts: the index case is perhaps one of them
            var cousinSide = function (k) {
                if (!(toks[k - 1] && toks[k - 1].childOfNext && toks[k - 2] && toks[k - 2].type === 'absorb')) return '';
                var cs = sentence.slice(toks[k - 2].end, toks[k - 1].start).match(/^\s*(?:germaine?s?\s+)?(paternel|maternel)(?:le)?s?\s*,\s*$/);
                return cs ? (cs[1] === 'paternel' ? 'P' : 'M') : '';
            };
            var overCount = function () {
                if (sibship && !sibship.owner && !sibship.warned && !sibship.open) { sibship.warned = true; skip(raw(sibship.tok), 'sibship'); }
            };
            var saidOfParent = function (ct, t, par, k) {
                var rest = sentence.slice(t.end, toks[k + 1] ? toks[k + 1].start : sentence.length), before = sentence.slice(0, ct.start), bi = k - 2;
                var verbAt = function (from) {      // "a" the verb, not "à": "décédée à 50 ans, a 20 ans"
                    var re = /[\s,](a|est|avait|etait|has|had|is|was)(?=\s)/g, x;
                    re.lastIndex = from;
                    while ((x = re.exec(rest)) !== null) if (x[1] !== 'a' || /a/i.test(norm.src[norm.map[base + t.end + x.index + 1]])) return x.index;
                    return -1;
                };
                while (bi >= 0 && toks[bi].type === 'branch') bi--;
                var desc = toks[bi];        // "Neveu (", "Nièce,"; nobody before, or somebody else
                if (desc && !((desc.type === 'absorb' || (desc.type === 'group' && desc.kind === 'other')) && /^[^(),]*[(,]\s*$/.test(sentence.slice(desc.end, ct.start)))) {
                    if (/[(,]\s*$/.test(before)) return null;
                    before = '';
                } else if (!desc && /,\s*$/.test(before)) before = '';
                var c = childOrParent(rest, before, k === 1, ct.sex, par.sex, verbAt);
                return c && [t.end + c[0], t.end + c[1]];
            };
            prevSubject = subject; subject = null;
            // "La mère du cas index a eu…", the index case being a cousin, or somebody the text does not name (D97)
            if (/\b(?:mere|pere|parents|freres?|soeurs?|fratrie|fils|filles?|enfants?|oncles?|tantes?|cousins?|cousines?|neveux?|nieces?|grands?[- ](?:mere|pere|parents))\s+(?:(?:maternel|paternel|germaine?|cadette?|ainee?)(?:le)?s?\s+)?(?:du|de la|d un|of the)\s+(?:cas index|index case|propositus|proposita|probande?)\b/.test(sentence)
                && (familyIndex ? !(familyIndex.targets || []).some(function (p) { return /^(?:index|sibling)$/.test(p.role); }) : seenNamed && !indexIsSeen && !toks.some(function (x) { return x.type === 'person' && x.roles && x.roles[0] === 'index' && !x.indexWord; }))) {
                skip(originalOf(norm, base, base + sentence.length).trim(), 'familyIndex');
                continue;
            }
            prevVerb = saidVerb; saidVerb = /\b(?:a|est|avait|etait|va|vit|presente)\b/.test(sentence);
            // D3: "les parents sont cousins germains (la mère du père et le père de la mère sont frère et sœur)":
            // consanguinity, listed for the user; the relatives it names are not added
            if (/\b(?:parents|pere et (?:la )?mere|couple)\b[^.;]*\b(?:sont|etaient|are|were)\s+(?:des\s+)?(?:cousins?|apparentes|consanguins?|related)\b|\bconsanguin/.test(sentence.replace(/\b(?:non|pas de|pas|absence de|sans|aucune?|ni|not|no|non-)[- ]?(?:notion de\s+|de\s+)?consanguin\w*|\bconsanguinity (?:is |was )?(?:denied|absent|not reported|excluded)|\b(?:denies|denied|deny) consanguinity/g, ''))) {
                skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                continue;
            }
            if (norm.english && toks.length) {
                // "Parents (mother 65, father 67) are first cousins …": listed, and the parents still read
                if (/\b(?:parents|both|patient|they)\b[^.;]*\b(?:first|second|third|double) cousins\b/.test(sentence) && !/\b(?:maternal|paternal|her|his) (?:first |second )?cousins\b/.test(sentence)) {
                    skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                    toks = toks.filter(function (x) { return !(x.type === 'absorb' && /\bcousins?$/.test(sentence.slice(x.start, x.end))); });
                }
                // "Partner's sister (26) is healthy, married with 2 healthy boys", "Partner has two sisters (34, 40) and one brother with
                // epilepsy": the partner's family, listed with all that is said of it
                var pk = toks[0], pn_ = toks[1];
                var theirsToo = pk && pk.type === 'absorb' && (pk.ofPartner || (/\b(?:partner|husband|wife|spouse)$/.test(sentence.slice(pk.start, pk.end)) && pn_ && /^(?:group|person)$/.test(pn_.type) && !(pn_.roles && pn_.roles[0] === 'index')
                    && /(?:^|\s)(?:has|had|have)\s+$|^\s*:\s*$/.test(sentence.slice(pk.end, pn_.start)) && !(!(norm.extra || {}).newPartner && pn_.kind === 'child' && UNION.test(sentence.slice(pn_.end)))));
                // "Her husband is 35. His mother had breast cancer at 50.", the index case being a woman: someone else's mother, listed
                var poss = sentence.match(/^\s*(his|her)\s/), idx_ = civilSex || (roles.index && roles.index.attrs.sexSaid) || '';
                if (poss && idx_ && !(norm.extra || {}).ownVoice && !theirsToo && toks[0].start <= poss[0].search(/\S/) && (poss[1] === 'his') !== (idx_ === 'M')) theirsToo = true;
                // "Maternal side: Maternal grandfather had …" of a pregnancy: the patient's side, or the fetus's? (D29)
                if (theirsToo || ((norm.extra || {}).ofFetus && toks.some(function (x) { return x.type !== 'branch'; }) && /\b(?:maternal|paternal)\b/.test(sentence))) {
                    skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                    kinSeen = true;
                    (new View(norm, [[base, base + sentence.length]]).sourceRanges()).forEach(function (q) { hpoSpans.forEach(function (sp) { if (sp.start >= q[0] && sp.end <= q[1] + 1) sp.elsewhere = true; }); });
                    continue;
                }
            }
            var namesKin = toks.some(function (x) { return /^(person|group|groupRef|subset|absorb|sibship)$/.test(x.type); });
            var raw = function (t) { return originalOf(norm, base + t.start, base + t.end); };
            // a new line: who is it about?
            var bk = base - 1;
            while (bk >= 0 && norm.text[bk] === ' ') bk--;
            var lineFirst = bk < 0 || norm.text[bk] === '\n';
            var blankBefore = /\n[ \t]*\n\s*$/.test(norm.text.slice(0, base));
            if (lineFirst) { prevLineSubject = blankBefore || lineSibship ? null : lineSubject; lineSubject = null; lineSibship = false; }
            if (lineFirst) otherLine = false;
            if (lineFirst && /^\s*(?:histoire|antecedents?|atcd)\s+(?:medica\w+\s+)?personnel\w*\b/.test(sentence)) personal = true;
            else if (lineFirst && /^\s*(?:histoire|antecedents?|atcd|contexte)\s+(?:familia\w*|familia)|^\s*(?:arbre|enquete) genealogique/.test(sentence)) personal = false;
            if (formLead && (/\bfamil/.test(sentence) || toks.some(function (x) { return x.type !== 'pronoun' && !(x.roles && x.roles[0] === 'index'); }))) formLead = false;
            if (lineFirst && !(pendingSibship && /^\s*[-*•]/.test(sentence))) pendingSibship = null;
            // "Père de Mme Claire V. (the index case's daughter) né en 1938", "GPP de Mme Claire V.", "Enfants de Mme Claire V. :":
            // relatives of someone else, listed for the user with the rest of the line, never given to the index case's relatives
            var firstKin = toks.filter(function (x) { return x.type !== 'branch'; })[0];
            if (otherLine || (firstKin && firstKin.ofOther)) {
                otherLine = true;
                skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                continue;
            }
            // "Père des enfants né en 1958. Fratrie de 3 : 2 sœurs. Père décédé vers 60 ans, mère…": the rest of the line is about the
            // partner's family (D64): listed, never given to the index case nor to his or her parents
            if (lineFirst) {
                var opener = firstKin && firstKin === toks[0] && /^[\s*•-]*$/.test(sentence.slice(0, firstKin.start)) ? firstKin : null;
                partnerLine = !norm.english && opener && (opener.role === 'partner' || (opener.type === 'absorb' && /^(?:conjointe?|epoux|epouse|mari|compagnon|compagne)$/.test(sentence.slice(opener.start, opener.end)))) ? opener : null;
                lineMixed = false; lineKids = false;
            } else if (partnerLine && firstKin && !(firstKin.type === 'pronoun' || firstKin.type === 'childList' || (firstKin.type === 'group' && firstKin.kind === 'child') || (firstKin.roles && firstKin.roles[0] === 'index') || firstKin.role === 'child')) {
                skip(originalOf(norm, base, base + sentence.length).trim(), 'relative');
                subject = null;
                continue;
            } else if (firstKin && firstKin.roles && lineSubject && !firstKin.chez && /^\s*$/.test(sentence.slice(0, firstKin.start)) && firstKin.roles[0] !== 'index') lineMixed = true;
            // "Père né en 1939. Fils unique": his
            if (!lineFirst && !toks.length && /^\s*(?:enfant|fils|fille) unique\s*$/.test(sentence)) {
                var only_ = partnerLine ? (partnerLine.targets || [])[0] : lineSubject;
                if (only_ && only_.role !== 'index') { merge(only_.attrs, attributes(new View(norm, [[base, base + sentence.length]]))); subject = only_; continue; }
            }
            var childList = null;
            // "Fratrie de 4 : un frère né en 1950 ; deux sœurs nées en …": the same sibship goes on after the semicolon
            if (!lineFirst && semiSibship && /;\s*$/.test(norm.text.slice(0, base)) && toks[0] && toks[0].type === 'group' && toks[0].kind === 'sibling' && !toks[0].half
                && /^\s*(?:(?:et|and)\s+)?(?:(?:her|his|the|their)\s+)?$/.test(sentence.slice(0, toks[0].start)) && semiSibship.members.filter(function (p) { return !p.pooled && !p.inSubset; }).length >= toks[0].n) sibship = semiSibship;
            if (pendingSibship) { sibship = pendingSibship; if (!lineSubject) lineSubject = pendingSibship.lineSubject; }

            var PARTNER = /\b(?:conjointe?|epoux|epouse|mari|compagnon|compagne|partner|husband|wife)\b/;
            var partnerBefore = partnerTalk;
            if (toks.length && (toks[0].role === 'partner' || (toks[0].type === 'absorb' && PARTNER.test(sentence.slice(toks[0].start, toks[0].end))))) { partnerTalk = true; partnerSkip = null; }
            else if (!(partnerTalk && /;\s*$/.test(norm.text.slice(0, base)) && toks.length && toks[0].type === 'pronoun')) partnerTalk = false;
            // D13: "Conjoint : … A eu une fille d'une première union", "son mari a un fils d'un premier mariage":
            // a child of the partner and of another partner of the partner
            var partnerKids = function (t, k) {
                var after = sentence.slice(t.end, toks[k + 1] ? toks[k + 1].start : sentence.length);
                if (!(t.type === 'group' && t.kind === 'child' && !t.half && (t.other || UNION.test(after) || UNION.test(sentence.slice(0, t.start))))) return false;
                var kids = [];
                for (var i = 0; i < t.n && i < 15; i++) kids.push(person({ role: 'partnerChild', sex: t.sex, match: false }));
                t.targets = kids;
                lastGroup = { kind: 'child', sex: t.sex, members: kids, sentence: sm.index };
                groups.push(lastGroup);
                if (kids.length === 1) lastSingle = kids[0];
                // the partner is in the tree now, as their other parent
                var ui = partnerSkip ? unhandled.indexOf(partnerSkip) : -1;
                if (ui >= 0 && PARTNER.test(normalise(partnerSkip.text).text) && normalise(partnerSkip.text).text.trim().split(/\s+/).length <= 3) unhandled.splice(ui, 1);
                return true;
            };
            // "Sa grand-mère a eu un cancer du sein et sa sœur un cancer de l'ovaire", "Son père a eu … et ses deux frères aussi":
            // whose sister, whose brothers? The text does not say: listed, not placed (PLAN.md, D10). Not after a brother or a
            // sister of the index case (the same ones), nor in "sa mère et sa sœur ont eu…" (two relatives of the index case).
            function whoseSiblings(t, gap) {
                if (!prev || !/^(?:person|pronoun)$/.test(prev.type) || prev.chez || /patient|proband|index|consultant/i.test(raw(t))) return false;
                gap = gap.replace(/\([^()]*\)/g, '');
                if (!/(?:^|[\s,])(?:et|and)\s+(?:sa|son|ses|his|her)\s[a-z\s-]*$/.test(gap + sentence.slice(t.start, t.end).replace(/\d+/g, ''))) return false;
                if (!/\b(?:a (?:aussi |egalement )?(?:eu|fait|presente|developpe)|avait|est (?:dece|mort|atteinte?\b|porteu|suivie?\b|traitee?\b)|etait|had|died|was|developed|carries)/.test(gap)) return false;
                // "her mother and brother had …, but her mother died at 54 and her brother at 46": named before
                if (norm.english && persons.some(function (p) { return p.role === 'sibling' && !p.dropped && p.sex === t.sex; })) return false;
                if (prev.targets.length === 0) return prev.skipped && prev.skipped.reason === 'side';
                return prev.targets.length === 1 && !/^(?:index|sibling|half|partner)$/.test(prev.targets[0].role);
            }
            // "Un oncle maternel a eu un cancer ; il a deux filles": one relative who opens the sentence, as "Son oncle maternel"
            function aloneFirst(t, k) {
                return t.type === 'group' && t.n === 1 && t.kind !== 'child' && toks.slice(0, k).every(function (x) { return x.type === 'branch'; })
                    && /^[\s*•-]*(?:(?:(?:du |de |cote |branche |on |the )?[a-z' ]{0,30}(?:cote|branche|ligne|side)[a-z ]{0,20}|(?:cote )?(?:paternel|maternel)(?:le)?|a noter)\s*[,:]\s*)?(?:il y a |on note |on retrouve )?$/.test(sentence.slice(0, t.start));
            }
            var theirs = null;
            var lineOwner = null;    // the children of the relative the line is about
            var blocked = false;     // the rest of the sentence is about someone not placed
            toks.forEach(function (t, k) {
                if (blocked) { t.targets = []; return; }
                t.alone = aloneFirst(t, k);
                var gapBefore = sentence.slice(prev ? prev.end : 0, t.start);
                t.targets = [];
                if (t.counted) {
                    // "s'inquiète pour ses enfants de 29 et 33 ans": children not named before
                    var kidsKnown = groups.some(function (g) { return g.kind === 'child'; }) || persons.some(function (p) { return p.role === 'child' && !p.dropped; });
                    var whoseKids = prev && prev.targets && prev.targets.length === 1 ? prev.targets[0] : null;
                    if (!kidsKnown || (whoseKids && whoseKids.role !== 'index')) { t.type = 'group'; t.n = t.counted; }
                }
                // "Conjoint : M. D., 40 ans": the partner, not the index case
                if (t.type === 'person' && t.civil && prev && prev.type === 'absorb' && PARTNER.test(sentence.slice(prev.start, prev.end)) && /^[\s:*,]*$/.test(gapBefore)) { prev = t; return; }
                // "A eu une fille d'une première union" right after the partner's line
                if (k === 0 && partnerBefore && !partnerTalk && /^[\s*•-]*(?:a eu|a|avait eu|avait|has had|has|had)\s+$/.test(gapBefore) && partnerKids(t, k)) { prev = t; return; }
                if (partnerTalk && (k > 0 || t.type === 'pronoun')) {
                    var own_ = sentence.slice(t.start, t.end);
                    // "Son mari a un frère": the partner's brother
                    // "Son conjoint a 40 ans, il a une fille d'une première union": the partner's daughter
                    var ofPartner = (k === 1 || (k === 2 && !norm.english && toks[1].type === 'pronoun')) && toks[0].type === 'absorb' && t.type === 'group' && POSSESS.test(gapBefore);
                    if (ofPartner && partnerKids(t, k)) { prev = t; return; }
                    if (ofPartner || t.type === 'pronoun' || ((t.type === 'person' || t.type === 'group') && (/^(?:(?:et|de|chez|pour|a|and)\s+)?(?:sa|son|ses|his|her)\s/.test(own_) || /\b(?:sa|son|ses|his|her)\s+$/.test(gapBefore)))) {
                        if (t.type !== 'pronoun') { skip(raw(t), 'relative'); t.skipped = unhandled[unhandled.length - 1]; }
                        prev = t; return;
                    }
                }
                if (t.ofCivil != null) {                // "la sœur de Mme Claire D. (34 ans)": over the name too
                    var oAt = norm.map[base + t.ofCivil], om = CIVIL.exec(norm.src.slice(Math.max(0, oAt - 1)));
                    if (om && om.index <= 1) { var oEnd = oAt - 1 + om.index + om[0].length; while (base + t.end < norm.text.length && t.end < sentence.length && norm.map[base + t.end] < oEnd) t.end++; }
                }
                if (t.ofOther) { skip(raw(t), 'relative'); t.skipped = unhandled[unhandled.length - 1]; prev = t; return; }
                if (t.type === 'childList') {
                    childList = { at: t.start }; prev = t;
                    if (lineFirst && !norm.english && toks[0] === t) { lineKids = true; if (/^\s*:\s*(?:aucun\w*|neant|non|0|pas)\b/.test(sentence.slice(t.end))) noKids = true; }
                    return;
                }
                t.chez = /^(?:chez|in)\b/.test(sentence.slice(t.start, t.end)) || /\b(?:chez|in)\s+(?:(?:son|sa|ses|le|la|les|l|leur|leurs|his|her|their|the)\s+)?$|\b(?:chez|in)$/.test(gapBefore);
                if (!t.chez && !norm.english) diseaseBefore(t, k, toks, sentence, base);
                if (t.type === 'back') {
                    t.targets = t.of.targets.slice(); if (t.targets.length === 1) lastSingle = t.targets[0];
                    t.skipped = t.of.skipped;
                    prev = { type: t.of.type, kind: t.of.kind, role: t.of.role, sex: t.of.sex, n: 1, targets: t.targets, start: t.start, end: t.end };
                    prevOwner = t.kids.ownerBefore || null;
                    return;
                }
                if (t.type === 'branch') { branch = t.side; }
                else if (t.type === 'sibship') {
                    // whose? "Il est issu d'une fratrie de 4", "Sa mère est issue d'une fratrie de 5",
                    // "Père né en 1972. Fratrie de 4 :" (the relative the line is about)
                    var sOwner = prev ? ((prev.type === 'person' || prev.type === 'pronoun') && prev.targets.length === 1 ? prev.targets[0] : undefined)
                                      : (lineSubject || null);
                    // "Mère décédée à 82 ans, …" and on the next line, with no blank line, "Fratrie de 10 :": the mother's
                    //   (a heading alone on its line, the list below; not when the line before had its own sibship)
                    if (!prev && !sOwner && lineFirst && prevLineSubject && prevLineSubject.role !== 'index' && /^[\s*•-]*$/.test(sentence.slice(0, t.start)) && /^\s*:?\s*$/.test(sentence.slice(t.end))) { sOwner = prevLineSubject; lineSubject = sOwner; }
                    lineSibship = true;
                    if (sOwner && sOwner.role === 'index') sOwner = null;
                    var sSpec = sOwner === undefined ? null
                              : !sOwner ? { role: 'sibling' }
                              : (sOwner.role === 'father' || sOwner.role === 'mother') ? { role: 'parentSibling', side: sOwner.role === 'father' ? 'P' : 'M' }
                              : (GRANDPARENT.test(sOwner.role) || /^(parentSibling|siblingOf|parentOf)$/.test(sOwner.role)) ? { role: 'siblingOf', ownerId: sOwner.id }
                              : null;
                    if (sSpec && t.open) sibship = { spec: sSpec, owner: sOwner, members: [], tok: t, open: true };
                    else if (sSpec && t.n > 1) {
                        if (sSpec.role === 'sibling') ownSibs = Math.max(ownSibs, t.n - 1);
                        var sMembers = [];
                        for (var si = 0; si < t.n - 1; si++) sMembers.push(person({ role: sSpec.role, sex: t.sex || 'U', side: sSpec.side, ownerId: sSpec.ownerId, match: false }));
                        sMembers.forEach(function (p) { p.fromSibship = true; });
                        sibship = { spec: sSpec, owner: sOwner, members: sMembers, tok: t };
                        lastGroup = { kind: 'sibling', sex: 'U', members: sMembers, sentence: sm.index, sibship: true };
                        groups.push(lastGroup);
                        lastSingleSince = false;
                        t.targets = sMembers;
                    }
                }
                else if (t.type === 'absorb') { skip(raw(t), t.why || 'relative'); t.skipped = unhandled[unhandled.length - 1]; if (k === 0 && partnerTalk) partnerSkip = t.skipped; }
                else if (t.type === 'person' && t.civil && prev && prev.type === 'person' && prev.targets.length === 1 && /^\s*,?\s*$/.test(gapBefore)) {
                    // "Son père, Monsieur DUPONT Jean, …": the father, not the index case
                    t.targets = prev.targets.slice();
                    if (t.targets[0].role === 'index' && !civilOfIndex) civilOfIndex = { at: norm.map[base + t.start] };   // "Le propositus, M. Thomas R."
                    if (t.targets[0].role === 'index' && t.sexHint && !civilSex) civilSex = t.sexHint;
                } else if (t.type === 'person' && t.byName) {
                    // a relative by her first name: the one who was given it; "Lily's daughter", or nobody found: listed
                    var ofThat = t.ofName ? [] : persons.filter(function (p) { if (p.dropped) return false; var own_ = normalise(p.attrs.civil || p.firstName || '').text; return own_ === normalise(t.byName).text || own_.split(/\s+/).indexOf(normalise(t.byName).text) >= 0; });
                    // "a child, Julie, 32": her first name, said for the first time
                    if (!ofThat.length && !t.ofName && prev && /^(?:group|person)$/.test(prev.type) && prev.targets && prev.targets.length === 1 && prev.targets[0].role !== 'index' && /^\s*,\s*$/.test(gapBefore)) t.targets = prev.targets.slice();
                    else if (ofThat.length === 1) { t.targets = ofThat; lastSingle = ofThat[0]; remember(lastSingle); lastSingleSince = true; }
                    else { skip(originalOf(norm, base, base + sentence.length).trim(), 'relative'); t.skipped = null; blocked = true; }
                } else if (t.type === 'person' && t.ofRole) {
                    // "MGM's sister": a great-aunt; "PGF's mother": a great-grandmother
                    var gOwner = role(t.ofRole), greats = [];
                    if (t.role === 'parentOfRole') greats = [parentOf(gOwner, t.sex)];
                    else for (var gi = 0; gi < t.n && gi < 12; gi++) greats.push(person({ role: 'siblingOf', ownerId: gOwner.id, sex: t.sex, match: true }));
                    t.targets = greats;
                    if (greats.length === 1) { lastSingle = greats[0]; remember(lastSingle); }
                    else { lastGroup = { kind: 'sibling', sex: t.sex, members: greats, sentence: sm.index }; groups.push(lastGroup); }
                    lastSingleSince = greats.length === 1;
                } else if (t.type === 'person') {
                    var list = t.roles;
                    if (t.civil && !civilOfIndex) civilOfIndex = { at: norm.map[base + t.start] };
                    if (t.civil) {
                        var cAt = norm.map[base + t.start], cm = CIVIL.exec(norm.src.slice(Math.max(0, cAt - 1)));
                        if (cm && cm.index <= 1) {
                            var cEnd = Math.max(0, cAt - 1) + cm.index + cm[0].length, ce = t.end;
                            while (base + ce < norm.text.length && norm.map[base + ce] < cEnd) ce++;
                            if (ce > t.end && ce <= sentence.length) t.end = ce;
                        }
                    }
                    // "La mère de celle-ci", "le père de ce dernier": a parent of the relative just named
                    var latter = list && list.length === 1 && (list[0] === 'mother' || list[0] === 'father')
                        && sentence.slice(t.end).match(/^\s*(?:de|d)\s+(?:celle-ci|celui-ci|cette derniere|ce dernier|celle ci|celui ci|elle|lui)\b|^\s*of (?:the latter|her|him)\b/);
                    if (latter) {
                        var ofWhom = lastSingle || prevSubject, up = null;
                        if (ofWhom && (ofWhom.role === 'mother' || ofWhom.role === 'father')) up = (list[0] === 'mother' ? 'gm' : 'gp') + (ofWhom.role === 'mother' ? 'm' : 'p');
                        if (up) { list = [up]; t.end += latter[0].length; }
                        else { skip(raw(t) + latter[0], 'relative'); t.skipped = unhandled[unhandled.length - 1]; t.targets = []; list = null; t.end += latter[0].length; }
                    }
                    // "2 kids: girl 18, boy 15", "had two children (boy 14, girl 11) with a previous partner": those just counted
                    var kidPool = t.listedKid && lastGroup && lastGroup.kind === 'child' && lastGroup.sentence === sm.index
                        ? lastGroup.members.filter(function (p) { return !p.inSubset && (p.sex === 'U' || p.sex === t.sex); }) : [];
                    if (latter && !list) { /* listed as not placed */ }
                    else if (t.role === 'grandparent' || t.role === 'grandparents') {
                        var side = t.side || branch;
                        if (!side && t.role === 'grandparent') { // "sa grand-mère" after "sa grand-mère paternelle"
                            var known = ['p', 'm'].filter(function (x) { return roles[(t.sex === 'M' ? 'gp' : 'gm') + x]; });
                            if (known.length === 1) side = known[0] === 'p' ? 'P' : 'M';
                        }
                        if (!side) { skip(raw(t), 'side'); t.skipped = unhandled[unhandled.length - 1]; list = []; }
                        else if (t.role === 'grandparents') list = side === 'P' ? ['gpp', 'gmp'] : ['gpm', 'gmm'];
                        else list = [(t.sex === 'M' ? 'gp' : 'gm') + (side === 'P' ? 'p' : 'm')];
                    }
                    var holder = (t.twinWithOwner && prev && (prev.type === 'person' || prev.type === 'pronoun') && prev.targets.length === 1 && POSSESS.test(gapBefore)) ? prev.targets[0] : null;
                    var bare = /^(?:pere|papa|father|dad|daddy|mere|maman|mother|mum|mom)\b/.test(sentence.slice(t.start, t.end));
                    if (kidPool.length) { t.targets = [kidPool[0]]; kidPool[0].inSubset = true; kidPool[0].sex = t.sex; }
                    else if (list && bare && (k > 0 || !lineFirst) && lineSubject && GRANDPARENT.test(lineSubject.role) && /^(father|mother)$/.test(list[0]) && list.length === 1)
                        t.targets = [parentOf(lineSubject, list[0] === 'father' ? 'M' : 'F')];
                    else if (list) t.targets = list.map(role);
                    else if (latter) { t.targets = []; }                       // "la mère de celle-ci", not placed: listed above
                    else if (t.twinWithOwner && holder && (holder.role === 'father' || holder.role === 'mother')) {
                        // "son père a un frère jumeau": an uncle, twin of the father
                        t.targets = [claim('parentSibling', t.sex, holder.role === 'father' ? 'P' : 'M')];
                        t.twinOwner = holder;
                    }
                    else if (/^(?:sibling|child|parentSibling)$/.test(t.role) && !t.twin && (theirs = givenBefore(t, givenAfter(sentence, base, t.end)))) t.targets = [theirs];
                    else if ((t.role === 'sibling' || t.role === 'child') && /\b(?:cette|cet|ce|this|that|belonging to(?: her| his| the)?)\s+$/.test(sentence.slice(0, t.start)) && namedBefore(t.role, t.sex, '')) {
                        t.targets = [namedBefore(t.role, t.sex, '')];          // "ce frère": the brother already named
                    }
                    else if (t.role === 'sibling' && !t.theOne && whoseSiblings(t, gapBefore)) { skip(raw(t).replace(/^(?:et|and)\s+/i, ''), 'whose'); t.skipped = unhandled[unhandled.length - 1]; }
                    else if (t.role === 'partner') t.targets = [person({ role: 'partner', sex: t.sex, match: true, label: raw(t) })];
                    else if (t.childOfNext) { t.targets = []; }
                    else if (t.role === 'cousin' || t.cousinTok) {
                        var cTok = t.cousinTok || t, pTok = cTok.parentTok, cs_ = cTok.side || pTok.side || branch;
                        if (!cs_) { skip(raw(t), 'side'); t.skipped = unhandled[unhandled.length - 1]; }     // no side said: listed (D2)
                        else {
                            if (!pTok.kin) { pTok.kin = claim('parentSibling', pTok.sex, cs_); cTok.kin = person({ role: 'childOf', ownerId: pTok.kin.id, sex: cTok.sex, match: true }); }
                            t.targets = [t.kin];
                        }
                    }
                    else if (t.role === 'child' && /^(?:et|and)\s+(?:son|sa|his|her)\s/.test(sentence.slice(t.start, t.end)) && /[a-z]/.test(gapBefore) && prev && /^(?:person|group|subset)$/.test(prev.type) && prev.targets.length === 1
                             && /^(sibling|half|parentSibling|siblingOf)$/.test(prev.targets[0].role) && !tooOldFor(prev, t, sentence)
                             && toks.slice(0, k - 1).every(function (x) { return x.type === 'pronoun' || x.type === 'branch' || (x.roles && /^(?:index|father|mother)$/.test(x.roles[0])) || (prev.type === 'subset' && x.type === 'group'); })) {
                        // "Sa tante maternelle a eu un cancer du sein à 47 ans et sa fille un cancer de l'ovaire": the aunt's daughter
                        // ("sa sœur et sa fille vont bien", "son frère a…, sa sœur… et sa fille…": relatives of the patient, listed)
                        t.targets = [person({ role: 'childOf', ownerId: prev.targets[0].id, sex: t.sex, match: true })];
                    }
                    else if (t.role === 'child' && /^(?:son|sa|leur|his|her|their)\s/.test(sentence.slice(t.start, t.end)) && prev && (prev.type === 'person' || prev.type === 'pronoun') && prev.targets.length === 1
                             && /^(sibling|half|parentSibling|child|childOf|siblingOf)$/.test(prev.targets[0].role) && /(?:,|\bet|\band)\s*$/.test(gapBefore) && !tooOldFor(prev, t, sentence)) {
                        // "elle a aussi des kystes, et son petit garçon Léo (6 ans)": the sister's son
                        t.targets = [person({ role: 'childOf', ownerId: prev.targets[0].id, sex: t.sex, match: true })];
                    }
                    else if (t.role === 'child' && k === 0 && /^(?:son|sa|leur|his|her|their)\s/.test(sentence.slice(t.start, t.end)) && /;\s*$/.test(norm.text.slice(0, base)) && /^\s*(?:et |and )?$/.test(sentence.slice(0, t.start))
                             && prevSubject && /^(sibling|half|parentSibling|child|childOf|siblingOf)$/.test(prevSubject.role)) {
                        // "Sa tante paternelle a eu un cancer ; son fils a eu un mélanome": the aunt's son
                        t.targets = [person({ role: 'childOf', ownerId: prevSubject.id, sex: t.sex, match: true })];
                    }
                    else if (t.theOne && !/^\s*(?:de la|du|de l|d une?|d|of|de)\s/.test(sentence.slice(t.end)) && (theirs = lastSibship(t.sex, 1))) { theirs[0].inSubset = true; t.targets = theirs; }
                    // "her only brother … Her brother left one son": the same one
                    else if (norm.english && t.role === 'sibling' && persons.some(function (p) { return p.theOnly && p.sex === t.sex; }) && !/\bone $/.test(gapBefore)) t.targets = [persons.filter(function (p) { return p.theOnly && p.sex === t.sex; })[0]];
                    // "her mother, brother and sister suffered from …, but … her brother died at 46": the same sister, when only one was named
                    else if (norm.english && sameAgain(t, k, toks, sentence) && !otherName(sameAgain(t, k, toks, sentence), givenAfter(sentence, base, t.end))) t.targets = [sameAgain(t, k, toks, sentence)];
                    // "her sister just got a BRCA1 result, sister had breast cancer at 39": the same sister
                    else if (norm.english && prev && prev.type === 'person' && prev.role === t.role && prev.sex === t.sex && prev.targets.length === 1 && /^(?:her|his|their|the)\s/.test(sentence.slice(prev.start, prev.end)) && /^(?:sister|brother|son|daughter)$/.test(sentence.slice(t.start, t.end))
                             && /,\s*$/.test(gapBefore)) t.targets = prev.targets.slice();
                    else if (t.role === 'sibling' || t.role === 'child') {
                        t.targets = [claim(t.role, t.sex, '', givenAfter(sentence, base, t.end))];
                        if (norm.english && !/\b(?:other|another|one|an?|half|second|third)\s+\w+$/.test(sentence.slice(0, t.end))) t.targets[0].ownNamed = true;
                        if (norm.english && t.role === 'sibling' && /\bonly\s+$/.test(sentence.slice(0, t.start))) t.targets[0].theOnly = true;
                        // "sa sœur a une jumelle": the twin of the sister
                        if (holder && (holder.role === 'index' || holder.role === 'sibling')) t.twinOwner = holder;
                    }
                    else {
                        var sd = t.side || branch;
                        // "Son cousin germain paternel, fils d'un oncle": the side said of the cousin
                        if (!sd && t.role === 'parentSibling') sd = cousinSide(k);
                        // "la grand-mère maternelle … et sa fille, la tante …": the side of the grandparent named before
                        if (!sd && t.role === 'parentSibling') for (var gq = k - 1; gq >= 0 && !sd; gq--) {
                            var gt = toks[gq].targets && toks[gq].targets.length === 1 ? toks[gq].targets[0] : null;
                            if (gt && GRANDPARENT.test(gt.role)) sd = gt.role.slice(-1) === 'p' ? 'P' : 'M';
                        }
                        // "Cette tante", and "La tante paternelle …" when one was named before: the same one
                        var shown = /\b(?:cette|cet|ce|ladite|ledit|this|that|belonging to(?: her| his| the)?)\s+$/.test(sentence.slice(0, t.start)) || /^(?:la|le|l|the)\s/.test(sentence.slice(t.start, t.end))
                            ? namedBefore(t.role, t.sex, t.side || sd) : null;
                        if (shown) t.targets = [shown];
                        else if (!sd) { skip(raw(t), 'side'); t.skipped = unhandled[unhandled.length - 1]; }
                        else t.targets = [claim(t.role, t.sex, sd, givenAfter(sentence, base, t.end))];
                    }
                    if (prev && prev.type === 'person' && prev.targets.length === 1 && t.targets.length <= 1 && /^\s*,\s*$/.test(gapBefore)
                        && (t.ofCivil != null || /^\s*(?:de la|du|de l|d)\s*(?:patiente?|consultante?|probande?|cas index|index|madame|monsieur|mme)\b/.test(sentence.slice(t.end)))) {
                        // the same person named again from the patient's side ("sa fille, la tante de la patiente"):
                        // the first is not a relative of her own, even when the second cannot be placed
                        var p0 = prev.targets[0];
                        if (p0 !== t.targets[0] && p0.role !== 'index' && !roles[p0.role] && !hasAttributes(p0.attrs)) p0.dropped = true;
                        prev.targets = t.targets.slice();
                    }
                    // "This 36-year-old electrician … His mother": the first pronoun
                    if (t.intro && !t.sexHint && !civilSex) { var pr_ = norm.text.slice(base + t.end).match(/\b(he|his|she|her)\b/); if (pr_) civilSex = /^h(?:e|is)$/.test(pr_[1]) ? 'M' : 'F'; }
                    if (t.sexHint && !indexSex) indexSex = t.sexHint;
                    if ((t.civil || t.strongSex) && t.sexHint && !civilSex) civilSex = t.sexHint;
                    if (t.targets.length === 1) { lastSingle = t.targets[0]; remember(lastSingle); }
                    lastSingleSince = true;
                } else if (t.type === 'pronoun') {
                    lastSingleSince = true;
                    var pair = t.distrib ? toks.slice(0, k).reverse().filter(function (x) { return x.targets && x.targets.length > 1; })[0] : null;
                    var mine = pair ? pair.targets.filter(function (p) { return p.sex === t.sex; }) : [];
                    if (mine.length === 1) t.targets = mine;
                    else if (t.plural) t.targets = lastGroup ? lastGroup.members : [];
                    else {
                        var same = lastSingle && lastSingle.role !== 'index' && (lastSingle.sex === t.sex || lastSingle.sex === 'U');
                        var target = same ? lastSingle : null;
                        // "une grande sœur Mélanie (34 ans) qui a passé une échographie et elle a…": the one just named
                        var one = prev && prev.type === 'group' && prev.targets && prev.targets.length === 1 ? prev.targets[0] : null;
                        if (one && one.sex === t.sex && one.role !== 'index') target = one;
                        // "Son père a eu un lymphome. Il est décédé.": at the start of a sentence, the
                        // relative the previous sentence was about, when the sex agrees
                        // (not when the sentence names other relatives: "She has a brother." is the patient)
                        var afterSemi = /;\s*$/.test(norm.text.slice(0, base));
                        if (!target && !lastSingle && (!namesKin || afterSemi) && prevSubject && prevSubject.role !== 'index' && prevSubject.sex === t.sex) target = prevSubject;
                        // "Il" in a new sentence, when the index case is a woman: the last man named
                        // the patient writes: "she" is never the patient
                        if (!target && (norm.extra || {}).ownVoice) target = lastBySex[t.sex] || prevSubject && prevSubject.role !== 'index' && prevSubject.sex === t.sex && prevSubject || null;
                        var idxSex = indexSex || (roles.index && roles.index.sex) || '';
                        if (!target && idxSex && idxSex !== t.sex && lastBySex[t.sex]) target = lastBySex[t.sex];
                        t.targets = [target || role('index')];
                        if (!target && !indexSex) indexSex = t.sex;
                        lastSingle = t.targets[0];
                    }
                } else if (t.type === 'groupRef') {
                    for (var g = groups.length - 1; g >= 0; g--) {
                        if (groups[g].kind === t.kind && (t.sex === 'U' || groups[g].sex === t.sex || groups[g].sex === 'U')) { t.targets = groups[g].members; break; }
                    }
                } else if (t.type === 'subset') {
                    if (t.nameAt != null) {
                        var sw = originalOf(norm, base + t.nameAt, base + t.nameEnd).split(/\s+/);
                        var capital = function (w) { return new RegExp('^[' + UP + ']').test(w); };
                        if (!capital(sw[0]) || NOT_FIRST_NAME.test(normalise(sw[0]).text.trim()) || NOT_A_NAME.test(normalise(sw[0]).text.trim())) { prev = t; return; }
                        t.givenName = sw.length === 2 && sw[1].length > 1 && sw[1] === sw[1].toUpperCase() ? sw[1] + ' ' + sw[0] : sw[0];
                    }
                    var fromG = t.enumerated && enumGroup && enumGroup.members.some(unlisted) ? enumGroup : lastGroup;
                    // "Sa mère a 2 filles dont Laure qui…", the two not placed: Laure with them, in the same passage
                    if (t.givenName && prev && prev.skipped && prev.type === 'group') {
                        t.skipped = prev.skipped; t.end = t.start; prev = t; return;     // its text follows, with what is said of her
                    }
                    if (!fromG && norm.english && semiGroup && /;\s*$/.test(norm.text.slice(0, base))) fromG = semiGroup;
                    // "Elle a deux sœurs. L'une a eu un cancer, l'autre va bien.": those of the sentence before
                    if (!fromG && semiGroup && semiGroup.members.length > 1 && /^(?:l (?:une?|autre)|une? autre)$/.test(sentence.slice(t.start, t.end))) fromG = semiGroup;
                    if (fromG) {
                        var pick = fromG.members.filter(function (p) { return !p.inSubset; });
                        if (t.rank && pick.length > 1) {
                            // the ages said just before, in the order of the group: "(35, 32 et 28 ans)"; else the order of birth
                            var said = (gapBefore.match(/\b\d{1,3}\b/g) || []).map(Number);
                            if (said.length === pick.length && !fromG.byAge) fromG.byAge = pick.slice().sort(function (x, y) { return said[pick.indexOf(y)] - said[pick.indexOf(x)]; });
                            var ranked = fromG.byAge || fromG.members, chosen = ranked[t.rank === 'first' ? 0 : t.rank === 'last' ? ranked.length - 1 : 1];
                            if (pick.indexOf(chosen) >= 0) pick = [chosen];
                        }
                        pick = pick.slice(0, t.n);
                        pick.forEach(function (p) {
                            p.inSubset = true;
                            if (t.sex !== 'U' && p.sex === 'U') p.sex = t.sex;
                        });
                        t.targets = pick;
                        t.group = fromG;
                        if (t.givenName && pick.length === 1) pick[0].firstName = t.givenName;
                        if (pick.length === 1) lastSingle = pick[0];
                        if (t.enumerated) lastSingleSince = true;
                    }
                } else if (t.type === 'named' && t.civilOther) {
                    // "Mme Claire VERNOUX née le 03/06/1976": someone else than the index case, by her title and name
                    var oAt_ = norm.map[base + t.start], oid = identity(norm.src.slice(Math.max(0, oAt_ - 1)));
                    var om_ = CIVIL.exec(norm.src.slice(Math.max(0, oAt_ - 1)));
                    if (om_ && om_.index <= 1) { var oEnd_ = oAt_ - 1 + om_.index + om_[0].length; while (t.end < sentence.length && norm.map[base + t.end] < oEnd_) t.end++; }
                    var oName = (oid && oid.civilName) || (om_ ? om_[2].trim() : '');
                    var oKid = childList && t.start > childList.at;
                    if (prev && (prev.type === 'person' || prev.type === 'group') && prev.targets.length === 1 && prev.targets[0].role !== 'index' && /^\s*,?\s*$/.test(gapBefore)) {
                        // "accompagnée de sa fille Anne VASSELIN", then "Enfants : une fille Mme VASSELIN Anne": one daughter
                        var nameKey = function (x) { return normalise(x || '').text.trim().split(/\s+/).sort().join(' '); };
                        var twice = oName && persons.filter(function (p) { return p !== prev.targets[0] && !p.dropped && p.role === prev.targets[0].role && (p.ownerId || null) === (prev.targets[0].ownerId || null) && nameKey(p.firstName || p.attrs.civil) === nameKey(oName); })[0];
                        if (twice && !hasAttributes(prev.targets[0].attrs)) {
                            prev.targets[0].dropped = true;
                            if (lastGroup) lastGroup.members = lastGroup.members.map(function (p) { return p === prev.targets[0] ? twice : p; });
                            prev.targets = [twice];
                        }
                        t.targets = prev.targets.slice();                 // "Sa fille, Mme Claire VERNOUX, …"
                    } else if (oKid) {
                        t.targets = [person({ role: 'child', sex: t.sex, match: false })];
                    } else if (sibship && /^\s*(?::|,|;|et|,\s*et)?\s*$/.test(gapBefore) || (sibship && prev && prev.type === 'named' && prev.targets.length && /(?:,|\bet)\s*$/.test(gapBefore))) {
                        // one of the brothers and sisters counted, by title and name
                        var sp_ = sibship.members.filter(function (p) { return !p.pooled && !p.inSubset; })[0];
                        if (sp_) sp_.pooled = true; else { sp_ = person({ role: sibship.spec.role, sex: t.sex, side: sibship.spec.side, ownerId: sibship.spec.ownerId, match: false }); sp_.fromSibship = true; overCount(); }
                        t.targets = [sp_];
                    } else { skip(raw(t), 'relative'); t.skipped = unhandled[unhandled.length - 1]; }
                    if (t.targets.length) {
                        if (t.sex !== 'U' && (t.targets[0].sex || 'U') === 'U') t.targets[0].sex = t.sex;
                        t.targets[0].firstName = t.targets[0].firstName || oName;
                        lastSingle = t.targets[0]; remember(lastSingle); lastSingleSince = true;
                    }
                } else if (t.type === 'named') {
                    // "Claire née en 1966": in capitals in the letter, one of the brothers and sisters listed
                    var nm = raw(t);
                    // "Yvonne GARNIER": the surname in capitals ("GARNIER Yvonne", as in the table); any other word is not part of the name
                    if (t.firstLen && t.firstLen < t.end - t.start) {
                        var nw = nm.split(/\s+/);
                        if (nw.length === 2 && nw[1].length > 1 && nw[1] === nw[1].toUpperCase() && !NOT_NAMES.test(nw[1])) nm = nw[1] + ' ' + nw[0];
                        // "Jean Luc né en 1946": two first names
                        else if (!norm.english && nw.length === 2 && nw.every(function (w) { return new RegExp('^[' + UP + '][' + LOW + ']{2,}(?:-[' + UP + '][' + LOW + ']+)?$').test(w) && !NOT_FIRST_NAME.test(normalise(w).text.trim()) && !NOT_A_NAME.test(normalise(w).text.trim()); })) nm = nw.join(' ');
                        else { t.end = t.start + t.firstLen; nm = raw(t); }
                    }
                    var kidEnum = kidsOf && t.start > kidsOf.at && kidsOf.group.members.some(unlisted) ? kidsOf.group : null;
                    var namedFrom = childList && t.start > childList.at ? 'children' : kidEnum ? 'kids' : sibship && sibship.members.some(function (p) { return !p.pooled && !p.inSubset; }) ? 'pool'
                                  : enumGroup && enumGroup.kind === 'sibling' && enumGroup.members.some(unlisted) ? 'enum' : sibship ? 'extra' : '';
                    // "dont un qui a eu une fille, Lucienne décédée à 46 ans": the name of the one just named, not one more
                    if (prev && prev.type !== 'named' && prev.targets && prev.targets.length === 1 && prev.targets[0].role !== 'index' && /^\s*,\s*$/.test(gapBefore)) namedFrom = 'same';
                    if (namedFrom === 'same') {
                        t.targets = prev.targets.slice();
                        if (t.sex !== 'U' && (t.targets[0].sex || 'U') === 'U') t.targets[0].sex = t.sex;
                        t.targets[0].firstName = t.targets[0].firstName || nm;
                        lastSingle = t.targets[0]; lastSingleSince = true;
                    }
                    else if (namedFrom && new RegExp('^[' + UP + ']').test(nm) && !NOT_FIRST_NAME.test(normalise(nm).text.trim())) {
                        var np;
                        if (namedFrom === 'pool') { np = sibship.members.filter(function (p) { return !p.pooled && !p.inSubset; })[0]; np.pooled = true; }
                        else if (namedFrom === 'kids') { np = kidEnum.members.filter(unlisted)[0]; np.inSubset = true; }
                        else if (namedFrom === 'enum') { np = enumGroup.members.filter(unlisted)[0]; np.inSubset = true; }
                        else if (namedFrom === 'children') np = person({ role: 'child', sex: 'U', match: false });
                        else { np = person({ role: sibship.spec.role, sex: 'U', side: sibship.spec.side, ownerId: sibship.spec.ownerId, match: false }); overCount(); }
                        if (t.sex !== 'U') np.sex = t.sex;
                        np.firstName = nm;
                        t.targets = [np];
                        lastSingle = np; remember(np); lastSingleSince = true;
                    }
                } else if (t.type === 'group' && t.twinsOnly && prev && prev.targets && prev.targets.length
                           && /^\s*(?:,|:)?\s*(?:(?:qui|ils|elles|they|who)\s+)?(?:sont|etaient|are|were)?\s*$/.test(gapBefore)) {
                    // "deux frères, de vrais jumeaux", "ses deux fils sont jumeaux", "elle et sa sœur sont jumelles",
                    // "une sœur jumelle, de vraies jumelles": the people just named
                    var named = prev.targets.slice(), j = k - 1;
                    while (j > 0 && toks[j - 1].targets && toks[j - 1].targets.length && AND.test(sentence.slice(toks[j - 1].end, toks[j].start))) {
                        toks[j - 1].targets.forEach(function (p) { if (named.indexOf(p) < 0) named.unshift(p); });
                        j--;
                    }
                    if (named.length === 1 && named[0].twin) {
                        if (t.twin !== '?') persons.forEach(function (p) { if (p.twin && p.twin.id === named[0].twin.id) p.twin.zyg = t.twin; });
                        t.targets = named; t.twin = null;   // what follows still describes them
                    } else t.targets = named;
                } else if (t.type === 'group' && t.twinsOnly && prev && prev.type === 'group' && prev.kind === 'child' && prev.targets.length > t.n
                           && /^\s*,?\s*(?:nee?s?|born) (?:en|in) (?:19|20)\d\d\s*,?\s*(?:et|and)\s*$/.test(gapBefore) && /^\s*(?:nee?s? |born )?(?:en|in) (?:19|20)\d\d\b/.test(sentence.slice(t.end))) {
                    // "trois filles nées en 1997, et deux jumelles en 2002": the twins are two of the three
                    t.targets = prev.targets.slice(-t.n);
                    prev.targets = prev.targets.slice(0, -t.n);
                    t.targets.forEach(function (p) { if (t.sex !== 'U') p.sex = t.sex; });
                } else if (t.type === 'group' && t.n === 1 && t.kind === 'child' && !t.half && !t.other && prev && (prev.type === 'person' || prev.type === 'pronoun') && prev.targets.length === 1
                           && (/^\s*,?\s*(?:qui\s+|who\s+)?(?:est|etait|is|was)\s+$/.test(gapBefore) || (prev.type === 'person' && /^\s*,\s*$/.test(gapBefore) && /\b(?:garcon|fille|boy|girl)$/.test(sentence.slice(t.start, t.end))))) {
                    // "Le proband est un garçon de 4 ans": the person just named, a boy
                    t.targets = prev.targets.slice();
                    if (t.sex !== 'U' && t.targets[0].role === 'index') { if (!civilSex) civilSex = t.sex; if (!indexSex) indexSex = t.sex; }
                    else if (t.sex !== 'U' && (t.targets[0].sex || 'U') === 'U') t.targets[0].sex = t.sex;
                    lastSingle = t.targets[0];
                } else if (t.type === 'group' && t.ofThe && (theirs = lastSibship(t.sex, t.n) || ownSiblings(t.sex, t.n))) {
                    theirs.forEach(function (p) { p.inSubset = true; });
                    t.targets = theirs;
                    if (t.n === 1) { lastSingle = theirs[0]; remember(lastSingle); }
                    lastSingleSince = true;
                } else if (t.type === 'group') {
                    if (t.kind === 'child' && skipKidsUntil > t.start) { t.targets = []; prev = t; return; }   // "(3 garçons et 1 fille)": already counted
                    if (t.kind === 'child' && !t.half && prev && prev.type === 'group' && prev.targets.length > 1 && /(?:\b(?:ayant|ont|have|having|avec)\s+(?:chacune?|each|tous deux|toutes deux)|\b(?:chacune?|each)\s+(?:a|ont|ayant|has|having))\s+$/.test(gapBefore)
                        && prev.targets.every(function (p) { return /^(sibling|half|parentSibling|child|childOf|siblingOf)$/.test(p.role); })) {
                        var each_ = [];
                        prev.targets.forEach(function (o) { for (var ei = 0; ei < t.n && ei < 15; ei++) each_.push(person({ role: 'childOf', ownerId: o.id, sex: t.sex, match: false })); });
                        t.targets = each_;
                        lastGroup = { kind: 'child', sex: t.sex, members: each_, sentence: sm.index };
                        groups.push(lastGroup);
                        var br = sentence.slice(t.end).match(/^\s*\([^()]*\)/);
                        if (br) skipKidsUntil = t.end + br[0].length;
                        prev = t; return;
                    }
                    // Whose relatives? "son père a 2 frères" -> the father's.
                    var owner = null, segOwner = null, before_ = sentence.slice(0, t.start);
                    // "3 sœurs nées en 1968 (2 enfants), 1956 (1 fils)": the children of the sister of that year
                    for (var q = 0; q < k; q++) (toks[q].segments || []).forEach(function (sg) { if (sg.start >= 0 && t.start >= sg.start && t.start < sg.end) segOwner = sg.member; });
                    var union = before_.match(/\bunion\s+(maternelle|paternelle)\b/);
                    if (union && t.kind === 'sibling') { t.half = true; t.side = union[1] === 'paternelle' ? 'P' : 'M'; }
                    // "Père né en 1966. Fratrie de 2 : 1 sœur. Un demi-frère maternel né en 1979 et 1 demi-sœur paternelle.": the father's
                    var bareStart = !norm.english && k === 0 && !lineFirst && !lineMixed && lineSubject && lineSubject.role !== 'index' && /^[\s*•-]*$/.test(before_);
                    var sibsOf = lineSubject && lineSubject.role !== 'index' && t.kind === 'sibling' && (union || /\b(?:fratrie|siblings)\b/.test(before_) || (bareStart && (lineSibship || perLine)));
                    // "Mère née en 1944. Fratrie de 2 : 1 sœur. Deux enfants vivants.": hers, the index case among them or not: listed. An aunt's: hers
                    if (bareStart && perLine && t.kind === 'child' && !t.half) {
                        if (/^(?:sibling|half|parentSibling|child|childOf|siblingOf)$/.test(lineSubject.role)) lineOwner = lineSubject;
                        else { skip(originalOf(norm, base, base + sentence.length).trim(), 'whoseChild'); blocked = true; t.targets = []; prev = t; return; }
                    } else if (k === 0) lineOwner = null;
                    // "une sœur née en 1976 (1 fille)": the children in brackets right after one person are hers
                    //   "Agnès née en 1968 (fibromyalgie, 1 fille née en 1991 et 1 fils né en 1994)": both hers
                    var bracketOwner = null, opened = before_.lastIndexOf('(');
                    if (t.kind === 'child' && opened > before_.lastIndexOf(')')) {
                        for (var bq = k - 1; bq >= 0; bq--) if (toks[bq].end <= opened) { if (toks[bq].targets && toks[bq].targets.length === 1) bracketOwner = toks[bq].targets[0]; break; }
                    }
                    var inBrackets = !!bracketOwner;
                    // whoever is just named, by the words before "père de", "et deux de ses frères"
                    var justNamed = prev && /^(?:person|pronoun|subset|named|group)$/.test(prev.type) && prev.targets.length === 1 ? prev.targets[0] : null;
                    var parentOfThem = t.parentOf && !t.withPrev && justNamed && justNamed.role !== 'index';
                    // "Le grand-père paternel et deux de ses frères ont eu un cancer": his, not the index case's
                    var ofHis = t.kind === 'sibling' && !t.half && justNamed && prev.type === 'person' && (GRANDPARENT.test(justNamed.role) || /^(?:father|mother|parentSibling)$/.test(justNamed.role))
                        && /^\s*(?:et|and)\s*$/.test(gapBefore) && OF_THEIRS.test(sentence.slice(t.start, t.end));
                    if (segOwner) owner = segOwner;
                    else if (parentOfThem || ofHis) owner = justNamed;
                    else if (inBrackets) owner = bracketOwner;
                    else if (prev && prev.type === 'group' && prev.announceOwner && /^\s*\(\s*$/.test(gapBefore)) { owner = prev.announceOwner; if (prev.announceOther) t.other = true; }   // "2 enfants (un demi-frère…"
                    // "son père a 2 frères", "2 frères décédés dont un qui a eu une fille"
                    else if (prev && (/^(person|pronoun|subset|named)$/.test(prev.type) || (prev.type === 'group' && /(?:^|[,\s])(?:qui|who)\s/.test(gapBefore))) && prev.targets.length === 1 && (POSSESS.test(gapBefore) || LOSSES_THEN.test(gapBefore) || /(?:^|[,\s])(?:qui|who)\s+(?:a eu|a|avait|has|had)(?:\s+(?:elle|lui|eux|elles)-?memes?)?\s+$/.test(gapBefore)
                             || /^\s*(?:a eu|a|avait eu|avait|had|has)\s+(?:une?\s+)?(?:premier|premiere|second|seconde|deuxieme|autre|ancien\w*)\s+(?:mariage|union|epouse?|femme|mari|compagne?|compagnon)\s+(?:avec|with)\s+$/.test(gapBefore))) {
                        owner = prev.targets[0];
                        // "Son père a eu un premier mariage avec 2 enfants": children of another union
                        if (/\b(?:mariage|union|epouse?|femme|mari|compagne?|compagnon)\s+(?:avec|with)\s+$/.test(gapBefore)) t.other = true;
                    }
                    // "Un oncle maternel a deux filles", "Une sœur, 45 ans, a deux enfants": his, hers
                    else if (t.kind === 'child' && !t.half && prev && prev.type === 'group' && prev.targets.length === 1 && prev.alone && /(?:^|\s)(?:a eu|a|avait|aurait|has|had)\s+$/.test(gapBefore)) owner = prev.targets[0];
                    // "Enfants : une fille Mme VASSELIN Anne présente ce jour, trois enfants": hers, since the children are listed by sex
                    else if (childList && prev && prev.targets.length === 1 && prev.targets[0].role === 'child' && t.kind === 'child' && t.sex === 'U' && !t.twin && !t.other && !t.half && /,\s*$/.test(gapBefore) && !UNION.test(sentence.slice(t.end, t.end + 40))) owner = prev.targets[0];
                    // "Sister (32) with 1 healthy daughter (4)", "Maternal aunt (37) - healthy, 2 healthy sons (10, 8)": hers
                    else if (norm.english && t.kind === 'child' && !t.half && prev && /^(?:person|group)$/.test(prev.type) && prev.targets.length === 1 && /^(?:sibling|half|parentSibling|child|childOf|siblingOf)$/.test(prev.targets[0].role)
                             && /^(?:[\s(),:–\d-]|\b(?:yo|years?|old|male|female|healthy|well|alive|unaffected|asymptomatic|is|and|with|has|married)\b)*$/.test(gapBefore) && (/\b(?:with|has)\s+$/.test(gapBefore) || (lineFirst && prev === toks[0]))) owner = prev.targets[0];
                    // "Her sister died at 60 of breast cancer, leaving a son (45) and a daughter (42)"
                    else if (norm.english && t.kind === 'child' && !t.half && prev && /^(?:person|group|subset)$/.test(prev.type) && prev.targets.length === 1 && /^(?:sibling|half|parentSibling|child|childOf|siblingOf)$/.test(prev.targets[0].role)
                             && /\b(?:leaving|survived by|whose|and (?:has|had|left))\s+$/.test(gapBefore)) owner = prev.targets[0];
                    else if (lineOwner && t.kind === 'child' && !t.half) owner = lineOwner;
                    else if (sibsOf) owner = lineSubject;               // "Père né en 1972. Fratrie de 4 : 3 sœurs…"
                    // "père d'un garçon et d'une fille": both his
                    else if (prev && prev.parentOf && (t.withPrev || (t.kind === 'child' && !t.half && /^\s*(?:,|et|and|,\s*et)\s*(?:(?:de|d|of)\s*)?$/.test(gapBefore)))) { owner = prevOwner; t.parentOf = true; t.ownerBefore = prev.ownerBefore; }
                    else if (prev && prev.parentOf && t.kind !== 'child') owner = AND.test(gapBefore) ? prev.ownerBefore || null : null;   // "un frère, père d'un garçon, et une sœur"
                    else if (prev && (prev.type === 'group' || prev.type === 'subset') && AND.test(gapBefore)) owner = prevOwner;
                    // "Il a une sœur décédée d'un cancer à 56 ans et un frère": the same owner, after the first one's description
                    //   "Mon papa avait un frère jumeau (tonton Patrick) qui est mort…, et une petite sœur": the father's too
                    else if (prev && prev.type === 'group' && prevOwner && prev.kind === t.kind && /(?:\bet|\band|,)\s*$/.test(gapBefore) && !/[()]/.test(gapBefore.replace(/\([^()]*\)/g, ''))) owner = prevOwner;
                    // "Son oncle a eu un cancer ; ses deux fils…", "Son oncle a eu un cancer, ses deux fils…": the uncle's
                    if (!owner && !inBrackets && /(?:^\s*|[,;]\s*)(?:ses|leurs|his|her|their)\s+$/.test(gapBefore)) {
                        if (prev && (prev.type === 'person' || prev.type === 'pronoun' || (prev.type === 'group' && /\b(?:paternal|maternal)\b/.test(sentence.slice(prev.start, prev.end)))) && prev.targets.length === 1) owner = prev.targets[0];
                        else if (!prev && /;\s*$/.test(norm.text.slice(0, base)) && prevSubject && prevSubject.role !== 'index') owner = prevSubject;
                    }
                    // "Tante maternelle, 40 ans, diabète, un fils de 10 ans", "Sœur 40 ans, cancer du sein à 38 ans, 2 enfants": a sentence that
                    // opens with the relative alone, without an article, is his or her record. A parent's or a grandparent's children
                    // may count the index case, or his or her parent: listed
                    var record = !norm.english && t.kind === 'child' && !t.half && !owner && !inBrackets && !segOwner && k === 1 && prev === toks[0] && prev.type === 'person' && prev.targets.length === 1 && !childList
                        && /^[\s*•-]*$/.test(sentence.slice(0, prev.start)) && /^(?:tantes?|oncles?|soeurs?|freres?|demi-\w+|cousine?|neveu|niece|mere|pere|grand\S*|gp[pm]|gm[pm])\b/.test(sentence.slice(prev.start, prev.end))
                        && /^\s*(?:,|\(|\d|:)/.test(gapBefore) && /[,:)]\s*(?:et\s+)?$/.test(gapBefore) && !/\b(?:il|elle|a|ont|avec)\s+$/.test(gapBefore);
                    if (record && prev.targets[0].role !== 'index') {
                        if (/^(?:sibling|half|parentSibling|child|childOf|siblingOf|cousin)$/.test(prev.targets[0].role)) owner = prev.targets[0];
                        else { skip(raw(t), 'relative'); t.targets = []; prev = t; return; }
                    }
                    if (owner && owner.role === 'index') owner = null;
                    // "Marie a 2 filles", Marie not named before: listed, never the index case's
                    var named0 = !norm.english && t.kind === 'child' && !t.half && !owner && k === 0 && before_.match(/^([\s*•-]*)([a-z][a-z-]{2,})(?:\s+[a-z][a-z-]{2,})?\s+(?:a eu|a|avait|aurait)\s+$/);
                    if (named0 && new RegExp('^[' + UP + ']').test(norm.src[norm.map[base + named0[1].length]] || '') && !NOT_FIRST_NAME.test(named0[2]) && !NOT_A_NAME.test(named0[2]) && !/^(?:le|la|les|couple|proposite|propositus|proposita|enfant|adolescente?|consultante?|elle|qui|dont|deja|actuellement|par|ailleurs|aussi|egalement|celle-ci|celui-ci)$/.test(named0[2])
                        && normalise(((roles.index || {}).attrs || {}).civil || '').text.split(/\s+/).indexOf(named0[2]) < 0 && !(civilOfIndex && (civilWords(civilOfIndex.at) || []).indexOf(named0[2]) >= 0)) {
                        skip(originalOf(norm, base, base + sentence.length).trim(), 'whoseChild'); blocked = true; t.targets = []; prev = t; return;
                    }
                    // "Une cousine paternelle a deux enfants": of someone not placed, never the index case's
                    var ofSkipped = t.kind === 'child' && !t.half && !owner && k > 0 && prev && prev.skipped && prev === toks[0] && (prev.type === 'absorb' || prev.kind === 'other') && /^[\s*•-]*$/.test(sentence.slice(0, prev.start)) && /(?:^|\s)(?:a eu|a|avait|has|had)\s+$/.test(gapBefore);
                    if (t.parentOf && t.ownerBefore === undefined) t.ownerBefore = prevOwner;
                    prevOwner = owner;
                    var gapAfter = sentence.slice(t.end, toks[k + 1] ? toks[k + 1].start : sentence.length);
                    // "un premier mariage avec 2 enfants (un demi-frère … et une demi-sœur …)": the count only announces them
                    var nx = toks[k + 1];
                    if (t.kind === 'child' && nx && nx.type === 'group' && (nx.half || nx.kind === t.kind || nx.kind === 'sibling') && /^\s*\(\s*$/.test(sentence.slice(t.end, nx.start))) {
                        t.targets = []; t.announceOwner = owner; t.announceOther = !!t.other; prevOwner = owner; prev = t; return;
                    }
                    var spec = null, why = 'relative';
                    // "Fratrie de 8 : … Trois frères nés en …, 1932 et deux filles nées en 1941 et 1929": the sisters of the list
                    if (t.kind === 'child' && !t.half && !t.other && sibship && !owner && !inBrackets && !segOwner && prev && prev.type === 'group' && prev.kind === 'sibling'
                        && prev.targets.length && prev.targets.every(function (p) { return p.pooled; }) && /(?:,|\bet|\band)\s*$/.test(gapBefore) && !/[()]/.test(gapBefore)) {
                        t.kind = 'sibling'; owner = sibship.owner; prevOwner = owner;
                    }

                    // D85: a child too many is harder to put right than a child to add. Listed when the text does not say whose: on the line of another
                    // relative ("Père né en 1950. Remarié, 2 enfants."), alone after a sentence about one ("Sa sœur a un cancer. 2 enfants."),
                    // after a comma in what is said of one ("Une sœur née en 1980, 2 enfants, cancer du sein à 40 ans")
                    var KINDRED = /^(?:sibling|half|parentSibling|child|childOf|siblingOf)$/, ofIndex_ = toks.some(function (x) { return x.roles && x.roles[0] === 'index'; });
                    var unsure = !norm.english && t.kind === 'child' && !t.half && !owner && !inBrackets && !segOwner && !childList && !lineKids && !ofIndex_ && !t.parentOf
                        && ((perLine && lineSubject && lineSubject.role !== 'index' && !lineMixed)
                            || (k === 0 && !lineFirst && prevSubject && KINDRED.test(prevSubject.role) && prevVerb && /^[\s*•-]*$/.test(before_))
                            || (t.sex === 'U' && prev && /^(?:person|group|named|subset)$/.test(prev.type) && prev.targets.length === 1 && KINDRED.test(prev.targets[0].role) && /[a-z][^()]*,\s*$/.test(gapBefore)
                                && /^\s*,\s*(?:(?:un|une)\s+)?(?:cancers?|k|neo|tumeur|polyp\w*|decedee?|dcd|morte?|nee?|operee?|suivie?|atteinte?|porteu\w+)\b/.test(gapAfter)));
                    if (unsure) { skip(raw(t), 'whoseChild'); t.skipped = unhandled[unhandled.length - 1]; t.targets = []; prev = t; return; }
                    // "2 enfants, un fils de 15 ans et une fille": the same two, now with their sex
                    // "fratrie de quatre enfants : une sœur (une fille), un frère, une autre sœur": the siblings counted
                    var pool = sibship && t.kind === 'sibling' && !t.half && !union && !segOwner && !inBrackets
                             && sibship.members.some(function (p) { return !p.pooled && !p.inSubset; }) ? sibship : null;
                    // "2 frères : 1 décédé…, et 1 frère né en 1948": the other of the two
                    var listed = !inBrackets && !segOwner && enumGroup && enumGroup.kind === t.kind && !t.half
                               ? enumGroup.members.filter(function (p) { return !p.inSubset && (t.sex === 'U' || p.sex === 'U' || p.sex === t.sex); }) : [];
                    if (listed.length >= t.n) {
                        t.targets = listed.slice(0, t.n);
                        t.targets.forEach(function (p) { p.inSubset = true; if (t.sex !== 'U') p.sex = t.sex; });
                        bornYears(t, t.targets);
                        if (t.n === 1) lastSingle = t.targets[0];
                        lastSingleSince = true;
                        prev = t; return;
                    }
                    if (pool) { owner = pool.owner; prevOwner = owner; }
                    if (!pool && !segOwner && lastGroup && !lastGroup.sibship && lastGroup.bracketOwner === bracketOwner && lastGroup.sentence === sm.index && lastGroup.kind === t.kind && lastGroup.sex === 'U' && !t.half && !t.other && !lastSingleSince
                        // "un enfant de 35 ans et un enfant de 32 ans", "un enfant de 35 ans et une fille": two, not the same one
                        && !(lastGroup.members.length === 1 && t.n === 1 && (t.sex === 'U' || /\b(?:et|and)\s*$/.test(gapBefore)))) {
                        var rest = lastGroup.members.filter(function (p) { return !p.inSubset; });
                        if (rest.length >= t.n) {
                            t.targets = rest.slice(0, t.n);
                            t.targets.forEach(function (p) { p.inSubset = true; if (t.sex !== 'U') p.sex = t.sex; });
                            bornYears(t, t.targets);
                            prev = t; return;
                        }
                    }
                    if (t.kind === 'sibling' && !t.half && !owner && !pool && !inBrackets && !segOwner && whoseSiblings(t, gapBefore)) { skip(raw(t).replace(/^(?:et|and)\s+/i, ''), 'whose'); t.skipped = unhandled[unhandled.length - 1]; prev = t; return; }
                    // "ses deux frères" after "il a 2 frères": the same two
                    if (!segOwner && /(?:^|\s)(?:ses|les|leurs|his|her|their|the)\s+$/.test(gapBefore)) {
                        var again = groups.filter(function (g) { return g.kind === t.kind && g.members.length === t.n; }).pop();
                        if (again) { t.targets = again.members; lastGroup = again; prev = t; return; }
                    }
                    if (pool) spec = pool.spec;
                    else if (t.kind === 'other') spec = null;
                    else if (!owner) {
                        if (t.half) { var hs = t.side || branch; if (hs) spec = { role: 'half', side: hs }; else why = 'side'; }
                        else if (t.kind === 'sibling') spec = { role: 'sibling' };
                        else if (t.kind === 'child') spec = { role: 'child' };
                        else if (t.kind === 'parentSibling') { var ps = t.side || branch || cousinSide(k); if (ps) spec = { role: 'parentSibling', side: ps }; else why = 'side'; }
                    } else if (t.kind === 'sibling' && t.half && t.side) {
                        spec = { role: 'halfOf', ownerId: owner.id, side: t.side };   // "d'une deuxième union maternelle : une sœur"
                    } else if (owner.role === 'father' || owner.role === 'mother') {
                        var os = owner.role === 'father' ? 'P' : 'M';
                        if (t.kind === 'sibling' && !t.half) spec = { role: 'parentSibling', side: os };
                        else if (t.kind === 'sibling' && t.half) spec = { role: 'half', side: os };   // "son père … un demi-frère"

                        else if (t.kind === 'child' && (t.other || UNION.test(gapAfter) || NEW_UNION.test(gapBefore) || NEW_UNION.test(sentence.slice(t.end, t.end + 40)) || (norm.english && EN_OTHER_UNION.test(sentence.slice(t.end))))) spec = { role: 'half', side: os };
                    } else if (/^(sibling|half|child|parentSibling|childOf|siblingOf|halfOf|parentOf)$/.test(owner.role) && t.kind === 'child' && !t.half) {
                        spec = { role: 'childOf', ownerId: owner.id };
                    } else if (ofHis && owner.role === 'parentSibling') {
                        spec = { role: 'parentSibling', side: owner.side };         // "son oncle paternel et une de ses sœurs": a paternal aunt
                    } else if ((GRANDPARENT.test(owner.role) || /^(parentSibling|siblingOf|parentOf)$/.test(owner.role)) && t.kind === 'sibling' && !t.half) {
                        spec = { role: 'siblingOf', ownerId: owner.id };            // great-uncles and great-aunts
                    }
                    // "chez un cousin et ses deux enfants": the children of someone not placed
                    if (!owner && t.parentOf && prev && prev.skipped) spec = null;          // "Cousin maternel, père de 2 enfants": not placed
                    if (!owner && t.kind === 'child' && prev && prev.skipped && (prev.type === 'absorb' || prev.kind === 'other') && !PARTNER.test(sentence.slice(prev.start, prev.end)) && /^\s*(?:,|et|and)?\s*(?:ses|leurs|her|his|their)\s*$/.test(gapBefore)) spec = null;
                    if (ofSkipped) spec = null;
                    if (!spec) { skip(raw(t), why); t.skipped = unhandled[unhandled.length - 1]; prev = t; return; }
                    if (t.twinWithOwner) t.twinOwner = owner;
                    var members = [], counted = pool ? pool.members.filter(function (p) { return !p.pooled && !p.inSubset; }) : [];
                    // "Fratrie de 6 : …, et un demi-frère maternel": one of those counted
                    if (!pool && t.half && spec.role === 'half' && sibship && !sibship.owner && !inBrackets && !segOwner) counted = sibship.members.filter(function (p) { return !p.pooled && !p.inSubset; });
                    // "Her mother is the youngest of six. Three of her sisters had …": those counted in the sentence before
                    if (norm.english && !pool && !t.half && !counted.length && !inBrackets && !segOwner && /^(?:sibling|parentSibling)$/.test(spec.role)) {
                        var before_s = persons.filter(function (p) { return p.fromSibship && !p.dropped && !p.pooled && !p.inSubset && !p.claimed && p.sex === 'U' && p.role === spec.role && (p.side || '') === (spec.side || '') && !hasAttributes(p.attrs); });
                        if (before_s.length >= t.n) counted = before_s;
                    }
                    for (var i = 0; i < t.n; i++) {
                        var mp = counted.shift();
                        if (mp) { mp.pooled = true; if (t.sex !== 'U') mp.sex = t.sex; if (!pool) { mp.role = spec.role; mp.side = spec.side; } members.push(mp); }
                        else {
                            if (pool) overCount();
                            members.push(person({ role: spec.role, sex: t.sex, side: spec.side, ownerId: spec.ownerId, match: false }));
                        }
                    }
                    bornYears(t, members);
                    lastGroup = { kind: t.kind, sex: t.sex, members: members, sentence: sm.index, bracketOwner: bracketOwner };
                    lastSingleSince = false;
                    groups.push(lastGroup);
                    if (t.kind === 'child' && t.n > 1 && /^\s*:/.test(gapAfter)) kidsOf = { group: lastGroup, at: t.end };
                    if (!inBrackets && (/^\s*:/.test(gapAfter) || (norm.english && /^\s*,?\s*(?:(?:all|both|each|are|healthy|well|unaffected|alive|and)\s*)+:/.test(gapAfter)))) enumGroup = lastGroup;   // "4 frères : 1 décédé…, 1 …"
                    t.targets = members;
                }
                // "2 frères de la mère (54 et 50 ans) en bonne santé": what follows the mother describes her brothers
                if (t.describesPrev && t.describesPrev.targets && t.describesPrev.targets.length) t.targets = t.describesPrev.targets.slice();
                if (t.parentOfPrev && t.targets.length === 1) {
                    var ct = t.parentOfPrev, par = t.targets[0];
                    var kid = par.role === 'index' ? claim('child', ct.sex, '') : person({ role: 'childOf', ownerId: par.id, sex: ct.sex, match: true });
                    ct.targets = [kid];
                    var cut = saidOfParent(ct, t, par, k);
                    if (cut) {
                        t.cutAt = cut; if (!subject) subject = kid; remember(kid);
                        if (/\b(?:late|deceased)\s*$/.test(sentence.slice(ct.end, t.start))) par.attrs.deceased = true;
                    }
                    // "Le fils de sa sœur a eu un cancer…": what follows is about the child; "fils de son frère aîné de 35 ans": the brother
                    else if ((norm.english && /belonging to\s*(?:her|his|their|the)?\s*$/.test(sentence.slice(0, t.start))) || /^\s*\)?\s*,?\s*(?:a|ont|est|sont|avait|etait|presente|presentait|souffre|has|had|is|was|died|decede|decedee)\b/.test(sentence.slice(t.end, toks[k + 1] ? toks[k + 1].start : sentence.length))) t.targets = [kid];
                    // "Sa nièce, fille de son frère": the niece is that child, not a relative left to the user
                    var bi = k - 2; while (bi >= 0 && toks[bi].type === 'branch') bi--;   // "Une cousine germaine du côté paternel (fille de…"
                    var before = toks[bi];
                    // "son neveu (fils de son frère …)": the nephew is that child, with what was said of him
                    if (before && (before.type === 'absorb' || (before.type === 'group' && before.kind === 'other')) && before.skipped && /^\s*(?:germaine?s?\s+)?(?:(?:du cote|cote)\s+)?(?:(?:paternel|maternel)(?:le)?s?\s*)?[,(]\s*$/.test(sentence.slice(before.end, ct.start))) {
                        var ui = unhandled.indexOf(before.skipped); if (ui >= 0) unhandled.splice(ui, 1); before.skipped = null;
                        before.targets = [kid];
                    }
                }
                // twins: the members of the group, or the relative and whoever "has" him or her
                if (t.twin && t.targets.length) {
                    var pair = t.targets.slice();
                    if (t.twinWithPrev && prev && prev.targets) prev.targets.forEach(function (p) { if (pair.indexOf(p) < 0) pair.unshift(p); });
                    if (t.twinWithOwner) {
                        var with_ = t.twinOwner || role('index');
                        if (pair.indexOf(with_) < 0) pair.push(with_);
                    }
                    if (pair.length > 1) {
                        twins++;
                        pair.forEach(function (p) { p.twin = { zyg: t.twin, id: twins }; });
                    }
                }
                if (!subject && (t.type === 'person' || t.type === 'pronoun' || t.alone) && t.targets.length === 1) subject = t.targets[0];
                if (lineFirst && k === 0 && t.type === 'person' && t.targets.length === 1 && /^[\s:,-]*$/.test(sentence.slice(0, t.start))) lineSubject = t.targets[0];
                if (t.type === 'group' && t.n === 1 && t.targets.length === 1) remember(t.targets[0]);   // "Elle a un frère. Il a deux filles.": his
                prev = t;
            });

            semiSibship = sibship;
            semiGroup = lastGroup || semiGroup;
            var lastTok = toks[toks.length - 1];
            if (lastTok && lastTok.type === 'sibship' && sibship && sibship.tok === lastTok && /^\s*:?\s*$/.test(sentence.slice(lastTok.end))) { pendingSibship = sibship; sibship.lineSubject = lineSubject; }

            // The text after each relative describes it; "cancer du sein chez sa mère" describes the next one.
            var orphan = [];
            // "diabète chez la mère et la sœur", "cancer du sein chez la mère, une sœur et une tante": said of each relative of the list;
            // not "chez sa mère, son père est en bonne santé", "chez la mère et père : HTA"
            toks.forEach(function (t, k) {
                var p = toks[k - 1];
                if (t.chez || !p || !p.chez || !/^(?:person|group|groupRef|absorb)$/.test(t.type)) return;
                // "et la sœur": the "et" is in the words of the relative
                var joined = function (x, y) { return sentence.slice(x.end, y.start) + (sentence.slice(y.start, y.end).match(/^(?:et|and) /) || [''])[0]; };
                var gap = joined(p, t), after = sentence.slice(t.end, toks[k + 1] ? toks[k + 1].start : sentence.length);
                var AGED = '^\\s*(?:(?:ainee?|cadet(?:te)?|germaine?)\\s+)?(?:\\(?\\s*(?:(?:a|vers|de)\\s+)?(?:l age de\\s+)?\\d{1,3}\\s*(?:ans|a)\\s*\\)?)?', THE = '(?:\\s*\\b(?:de|d|chez))?(?:\\s*\\b(?:le|la|les|l|ses|son|sa|leurs?|the|her|his))?\\s*$';
                var isLast = new RegExp(AGED + '\\s*,?\\s*(?:et|ainsi que|and|as well as)\\b' + THE), isNext = new RegExp(AGED + '\\s*,' + THE);
                var last = isLast.test(gap), listed = false;
                // a comma only: when the list ends with "et"
                for (var q = k; !last && !listed && isNext.test(q === k ? gap : joined(toks[q - 1], toks[q])) && toks[q + 1]; q++) listed = isLast.test(joined(toks[q], toks[q + 1]));
                // "diabète chez la mère et père décédé d'un AVC": without "le", something else begins
                var articled = function (x, before) { return /^(?:(?:et|and|de|d|chez|pour) )*(?:l|le|la|les|son|sa|ses|du|des|leurs?|une?|the|her|his|an?|\d+|deux|trois|quatre|cinq|six)\b/.test(sentence.slice(x.start, x.end)) || /\b(?:l|le|la|les|ses|leurs?|the|her|his)\s*$/.test(before); };
                if (!articled(t, gap) && articled(p, sentence.slice(0, p.start)) && /[a-z]/.test(after)) return;
                // "K sein mère, tante maternelle", "K sein mère 50 ans, sœur 45 ans": both
                var AGE1 = /^\s*\(?\s*(?:(?:a|vers)\s+)?\d{1,3}\s*(?:ans|a)\b\s*\)?/;
                if (!last && !listed && p.before && !t.before && isNext.test(gap) && AGE1.test(gap) === AGE1.test(after) && /^\s*(?:[,;+\/]|et\b|$)/.test(after.replace(AGE1, ''))) { t.before = true; listed = true; }
                if ((last || listed) && !/^\s*(?::|(?:(?:qui|lui|elle|eux)\s+)?(?:a(?!\s+(?:l age de |environ )?\d)|ont|est|sont|avait|avaient|etait|etaient|has|had|is|was|are|were|en bonne|bien portante?s?|sans|indemnes?|ras|asymptomatiques?|vivante?s?|suivie?s?|traitee?s?|atteinte?s?|healthy|well|with|who)\b)/.test(after)) { t.chez = true; t.sameLead = true; }
            });
            // "K du pancréas chez son père à 52 ans et chez sa GMP à 81 ans, K gastrique chez 2 oncles à 48 et 55 ans":
            // before a relative named after "chez", the age right after the one before is still that one's
            // "Le cas index a eu un cancer du sein à 38 ans, c'est sa sœur": the sister's
            toks.forEach(function (t) {
                if (!t.sameAs) return;
                t.targets = (t.sameAs.targets || []).slice();
                if (!t.targets.length) skip(originalOf(norm, base + t.start, base + t.sameAs.start).trim(), 'relative');
            });
            var tails = toks.map(function (t, k) {
                var next = toks[k + 1];
                if (!(next && next.chez)) return [t.end, next ? next.start : sentence.length];
                // "à 52 ans", but also "M. Lucas D., 28 ans, … chez sa tante", "Madame Claire B. (31 ans) … chez son neveu"
                var am = sentence.slice(t.end, next.start).match(/^\s*,?\s*(?:a|at|vers)\s+(?:l age de\s+)?\d{1,3}(?:\s*(?:ans?)?\s*(?:,|et|and)\s*\d{1,3})*\s*(?:ans|an|a|years?)?\b|^\s*,?\s*\(?\s*\d{1,3}\s*(?:ans|years?(?: old)?)\b\s*\)?/);
                // "Père décédé d'un cancer du côlon à 81 ans, diabète chez la mère": up to the last comma, what is said is still the father's
                var said_ = sentence.slice(t.end, next.start), comma_ = said_.replace(/\([^()]*\)/g, function (x) { return x.replace(/./g, ' '); }).lastIndexOf(',');
                if ((!t.chez || (t.roles && t.roles[0] === 'index')) && !norm.english && comma_ > 0 && /^(?:person|group|subset|absorb)$/.test(t.type) && /[a-z]{3}/.test(said_.slice(0, comma_)) && /[a-z]{2}/.test(said_.slice(comma_).replace(/\bchez\b.*$/, '').replace(/\b(?:comme|aussi|egalement|ainsi que|et)\b/g, '')))
                    return [t.end, t.end + Math.max(comma_, am ? am[0].length : 0)];
                return am ? [t.end, t.end + am[0].length] : null;
            });
            toks.forEach(function (t, k) { if (k && t.leadTo != null && toks[k - 1].before) tails[k - 1] = [toks[k - 1].end, t.leadFrom]; });
            var next0 = function (k) { return toks[k + 1] ? toks[k + 1].start : sentence.length; };
            // "deux sœurs nées en 1953 (une fille) et 1957 (cancer du sein à 50 ans)": what is said of the daughter ends with her mother's bracket
            // "Neveu (fils de la sœur décédée) : cancer du pancréas": the bracket is about the sister, the rest about the nephew (D61)
            toks.forEach(function (t, k) {
                if (!t.cutAt || !tails[k]) return;
                tails[k - 1] = [Math.min(t.cutAt[1], tails[k][1]), tails[k][1]];
                tails[k] = [t.end, Math.min(t.cutAt[0], tails[k][1])];
                toks[k - 1].cutTail = true;
            });
            // D60: "porteuse du variant familial BRCA2 identifié chez sa mère": both of them
            toks.forEach(function (t, k) {
                if (!t.chez || t.deathAt) return;
                var from = k ? toks[k - 1].end : 0, said = sentence.slice(from, t.start).match(FOUND_TOO);
                if (!said) return;
                var at = from + said.index, end = at + said[1].length + said[2].length, w = k - 1, who = null;
                // "Mme B., dont le frère a eu un cancer, est porteuse": hers
                while (w > 0 && /^porteuse/.test(said[1]) && toks[w].targets && toks[w].targets.length && toks[w].targets.every(function (p) { return p.sex === 'M'; })) w--;
                var whoTok = toks[w];
                t.leadFrom = at + said[1].length; t.foundToo = true;
                if (whoTok && whoTok.targets && whoTok.targets.length) who = whoTok.targets;
                else if (!whoTok && !(prevSubject && prevSubject.role !== 'index')) who = [role('index')];
                if (who && whoTok && w === k - 1) tails[w] = [from, end];
                else if (who) {
                    var not_ = (sentence.slice(0, at).match(/(?:\b(?:n est|est|is|does|non|not|pas|a|an)[\s-]+)*$/) || [''])[0].length;
                    var wv = new View(norm, [[base + at - not_, base + end]]), wa = attributes(wv);
                    if (hasAttributes(wa)) who.forEach(function (p) { p.near = (p.near || []).concat(wv.sourceRanges()); merge(p.attrs, wa); });
                } else if (whoTok && whoTok.skipped) whoTok.skipped.text += ' ' + originalOf(norm, base + whoTok.end, base + end).trim();
                else skip(originalOf(norm, base + at, base + end).trim(), 'relative');
                // "Sa fille est porteuse du variant identifié chez sa mère": whose mother is not sure, listed
                if (/\b(?:son|sa|ses|leurs?|his|her|their)\s/.test(sentence.slice(end, t.end)) && !(who && who.every(function (p) { return /^(?:index|sibling)$/.test(p.role); })) && t.targets.length) {
                    skip(originalOf(norm, base + t.leadFrom, base + t.end).trim(), 'relative'); t.targets = []; t.skipped = unhandled[unhandled.length - 1];
                }
            });
            toks.forEach(function (t, k) {
                for (var q = 0; q < k && tails[k]; q++) (toks[q].segments || []).forEach(function (sg) { if (sg.start >= 0 && t.start >= sg.start && t.start < sg.end) tails[k] = [tails[k][0], Math.max(tails[k][0], Math.min(tails[k][1], sg.end))]; });
            });
            // "1 sœur née en 1938 (2 enfants), cancer du sein à 60 ans": after the bracket, the sister again, not her children
            var goesOn = [];
            if (!norm.english) toks.forEach(function (t, k) {
                if (!tails[k] || !t.targets.length || !t.targets.every(function (p) { return p.role === 'childOf' && p.ownerId === t.targets[0].ownerId; }) || (toks[k + 1] && toks[k + 1].chez)) return;
                var said = sentence.slice(tails[k][0], tails[k][1]), depth = 0, close = -1;
                // "(2 filles, cancer du sein à 50 ans)": two daughters, one cancer: their mother's
                if (t.type === 'group' && t.targets.length > 1 && /\([^()]*$/.test(sentence.slice(0, t.start)) && /^\s*,\s*(?:(?:un|une)\s+)?(?:cancer|k|neo|tumeur|decedee?|dcd|morte?|operee?|suivie?|porteu(?:r|se)|atteinte?)\b/.test(said)) {
                    goesOn.push({ who: persons[t.targets[0].ownerId], from: tails[k][0], to: tails[k][1] });
                    tails[k] = [tails[k][0], tails[k][0]];
                    return;
                }
                for (var q = 0; q < said.length && close < 0; q++) { if (said[q] === '(') depth++; else if (said[q] === ')' && --depth < 0) close = q; }
                if (close < 0 || tails[k][0] !== t.end || !/^\)\s*,?\s*[a-z\d]/.test(said.slice(close))) return;
                var open = -1; depth = 0;
                for (q = t.start - 1; q >= 0 && open < 0; q--) { if (sentence[q] === ')') depth++; else if (sentence[q] === '(' && --depth < 0) open = q; }
                var of = toks.filter(function (x) { return x.end <= open && x.targets && x.targets.length; }).pop();
                if (open < 0 || !of || of.segments || of.targets.length !== 1 || of.targets[0].id !== t.targets[0].ownerId) return;
                goesOn.push({ who: of.targets[0], from: t.end + close + 1, to: tails[k][1] });
                tails[k] = [tails[k][0], t.end + close];
            });
            // "décès d'un oncle paternel d'une insuffisance respiratoire", "TS (mort du frère)": the relative's death, nobody else's
            toks.forEach(function (t, k) {
                if (!/^(?:person|group)$/.test(t.type) || (t.roles && t.roles[0] === 'index')) return;
                var from = k ? toks[k - 1].end : 0, before = sentence.slice(from, t.start);
                // "décès du père et de la mère": both
                if (k && toks[k - 1].deathAt && /^\s*(?:(?:a|vers) \d{1,3} ans )?(?:et\s+)?$/.test(before) && /^(?:et )?(?:de|d|du|des)\s/.test(sentence.slice(t.start, t.end))) { t.deathAt = toks[k - 1].deathAt; return; }
                var dm = before.match(/\b(mort|deces)(?:\s+(?:subite?|brutale?|precoce|accidentel(?:le)?))?\s+(?:de\s+|d\s+)?$/);
                if (!dm || (!/(?:de|d)\s+$/.test(before) && !/^(?:de|d|du|des)\s/.test(sentence.slice(t.start, t.end)))) return;
                t.deathAt = [from + dm.index, from + dm.index + dm[1].length];
                if (k && tails[k - 1]) tails[k - 1] = [tails[k - 1][0], Math.min(tails[k - 1][1], t.deathAt[0])];
            });
            var leads = [];
            toks.forEach(function (t, k) {
                if (!t.chez) return;
                var from = k ? (tails[k - 1] ? tails[k - 1][1] : toks[k - 1].end) : 0;
                // "… cancer du sein chez sa": the disease alone, so that the age after the relative follows it
                if (t.leadFrom != null) from = t.leadFrom;
                var to = t.start - (sentence.slice(from, t.start).match(/\b(?:chez|in)\s+(?:(?:son|sa|ses|le|la|les|l|leur|leurs|his|her|their|the)\s+)?$/) || [''])[0].length;
                if (t.leadTo != null) to = t.leadTo;
                if (k && toks[k - 1].chez && leads[k - 1] && (t.sameLead || /^\s*(?:,|et|and|ainsi que|as well as)?\s*$/.test(sentence.slice(from, to)))) leads[k] = leads[k - 1];
                else leads[k] = [from, to];
            });
            // "deux sœurs décédées à 63 ans d'un diabète pour l'une, sans raison connue pour l'autre": said before "pour l'une", not after
            toks.forEach(function (t, k) {
                var one = toks[k + 1], two = toks[k + 2];
                if (!(t.type === 'group' && t.targets.length === 2 && one && two && one.type === 'subset' && two.type === 'subset' && one.targets.length === 1 && two.targets.length === 1)) return;
                if (!/^(?:pour|chez)\s*l une?$/.test(sentence.slice(one.start, one.end)) || !/\bl autre$|^the other$/.test(sentence.slice(two.start, two.end)) || /[a-z0-9]/.test(sentence.slice(two.end, next0(k + 2)))) return;
                if (!/[a-z]/.test(sentence.slice(t.end, one.start))) return;
                t.saidOfFirst = one.targets[0];
                tails[k + 2] = tails[k + 1]; tails[k + 1] = null;
            });
            toks.forEach(function (t, k) {
                var named_ = new View(norm, [[base + t.start, base + t.end]]).placesOf(0, t.end - t.start), said__ = new View(norm, [[base, base + sentence.length]]).sourceRanges();
                (t.targets || []).forEach(function (p) {
                    if (t.type !== 'pronoun') p.at = (p.at || []).concat(named_);
                    p.near = (p.near || []).concat(said__);
                });
                var ranges = [];
                if (t.deathAt) ranges.push(t.deathAt);
                if (t.chez) ranges.push(leads[k]);
                if (tails[k]) ranges.push(tails[k]);
                ranges = ranges.map(function (r) { return [base + r[0], base + r[1]]; });
                if (!t.targets.length) {
                    var v = new View(norm, ranges);
                    if (t.skipped) { var sa_ = attributes(v);
                        // "Son conjoint a 31 ans", "et son mari, 32 ans,": said of the partner, when he is in the tree
                        if (!norm.english && t.type === 'absorb' && PARTNER.test(sentence.slice(t.start, t.end)) && !/\bde\s*$/.test(sentence.slice(0, t.start)) && hasAttributes(sa_)) {
                            var pp_ = person({ role: 'partner', sex: '', match: true, label: t.skipped.text, late: true });
                            merge(pp_.attrs, sa_); pp_.at = [[norm.map[base + t.start], norm.map[base + t.end - 1] + 1]]; pp_.near = new View(norm, [[base, base + sentence.length]]).sourceRanges(); pp_.attrs.src = sa_.src;
                            t.skipped.partner = pp_.id;
                        }
                        (sa_.hpo || []).forEach(function (sp) { sp.elsewhere = true; }); if ((sa_.diseases.length || sa_.genes.length) && !t.foundToo) t.skipped.text += ' ' + v.original(0, v.text.length); }
                    else if (t.type !== 'branch') orphan.push(ranges);
                    return;
                }
                if (t.segments) {                                       // each sister her own bracket
                    t.segments.forEach(function (sg) {
                        if (sg.start < 0) return;
                        var inner = toks.filter(function (x) { return x.start >= sg.start && x.start < sg.end; })[0];
                        var sa = attributes(new View(norm, [[base + sg.start, base + (inner ? inner.start : sg.end)]]));
                        if (hasAttributes(sa) || sa.well) merge(sg.member.attrs, sa);
                    });
                    // "two sisters born in 1963 and 1966 have had polyps": both
                    var lastYear = norm.english && tails[k] && new View(norm, ranges), yrs = lastYear && lastYear.text.match(/^[^a-z]*(?:born in )?(?:(?:19|20)\d\d\s*(?:,|and)?\s*)+(?=(?:both |all )?(?:have|had|were|are|died)\b)/);
                    if (yrs) { var sb = attributes(new View(norm, [[base + tails[k][0] + yrs[0].length, base + tails[k][1]]])); if (hasAttributes(sb)) t.targets.forEach(function (p) { merge(p.attrs, sb); }); }
                    return;
                }
                var unnamed = t.chez && !norm.english && !t.deathAt && !t.targets.some(function (p) { return p.role === 'index'; });
                var a = attributes(new View(norm, ranges), !t.chez && tails[k] && (tails[k][0] === t.end || t.cutTail) && /^(?:person|group|named|subset)$/.test(t.type) && !(t.type === 'group' && t.targets.length === 1 && t.counted), unnamed ? leads[k][1] - leads[k][0] : 0, t.targets.length === 1 && t.targets[0].role === 'index');
                // "souhaite savoir s'il est porteur de la variation MSH2", "whether she carries": a question, not a result (D98)
                if ((a.genes.length || a.carrier) && /\b(?:s|si|whether|if)\s+(?:(?:la|le|the)\s+)?$/.test(sentence.slice(0, t.start)) && !/^\s*(?:a|avait|has|had) ete testee?\b/.test(sentence.slice(t.end))) { a.genes = a.genes.filter(function (g) { return !/\+$/.test(g); }); a.carrier = null; }
                if (t.foundToo) a.diseases = a.diseases.filter(function (d) { return !/^(?:identifi|retrouv|trouv|mise? en|decouvert|detect|connu|decrit|present|absent|found|known)/.test(normalise(d.label).text); });
                // no gene said: the variant of the text (carriersOf)
                if (t.foundToo && !a.genes.length && !a.carrier && !/\b(?:non|not|pas|absente?)\b/.test(sentence.slice(leads[k][0], leads[k][1]))) a.carrier = { positive: true, text: norm.english ? 'carrier' : 'variation présente' };
                if (t.ageSaid != null && a.age == null && !a.deceased) a.age = t.ageSaid;
                // "cancer du sein en rémission chez la mère à 70 ans": her age at diagnosis, as in "cancer du sein chez la mère à 70 ans"
                if (t.chez && !norm.english && tails[k] && a.age != null && !a.deceased && a.diseases.length && a.diseases.every(function (d) { return d.age == null && !d.year; })
                    && new RegExp('^\\s*,?\\s*(?:a|vers)\\s+(?:l age de\\s+)?' + a.age + '\\s*ans\\b').test(sentence.slice(tails[k][0], tails[k][1]))) { a.diseases[a.diseases.length - 1].age = a.age; a.age = null; }
                // "Parents are both deceased: father at 72 (gastric ca) and mother at 81"
                var goneAt = t.targets.length === 1 && !a.deceased && t.targets[0].attrs.deceased && t.targets[0].attrs.deathAge == null && new View(norm, ranges).text.match(/^\s*(?:at|a)\s+(\d{1,3})\b/);
                if (goneAt) { a.deceased = true; a.deathAge = +goneAt[1]; a.age = null; }
                // "the variant was found in her father (61), who …"
                var inAge = norm.english && t.chez && a.age == null && !a.deceased && t.targets.length === 1 && tails[k] && sentence.slice(tails[k][0], tails[k][1]).match(/^\s*\(\s*(\d{1,3})\s*[,)]/);
                if (inAge && +inAge[1] < 111) a.age = +inAge[1];
                // "Her mother is healthy at 58. She is 31.": the mother has her age, the index case none yet
                if (norm.english && t.type === 'pronoun' && a.age != null && !a.diseases.length && t.targets.length === 1 && t.targets[0].role !== 'index' && t.targets[0].attrs.age != null && t.targets[0].attrs.age !== a.age && role('index').attrs.age == null
                    && /^\s*is (?:now |aged |currently )*\d{1,3}\s*$/.test(new View(norm, ranges).text)) { t.targets = [role('index')]; lastSingle = t.targets[0]; subject = t.targets[0]; }
                if (t.saidOfFirst && a.diseases.length) { merge(t.saidOfFirst.attrs, { diseases: a.diseases, hpo: a.hpo, src: a.src }); a.diseases = []; delete a.hpo; }
                var twinYear = t.twinsOnly && a.yob == null && new View(norm, ranges).text.match(/^\s*(?:en|in) ((?:19|20)\d\d)\b/);
                if (twinYear) a.yob = +twinYear[1];                   // "deux jumelles en 2002"
                if (a.sexLetter && t.targets.length === 1) {          // "Propositus (III.4) F 39": the Sexe column
                    if (t.targets[0].role === 'index') tableSex = a.sexLetter;
                    else if ((t.targets[0].sex || 'U') === 'U') t.targets[0].sex = a.sexLetter;
                }
                var said_ = norm.english && t.targets.length === 1 ? new View(norm, ranges).text : '';
                var AT_ = '(?:(?:at|aged)\\s+)+(?:the age of |age |age of )?(\\d{1,3})(?: years?(?: of age| old)?)?';
                var elided = said_ && k && !a.diseases.length && !a.deceased && /(?:\band|,)\s*$/.test(sentence.slice(0, t.start)) && said_.match(new RegExp('^\\s*' + AT_ + '\\s*,?\\s*$'));
                var prevSaid = elided && sentence.slice(toks[k - 1].end, t.start);
                if (elided && /^[^,;]*\bdied\b(?! (?:of|from))[^,;]*?\d+ ?(?:years?(?: of age| old)?)?\s*,?\s*(?:and\s*)?$/.test(prevSaid)) { a.deceased = true; a.deathAge = +elided[1]; a.age = null; }
                // "The patient's mother was diagnosed at 51 and her sister at 39": the only disease written for each of them, or that of the family studied
                var dxWhere = said_.search(/\bdiagnosed\b/);
                var dxAt = said_ && !a.sameDisease && a.diseases.every(function (d) { return dxWhere >= 0 && d.cause && d.at > dxWhere; }) && (said_.match(new RegExp('\\bdiagnosed\\s+(?:with (?:it|the (?:same )?(?:disease|condition))\\s+)?' + AT_ + '\\b')) || (elided && !a.deceased && /\bdiagnosed\b[^,;]*\d/.test(prevSaid) && elided));
                if (dxAt) {
                    var known_ = t.targets[0].attrs.diseases, fam_ = (norm.extra || {}).familyDisease;
                    if (known_.length === 1 && known_[0].age == null && !known_[0].year) { known_[0].age = +dxAt[1]; a.dxPlaced = true; }
                    else if (!known_.length && fam_) { var fn_ = normalise('with ' + fam_); fn_.english = true; var fd_ = attributes(new View(fn_, [[0, fn_.text.length]])).diseases[0]; if (fd_) { delete fd_.src; a.diseases.push({ label: fd_.label, cancer: fd_.cancer, age: +dxAt[1] }); } }
                    if ((a.dxPlaced || a.diseases.length) && a.age === +dxAt[1]) a.age = t.ageSaid != null ? t.ageSaid : null;
                    if ((a.dxPlaced || a.diseases.length) && a.deathAge === +dxAt[1]) a.deathAge = null;
                }
                if (norm.english && a.sameDisease && !lastDisease) skip(raw(t) + ' ' + new View(norm, ranges).original(0, new View(norm, ranges).text.length), 'orphan');   // "had it at 49": what is not said
                if (norm.english && !a.diseases.length && !a.sameDisease && !a.deceased && k && t.targets.length && toks[k - 1].hadDisease && /\band\s*$/.test(sentence.slice(0, t.start))) {
                    var alsoAt = new View(norm, ranges).text.match(/^\s*(?:at|aged)\s+(\d{1,3})\s*,?\s*$/);
                    if (alsoAt) { a.sameDisease = true; a.sameAge = +alsoAt[1]; a.age = null; }
                }
                if (a.diseases.length) t.hadDisease = true;
                if (a.sameDisease && lastDisease) a.diseases.unshift({ label: lastDisease.label, cancer: lastDisease.cancer, age: a.sameAge || null, src: a.src.sameDisease });
                // "son frère aussi", "sa tante, 60 ans, également", right after someone who is ill: the same disease. After someone who has
                // died, or has several, what is meant is not known: listed
                var tooSaid = !norm.english && t.targets.length && !hasAttributes({ diseases: a.diseases, genes: a.genes, notes: a.notes, deceased: a.deceased }) && !a.affected && !a.sameDisease && !a.sameDiseases
                    && /^[\s,(]*(?:(?:jum\w+|monozygotes?|dizygotes?|homozygotes?|\d{1,3} ans)[\s,)]*)*(?:aussi|egalement|de meme|idem)\s*[,;.)]*\s*$/.test(new View(norm, ranges).text);
                if (tooSaid && before_.ill) {
                    if (before_.dead || !before_.disease) skip(raw(t) + ' ' + new View(norm, ranges).original(0, new View(norm, ranges).text.length), 'orphan');
                    else a.diseases.push({ label: before_.disease.label, cancer: before_.disease.cancer, age: null, src: a.src.where });
                }
                if (a.sameDiseases) {
                    if (before_.all && before_.all.length) before_.all.forEach(function (d) { a.diseases.push({ label: d.label, cancer: d.cancer, age: null, src: a.src.sameDiseases }); });
                    else a.diseases.push({ label: a.sameDiseases.replace(/^(?:les?|des|une?|du)\s+/i, ''), cancer: null, age: null, src: a.src.sameDiseases });       // of what is not written as a disease: the words
                }
                if (a.affected) {
                    if (a.affected.signs) a.diseases.forEach(function (d) { if (d.src && d.src[0] && a.affected.signs.some(function (q) { return d.src[0][0] >= q[0] && d.src[0][0] < q[1]; })) d.sign = true; });
                    if (familyDisease && !familyDisease.several && a.diseases.every(function (d) { return d.sign; })) a.diseases.unshift({ label: familyDisease.label, cancer: familyDisease.cancer, age: a.affected.age, src: a.src.affected });
                    else if (!a.diseases.length) skip(raw(t) + ' ' + new View(norm, ranges).original(0, new View(norm, ranges).text.length), 'orphan');
                }
                if (!norm.english) a.diseases.forEach(function (d) {
                    if (d.sign) return;         // a sign of the disease, not another one
                    var key = function (x) { return x.cancer || normalise(x.label).text; };
                    if (!familyDisease) familyDisease = { label: d.label, cancer: d.cancer };
                    else if (!familyDisease.asked && key(familyDisease) !== key(d)) familyDisease.several = true;
                });
                if (a.diseases.length) lastDisease = a.diseases.filter(function (d) { return !d.sign; }).pop() || a.diseases[a.diseases.length - 1];
                var own_ = a.diseases.filter(function (d) { return !d.sign; });
                if (t.targets.length && !norm.english) before_ = { ill: a.diseases.length > 0, dead: a.deceased, disease: own_.length === 1 ? own_[0] : null, all: a.diseases.length ? a.diseases.slice() : before_.all };
                // "My mum is 61 and was diagnosed at 57": of what is not said here: listed
                if (norm.english && !a.dxPlaced && !a.diseases.length && !a.sameDisease && /\b(?:was|been|got) diagnosed (?:at|aged|in)\b/.test(new View(norm, ranges).text)) skip(raw(t) + ' ' + new View(norm, ranges).original(0, new View(norm, ranges).text.length), 'orphan');
                // "G5P2 (2 enfants vivants, 2 FCS, 1 grossesse en cours)": the pregnancies listed with the children are their parents'
                var OUTCOMES = ['miscarriages', 'terminations', 'stillbirths', 'pregnancies'];
                // "Sa sœur a un fils et a fait 2 fausses couches", "a eu un enfant et une fausse couche": the sister's, not her son's
                var childrenOf_ = t.targets.length && (t.targets.every(function (p) { return p.role === 'child'; }) ? role('index')
                    : !norm.english && t.targets.every(function (p) { return p.role === 'childOf' && p.ownerId === t.targets[0].ownerId; }) ? persons[t.targets[0].ownerId] : null);
                var sheAlso = !norm.english && childrenOf_ && /(?:^|\s)et\s+(?:elle\s+)?(?:a|avait)\s+(?:deja\s+)?(?:eu|fait)\b/.test(new View(norm, ranges).text) && !/\b(?:qui|dont|laquelle|celle-ci|elle-meme)\b/.test(new View(norm, ranges).text);
                if (childrenOf_ && t.type === 'group'
                    && OUTCOMES.some(function (k) { return a[k] && (a[k].length || a[k] > 0); }) && (sheAlso || !/\b(?:a eu|ont eu|a fait|ont fait|avait|avaient|had|has had|have had)\b/.test(new View(norm, ranges).text)
                        || (norm.english && toks[0].targets && toks[0].targets.length === 1 && toks[0].targets[0].role === 'index' && /\band (?:she )?(?:also |has |has also )?had\b/.test(new View(norm, ranges).text)))) {
                    var moved = { diseases: [] };
                    OUTCOMES.forEach(function (k) { if (a[k]) { moved[k] = a[k]; delete a[k]; } });
                    merge(childrenOf_.attrs, moved);
                }
                if (t.type === 'named' || (t.givenName && t.targets.length === 1)) a.civil = t.targets[0].firstName || '';
                else if (t.targets.length === 1 && t.type !== 'pronoun' && !t.intro && (t.targets[0].role !== 'index' || (!t.civil && !civilOfIndex))) {
                    // "sa sœur jumelle, Chloé", "chez le propositus, Léo, 5 ans", "un petit frère de 2 ans, Mathis,"
                    var after_ = norm.src.slice(norm.map[base + t.end] || 0);
                    a.civil = nameAfter(after_) || nameAfter(after_.replace(/^[ \t]*,?[ \t]*(?:(?:de|âgée?s? de|agée?s? de)[ \t]+)?\(?\d{1,3}[ \t]*ans\)?[ \t]*,/i, ''))
                        // "Moi c'est Kévin", "un frère jumeau (tonton Patrick)", "une petite sœur (tata Sandrine, 52 ans)"
                        || nameAfter(after_.replace(/^[ \t]*,?[ \t]*(?:c['’]est|je m['’]appelle|my name is|\([ \t]*(?:tonton|tata|tatie|tantine|papy|papi|mamie|mamy|oncle|tante))[ \t]+/i, ''));
                    // the index case only by a first name alone, never a word of the letter
                    if (t.targets[0].role === 'index' && a.civil && /\s/.test(a.civil)) a.civil = '';
                }
                // "Madame D., 83 ans, … chez une patiente de 80 ans … ménopausée à 50 ans": the first age written with the name stays
                if (t.targets.length === 1 && t.targets[0].role === 'index' && a.age != null && !norm.english) {
                    if (t.targets[0].ageOfName && a.age !== t.targets[0].attrs.age) a.age = null;
                    else if (t.civil) t.targets[0].ageOfName = true;
                }
                var n = t.targets.length, view = new View(norm, ranges), each = null;
                if (n > 1) {
                    var al = view.text.match(/^\s*,?\s*(?:(?:de|d|agee?s? de|aged)\s+|\(\s*)((?:\d{1,3}\s*(?:ans)?\s*(?:,|et|and)\s*)+\d{1,3})\s*(?:ans|years?(?: old)?)\b/);
                    // "two sons, ages 15 and 12": without "years"
                    if (!al) al = view.text.match(/^\s*,?\s*\(?\s*aged\s+((?:\d{1,3}\s*(?:,|and)\s*(?:and\s+)?)+\d{1,3})\b/);
                    // "2 sons (22, 19)", "Three children (ages 33, 30, 27)", "her parents are alive (55, 58)", "2 brothers, 47 and 41, well"
                    if (!al) al = view.text.match(/^\s*(?:(?:are|is|both|alive|well|healthy|and|,)\s*)*\(\s*(?:ag(?:ed|es?)\s*:?\s*)?((?:\d{1,3}\s*(?:yo|y|ans)?\s*(?:,|et|and|&)\s*(?:and\s+)?)+\d{1,3})\s*(?:yo|y|ans|years?(?: old)?)?\s*[,;)]/)
                              || view.text.match(/^\s*,\s*((?:\d{1,3}\s*(?:,|et|and|&)\s*)+\d{1,3})\s*(?:yo\s*)?(?:,|$)/)
                              // "her two sisters, now 48 and 45", "3 daughters: 48, 45 and 40", "her parents are 58 and 61"
                              || (norm.english && view.text.match(/^\s*(?:(?:,|:|who are|are|now|both|all|alive|well|healthy|and|aged|respectively)\s*)*((?:\d{1,3}\s*(?:yo\s*)?(?:,|and|&)\s*(?:and\s+)?)+\d{1,3})\s*(?:yo\s*)?(?=[,;:.)]|$|and\b|years?\b)/));
                    // "deux parents 50 et 55 en bonne santé", "ses deux frères 45 et 48": without "ans"
                    if (!al && !norm.english) al = view.text.match(/^\s*,?\s*\(?\s*((?:\d{1,3}\s*(?:,|et)\s*)+\d{1,3}(?=\s*ans\b)|(?:\d{2}\s*(?:,|et)\s*)+\d{2})\s*(?=$|[,;)]|ans\b|en bonne|bien portants?|vivants?|sans|asymptomatiques?|indemnes?)/);
                    // "3 healthy kids (38F, 35M, 32F)": and their sex
                    var mf = norm.english && view.text.match(/^\s*\(\s*((?:\d{1,3} yo (?:male|female)\s*(?:,|and)?\s*)+)\)/);
                    var sexes = mf ? mf[1].match(/female|male/g) : null;
                    if (sexes && sexes.length === n) {
                        al = mf;
                        t.targets.forEach(function (p, i) { if ((p.sex || 'U') === 'U') p.sex = sexes[i] === 'male' ? 'M' : 'F'; });
                    }
                    var ages = al ? al[1].match(/\d{1,3}/g).map(Number) : null;
                    // "Grands-parents paternels décédés à un âge avancé (85 et 89 ans)": one age at death each
                    var dl = a.deceased && !ages && view.text.match(/\(\s*((?:\d{1,3}\s*(?:ans)?\s*(?:,|et|and)\s*)+\d{1,3})\s*(?:ans|years?)\s*\)/);
                    var dAges = dl ? dl[1].match(/\d{1,3}/g).map(Number) : null;
                    if (dAges && dAges.length === n) {
                        each = t.targets.map(function (p, i) { var ai = JSON.parse(JSON.stringify(a)); ai.deathAge = dAges[i]; ai.age = null; return ai; });
                    }
                    var sameDisease = a.diseases.length === n && a.diseases.every(function (d) { return d.label === a.diseases[0].label && d.age != null; });
                    if (!each && ((ages && ages.length === n) || sameDisease)) {
                        each = t.targets.map(function (p, i) {
                            var ai = JSON.parse(JSON.stringify(a));
                            if (ages && ages.length === n) ai.age = ages[i];
                            if (sameDisease) ai.diseases = [a.diseases[i]];
                            return ai;
                        });
                    }
                }
                // "Sa mère, sa tante maternelle et sa grand-mère maternelle ont eu un cancer du sein": a plural
                // verb after relatives only listed: what follows is said of each of them
                var shared = t.targets.slice();
                // "GPP et GMP décédés sans plus d'information": a plural participle too
                if (!t.chez && /^\s*(?:ont|sont|avaient|etaient|seraient|auraient|have|had|were|are|both|(?:suffer(?:ed)? from|developed|experienced|presented with)|(?:\([^()]*\)\s*)?both|(?:tous (?:les )?deux |toutes (?:les )?deux )?(?:decedes|decedees|morts|mortes))\b/.test(sentence.slice(t.end, next0(k)))) {
                    for (var j = k; j > 0; j--) {
                        var pj = toks[j - 1];
                        if (norm.english && pj.skipped && !pj.targets.length && AND.test(sentence.slice(pj.end, toks[j].start))) continue;      // "her mother, uncle and sister had …": the uncle listed, the mother has it too
                        if (!((pj.type === 'person' || (norm.english && t.type === 'person' && pj.type === 'group' && /^\s*(?:have|had|were|are|both)\b/.test(sentence.slice(t.end, next0(k)))) || (pj.type === 'group' && t.type === 'group' && /^\s*(?:ont|sont|avaient|etaient|decedes|morts)\b/.test(sentence.slice(t.end, next0(k)))))
                              && pj.targets.length && AND.test(norm.english ? sentence.slice(pj.end, toks[j].start).replace(/\([^()]*\)/g, '') : sentence.slice(pj.end, toks[j].start)))) break;
                        pj.targets.forEach(function (p) { if (shared.indexOf(p) < 0) shared.push(p); });
                    }
                }
                if (t.withNamed && k && toks[k - 1].type === 'named' && toks[k - 1].targets.length === 1) {      // "Bruno et Alain nés en 1958": the year, not the rest
                    var bothBorn = view.text.match(/^\s*nee?s en ((?:19|20)\d\d)\b/);
                    if (bothBorn) { toks[k - 1].targets[0].attrs.yob = a.yob = +bothBorn[1]; if (a.age === a.yob) a.age = null; }
                }
                shared = shared.slice(t.targets.length).reverse().concat(t.targets);          // in the order of the text
                // "Son père et sa mère décédés à 80 et 85 ans": one age at death each, in that order
                if (shared.length > 1 && a.deathAge != null) {
                    var dlist = view.text.match(/\b(?:decedee?s|mort(?:e)?s|dcd)\s+(?:a|at)\s+((?:\d{1,3}\s*(?:ans)?\s*(?:,|et|and)\s*)+\d{1,3})\s*(?:ans|years?)?\b/);
                    var dEach = dlist ? dlist[1].match(/\d{1,3}/g).map(Number) : null;
                    if (dEach && dEach.length === shared.length) {
                        shared.forEach(function (p, i) { var ai = JSON.parse(JSON.stringify(a)); ai.deathAge = dEach[i]; merge(p.attrs, ai); });
                        shared = [];
                    } else if (dEach) a.deathAge = null;                                // not as many ages as people: none
                }
                // "Sa mère et sa sœur ont eu un cancer du sein à 45 et 50 ans": one each, in that order
                if (!each && shared.length > 1 && a.diseases.length === shared.length && a.diseases.every(function (d) { return d.label === a.diseases[0].label && d.age != null; })) {
                    shared.forEach(function (p, i) { var ai = JSON.parse(JSON.stringify(a)); ai.diseases = [a.diseases[i]]; delete ai.hpo; merge(p.attrs, ai); });   // the signs: whose is not said (listed)
                }
                else if (each) t.targets.forEach(function (p, i) { if (hasAttributes(each[i]) || each[i].well) merge(p.attrs, each[i]); });
                else if ((hasAttributes(a) || a.well) && shared.length) shared.forEach(function (p) {
                    // "Father (70) and his brother (66) both had …": the disease is shared, not the age
                    if (norm.english && t.targets.indexOf(p) < 0 && a.age != null) { var as_ = JSON.parse(JSON.stringify(a)); as_.age = null; as_.hpo = a.hpo; merge(p.attrs, as_); }
                    else merge(p.attrs, a);
                });
                // "pour l'un…, pour l'autre…, également décédés": the death is said of the whole group
                if (a.deathPlural && t.type === 'subset' && t.group) t.group.members.forEach(function (p) { p.attrs.deceased = true; });
            });
            goesOn.forEach(function (x) {
                var more = attributes(new View(norm, [[base + x.from, base + x.to]]));
                if (hasAttributes(more)) merge(x.who.attrs, more);
            });
            if (norm.english) {
                if (toks.some(function (x) { return x.type === 'person' && x.roles && x.roles[0] === 'index'; })) introduced = true;
                // "3-week-old girl, second child of healthy parents (mother 26, father 30). Seizures from day 2": still the index case
                if (toks.length) stillIndex = toks[0].type === 'person' && !!toks[0].roles && toks[0].roles[0] === 'index' && toks.every(function (x) { return x.roles && /^(?:index|father|mother)$/.test(x.roles[0]); });
                if (toks.some(function (x) { return !/^(?:pronoun|branch)$/.test(x.type) && !(x.roles && x.roles[0] === 'index'); })) kinSeen = true;
            }
            var lead0 = [[base, base + (toks.length ? (toks[0].deathAt || [toks[0].start])[0] : sentence.length)]];
            if (!toks.length && sm.index === norm.text.search(/\S/) && /^\s*(?:nee?|born|agee?\s+de|aged)\b/.test(sentence)) {
                var ia = attributes(new View(norm, lead0));
                if (hasAttributes(ia)) merge(role('index').attrs, ia);
            } else if (!toks.length || !toks[0].chez) orphan.push(lead0);
            else if (toks[0].before && toks[0].leadFrom > 0) orphan.push([[base, base + toks[0].leadFrom]]);
            if (toks.length) indexTalk = toks.every(function (t) { return t.type !== 'absorb' && t.targets && t.targets.length && t.targets.every(function (p) { return p.role === 'index'; }); });
            else if (personal) indexTalk = true;
            else if (/\bfamil/.test(sentence)) indexTalk = false;
            if (indexTalk) {
                var ops = surgeries(sentence);
                operations = operations.concat(ops);
                // "Mastectomie le 04/03/2022." after the index case's sentence: in the comment, as in "Histoire personnelle"
                if (ops.length && !toks.length && !personal) { var op_ = attributes(new View(norm, lead0)); merge(role('index').attrs, { diseases: [], notes: op_.notes, ops: op_.ops, src: op_.src }); }
            }
            // "Mother: Breast cancer at age 61; alive, age 73", "; BRCA2 positive": still the relative the line is about
            if (norm.english && !toks.length && !lineFirst && /;\s*$/.test(norm.text.slice(0, base)) && (lineSubject || prevSubject)
                && new RegExp('^\\s*(?:alive|died|deceased|living|now|aged?|currently|healthy|well|tested|had|has|diagnosed|onset|unknown|never|also|carr\\w+|' + GENES + ')\\b').test(sentence)) {
                var more_ = attributes(new View(norm, [[base, base + sentence.length]]), true);
                if (hasAttributes(more_)) { subject = lineSubject || prevSubject; merge(subject.attrs, more_); orphan = []; }
                else subject = prevSubject;
            }
            // who the sentences without a name go on about: "Sa sœur a eu un cancer du côlon à 44 ans. L'IHC montre une perte de PMS2."
            if (toks.length) {
                var said_ = [];
                toks.forEach(function (x) { (x.targets || []).forEach(function (p) { if (said_.indexOf(p) < 0) said_.push(p); }); });
                lastWho = said_.length === 1 ? said_[0] : null;
                lastSaid = said_;
            } else if (personal) lastWho = role('index');
            else if ((lineFirst && lastWho && lastWho.role !== 'index') || /\bfamil/.test(sentence)) { lastWho = null; lastSaid = []; }
            orphan.forEach(function (ranges) {
                var v = new View(norm, ranges), a = attributes(v);
                // D84: "Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans.": the person the sentence before was about; of several,
                // the only one of that sex. Listed when it cannot be told: another sex, the index case, "décédés", an age that does not fit
                var gone_ = a.deceased && v.text.match(GONE_FIRST);
                if (gone_ && !(toks.length && toks[0].targets && toks[0].targets.some(function (p) { return p.attrs.deceased; }))) {
                    var goneSex = /^(?:decedee|morte)$/.test(gone_[1]) && !/^\s*\(/.test(v.text.slice(gone_[0].length)) ? 'F' : /^(?:decede|mort)$/.test(gone_[1]) && !/^\s*\(/.test(v.text.slice(gone_[0].length)) ? 'M' : '';
                    var fits = toks.length || /s$/.test(gone_[1].replace(/^deces$/, '')) ? [] : (lastWho ? [lastWho] : lastSaid).filter(function (p) { return !goneSex || !p.sex || p.sex === 'U' || p.sex === goneSex; });
                    var late_ = fits.length === 1 && fits[0].role !== 'index' ? fits[0] : null, had = late_ && late_.attrs;
                    if (had && ((a.deathAge != null && had.age != null && had.age !== a.deathAge) || (a.deathAge != null && had.deathAge != null && had.deathAge !== a.deathAge))) late_ = null;
                    if (late_) merge(late_.attrs, a); else skip(v.original(0, v.text.length), 'orphan');
                    return;
                }
                // the tumour, an operation: the person the sentence before was about
                var opNotes = a.notes.filter(function (x) { return (a.opNotes || []).indexOf(x) >= 0; });
                if (!toks.length && a.diseases.every(function (d) { return d.why; }) && (a.facts || opNotes.length || a.polyps)) {
                    var who_ = lastWho || (indexTalk ? role('index') : null);
                    if (who_) { merge(who_.attrs, { diseases: a.diseases, notes: opNotes, ops: a.ops, facts: a.facts, polyps: a.polyps, src: a.src }); a.facts = a.polyps = null; a.diseases = []; a.notes = a.notes.filter(function (x) { return opNotes.indexOf(x) < 0; }); }
                    else if (a.facts) skip(v.original(0, v.text.length), 'orphan');
                }
                // a disease suspected, or not confirmed, of the index case: listed, not entered (D31, D95)
                if (!toks.length && a.diseases.some(function (d) { return d.doubted; }) && (personal || formLead || (introduced && (!kinSeen || stillIndex)))) {
                    skip(v.original(0, v.text.length), 'suspected');
                    a.diseases = a.diseases.filter(function (d) { return !d.doubted; });
                }
                if ((personal || formLead || (introduced && (!kinSeen || stillIndex))) && !toks.length && (a.diseases.length || a.notes.length || a.genes.length || a.facts || a.polyps)) {
                    if (formLead && a.diseases.length) {
                        var said = v.text.slice(a.diseases[0].at);
                        if (PATHOLOGY.test(said)) {
                            var detail = v.original(a.diseases[0].at, v.text.length).replace(/^[^:,;()]{0,40}:\s*/, '').replace(/[\s,:]+$/, '');
                            a.notes.push(detail);
                            a.genes = a.genes.filter(function (g) { return detail.toUpperCase().indexOf(g) < 0; });   // "BRCA2+": said once
                        }
                    }
                    // the age or the year that opens the line: "38 ans : cancer…", "2025 (55 ans) adénocarcinome…", "2016 : …"
                    var lead = v.text.match(/^\s*(?:((?:19|20)\d\d)\s*(?:\(\s*[a-z]{3,9}\s*\)\s*,?\s*)?(?:\(?\s*(\d{1,3})\s*ans?\b\s*\)?)?|(\d{1,3})\s*ans?)\s*(?::|-|,)?/), leadMonth = null;
                    // "2024 octobre (44 ans) : …", "Mars 2009 (39 ans) : …", "04/2025 : …"
                    var monthly = v.text.match(/^\s*(?:((?:19|20)\d\d)\s+([a-z]{3,9})\.?|(?:\d{1,2}\s+)?([a-z]{3,9})\.?\s+((?:19|20)\d\d)|(?:\d{1,2}\/)?(\d{1,2})\/((?:19|20)\d\d))\s*(?:\(?\s*(\d{1,3})\s*ans?\b\s*\)?)?\s*(?::|-|,)?/);
                    if (monthly) {
                        leadMonth = monthly[5] ? +monthly[5] : monthNumber(monthly[2] || monthly[3]);
                        if (leadMonth >= 1 && leadMonth <= 12) lead = [monthly[0], monthly[1] || monthly[4] || monthly[6], monthly[7]]; else leadMonth = null;
                    }
                    a.diseases.forEach(function (d) {
                        if (d.age != null || !lead) return;
                        if (lead[2] || lead[3]) d.age = +(lead[2] || lead[3]); else { d.year = +lead[1]; if (leadMonth) d.month = leadMonth; }
                        d.src = v.placesOf(lead[0].search(/\S/), lead[0].replace(/[\s:,-]+$/, '').length).concat(d.src || []);
                    });
                    if (personal) a.diseases.forEach(function (d) { d.personal = true; });
                    merge(role('index').attrs, { diseases: a.diseases, notes: a.notes, ops: a.ops, facts: a.facts, polyps: a.polyps, genes: a.genes, src: a.src });
                    if (a.receptors) role('index').lineReceptors = Object.assign({}, role('index').lineReceptors, a.receptors);
                    return;
                }
                if (a.diseases.length || (!norm.english && !toks.length && a.genes.length && !/\bfamil/.test(v.text))) skip(v.original(0, v.text.length), 'orphan');
                // "Antécédents obstétricaux : * 2019 : FCS à 9 SA. * 2023 : MFIU à 26 SA": the index case's,
                // one of those already counted ("G5P2, 2 FCS") or one more
                if (!toks.length && (a.miscarriages || (a.terminations || []).length || (a.stillbirths || []).length)) {
                    var lo = role('index').listed = role('index').listed || { miscarriages: 0, terminations: [], stillbirths: [] };
                    lo.miscarriages += a.miscarriages || 0;
                    lo.terminations = lo.terminations.concat(a.terminations || []);
                    lo.stillbirths = lo.stillbirths.concat(a.stillbirths || []);
                }
            });
        }
        if (roles.index && roles.index.listed) {
            var ia_ = roles.index.attrs, li = roles.index.listed;
            ia_.miscarriages = Math.max(ia_.miscarriages || 0, li.miscarriages);
            var topUp = function (have, more, same) {
                have = (have || []).slice();
                more.forEach(function (x, i) { if (i >= have.length) have.push(x); else have[i] = same(have[i], x); });
                return have;
            };
            ia_.terminations = topUp(ia_.terminations, li.terminations, function (x, y) { return { sex: x.sex === 'U' ? y.sex : x.sex, reason: x.reason || y.reason, term: x.term != null ? x.term : y.term, src: x.src || y.src }; });
            ia_.stillbirths = topUp(ia_.stillbirths, li.stillbirths, function (x, y) { return { sex: x.sex === 'U' ? y.sex : x.sex, term: x.term != null ? x.term : y.term, src: x.src || y.src }; });
            ['terminations', 'stillbirths'].forEach(function (k) { if (!ia_[k].length) delete ia_[k]; });
            if (!ia_.miscarriages) delete ia_.miscarriages;
        }
        // "Nouveau-né de 3 jours… Une fausse couche en 2023": the index case is a child, the pregnancies are the mother's
        var childIndex = !norm.english && roles.index && (norm.french.months != null || (roles.index.attrs.age != null && roles.index.attrs.age < 12) || (roles.index.attrs.yob != null && new Date().getFullYear() - roles.index.attrs.yob < 12));
        if (childIndex) {
            var hers = { diseases: [] }, had_ = roles.index.attrs;
            ['miscarriages', 'terminations', 'stillbirths', 'pregnancies'].forEach(function (k) { if (had_[k]) { hers[k] = had_[k]; delete had_[k]; } });
            if (hasAttributes(hers)) merge(role('mother').attrs, hers);
        }
        if (!norm.english) {
            sameAsListed();
            tooOld();
        }
        // D7: "G2P2" (the index case's pregnancies and births): as many children, with those already named
        var gpx = norm.text.match(/\bg\s?(\d{1,2})\s?p\s?(\d{1,2})\b/);
        if (gpx && !childIndex) {
            var kids = persons.filter(function (p) { return p.role === 'child' && !p.dropped; }).length;
            for (var gk = kids; gk < parseInt(gpx[2], 10) && gk < 15; gk++) person({ role: 'child', sex: 'U', match: true });
        }
        var id = civilOfIndex ? identity(norm.src.slice(civilOfIndex.at)) : null;
        // "votre patiente, Martine DELAUNOIS, née le 17/02/1953": the name without a title
        var plainName = !id && !form && norm.src.match(new RegExp('(?:^|[^' + LETTER + '])([Pp]atient|[Cc]onsultant)(e?)\\s*,?\\s+(?=(' + NAME_WORD() + '(?:[ \\t]+' + NAME_WORD() + '){1,3})\\s*(?:,|\\(|n[ée]))'));
        if (plainName) {
            var pid = identity('Mme ' + norm.src.slice(plainName.index + plainName[0].length)), caps_ = plainName[3].split(/\s+/).filter(function (w) { return w.length > 1 && w === w.toUpperCase(); });
            if (pid && pid.civilName && caps_.length && !caps_.some(function (w) { return NOT_NAMES.test(w); })) { id = pid; id.sex = plainName[2] ? 'F' : 'M'; }
        }
        // "Pt Sarah M. (38yo F)", "re: John Doe (48M)", "Patient Jane Smith, 45"
        var enName = !id && !form && norm.english && norm.src.match(new RegExp('(?:^|[^' + LETTER + '])(?:[Pp]t|[Pp]atient|[Pp]roband|[Rr]e|[Rr]egarding)\\s*[.:]?\\s+(?=(' + NAME_WORD() + '[ \\t]+' + NAME_WORD() + ')\\s*(?:,\\s*|\\(\\s*)(?:\\d|[MF]\\b|DOB|born))'));
        if (norm.extra && norm.extra.parentNames) ['mother', 'father'].forEach(function (r_) { var par_ = role(r_); if (!par_.attrs.civil) par_.attrs.civil = norm.extra.parentNames[r_]; });
        if (!id && !form && norm.extra && norm.extra.indexName) id = { sex: norm.extra.indexName.sex || '', civilName: (norm.extra.indexName.last + ' ' + norm.extra.indexName.first).trim() };
        if (!id && enName && !/^(?:FAMILY|HISTORY|REPORT|CLINIC|NOTE)\b/i.test(enName[1])) {
            var eid = identity('Mme ' + norm.src.slice(enName.index + enName[0].length));
            if (eid && eid.civilName) { id = eid; id.sex = ''; }
        }
        if (form) {
            id = form.identity;
            if (id.sex) tableSex = id.sex;
            if (form.age && !id.dbirth && role('index').attrs.age == null) role('index').attrs.age = form.age;
        }
        if (id && !indexSex) indexSex = id.sex;
        // "2025 (52 ans) : cancer du sein triple négatif": with several breast cancers, whose receptors is not said
        if (roles.index && roles.index.lineReceptors && roles.index.attrs.diseases.filter(function (d) { return /^breast/.test(d.cancer || ''); }).length === 1)
            roles.index.attrs.receptors = Object.assign({}, roles.index.lineReceptors, roles.index.attrs.receptors);
        // D25: the only cancer of the index case without age nor year, and the date of its operation: the date of diagnosis.
        // Not when two cancers have no age (which one was operated?), nor an operation of another cancer of that year
        var cancers = roles.index ? roles.index.attrs.diseases.filter(function (d) { return d.cancer ? d.cancer !== 'polyps' : new RegExp('^(?:' + CANCER_WORD.source + ')').test(normalise(d.label).text) && !/^polyp/i.test(d.label); }) : [];
        var undated = cancers.filter(function (d) { return d.age == null && !d.year; });
        if (undated.length === 1) {
            var when = function (x) { return x.date.year * 10000 + (x.date.month || 0) * 100 + (x.date.day || 0); };
            var first = operations.filter(function (x) {
                return (!x.cancer || x.cancer === undated[0].cancer) && !cancers.some(function (d) { return d.year === x.date.year; });
            }).sort(function (x, y) { return when(x) - when(y); })[0];
            if (first) { undated[0].year = first.date.year; undated[0].month = first.date.month; undated[0].day = first.date.day; }
        }
        // a cancer of the prostate (of the ovary): the index case is a man (a woman), even when the table says otherwise
        var own = roles.index ? roles.index.attrs.diseases : [], hasOwn = function (c) { return own.some(function (d) { return d.cancer === c; }); };
        if (!tableSex && !civilSex && !(id && id.sex)) {
            if (hasOwn('prostate') && !hasOwn('ovary') && indexSex !== 'F') tableSex = 'M';
            else if (hasOwn('ovary') && !hasOwn('prostate') && indexSex !== 'M') tableSex = 'F';
        }
        // identical twin of a brother (of a sister): the same sex
        var twinOfIndex = roles.index && roles.index.twin && roles.index.twin.zyg === 'MZ' ? persons.filter(function (p) { return p !== roles.index && !p.dropped && p.twin && p.twin.id === roles.index.twin.id && /^[MF]$/.test(p.sex || ''); })[0] : null;
        if (twinOfIndex && !tableSex && !civilSex && !(id && id.sex) && !(indexSex && indexSex !== twinOfIndex.sex)) tableSex = twinOfIndex.sex;
        // signs already read as the fetus's, or as a suspicion: not the index case's
        function takeBack(parts) {
            var out_ = function (sp) { return parts.some(function (f) { return sp.start < f.end && sp.end > f.start; }); };
            persons.forEach(function (p) { if (p.attrs.hpo) p.attrs.hpo = p.attrs.hpo.filter(function (sp) { return !out_(sp); }); });
            hpoSpans = hpoSpans.filter(function (sp) { return !out_(sp); });
        }
        // "Nourrisson de 4 mois", "Léo est né le…"
        if (norm.french.months != null && role('index').attrs.age == null && !role('index').attrs.dbirth) { role('index').attrs.age = Math.floor(norm.french.months / 12); if (norm.french.months < 24) role('index').attrs.ageMonths = norm.french.months; role('index').attrs.src = role('index').attrs.src || {}; if (norm.french.at) role('index').attrs.src.age = [norm.french.at]; }
        if (norm.french.note) (role('index').attrs.notes = role('index').attrs.notes || []).push(norm.french.note);
        if (norm.french.firstName && !civilOfIndex && !form && !role('index').attrs.civil) role('index').attrs.civil = norm.french.firstName;
        // D32: what is said of the fetus goes to the pregnancy, never to the woman
        var fx = norm.extra && norm.extra.fetus || norm.french && norm.french.fetus;
        if (fx && (fx.findings.length || fx.twins || fx.sex !== 'U')) {
            var preg = roles.index && roles.index.attrs.pregnancies, words_ = function (f) { return norm.src.slice(f.start, f.end).replace(/\s+/g, ' ').trim(); };
            if (!preg) fx.findings.forEach(function (f) { unhandled.push({ text: words_(f), reason: 'relative' }); });
            else {
                if (fx.twins && preg.length === 1) preg.push({ sex: 'U', term: preg[0].term, src: preg[0].src });
                Object.keys(fx.twinSex).forEach(function (x) { var i_ = /[b2]/.test(x) ? 1 : 0; if (preg[i_]) preg[i_].fetusSex = fx.twinSex[x]; });
                if (fx.sex !== 'U' && preg.length === 1) preg[0].fetusSex = fx.sex;
                fx.findings.forEach(function (f) { var p_ = preg[/[b2]/.test(f.twin) && preg[1] ? 1 : 0]; (p_.diseases = p_.diseases || []).push(words_(f)); });
            }
            takeBack(fx.findings);
        }
        (norm.french && norm.french.fetus && norm.french.fetus.after || []).forEach(function (z) {
            var theirs = function (sp) { return sp.start >= z.start && sp.end <= z.end; }, had = [];
            if (roles.index && roles.index.attrs.hpo) had = roles.index.attrs.hpo.filter(theirs);
            hpoSpans.concat(had).filter(function (sp, i, all) { return theirs(sp) && all.indexOf(sp) === i; }).forEach(function (sp) { sp.uncertain = true; });
        });
        if (norm.extra) takeBack(norm.extra.listed);
        if (norm.lossReasons) takeBack(norm.lossReasons);
        if (hpoSpans.length) placeHpo(hpoSpans, persons, function () { return role('index'); }, unhandled, norm.src);
        // "Variant BRCA1 familial. … Sa tante est porteuse": of the only gene of the text
        var named_ = [];
        norm.text.replace(new RegExp('\\b' + GENES + '\\b', 'g'), function (g) {
            var at_ = arguments[arguments.length - 2];
            if ((norm.tumourAt || []).some(function (x) { return at_ >= x[0] && at_ <= x[1]; })) return g;       // "perte de MSH2 et MSH6": the tumour, no gene carried
            g = geneLabel(g); if (named_.indexOf(g) < 0) named_.push(g);
            return g;
        });
        persons.forEach(function (p) {
            var c = p.attrs.carrier;
            if (!c || p.dropped || (p.attrs.genes || []).length) return;
            if (named_.length === 1 && named_[0].indexOf('/') < 0) (p.attrs.genes = p.attrs.genes || []).push(named_[0] + (c.positive ? '+' : '-'));
            else {      // several genes, or none: its words in the comment, and the question
                var said = c.text.replace(/^(?:non|not?)[- ]+/i, ''), note_ = c.positive ? said : (/^carrier/i.test(said) ? 'not a ' : 'non ') + said;
                (p.attrs.notes = p.attrs.notes || []).push(note_);
                if (!/\d/.test(c.text)) unhandled.push({ text: c.text, reason: 'gene' });      // "la mutation F508del": said
            }
        });
        settleSources(persons, given);
        return { persons: persons, unhandled: unhandled, src: given, english: norm.english, newPartner: !!(norm.extra && norm.extra.newPartner), indexSex: indexSex, indexSexCivil: tableSex || civilSex || (id ? id.sex : ''), identity: id };
    }

    // ------------------------------------------------------------------ HPO signs

    // The signs of the whole text, with their places in it (js/phenotype-core.js): none without the engine
    function readHpo(text, options) {
        var E = options.phenotype;
        if (!E || typeof E.extractHpoFromText !== 'function' || (E.isLoaded && !E.isLoaded())) return [];
        var lang = options.lang === 'en' || options.lang === 'eng' ? 'en' : 'fr';
        var ex;
        try { ex = E.extractHpoFromText(String(text || ''), { lang: lang }); } catch (e) { return []; }
        // the cancers are the table's diseases already (Disease1..3): their HPO terms (Neoplasm, HP:0002664) are not repeated
        return (ex.spans || []).filter(function (sp) {
            var term = E.getTerm ? E.getTerm(sp.id, lang) : null;
            return !(term && (term.systems || []).indexOf('0002664') >= 0) && ['HP:0003674', 'HP:0001699', 'HP:0001645'].indexOf(sp.id) < 0;   // nor "Onset" ("early-onset"): no sign; a sudden death is in the comment
        }).map(function (sp) {
            var term = E.getTerm ? E.getTerm(sp.id, lang) : null;
            return { start: sp.start, end: sp.end, text: String(text || '').slice(sp.start, sp.end), id: sp.id, status: sp.status, isRelative: !!sp.isRelative, uncertain: !!sp.uncertain,
                label: term ? (term.labelFr || term.label) : sp.id, labelEn: term ? (term.labelEn || term.label) : sp.id };
        });
    }

    // Each sign goes to the people whose words hold it ("son frère a une épilepsie": the brother's). A sign said of
    // nobody in particular goes to the index case when the engine reads it as the patient's ("Elle présente une
    // hypotonie"); a doubt ("?", "possible"), a sign of a relative not placed, or a sign the engine gives a relative in
    // the index case's own words: listed, not written (the clinician decides in the Phénotype HPO window).
    function placeHpo(spans, persons, indexPerson, unhandled, src) {
        var placed = [];
        var listed = function (sp) {
            if (unhandled.some(function (u) { return u.reason === 'hpo' && u.at === sp.start; })) return;
            unhandled.push({ text: src.slice(sp.start, sp.end), reason: 'hpo', at: sp.start });
        };
        persons.forEach(function (p) {
            var list = p.attrs.hpo || [];
            p.attrs.hpo = list.filter(function (sp) {
                placed.push(sp);
                if (sp.uncertain || (p.role === 'index' && sp.isRelative)) { listed(sp); return false; }
                return true;
            });
        });
        spans.forEach(function (sp) {
            if (placed.indexOf(sp) >= 0) return;
            // "Son premier enfant, issu d'une première union, a une fente palatine", not placed: listed already, not the index case's
            if (unhandled.some(function (u) {
                if (!/^(?:relative|orphan)$/.test(u.reason) || !/\b(?:enfants?|fils|filles?|gar[çc]ons?|fr[èe]res?|s(?:œ|oe)urs?|p[èe]re|m[èe]re|oncles?|tantes?|cousine?s?|neveux?|ni[èe]ces?|conjointe?|mari|grand)(?![a-zà-ÿ])/i.test(u.text)) return false;
                var at_ = src.replace(/\s/g, ' ').indexOf(u.text);
                return at_ >= 0 && sp.start >= at_ && sp.end <= at_ + u.text.length;
            })) return;
            if (sp.isRelative || sp.uncertain || sp.elsewhere) { listed(sp); return; }
            var ix = indexPerson();
            (ix.attrs.hpo = ix.attrs.hpo || []).push(sp);
        });
    }

    // ------------------------------------------------------------------ plan

    function planFamilyText(rows, parsed, ctx) {
        ctx = ctx || {};
        var onco = root.gtOnco || (typeof module !== 'undefined' && module.exports && typeof require === 'function' ? require('./oncology.js') : null);
        var L = ctx.L || {}, year = ctx.year || new Date().getFullYear();
        var cancerKeys = ctx.cancerKeys || [];
        var obj = JSON.parse(JSON.stringify(rows || []));
        var unhandled = parsed.unhandled.slice();
        var created = {}, used = {}, touched = [], details = {}, memo = {}, rowOf = {};
        var t = function (key, fallback) { return L[key] != null ? L[key] : fallback; };

        var zero = function (id) { return id == null || id === '' || String(id) === '0'; };
        var byId = function (id) { for (var i = 0; i < obj.length; i++) if (String(obj[i].IndivID) === String(id)) return obj[i]; return null; };
        var famId = obj.length && obj[0].FamID ? obj[0].FamID : '1';
        var index = obj.filter(function (r) { return r.proband === true || r.proband === 'true'; })[0] || obj[0];
        if (!index) return { rows: obj, lines: [], unhandled: unhandled };
        var otherPerson = identityClash(index, parsed);
        // "perte MLH1/PMS2", "MSH2 et MSH6 conservées", "MSI", "BRAF V600E absente": the preview, and the comment
        function tumourWords(facts) {
            var out = [], names = { mlh1: 'MLH1', msh2: 'MSH2', msh6: 'MSH6', pms2: 'PMS2' };
            var group = function (v) {
                var l = facts.filter(function (x) { return names[x.k] && x.v === v; }), keys = Object.keys(names).filter(function (k) { return l.some(function (x) { return x.k === k; }); });
                if (!keys.length) return;
                var list = keys.map(function (k) { return names[k]; }), and_ = list.slice(0, -1).join(', ') + ' ' + t('on_and', 'et') + ' ' + list[list.length - 1];
                var text = v === 'lost' ? String(t('on_lost_short', 'perte {list}')).replace('{list}', list.join('/')) : keys.length === 4 ? t('on_kept_all', 'quatre protéines MMR conservées')
                    : String(keys.length > 1 ? t('on_kept', '{list} conservées') : t('on_kept_one', '{list} conservée')).replace('{list}', keys.length > 1 ? and_ : list[0]);
                out.push({ keys: keys, text: text, src: [].concat.apply([], l.map(function (x) { return x.src; }).filter(function (x, i, all) { return all.map(String).indexOf(String(x)) === i; })) });
            };
            group('lost'); group('kept');
            facts.forEach(function (x) {
                if (names[x.k] || x.k === 'mmr' || out.some(function (o) { return o.keys[0] === x.k && o.v === x.v; })) return;
                var text = x.k === 'msi' ? (/satellit/i.test(x.words) && x.v === (/^(?:instab|.*(?:instab|unstab))/i.test(x.words) ? 'MSI' : 'MSS') ? x.words : x.v)
                    : t('on_' + x.k + '_' + x.v, (x.k === 'braf' ? 'BRAF V600E ' : 'méthylation de MLH1 ') + (x.v === 'P' ? 'présente' : 'absente'));
                out.push({ keys: [x.k], v: x.v, text: text, src: x.src });
            });
            return out;
        }
        function touch(r) { if (touched.indexOf(r) < 0) touched.push(r); }
        // the index case's sex: from the text when the table does not say it; "Monsieur" / "Madame"
        // even against the table (the default family's index is a woman), while no child depends on it
        var parentOfSomeone = obj.some(function (r) { return String(r.FathID) === String(index.IndivID) || String(r.MothID) === String(index.IndivID); });
        if (!parentOfSomeone && parsed.indexSexCivil && (index.Sex === 'M' || index.Sex === 'F') && index.Sex !== parsed.indexSexCivil) {
            index.Sex = parsed.indexSexCivil;
            (details[index.IndivID] = details[index.IndivID] || []).push(t(index.Sex === 'M' ? 'ft_sexM' : 'ft_sexF', index.Sex === 'M' ? 'homme' : 'femme'));
            touch(index);
        } else if (!parentOfSomeone && index.Sex !== 'M' && index.Sex !== 'F' && parsed.indexSex) index.Sex = parsed.indexSex;
        function name(base) {
            var n = obj.filter(function (r) { var x = String(r.Name || ''); return x === base || (x.indexOf(base) === 0 && /^\d+$/.test(x.slice(base.length))); }).length;
            return n ? base + (n + 1) : base;
        }
        function nextId() {
            var max = 0;
            obj.forEach(function (r) { var n = parseInt(r.IndivID, 10); if (!isNaN(n) && n > max) max = n; });
            return String(max + 1);
        }
        function add(base, sex, fath, moth) {
            var r = { FamID: famId, Name: name(base), IndivID: nextId(), FathID: fath ? fath.IndivID : '0', MothID: moth ? moth.IndivID : '0',
                      Sex: sex, Affected: '1', Deceased: '0', Option: '', Age: '', Yob: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '' };
            obj.push(r);
            created[r.IndivID] = true;
            touch(r);
            return r;
        }
        function parents(r, names) {
            var f = zero(r.FathID) ? null : byId(r.FathID), m = zero(r.MothID) ? null : byId(r.MothID);
            if (!f) { f = add(names[0], 'M'); r.FathID = f.IndivID; }
            if (!m) { m = add(names[1], 'F'); r.MothID = m.IndivID; }
            return [f, m];
        }
        function partnerName(pattern, name) { return (/^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(name) ? pattern.replace('de {name}', "d'{name}") : pattern).replace('{name}', function () { return name; }); }      // "Conjoint(e) d'Élise"
        function partnerOf(r, excludeId, base) {
            var key = r.IndivID + '|' + (excludeId || '');
            if (memo[key]) return memo[key];
            for (var i = 0; i < obj.length; i++) {
                var c = obj[i], other = null;
                if (String(c.FathID) === String(r.IndivID)) other = c.MothID;
                else if (String(c.MothID) === String(r.IndivID)) other = c.FathID;
                if (other != null && !zero(other) && String(other) !== String(excludeId || '')) return (memo[key] = byId(other));
            }
            if (r.Sex !== 'M' && r.Sex !== 'F') return null;
            return (memo[key] = add(base, r.Sex === 'M' ? 'F' : 'M'));
        }
        function childOf(p1, p2, base, sex) { return p1.Sex === 'M' ? add(base, sex, p1, p2) : add(base, sex, p2, p1); }
        function existing(test, sex) {
            for (var i = 0; i < obj.length; i++) {
                var r = obj[i];
                if (/^(sans ?enfant|no ?children|infertilit(?:é|e|y))$/i.test(String(r.Option || '').trim())) continue;   // a couple with no children: not a person
                if (!created[r.IndivID] && !used[r.IndivID] && (sex === 'U' || r.Sex === sex) && test(r)) return r;
            }
            return null;
        }
        function bySex(sex, m, f, u) { return sex === 'M' ? m : sex === 'F' ? f : u; }
        var PARENTS = function () { return [t('father', 'Père'), t('mother', 'Mère')]; };
        var GRANDPARENT = /^g[pm][pm]$/;

        var roleRow = {
            index: function () { return index; },
            father: function () { return parents(index, PARENTS())[0]; },
            mother: function () { return parents(index, PARENTS())[1]; },
            gpp: function () { return parents(roleRow.father(), [t('gpp', 'Grand-père pat'), t('gmp', 'Grand-mère pat')])[0]; },
            gmp: function () { return parents(roleRow.father(), [t('gpp', 'Grand-père pat'), t('gmp', 'Grand-mère pat')])[1]; },
            gpm: function () { return parents(roleRow.mother(), [t('gpm', 'Grand-père mat'), t('gmm', 'Grand-mère mat')])[0]; },
            gmm: function () { return parents(roleRow.mother(), [t('gpm', 'Grand-père mat'), t('gmm', 'Grand-mère mat')])[1]; }
        };

        function resolve(p) {
            if (p.id in rowOf) return rowOf[p.id];
            if (p.dropped) return (rowOf[p.id] = null);
            var r = null, s = p.sex || 'U';
            if (roleRow[p.role]) r = roleRow[p.role]();
            else if (p.role === 'sibling') {
                var fm = parents(index, PARENTS());
                if (p.match) r = existing(function (x) { return x !== index && String(x.FathID) === String(fm[0].IndivID) && String(x.MothID) === String(fm[1].IndivID); }, s);
                r = r || add(bySex(s, t('brother', 'Frère'), t('sister', 'Sœur'), t('sibling', 'Frère/sœur')), s, fm[0], fm[1]);
            } else if (p.role === 'half') {
                var parent = roleRow[p.side === 'P' ? 'father' : 'mother'](), other = roleRow[p.side === 'P' ? 'mother' : 'father']();
                if (p.match) r = existing(function (x) {
                    var mine = p.side === 'P' ? x.FathID : x.MothID, theirs = p.side === 'P' ? x.MothID : x.FathID;
                    return String(mine) === String(parent.IndivID) && !zero(theirs) && String(theirs) !== String(other.IndivID);
                }, s);
                if (!r) {
                    var partner = partnerOf(parent, other.IndivID, p.side === 'P' ? t('ft_otherPartnerP', 'Autre conjointe du père') : t('ft_otherPartnerM', 'Autre conjoint de la mère'));
                    var hb = p.side === 'P' ? ['halfBrotherPat', 'halfSisterPat', 'halfSiblingPat'] : ['halfBrotherMat', 'halfSisterMat', 'halfSiblingMat'];
                    r = childOf(parent, partner, bySex(s, t(hb[0], 'Demi-frère'), t(hb[1], 'Demi-sœur'), t(hb[2], 'Demi-frère/sœur')), s);
                }
            } else if (p.role === 'parentSibling') {
                var par = roleRow[p.side === 'P' ? 'father' : 'mother']();
                var gp = p.side === 'P' ? [roleRow.gpp(), roleRow.gmp()] : [roleRow.gpm(), roleRow.gmm()];
                if (p.match) r = existing(function (x) { return x !== par && String(x.FathID) === String(gp[0].IndivID) && String(x.MothID) === String(gp[1].IndivID); }, s);
                var ns = p.side === 'P' ? ['unclePat', 'auntPat', 'parentSiblingPat'] : ['uncleMat', 'auntMat', 'parentSiblingMat'];
                r = r || add(bySex(s, t(ns[0], 'Oncle'), t(ns[1], 'Tante'), t(ns[2], 'Oncle/tante')), s, gp[0], gp[1]);
            } else if (p.role === 'parentOf' || p.role === 'siblingOf' || p.role === 'halfOf') {
                // relatives of any relative: the grandfather's mother, his brothers, the father's half-sister
                var ownP = parsed.persons[p.ownerId], own = ownP ? resolve(ownP) : null;
                if (own) {
                    var gp_ = GRANDPARENT.test(ownP.role) ? (ownP.role.slice(-1) === 'p' ? 'Pat' : 'Mat') : '';
                    var of = function (key, fallback) { return String(t(key, fallback)).replace('{name}', own.Name || own.IndivID); };
                    var pn = gp_ ? [t('ggpa' + gp_, 'Arrière-grand-père ' + gp_.toLowerCase()), t('ggma' + gp_, 'Arrière-grand-mère ' + gp_.toLowerCase())]
                           : ownP.role === 'father' ? [t('gpp', 'Grand-père pat'), t('gmp', 'Grand-mère pat')]
                           : ownP.role === 'mother' ? [t('gpm', 'Grand-père mat'), t('gmm', 'Grand-mère mat')]
                           : [of('ft_fatherOf', 'Père de {name}'), of('ft_motherOf', 'Mère de {name}')];
                    var op = parents(own, pn);
                    if (p.role === 'parentOf') r = op[s === 'M' ? 0 : 1];
                    else if (p.role === 'siblingOf') {
                        if (p.match) r = existing(function (x) { return x !== own && String(x.FathID) === String(op[0].IndivID) && String(x.MothID) === String(op[1].IndivID); }, s);
                        r = r || add(gp_ ? bySex(s, t('greatUncle' + gp_, 'Grand-oncle ' + gp_.toLowerCase()), t('greatAunt' + gp_, 'Grand-tante ' + gp_.toLowerCase()), t('greatUncleAunt' + gp_, 'Grand-oncle/tante ' + gp_.toLowerCase()))
                                         : bySex(s, of('ft_brotherOf', 'Frère de {name}'), of('ft_sisterOf', 'Sœur de {name}'), of('ft_siblingOf', 'Frère/sœur de {name}')), s, op[0], op[1]);
                    } else {
                        var via = op[p.side === 'P' ? 0 : 1], notVia = op[p.side === 'P' ? 1 : 0];
                        var mate2 = partnerOf(via, notVia.IndivID, partnerName(String(t('ft_otherPartnerOf', 'Autre conjoint(e) de {name}')), via.Name || via.IndivID));
                        var hside = ownP.role === 'father' ? 'Pat' : ownP.role === 'mother' ? 'Mat' : '';
                        var hn = hside ? bySex(s, t('halfUncle' + hside, 'Demi-oncle ' + hside.toLowerCase()), t('halfAunt' + hside, 'Demi-tante ' + hside.toLowerCase()), t('halfUncleAunt' + hside, 'Demi-oncle/tante ' + hside.toLowerCase()))
                                       : bySex(s, of('ft_halfBrotherOf', 'Demi-frère de {name}'), of('ft_halfSisterOf', 'Demi-sœur de {name}'), of('ft_halfSiblingOf', 'Demi-frère/sœur de {name}'));
                        if (mate2) r = childOf(via, mate2, hn, s);
                    }
                }
            } else if (p.role === 'partnerChild') {
                var pt = partnerOf(index, null, t('ft_partner', 'Conjoint(e)'));
                var ex = pt && partnerOf(pt, index.IndivID, partnerName(String(t('ft_otherPartnerOf', 'Autre conjoint(e) de {name}')), pt.Name || pt.IndivID));
                if (ex) r = childOf(pt, ex, String(bySex(s, t('ft_sonOf', 'Fils de {name}'), t('ft_daughterOf', 'Fille de {name}'), t('ft_childOf', 'Enfant de {name}'))).replace('{name}', pt.Name || pt.IndivID), s);
            } else if (p.role === 'partner') {
                // "Père des enfants né en 1986": the other parent of the children already in the tree
                var other_ = null;
                obj.forEach(function (x) { if (other_) return; var o = String(x.FathID) === String(index.IndivID) ? x.MothID : String(x.MothID) === String(index.IndivID) ? x.FathID : null; if (o != null && !zero(o)) other_ = byId(o); });
                if (other_ && (other_.Sex === s || p.late)) r = other_;
                else if (hasAttributes(p.attrs) && !p.late) unhandled.push({ text: p.label, reason: 'relative' });
            } else if (p.role === 'child' || p.role === 'childOf') {
                var ownerP = p.role === 'childOf' ? parsed.persons[p.ownerId] : null;
                var owner = ownerP ? resolve(ownerP) : index;
                if (owner) {
                    if (p.match) r = existing(function (x) { return String(x.FathID) === String(owner.IndivID) || String(x.MothID) === String(owner.IndivID); }, s);
                    if (!r) {
                        var mate = partnerOf(owner, null, owner === index ? t('ft_partner', 'Conjoint(e)') : partnerName(String(t('ft_partnerOf', 'Conjoint(e) de {name}')), owner.Name || owner.IndivID));
                        if (mate) {
                            var ownerRole = ownerP ? ownerP.role : 'index', cn;
                            if (ownerRole === 'index') cn = bySex(s, t('son', 'Fils'), t('daughter', 'Fille'), t('child', 'Enfant'));
                            else if (ownerRole === 'sibling' || ownerRole === 'half') cn = bySex(s, t('nephew', 'Neveu'), t('niece', 'Nièce'), t('nephewNiece', 'Neveu/nièce'));
                            else if (ownerRole === 'child' || ownerRole === 'childOf') cn = bySex(s, t('grandson', 'Petit-fils'), t('granddaughter', 'Petite-fille'), t('grandchild', 'Petit-enfant'));
                            else if (ownerRole === 'parentSibling' || (ownerRole === 'halfOf' && /^(father|mother)$/.test((parsed.persons[ownerP.ownerId] || {}).role))) cn = bySex(s, t('cousinM', 'Cousin'), t('cousinF', 'Cousine'), t('cousinU', 'Cousin(e)'));
                            // "un qui a eu une fille" (a great-uncle): "Fille de Grand-oncle mat"
                            else cn = String(bySex(s, t('ft_sonOf', 'Fils de {name}'), t('ft_daughterOf', 'Fille de {name}'), t('ft_childOf', 'Enfant de {name}'))).replace('{name}', owner.Name || owner.IndivID);
                            r = childOf(owner, mate, cn, s);
                        } else unhandled.push({ text: owner.Name || ('Id. ' + owner.IndivID), reason: 'sex' });
                    }
                }
            }
            if (r && !created[r.IndivID]) used[r.IndivID] = true;
            rowOf[p.id] = r;
            return r;
        }

        function cancerKey(id) {
            var keys = CANCER_KEYS[id];
            for (var i = 0; i < keys.length; i++) if (cancerKeys.indexOf(keys[i]) >= 0) return keys[i];
            return keys[0];
        }
        function show(value) { return String(value).replace(/_/g, ' '); }
        // text: what the preview says; places: where it was read (none for what is worked out)
        var sources = {}, src = parsed.src || '';
        function note(r, text, places) {
            (details[r.IndivID] = details[r.IndivID] || []).push(text);
            var at = (places || []).slice().sort(function (x, y) { return x[0] - y[0]; }), out = [];
            at.forEach(function (q) { var last = out[out.length - 1]; if (last && q[0] <= last[1] + 1) last[1] = Math.max(last[1], q[1]); else out.push([q[0], q[1]]); });
            (sources[r.IndivID] = sources[r.IndivID] || [])[details[r.IndivID].length - 1] = out;
            touch(r);
        }
        function placeOfName(name, near) {
            var at = findWords(src, name, near), longest = String(name || '').split(/\s+/).sort(function (x, y) { return y.length - x.length; })[0];
            at = at || findWords(src, longest, near);                                  // "BESNIER ép. MARTY Louise"
            return at ? [at] : [];
        }
        function ageText(n) { return String(t('ft_age', '{n} ans')).replace('{n}', n); }
        // "décédé à 7 mois d'une amyotrophie spinale": the months, as written
        function agedAtDeath(a) { return a.deathMonths || ageText(a.deathAge); }

        // "21/11/1960", "21 novembre 1960", "03/14/1975": the first date with this day and this year
        function placeOfDate(date, year_) {
            var day = parseInt(String(date).slice(0, 2), 10), month = parseInt(String(date).slice(3, 5), 10);
            var re = new RegExp('(?<!\\d)(?:0?' + day + '(?:er|st|nd|rd|th)?[\\s./-]+[A-Za-zÀ-ÿ0-9]+|0?' + month + '[\\s./-]+0?' + day + ')[\\s.,/-]+' + year_ + '(?!\\d)'), m = re.exec(src);
            return m ? [[m.index, m.index + m[0].length]] : [];
        }

        // "Madame DUPONT Marie, née le 21/11/1960": Nom Prénom, date and year of birth, age today
        var ident = parsed.identity, today = ctx.today || new Date(), born = false;
        if (ident && ident.civilName && !index.civil_name) { index.civil_name = ident.civilName; note(index, ident.civilName, placeOfName(ident.civilName)); }
        // the same text applied twice (D4): "(34 ans)", the age at the consultation, does not replace the age today
        if (ident && ident.dbirth && index.dbirth === ident.dbirth && index.Age) born = true;
        if (ident && ident.dbirth && !index.dbirth) {
            index.dbirth = ident.dbirth;
            index.Yob = String(ident.yob);
            var age = today.getFullYear() - ident.yob;
            if (today.getMonth() + 1 < ident.month || (today.getMonth() + 1 === ident.month && today.getDate() < ident.day)) age--;
            index.Age = String(age);
            born = true;
            note(index, String(t('ft_born', 'né(e) le {date}')).replace('{date}', ident.dbirth) + ' (' + ageText(age) + ')', placeOfDate(ident.dbirth, ident.yob));
        }

        parsed.persons.filter(function (p) { return p.role !== 'partner'; }).forEach(resolve);
        parsed.persons.filter(function (p) { return !p.late; }).forEach(resolve);
        parsed.persons.forEach(describe);
        function describe(p) {
            var r = rowOf[p.id], a = p.attrs, from = a.src || {};
            if (!r) return;
            var hasBreast = [1, 2, 3].some(function (i) { return /^(cancer_sein|breast_cancer)$/.test(r['Disease' + i] || ''); });
            // diseases already in the table: the same text applied twice adds nothing
            var before = [1, 2, 3].filter(function (i) { return r['Disease' + i]; }).map(function (i) { return { value: r['Disease' + i], age: String(r['Age' + i] == null ? '' : r['Age' + i]) }; });
            // year of birth, to turn "en 2022" into an age
            var yob = parseInt(r.Yob, 10);
            if (isNaN(yob) && a.yob != null) yob = a.yob;
            if (isNaN(yob) && a.age != null && !a.deceased) yob = year - a.age;
            // "née en 1950 … décédée en 2015": 65 ans
            if (a.deceased && a.deathAge == null && a.deathYear != null && !isNaN(yob) && a.deathYear > yob) a.deathAge = a.deathYear - yob;
            // "en 2010": 2010 - the year of birth; "le 03/06/2022", with the date of birth too: the exact age
            var bm = r === index && ident && ident.month ? ident.month : a.bmonth, bd = r === index && ident && ident.day ? ident.day : a.bday;
            var yearAge = function (d) {
                if (!d.year || isNaN(yob) || d.year <= yob) return '';
                var then_ = d.year - yob - (d.month && bm && (d.month < bm || (d.month === bm && d.day && bd && d.day < bd)) ? 1 : 0);
                // "cancer en 2026", the birthday of 2026 still to come: not older than today
                if (d.year === today.getFullYear() && bm && (today.getMonth() + 1 < bm || (today.getMonth() + 1 === bm && bd && today.getDate() < bd))) then_ = Math.min(then_, d.year - yob - 1);
                return String(then_);
            };
            var tumoursOf = [];
            a.diseases.forEach(function (d) {
                if (d.recent && d.age == null && !d.year && !a.deceased) { d.age = a.age != null ? a.age : (r.Age ? r.Age : null); if (d.src && a.age != null) d.src = d.src.concat(from.age || []); }   // "just diagnosed": today's age (D30)
                if (d.ago && d.age == null && !a.deceased && String(r.Deceased) !== '1') {
                    var now_ = a.age != null ? +a.age : a.yob != null ? year - a.yob : parseInt(r.Age, 10);
                    if (now_ - d.ago > 0) d.age = now_ - d.ago;
                }
                if (d.facts) tumoursOf.push(d);
                if (d.cause && d.age == null && a.deathAge != null) { d.age = a.deathAge; if (d.src) d.src = d.src.concat(from.deathAge || from.deathYear || []); }   // "né en 1948, décédé en 2010 d'un cancer" (D1)
                var read = d.src || [], dAge = d.age != null ? String(d.age) : yearAge(d);
                // the same text applied twice: a disease already there with the same age is not added again (D4)
                if (d.cancer === 'breast' || d.cancer === 'breast2') {
                    for (var b = 0; b < before.length; b++) {
                        if (/^(cancer_sein2?|breast_cancer2?)$/.test(before[b].value) && (before[b].age === dAge || before[b].age === '' || dAge === '')) { before.splice(b, 1); return; }
                    }
                }
                var id = d.cancer === 'breast' && hasBreast ? 'breast2' : d.cancer;
                if (id === 'breast') hasBreast = true;
                var value = id ? cancerKey(id) : d.label;
                var age = d.age != null ? String(d.age) : yearAge(d);
                // D16: a third breast cancer (the table has two): in the comment, "cancer sein (60 ans)"
                if (id === 'breast2' && [1, 2, 3].some(function (i) { return r['Disease' + i] === value; })) {
                    var third = show(cancerKey('breast')) + (age ? ' (' + ageText(age) + ')' : '');
                    if (String(r.comment || '').split(/\s*,\s*/).indexOf(third) < 0) { r.comment = (r.comment ? r.comment + ', ' : '') + third; note(r, third, read); }
                    return;
                }
                // "décédé d'un cancer du côlon": the cause, for the clinical history (storyDeathCause, js/main.js)
                if (d.cause && !d.beforeDeath && a.deceased) r.death_cause = value;
                var label = (id ? show(value) : d.label) + (age ? ' (' + (d.cause && a.deathMonths ? a.deathMonths : ageText(age)) + ')' : '');
                for (var i = 0; i < before.length; i++) {
                    if (before[i].value === value && (before[i].age === age || before[i].age === '' || age === '')) { before.splice(i, 1); return; }
                }
                for (var j = 1; j <= 3; j++) {
                    if (!r['Disease' + j]) {
                        r['Disease' + j] = value; r['Age' + j] = age; note(r, label, read);
                        // the year as it is written, for the clinical history: age + year of birth can be one year less
                        var times = [1, 2, 3].filter(function (x) { return r['Disease' + x] === value; }).length;
                        if (d.year && age !== '' && times === 1) r[value + '_diagnosis_year'] = String(d.year);
                        else if (times > 1) {        // two melanomas: two years, or none
                            var yearsSaid = String(r[value + '_diagnosis_year'] || '').split(', ').filter(Boolean);
                            if (d.year && age !== '' && yearsSaid.length === times - 1) r[value + '_diagnosis_year'] = yearsSaid.concat(String(d.year)).join(', ');
                            else delete r[value + '_diagnosis_year'];
                        }
                        return;
                    }
                }
                var fourth = d.label + (age ? ' (' + ageText(age) + ')' : '');
                if (String(r.comment || '').split(/\s*,\s*/).indexOf(fourth) >= 0) return;          // the same text twice (D4)
                r.comment = (r.comment ? r.comment + ', ' : '') + fourth;
                note(r, label, read);
            });
            if (a.civil && !r.civil_name) { r.civil_name = a.civil; note(r, a.civil, placeOfName(a.civil, p.at && p.at.length ? p.at[0][0] : null)); }
            // HPO signs (parseFamilyText with the phenotype engine): in the person's phenotype, as the Phénotype HPO window
            // records them, and always visible in the table:
            //  - a sign present goes into the first free column Pathologie 1..3, pinned (on the drawing, and the window keeps
            //    it there); one the text has written already as a disease ("épilepsie") is pinned where it is;
            //  - when the three columns are taken (cancers first): in the comment, "Scoliose (HPO)" (drawn under the symbol);
            //  - an excluded sign ("Pas de microcéphalie"): in the record and the preview only, not drawn.
            var flat = function (x) { return normalise(String(x || '')).text.replace(/[^a-z0-9]+/g, ' ').trim(); };
            var shownDiseases = [1, 2, 3].map(function (i) { return flat(r['Disease' + i]); }).filter(Boolean);
            var english = ctx.lang === 'en' || ctx.lang === 'eng';
            (a.hpo || []).forEach(function (sp) {
                var ph = r.phenotype && typeof r.phenotype === 'object' ? r.phenotype : { diseases: [], hpo: [] };
                ph.diseases = Array.isArray(ph.diseases) ? ph.diseases : [];
                ph.hpo = Array.isArray(ph.hpo) ? ph.hpo : [];
                var known = ph.hpo.filter(function (h) { return h.id === sp.id; })[0];
                if (known && known.status === sp.status) return;   // the same text applied twice
                var shown = english ? sp.labelEn : sp.label, present = sp.status === 'present', pin = false;
                // "mild cleft palate" in a column: "Cleft palate" is not written once more
                var holds = function (x) { var w = flat(sp.text); return w && x !== w && (' ' + x + ' ').indexOf(' ' + w + ' ') >= 0; }, covered = present && shownDiseases.some(holds);
                if (present && [sp.text, sp.label, sp.labelEn].some(function (x) { return shownDiseases.indexOf(flat(x)) >= 0; })) pin = true;
                else if (present && !covered) {
                    for (var j = 1; j <= 3 && !pin; j++) {
                        if (!r['Disease' + j]) { r['Disease' + j] = shown; r['Age' + j] = ''; shownDiseases.push(flat(shown)); pin = true; }
                    }
                }
                if (known) { known.status = sp.status; known.pin = pin; }
                else ph.hpo.push({ id: sp.id, label: sp.label, labelEn: sp.labelEn, status: sp.status, pin: pin });
                // "surdité bilatérale", read "Hypoacousie": one thing, told once in the clinical history (js/phenotype-letter.js)
                if (covered) ph.hpo.filter(function (h) { return h.id === sp.id; })[0].told = [1, 2, 3].map(function (i) { return r['Disease' + i]; }).filter(function (x) { return holds(flat(x)); })[0];
                r.phenotype = ph;
                var said = String(t(present ? 'ft_hpo' : 'ft_hpoNot', present ? '{label} (HPO)' : 'pas de {label} (HPO)')).replace('{label}', function () { return shown; });
                var had = String(r.comment || '').split(/\s*,\s*/).indexOf(said) >= 0 || (said.indexOf(',') >= 0 && String(r.comment || '').indexOf(said) >= 0);   // "Petit nez court, triangulaire (HPO)"
                if (present && !pin && !had && !covered) r.comment = (r.comment ? r.comment + ', ' : '') + said;
                note(r, said, [[sp.start, sp.end]]);
            });
            // "BRCA2+": in the comment (the table has no column for it; the CanRisk test type is not said);
            // "AVP", "sigmoïdectomie pour inflammation (53)": there too
            (a.genes || []).concat(a.notes || []).forEach(function (g) {
                // an operation: in the Chirurgies tab (js/oncology.js), once
                var o = onco && a.ops && a.ops[g];
                if (o) {
                    var written = { type: o.type, side: o.side, age: o.age || yearAge(o) || (o.year ? String(o.year) : ''), aim: o.aim, note: o.note };
                    Object.keys(written).forEach(function (k) { if (!written[k]) delete written[k]; });
                    if (onco.addSurgery(r, written)) note(r, g, from['=' + g]);
                    return;
                }
                var has = String(r.comment || '').split(/\s*,\s*/).indexOf(g) >= 0 || (g.indexOf(',') >= 0 && String(r.comment || '').indexOf(g) >= 0);
                if (!has) r.comment = (r.comment ? r.comment + ', ' : '') + g;
                if (!has) note(r, g, from['=' + g] || from.carrier);
            });
            // the tumour of each cancer (js/oncology.js); of a person with several cancers, when which one is not said: in the comment
            var ofRow = onco ? onco.cancers(r) : [];
            tumoursOf.concat(a.facts ? [{ facts: a.facts }] : []).forEach(function (d) {
                var age = d.age != null ? String(d.age) : d.year ? yearAge(d) : '', key = d.cancer ? cancerKey(d.cancer) : d.label;
                var mine = d.label ? ofRow.filter(function (c) { return c.disease === key || (d.cancer === 'breast' && c.disease === cancerKey('breast2')); }) : ofRow;
                if (d.label && age) mine = mine.filter(function (c) { return c.age === age; });
                // "MSS" and "MSI" of one tumour: two of them, or a doubt
                var against = d.facts.some(function (x) { return d.facts.some(function (y) { return y.k === x.k && y.v !== x.v; }); });
                var told = tumourWords(d.facts);
                if (mine.length !== 1 || against) {
                    told.forEach(function (w) { if (String(r.comment || '').split(/\s*,\s*/).indexOf(w.text) < 0 && String(r.comment || '').indexOf(w.text) < 0) { r.comment = (r.comment ? r.comment + ', ' : '') + w.text; note(r, w.text, w.src); } });
                    return;
                }
                var set = onco.addTumour(r, mine[0], d.facts.filter(function (x) { return x.k !== 'mmr'; }));
                told.forEach(function (w) { if (w.keys.some(function (k) { return set.indexOf(k) >= 0; })) note(r, w.text, w.src); });
            });
            // "dMMR" and no protein named: there is no box for it, in the comment; with its cancer when the person has several
            tumoursOf.concat(a.facts ? [{ facts: a.facts }] : []).forEach(function (d) {
                var x = d.facts.filter(function (x) { return x.k === 'mmr'; })[0];
                if (!x || onco.tumours(r).some(function (t) { return ['mlh1', 'msh2', 'msh6', 'pms2'].some(function (k) { return t[k] === 'lost'; }); })) return;
                var text = 'dMMR' + (d.label && ofRow.length > 1 ? ' (' + (d.cancer ? show(cancerKey(d.cancer)) : d.label) + ')' : '');
                if (String(r.comment || '').split(/\s*,\s*/).indexOf(text) >= 0) return;
                r.comment = (r.comment ? r.comment + ', ' : '') + text;
                note(r, text, x.src);
            });
            if (a.polyps && String(r.polyps_note || '').indexOf(a.polyps) < 0) { r.polyps_note = (r.polyps_note ? r.polyps_note + ' ; ' : '') + a.polyps; note(r, a.polyps, from.polyps); }
            if (a.onlyChild && !r.only_child) { r.only_child = true; note(r, t('ft_only', 'enfant unique'), from.onlyChild); }
            // "triple négatif", "RH+ HER2-": the receptors of the breast cancer (keys of the CanRisk file). RH alone, without a
            // breast cancer, is a blood group
            if (a.receptors && (a.diseases || []).some(function (d) { return /^breast/.test(d.cancer || ''); })) {
                var newRec = ['er', 'pr', 'her2'].filter(function (k) { return a.receptors[k] && r[k + '_bc_pathology'] !== a.receptors[k]; });
                newRec.forEach(function (k) { r[k + '_bc_pathology'] = a.receptors[k]; });
                if (newRec.length) note(r, newRec.map(function (k) { return t('ft_rec_' + k, { er: 'RO', pr: 'RP', her2: 'HER2' }[k]) + (a.receptors[k] === 'P' ? '+' : '-'); }).join(' '), from.receptors);
            }
            // "né le 14/03/1960": date of birth, year of birth and age today
            var dated = false;
            if (a.dbirth && !(born && r === index) && !r.dbirth) {
                r.dbirth = a.dbirth;
                r.Yob = String(a.yob);
                dated = true;
                var bornNote = String(t('ft_born', 'né(e) le {date}')).replace('{date}', a.dbirth);
                if (a.age == null && !a.deceased && !r.Age) {
                    var exact = today.getFullYear() - a.yob;
                    if (today.getMonth() + 1 < a.bmonth || (today.getMonth() + 1 === a.bmonth && today.getDate() < a.bday)) exact--;
                    r.Age = String(exact);
                    bornNote += ' (' + ageText(exact) + ')';
                }
                note(r, bornNote, placeOfDate(a.dbirth, a.yob));
            }
            // "né en 1972"; "décédée en 1950, vers 40 ans": born about 1910
            var byear = a.yob != null ? a.yob : (a.deathYear != null && a.deathAge != null ? a.deathYear - a.deathAge : null);
            if (!dated && byear != null && !(born && r === index) && !r.Yob) {
                r.Yob = String(byear);
                if (a.yob != null) note(r, String(t('ft_bornIn', 'né(e) en {year}')).replace('{year}', byear), from.yob);
            }
            var already = a.deceased && String(r.Deceased) === '1' && (a.deathAge == null || String(r.Age) === String(a.deathAge));
            if (already) { /* the same text applied twice: nothing to say */ }
            else if (a.deceased) {
                r.Deceased = '1';
                if (a.deathAge != null) r.Age = String(a.deathAge);
                if (a.deathMonths) r.comment = (r.comment ? r.comment + ', ' : '') + String(a.deathWhen ? t('ft_deathWhen', 'décès {when}') : t('ft_deathAt', 'décès à {age}')).replace(/\{(?:age|when)\}/, function () { return a.deathMonths; });
                note(r, t('ft_deceased', 'décédé(e)') + (a.deathAge != null ? ' (' + agedAtDeath(a) + ')' : '') + (a.deathYear != null ? ' ' + String(t('ft_inYear', 'en {year}')).replace('{year}', a.deathYear) : ''), (from.deceased || []).concat(a.deathAge != null && from.deathAge || [], a.deathYear != null && from.deathYear || []));
            } else if (a.age != null && !(born && r === index) && String(r.Age) === String(a.age) && String(r.Deceased) !== '1') {
                /* the same age already in the table: nothing to say */
            } else if (a.age != null && !(born && r === index)) {   // the date of birth gives the age
                r.Age = String(a.age);
                // "né en 1986" in the table, "40 ans" in the letter, before the birthday: the year stays
                if (!r.Yob || (a.yob == null && year - Number(r.Yob) - a.age !== 1)) { r.Yob = String(year - a.age); r.yob_from_age = r.Yob; if (typeof diagnosisAgesAgain === 'function') Object.assign(r, diagnosisAgesAgain(r)); }
                note(r, a.ageMonths != null ? (a.ageMonths ? String(t('ft_months', '{n} mois')).replace('{n}', a.ageMonths) : t('ft_newborn', "moins d'un mois")) : ageText(a.age), from.age || []);
            } else if (a.yob != null && !(born && r === index) && !r.Age) {
                r.Age = String(year - a.yob);
                if (r.Age > 0) r.age_approx = r.Age;              // "né en 1970": 57, or 56 before the birthday
            }
        }

        // D8: "elle a fait deux fausses couches": FCS rows, as the tool's miscarriage button (child, "FCS", sex unknown)
        // D10: "une interruption médicale de grossesse (IMG) … (fœtus masculin)": IMG rows, option IMG
        // A couple ("le couple a eu…", "les parents…"): the rows once, children of both.
        // D11: "une MFIU à 26 SA (fœtus féminin)": MFIU rows, option MFIU (drawn as Bennett's stillbirth), the term in the comment
        // D12: "enceinte de 14 SA": a Grossesse row, option Grossesse, the term in the comment
        var f_at = {};                                    // where each loss or pregnancy is said
        [['miscarriages', 'miscarriage', 'FCS'], ['terminations', 'termination', 'IMG'], ['stillbirths', 'stillbirth', 'MFIU'], ['pregnancies', 'pregnancy', 'Grossesse']].forEach(function (kind) {
            parsed.persons.forEach(function (p) {
                var r = rowOf[p.id], v = p.attrs[kind[0]], n = Array.isArray(v) ? v.length : v || 0;
                if (!r || !n) return;
                var opt = String(t(kind[1], kind[2])), named = kind[0] === 'stillbirths' || kind[0] === 'pregnancies' ? opt : kind[2];
                var already = obj.filter(function (x) { return (String(x.FathID) === String(r.IndivID) || String(x.MothID) === String(r.IndivID)) && String(x.Option || '') === opt; }).length;
                var mate = n > already ? partnerOf(r, null, r === index ? t('ft_partner', 'Conjoint(e)') : partnerName(String(t('ft_partnerOf', 'Conjoint(e) de {name}')), r.Name || r.IndivID)) : null;
                // "New partner for this pregnancy": not the father of the children before
                if (kind[0] === 'pregnancies' && parsed.newPartner && r === index && mate && obj.some(function (x) { return x.Option !== opt && (String(x.FathID) === String(mate.IndivID) || String(x.MothID) === String(mate.IndivID)); }))
                    mate = partnerOf(r, mate.IndivID, partnerName(String(t('ft_otherPartnerOf', 'Autre conjoint(e) de {name}')), r.Name || r.IndivID));
                var from = p.attrs.src || {};
                for (var i = already; i < n && mate; i++) {
                    var lossAt = (Array.isArray(v) && v[i] && v[i].src) || from[kind[0]] || [];
                    var it = Array.isArray(v) ? v[i] : 'U', sex = it && typeof it === 'object' ? it.sex : it;
                    var f = childOf(r, mate, named, sex);
                    f.Name = named + (i ? i + 1 : '');
                    f.Option = opt;
                    if (it && typeof it === 'object' && it.term != null) {
                        f.comment = it.term + ' ' + t('stillbirth_term', 'SA');
                        note(f, f.comment, lossAt);
                    }
                    if (it && it.reason) { f.comment = (f.comment ? f.comment + ', ' : '') + it.reason; note(f, it.reason, lossAt); }      // D33: the reason of a termination
                    if (it && it.fetusSex) {                  // a square or a circle with a "P" (Bennett 2022, figure 4); how it is known stays to be typed
                        f.Sex = it.fetusSex;
                        var fs1 = t(it.fetusSex === 'M' ? 'ft_fetusM' : 'ft_fetusF', it.fetusSex === 'M' ? 'fœtus masculin' : 'fœtus féminin');
                        f.comment = (f.comment ? f.comment + ', ' : '') + fs1; note(f, fs1, lossAt);
                    }
                    if (it && it.diseases) it.diseases.slice(0, 3).forEach(function (x, q) { f['Disease' + (q + 1)] = x; f['Age' + (q + 1)] = ''; note(f, x, placeOfName(x)); });
                    f_at[f.IndivID] = lossAt;
                }
            });
        });
        // the partner's age and diseases, once the children and the pregnancies have put him in the tree; without them, listed
        parsed.persons.filter(function (p) { return p.late; }).forEach(function (p) {
            if (!resolve(p)) return;
            describe(p);
            unhandled = unhandled.filter(function (u) { return u.partner !== p.id; });
        });
        // "son frère est mort-né": the option MFIU on his row
        parsed.persons.forEach(function (p) {
            var r = rowOf[p.id], dead = p.attrs.bornDead;
            if (!r || !dead || r === index || r.Option) return;
            r.Option = t('stillbirth', 'MFIU'); r.Deceased = '1';
            var said = r.Option + (dead.term ? ' (' + dead.term + ' ' + t('stillbirth_term', 'SA') + ')' : '');
            if (dead.term) r.comment = (r.comment ? r.comment + ', ' : '') + dead.term + ' ' + t('stillbirth_term', 'SA');
            note(r, said, (p.attrs.src || {}).bornDead);
        });
        // "son frère a été adopté": the Option column
        parsed.persons.forEach(function (p) {
            var r = rowOf[p.id];
            if (!r || !p.attrs.adopted || r.Option) return;
            r.Option = t('adopted_in', 'Adopté');
            note(r, t('ft_adopted', 'adopté(e)'), (p.attrs.src || {}).adopted);
        });
        // twins: the Option column ("JumMZ", "JumDZ", "Jum?" when the zygosity is not said); identical twins have the same sex
        var twinRows = {}, twinAt = {};
        parsed.persons.forEach(function (p) {
            var r = rowOf[p.id];
            if (!r || !p.twin) return;
            (twinRows[p.twin.id] = twinRows[p.twin.id] || { zyg: p.twin.zyg, rows: [] });
            if (twinRows[p.twin.id].rows.indexOf(r) < 0) { twinRows[p.twin.id].rows.push(r); twinAt[r.IndivID] = p.at; }
        });
        Object.keys(twinRows).forEach(function (k) {
            var g = twinRows[k];
            if (g.rows.length < 2) return;
            var sexes = g.rows.map(function (r) { return r.Sex; }).filter(function (x) { return x === 'M' || x === 'F'; });
            var zyg = sexes.every(function (x) { return x === sexes[0]; }) ? g.zyg : 'DZ';   // a boy and a girl: dizygotic, said or not
            if (g.zyg === 'MZ' && zyg !== 'MZ') g.rows.forEach(function (r) { if (r !== index) unhandled.push({ text: (r.Name || 'Id. ' + r.IndivID) + ' : ' + t('ft_mztwin', 'jumeau/jumelle monozygote'), reason: 'sex' }); });
            if (zyg === 'MZ' && sexes.length) g.rows.forEach(function (r) { if (r.Sex !== 'M' && r.Sex !== 'F') r.Sex = sexes[0]; });
            var label = zyg === 'MZ' ? t('mztwin', 'JumMZ') : zyg === 'DZ' ? t('dztwin', 'JumDZ') : t('utwin', 'Jum?'),
                words = zyg === 'MZ' ? t('ft_mztwin', 'jumeau/jumelle monozygote') : zyg === 'DZ' ? t('ft_dztwin', 'jumeau/jumelle dizygote') : t('ft_utwin', 'jumeau/jumelle de zygotie inconnue');
            g.rows.forEach(function (r) {
                if (r.Option) return;
                r.Option = label;
                note(r, String(words), twinAt[r.IndivID]);
            });
        });

        var lines = touched.map(function (r) {
            var said = f_at[r.IndivID] || [], n = (details[r.IndivID] || []).length, from = sources[r.IndivID] || [];
            parsed.persons.forEach(function (p) { if (rowOf[p.id] === r) said = said.concat(p.at || []); });
            for (var i = 0; i < n; i++) from[i] = from[i] || [];
            // (not a pregnancy or a loss: "elle a fait 2 fausses couches")
            var ofIndex = r !== index && !(r.Option && ['miscarriage', 'termination', 'stillbirth', 'ectopic', 'pregnancy'].some(function (k) { return r.Option === t(k, ''); })) && [r.FathID, r.MothID].some(function (x) { return x && String(x) === String(index.IndivID); });
            return { name: r.Name || ('Id. ' + r.IndivID), isNew: !!created[r.IndivID], details: details[r.IndivID] || [], sources: from, at: said, childOfIndex: ofIndex };
        });
        // the passages not added, found again in the text (a line break there is a space here)
        unhandled = unhandled.map(function (u) {
            var words = String(u.text || '').trim().split(/\s+/).map(function (w) { return w.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }).join('\\s+');
            var re = words && new RegExp(words, 'g'), m = null;
            if (re && u.reason === 'hpo') re.lastIndex = u.at || 0;
            if (re) m = re.exec(src);
            var out = {};
            for (var k in u) out[k] = u[k];
            out.places = m ? [[m.index, m.index + m[0].length]] : [];
            return out;
        });
        // said healthy, and nothing entered that says otherwise: kept in the record (D105), named together under the preview
        var healthy = [];
        parsed.persons.forEach(function (p) {
            var r = rowOf[p.id], key = p.attrs.well === 'disease' ? 'no_disease' : 'no_cancer';
            if (!r || !p.attrs.well || p.attrs.diseases.length || r.Option && r.Option !== t('only_child', '') && /^(?:FCS|IMG|MFIU|GEU|miscarriage|termination|stillbirth|ectopic)$/i.test(r.Option)) return;
            if ([1, 2, 3].some(function (i) { return r['Disease' + i]; }) || ((r.phenotype || {}).hpo || []).some(function (h) { return h.status === 'present'; }) || r.no_disease || r[key]) return;
            r[key] = true;
            healthy.push({ name: r.Name || ('Id. ' + r.IndivID), kind: key });
        });
        return { rows: obj, lines: lines, unhandled: unhandled, english: !!parsed.english, healthy: healthy, otherPerson: otherPerson };
    }

    // The letter is about someone else than the consultand of the tree: another date of birth, or another name when one of the
    // two dates is missing. With the same date of birth, another name is a marriage. {text, tree}: what each one says, or null.
    function identityClash(index, parsed) {
        var id = parsed.identity || {}, mine = index.civil_name || [index.last_name, index.first_name].filter(Boolean).join(' ');
        var words = function (n) { return String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z]+/).filter(function (w) { return w.length > 1 && !/^(?:ep|epouse|nee|de|du|la|le)$/.test(w); }); };
        var within = function (a, b) { return a.every(function (w) { return b.indexOf(w) >= 0; }); };
        var a = words(id.civilName), b = words(mine), dates = id.dbirth && index.dbirth;
        var sex = parsed.indexSexCivil && mine && (index.Sex === 'M' || index.Sex === 'F') && index.Sex !== parsed.indexSexCivil;
        if (!(dates ? id.dbirth !== index.dbirth : a.length && b.length && !within(a, b) && !within(b, a)) && !sex) return null;
        return { text: [id.civilName, id.dbirth].filter(Boolean).join(', '), tree: [mine, index.dbirth].filter(Boolean).join(', '), sex: !!sex };
    }

    // A disease cell or field holding only the name of a cancer of the list: "Cancer du sein", "K sein", "cancer ovaire",
    // "Breast cancer" -> its id ("breast"). null for anything more ("cancer du sein droit"): kept as written.
    var CANCER_NAMES = {
        breast: 'seins?|mammaire', ovary: 'ovaires?|ovarien', prostate: 'prostate|prostatique', pancreas: 'pancreas|pancreatique',
        colon: 'colon|colique', stomach: 'estomac|gastrique', lung: 'poumons?|pulmonaire|bronchique', uterus: 'uterus|uterin', kidney: 'reins?|renal',
        liver: 'foie|hepatique', orl: 'orl'
    }, CANCER_NAMES_EN = {
        breast: 'breast', ovary: 'ovarian|ovary', prostate: 'prostate', pancreas: 'pancreatic|pancreas', colon: 'colon', stomach: 'stomach|gastric',
        lung: 'lung', uterus: 'uterus|uterine', kidney: 'kidney|renal', liver: 'liver'
    };
    function cancerIdOf(text) {
        var t = cancerWords(text), id;
        for (id in CANCER_NAMES)
            if (new RegExp('^(?:cancers?|k|ca\\.?|neo|neoplasie)\\s+(?:(?:du|de la|de l\\s*|de|des|d\\s*)\\s*)?(?:' + CANCER_NAMES[id] + ')$').test(t)) return id;
        for (id in CANCER_NAMES_EN)
            if (new RegExp('^(?:' + CANCER_NAMES_EN[id] + ')\\s+(?:cancer|ca)$|^cancer of the (?:' + CANCER_NAMES_EN[id] + ')$').test(t)) return id;
        return null;
    }
    // The cancer used by CanRisk that a disease written in words seems to be ("cancer sein droit", "carcinome mammaire"),
    // for a warning only. null for a metastasis, a surgery, another organ.
    function canriskCancerIn(text) {
        var t = cancerWords(text), alone = cancerIdOf('cancer ' + t);      // "sein" alone in a column of diseases
        if (alone) return /^(?:breast|ovary|prostate|pancreas)$/.test(alone) ? alone : null;
        if (!/\b(?:cancers?|k|ca|neo|neoplasies?|carcinomes?|adenocarcinomes?|adk|tumeurs? malignes?|carcinomas?|adenocarcinomas?|cci[st]?)\b/.test(t) || /\b(?:metasta\w*|meta|pas de|sans|no)\b/.test(t)) return null;
        for (var i = 0; i < ORGANS.length; i++)
            if (ORGANS[i].re.test(t)) return /^(?:breast|ovary|prostate|pancreas)$/.test(ORGANS[i].id || '') ? ORGANS[i].id : null;
        return null;
    }
    function cancerWords(text) {
        return String(text === undefined || text === null ? '' : text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[_'’\s]+/g, ' ').trim();
    }

    root.cancerIdOf = cancerIdOf;
    root.canriskCancerIn = canriskCancerIn;
    root.parseFamilyText = parseFamilyText;
    root.planFamilyText = planFamilyText;
    root.textFamilyUpdated = UPDATED;
    root.cancerKeyPairs = CANCER_KEYS;     // {breast: ['cancer_sein', 'breast_cancer'], ...}: French, English
    if (typeof module !== 'undefined' && module.exports) module.exports = { parseFamilyText: parseFamilyText, planFamilyText: planFamilyText, cancerIdOf: cancerIdOf, canriskCancerIn: canriskCancerIn, updated: UPDATED };
})(typeof window !== 'undefined' ? window : this);
