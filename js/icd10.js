// ICD-10 (CIM-10) codes of the diseases of the tree: a list to read and copy, below the clinical history.
// Nothing is saved, nothing is added to the letter.
//
//   icd10List(rows, language, rare)  rows of the table -> { people, family, uncoded }
//     people   the index case first, then everyone with a disease: C codes for the relatives and for past cancers too
//     family   the index case's family history (Z80.-, Z83.7-), from the blood relatives only (not the partners)
//     uncoded  diseases found neither in the table below nor in Orphanet, or without an ICD-10 code there
//   rare = rareDiseases(catalogue, data/orpha-icd10.json): the codes that Orphanet gives to its diseases (names and
//     synonyms of data/phenotype-catalog.json). No Z code from these: a predisposition is often given the code of a cancer.
//   icd10NoDots(text)  "C18.9" -> "C189", the way the codes are typed in the hospital's software
//
// Codes and French labels: CIM-10 FR à usage PMSI (ATIH), with its extensions (Z80.00, Z80.804…).
// In English the WHO codes (Z80.0, Z80.8…). The table names an organ, not a site: ".9" codes, "à préciser" in the hint.

(function (root) {
    'use strict';

    var C = {
        breast:   { code: 'C50.9', fr: 'Tumeur maligne du sein, sans précision', en: 'Malignant neoplasm of breast, unspecified', fam: 'breast' },
        ovary:    { code: 'C56',   fr: "Tumeur maligne de l'ovaire", en: 'Malignant neoplasm of ovary', fam: 'genital' },
        prostate: { code: 'C61',   fr: 'Tumeur maligne de la prostate', en: 'Malignant neoplasm of prostate', fam: 'genital' },
        pancreas: { code: 'C25.9', fr: 'Tumeur maligne du pancréas, sans précision', en: 'Malignant neoplasm of pancreas, unspecified', fam: 'liver' },
        colon:    { code: 'C18.9', fr: 'Tumeur maligne du côlon, sans précision', en: 'Malignant neoplasm of colon, unspecified', fam: 'gut',
                    hintFr: 'rectum : C20', hintEn: 'rectum: C20' },
        stomach:  { code: 'C16.9', fr: "Tumeur maligne de l'estomac, sans précision", en: 'Malignant neoplasm of stomach, unspecified', fam: 'gut' },
        lung:     { code: 'C34.9', fr: 'Tumeur maligne de bronche ou du poumon, sans précision', en: 'Malignant neoplasm of bronchus or lung, unspecified', fam: 'lung' },
        uterus:   { code: 'C55',   fr: "Tumeur maligne de l'utérus, partie non précisée", en: 'Malignant neoplasm of uterus, part unspecified', fam: 'genital',
                    hintFr: 'endomètre : C54.1', hintEn: 'endometrium: C54.1' },
        kidney:   { code: 'C64',   fr: "Tumeur maligne du rein, à l'exception du bassinet", en: 'Malignant neoplasm of kidney, except renal pelvis', fam: 'urinary' },
        liver:    { code: 'C22.9', fr: 'Tumeur maligne du foie, sans précision', en: 'Malignant neoplasm of liver, unspecified', fam: 'liver',
                    hintFr: 'carcinome hépatocellulaire : C22.0', hintEn: 'hepatocellular carcinoma: C22.0' },
        melanoma: { code: 'C43.9', fr: 'Mélanome malin de la peau, sans précision', en: 'Malignant melanoma of skin, unspecified', fam: 'skin' },
        head:     { code: 'C76.0', fr: 'Tumeur maligne de la tête, de la face et du cou (siège mal défini)', en: 'Malignant neoplasm of head, face and neck (ill-defined site)', fam: 'other',
                    hintFr: 'siège précis : C00 à C14, larynx C32.-', hintEn: 'known site: C00 to C14, larynx C32.-' },
        polyps:   { code: 'K63.5', fr: 'Polype du côlon', en: 'Polyp of colon', fam: 'digestive',
                    hintFr: 'adénome : D12.6', hintEn: 'adenoma: D12.6' }
    };
    // family history: [CIM-10 FR code, label, WHO code, label]
    var FAMILY = {
        gut:       ['Z80.00',  'Antécédents familiaux de tumeur maligne du tube digestif', 'Z80.0', 'Family history of malignant neoplasm of digestive organs'],
        liver:     ['Z80.01',  'Antécédents familiaux de tumeur maligne du système hépatobiliaire et du pancréas', 'Z80.0', 'Family history of malignant neoplasm of digestive organs'],
        lung:      ['Z80.1',   'Antécédents familiaux de tumeur maligne de la trachée, des bronches et des poumons', 'Z80.1', 'Family history of malignant neoplasm of trachea, bronchus and lung'],
        breast:    ['Z80.3',   'Antécédents familiaux de tumeur maligne du sein', 'Z80.3', 'Family history of malignant neoplasm of breast'],
        genital:   ['Z80.4',   'Antécédents familiaux de tumeur maligne des organes génitaux', 'Z80.4', 'Family history of malignant neoplasm of genital organs'],
        urinary:   ['Z80.5',   'Antécédents familiaux de tumeur maligne des voies urinaires', 'Z80.5', 'Family history of malignant neoplasm of urinary tract'],
        skin:      ['Z80.804', 'Antécédents familiaux de tumeur maligne de la peau et des tissus sous-cutanés', 'Z80.8', 'Family history of malignant neoplasm of other organs or systems'],
        other:     ['Z80.880', "Antécédents familiaux de tumeur maligne d'autres localisations", 'Z80.8', 'Family history of malignant neoplasm of other organs or systems'],
        digestive: ['Z83.70',  'Antécédents familiaux de maladies du tube digestif', 'Z83.7', 'Family history of diseases of the digestive system']
    };
    // the disease names of the table, in both languages: a family may have been entered in the other one
    var NAMES = {
        cancer_sein: 'breast', cancer_sein2: 'breast', cancer_ovaire: 'ovary', cancer_prostate: 'prostate', cancer_pancreas: 'pancreas',
        cancer_colon: 'colon', cancer_estomac: 'stomach', cancer_poumon: 'lung', cancer_uterus: 'uterus', cancer_rein: 'kidney',
        cancer_foie: 'liver', melanome: 'melanoma', cancer_orl: 'head', polypes: 'polyps',
        breast_cancer: 'breast', breast_cancer2: 'breast', ovarian_cancer: 'ovary', prostate_cancer: 'prostate', pancreatic_cancer: 'pancreas',
        colon_cancer: 'colon', lung_cancer: 'lung', stomach_cancer: 'stomach', uterus_cancer: 'uterus', kidney_cancer: 'kidney',
        liver_cancer: 'liver', melanoma: 'melanoma', head_cancer: 'head'
    };
    function codeOf(disease) {
        var key = String(disease || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_');
        return NAMES.hasOwnProperty(key) ? C[NAMES[key]] : null;
    }

    function zero(id) { return id === undefined || id === null || id === '' || String(id) === '0'; }

    // the index case, the ancestors and all their descendants; an adopted person has no blood link to the parents
    function bloodRelatives(rows, index) {
        var byId = {}, children = {}, blood = {}, up = [index], seen = {};
        var adopted = function (r) { return /^adopt/i.test(String(r.Option || '')); };
        rows.forEach(function (r) {
            byId[r.IndivID] = r;
            if (!adopted(r)) [r.FathID, r.MothID].forEach(function (p) { if (!zero(p)) (children[p] = children[p] || []).push(r); });
        });
        while (up.length) {
            var a = up.pop();
            if (!a || seen[a.IndivID]) continue;
            seen[a.IndivID] = true;
            if (!adopted(a)) up.push(byId[a.FathID], byId[a.MothID]);
        }
        var down = Object.keys(seen).map(function (id) { return byId[id]; });
        while (down.length) {
            var d = down.pop();
            if (blood[d.IndivID]) continue;
            blood[d.IndivID] = true;
            Array.prototype.push.apply(down, children[d.IndivID] || []);
        }
        return blood;
    }

    function diseasesOf(row) {
        var out = [];
        Object.keys(row).forEach(function (k) {
            var m = /^Disease(\d+)$/.exec(k), v = row[k];
            if (m && v !== null && v !== undefined && String(v).trim() !== '') out.push({ disease: String(v).trim(), age: row['Age' + m[1]] });
            // more diseases than the columns: kept by the drawing ("cancer_rein_diagnosis_age": "56, 62")
            else if (/_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age' && v !== null && v !== undefined)
                String(v).split(',').forEach(function (a) { out.push({ disease: k.replace(/_diagnosis_age$/, ''), age: a.trim() }); });
        });
        out.forEach(function (d) { d.age = d.age === null || d.age === undefined || d.age === '?' ? '' : String(d.age); });
        return out;
    }

    function plain(s) {
        return String(s || '').replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }
    var RELATION = {
        E: ['correspondance exacte', 'exact match'],
        N: ['code plus général que la maladie', 'code broader than the disease'],
        B: ['code plus précis que la maladie : à choisir', 'code narrower than the disease: to be chosen'],
        U: ['correspondance non qualifiée par Orphanet', 'relation not qualified by Orphanet']
    };
    // find(disease, row) -> { orpha, fr, en, codes: [{ code, hintFr, hintEn }] }, or null
    function rareDiseases(catalog, mapping) {
        var names = {}, orpha = catalog.orpha;
        function add(name, id, rank) {
            var n = plain(name);
            if (!n) return;
            var known = names[n];
            if (!known || rank < known.rank) names[n] = { rank: rank, ids: [id] };
            else if (known.rank === rank && known.ids.indexOf(id) < 0) known.ids.push(id);
        }
        Object.keys(orpha).forEach(function (id) {
            var d = orpha[id];
            [d.fr, d.en].forEach(function (n) { add(n, id, 0); add(String(n || '').replace(/^(?:NON RARE EN|NOT? RARE IN) EUROPE\s*:\s*/i, ''), id, 1); });
            (d.syn || []).forEach(function (n) { add(n, id, 2); });
        });
        return function (disease, row) {
            var name = String(disease || '').replace(/\s*\(\?\)\s*$/, ''), id = (/\bORPHA[:_ ]?(\d+)/i.exec(name) || [])[1];
            // chosen in the window "Phénotype HPO": its code is kept with the person
            if (!id) ((row && row.phenotype && row.phenotype.diseases) || []).forEach(function (d) {
                if ([d.label, d.labelEn].some(function (l) { return l && plain(l) === plain(name); })) id = String(d.id).replace(/^ORPHA:/i, '');
            });
            if (!id) {
                var hit = names.hasOwnProperty(plain(name)) ? names[plain(name)] : null;
                if (!hit || hit.ids.length > 1) return null;      // a synonym of several diseases: not guessed
                id = hit.ids[0];
            }
            if (!orpha.hasOwnProperty(id)) return null;
            var d = orpha[id], title = (d.fr || '') + ' ' + (d.en || '');
            return { orpha: id, fr: d.fr || d.en, en: d.en || d.fr, codes: (mapping.codes[id] || []).map(function (item) {
                var m = /^([A-Z][\d.]+)([+*]?) ([ENBU])(\??)$/.exec(item), hints = [[], []];
                function hint(fr, en) { hints[0].push(fr); hints[1].push(en); }
                hint(RELATION[m[3]][0], RELATION[m[3]][1]);
                if (m[2] === '+') hint('étiologie (†)', 'aetiology (†)');
                if (m[2] === '*') hint('manifestation (*)', 'manifestation (*)');
                if (m[4]) hint('en cours de validation par Orphanet', 'not validated yet by Orphanet');
                if (/^C/.test(m[1]) && /syndrom|pr[ée]dispos|h[ée]r[ée]dit|famili/i.test(title)) hint('code de tumeur : seulement si elle est présente', 'code of a tumour: only if there is one');
                return { code: m[1], hintFr: hints[0].join(' ; '), hintEn: hints[1].join('; ') };
            }) };
        };
    }

    // "C18.9" -> "C189", "C32.-" -> "C32"; the rest of the text is left as it is
    function icd10NoDots(text) {
        return String(text).replace(/\b([A-Z]\d\d)\.(\d+|-)/g, function (all, a, b) { return a + (b === '-' ? '' : b); });
    }

    function icd10List(rows, code, rare) {
        var fr = code !== 'eng', people = [], family = [], uncoded = [], found = {};
        rows = (rows || []).filter(function (r) { return r && !zero(r.IndivID); });
        var index = rows.filter(function (r) { return r.proband === true || r.proband === 'true'; })[0] || rows[0];
        if (!index) return { people: people, family: family, uncoded: uncoded };
        var blood = bloodRelatives(rows, index);
        [index].concat(rows.filter(function (r) { return r !== index; })).forEach(function (r) {
            var person = { name: String(r.Name || '').trim() || 'Id. ' + r.IndivID, index: r === index, diseases: [] };
            diseasesOf(r).forEach(function (d) {
                var c = codeOf(d.disease), shown = d.disease.replace(/_/g, ' ');
                if (c) shown = shown.replace(/2$/, ' (2)');
                if (!c) {
                    var o = rare ? rare(shown, r) : null;
                    if (!o || !o.codes.length) { uncoded.push({ name: person.name, disease: shown + (o ? ' [ORPHA:' + o.orpha + ']' : '') }); return; }
                    var suspected = /\(\?\)\s*$/.test(shown) ? (fr ? 'diagnostic suspecté' : 'suspected diagnosis') + ' ; ' : '';
                    o.codes.forEach(function (x) {
                        person.diseases.push({ disease: shown, age: d.age, code: x.code, label: (fr ? o.fr : o.en) + ' [ORPHA:' + o.orpha + ']', hint: suspected + (fr ? x.hintFr : x.hintEn), orpha: o.orpha });
                    });
                    return;
                }
                person.diseases.push({ disease: shown, age: d.age, code: c.code, label: fr ? c.fr : c.en, hint: (fr ? c.hintFr : c.hintEn) || '' });
                if (r === index || !blood[r.IndivID]) return;
                var f = FAMILY[c.fam], z = fr ? f[0] : f[2];
                if (!found[z]) family.push(found[z] = { code: z, label: fr ? f[1] : f[3], names: [] });
                if (found[z].names.indexOf(person.name) < 0) found[z].names.push(person.name);
            });
            if (person.diseases.length) people.push(person);
        });
        family.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
        return { people: people, family: family, uncoded: uncoded };
    }

    // the list as text, one code per line, columns separated by a tab (also pastes into a spreadsheet)
    function icd10Text(list, L, noDots) {
        var out = [], shown = function (c) { return noDots ? icd10NoDots(c) : c; };
        list.people.forEach(function (p) {
            p.diseases.forEach(function (d) {
                out.push([shown(d.code), d.label, p.name + (d.age !== '' ? ' (' + String(L.icd_age).replace('{n}', d.age) + ')' : '')].join('\t'));
            });
        });
        list.family.forEach(function (f) { out.push([shown(f.code), f.label, f.names.join(', ')].join('\t')); });
        return out.join('\r\n');
    }

    root.icd10List = icd10List;
    root.icd10Text = icd10Text;
    root.icd10NoDots = icd10NoDots;
    if (typeof module !== 'undefined' && module.exports) { module.exports = { icd10List: icd10List, icd10Text: icd10Text, icd10NoDots: icd10NoDots, rareDiseases: rareDiseases, codeOf: codeOf }; return; }

    /* ---------- window, opened by the button "Codes CIM-10" of the clinical history ---------- */
    function copy(text, $button) {
        var done = function () {
            $button.addClass('gt-icd-copied').attr('title', lang.icd_copied);
            $('#icdStatus').text(lang.icd_copied + (text.indexOf('\n') < 0 && text.length < 10 ? ' : ' + text : ''));
            setTimeout(function () { $button.removeClass('gt-icd-copied').attr('title', lang.icd_copyOne); }, 1500);
        };
        var old = function () {
            var $t = $('<textarea>').appendTo('#icdDialog').val(text).trigger('select');
            document.execCommand('copy'); $t.remove(); done();
        };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
    }

    // codes without their dot: the choice is kept on this computer, checked by default
    var noDots = true;
    try { noDots = localStorage.getItem('icdNoDots') !== '0'; } catch (e) {}
    function shownCode(text) { return noDots ? icd10NoDots(text) : text; }

    // Orphanet's names (the catalogue of the window "Phénotype HPO") and codes: loaded the first time they are needed
    var findRare = null, loadingRare = null;
    function loadRare() {
        if (!loadingRare) loadingRare = Promise.all([
            GeneTreePhenotype.loadCatalog(new URL('data/phenotype-catalog.json', document.baseURI).href),
            fetch(new URL('data/orpha-icd10.json', document.baseURI).href).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        ]).then(function (all) { findRare = rareDiseases(all[0], all[1]); }, function (e) { loadingRare = null; throw e; });
        return loadingRare;
    }

    function line(code, label, hint, who) {
        var shown = shownCode(code);
        return $('<tr>').append(
            $('<td>').append($('<button type="button" class="gt-icd-code">').text(shown).attr('title', lang.icd_copyOne).on('click', function () { copy(shown, $(this)); })),
            $('<td>').text(label).append(hint ? $('<span class="gt-icd-hint">').text(shownCode(hint)) : null), $('<td>').text(who));
    }
    function fill($d, list, state) {
        $d.empty();
        function section(title) { var $t = $('<tbody>'); $d.append($('<div class="nm-section">').text(title), $('<table class="gt-icd">').append($t)); return $t; }
        if (!list.people.length && state !== 'loading') $d.append($('<p>').text(lang.icd_none));
        [true, false].forEach(function (isIndex) {
            var people = list.people.filter(function (p) { return p.index === isIndex; });
            if (!people.length) return;
            var $t = section(isIndex ? lang.icd_index : lang.icd_relatives);
            people.forEach(function (p) {
                p.diseases.forEach(function (x) {
                    $t.append(line(x.code, x.label, x.hint, p.name + ' : ' + x.disease + (x.age !== '' ? ', ' + String(lang.icd_age).replace('{n}', x.age) : '')));
                });
            });
        });
        if (list.family.length) {
            var $f = section(lang.icd_family);
            list.family.forEach(function (f) { $f.append(line(f.code, f.label, '', f.names.join(', '))); });
        }
        if (state === 'loading') $d.append($('<p id="icdLoading">').text(lang.icd_loading));
        else if (list.uncoded.length) $d.append($('<p class="gt-icd-uncoded">').text(lang.icd_uncoded + ' ' + list.uncoded.map(function (u) { return u.disease + ' (' + u.name + ')'; }).join(', ')));
        if (state === 'failed') $d.append($('<p class="gt-icd-uncoded">').text(lang.icd_failed));
        var rare = list.people.some(function (p) { return p.diseases.some(function (x) { return x.orpha; }); });
        $d.append($('<p class="gt-icd-note">').text(lang.icd_note + (rare ? ' ' + lang.icd_noteRare : '')), $('<div id="icdStatus" role="status">'));
    }
    function openList() {
        var rows = hot.getSourceData(), $d = $('<div id="icdDialog">'), list, state = '';
        function show() {
            list = icd10List(rows, load_lang, findRare);
            fill($d, list, state);
            $('#icdCopyAll').prop('disabled', state === 'loading' || !list.people.length);
        }
        $d.dialog({
            title: lang.icd_title, modal: true, resizable: false, width: Math.min(760, $(window).width() - 30), maxHeight: $(window).height() - 40,
            classes: { 'ui-dialog': 'nm-editor gt-info-dialog gt-legend-dialog' },
            buttons: [
                { text: lang.icd_close, 'class': 'gt-tb-btn', click: function () { $(this).dialog('close'); } },
                { text: lang.icd_copyAll, 'class': 'gt-tb-btn gt-tb-primary', id: 'icdCopyAll', click: function () { copy(icd10Text(list, lang, noDots), $('#icdCopyAll')); } }
            ],
            close: function () { $(this).dialog('destroy').remove(); }
        });
        // beside the buttons: always in view, however long the list
        $('<label class="gt-icd-dots">').append($('<input type="checkbox" id="icdNoDots">').prop('checked', noDots).on('change', function () {
            noDots = this.checked;
            try { localStorage.setItem('icdNoDots', noDots ? '1' : '0'); } catch (e) {}
            show();
        }), document.createTextNode(' ' + lang.icd_noDots)).prependTo($d.parent().find('.ui-dialog-buttonpane'));
        show();
        if (!findRare && list.uncoded.length) {
            state = 'loading'; show();
            loadRare().then(function () { state = ''; }, function (e) { console.warn('orpha-icd10', e); state = 'failed'; }).then(function () {
                if ($.contains(document.documentElement, $d[0])) { show(); $d.dialog('option', 'position', { my: 'center', at: 'center', of: window }); }
            });
        } else $d.dialog('option', 'position', { my: 'center', at: 'center', of: window });
    }
    $(function () { $('#icdCodes').on('click', openList); });
})(typeof window !== 'undefined' ? window : this);
