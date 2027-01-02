// Patient interface (docs/patient.html): the questionnaire.
//
// Every relative is a card (js/person-table.js). The patient gives the number of
// children, brothers and sisters, uncles and aunts; the cards appear at once, named
// "Enfant 1", "Enfant 2"... (renamed "Fils 1" / "Fille 1" when the sex is chosen, as
// long as the patient has not typed a name). Each card asks whether the person has had
// cancer; on a yes, the site and the "age or year of diagnosis" appear, then "another
// cancer?". Values that look wrong are flagged under the field, never refused.
//
// Columns stored in the cards but not sent to the pedigree: K1 / K2 (yes / no to the
// cancer questions), Dx1 / Dx2 (age or year of diagnosis as typed), NameAuto (the name
// is still the default one). relativeForPedigree() turns them into Disease1, Age1,
// Year1, Disease2, Age2, the fields the tool reads. AgeP, Dx1P, Dx2P: an age before one year as the patient says it.
$(document).ready(function(){

    var uiPages = ["/GeneTree/docs/patient.html", "/docs/patient.html"];
    if (uiPages.indexOf(window.location.pathname) < 0) return

    // (the language buttons: js/main_front.js)

    /* ---------- the consultation: cancer, or another reason ---------- */

    // General genetics: the same questionnaire, "un cancer" being "un problème de santé important". The texts that change take
    // the place of the others in `lang` (lang.ui_general; ui_general_words in the questions), put back for a cancer.
    // The address says which (?consultation=generale): the link the clinic gives to the patient.
    var general = /[?&]consultation=g[eé]n[eé]ral/i.test(decodeURIComponent(window.location.search)), ownTexts = null;
    function consultationTexts() {
        if (ownTexts && ownTexts.of === lang) Object.keys(ownTexts.texts).forEach(function (k) { lang[k] = ownTexts.texts[k]; });
        ownTexts = null;
        document.body.classList.toggle('patient-consultation-general', general);
        $('#consultation_general').prop('checked', general);
        $('#consultation_onco').prop('checked', !general);
        if (!general) return;
        var texts = $.extend({}, lang.ui_general);
        Object.keys(lang).forEach(function (k) {
            if (texts[k] !== undefined || !/^ui_(?:q_|cancer$|another_cancer$)/.test(k)) return;
            texts[k] = lang.ui_general_words.reduce(function (t, w) { return t.split(w[0]).join(w[1]); }, lang[k]);
        });
        ownTexts = {of: lang, texts: {}};
        Object.keys(texts).forEach(function (k) { ownTexts.texts[k] = lang[k]; lang[k] = texts[k]; });
    }
    consultationTexts();
    window.patientConsultation = function () { return general ? 'generale' : 'onco'; };

    /* ---------- helpers ---------- */

    function L(key) { return (typeof lang !== 'undefined' && lang[key] != null) ? lang[key] : key; }
    function thisYear() { return new Date().getFullYear(); }
    function msg(key) { return L(key).replace('%Y', thisYear()); }
    function isEmpty(v) { return v === null || v === undefined || v === ''; }

    // number typed in a field: null when empty, NaN when it is text ("environ 50")
    function num(v) {
        if (isEmpty(v)) return null;
        if (typeof v === 'number') return v;
        var s = String(v).trim().replace(',', '.');
        return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
    }
    function validYear(y) { return y !== null && !isNaN(y) && y >= 1900 && y <= thisYear(); }

    // "Age or year of diagnosis": a value above 200 is a year
    window.diagnosisFrom = function (value, yob) {
        var v = num(value), y = num(yob);
        if (v === null) return {};
        if (isNaN(v)) return {age: value};                 // text: kept as typed
        var hasYob = y !== null && !isNaN(y);
        if (v <= 200) return hasYob ? {age: v, year: y + v} : {age: v};
        return hasYob ? {age: v - y, year: v} : {age: v, year: v};       // no year of birth: the year as it is, the tool shows it
    };

    // "2012", a year and not an age: told as such by the clinical history (storyDiagnosisYears, js/main.js); an age gives no year
    function yearGiven(r, disease, value) {
        var v = num(value), key = disease + '_diagnosis_year';
        if (isEmpty(disease) || !validYear(v)) return;
        if (r[key]) delete r[key]; else r[key] = String(v);          // the same disease twice: two years
    }

    // An answer that cannot be true (text, 250 years, a birth in 3000, a diagnosis before the birth) is not drawn and is not
    // written as an age or a year in the file. It is not lost: 'to_check' keeps it as typed, and the file says it to the
    // doctor in the comment (js/main_front.js, #exportPatientFile). An answer only unlikely, a mother 10 years older than
    // her child, a diagnosis above the age, is kept: the tool points it out.
    function impossibleAge(v) { var n = num(v); return n !== null && !(n >= 0 && n <= 120); }
    function impossibleYear(v) { var n = num(v); return n !== null && !validYear(n); }
    function impossibleDiagnosis(v, yob) {
        var n = num(v), y = num(yob);
        if (n === null || (n >= 0 && n <= 120)) return false;
        return !validYear(n) || (validYear(y) && n < y);
    }
    function toCheck(r, label, value, about) {
        var text = label.charAt(0).toLowerCase() + label.slice(1) + ' ' + asTyped(value) + (about ? ' (' + about + ')' : '');
        r.to_check = r.to_check ? r.to_check + ', ' + text : text;
    }
    function asTyped(value) { return L('ui_as_typed').replace('%V', function () { return String(value).trim(); }); }
    function diseaseText(key) { return String(key).replace(/_/g, ' '); }

    // the date of birth of the patient, for the pedigree: {date, day, month, year}, or {} (none), or {to_check} (impossible)
    window.patientBirth = function () {
        var v = $('#dbirth').val() || '', year = indexYob(), out = {};
        if (year !== null) return {date: v, day: Number(v.slice(0, 2)), month: Number(v.slice(3, 5)), year: year};
        if (/\d/.test(v)) toCheck(out, L('ui_dbirth'), v);
        return out;
    };

    // year of birth of the patient, from the date of birth (dd/mm/yyyy)
    function indexYob() {
        var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec($('#dbirth').val() || '');
        if (!m) return null;
        var y = Number(m[3]), mo = Number(m[2]), d = Number(m[1]);
        var date = new Date(y, mo - 1, d);
        if (date.getMonth() !== mo - 1 || date.getDate() !== d || !validYear(y)) return null;
        return y;
    }

    function sexOf(r) { return r && (r.Sex === 'M' || r.Sex === 'F') ? r.Sex : 'U'; }

    // Default names are numbered per sex: "Sœur 1", "Frère 1", "Sœur 2"... (people whose
    // sex is not chosen yet: "Frère/Sœur 1", "Frère/Sœur 2"). A person whose name was
    // typed keeps it, but still counts: after "Marie", the next sister is "Sœur 2".
    function defaultName(group, rows, i) {
        var sex = sexOf(rows[i]), n = 0;
        for (var j = 0; j <= i; j++) if (sexOf(rows[j]) === sex) n++;
        return relativeLabel(group, sex) + ' ' + n;
    }
    function renumber(table, group, source) {
        var rows = table.getSourceData();
        rows.forEach(function (r, i) {
            var name = defaultName(group, rows, i);
            if (r.NameAuto && r.Name !== name) table.setDataAtRowProp(i, 'Name', name, source || 'sync');
        });
    }

    // Name of a relative in the patient's language: "Fille", "Oncle maternel"... or neutral when the sex is unknown
    function relativeLabel(group, sex) {
        if (sex && sex !== 'U' && lang['ui_rel_' + group + '_' + sex]) return lang['ui_rel_' + group + '_' + sex];
        return lang['ui_rel_' + group] || group;
    }

    /* ---------- before one year: months, weeks, days ---------- */

    // An age before one year is 0 in the family, as in the tool; what the patient writes beside it ("3 mois", "5 jours") goes
    // to the comment for the doctor, as the free text of the tool does ("décès à 3 mois"). "3 mois" typed in the field of
    // the age, or "18 mois", is put there too. On a phone, the field of the age has a keyboard without letters: 0, then this one.
    var PRECISE = {Age: 'AgeP', Dx: 'DxP', Dx1: 'Dx1P', Dx2: 'Dx2P'};
    function beforeOneYear(text) {
        var m = /^\s*(\d{1,3})\s*(mois|mth?s?|months?|semaines?|sem|weeks?|wks?|jours?|j|days?|d)\.?\s*$/i.exec(String(text == null ? '' : text));
        if (!m) return null;
        var days = Number(m[1]) * (/^m/i.test(m[2]) ? 30.44 : /^[sw]/i.test(m[2]) ? 7 : 1);
        return {years: /^m/i.test(m[2]) ? Math.floor(Number(m[1]) / 12) : Math.floor(days / 365), born: new Date(Date.now() - days * 864e5).getFullYear()};
    }
    // "vers 30", "environ 45 ans", "30 ans environ", "une vingtaine d'années" -> 30, 45, 30, 20; null for another text
    var ABOUT_WORDS = {dizaine: 10, vingtaine: 20, trentaine: 30, quarantaine: 40, cinquantaine: 50, soixantaine: 60};
    function aboutAge(text) {
        var t = String(text == null ? '' : text).trim(), years = '\\s*(?:ans?|years?(?: old)?|yo)?', word = '(?:environ|env\\.?|vers|autour de|à peu près|about|around|approximately|approx\\.?|circa|ca\\.?|~|≈)';
        var m = new RegExp('^' + word + '\\s*(\\d{1,3})' + years + '$', 'i').exec(t) || new RegExp('^(\\d{1,3})' + years + '\\s+' + word + '$', 'i').exec(t);
        if (m) return Number(m[1]) <= 120 ? Number(m[1]) : null;
        m = /^(?:environ\s+)?(?:une?\s+|la\s+)?([a-z]+aine)(?:\s+d'ann[ée]es)?$/i.exec(t);
        return m && ABOUT_WORDS[m[1].toLowerCase()] || null;
    }
    // "3" alone: months
    function precise(value) { var v = String(value).trim(); return /^\d+$/.test(v) ? v + ' ' + L(Number(v) > 1 ? 'ui_months' : 'ui_month') : v; }
    function preciseColumn(prop, visible) {
        return {data: PRECISE[prop], type: 'text', label: function () { return L('ui_f_precise'); },
            visible: function (r) { return (!visible || visible(r)) && (num(r[prop]) === 0 || !isEmpty(r[PRECISE[prop]])); }};
    }
    // after a change of the age: "3 mois" sorted out, what was said of another age emptied. True when it was "3 mois"
    function sortPrecise(table, row, prop, value) {
        if (!PRECISE[prop]) return false;
        var about = aboutAge(value), said = beforeOneYear(value), r = table.data[row];
        // "vers 30", "environ 45 ans": the number, and that it is not exact (the box beside the age, the words beside a diagnosis)
        if (about !== null) {
            table.setDataAtRowProp(row, prop, about, 'sync');
            if (prop === 'Age') table.setDataAtRowProp(row, 'AgeAbout', '1', 'sync');
            else table.setDataAtRowProp(row, PRECISE[prop], L('ui_about_age').replace('%V', about), 'sync');
            return prop === 'Age' ? false : true;
        }
        if (!said) { if (num(value) !== 0 && !isEmpty(r[PRECISE[prop]])) table.setDataAtRowProp(row, PRECISE[prop], null, 'sync'); return false; }
        table.setDataAtRowProp(row, prop, said.years, 'sync');
        table.setDataAtRowProp(row, PRECISE[prop], String(value).trim(), 'sync');
        return true;
    }

    /* ---------- validation (messages under the fields) ---------- */

    function vAge(v, r) {
        var n = num(v);
        if (n === null) return null;
        if (isNaN(n)) return msg('ui_v_number');
        if (n < 0 || n > 120) return msg('ui_v_age');
        return null;
    }

    function parentYob(group) {
        if (typeof hotParents === 'undefined') return null;
        var y = num(hotParents.getDataAtRowProp(group === 'gpp' ? 0 : 1, 'Yob'));
        return validYear(y) ? y : null;
    }

    function vYob(group) {
        return function (v, r) {
            var n = num(v);
            if (n === null) return null;
            if (isNaN(n)) return msg('ui_v_number');
            if (!validYear(n)) return msg('ui_v_year');
            var iy = indexYob();
            if (group === 'children' && iy !== null && n < iy + 12) return msg('ui_v_child');
            if (group === 'parents' && iy !== null && n > iy - 12) return msg('ui_v_parent');
            if (group === 'gpp' || group === 'gpm') {
                var p = parentYob(group), ref = p !== null ? p : (iy !== null ? iy - 12 : null);
                if (ref !== null && n > ref - 12) return msg('ui_v_grandparent');
            }
            return null;
        };
    }

    // age or year of diagnosis, checked against the year of birth and the age of the person
    function checkDiagnosis(v, yob, age) {
        var n = num(v);
        if (n === null) return null;
        if (isNaN(n)) return msg('ui_v_number');
        var y = num(yob), a = num(age);
        if (n <= 200) {
            if (n < 0 || n > 120) return msg('ui_v_age');
            if (a !== null && !isNaN(a) && n > a) return msg('ui_v_dx_age');
            if (validYear(y) && y + n > thisYear()) return msg('ui_v_dx_future');
        } else {
            if (n > thisYear()) return msg('ui_v_dx_future');
            if (n < 1900) return msg('ui_v_year');
            if (validYear(y) && n < y) return msg('ui_v_dx_birth');
        }
        return null;
    }
    function vDx(v, r) { return checkDiagnosis(v, r.Yob, r.Age); }
    function vDxIndex(v) { var iy = indexYob(); return checkDiagnosis(v, iy, iy !== null ? thisYear() - iy : null); }

    /* ---------- tables ---------- */

    var yesNo = [{value: '1', label: function () { return L('yes'); }}, {value: '0', label: function () { return L('no'); }}];
    // "Je ne sais pas": in the comment for the doctor. Nothing is ticked in advance: an answer not given is not a "no"
    var yesNoUnknown = yesNo.concat([{value: '?', label: function () { return L('ui_dont_know'); }}]);
    var sexes = [{value: 'M', label: function () { return L('ui_man'); }}, {value: 'F', label: function () { return L('ui_woman'); }}];

    // a child is a son or a daughter, not a man or a woman
    var childSexes = [{value: 'M', label: function () { return L('ui_rel_children_M'); }}, {value: 'F', label: function () { return L('ui_rel_children_F'); }}];
    // half-brothers and half-sisters: Parents 'P' (same father only), 'M' (same mother only); no answer: the same two parents
    var sameParents = [{value: '2', label: function () { return L('yes'); }}, {value: 'P', label: function () { return L('ui_same_father'); }}, {value: 'M', label: function () { return L('ui_same_mother'); }}];

    function relativeColumns(group, fixedSex) {
        var cancer1 = function (r) { return r.K1 === '1'; };
        var young = !fixedSex;          // not a parent nor a grandparent
        var cancer2 = function (r) { return r.K1 === '1' && r.K2 === '1'; };
        return [
            {data: 'Name', label: function () { return L('ui_f_name'); }},
            {data: 'Sex', type: 'radio', options: group === 'children' ? childSexes : sexes, label: function () { return L('ui_f_sex'); },
                visible: function () { return !fixedSex; }},
            {data: 'Deceased', type: 'checkbox', checkedTemplate: '1', uncheckedTemplate: '0', label: function () { return L('ui_f_deceased'); }},
            {data: 'Age', type: 'numeric', validate: vAge,
                label: function (r) { return L(r.Deceased == '1' ? 'ui_f_age_death' : 'ui_f_age') + (general && young ? ' ' + L('ui_f_age_hint') : ''); }},
            {data: 'AgeAbout', type: 'checkbox', checkedTemplate: '1', uncheckedTemplate: '0', label: function () { return L('ui_f_about'); },
                visible: function (r) { return group !== 'children' || !isEmpty(r.Age); }},
            preciseColumn('Age'),
            {data: 'Yob', type: 'numeric', validate: vYob(group), label: function () { return L('ui_f_yob'); }},
            {data: 'K1', type: 'radio', options: yesNoUnknown, wide: true,
                label: function (r) { return L('ui_q_cancer_' + group + '_' + sexOf(r)); }},
            {data: 'Disease1', visible: cancer1, label: function () { return L('ui_f_loc'); }},
            {data: 'Dx1', type: 'numeric', visible: cancer1, validate: vDx, label: function () { return L('ui_f_dx'); }},
            preciseColumn('Dx1', cancer1),
            {data: 'K2', type: 'radio', options: yesNo, wide: true, visible: cancer1,
                label: function (r) { return L('ui_q_another_' + sexOf(r)); }},
            {data: 'Disease2', visible: cancer2, label: function () { return L('ui_f_loc2'); }},
            {data: 'Dx2', type: 'numeric', visible: cancer2, validate: vDx, label: function () { return L('ui_f_dx'); }},
            preciseColumn('Dx2', cancer2),
            {data: 'comment', type: 'text', label: function () { return L('ui_f_comment'); }}
        ].filter(function (c) { return young || c.data !== 'AgeP'; }).concat(group !== 'siblings' ? [] : [{data: 'Parents', type: 'radio', options: sameParents, wide: true,
                label: function (r) { return L('ui_same_parents_' + sexOf(r)); }}])
            .concat(group !== 'children' ? [] : [{data: 'Union', type: 'radio', options: otherParents, wide: true, visible: severalParents,
                label: function () { return L('ui_child_parent'); }}]);
    }

    // children who do not have the same other parent: which one, for each child (createPed, js/main_front.js)
    var otherParents = ['1', '2', '3'].map(function (n) { return {value: n, label: function () { return L('ui_child_parent_' + n); }}; });
    function severalParents() { return $('input[name=sameParent_radio]:checked').val() === 'sameParent_No' && hotChildrenCount() > 1; }
    function hotChildrenCount() { return window.hotChildren ? hotChildren.countRows() : 0; }

    function newRelative(group, k) {
        return {FamID: '1', Name: relativeLabel(group) + ' ' + k, NameAuto: true, Sex: null, Deceased: '0', Age: null, Yob: null,
            K1: null, Disease1: null, Dx1: null, K2: null, Disease2: null, Dx2: null, comment: null, Parents: null, Union: null, AgeAbout: '0'};
    }
    function withQuestions(rows) {
        return rows.map(function (r) { return $.extend({K1: null, K2: null}, r); });
    }

    function makeTable(id, group, data, fixedSex) {
        return new PersonTable(document.getElementById(id), {
            diseaseProps: ['Disease1', 'Disease2'],
            data: data,
            columns: relativeColumns(group, fixedSex)
        });
    }

    // the patient's own cancers: one block, then "Have you had another cancer?"
    window.hotCancer = new PersonTable(document.getElementById('hotCancer'), {
        layout: 'rows', diseaseProps: ['Cancer'],
        data: [{Cancer: null, Dx: null, More: null}],
        columns: [
            {data: 'Cancer', label: function () { return L('ui_f_loc'); }},
            {data: 'Dx', type: 'numeric', validate: vDxIndex, label: function () { return L('ui_f_dx'); }},
            preciseColumn('Dx'),
            {data: 'More', type: 'radio', options: yesNo, wide: true, label: function () { return L('ui_another_cancer'); }}
        ]
    });

    // a termination for medical reasons, a stillborn child: one block each, with the term, as the patient's own cancers
    var lossKinds = [{value: 'termination', label: function () { return L('ui_loss_termination'); }}, {value: 'stillbirth', label: function () { return L('ui_loss_stillbirth'); }}];
    function vWeeks(v) { var n = num(v); return n === null ? null : isNaN(n) ? msg('ui_v_number') : n < 1 || n > 45 ? msg('ui_v_weeks') : null; }
    function newLoss() { return {Kind: null, Weeks: null, Reason: null, More: null}; }
    ['hotLosses', 'hotParentLosses'].forEach(function (id) {
        var table = window[id] = new PersonTable(document.getElementById(id), {
            layout: 'rows', data: [newLoss()],
            columns: [
                {data: 'Kind', type: 'radio', options: lossKinds, wide: true, label: function () { return L('ui_loss_kind'); }},
                {data: 'Weeks', type: 'numeric', validate: vWeeks, label: function () { return L('ui_loss_weeks'); }},
                {data: 'Reason', type: 'text', label: function () { return L('ui_loss_reason'); }},
                {data: 'More', type: 'radio', options: yesNo, wide: true, label: function () { return L('ui_loss_more'); }}
            ]
        });
        table.addHook('afterChange', function (changes, source) {
            if (changes && source === 'edit' && changes[0][1] === 'More') moreBlocks(table, changes[0][0], changes[0][3], newLoss, ['Kind', 'Weeks', 'Reason']);
        });
    });
    // "Another one?": yes adds a block, no removes the next ones
    function moreBlocks(table, row, value, blank, filledKeys) {
        var data = table.getSourceData();
        if (value === '1') {
            if (row === data.length - 1) { data.push(blank()); table.loadData(data); }
            return;
        }
        var removed = data.slice(row + 1);
        if (!removed.length) return;
        var filled = removed.some(function (r) { return filledKeys.some(function (k) { return !isEmpty(r[k]); }); });
        if (filled && !confirm(L('ui_confirm_remove'))) { table.setDataAtRowProp(row, 'More', '1', 'sync'); return; }
        table.loadData(data.slice(0, row + 1));
    }

    var groups = {
        children:       {table: 'hotChildren',       data: []},
        siblings:       {table: 'hotSiblings',       data: []},
        fatherSiblings: {table: 'hotFatherSiblings', data: []},
        motherSiblings: {table: 'hotMotherSiblings', data: []}
    };
    Object.keys(groups).forEach(function (g) { window[groups[g].table] = makeTable(groups[g].table, g, []); });

    window.hotParents = makeTable('hotParents', 'parents', withQuestions([
        {"FamID": "1","Name": lang.ui_name_father,"IndivID": "2","FathID": "4","MothID": "5","Sex": "M","Affected":"1","Deceased":"0"},
        {"FamID": "1","Name": lang.ui_name_mother,"IndivID": "3","FathID": "6","MothID": "7","Sex": "F","Affected":"1","Deceased":"0"}
    ]), true);
    window.hotGpp = makeTable('hotGpp', 'gpp', withQuestions(myDataGpp), true);
    window.hotGpm = makeTable('hotGpm', 'gpm', withQuestions(myDataGpm), true);

    var allRelatives = function () {
        return [hotChildren, hotSiblings, hotParents, hotGpp, hotFatherSiblings, hotGpm, hotMotherSiblings];
    };
    function refreshAll() { [hotCancer, hotLosses, hotParentLosses].concat(allRelatives()).forEach(function (t) { t.refresh(); }); }

    /* ---------- age <-> year of birth, default names ---------- */

    function addRelativeHooks(table, group) {
        table.addHook('afterChange', function (changes, source) {
            if (!changes || source !== 'edit') return;
            var row = changes[0][0], prop = changes[0][1], value = changes[0][3], r = table.data[row];
            if (!r) return;
            if (sortPrecise(table, row, prop, value)) {
                if (prop === 'Age' && r.Deceased != '1') table.setDataAtRowProp(row, 'Yob', beforeOneYear(value).born, 'sync');
                return;
            }
            // "8 mois" beside an age of 0: born last year, perhaps
            if (prop === 'AgeP' && r.Deceased != '1' && beforeOneYear(precise(value || ''))) table.setDataAtRowProp(row, 'Yob', beforeOneYear(precise(value)).born, 'sync');
            // "Décédé(e)" ticked after the age or the year of birth: the age of today is not the age at death (js/main.js)
            if (prop === 'Deceased') {
                var change = deathChanges(value == '1', {age: r.Age, yob: r.Yob}, ageTyped[group + row]);
                if ('age' in change) table.setDataAtRowProp(row, 'Age', change.age, 'sync');
                if ('yob' in change) table.setDataAtRowProp(row, 'Yob', change.yob, 'sync');
            }
            // Age <-> year of birth (not for a deceased person: the age is the age at death)
            if ((prop === 'Age' || prop === 'Yob') && r.Deceased != '1') {
                if (prop === 'Age' && aboutAge(value) !== null) value = aboutAge(value);        // "vers 30": 30
                var n = num(value), Y = thisYear(), beside = prop === 'Age' ? r.Yob : r.Age;
                // "14 ans", born in 2012, before the birthday: both kept
                if (n !== null && typedTogether(group + row, prop === 'Age' ? 'age' : 'yob', n, beside)) {
                    rememberAgeTyped(group + row, prop === 'Age' ? 'age' : 'yob', n, beside);
                    table.setDataAtRowProp(row, 'YobAuto', null, 'sync');
                    table.setDataAtRowProp(row, 'AgeAuto', null, 'sync');
                    return;
                }
                rememberAgeTyped(group + row, prop === 'Age' ? 'age' : 'yob', n);
                table.setDataAtRowProp(row, 'YobAuto', prop === 'Age' && n !== null && !isNaN(n) ? String(Y - n) : null, 'sync');
                if (prop === 'Age' && n !== null && !isNaN(n) && n >= 0 && n <= 120) table.setDataAtRowProp(row, 'Yob', Y - n, 'sync');
                if (prop === 'Yob' && validYear(n)) table.setDataAtRowProp(row, 'Age', Y - n, 'sync');
                // "1992" alone: 35 this year, or 34 before the birthday
                table.setDataAtRowProp(row, 'AgeAuto', prop === 'Yob' && validYear(n) && ageFromYear(n) || null, 'sync');
            }
            // a name typed by the patient is kept; a default name follows the sex
            if (prop === 'Name') table.setDataAtRowProp(row, 'NameAuto', false, 'sync');
            if (prop === 'Sex' && groups[group]) renumber(table, group);
            // the parents' years of birth are checked against the grandparents'
            if (group === 'parents' && (prop === 'Yob' || prop === 'Age')) { hotGpp.refresh(); hotGpm.refresh(); }
        });
    }
    Object.keys(groups).forEach(function (g) { addRelativeHooks(window[groups[g].table], g); });
    addRelativeHooks(hotParents, 'parents');
    addRelativeHooks(hotGpp, 'gpp');
    addRelativeHooks(hotGpm, 'gpm');

    hotCancer.addHook('afterChange', function (changes, source) { if (changes && source === 'edit') sortPrecise(hotCancer, changes[0][0], changes[0][1], changes[0][3]); });
    // "Have you had another cancer?": yes adds a block, no removes the next ones
    hotCancer.addHook('afterChange', function (changes, source) {
        if (!changes || source !== 'edit' || changes[0][1] !== 'More') return;
        moreBlocks(hotCancer, changes[0][0], changes[0][3], function () { return {Cancer: null, Dx: null, More: null}; }, ['Cancer', 'Dx']);
    });

    /* ---------- number of relatives ---------- */

    function isFilled(r) {
        return r.NameAuto === false || r.Deceased == '1' || r.K1 === '1' || r.K1 === '?' ||
            ['Sex', 'Age', 'Yob', 'Disease1', 'Dx1', 'Disease2', 'Dx2', 'comment', 'Parents', 'Union'].some(function (k) { return !isEmpty(r[k]); });
    }

    function setCount(group, n) {
        var table = window[groups[group].table], data = table.getSourceData();
        if (n > data.length) {
            for (var k = data.length + 1; k <= n; k++) data.push(newRelative(group, k));
        } else if (n < data.length) {
            if (data.slice(n).some(isFilled) && !confirm(L('ui_confirm_remove'))) {
                $('#' + group + '_input').val(data.length);
                return;
            }
            data = data.slice(0, n);
        } else return;
        table.loadData(data);
        renumber(table, group);
    }

    function groupInit(group) {
        var div = $('#' + group + '_div'), tableDiv = $('#' + group + '_table_div');
        div.hide(); tableDiv.hide();
        $('input[type=radio][name=' + group + '_radio]').on('change', function () {
            var yes = $(this).val() === group + '_Yes';
            div.toggle(yes);
            tableDiv.toggle(yes && window[groups[group].table].countRows() > 0);
        });
        $('#' + group + '_input').on('change', function () {
            var n = Math.round(Number($(this).val()));
            if ($(this).val() === '' || isNaN(n)) return;
            n = Math.max(0, Math.min(20, n));
            $(this).val(n);
            setCount(group, n);
            tableDiv.toggle(window[groups[group].table].countRows() > 0);
        });
    }
    Object.keys(groups).forEach(groupInit);

    // relatives of a group, as the tool expects them; none when the patient answered "no"
    window.patientRelatives = function (group) {
        var radio = $('input[name=' + group + '_radio]');
        if (radio.length && radio.filter(':checked').val() !== group + '_Yes') return [];
        var table = groups[group] ? window[groups[group].table] : {parents: hotParents, gpp: hotGpp, gpm: hotGpm}[group];
        // "cancer?" left without an answer, not a "no": said in the file (js/main_front.js, #exportPatientFile). Not for the
        // grandparents, of whom the clinical history says nothing then
        var asked = group !== 'gpp' && group !== 'gpm';
        var rows = table.getSourceData().map(function (r) { if (asked && isEmpty(r.K1)) r.cancer_unanswered = true; return relativeForPedigree(r); });
        // the brothers and sisters of a parent: none ("enfant unique"), or not known
        if (group === 'parents') ['fatherSiblings', 'motherSiblings'].forEach(function (g, i) {
            var answer = $('input[name=' + g + '_radio]:checked').val();
            if (answer === g + '_No') rows[i].only_child = true;
            if (answer === g + '_Unknown') addNote(rows[i], L('ui_unknown_siblings'));
        });
        if (group === 'parents' && general) {
            var related = $('input[name=related_radio]:checked').val();
            if (related === 'related_Yes') rows[0].consanguineous = '3';       // the box "Consanguins" of the couple, in the tool
            if (related === 'related_Unknown') addNote(rows[0], L('ui_related_unknown'));
        }
        return rows;
    };
    // the pregnancies of the patient and the partner ('children'), of the parents ('siblings'): the miscarriages, then the
    // ongoing one with its term, as rows of the family without their parents
    window.patientPregnancies = function (group) {
        if (!general) return [];
        var of = {children: ['losses', 'pregnancy', 'late', 'hotLosses'], siblings: ['parentLosses', 'parentPregnancy', 'parentLate', 'hotParentLosses']}[group], out = [];
        if (!of) return out;
        var row = function (option, name) { return {FamID: '1', Name: name, Sex: 'U', Affected: '1', Deceased: '0', Option: option}; };
        var n = num($('#' + of[0] + '_input').val()), weeks = num($('#' + of[1] + '_input').val());
        n = n === null || isNaN(n) ? 0 : Math.max(0, Math.min(15, Math.round(n)));
        for (var i = 0; i < n; i++) out.push(row(optionList()[0], optionList()[0]));
        if ($('input[name=' + of[2] + '_radio]:checked').val() === of[2] + '_Yes') window[of[3]].getSourceData().forEach(function (r) {
            if (isEmpty(r.Kind)) return;
            var option = OPTION_WORDS[r.Kind][window.GT_LANG === 'eng' ? 1 : 0], w = num(r.Weeks), lost = row(option, option);
            if (w !== null && w >= 1 && w <= 45) lost.comment = Math.floor(w) + ' ' + lang.stillbirth_term;
            if (!isEmpty(r.Reason)) addNote(lost, String(r.Reason).trim());
            out.push(lost);
        });
        if ($('input[name=' + of[1] + '_radio]:checked').val() === of[1] + '_Yes' && (group === 'children' || isMinor())) {
            var p = row(lang.pregnancy, lang.pregnancy);
            if (weeks !== null && weeks >= 1 && weeks <= 45) p.comment = Math.floor(weeks) + ' ' + lang.stillbirth_term;
            out.push(p);
        }
        return out;
    };
    // a child seen in consultation: the pregnancy of the mother is asked for
    function isMinor() { var y = indexYob(); return y !== null && thisYear() - y < 18; }
    function showPregnancies() {
        ['pregnancy', 'parentPregnancy'].forEach(function (k) { $('#' + k + '_weeks').toggle($('input[name=' + k + '_radio]:checked').val() === k + '_Yes'); });
        ['late', 'parentLate'].forEach(function (k) { $('#' + k + '_table_div').toggle($('input[name=' + k + '_radio]:checked').val() === k + '_Yes'); });
        $('#parentPregnancy_div').toggleClass('patient-general', isMinor()).toggle(general && isMinor());
    }
    $('input[name=pregnancy_radio], input[name=parentPregnancy_radio], input[name=late_radio], input[name=parentLate_radio]').on('change', showPregnancies);
    // "Ces enfants ont-ils le même autre parent ?": from two children
    function showSameParent() { $('#sameParent_div').toggle(hotChildren.countRows() > 1); hotChildren.refresh(); }
    $('input[name=sameParent_radio]').on('change', showSameParent);
    hotChildren.addHook('afterChange', function (changes, source) { if (source === 'loadData') showSameParent(); });
    showSameParent();
    $('#dbirth').on('change blur', showPregnancies);
    function addNote(r, text) { r.comment = isEmpty(r.comment) ? text : r.comment + ', ' + text; }

    function untypedCancer(dx) { return L('ui_untyped_cancer') + (isEmpty(dx) ? '' : ' (' + String(dx).trim() + ')'); }

    function relativeForPedigree(r) {
        if (impossibleAge(r.Age)) { toCheck(r, L(r.Deceased == '1' ? 'ui_f_age_death' : 'ui_f_age'), r.Age); r.Age = null; }
        if (impossibleYear(r.Yob)) { toCheck(r, L('ui_f_yob'), r.Yob); r.Yob = null; }
        ['1', '2'].forEach(function (k) {
            // (without the cancer chosen, what was typed is in the comment already: untypedCancer)
            if (r.K1 !== '1' || (k === '2' && r.K2 !== '1') || isEmpty(r['Disease' + k]) || !impossibleDiagnosis(r['Dx' + k], r.Yob)) return;
            toCheck(r, L('ui_f_dx'), r['Dx' + k], diseaseText(r['Disease' + k]));
            r['Dx' + k] = null;
        });
        if (!isEmpty(r.AgeP)) addNote(r, L(r.Deceased == '1' ? 'ui_note_death' : 'ui_note_age').replace('%V', function () { return precise(r.AgeP); }));
        if (r.K1 === '1') ['1', '2'].forEach(function (k) {
            if (isEmpty(r['Dx' + k + 'P']) || isEmpty(r['Disease' + k]) || (k === '2' && r.K2 !== '1')) return;
            addNote(r, onsetNote(r['Dx' + k + 'P'], r.K2 === '1' && r['Disease' + k]));
        });
        if (r.K1 === '1') {
            var d1 = diagnosisFrom(r.Dx1, r.Yob);
            if (d1.age !== undefined) r.Age1 = d1.age;
            if (d1.year !== undefined) r.Year1 = d1.year;
            yearGiven(r, r.Disease1, r.Dx1);
            // "Oui" without the cancer chosen: said in the comment, not lost
            if (isEmpty(r.Disease1)) { addNote(r, untypedCancer(r.Dx1)); delete r.Age1; delete r.Year1; }
        } else {
            delete r.Disease1;
            if (r.K1 === '?') addNote(r, L('ui_unknown_cancer'));
            if (r.K1 === '0') r[general ? 'no_disease' : 'no_cancer'] = true;       // "Non": told as such by the clinical history
        }
        if (r.K1 === '1' && r.K2 === '1') {
            var d2 = diagnosisFrom(r.Dx2, r.Yob);
            if (d2.age !== undefined) r.Age2 = d2.age;
            yearGiven(r, r.Disease2, r.Dx2);
        } else { delete r.Disease2; }
        if (r.Sex !== 'M' && r.Sex !== 'F') { r.Sex = 'U'; r.ongoing = false; }    // not known, not a pregnancy
        if (!isEmpty(r.Age) && (r.AgeAbout === '1' || (String(r.AgeAuto) === String(r.Age) && r.Deceased != '1'))) r.age_approx = String(r.Age);
        if (!isEmpty(r.YobAuto) && String(r.YobAuto) === String(r.Yob) && r.Deceased != '1') r.yob_from_age = String(r.Yob);
        ['K1', 'K2', 'Dx1', 'Dx2', 'NameAuto', 'AgeP', 'Dx1P', 'Dx2P', 'AgeAbout', 'YobAuto', 'AgeAuto'].forEach(function (k) { delete r[k]; });
        return r;
    }

    // "début à 3 mois", "épilepsie : début à 3 mois" when there are two diseases
    function onsetNote(said, disease) { return (disease ? diseaseText(disease) + L('ui_colon') : '') + L('ui_note_dx').replace('%V', function () { return precise(said); }); }

    // the patient's own cancers, as Disease1 / Age1, Disease2 / Age2...
    window.patientCancers = function () {
        if (!$('input[name=cancer_radio]:checked').length) return {cancer_unanswered: true};
        if ($('input[name=cancer_radio]:checked').val() !== 'cancer_Yes') return general ? {no_disease: true} : {no_cancer: true};
        var out = {}, k = 0, iy = indexYob(), untyped = '', notes = [], all = hotCancer.getSourceData();
        all.forEach(function (r) {
            if (isEmpty(r.Cancer)) { if (!isEmpty(r.Dx)) untyped = untypedCancer(r.Dx); return; }
            k++;
            if (impossibleDiagnosis(r.Dx, iy)) { toCheck(out, L('ui_f_dx'), r.Dx, diseaseText(r.Cancer)); r.Dx = null; }
            var d = diagnosisFrom(r.Dx, iy);
            out['Disease' + k] = r.Cancer;
            out['Age' + k] = d.age !== undefined ? d.age : null;
            yearGiven(out, r.Cancer, r.Dx);
            if (!isEmpty(r.DxP)) notes.push(onsetNote(r.DxP, all.length > 1 && r.Cancer));
        });
        // "Oui" without the cancer chosen (js/main_front.js, createPed: with the comment)
        if (!k || untyped) notes.push(untyped || untypedCancer(''));
        if (notes.length) out.cancerNote = notes.join(', ');
        return out;
    };

    /* ---------- patient's own section ---------- */

    maskBirthDate();
    function checkBirth() {
        var v = $('#dbirth').val() || '', bad = /\d/.test(v) && indexYob() === null;
        $('#dbirth_msg').text(bad ? msg('ui_v_dbirth') : '').toggle(bad);
        $('#dbirth').toggleClass('pt-invalid', bad);
    }
    $('#dbirth').on('change blur', function () { checkBirth(); refreshAll(); });

    $("#cancer_table_div").hide();
    $('input[type=radio][name=cancer_radio]').on('change', function () {
        $("#cancer_table_div").toggle($(this).val() === 'cancer_Yes');
    });

    /* ---------- cancer list ---------- */

    var selectedRow, selectedColumn, hotSelectedTable;

    var dialogCancerList = $( "#cancerList2" ).dialog({
        autoOpen: false,
        classes: {
            "ui-dialog": "custom-background",
            "ui-dialog-titlebar": "custom-theme",
            "ui-dialog-title": "custom-theme text-center",
            "ui-dialog-content": "custom-background",
            "ui-dialog-buttonpane": "custom-background"
        },
        width: ($(window).width() > 400 ? 260 : $(window).width()- 30),
        maxHeight: 700,
        title: L('ui_cancer_list'),
    });

    // The list of cancers, then "Autre, précisez :" where the patient types the cancer
    // (e.g. "lymphome"). The typed words are stored as the cancer, as in the tool.
    function buildCancerList() {
        var html = "<form><fieldset>";
        diseases = general ? lang.ui_general_list : onco_full();
        $.each(diseases, function (k) {
            html += "<div class='form-check'><label class='form-check-label font-normal'>"
                + "<input type='radio' class='form-check-input' name='cancerListradio' value='" + diseases[k] + "'> "
                + capitaliseFirstLetter(cleanDiseaseText(diseases[k])) + "</label></div>";
        });
        html += "<div class='other-cancer'>"
            + "<label for='other_cancer_input' class='font-normal'>" + L('ui_other_specify') + "</label>"
            + "<div class='other-cancer-row'>"
            + "<input type='text' id='other_cancer_input' class='form-control' autocomplete='off' maxlength='60' placeholder='" + L('ui_other_example') + "'>"
            + "<button type='button' id='other_cancer_ok' class='btn btn-primary'>OK</button>"
            + "</div></div></fieldset></form>";
        dialogCancerList.html(html);
    }
    buildCancerList();

    window.openDialogCancerList = function (SelectedSex) {
        var ovary = onco_full()[2], prostate = onco_full()[3], uterus = onco_full()[8];
        $('input[name=cancerListradio][value=' + ovary + ']').attr("disabled", SelectedSex == 'M');
        $('input[name=cancerListradio][value=' + uterus + ']').attr("disabled", SelectedSex == 'M');
        $('input[name=cancerListradio][value=' + prostate + ']').attr("disabled", SelectedSex == 'F');
        // a cancer typed before is shown in the "Autre" field, ready to be corrected
        var current = hotSelectedTable ? hotSelectedTable.getDataAtRowProp(selectedRow, selectedColumn) : null;
        var typed = !isEmpty(current) && (general ? lang.ui_general_list : onco_full()).indexOf(current) < 0 && current !== 'Autre';
        $('#other_cancer_input').val(typed ? current : '');
        dialogCancerList.dialog( "open" );
    };

    function chooseCancer(cancerType) {
        if (!isEmpty(cancerType) && hotSelectedTable) hotSelectedTable.setDataAtRowProp(selectedRow, selectedColumn, cancerType);
        $('input[name="cancerListradio"]:checked').prop('checked', false);
        dialogCancerList.dialog( "close" );
    }
    dialogCancerList.on("click", 'input[name="cancerListradio"]', function () { chooseCancer($(this).val()); });
    function chooseOther() {
        var text = String($('#other_cancer_input').val() || '').replace(/\s+/g, ' ').trim();
        if (!text) { $('#other_cancer_input').focus(); return; }   // nothing typed: the list stays open
        chooseCancer(text);
    }
    dialogCancerList.on("click", '#other_cancer_ok', chooseOther);
    dialogCancerList.on("keydown", '#other_cancer_input', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); chooseOther(); }
    });

    [hotCancer].concat(allRelatives()).forEach(function (t) {
        t.addHook('afterSelectionEndByProp', function (row, column) {
            selectedRow = row; selectedColumn = column; hotSelectedTable = t;
            var sex = t === hotCancer ? $('input[name="index_sex"]:checked').val() : t.getDataAtRowProp(row, 'Sex');
            openDialogCancerList(sex);
        });
    });

    /* ---------- live pedigree ---------- */

    // The drawing is a preview of the answers: it cannot be edited (a person added on
    // the drawing would vanish at the next change of the questionnaire).
    opts.edit = false;
    opts.preview = true;
    // drawn as in the tool; the picture has the legend too. "Vous" until the patient types a name: on the drawing only, the
    // file for the doctor says "Consultant(e)"
    $.extend(opts, ptree.screen_look(), {show_legend: true, pregnancy_mark: false, name_seen: function () { return L('ui_you'); }});

    // the legend of the diseases, under the drawing: there is no free corner for it in a small drawing
    window.showPatientLegend = function () {
        var box = $('#pedigree_legend').empty(), entries = ptree.legend_entries(opts).filter(function (e) { return !e.letter && !e.mark; });
        entries.forEach(function (e) {
            var swatch = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            var colour = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            swatch.setAttribute('aria-hidden', 'true');
            colour.setAttribute('width', '100%');
            colour.setAttribute('height', '100%');
            colour.style.fill = e.fill;
            swatch.appendChild(colour);
            $('<li></li>').append(swatch, $('<span></span>').text(e.label)).appendTo(box);
        });
        box.attr('aria-label', L('legend_title')).toggle(entries.length > 0);
    };
    var drawTimer = null;
    function schedulePedigree() {
        clearTimeout(drawTimer);
        drawTimer = setTimeout(function () {
            if (!document.getElementById('export_checks').hidden) listChecks();        // corrected, or in the other language
            if (window.drawPatientPedigree) drawPatientPedigree();
        }, 300);
        keepAnswers();
        // an answer changed since: the file saved is no longer the last one
        if (savedFile && savedKey !== null && savedKey !== answersKey()) { savedFile = null; showSaved(); }
    }

    /* ---------- the answers kept in the tab ---------- */

    // A page reloaded, or closed by the phone while the patient looks something up, no longer loses the answers. They
    // are kept by the browser for this tab only (sessionStorage), as the tool does, and erased with it.
    var ANSWERS = 'patient_answers', TABLES = ['hotCancer', 'hotLosses', 'hotParentLosses', 'hotChildren', 'hotSiblings', 'hotParents', 'hotGpp', 'hotGpm', 'hotFatherSiblings', 'hotMotherSiblings'];
    var FIELDS = ['civil_last', 'civil_first', 'dbirth', 'form_id_comment', 'losses_input', 'parentLosses_input', 'pregnancy_input', 'parentPregnancy_input'], QUESTIONS = ['index_sex', 'cancer_radio', 'related_radio', 'pregnancy_radio', 'parentPregnancy_radio', 'late_radio', 'parentLate_radio', 'sameParent_radio'].concat(Object.keys(groups).map(function (g) { return g + '_radio'; }));
    var restoring = false, blank = null, downloaded = null;
    function answers() {
        var a = {fields: {}, questions: {}, tables: {}};
        FIELDS.forEach(function (id) { a.fields[id] = $('#' + id).val(); });
        QUESTIONS.forEach(function (n) { a.questions[n] = $('input[name="' + n + '"]:checked').val() || null; });
        TABLES.forEach(function (t) { a.tables[t] = window[t].getSourceData(); });
        return a;
    }
    function answersKey() { return JSON.stringify(answers()); }
    function keepAnswers() {
        if (restoring || blank === null) return;
        try {
            var now = answersKey();
            if (now === blank) sessionStorage.removeItem(ANSWERS);
            else sessionStorage.setItem(ANSWERS, JSON.stringify({lang: window.GT_LANG, names: defaultNames, consultation: patientConsultation(), answers: JSON.parse(now)}));
        } catch (e) { /* no storage: as before */ }
    }
    function restoreAnswers() {
        var kept = null;
        try { kept = JSON.parse(sessionStorage.getItem(ANSWERS)); } catch (e) {}
        if (!kept || !kept.answers) return;
        restoring = true;
        try {
            var a = kept.answers;
            if (kept.consultation && kept.consultation !== patientConsultation()) setConsultation(kept.consultation === 'generale');
            FIELDS.forEach(function (id) { if (a.fields[id]) $('#' + id).val(a.fields[id]); });
            QUESTIONS.forEach(function (n) { if (a.questions[n]) $('input[name="' + n + '"][value="' + a.questions[n] + '"]').prop('checked', true).trigger('change'); });
            TABLES.forEach(function (t) { if (Array.isArray(a.tables[t]) && (a.tables[t].length || !/^hot(?:Cancer|Losses|ParentLosses)$/.test(t))) window[t].loadData(a.tables[t]); });
            Object.keys(groups).forEach(function (g) {
                var n = window[groups[g].table].countRows();
                if (n) $('#' + g + '_input').val(n);
                $('#' + g + '_table_div').toggle(n > 0 && a.questions[g + '_radio'] === g + '_Yes');
            });
            if (kept.lang !== window.GT_LANG && kept.names) { defaultNames = kept.names; window.onLanguageChanged(); }
        } finally { restoring = false; }
        checkBirth();
        showPregnancies();
        refreshAll();
    }
    // the last answer typed, when the phone puts the page away
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') keepAnswers(); });
    window.addEventListener('pagehide', keepAnswers);
    // closing the tab erases the answers: a question first, while they are not in a file
    var clearing = false;
    window.addEventListener('beforeunload', function (e) {
        if (clearing || blank === null) return;
        var now = answersKey();
        if (now === blank || now === downloaded) return;
        e.preventDefault(); e.returnValue = 'Sure?';
    });
    $('#patient_clear').on('click', function () {
        if (!confirm(L('ui_clear_confirm'))) return;
        clearing = true; blank = null;
        try { sessionStorage.removeItem(ANSWERS); } catch (e) {}
        gtHistory.forget(opts);         // the family drawn from them
        // Firefox puts back what was in the fields of a page reloaded: emptied first
        $('input, textarea, select').each(function () {
            if (/^(checkbox|radio)$/.test(this.type)) this.checked = false;
            else if (!/^(button|submit|reset|hidden|file)$/.test(this.type)) this.value = '';
            this.autocomplete = 'off';
        });
        window.location.reload();
    });
    /* ---------- the answers to check, when the file is asked for ---------- */

    // The messages under the fields may be in a part that is folded: the first click on the download lists them, each with a
    // button to its field, and "Télécharger quand même". Nothing is imposed: what cannot be true is in the comment of the file.
    var sendAnyway = false;
    function answersToCheck() {
        checkBirth();
        var column = document.getElementById('questionnaire_col');
        return $(column).find('.pt-msg').not('#index_sex_msg').filter(function () {
            if (!this.textContent) return false;
            // not in a part answered "Non" since, nor in a field hidden; folded does not count
            for (var e = this; e !== column; e = e.parentElement)
                if (!e.classList.contains('panel-collapse') && getComputedStyle(e).display === 'none') return false;
            return true;
        }).map(function () {
            // <table>-r<row>-<field>-field (js/person-table.js): the name on the card; the patient's own fields have none
            var at = /^(.+)-r(\d+)-/.exec(this.parentElement.id), field = this.parentElement.querySelector('input');
            var table = at && allRelatives().filter(function (t) { return t.id === at[1]; })[0];
            var who = table ? table.getDataAtRowProp(Number(at[2]), 'Name') : L('ui_you');
            var label = this.id === 'dbirth_msg' ? L('ui_dbirth') : $(this.parentElement).find('.pt-label, label').first().text();
            return {field: field, text: unbroken(who + ', ' + label.charAt(0).toLowerCase() + label.slice(1) + ' ' + asTyped(field.value) + L('ui_colon') + this.textContent)};
        }).get();
    }
    // French: no line ends between a quotation mark or a colon and its word
    function unbroken(text) { return text.replace(/« /g, '«\u00a0').replace(/ ([»:])/g, '\u00a0$1'); }
    function showField(field) {
        var part = field.closest('.panel-collapse'), go = function () {
            field.focus({preventScroll: true});
            field.scrollIntoView({behavior: 'smooth', block: 'center'});
        };
        if (part.classList.contains('in')) return go();
        $(part).one('shown.bs.collapse', go).collapse('show');
    }
    // the list written again; false, and hidden, when there is nothing to check
    function listChecks() {
        var box = $('#export_checks').empty(), list = answersToCheck();
        box.prop('hidden', !list.length);
        if (!list.length) return false;
        $('<p></p>').text(L(list.length > 1 ? 'ui_checks' : 'ui_check').replace('%N', list.length)).appendTo(box);
        var lines = $('<ul></ul>').appendTo(box);
        list.forEach(function (a) {
            $('<li></li>').append($('<span></span>').text(a.text),
                $('<button type="button" class="btn btn-default btn-sm"></button>').text(L('ui_correct')).attr('aria-label', L('ui_correct') + L('ui_colon') + a.text)
                    .on('click', function () { showField(a.field); })).appendTo(lines);
        });
        $('<button type="button" id="export_anyway" class="btn btn-default"></button>').text(L('ui_send_anyway')).on('click', function () {
            sendAnyway = true;
            document.getElementById('exportPatientFile').click();
            sendAnyway = false;
            box.prop('hidden', true);
            schedulePedigree();
        }).appendTo(box);
        return true;
    }
    // The file is saved: a phone does not always show it. Its name, the folder, what to do next, and the button that
    // opens the share sheet of the phone where a file of this kind can be shared (nothing is sent by the page itself)
    var savedFile = null, savedKey = null;
    function showSaved() {
        var box = $('#export_saved').empty().prop('hidden', !savedFile);
        if (!savedFile) return;
        $('<p></p>').text(L('ui_saved').replace('%F', function () { return savedFile.name; })).appendTo(box);
        $('<div></div>').text(L('ui_saved_next')).appendTo(box);
        var file = null;
        try {
            file = new File([savedFile.text], savedFile.name, {type: 'application/json'});
            if (!navigator.share || !navigator.canShare || !navigator.canShare({files: [file]})) file = null;
        } catch (e) { file = null; }
        if (file) $('<button type="button" id="share_file" class="btn btn-default" style="margin-top: 10px;"></button>').text(L('ui_share')).on('click', function () {
            navigator.share({files: [file]}).catch(function () {});       // closed without sharing
        }).appendTo(box);
    }
    window.patientFileSaved = function (name, text) {
        savedFile = {name: name, text: text};
        savedKey = answersKey();
        showSaved();
        document.getElementById('export_saved').scrollIntoView({behavior: 'smooth', block: 'nearest'});
    };
    $(document).on('gtLanguage', function () {
        if (!savedFile) return;
        savedKey = null;          // the names of the relatives change with the language: the answers do not
        setTimeout(function () { savedKey = answersKey(); showSaved(); }, 0);
    });
    function askChecks() {
        if (!listChecks()) return false;
        var box = document.getElementById('export_checks');
        if (window.drawPatientPedigree) drawPatientPedigree();        // on a wide screen, the drawing leaves it the room
        box.focus({preventScroll: true});
        box.scrollIntoView({behavior: 'smooth', block: 'nearest'});
        return true;
    }

    // a download asked for just after an answer: the family drawn with it first (the last answer was not in the file)
    document.addEventListener('click', function (e) {
        var button = e.target.closest && e.target.closest('#exportPatientFile, #png_download');
        if (!button) return;
        clearTimeout(drawTimer);
        if (window.drawPatientPedigree) drawPatientPedigree();
        if (button.id !== 'exportPatientFile') return;
        // the sex of the patient is not guessed: asked for before the file is made
        if (!$('input[name="index_sex"]:checked').length) {
            e.preventDefault(); e.stopPropagation();
            $('#index_sex_msg').text(L('ui_need_sex')).show();
            $('#collapse1').collapse('show');
            document.getElementById('index_id_sex_0').focus({preventScroll: true});
            document.getElementById('index_sex_msg').scrollIntoView({behavior: 'smooth', block: 'center'});
            return;
        }
        if (!sendAnyway && askChecks()) { e.preventDefault(); e.stopPropagation(); return; }
        downloaded = answersKey();
    }, true);
    $('input[name="index_sex"]').on('change', function () { $('#index_sex_msg').hide(); });
    [hotCancer, hotLosses, hotParentLosses].concat(allRelatives()).forEach(function (t) { t.addHook('afterChange', schedulePedigree); });
    $('#questionnaire_col').on('change input', 'input, textarea, select', schedulePedigree);
    $(window).on('resize', schedulePedigree);
    $(window).on('load', schedulePedigree);
    schedulePedigree();

    $('#show_pedigree').on('click', function () {
        document.getElementById('live_pedigree').scrollIntoView({behavior: 'smooth', block: 'start'});
    });
    // further down the page, its icon only: the whole button covered the end of a question, and "Suite : …"
    $(window).on('scroll', function () { $('#show_pedigree').toggleClass('pedigree-icon', $(window).scrollTop() > 200); });
    // the button is not needed (and would hide the download buttons) once the pedigree is in view
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
            $('#show_pedigree').toggleClass('pedigree-in-view', entries[0].isIntersecting);
        }).observe(document.getElementById('live_pedigree'));
    }

    /* ---------- language switch ---------- */

    // After a language switch: field labels of the cards, and default names nobody has changed
    var defaultNames = null;
    function currentDefaultNames() {
        return {
            hotParents: [lang.ui_name_father, lang.ui_name_mother],
            hotGpp: myDataGpp.map(function (r) { return r.Name; }),
            hotGpm: myDataGpm.map(function (r) { return r.Name; })
        };
    }
    // the cancers and the diseases chosen in the list, in the other language ("cancer_sein" <-> "breast_cancer", "surdité" <->
    // "hearing loss"). The two lists of cancers are not in the same order: by pairs (as CANCER_KEYS, js/text-family.js)
    var CANCER_PAIRS = [['cancer_sein', 'breast_cancer'], ['cancer_sein2', 'breast_cancer2'], ['cancer_ovaire', 'ovarian_cancer'], ['cancer_prostate', 'prostate_cancer'],
        ['cancer_pancréas', 'pancreatic_cancer'], ['cancer_colon', 'colon_cancer'], ['cancer_estomac', 'stomach_cancer'], ['cancer_poumon', 'lung_cancer'], ['cancer_utérus', 'uterus_cancer'],
        ['cancer_rein', 'kidney_cancer'], ['cancer_foie', 'liver_cancer'], ['mélanome', 'melanoma'], ['cancer_orl', 'head_cancer']];
    var GENERAL_PAIRS = GENERAL_DISEASES;       // (js/main.js: the tool reads the file in either language)
    window.patientDiseasePairs = {cancer: CANCER_PAIRS, general: GENERAL_PAIRS};
    function diseasesInLanguage() {
        var to = window.GT_LANG === 'eng' ? 1 : 0, pairs = CANCER_PAIRS.concat(GENERAL_PAIRS);
        [hotCancer].concat(allRelatives()).forEach(function (t) {
            t.getSourceData().forEach(function (r, i) {
                ['Cancer', 'Disease1', 'Disease2'].forEach(function (k) {
                    var pair = pairs.filter(function (p) { return p[1 - to] === r[k]; })[0];
                    if (pair) t.setDataAtRowProp(i, k, pair[to], 'language');
                });
                // "environ 45 ans", "8 mois"
                Object.keys(PRECISE).forEach(function (k) {
                    if (isEmpty(r[PRECISE[k]])) return;
                    var said = unitsInLanguage(r[PRECISE[k]], window.GT_LANG);
                    if (said !== r[PRECISE[k]]) t.setDataAtRowProp(i, PRECISE[k], said, 'language');
                });
            });
        });
    }
    // the colours of the drawing: those of the cancers under their new names, and a disease chosen keeps its own
    function coloursInLanguage() {
        var to = window.GT_LANG === 'eng' ? 1 : 0, all = $.extend(true, [], DEFAULT_DISEASES);
        (opts.diseases || []).forEach(function (d) {
            var pair = CANCER_PAIRS.concat(GENERAL_PAIRS).filter(function (p) { return p[1 - to] === d.type || p[to] === d.type; })[0], type = pair ? pair[to] : d.type;
            if (type === 'polypes' || type === 'polyps' || all.some(function (x) { return x.type === type; })) return;
            all.push({type: type, colour: d.colour});
        });
        opts.diseases = all;
    }
    window.onLanguageChanged = function () {
        consultationTexts();        // the texts of the other language
        populateText();
        showNext();
        diseasesInLanguage();
        coloursInLanguage();
        [hotCancer, hotLosses, hotParentLosses].concat(allRelatives()).forEach(function (t) { t.updateHeaders([]); });
        Object.keys(groups).forEach(function (g) {
            renumber(window[groups[g].table], g, 'language');
        });
        var fresh = currentDefaultNames(), tables = {hotParents: hotParents, hotGpp: hotGpp, hotGpm: hotGpm};
        Object.keys(tables).forEach(function (k) {
            fresh[k].forEach(function (name, i) {
                if (defaultNames && tables[k].getDataAtRowProp(i, 'Name') === defaultNames[k][i])
                    tables[k].setDataAtRowProp(i, 'Name', name, 'language');
            });
        });
        defaultNames = fresh;
        dialogCancerList.dialog('option', 'title', L('ui_cancer_list'));
        buildCancerList();
        schedulePedigree();
    };
    // the other consultation: the answers are kept, the questions change
    function setConsultation(isGeneral) {
        if (general === isGeneral) return;
        general = isGeneral;
        consultationTexts();
        populateText();
        showPregnancies();
        refreshAll();
        dialogCancerList.dialog('option', 'title', L('ui_cancer_list'));
        buildCancerList();
        try {
            var q = new URLSearchParams(window.location.search);
            if (general) q.set('consultation', 'generale'); else q.delete('consultation');
            history.replaceState(history.state, '', window.location.pathname + (q.toString() ? '?' + q : '') + window.location.hash);
        } catch (e) {}
        schedulePedigree();
    }
    $('input[name="consultation"]').on('change', function () { setConsultation(this.value === 'generale'); });

    // "Suite : Vos enfants", at the end of each part: the next one opened, its title in view
    $('#accordion > .panel').each(function () {
        var next = $(this).next('.panel');
        if (!next.length) return;
        $('<button type="button" class="btn btn-default pq-next"></button>').appendTo($(this).find('.panel-body').first()).on('click', function () {
            next.find('.panel-collapse').one('shown.bs.collapse', function () { next[0].scrollIntoView({behavior: 'smooth', block: 'start'}); });
            next.find('.panel-title a').trigger('click').trigger('focus');
        });
    });
    function showNext() {
        $('.pq-next').each(function () { $(this).text(L('ui_next') + ' ' + L($(this).closest('.panel').next('.panel').find('.panel-title .lang').attr('id'))); });
    }

    defaultNames = currentDefaultNames();
    if (general && window.populateText) populateText();     // else js/populate-text.js does it, just after
    showNext();
    showPregnancies();
    blank = answersKey();
    restoreAnswers();
    schedulePedigree();
});
