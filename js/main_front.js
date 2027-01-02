// define column to display
var cols = [
    // {data: 'FamID'}, 
    {data: 'Name'},
    {data: 'IndivID'},
    {data: 'FathID'},
    {data: 'MothID'},
    {data: 'Sex',
    type: 'dropdown',
    source: ['M','F','U']}, 
    // {
    // data: 'Affected',
    // type: 'checkbox',
    // checkedTemplate: '2',
    // uncheckedTemplate: '1'
    // },
    {
    data: 'Deceased',
    type: 'checkbox',
    checkedTemplate: '1',
    uncheckedTemplate: '0'
    }, {
    data: 'Age',
    type: 'numeric',
    expand: function (v) { return {Age: ageCell(v)}; }     // "72 ans" -> 72 (js/main.js)
    }, {
    data: 'Yob',   // a year or a full date (js/main.js)
    type: 'numeric',
    display: birthCellText,
    expand: birthCellChanges
    }, {
    data: 'Option',
    type: 'dropdown',
    source: optionList()
    }, {
    data: 'Disease1',
    renderer: autRenderer,
    expand: function (v) { return {Disease1: diseaseCell(v)}; }   // "Cancer du sein" -> the cancer of the list (js/main.js)
    }, {
    data: 'Age1',
    type: 'numeric',
    expand: function (v) { return {Age1: ageCell(v)}; }     // "72 ans" -> 72 (js/main.js)
    }, {
    data: 'Disease2',
    renderer: autRenderer,
    expand: function (v) { return {Disease2: diseaseCell(v)}; }   // "Cancer du sein" -> the cancer of the list (js/main.js)
    }, {
    data: 'Age2',
    type: 'numeric',
    expand: function (v) { return {Age2: ageCell(v)}; }     // "72 ans" -> 72 (js/main.js)
    }, {
    data: 'Disease3',
    renderer: autRenderer,
    expand: function (v) { return {Disease3: diseaseCell(v)}; }   // "Cancer du sein" -> the cancer of the list (js/main.js)
    }, {
    data: 'Age3',
    type: 'numeric',
    expand: function (v) { return {Age3: ageCell(v)}; }     // "72 ans" -> 72 (js/main.js)
    }, {
    data: 'comment',
    type: 'text'
    }
];

//Boadicea supp. cols 
var colsOnco = [
    //{data: 'Ashkn', type: 'numeric'},
    ];
colsOnco=cols.concat(colsOnco);

//define dynamically diseases cols
var colsDiseases = [];
for (var j = 0; j < cols.length; j++) {
    if (cols[j].data.indexOf("Disease") !== -1) {
        colsDiseases.push(cols[j].data);
    };
};

var colsAges = [];
for (var j = 0; j < colsDiseases.length; j++) {
    colsAges.push("Age"+(j+1));
};

// autRenderer with onco
var set = false;
function autRenderer(instance, td, row, col, prop, value, cellProperties) {
    //add onco diseases (if not included)
    let index;
    for (var i = 0; i < onco_full().length; i++) {
        index = diseases.indexOf(onco_full()[i]);
        if (index == -1) {
            diseases.push(onco_full()[i]);
        }
    };
    
    //add new value to disease list
    let val = value;
    if(typeof val != 'undefined' & val != '' & val != null & !diseases.includes(val)) {
        diseases.push(val);
    }

    //Update cell properties
    DataGrid.renderText.apply(this, arguments);
};

//autRenderer without onco
function autRenderer2(instance, td, row, col, prop, value, cellProperties) {
    //remove onco diseases (if any)
    let index;
    for (var i = 0; i < onco_full().length; i++) {
        index = diseases.indexOf(onco_full()[i]);
        if (index > -1) {
            diseases.splice(index, 1);
        }
    };

    //add new value to disease list
    let val = value;
    if(typeof val != 'undefined' & val != '' & val != null & !diseases.includes(val)) {
        diseases.push(val);
    }

    //Update cell properties
    DataGrid.renderText.apply(this, arguments);
};

//-----------------------------------

//---The drawing: its options (js/pedigree.js)---

var opts = {
    'targetDiv': 'pedigree',
    'btn_target': 'pedigree_history',
    'history': /\/patient\.html$/.test(window.location.pathname) ? 'patient' : undefined,       // its own family, not the one of the tool open in the same tab
    'width': ($(window).width() > 450 ? 1100 : $(window).width()- 30), //900 (tool page: the width of its column, below)
    'height': 500,
    'symbol_size': 30,
    'edit': true,
    'node_menu': true,          // a click on a person opens the floating menu (js/node-menu.js)
    'zoomIn': .8,
    'zoomOut': 3.,
    'font_size': '0.75em',
    'labels': ['stillbirth', 'ectopic', 'assigned_sex', 'age', 'yob', 'comment', 'dbirth', 'civil_name', 'gene_tests', 'normal_workup', 'oncology'],
    'diseases': $.extend(true, [], DEFAULT_DISEASES),
    'DEBUG': new URLSearchParams(window.location.search).has('debug')};

// Tool page: the drawing takes the width of its column (wider screen, wider drawing) and the
// height of the window, and the editor of a person opens docked on its right (#pedigree_side).
// The size follows the window and the opening or closing of the editor; the drawing is not
// built again for that: only the size of the SVG changes (its background is 100 % of it).
var PedigreeArea = (function () {
    var area = document.getElementById('pedigree_area');
    if (!area) return null;
    function width() {
        var w = $('#pedigrees').width();
        return Math.max(280, Math.floor(w || ($(window).width() - 30)));
    }
    function height() {
        // the drawing mode (js/view-settings.js): the pedigree alone, down to the bottom of the window
        if (window.gtView && gtView.drawMode()) return gtView.drawingHeight();
        // as tall as the window allows, the toolbar and the buttons below the drawing in view
        return Math.max(500, Math.min(1100, Math.floor(window.innerHeight - 150)));
    }
    function resize(o) {
        o = o || window.opts;
        if (!o) return;
        o.width = width();
        o.height = height();
        if (gtToolbar.isFullscreen && gtToolbar.isFullscreen()) return;
        var svg = $('#' + o.targetDiv + ' > svg');
        if (!svg.length) return;
        var before = +svg.attr('width');
        svg.attr('width', o.width).attr('height', o.height);
        // the panel took room on the right: the person being edited stays in view
        if (before > o.width) keepInView(o);
        if (window.NodeMenu) NodeMenu.reposition();
    }
    // the person shown in the editor, moved left if the narrower drawing hides him/her
    function keepInView(o) {
        var name = $('#id_name').val();
        if (!name) return;
        var svg = d3.select('#' + o.targetDiv).select('svg');
        var g = $('#' + o.targetDiv + ' .diagram > g').filter(function () {
            return this.__data__ && this.__data__.data && this.__data__.data.name === name;
        }).get(0);
        if (!g || svg.empty()) return;
        var t = d3.zoomTransform(svg.node()), d = g.__data__;
        var x = t.applyX(d.x), margin = 3 * o.symbol_size * t.k;
        var dx = Math.min(0, o.width - margin - x);
        if (dx < 0) gtZoom.setTransform(o, d3.zoomIdentity.translate(t.x + dx, t.y).scale(t.k));
    }
    var timer = null;
    $(window).on('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
            resize();
            // a smaller window: the family fitted again unless the user placed it
            var o = window.opts;
            if (o && !gtZoom.userMoved && !gtZoom.fitsInView(o)) gtZoom.fit(o, 0, 1);
        }, 120);
    });
    return {
        width: width, height: height, resize: resize,
        // the editor opened or closed in the panel
        dock: function (open) {
            $(area).toggleClass('gt-side-open', !!open);
            var o = window.opts, was = o && o.width;
            resize();
            if (!o || o.width === was || gtZoom.userMoved || !$('#' + o.targetDiv + ' > svg').length) return;
            // the whole family in the room left, unless the user moved or zoomed the drawing: always in the drawing mode; in the
            // page when a part of it went under the record, and once the record is closed (people added meanwhile left it aside)
            var draw = window.gtView && gtView.drawMode();
            if (draw || (!o.a4 && (!open || !gtZoom.fitsInView(o)))) {
                gtZoom.fit(o, 0, 1);
                if (window.NodeMenu) NodeMenu.reposition();
            }
        }
    };
})();
// the drawing as the menu Affichage sets it (js/view-settings.js): generation numbers, birth order, legend…
if (window.gtView && gtView.drawing) $.extend(opts, gtView.drawing(), gtView.look());
if (PedigreeArea) {
    opts.width = PedigreeArea.width();
    opts.height = PedigreeArea.height();
    opts.editor_dock = '#pedigree_side';      // js/nodes.js: a click on a person opens the editor there
}

// Format A4 and labels of the drawing (tool page): the user's last choice, kept in the browser
var A4_PREFS_KEY = 'genetree_a4';
var A4_SCREEN = {compact: false, name_below: false, symbol_size: 30, hgap: 1.0, vgap: 3.0,
                 family_gap: 2.2, couple_gap: 1.2, name_wrap: 10};      // the usual drawing, restored when A4 is turned off
if (document.getElementById('a4_toggle')) {
    try {
        var a4prefs = JSON.parse(localStorage.getItem(A4_PREFS_KEY) || '{}');
        opts.a4 = !!a4prefs.a4;
        // labels of the print and of its preview (Format A4): names unless chosen otherwise; the usual
        // screen drawing always keeps the names (screen_names)
        opts.screen_names = true;
        opts.name_mode = 'name';
        // Numbers were the default before version 2 of these choices, and were saved with any other choice
        // (Format A4, comments): numbers saved then are not a choice of the user.
        if (!(a4prefs.version >= 2) && a4prefs.name_mode === 'number') {
            delete a4prefs.name_mode;
            delete a4prefs.print_legend;
        }
        if (['name', 'number', 'none'].indexOf(a4prefs.name_mode) >= 0) opts.name_mode = a4prefs.name_mode;
        // the names GeneTree gave ("Oncle pat2"): hidden unless the user shows them. They were shown by default
        // before version 3, and saved so with any other choice: not a choice of the user.
        opts.hide_default_names = (a4prefs.version >= 3 && 'hide_default_names' in a4prefs ? !!a4prefs.hide_default_names : true);
        // the legend of the numbers, ticked by default with the numbers
        opts.print_legend = ('print_legend' in a4prefs ? !!a4prefs.print_legend : opts.name_mode === 'number');
        // comments on the drawing: shown unless the user hid them
        opts.show_comments = ('show_comments' in a4prefs ? !!a4prefs.show_comments : true);
    } catch (e) {}
}

// the colours of the diseases of the file being loaded ({type: colour}), used by loadFromObj
var fileColours = null;

//---Load table functions ---
$(document).ready(function() {
    // The family shown as it was last saved (JSON, folder) or loaded: another one takes its place without a question
    // when nothing has changed since. Kept for the tab, so that a reload does not forget it.
    var SAVED = 'genetree_saved';
    function familyKey(rows) {
        return JSON.stringify(rows.map(function (r) {
            let out = {};
            Object.keys(r).sort().forEach(function (k) { if (!['level', 'Affected', 'Position'].includes(k) && r[k] !== null && r[k] !== undefined && r[k] !== '' && r[k] !== false) out[k] = typeof r[k] === 'object' ? r[k] : String(r[k]); });
            return out;
        }));
    }
    familySaved = function () { try { sessionStorage.setItem(SAVED, familyKey(hot.getSourceData())); } catch (e) {} };
    mayReplaceFamily = function () {
        if (typeof hot === 'undefined' || !document.getElementById('dataTable')) return true;
        let now = familyKey(hot.getSourceData()), known = [myDataSafe, myDataExtended1Safe, myDataExtended2Safe].map(function (t) { return familyKey(JSON.parse(t)); });
        try { known.push(sessionStorage.getItem(SAVED)); } catch (e) {}
        return known.includes(now) || window.confirm(lang.replace_family);
    };

    loadFile = function (file, asked) {
        var reader = new FileReader();
        reader.onload = function(event) {
            let data, colours = null, text = event.target.result;
            // files that GeneTree writes and does not read: said as such, not "unreadable"
            let only = window.GeneTreeTextFile && GeneTreeTextFile.isPed(text.trim()) ? 'PED' : /^\s*\{/.test(text) && /"phenopacketSchemaVersion"/.test(text) ? 'Phenopacket'
                : /^IndivID\tName\t/.test(text) ? 'HPO / Orphanet (TSV)' : '';
            if (only) { alert(lang.file_written_only.replace('{file}', () => file.name).replace('{format}', () => only)); return; }
            try {
                if(event.target.result.startsWith("BOADICEA import pedigree file format 4.0")) {
                    data = Formatboadicea(event.target.result);
                } else if(event.target.result.indexOf("##") === 0 && event.target.result.indexOf("CanRisk") !== -1) {
                    //a CanRisk file
                    let canrisk_data = readCanRisk(event.target.result);
                    risk_factors = canrisk_data[0]; //to add as new key
                    content = canrisk_data[1];
                    content = FormatToTable(content);
                    get_risk_factors(content, risk_factors) //add risk_factors as new keys
                    data = content;
                } else if(event.target.result.startsWith("0 HEAD")) { //GEDCOM
                    data = gedCom_to_GeneTree(event.target.result);
                } else {
                    data = JSON.parse(event.target.result);
                    // FHIR R4: a Bundle of FamilyMemberHistory js/fhir.js
                    if (data && !Array.isArray(data) && data.resourceType === 'Bundle') data = gtFhir.fromBundle(data, fhirEnv());
                    // pedigree-mcp 1.x's dataset ({individuals}, conditions as a list): js/genotree-json.js
                    else if (window.gtGenoTree && gtGenoTree.isDataset(data)) {
                        colours = gtGenoTree.coloursOf(data, genoTreeEnv());     // the colours of its diseases
                        data = FormatToTable(gtGenoTree.fromDataset(data, genoTreeEnv()));
                    }
                    else if (!data[0].hasOwnProperty('FathID')) {
                        data = FormatToTable(data);
                    }
                    else colours = takeDiseaseColours(data);        // GeneTree's own file
                }
                if (!data || !data.length) throw new Error('no family member found');
            } catch (e) {
                // the family shown stays as it is
                console.error(e);
                alert(lang.file_unreadable.replace('{file}', () => file.name)
                    // the reason found by GeneTree's own readers (the version of a CanRisk file, a missing column), not the browser's
                    + (e.name === 'Error' && e.message !== 'no family member found' ? '\n' + e.message : ''));
                return;
            }
            if (!asked && !mayReplaceFamily()) return;
            // a file saved on the page in the other language: its cancers and its options in the words of this page
            if (colours) colours = coloursInPageLanguage(colours, data);
            data = rowsInPageLanguage(data);
            $(document).trigger('gtFamilyReplaced');
            // the patient's questionnaire outside cancer genetics, or a family with HPO signs or Orphanet diseases and no cancer:
            // the mode HPO for this family, not kept for the next time
            let hpo = document.getElementById('myCheckHPO');
            if (hpo && !hpo.checked && (data.some(r => r.consultation === 'generale') || outsideCancer(data))) {
                window.gtDemoOpening = true;
                try { hpo.click(); } finally { window.gtDemoOpening = false; }
            }
            hot.loadData(data);
            fileColours = colours;
            try { loadFromHot(); } finally { fileColours = null; } //draw the family
            loadStory(); //load text
            familySaved();
        };
        reader.readAsText(file); //bug ?
    }

    // A file chosen with "Charger" or dropped on the page: a letter (PDF, Word, .txt) goes to the text it is for, the
    // one of the HPO window when it is open, else the free text; any other file is a family.
    var openFile = function (files) {
        var family = function () { loadFile(files[0]); };
        if (!window.GeneTreeTextFile || !document.getElementById('freeText')) return family();     // the pages of docs/
        GeneTreeTextFile.isLetter(files[0]).then(function (letter) {
            if (!letter) return family();
            var hpo = window.GeneTreePhenotypeUI && GeneTreePhenotypeUI.letterTarget();
            if (!hpo && !$('#freeText').is(':visible') && window.gtView) {
                if (gtView.drawMode()) gtView.pop('freetext'); else gtView.set({ freetext: true });
            }
            GeneTreeTextFile.load(files, hpo || freeTextFile);
        }, family);
    };

    //Load functions
    $( "#submitLoad" ).change(function(event) {
        var file = event.target.files[0];
													
        if(file) {
            openFile([file]);
        } else {
            console.error("File could not be read!");
        }
        $("#submitLoad")[0].value = ''; // reset value

        // close tab
        document.getElementById('dropdownFam').classList.remove('open');
    });

    // Drag and drop: a file can be dropped anywhere on the page.
    // A full-page overlay appears while a file is dragged over the window;
    // dropping on it loads the file (a family: loadFile picks its format; a letter: the free text).
    // Only drags that carry files are caught, so in-page drags (table rows) still work.
    if (window.FileList && window.File) {
        var dropOverlay = document.createElement('div');
        dropOverlay.id = 'page-drop-overlay';
        dropOverlay.style.cssText = 'display:none;position:fixed;top:0;left:0;right:0;bottom:0;' +
            'z-index:100000;background:var(--bg-drop);border:6px dashed var(--line-drop);' +
            'box-sizing:border-box;align-items:center;justify-content:center;' +
            'font-size:28px;font-weight:bold;color:var(--text-drop);';
        var dropLabel = document.createElement('div');
        dropLabel.style.cssText = 'pointer-events:none;background:var(--bg-surface);padding:20px 36px;' +
            'border-radius:8px;box-shadow:0 2px 12px var(--shadow-drop);';
        dropOverlay.appendChild(dropLabel);
        document.body.appendChild(dropOverlay);

        var hasFiles = function (event) {
            var types = event.dataTransfer && event.dataTransfer.types;
            return !!types && Array.prototype.indexOf.call(types, 'Files') !== -1;
        };
        var showOverlay = function () {
            dropLabel.innerHTML = '<i class="fa fa-folder-open" aria-hidden="true"></i> ' +
                ((typeof lang !== 'undefined' && lang.drop) || 'Drop the file!');
            dropOverlay.style.display = 'flex';
        };
        var hideOverlay = function () { dropOverlay.style.display = 'none'; };

        window.addEventListener('dragenter', function (event) {
            if (!hasFiles(event)) return;
            event.preventDefault();
            showOverlay();
        });
        // Without this, a file dropped outside the overlay would be opened by the
        // browser in place of the page, and the tree on screen would be lost.
        window.addEventListener('dragover', function (event) {
            if (!hasFiles(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
        });
        window.addEventListener('drop', function (event) {
            if (!hasFiles(event)) return;
            event.preventDefault();
            hideOverlay();
        });
        // The overlay covers the whole window: leaving it means leaving the page.
        dropOverlay.addEventListener('dragleave', function (event) {
            if (event.target === dropOverlay) hideOverlay();
        });
        dropOverlay.addEventListener('drop', function (event) {
            event.preventDefault();
            event.stopPropagation();
            hideOverlay();
            var files = Array.prototype.slice.call(event.dataTransfer.files);
            if (files.length) {
                openFile(files);
                var fam = document.getElementById('dropdownFam');
                if (fam) fam.classList.remove('open');
            } else {
                console.error("File could not be read!");
            }
        });
        window.addEventListener('dragend', hideOverlay);
    }

    // another family: "Fiche détaillée" (js/indexWidgets.js) closes and is emptied
    $( "#nuclear, #extended1, #extended2, #submitCustomFam" ).click(function(e) {
        if (!mayReplaceFamily()) { e.stopImmediatePropagation(); return; }
        $(document).trigger('gtFamilyReplaced');
    });
    $( "#nuclear" ).click(function() {
        hot.loadData(JSON.parse(myDataSafe));
        loadFromHot();
    });
    $( "#extended1" ).click(function() {
        hot.loadData(JSON.parse(myDataExtended1Safe));
        loadFromHot();
    });
    $( "#extended2" ).click(function() {
        hot.loadData(JSON.parse(myDataExtended2Safe));
        loadFromHot();
    });

    // "Nouvelle famille": Bootstrap closes a dropdown on any click; keep it open while its
    // fields are used (a press inside the menu), close it after "Créer…" / "Ajouter…"
    var famMenuPress = false;
    $(document).on('mousedown touchstart', function (e) {
        famMenuPress = $(e.target).closest('#dropdownFam .dropdown-menu').length > 0;
    }).on('keydown', function () { famMenuPress = false; });
    $('#dropdownFam').on('hide.bs.dropdown', function (e) {
        if (famMenuPress) e.preventDefault();
    });
    var fam = ['brother','sister','sibling','son','daughter','child','uncleP','auntP','uncleM','auntM'];
    $( "#clearFam" ).click(function(e) {
        $.each(fam, function(index, value) {
            $('#'+value).val("")
        });
        e.stopPropagation();
    });

    // Free text -> relatives, diseases, deaths and ages (js/text-family.js, in the
    // browser: nothing is sent anywhere). Its own section above the table, marked beta.
    // "Analyser" shows what would change; "Ajouter à l'arbre" applies it to the current table.
    function freeTextDate() {
        var d = String(window.textFamilyUpdated || '').split('-');   // "2026-12-10"
        $('#freeTextUpdated').text(d.length === 3 && (window.GT_LANG || load_lang) === 'fr' ? d[2] + '/' + d[1] + '/' + d[0] : (window.textFamilyUpdated || ''));
    }
    freeTextDate();
    $(document).on('gtLanguage', freeTextDate);
    // a pasted letter, a text read from a file: the box grows with it, up to half of the window; never made smaller than the user set it
    function freeTextGrow() {
        var box = document.getElementById('freeText');
        if (!box || !box.offsetHeight || box.scrollHeight <= box.clientHeight) return;
        var most = Math.round(window.innerHeight * 0.5);
        if (box.offsetHeight < most) box.style.height = Math.min(most, box.scrollHeight + box.offsetHeight - box.clientHeight) + 'px';
    }
    // The HPO signs of the text too (js/phenotype-core.js). Its catalogue is fetched once, from the first time the
    // text is touched; until it is there the text is read without the signs, and the preview is shown again with
    // them once it is (without it, offline or after an error, the reading of before). "Ajouter à l'arbre" adds
    // what the preview showed.
    var freeTextLoading = null;
    function freeTextEngine() {
        var E = window.GeneTreePhenotype;
        return E && E.isLoaded() ? E : null;
    }
    function freeTextLoad() {
        var E = window.GeneTreePhenotype;
        if (!E || E.isLoaded()) return Promise.resolve();
        if (!freeTextLoading) freeTextLoading = E.loadCatalog(new URL('data/phenotype-catalog.json', document.baseURI).href)
            .catch(function (e) { console.warn('HPO catalogue not loaded: free text read without the signs', e); });
        return freeTextLoading;
    }
    $('#freeText').on('focus input', function () { freeTextLoad(); });
    function freeTextPlan() {
        var E = freeTextEngine(), code = load_lang === 'fr' ? 'fr' : 'en';
        return planFamilyText(hot.getSourceData(), parseFamilyText($('#freeText').val(), {phenotype: E, lang: code}),
                              {L: lang, cancerKeys: onco_full(), year: new Date().getFullYear(), lang: code});
    }
    // What the preview says, as a button that selects the words it was read from in the text box: ready to check or to
    // correct. places: [[start, end], …]; words close to each other are selected together, those further away one after
    // the other at each click. Without a place (worked out, not read), plain text.
    function freeTextSource(text, places) {
        var parts = [];
        (places || []).slice().sort(function (a, b) { return a[0] - b[0]; }).forEach(function (q) {
            var last = parts[parts.length - 1];
            if (last && q[0] - last[1] <= 60) last[1] = Math.max(last[1], q[1]); else parts.push([q[0], q[1]]);
        });
        if (!parts.length) return document.createTextNode(text);
        var next = 0;
        return $('<button type="button" class="ft-source">').attr('title', lang.freeTextSee).text(text).click(function () {
            var q = parts[next++ % parts.length], box = $('#freeText')[0];
            box.focus({ preventScroll: true });
            box.setSelectionRange(q[0], q[1]);
            freeTextScroll(box, q[0]);
            $('#freeTextResult .ft-source').removeClass('ft-seen');
            $(this).addClass('ft-seen');
        });
    }
    // brings a place of the text into view: its height is measured in a copy of the box
    function freeTextScroll(box, at) {
        var css = window.getComputedStyle(box), $copy = $('<div>').css({position: 'absolute', visibility: 'hidden', top: 0, left: '-9999px', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', height: 'auto'});
        ['boxSizing', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'paddingLeft', 'paddingRight', 'paddingTop', 'tabSize'].forEach(function (k) { $copy[0].style[k] = css[k]; });
        $copy[0].style.width = box.clientWidth + 'px';
        var $mark = $('<span>').text('.');
        $copy.text(box.value.slice(0, at)).append($mark).appendTo(document.body);
        var top = $mark[0].offsetTop;
        $copy.remove();
        if (top < box.scrollTop + 4 || top > box.scrollTop + box.clientHeight - 30) box.scrollTop = Math.max(0, top - box.clientHeight / 3);
        var r = box.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) box.scrollIntoView({ block: 'nearest' });
    }
    // "a ; b ; c", each one a button
    function freeTextJoin($to, list, between) {
        list.forEach(function (x, i) { if (i) $to.append(document.createTextNode(between)); $to.append(freeTextSource(x.text, x.places)); });
        return $to;
    }
    function freeTextUnhandled($out, unhandled) {
        // a date read as day/month that could be month/day: it is in the table, to check
        var dates = unhandled.filter(function (u) { return u.reason === 'dateOrder'; });
        if (dates.length) freeTextJoin($('<div>').css({'color': 'var(--text-error)', 'padding-top': '3px'}).text(lang.freeTextDateOrder).appendTo($out), dates, ' ; ');
        unhandled = unhandled.filter(function (u) { return u.reason !== 'dateOrder'; });
        if (!unhandled.length) return;
        var reasons = {side: lang.ft_reason_side, sex: lang.ft_reason_sex, sibship: lang.ft_reason_sibship, hpo: lang.ft_reason_hpo, suspected: lang.ft_reason_suspected, whose: lang.ft_reason_whose, gene: lang.ft_reason_gene,
                       whoseChild: lang.ft_reason_whoseChild, familyIndex: lang.ft_reason_familyIndex, childList: lang.ft_reason_childList, generation: lang.ft_reason_generation};
        freeTextJoin($('<div>').css({'color': 'var(--text-error)', 'padding-top': '3px'}).text(lang.freeTextUnhandled).appendTo($out), unhandled.map(function (u) {
            return { text: u.text + (reasons[u.reason] ? ' (' + reasons[u.reason] + ')' : ''), places: u.places };
        }), ' ; ');
    }
    function freeTextQuoted(words) { return load_lang === 'fr' ? '« ' + words + ' »' : '"' + words + '"'; }
    // The words of the text that nothing above quotes (js/free-text-check.js), a few words around them
    function freeTextUnread($out, unread) {
        if (!unread.length) return;
        freeTextJoin($('<div>').addClass('freeTextUnread').css({'color': 'var(--text-warning)', 'padding-top': '3px'}).text(lang.freeTextUnread).appendTo($out),
            unread.map(function (u) { return { text: freeTextQuoted(u.text), places: u.places }; }), ' ; ');
    }
    // The children given to the index case, with the sentence they were read in, and a box to tick before they are added:
    // a child of a relative, or the index case, read as his or her child is the most common mistake of person.
    var freeTextConfirmed = null;       // the text whose children were confirmed: kept when the preview is shown again with the HPO signs
    function freeTextToConfirm(plan) {
        return freeTextConfirmed !== $('#freeText').val() && GeneTreeTextCheck.children($('#freeText').val(), plan).length > 0;
    }
    // The letter of someone else than the consultand of the tree (another name, another date of birth): said first, and a box to tick
    var freeTextSamePerson = null;      // the text said to be about the consultand
    var freeTextAdded = false;          // the text in the box is in the tree already: emptied with the family (gtFamilyReplaced)
    function freeTextOtherPerson(plan) { return !!plan.otherPerson && freeTextSamePerson !== $('#freeText').val(); }
    function freeTextIdentity($out, plan) {
        if (!plan.otherPerson) return;
        var text = $('#freeText').val(), who = plan.otherPerson, $box = $('<div>').addClass('freeTextChildren freeTextIdentity').attr('role', 'alert').appendTo($out);
        $('<strong>').text(who.text ? lang.freeTextOther : lang.freeTextOtherSex).appendTo($box);
        $('<div>').text(lang.freeTextOtherWho.replace('{text}', function () { return who.text || lang.freeTextOtherSexShort; }).replace('{tree}', function () { return who.tree; })).appendTo($box);
        var $tick = $('<input type="checkbox" id="freeTextSamePerson">').prop('checked', freeTextSamePerson === text).change(function () {
            freeTextSamePerson = this.checked ? $('#freeText').val() : null;
            $box.removeClass('ft-ask');
        });
        $('<label>').append($tick).append(document.createTextNode(' ' + lang.freeTextOtherOk)).appendTo($box);
        $('<div>').css('color', 'var(--text-note)').text(lang.freeTextOtherElse).appendTo($box);
    }
    function freeTextHealthy($out, healthy) {
        [['no_disease', lang.freeTextHealthy], ['no_cancer', lang.freeTextNoCancer]].forEach(function (k) {
            var names = (healthy || []).filter(function (h) { return h.kind === k[0]; }).map(function (h) { return h.name; });
            if (names.length) $('<div>').addClass('freeTextHealthy').css('padding-top', '3px').text(k[1] + names.join(', ')).appendTo($out);
        });
    }
    function freeTextChildren($out, plan) {
        var text = $('#freeText').val(), children = GeneTreeTextCheck.children(text, plan);
        if (!children.length) return;
        var $box = $('<div>').addClass('freeTextChildren').append($('<strong>').text(lang.freeTextChildren)).appendTo($out), $list = $('<ul>').appendTo($box);
        children.forEach(function (c) {
            var $li = $('<div>').appendTo($('<li>').appendTo($list));
            $li.append($('<span>').css('font-weight', 'bold').text(c.names.map(function (n) { return n.text; }).join(', ')));
            if (c.text) $li.append(document.createTextNode(load_lang === 'fr' ? ' : ' : ': ')).append(freeTextSource(freeTextQuoted(c.text), c.places));
        });
        var $tick = $('<input type="checkbox" id="freeTextChildrenOk">').prop('checked', freeTextConfirmed === text).change(function () {
            freeTextConfirmed = this.checked ? $('#freeText').val() : null;
            $box.removeClass('ft-ask');
        });
        $('<label>').append($tick).append(document.createTextNode(' ' + lang.freeTextChildrenOk)).appendTo($box);
        $('<div>').css('color', 'var(--text-note)').text(lang.freeTextChildrenElse).appendTo($box);
    }
    $( "#freeTextAnalyse" ).click(function() {
        freeTextGrow();
        freeTextShow(freeTextPlan());
        if (freeTextEngine() || !window.GeneTreePhenotype) return;
        // the signs once the catalogue is there: the preview again, if it is still the one of this text
        var text = $('#freeText').val(), $wait = $('<div>').addClass('freeTextHpoWait').css('color', 'var(--text-note)').text(lang.freeTextLoadingHpo);
        $('#freeTextResult').append($wait);
        freeTextLoad().then(function () {
            var still = $.contains(document, $wait[0]) && $('#freeText').val() === text;
            $wait.remove();
            if (still && freeTextEngine()) freeTextShow(freeTextPlan());
        });
    });
    function freeTextShow(plan) {
        var $out = $('#freeTextResult').empty();
        $('#freeTextApply').toggle(plan.lines.length > 0 || (plan.healthy || []).length > 0);
        freeTextIdentity($out, plan);
        freeTextChildren($out, plan);
        if (plan.lines.length) {
            $out.append($('<div>').css('font-weight', 'bold').text(lang.freeTextPreview).append($('<span>').css({'font-weight': 'normal', 'color': 'var(--text-note)'}).text(' ' + lang.freeTextSeeHint)));
            var $list = $('<ul>').css({'padding-left': '18px', 'margin': '2px 0'});
            plan.lines.forEach(function (l) {
                var $li = $('<li>').addClass('freeTextLine');
                $li.append($('<span>').css('font-weight', l.isNew ? 'bold' : 'normal').append(freeTextSource(l.name, l.at)));
                if (l.isNew) $li.append($('<span>').css('color', 'var(--text-ok)').text(' (' + lang.freeTextNew + ')'));
                if (l.details.length) freeTextJoin($li.append(document.createTextNode(' : ')), l.details.map(function (d, i) { return { text: String(d), places: l.sources[i] }; }), ', ');
                $list.append($li);
            });
            $out.append($list);
        } else if (!plan.unhandled.length && !(plan.healthy || []).length) {
            $out.append($('<div>').css('color', 'var(--text-note)').text(lang.freeTextNone));
        }
        freeTextHealthy($out, plan.healthy);
        freeTextUnhandled($out, plan.unhandled);
        freeTextUnread($out, GeneTreeTextCheck.unread($('#freeText').val(), plan));
    }
    $( "#freeTextApply" ).click(function() {
        var plan = freeTextPlan();
        if (freeTextOtherPerson(plan)) {     // the letter of another person: nothing is added before the answer
            if (!$('#freeTextSamePerson').length) freeTextShow(plan);
            $('.freeTextIdentity').addClass('ft-ask');
            $('#freeTextResult').scrollTop(0);
            $('#freeTextSamePerson').focus();
            return;
        }
        if (freeTextToConfirm(plan)) {       // nothing is added: the box to tick is shown
            if (!$('#freeTextChildrenOk').length) freeTextShow(plan);
            $('.freeTextChildren').not('.freeTextIdentity').addClass('ft-ask');
            $('#freeTextResult').scrollTop(0);
            $('#freeTextChildrenOk').focus();
            return;
        }
        var unread = GeneTreeTextCheck.unread($('#freeText').val(), plan);
        freeTextConfirmed = freeTextSamePerson = null;
        freeTextAdded = true;
        $('#freeTextFileStatus').text('');
        if (plan.lines.length || (plan.healthy || []).length) {
            // the name of the patient in the table too, in the place of "Consultant(e)" (as the record and the patient's file do)
            plan.rows.forEach(function (r) { if (r.proband === true && r.civil_name && isDefaultName(r.Name, r)) r.Name = r.civil_name; });
            plan.rows.forEach(function (r) { r.comment = answeredComment(r); });      // "cancer : sans réponse", answered by the letter
            hot.replaceData(plan.rows);      // Ctrl+Z in the table takes the text back
            loadFromHot();
        }
        $(this).hide();
        $('#freeTextResult').empty().append($('<div>').css('color', 'var(--text-ok)').text(lang.freeTextDone));
        freeTextUnhandled($('#freeTextResult'), plan.unhandled);
        freeTextUnread($('#freeTextResult'), unread);
    });
    // "Charger un courrier": the text of a PDF, a Word or a .txt file put in the box (js/text-file.js)
    var freeTextTicket = 0;     // changes when the box is emptied: a file still being read is then dropped
    var freeTextFile = {
        next: { fr: ', puis « Analyser »', en: ', then "Analyse"' },
        language: function () { return load_lang === 'fr' ? 'fr' : 'en'; },
        ticket: function () { return freeTextTicket; },
        get: function () { return $('#freeText').val(); },
        set: function (text, from) {
            var box = $('#freeText').val(text).trigger('input')[0];
            box.setSelectionRange(from, from);
            box.focus({ preventScroll: true });
            freeTextScroll(box, from);
        },
        say: function (message, kind) {
            $('#freeTextFileStatus').text(message).css('color', { ok: 'var(--text-ok)', warn: 'var(--text-warning)', error: 'var(--text-error)' }[kind] || 'var(--text-note)');
        }
    };
    $('#freeTextFile').click(function () { $('#freeTextFileInput').click(); });
    $('#freeTextFileInput').change(function () {
        GeneTreeTextFile.load(this.files, freeTextFile);
        this.value = '';        // the same file can be chosen again
    });
    if (window.GeneTreeTextFile) GeneTreeTextFile.bind($('#freeTextBlock'), '#freeText', freeTextFile);   // the pages of docs/ have no free text
    function clearFreeText() {
        freeTextTicket++;
        $('#freeTextFileStatus').text('');
        if ($('#freeTextDictate').attr('aria-pressed') === 'true') $('#freeTextDictate').click();   // the dictation would go on writing
        $('#freeText').val('').css('height', '');
        freeTextConfirmed = freeTextSamePerson = null;
        freeTextAdded = false;
        $('#freeTextResult').empty();
        $('#freeTextApply').hide();
    }
    $( "#freeTextClear" ).click(function() {
        clearFreeText();
        $('#freeText').focus();
    });
    // Another family opened: a text already added to the one before is not read for this one. A text not added yet is kept (a
    // letter pasted first, the patient's file opened next): its preview, made for the family before, is taken off
    $(document).on('gtFamilyReplaced', function() {
        if (freeTextAdded) { clearFreeText(); return; }
        freeTextConfirmed = freeTextSamePerson = null;
        $('#freeTextApply').hide();
        $('#freeTextResult').empty();
    });
    // "Réinitialiser", in the bar at the top or above the drawing
    $(document).on('gtReset', function() {
        clearFreeText();
        $(document).trigger('gtFamilyReplaced');
    });
    $( "#freeText" ).on('keydown', function(e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#freeTextAnalyse').click();
    }).on('input', function() { // the preview no longer matches the text
        freeTextGrow();
        freeTextConfirmed = freeTextSamePerson = null;
        freeTextAdded = false;
        $('#freeTextApply').hide();
        $('#freeTextResult').empty();
    });

    $( "#submitCustomFam" ).click(function() {
        let famObj = {};
        $.each(fam, function(index, value) {
            if ($('#'+value).val() != undefined && $('#'+value).val() > 0) {
                famObj[value] = $('#'+value).val();
            }
        });

        createFamily(famObj);
        familySaved();       // nothing typed in it yet
        loadFromHot();
        $('#dropdownFam').removeClass('open'); // the menu stays open on its own clicks
    });
    $( "#submitAddBranch" ).click(function() {
        let famObj = {};
        $.each(fam, function(index, value) {
            if ($('#'+value).val() != undefined && $('#'+value).val() > 0) {
                famObj[value] = $('#'+value).val();
            }
        });

        createFamily(famObj,hot);
        loadFromHot();
        $('#dropdownFam').removeClass('open');
    });

    $( "#reset" ).click(function() {
        //create reset_dialog
        var reset_dialog;
        reset_dialog = $('<div id="msgDialog">'+lang.confirmReset+'</div>').dialog({
            autoOpen: false,
            title: lang.reset_dialogs,
            resizable: false,
            height: "auto",
            width: 400,
            modal: true,
            classes: {
                "ui-dialog": "custom-background",
                "ui-dialog-titlebar": "custom-theme",
                "ui-dialog-title": "custom-theme text-center",
                // "ui-dialog-titlebar-close":"custom-btn",
                "ui-dialog-content": "custom-background",
                "ui-dialog-buttonpane": "custom-background"
            },
            buttons: [{
                text: lang.continue,
                click: function () {
                    $(document).trigger('gtReset');
                    //reset data
                    hot.loadData(JSON.parse(myDataSafe));
                    
                    //reset disease
                    let checkBox = document.getElementById("myCheckOnco");
                    if(checkBox) {
                        diseases=onco_full();
                    }else{
                        diseases=[];
                    }
                    
                    loadFromHot();
                    loadStory();
                    $(this).dialog( "close" );
                },
            }, {
                text: lang.cancel,
                click: function () {
                    $(this).dialog( "close" );
                    return;
                },
            }],
        });
        $(".ui-dialog-buttonset .ui-button").addClass('custom-btn');
        
        reset_dialog.dialog( "open" );
    });
    $( "#add-parents" ).click(function() {
        famObj = {parents:1};
        createFamily(famObj,hot);
    });
    $( "#add-brother" ).click(function() {
        famObj = {brother:1};
        createFamily(famObj,hot);
    });
    $( "#add-sister" ).click(function() {
        famObj = {sister:1};
        createFamily(famObj,hot);
    });
    $( "#add-son" ).click(function() {
        famObj = {son:1};
        createFamily(famObj,hot);
    });
    $( "#add-daughter" ).click(function() {
        famObj = {daughter:1};
        createFamily(famObj,hot);
    });
    $( "#add-partner" ).click(function() {
        famObj = {spouse:1};
        createFamily(famObj,hot);
    });
    $( "#add-partner-nochild" ).click(function() {
        famObj = {spouseNoChild:1};
        createFamily(famObj,hot);
    });
    $( "#add-miscarriage" ).click(function() {
        famObj = {son:1};
        createFamily(famObj,hot);
        let selectedRow = hot.getSelectedLast()[0];
        hot.setDataAtRowProp([[selectedRow+1, 'Name', 'FCS'],[selectedRow+1, 'Sex', 'U'],[selectedRow+1, 'Option', optionList()[0]]]);
        hot.joinUndo();      // the row and what it is: one Ctrl+Z
    });
    
    // the clinical history says "pathologie cancéreuse" or "pathologie notable" (storyOnco)
    $('#myCheckOnco, #myCheckHPO').on('change', function () {
        autoStory();
        if ($('#person_details').length && window.gtNodes) setTimeout(function () { gtNodes.refreshEditor(opts, $('#id_name').val()); }, 0);    // the cancers are listed, or not (js/nodes.js)
    });

    $( "#myCheckOnco" ).click(function() {
        var checkBox = document.getElementById("myCheckOnco");
        if (checkBox.checked == true){
            document.getElementById('myCheckHPO').checked = false;
            hot.updateSettings({
                cells: function (row, col, prop) {
                    isDiseaseProp = function(val) {return prop == val};
                    if (colsDiseases.some(isDiseaseProp)) {
                        var cellProperties = {};
                        cellProperties.renderer = autRenderer;
                        return cellProperties;
                    }
                    if(prop=="Option") {
                        var cellProperties = {};
                        cellProperties.source = optionList();
                        return cellProperties;
                    }
                },
                columns: colsOnco,
                colHeaders: cols_headerOnco
            });
            //reset diseases (onco)
            opts.diseases = $.extend(true, [], DEFAULT_DISEASES);
            newdataset = ptree.copy_dataset(gtHistory.current(opts));
            opts.dataset = newdataset;
            ptree.rebuild(opts);
            update_diseases();
            sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
            
        } else {
            hot.updateSettings({
                cells: function (row, col, prop) {
                    isDiseaseProp = function(val) {return prop == val};
                    if (colsDiseases.some(isDiseaseProp)) {
                        var cellProperties = {};
                        cellProperties.renderer = autRenderer2;
                        return cellProperties;
                    }
                    if(prop=="Option") {
                        var cellProperties = {};
                        cellProperties.source = optionList();
                        return cellProperties;
                    }
                },
                columns: cols,
                colHeaders: cols_header
            });
                //reset diseases (empty if not onco)
                opts.diseases = $.extend(true, [], []);
                newdataset = ptree.copy_dataset(gtHistory.current(opts));
                opts.dataset = newdataset;
                ptree.rebuild(opts);
                update_diseases();
                sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
        }
    });

    $( "#myCheckHPO" ).click(function() {
        let checkBox = document.getElementById("myCheckHPO");
        if (checkBox.checked == true){
          document.getElementById('myCheckOnco').checked = false;
          let drawn = gtHistory.current(opts);
          if (drawn) {      // (none yet when the page opens) the outlines of the mode Onco (marksKnown, js/pedigree.js)
              opts.dataset = ptree.copy_dataset(drawn);
              ptree.rebuild(opts);
          }
          hot.updateSettings({
              cells: function (row, col, prop) {
                  isDiseaseProp = function(val) {return prop == val};
                  if (colsDiseases.some(isDiseaseProp)) {
                      var cellProperties = {};
                      return cellProperties;
                    }
                  if(prop=="Option") {
                    var cellProperties = {};
                    cellProperties.source = optionList();
                    return cellProperties;
                  }
                  },
                  columns: cols,
                  colHeaders: cols_header
          });
        } else {
          //autRenderer without onco
          hot.updateSettings({
              cells: function (row, col, prop) {
                  isDiseaseProp = function(val) {return prop == val};
                  if (colsDiseases.some(isDiseaseProp)) {
                      var cellProperties = {};
                      cellProperties.renderer = autRenderer2;
                      cellProperties.type = 'autocomplete';
                      return cellProperties;
                  }
                  if(prop=="Option") {
                    var cellProperties = {};
                    cellProperties.source = optionList();
                    return cellProperties;
                  }
              },
              columns: cols,
              colHeaders: cols_header
          });
        }
      });

    // The mode chosen (Onco, HPO, or neither) is kept in the browser: a page reloaded, or opened the next day, is in the
    // same one. Not the mode an example opens in (js/demo.js). In the mode HPO, the page offers PED and Phenopacket where
    // it has BOADICEA and CanRisk, which are then in the menu "Exporter ..." (css/main.css, gt-mode-hpo)
    (function () {
        let onco = document.getElementById('myCheckOnco'), hpo = document.getElementById('myCheckHPO'), KEY = 'genetree_diseases';
        if (!onco || !hpo) return;
        let show = function () { document.body.classList.toggle('gt-mode-hpo', hpo.checked); };
        try {
            let kept = localStorage.getItem(KEY);
            if (kept === 'hpo' && !hpo.checked) hpo.click();
            if (kept === 'none' && onco.checked) onco.click();
        } catch (e) { /* no storage: Onco, as on a first visit */ }
        show();
        $(onco).add(hpo).on('change', function () {
            show();
            // the record open beside the drawing: its lists and its buttons are those of the mode
            if ($('#id_name').length) gtNodes.refreshEditor(opts, $('#id_name').val());
            if (window.gtDemoOpening) return;
            try { localStorage.setItem(KEY, hpo.checked ? 'hpo' : onco.checked ? 'onco' : 'none'); } catch (e) {}
        });
        // the same export, from its other place
        $(document).on('click', '[data-gt-export]', function () { document.getElementById(this.getAttribute('data-gt-export')).click(); });
        // the menu "Exporter ..." under the drawing: the lines of the one under the table, in the language of now
        $('#exportMenuCopy').on('show.bs.dropdown', function () {
            $(this).children('.dropdown-menu').html($('#exportMenu .dropdown-menu .btn').map(function () {
                let $copy = $(this).clone().attr('data-gt-export', this.getAttribute('data-gt-export') || this.id).removeAttr('id').removeClass('lang');
                return $copy.get(0);
            }).get());
        });
    })();

    //Export functions
    $( ".exportJson" ).click(function(event) {
        event.stopPropagation();
        event.stopImmediatePropagation();
        // named after the index case ("Nom" and "Prénom" of the detailed form), if given
        let rows = JSON.parse(JSON.stringify(hot.getSourceData()));
        ExportJSON(withDiseaseColours(rows), familyIdentifier(rows));
    });

    $( "#exportBOADICEA" ).click(function() {
        let myDeepClone = JSON.stringify(hot.getSourceData()),
            Tdata = withoutNoChildren(FormatToDrawing(JSON.parse(myDeepClone)));
        ExportBOADICEv4(Tdata);
    });
    $( "#exportDrawing" ).click(function() {
        let myDeepClone = JSON.stringify(hot.getSourceData()),
            obj = withoutNoChildren(FormatToDrawing(JSON.parse(myDeepClone)));
        ExportJSON(obj, familyIdentifier(obj));
    });
    var gedcomTold = false, fhirTold = '';
    $( "#exportGEDCOM" ).click(function() {
        let myDeepClone = JSON.stringify(hot.getSourceData()),
            Tdata = family.expandGroups(withoutNoChildren(FormatToDrawing(JSON.parse(myDeepClone))));
        ExportGEDCOM(Tdata);
        // said once, and only when something stays out
        if (!gedcomTold && hot.getSourceData().some(function (r) {
            return r.Disease1 || r.Disease2 || r.Disease3 || String(r.comment || '').trim() || r.normal_workup || r.twins || r.phenotype
                || Object.keys(r).some(function (k) { return /_gene_test$/.test(k) && r[k]; });
        })) { gedcomTold = true; alert(lang.gedcom_left); }
    });
    $( "#exportSegregation" ).click(function() {
        gtSegregation.open(FormatToDrawing(JSON.parse(JSON.stringify(hot.getSourceData()))), opts);
    });
    $( "#exportGenoTree" ).click(function() {
        let rows = JSON.parse(JSON.stringify(hot.getSourceData()));
        ExportGenoTree(rows, familyIdentifier(rows));
    });
    $( "#exportFHIR" ).click(function() {
        let rows = JSON.parse(JSON.stringify(hot.getSourceData()));
        ExportFHIR(rows, familyIdentifier(rows));
        let left = [];
        if (rows.some(r => Object.keys(r).some(k => /_gene_test$/.test(k) && r[k] && r[k].result && r[k].type !== '-'))) left.push(lang.fhir_left_tests);
        if (rows.some(r => r.phenotype && ((r.phenotype.hpo || []).some(t => t && (t.observed === false || (t.status || 'present') !== 'present'))
            || (r.phenotype.diseases || []).some(t => t && (t.status || 'confirmed') !== 'confirmed')))) left.push(lang.fhir_left_signs);
        if (left.length && fhirTold !== left.join()) { fhirTold = left.join(); alert(lang.fhir_left.replace('{list}', () => left.join(' ; '))); }
    });
    $( "#savePed" ).click(function() {
        let toKeep = ['FamID','IndivID','FathID','MothID','Sex','Affected'];
        let rows = family.expandGroups(withoutNoChildrenRows(hot.getSourceData()));
        JSONToPEDConvertor(pedRows(rows), toKeep);
        let adopted = rows.filter(r => optionKind(r.Option) === 'adopted_in' && r.FathID && String(r.FathID) !== '0').map(r => r.civil_name || r.Name || r.IndivID);
        if (adopted.length) alert(lang.ped_adopted.replace('{names}', () => adopted.join(', ')));
    });
    $( "#export_file" ).click(function() {
        var exportPlugin1 = hot.getPlugin('exportFile');
        exportPlugin1.downloadFile('csv', {
            bom: false,
            columnDelimiter: '\t',
            columnHeaders: cols_header,
            exportHiddenColumns: true,
            exportHiddenRows: true,
            fileExtension: 'tsv',
            filename: datedName('GeneTree_'),
            mimeType: 'text/csv',
            rowDelimiter: '\r\n',
            rowHeaders: false
        });
    });
    // patient page: the GeneTree file for the doctor, named after the index case
    $( "#exportPatientFile" ).click(function() {
        let obj = gtHistory.current(opts);
        // a question left without an answer is written in the comment: the doctor's page would say "pas de pathologie
        // cancéreuse", "n'a pas d'enfant" (storyCancerUnsure, storyChildrenUnsure, js/main.js). Not on the patient's drawing.
        // the patient's own words: in the comment, and told apart from the letter (storyComment, js/main.js)
        let words = String($('#form_id_comment').val() || '').trim();
        if (obj[0] && words) obj[0].patient_note = words;
        obj.forEach(function (p) {
            ['cancer', 'children', 'parent'].forEach(function (k) {
                let mark = p[k + '_unanswered'] && lang['ui_unanswered_' + k];
                if (mark) p.comment = (p === obj[0] && words ? [mark, p.comment] : [p.comment, mark]).filter(Boolean).join(', ');
                delete p[k + '_unanswered'];
            });
            // what cannot be true, as the patient typed it
            if (p.to_check) p.comment = [p.comment, lang.ui_to_check + ' ' + p.to_check].filter(Boolean).join(', ');
            delete p.to_check;
        });
        // general genetics: the clinical history says neither "prédisposition" nor "pathologie cancéreuse" (storyOnco, js/main.js)
        if (window.patientConsultation && patientConsultation() === 'generale') obj[0].consultation = 'generale';
        let saved = ExportJSON(obj, familyIdentifier(obj));
        if (window.patientFileSaved) patientFileSaved(saved, JSON.stringify(obj));
    });

    $( "#loadStory" ).click(function() {
        loadStory();
    });
  
    $( "#copyToClip" ).click(function() {
        copyToClipboard('story');
    });
    
    $( "#LangSetterFr" ).click(function() {
        $(".se-pre-con").show();
        updateLangage("eng", "fr");
        $(".se-pre-con").fadeOut("slow");
    });

    $( "#LangSetterEng" ).click(function() {
        $(".se-pre-con").show();
        updateLangage("fr", "eng");
        $(".se-pre-con").fadeOut("slow");
    });

//---The drawing: its place in the page---
    var DEBUG = new URLSearchParams(window.location.search).has('debug');

    // append graphic to body
    $( "#pedigrees" ).append( $( "<div id='pedigree_history'></div>" ) );
    $( "#pedigrees" ).append( $( "<div id='pedigree'></div>" ) );

    // load tree 
    var local_dataset = gtHistory.current(opts);
    if (local_dataset !== undefined && local_dataset !== null) {
        opts.dataset = local_dataset;
    } else {
        opts.dataset = dataset;
    }

    // load diseases
    var dis = opts.history === 'patient' ? null : sessionStorage.getItem('diseases');     // the legend of the tool is not the patient's
    if(dis !== undefined && dis !== null){
        opts.diseases = JSON.parse(dis);
    } else {
        opts.diseases = $.extend(true, [], DEFAULT_DISEASES);
    }
    
    var viewKept = gtHistory.view(opts)[0] !== null;     // where the drawing was left, before a reload
    opts= ptree.build(opts);
    // a new visit: the family in the middle of the drawing (Format A4 does it once measured)
    if (PedigreeArea && !viewKept && !opts.a4) gtZoom.fit(opts, 0, 1);

    // Windows of the legend (diseases and their colours): the look of the person editor (.nm-editor, css/drawing.css)
    var LEGEND_CLASSES = {"ui-dialog": "nm-editor gt-info-dialog gt-legend-dialog"};
    function legendWidth(width) { return Math.min(width, $(window).width() - 30); }
    function escapeText(text) {
        return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    //edit disease configuration
    $('#fh_edit_settings').on( "click", function() {
        $('#fh_settings').dialog({
            autoOpen: false,
            title: lang.pathoTitle,
            classes: LEGEND_CLASSES,
            // on the right: the drawing stays in view
            position: {my: 'right top', at: 'right-8 top+8', of: '#pedigrees', collision: 'fit'},
            buttons: [
                {
                    text: "?", //help on colours and patterns
                    'class': 'gt-tb-btn gt-legend-help',
                      click: function() {
                          $('<div id="msgDialog">'+title.help+patterns().join(', ')+'</div>').dialog({
                            title: lang.pathoTitle,
                            width: legendWidth(400),
                            classes: LEGEND_CLASSES,
                            modal: true
                        });
                    }
                },{
                    text: title.pattern, // the setting "Motifs" of the menu Affichage, or back to the colours
                    'class': 'gt-tb-btn gt-legend-patterns',
                    click: function() {
                        gtView.setDrawing({use_patterns: !opts.use_patterns});
                        update_diseases();
                    }
                },
                {
                    text: title.reset,
                    'class': 'gt-tb-btn',
                      click: function() {
                          $("#reset_dialog").text(lang.reset_dialogs).dialog({
                            title: title.reset,
                            width: legendWidth(400),
                            classes: LEGEND_CLASSES,
                            modal: true,
                            buttons: [{
                                text: lang.yes,
                                'class': 'gt-tb-btn gt-tb-primary',
                                click: function () {
                                    newdataset = ptree.copy_dataset(gtHistory.current(opts));
                                    opts.dataset = newdataset;
                                    opts.diseases = $.extend(true, [], DEFAULT_DISEASES);
                                    ptree.rebuild(opts);
                                    update_diseases();
                                    sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
                                    $(this).dialog("close");
                                },
                            }, {
                                text: lang.no,
                                'class': 'gt-tb-btn',
                                click: function () {
                                    $(this).dialog("close");
                                },
                            }],
                        });
                    }
                },
                {
                  text: "OK",
                  'class': 'gt-tb-btn gt-tb-primary',
                  click: function() {
                    $( this ).dialog( "close" );
                    newdataset = ptree.copy_dataset(gtHistory.current(opts));
                    opts.dataset = newdataset;
                    ptree.rebuild(opts);
                  }
                }
              ],
            width: legendWidth(380),
            maxHeight: Math.min(600, $(window).height() - 24)
        });
        var html_dis =
            '<div class="nm-form">' +
                '<div class="nm-section nm-first"><label for="dis_name">' + lang.addDisease + '</label></div>' +
                '<div class="gt-legend-add">' +
                    '<input type="text" class="nm-input" id="dis_name">' +
                    '<button id="add_disease" type="button" class="nm-btn" title="' + lang.addDisease + '" aria-label="' + lang.addDisease + '">' +
                        '<i class="fa fa-plus" aria-hidden="true"></i></button>' +
                '</div>' +
                '<div id="disease_table"></div>' +
            '</div>';

        $('#fh_settings').html(html_dis);
        update_diseases();
        $('#fh_settings').dialog('open');
        
        $('#add_disease').on( "click", function() {
            if($('#dis_name').val() == "")
                return;
            var new_diseases = $.extend(true, [], opts.diseases);
            new_diseases.push({'type': $('#dis_name').val().replace(/\s/g , "_"), 'colour': 'red'});
            opts.diseases = new_diseases;
            sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
            update_diseases();
        });
    });

    function validTextColour(stringToTest) {
        //Alter the following conditions according to your need.
        if (stringToTest === "") { return false; }
        if (stringToTest === "inherit") { return false; }
        if (stringToTest === "transparent") { return false; }
        
        var image = document.createElement("img");
        image.style.color = "rgb(0, 0, 0)";
        image.style.color = stringToTest;
        if (image.style.color !== "rgb(0, 0, 0)") { return true; }
        image.style.color = "rgb(255, 255, 255)";
        image.style.color = stringToTest;
        var isValid = image.style.color !== "rgb(255, 255, 255)";
        image.remove();
        return isValid;
    }

    // the colour of a disease, or its pattern as the drawing fills it
    function colourDot(colour) {
        var pattern = patterns().indexOf(colour);
        return pattern < 0 ? "<i class='nm-dot' style='background:" + escapeText(colour) + "'></i>" :
            "<svg class='nm-dot' aria-hidden='true'><rect width='100%' height='100%' fill='" + patternsId()[pattern] + "'></rect></svg>";
    }

    // "Motifs", or "Couleurs" while the patterns are in use
    function update_pattern_button() {
        $('.gt-legend-patterns').text(opts.use_patterns ? title.colours : title.pattern);
    }

    // a colour changed by a click on it (js/disease-colour.js), while the window is open
    $(document).on('gtColoursChanged', function() { if ($('#disease_table').length) update_diseases(); });

    function update_diseases() {
        var tab = "<div class='nm-section gt-legend-head'><span>" + lang.diseases + "</span><span>" + lang.color + "</span></div>" +
                  "<div class='nm-diseases'>";
        var fills = ptree.fills(opts);
        $.each(opts.diseases, function(k, v) {
            var name = capitaliseFirstLetter(dicoD()[v.type.toLowerCase()] || v.type.replace(/_/g , " ")), type = escapeText(v.type), colour = escapeText(v.colour);
            tab += "<div class='nm-disease'>" + colourDot(fills[v.type]) +
                        "<span title='" + escapeText(name) + "'>" + escapeText(name) + "</span>" +
                        "<input type='text' class='nm-input' id='disease_colour-" + type + "' value='" + colour + "'" +
                            " aria-label='" + escapeText(lang.color + ' : ' + name) + "'>" +
                        "<button type='button' class='gt-icon-btn' id='delete_disease-" + type + "' title='" + escapeText(lang.removeDisease) + "'" +
                            " aria-label='" + escapeText(lang.removeDisease + ' : ' + name) + "'><i class='fa fa-times' aria-hidden='true'></i></button>" +
                    "</div>";
        });
        tab += "</div>";
        $('#disease_table').html(tab);
        update_pattern_button();

        $("button[id^='delete_disease-']").on( "click", function() {
            var this_disease = $(this).attr('id').replace('delete_disease-', '');
            var new_diseases = $.extend(true, [], opts.diseases);
            new_diseases = new_diseases.filter(function(el) {
                return el.type !== this_disease;
            });
            opts.diseases = new_diseases;
            sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
            update_diseases();
        });

        // a colour is read with Enter or when its field is left, not while it is typed
        $('input[id^="disease_colour-"]').on('change keydown', function(e) {
            if (e.type === 'keydown' && e.key !== 'Enter') return;
            var this_disease = $(this).attr('id').replace('disease_colour-', '');
            var this_colour = $(this).val().trim();
            var current = opts.diseases.find(function(el) { return el.type === this_disease; });
            if (!current || this_colour === current.colour) return;
            // test if valid colour string or hex or pattern
            if(!validTextColour(this_colour) && !/(^#[0-9A-F]{6}$)|(^#[0-9A-F]{3}$)/i.test(this_colour)
                && !patterns().includes(this_colour) && !patternsId().includes(this_colour) //test valid HEX color representation
                ){
                $(this).val(current.colour);    // the colour in use is put back
                alert(lang.colour_invalid);
                return;
            }

            //update disease
            var new_diseases = $.extend(true, [], opts.diseases);
            $.each(new_diseases, function(index, value) {
                 if(value.type == this_disease) {
                     value.colour = this_colour;
                 }
            });
            opts.diseases = new_diseases;
            sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
            // only the dot: the list made again would lose the click that left the field
            $(this).val(this_colour).closest('.nm-disease').find('.nm-dot').replaceWith(colourDot(this_colour));
            update_pattern_button();
        });
    }

    var lastDrawnDataset = null; // last family drawn from the table (JSON), redrawn if the next one fails

    // Message shown when the table cannot be drawn
    function pedigreeErrorMessage(rows, error) {
        let L = (typeof lang !== 'undefined') ? lang : {};
        // an Id. missing or given twice: first, as it can make someone his or her own ancestor
        let ids = rows.map(function (r) { return String(r.IndivID); });
        let say = function (text, r) { return text.split('{name}').join((r && r.Name) || ('Id. ' + ((r && r.IndivID) || '?'))); };
        let zero = function (id) { return id === undefined || id === null || String(id).trim() === '' || String(id) === '0'; };
        for (let i = 0; i < rows.length; i++) {
            let r = rows[i];
            if (zero(r.IndivID) && L.alert_no_id) return say(L.alert_no_id, r);
            if (ids.indexOf(String(r.IndivID)) !== i && L.alert_same_id) return say(L.alert_same_id, r).split('{other}').join(rows[ids.indexOf(String(r.IndivID))].Name || '?').split('{id}').join(r.IndivID);
        }
        // most frequent case: "Grossesse" (an unborn child) set on someone who has children
        for (let i = 0; i < rows.length; i++) {
            let r = rows[i];
            if (L.pregnancy && r.Option == L.pregnancy &&
                rows.some(function (c) { return c.FathID == r.IndivID || c.MothID == r.IndivID; }) && L.alert_pregnancy_parent)
                return L.alert_pregnancy_parent.split('{name}').join(r.Name || ('Id. ' + r.IndivID));
        }
        // "SansEnfant" (a couple with no children) given children, or without its couple
        let m = String(error && error.message || '').match(/^no_children_(parents?):(.*)$/);
        if (m) {
            let r = rows.find(function (x) { return String(x.IndivID) === m[2]; }) || {}, msg = L['alert_no_children_' + m[1]];
            if (msg) return msg.split('{name}').join(r.Name || ('Id. ' + m[2]));
        }
        m = String(error && error.message || '').match(/^same_sex_parents:(.*)$/);
        if (m && L.alert_same_sex) {
            let r = rows.find(function (x) { return String(x.IndivID) === m[1]; }) || {};
            return L.alert_same_sex.split('{name}').join(r.Name || ('Id. ' + m[1]));
        }
        m = String(error && error.message || '').match(/^own_ancestor:(.*)$/);
        if (m && L.alert_own_ancestor) {
            let r = rows.find(function (x) { return String(x.IndivID) === m[1]; }) || {};
            return L.alert_own_ancestor.split('{name}').join(r.Name || ('Id. ' + m[1]));
        }
        // the patient's own row (proband) is no longer in the table
        if (rows.length && !rows.some(function (r) { return r.proband === true || r.proband === 'true'; }) && L.alert_no_index)
            return L.alert_no_index;
        // a father or mother who is not (or no longer) in the table
        for (let i = 0; i < rows.length; i++) {
            let r = rows[i];
            for (let key of ['FathID', 'MothID']) {
                let id = r[key];
                if (id !== undefined && id !== null && id !== '' && String(id) !== '0' && ids.indexOf(String(id)) < 0 && L.alert_missing_parent)
                    return L.alert_missing_parent.split('{name}').join(r.Name || ('Id. ' + r.IndivID))
                        .split('{parent}').join(key == 'FathID' ? L.alert_father : L.alert_mother).split('{id}').join(id);
            }
        }
        // one parent only, a father who is not a man or a mother who is not a woman
        for (let i = 0; i < rows.length; i++) {
            let r = rows[i];
            if (zero(r.FathID) && zero(r.MothID)) continue;
            if ((zero(r.FathID) || zero(r.MothID)) && L.alert_one_parent)
                return say(L.alert_one_parent, r).split('{parent}').join(zero(r.FathID) ? L.alert_father : L.alert_mother);
            let father = rows[ids.indexOf(String(r.FathID))], mother = rows[ids.indexOf(String(r.MothID))];
            if (father && mother && (father.Sex !== 'M' || mother.Sex !== 'F') && !(father.Sex === mother.Sex && /^[MF]$/.test(father.Sex)) && L.alert_parent_sex)
                return say(L.alert_parent_sex, r).split('{father}').join(father.Name || ('Id. ' + r.FathID)).split('{mother}').join(mother.Name || ('Id. ' + r.MothID));
        }
        if (error && error.message === 'loop' && L.alert_loop) return L.alert_loop;
        return (L.alert_pedigree || "The pedigree cannot be drawn:") + '\n\n' + (error && error.message ? error.message : error);
    }

    // Framing after a drawing from the table: another family (a file, a template, the free text...) is
    // fitted to the drawing area; the same family edited keeps the zoom, and is fitted again only when
    // someone is out of view and the user has not moved or zoomed the drawing.
    var lastFamily = null;
    function fitNewFamily(rows) {
        var family = {}, n = 0, same = 0;
        (rows || []).forEach(function (r) { family[r.IndivID + ':' + (r.Name || '')] = 1; n++; });
        if (lastFamily) Object.keys(family).forEach(function (k) { if (lastFamily[k]) same++; });
        var other = !lastFamily || same < 0.5*Math.max(n, Object.keys(lastFamily).length);
        lastFamily = family;
        if (other || (!gtZoom.userMoved && !gtZoom.fitsInView(opts))) gtZoom.fit(opts, 0, 1);
    }

    // Update dataset from the table (tool page: through tableTreeSync, below, which keeps both in step)
    function loadFromHot(hotTable=hot) {
        if (tableTreeSync) return tableTreeSync.toTree();
        return loadFromObj(hotTable.getSourceData());
    }
    // quiet: no alert when the family cannot be drawn (live drawing of the patient page);
    // a function: it is given the message instead
    function loadFromObj(hotData = hot.getSourceData(), quiet = false) {
        const warn = typeof quiet === 'function' ? quiet : (quiet ? console.warn : alert);
        // load table and convert it
        let myDeepClone = JSON.stringify(hotData);
        var obj = JSON.parse(myDeepClone);
        try {
            obj = FormatToDrawing(obj, true); //without
        } catch (error) { // inconsistent table (e.g. a parent's row deleted): say so, keep the drawing
            warn(pedigreeErrorMessage(JSON.parse(myDeepClone), error));
            return false;
        }
        //TO DO: add clean level update as with Boadicea input.

        // get all disease of the obj 
        let allDiseases = getTablePatho(JSON.parse(myDeepClone));

        //update diseases list
        var new_diseases = $.extend(true, [], opts.diseases); //get previous list of diseases
        for (let i = 0; i < allDiseases.length; i++) {
            let val=allDiseases[i],
                new_diseaseList = [];

            //list of all disease of the current pedigree
            for (var j = 0; j < new_diseases.length; j++) {
                new_diseaseList.push(new_diseases[j].type);
            }
            
            //add disease if not included
            if(typeof(val) != 'undefined' && !new_diseaseList.includes(val) && val != '') {
                // a NeuroDev diagnosis (js/neurodev.js): its own colour
                new_diseases.push({'type': val, 'colour': (window.gtNeurodev && gtNeurodev.colourOf(val)) || newDiseaseColour(new_diseases)});
            }
        }

        // a file with its colours: its diseases in them, also those beyond the columns of the table
        if (fileColours) Object.keys(fileColours).forEach(function (type) {
            if (!allDiseases.includes(type) && !obj.some(function (p) { return (type + '_diagnosis_age') in p; })) return;
            const known = new_diseases.filter(function (d) { return d.type === type; })[0];
            if (known) known.colour = fileColours[type];
            else new_diseases.push({'type': type, 'colour': fileColours[type]});
        });

        // a family that cannot be drawn (a mother not marked as a woman, a parent missing…) is
        // not drawn at all: neither an empty drawing nor an Undo step that could not be drawn again
        try {
            ptree.validate_pedigree({validate: true, dataset: JSON.parse(JSON.stringify(obj))});
        } catch (error) {
            warn(pedigreeErrorMessage(JSON.parse(myDeepClone), error));
            return false;
        }

        //Update pedigree and diseases
        var previousDataset = opts.dataset, previousDiseases = opts.diseases;
        var cleanCopy = JSON.stringify(obj); // drawing adds circular links (parent_node) to the dataset
        opts.diseases = $.extend(true, [], new_diseases);
        opts.dataset = obj;
        try {
            ptree.rebuild(opts);
        } catch (error) {
            // The table cannot be drawn (e.g. a mother not marked as a woman): keep the
            // previous drawing and tell why, instead of leaving an empty pedigree.
            opts.diseases = previousDiseases;
            try {
                opts.dataset = lastDrawnDataset ? JSON.parse(lastDrawnDataset)
                    : (previousDataset ? JSON.parse(JSON.stringify(previousDataset, function (k, v) { return k === 'parent_node' ? undefined : v; })) : previousDataset);
                if (opts.dataset) ptree.rebuild(opts);
            } catch (e2) { console.error(e2); }
            warn(pedigreeErrorMessage(JSON.parse(myDeepClone), error));
            return false;
        }
        lastDrawnDataset = cleanCopy;
        fitNewFamily(hotData);

        opts.diseases = new_diseases;
        sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
        update_diseases();
        return true;
    }

    // ---- Format A4, labels and text size on paper (tool page) ----
    if ($('#a4_toggle').length) {
        var saveA4Prefs = function () {
            try {
                localStorage.setItem(A4_PREFS_KEY, JSON.stringify({version: 3, a4: !!opts.a4, name_mode: opts.name_mode || 'name',
                    hide_default_names: !!opts.hide_default_names, print_legend: !!opts.print_legend,
                    show_comments: opts.show_comments !== false}));
            } catch (e) {}
        };
        var showA4Controls = function () {
            $('#a4_toggle').prop('checked', !!opts.a4);
            $('#a4_name_mode').val(opts.name_mode || 'name');
            $('#a4_hide_default_box').prop('checked', !!opts.hide_default_names)
                .prop('disabled', (opts.name_mode || 'name') === 'none');
            $('#a4_legend_box').prop('checked', !!opts.print_legend).prop('disabled', (opts.name_mode || 'name') === 'none');
            $('#comments_toggle').toggleClass('active', opts.show_comments !== false)
                .attr('aria-pressed', opts.show_comments !== false ? 'true' : 'false');
        };
        // drawn again with the same family (no new step for Undo), the A4 spacing measured now;
        // fitted to the screen unless keepZoom
        var redrawA4 = function (keepZoom) {
            var current = gtHistory.current(opts);
            if (!current) return;
            if (!opts.a4) $.extend(opts, A4_SCREEN, window.gtView ? gtView.look() : {});
            opts.dataset = current;                    // a clean copy, as Undo does
            $('#' + opts.targetDiv).empty();
            opts._a4_sync = true;
            try {
                ptree.build(opts);
            } finally {
                opts._a4_sync = false;
            }
            if (!keepZoom || (!gtZoom.userMoved && !gtZoom.fitsInView(opts))) gtZoom.fit(opts, 0);
        };
        // Loading box while the A4 spacing is measured (one to a few seconds): shown, painted by
        // the browser, then the work; window.a4Busy counts what is still to do.
        window.a4Busy = 0;
        var withA4Loading = function (work) {
            window.a4Busy++;
            $('#a4_loading').show();
            $('#a4_toggle').attr('aria-busy', 'true');
            requestAnimationFrame(function () {
                setTimeout(function () {
                    try {
                        work();
                    } finally {
                        window.a4Busy--;
                        if (!window.a4Busy) {
                            $('#a4_loading').hide();
                            $('#a4_toggle').removeAttr('aria-busy');
                        }
                    }
                }, 0);
            });
        };
        // with A4 on, the measuring is slow: behind the loading box, unless the change is quick
        var redrawWithLoading = function (slow) {
            if (slow) withA4Loading(redrawA4);
            else redrawA4();
        };
        // the family changed with A4 on (table, Undo, a click on the drawing): it is drawn at once
        // with the previous spacing, then measured again behind the loading box (see ptree.a4_apply)
        var a4Pending = false;
        ptree.a4_deferred = function () {
            if (a4Pending) return;
            a4Pending = true;
            var keepZoom = !!opts._a4_fit;             // the first A4 drawing is fitted to the screen
            withA4Loading(function () {
                a4Pending = false;
                if (opts.a4) redrawA4(keepZoom);
            });
        };
        // size of the text of the drawing once printed on an A4 page in landscape (gtExport.printPedigree): with the
        // preview only, the usual drawing is not the one that is printed
        window.updateA4Info = function () {
            var info = $('#a4_info'), live = $('#' + opts.targetDiv + ' .diagram').get(0);
            var text = $('#' + opts.targetDiv + ' text.ped_label').filter(function () { return $(this).text().trim() !== ''; }).get(0);
            var bb = null;
            try { bb = live && gtExport.drawnBounds(live); } catch (e) {}
            if (!opts.a4 || !bb || !text) { info.text('').removeClass('a4-small').removeAttr('data-pt'); return; }
            var px = parseFloat(window.getComputedStyle(text).fontSize);
            var legend = ptree.legends[opts.targetDiv] || [];      // ticked, or only what the drawing cuts
            var height = ptree.drawing_mm(legend), key = null;
            // the family made smaller to leave a corner to the legend of the diseases
            try { key = gtExport.keyPlace(opts, height); } catch (e) {}
            var pt = ptree.paper_text_pt(px, bb.width, bb.height, opts.symbol_size / 2, height) * (key ? key.k : 1);
            var shown = pt.toFixed(1).replace('.', lang.a4_decimal || '.');
            var msg = lang.a4_info.replace('{pt}', shown) + (pt < 7 ? ' (' + lang.a4_warn + ')' : '');
            info.text(msg).toggleClass('a4-small', pt < 7).attr('data-pt', pt.toFixed(2));
        };
        ptree.onbuilt = function () { setTimeout(window.updateA4Info, 0); };
        showA4Controls();

        // the box of the menu Affichage: the layout of the print on the screen (the print always has it)
        $('#a4_toggle').on('change', function () {
            if (window.a4Busy) { showA4Controls(); return; }                 // still measuring
            opts.a4 = this.checked;
            saveA4Prefs(); showA4Controls(); redrawWithLoading(true);
        });
        // comments written under the symbols, or hidden (then in the legend when it is ticked)
        $('#comments_toggle').on('click', function () {
            if (window.a4Busy) return;
            opts.show_comments = (opts.show_comments === false);
            saveA4Prefs(); showA4Controls(); redrawWithLoading(opts.a4);
        });
        $('#a4_menu').on('click', function (e) { e.stopPropagation(); });   // the menu stays open while choosing
        $('#a4_name_mode').on('change', function () {
            opts.name_mode = $(this).val();
            if (opts.name_mode === 'number') opts.print_legend = true;   // numbers: their names at the foot of the page
            saveA4Prefs(); showA4Controls(); redrawWithLoading(opts.a4);
        });
        $('#a4_legend_box').on('change', function () {
            opts.print_legend = $(this).prop('checked');
            saveA4Prefs(); redrawWithLoading(opts.a4);
        });
        $('#a4_hide_default_box').on('change', function () {
            opts.hide_default_names = $(this).prop('checked');
            saveA4Prefs(); redrawWithLoading(opts.a4);
        });
    }

    // ---- Table and drawing kept in step (tool page) ----
    // A change of the table redraws the family; a change made on the drawing (floating menu,
    // person editor, Undo / Redo of the drawing) rewrites the table. Each side remembers what
    // it last gave the other, so that nothing comes back: no loop, no extra Undo step.
    // While the table cannot be drawn (a row being filled in, "Grossesse" on a parent…), the
    // previous drawing is kept and the reason is shown above it, without a dialog.
    var tableTreeSync = null;
    if (document.getElementById('dataTable') && typeof hot !== 'undefined') {
        tableTreeSync = (function () {
            var TABLE_DELAY = 300, TREE_DELAY = 100;
            var READS_FAMILY = '.exportJson, [id^="export"], #boadicea_download, #save_canrisk, #save_canrisk_fromHot, #png_download, ' +
                '#svg_download, #print, #folderSave, #prescCreate, #reportCreate, #copyToClip, #icdCodes';
            var tableTimer = null, treeTimer = null,
                lastRows = null,    // the table as last drawn or as last written from the drawing
                lastTree = null,    // the drawing as last written in the table or drawn from it
                lastOk = true,      // the last drawing of the table succeeded
                idInTable = {},     // name in the drawing -> Id. of the table, once written there
                busy = false;       // one side is being written from the other
            function rowsKey() { return JSON.stringify(hot.getSourceData()); }
            function treeKey() { try { return JSON.stringify(gtHistory.current(opts)); } catch (e) { return null; } }
            // a question is open (e.g. sex change: partner and children): wait for the answer
            function waiting() { return $('.ui-widget-overlay:visible').length > 0; }
            function showProblem(message) {
                $('#syncProblemText').text(message);
                $('#syncProblem').show();
            }
            function hideProblem() { $('#syncProblem').hide(); }

            // the table drawn now (also when nothing changed but its last drawing failed)
            function toTree() {
                clearTimeout(tableTimer); tableTimer = null;
                var key = rowsKey();
                if (key === lastRows && lastOk) return true;
                var problem = null;
                busy = true;
                try {
                    lastOk = loadFromObj(hot.getSourceData(), function (m) { problem = m; }) !== false;
                } finally {
                    busy = false;
                }
                lastRows = key;
                lastTree = treeKey();
                if (lastOk) hideProblem(); else showProblem(problem || '');
                clearTimeout(treeTimer); treeTimer = null;   // the drawing comes from the table: nothing to write back
                // the editor beside the drawing shows the person as he/she is now (another family opened, a cell typed, a
                // text added): left as it was, its next change wrote the former person back over this one
                if (lastOk && window.gtNodes) { let shown = $('#id_name').val(); gtNodes.refreshEditor(opts, idInTable[shown] || shown, true); }
                if (lastOk) idInTable = {};
                return lastOk;
            }
            // the drawing written in the table now
            function toTable() {
                clearTimeout(treeTimer); treeTimer = null;
                var key = treeKey();
                if (!key || key === lastTree) return;
                lastTree = key;
                busy = true;
                try {
                    let people = JSON.parse(key), rows = FormatToTable(JSON.parse(key));
                    // the table numbers its rows again: the Id. of each person of the drawing, for the open editor
                    idInTable = {};
                    if (rows.length === people.length) people.forEach(function (p, i) { idInTable[p.name] = String(rows[i].IndivID); });
                    hot.loadData(rows);
                } finally {
                    busy = false;
                }
                lastRows = rowsKey();
                lastOk = true;
                hideProblem();
                clearTimeout(tableTimer); tableTimer = null;
            }
            function later(fn, delay, set) {
                set(setTimeout(function run() {
                    if (waiting()) { set(setTimeout(run, delay)); return; }
                    fn();
                }, delay));
            }
            function tableChanged() {
                if (busy) return;
                clearTimeout(tableTimer);
                later(function () { if (rowsKey() !== lastRows) toTree(); }, TABLE_DELAY, function (t) { tableTimer = t; });
            }
            function treeChanged() {
                if (busy) return;
                clearTimeout(treeTimer);
                later(toTable, TREE_DELAY, function (t) { treeTimer = t; });
            }

            // the drawing of the page as it is when it opens (a session's table and drawing may differ
            // then: the first change of either side brings the other in line)
            lastTree = treeKey();

            ['afterChange', 'afterRemoveRow', 'afterCreateRow', 'afterRowMove'].forEach(function (h) {
                hot.addHook(h, tableChanged);
            });
            // every edit of the drawing ends in ptree.rebuild; Undo / Redo of the drawing in fhChange
            var rebuild = ptree.rebuild;
            ptree.rebuild = function (o) {
                var out = rebuild.apply(this, arguments);
                if (o && o.targetDiv === opts.targetDiv) treeChanged();
                return out;
            };
            $(document).on('fhChange', treeChanged);

            // A button that saves, exports or prints, clicked just after a change: the side changed is written in the
            // other one now, before the button reads it (a quick click saved the family without the last field typed)
            document.addEventListener('click', function (e) {
                if (waiting() || !e.target.closest || !e.target.closest(READS_FAMILY)) return;
                if (tableTimer !== null && rowsKey() !== lastRows) toTree();
                else if (treeTimer !== null) toTable();
            }, true);

            return {toTree: toTree, toTable: toTable};
        })();
        window.tableTreeSync = tableTreeSync;   // for the tests

        // the family of this tab, kept in the other language (changed meanwhile on a page of docs/): written in this one
        let kept = hot.getSourceData(), mine = rowsInPageLanguage(kept);
        if (JSON.stringify(kept) !== JSON.stringify(mine)) {
            hot.loadData(mine);
            tableTreeSync.toTree();
        }
    }

    $('#save_canrisk_fromHot').on('click', function (e) {
        loadFromHot();
        downloadCanRisk(gtHistory.current(opts));
	});

    // patient page: draw the family from the questionnaire, sized to the pedigree column
    // On a wide screen the whole column (title, text, drawing, download buttons) fits the
    // window, so the buttons are always visible: the drawing gets the height that is left.
    window.drawPatientPedigree = function () {
        let box = $('#pedigrees');
        finalFamObj = createPed();
        // drawn, then once more when its legend, just updated, leaves it more or less room, or when the texts under
        // a symbol would reach the line of the generation below
        for (let again = 0; again < 2; again++) {
            let before = [opts.width, opts.height, opts.row_step].join();
            patientDrawingSize(box);
            if (again) opts.row_step = Math.max(3.5, (ptree.text_depth(opts) + 8) / opts.symbol_size / ptree.sibship_at(opts));
            if (again && before === [opts.width, opts.height, opts.row_step].join()) break;
            if (!loadFromObj(finalFamObj, true)) return;
            showPatientLegend();
        }
        gtZoom.fit(opts, 0, 1);
    };
    function patientDrawingSize(box) {
        opts.width = Math.max(280, Math.floor(box.width()));
        if ($(window).width() >= 1200) {
            let svg = $('#pedigree svg'), drawing = svg.length ? svg.outerHeight(true) : 0;
            let others = $('#live_pedigree').outerHeight(true) - drawing;   // everything but the drawing
            let below = $('#pedigree_col').offset().top;                    // the menu bar above the column
            opts.height = Math.max(300, Math.floor(window.innerHeight - others - below - 16));
        } else {
            opts.height = 420;
        }
    }

    function createPed() {//build pedigree object for user-interface
        //set variables
        var indexRow = 0;
        var indexID = 1;
        var LastIndivID=indexID;

        //get index object
        var indObj=[
            {"FamID": "1",
            "Name": lang.index,       // "Vous" on the patient's drawing only (name_seen, js/user-interface.js)
            "IndivID": "1",
            "FathID": "2",
            "MothID": "3",
            "Affected":"1",
            "Deceased":"0",
            "proband": true}
        ];

        setCivilName(indObj[indexRow], $('#civil_last').val(), $('#civil_first').val());
        // the name typed takes the place of "Consultant(e)", as in the tool
        if (indObj[indexRow]['civil_name']) indObj[indexRow]['Name'] = indObj[indexRow]['civil_name'];
        // not answered yet: drawn as a diamond (a parent must be a man or a woman to be drawn); the file asks for it
        indObj[indexRow]['Sex'] = $('input[name="index_sex"]:checked').val() || (patientRelatives('children').concat(patientPregnancies('children')).length ? 'F' : 'U');
        if (indObj[indexRow]['Sex'] === 'U') indObj[indexRow]['ongoing'] = false;
        if (!$('input[name=children_radio]:checked').length) indObj[indexRow]['children_unanswered'] = true;
        if ($('input[name=siblings_radio]:checked').val() === 'siblings_No') indObj[indexRow]['only_child'] = true;
        addKeyToObject(indObj, indexRow, 'comment', 'form_id_comment');
        const own = String($('#form_id_comment').val() || '').trim();
        if (own) indObj[indexRow].patient_note = own;            // for the doctor: not on the drawing (js/pedigree.js)

        //year of birth and age
        const born = patientBirth();        // a date that cannot be true is not drawn (js/user-interface.js)
        if (born.year) {
            indObj[indexRow]['dbirth'] = born.date;
            indObj[indexRow]['Yob'] = String(born.year);

            var today = new Date();
            var age = today.getFullYear() - born.year;
            if (today.getMonth() + 1 < born.month || (today.getMonth() + 1 === born.month && today.getDate() < born.day)) {
                age--;
            }
            indObj[indexRow]['Age'] = age;
            if (age < 15) delete indObj[indexRow]['children_unanswered'];        // a child: not a question left without an answer
        };

        // index cancer
        $.extend(indObj[indexRow], patientCancers());
        const checks = [born.to_check, indObj[indexRow].to_check].filter(Boolean).join(', ');
        if (checks) indObj[indexRow].to_check = checks;
        if (indObj[indexRow].cancerNote) {
            // before the patient's own words, which may end with a full stop
            indObj[indexRow].comment = [indObj[indexRow].cancerNote, indObj[indexRow].comment].filter(Boolean).join(', ');
            delete indObj[indexRow].cancerNote;
        }

        //Add parents and grandparents
        var famObj = indObj.concat(patientRelatives('parents'))
            .concat(patientRelatives('gpp')).concat(patientRelatives('gpm'));
        LastIndivID=7; //numbering start from last IndivID

        //children
        let childrenObj = patientRelatives('children');
        childrenObj = childrenObj.concat(patientPregnancies('children'));
        if (childrenObj.length>0) {
            // the other parent of each child: one, or several ("Ces enfants ont-ils le même autre parent ?": no)
            const several = $('input[name=sameParent_radio]:checked').val() === 'sameParent_No' && childrenObj.filter(function (c) { return 'Union' in c; }).length > 1;
            const mother = indObj[indexRow]['Sex'] == 'F', partners = {};
            const partnerOf = function (union) {
                if (!partners[union]) {
                    LastIndivID += 1;
                    partners[union] = LastIndivID;
                    famObj.push({"FamID": "1", "Name": lang.partner_name + (union === '1' ? '' : ' ' + union), "IndivID": LastIndivID,
                        "FathID": "0", "MothID": "0", "Sex": mother ? 'M' : 'F', "Affected": "1", "Deceased": "0"});
                }
                return partners[union];
            };
            if (several) childrenObj.forEach(function (c) { if (c.Union) partnerOf(c.Union); });
            const first = Object.keys(partners).sort()[0] || '1';
            partnerOf(first);

            // add children; a child, or a pregnancy, whose other parent is not said: with the first, and the file says it
            for (let i = 0; i < childrenObj.length; i++) {
                const partnerID = partnerOf((several && childrenObj[i].Union) || first);
                if (several && !childrenObj[i].Union) childrenObj[i].parent_unanswered = true;
                delete childrenObj[i].Union;
                LastIndivID+=1
                childrenObj[i]["IndivID"]=LastIndivID;
                childrenObj[i]["FathID"]= (mother ? partnerID : '1');
                childrenObj[i]["MothID"]= (mother ? '1' : partnerID);
            }
        }
        famObj = famObj.concat(childrenObj);

        // siblings of the patient, of the father (grandparents 4 and 5), of the mother (6 and 7)
        [['siblings', '2', '3'], ['fatherSiblings', '4', '5'], ['motherSiblings', '6', '7']].forEach(function (g) {
            let rows = patientRelatives(g[0]).concat(patientPregnancies(g[0]));      // (the pregnancies of the parents)
            for (let i = 0; i < rows.length; i++) {
                LastIndivID+=1
                rows[i]["IndivID"]=LastIndivID;
                rows[i]["FathID"]= g[1];
                rows[i]["MothID"]= g[2];
            }
            // "même père seulement", "même mère seulement": children of one other partner of that parent
            ['P', 'M'].forEach(function (side) {
                let half = rows.filter(function (r) { return r.Parents === side; });
                if (!half.length) return;
                LastIndivID += 1;
                famObj.push({"FamID": "1", "Name": side === 'P' ? lang.ui_other_partner_father : lang.ui_other_partner_mother, "IndivID": LastIndivID,
                    "FathID": "0", "MothID": "0", "Sex": side === 'P' ? 'F' : 'M', "Affected": "1", "Deceased": "0"});
                half.forEach(function (r) { r[side === 'P' ? 'MothID' : 'FathID'] = LastIndivID; });
            });
            rows.forEach(function (r) { delete r.Parents; });
            famObj = famObj.concat(rows);
        });

        return famObj
    };  
});