// Two checks of the reading of a free text, for the preview of the tool (js/main_front.js). Runs in the browser.
//
//   GeneTreeTextCheck.unread(text, plan)      the ages, dates, relatives, diseases, deaths and genes of the text that
//                                             neither the preview nor the passages "not added" quote: [{text, places}]
//   GeneTreeTextCheck.children(text, plan)    the children the text gives to the index case, with the sentence each one
//                                             was read in: [{text, places, names: [{text, places}]}]
//
// plan: what planFamilyText() gives (js/text-family.js). Neither changes what is read: they show what to look at again.
// unread() cannot see a word read and given to the wrong person: that is what children() is for, the most common case.

(function (root) {
    'use strict';

    // lower case without accents, one character for one: a place in it is a place in the text
    function fold(text) {
        return String(text || '').split('').map(function (c) {
            if (c === '’') return "'";
            if (c === 'œ' || c === 'Œ') return 'o';
            var d = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            return d.length === 1 ? d : c;
        }).join('');
    }

    var WORDS = {
        age: /\b\d{1,3}\s*(?:ans?|years?(?:[- ]old)?|yrs?|y\/?o|mois|months?)\b/g,
        date: /\b\d{1,2}[\/.]\d{1,2}[\/.](?:19|20)?\d\d\b|\b(?:19|20)\d\d\b/g,
        relative: new RegExp('\\b(?:freres?|soe?urs?|fratrie|fils|filles?|enfants?|oncles?|tantes?|cousine?s?|neveux?|nieces?|grand[- ]?(?:pere|mere|oncle|tante)s?|gpp|gmp|gpm|gmm'
            + '|petite?s?[- ](?:fils|filles?)|conjointe?|epoux|epouse|mari|jum(?:eaux?|elles?)|brothers?|sisters?|sons?|daughters?|children|child|uncles?|aunts?|cousins?|nephews?'
            + '|grand(?:father|mother|parents?|son|daughter)s?|siblings?|husband|wife|twins?|half-(?:brother|sister)s?)\\b', 'g'),     // not the parents: always in the pedigree
        disease: new RegExp('\\b(?:cancers?|carcinom(?:es?|as?)|tumeurs?|tumou?rs?|leucemies?|leuka?emias?|lymphom(?:es?|as?)|melanom(?:es?|as?)|sarcom(?:es?|as?)|gliom(?:es?|as?)|polyp(?:es?|s|ose)'
            + '|diabet\\w*|epilep\\w+|autis\\w+|tsa|hta|hypertension|hypertendue?|hypercholesterol\\w+|avc|stroke|infarctus|infarction|alzheimer|parkinson|asthm\\w+|schizophren\\w+|sourde?|surdite|deaf\\w*'
            + '|deficience|retard|trisomie|syndrome\\s+d\\w*\\s*\\w+|maladie\\s+d\\w*\\s*\\w+|anomalies?|malformations?'
            + '|\\w{3,}(?:path(?:ies?|y)|troph(?:ies?|y)|emi(?:es?|a)|plegi(?:es?|a)|phreni(?:e|a)|fibromes?|blastom(?:es?|a)|ectom(?:ies?|isee?s?|y))'
            + '|k\\s+(?:sein|colon|ovaire|prostate|pancreas|poumon|rein|vessie|uterus|endometre|rectum)|crc|bc|oc|dcis)\\b', 'g'),
        death: /\b(?:decede?e?s?|deces|dcde?e?|dc|mort(?:e|s|es)?|died|deceased|death|passed away|dead|stillb\w+)\b/g,
        gene: /\b(?:brca[12]|palb2|chek2|atm|tp53|mlh1|msh[26]|pms2|epcam|apc|mutyh|pten|cdh1|stk11|rad51[cd]|brip1|bard1|cdkn2a|vhl|ret|men1|fmr1|dmd|htt|smn1|cftr|nf1)\b/g
    };
    // left out on purpose: said not to be, or said of something else than the family
    var DENIED = /\b(?:pas|ni|sans|aucune?|absence|jamais|non|no|not|denies|without|never|negative for|indemnes?|neither|nor)\b[^.;:\n]{0,40}$/;
    var LEAVE = {
        age: function (before, after) {
            return /\b(?:depuis|il y a|pendant|durant|for|over|suivie?s? a|tous les|every|dans)\s+(?:(?:plus de|moins de|environ|pres de)\s+)?$/.test(before) || /^\s*(?:ago|plus tard|later|apres)\b/.test(after)
                || /(?:19|20)\d\d\s*\(\s*$/.test(before)                                                       // "née le 04/07/1968 (58 ans)"
                || /\b(?:tabac|mammo\w*|irm|surveillance|depistage|regles|menarche|menopause\w*|accouchement|grossesse|fume\w*|smok\w*|pilule|adoptee?)\b[^.;\n]{0,40}$/.test(before);
        },
        date: function (before) { return !/\b(?:nee?s?|naissance|born|dob|decede?e?s?|deces|dcd|died|morte?|diagnosti\w*|dx|decouvert\w*)\b[^.;:\n]{0,20}$/.test(before); },
        relative: function (before, after) { return /^\s*(?:vivante?s?|de)?\s*:/.test(after) || /^\s+unique/.test(after); },     // "Enfants :", "Fille unique"
        disease: function (before, after) {
            return /\b(?:predisposition|risque?|recherche|worried|concerned|contexte|assessment|history of|histoire de|suspicion)\b[^.;:\n]{0,40}$/.test(before) || /^\s*(?:risk|assessment)/.test(after);
        }
    };

    function overlaps(start, end, places) { return places.some(function (q) { return q[0] < end && q[1] > start; }); }

    // [start, end[ of the sentence around a place; "Mme X.", "M. PETIT", "Dr. Smith" do not end one
    function sentenceAt(text, at) {
        var re = /[.!?](?=\s+["«(*•-]*\s*[A-ZÀ-Ý0-9])|[\r\n]+/g, start = 0, m;
        while ((m = re.exec(text))) {
            if (m[0] === '.' && /(?:^|[\s(])(?:Mr?s?|Mmes?|Mlle|Drs?|Prs?|Prof|St|Ste|[A-ZÀ-Ý])$/.test(text.slice(Math.max(0, m.index - 6), m.index))) continue;
            var end = m.index + (/[.!?]/.test(m[0]) ? 1 : 0);
            if (end > at) return [skipSpace(text, start), end];
            start = m.index + m[0].length;
        }
        return [skipSpace(text, start), text.length];
    }
    function skipSpace(text, i) { while (i < text.length && /\s/.test(text[i])) i++; return i; }
    // the words from a to b, cut at a word, "…" where something of the sentence is left out
    function excerpt(text, sentence, a, b) {
        while (a > sentence[0] && !/\s/.test(text[a - 1])) a--;
        while (b < sentence[1] && !/\s/.test(text[b])) b++;
        return (a > sentence[0] ? '… ' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < sentence[1] ? ' …' : '');
    }

    function unread(text, plan) {
        text = String(text || '');
        var s = fold(text), found = [], quoted = [], unplaced = [];
        plan.lines.forEach(function (l) {
            (l.sources || []).concat([l.at || []]).forEach(function (places) { (places || []).forEach(function (q) { quoted.push(q); }); });
        });
        plan.unhandled.forEach(function (u) {
            if ((u.places || []).length) u.places.forEach(function (q) { quoted.push(q); });
            else unplaced.push(fold(u.text));                     // words put together: listed, but nowhere as such in the text
        });
        Object.keys(WORDS).forEach(function (kind) {
            var re = WORDS[kind], m;
            re.lastIndex = 0;
            while ((m = re.exec(s))) {
                var start = m.index, end = start + m[0].length, before = s.slice(Math.max(0, start - 60), start), after = s.slice(end, end + 40);
                if (m[0] === 'son' && !plan.english) continue;    // "son père"
                if (DENIED.test(before) || (LEAVE[kind] && LEAVE[kind](before, after))) continue;
                // "née le 03/06/1976" a second time: the same date, read where it was said first
                if (kind === 'date' && /\D/.test(m[0]) && quoted.some(function (q) { return s.slice(q[0], q[1]).indexOf(m[0]) >= 0; })) continue;
                if (overlaps(start, end, quoted) || unplaced.some(function (u) { return u.indexOf(m[0]) >= 0; })) continue;
                found.push([start, end]);
            }
        });
        found.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
        // the words of one sentence, close to each other: one item
        var out = [], last = null;
        found.forEach(function (q) {
            if (last && q[0] < last.sentence[1] && q[0] - last.end <= 60) { last.end = Math.max(last.end, q[1]); last.places.push(q); return; }
            last = { sentence: sentenceAt(text, q[0]), start: q[0], end: q[1], places: [q] };
            out.push(last);
        });
        return out.map(function (x) {
            return { text: excerpt(text, x.sentence, Math.max(x.sentence[0], x.start - 25), Math.min(x.sentence[1], x.end + 20)), places: x.places };
        });
    }

    function children(text, plan) {
        text = String(text || '');
        var out = [], by = {};
        plan.lines.forEach(function (l) {
            if (!l.isNew || !l.childOfIndex) return;
            // where the text first names this child, but not a heading alone on its line ("Enfants :")
            var at = (l.at || []).slice().sort(function (a, b) { return a[0] - b[0]; });
            var here = at.filter(function (q) { return !/:\s*$/.test(text.slice.apply(text, sentenceAt(text, q[0]))); })[0] || at[0]
                || ((l.sources || []).filter(function (p) { return p && p.length; })[0] || [])[0];
            var s = here ? sentenceAt(text, here[0]) : null, key = s ? s[0] : 'none';
            if (!by[key]) {
                var long = s && s[1] - s[0] > 170, from = long ? Math.max(s[0], here[0] - 110) : 0;
                by[key] = { text: s ? excerpt(text, s, long ? from : s[0], long ? Math.min(s[1], from + 170) : s[1]) : '', places: s ? [[s[0], s[1]]] : [], names: [] };
                out.push(by[key]);
            }
            by[key].names.push({ text: l.name, places: l.at || [] });
        });
        return out;
    }

    root.GeneTreeTextCheck = { unread: unread, children: children };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.GeneTreeTextCheck;
})(typeof window !== 'undefined' ? window : this);
