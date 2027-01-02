/**
 * js/phenotype-ui.js
 *
 * CSP-compliant Vanilla JS UI for structured HPO & Orphanet phenotyping in tool.html.
 * Connects js/phenotype-core.js with DataGrid (`hot`), `tableTreeSync`, `NodeMenu` and exports.
 *
 * phenotype.html shows the same window as a page of its own, without a pedigree (openPage): the free text
 * first, nothing to apply to a person, and neither pins nor family exports.
 */
(function (window, $) {
  'use strict';

  var Engine = window.GeneTreePhenotype;
  if (!Engine) return;

  var state = {
    open: false,
    page: false,          // phenotype.html: no table, no pedigree
    rowIndex: 0,
    activeTab: 'catalog', // 'catalog' | 'orpha' | 'freetext' | 'exports'
    query: '',
    kindFilter: 'all',    // 'all' | 'hpo' | 'orpha'
    systemFilter: '',
    checklistOrphaId: '',
    freeText: '',
    extractedSelection: {},
    includeExcludedInCopy: false,
    draft: { diseases: [], hpo: [] },
    initialPhenotype: { diseases: [], hpo: [] },
    manual: [],           // the diseases of the table that are neither HPO nor Orphanet
    loading: false,
    failed: false,
  };

  var $backdrop = null;

  function isFr() {
    var l = window.GT_LANG || localStorage.getItem('language') || 'fr';
    return l !== 'eng' && l !== 'en';
  }

  function langCode() {
    return isFr() ? 'fr' : 'en';
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Clean label for Vanilla Disease1..3 columns & the drawing's legend
  function sanitizeVanillaLabel(name) {
    return String(name || '')
      .replace(/'/g, '’')
      .replace(/["<>]/g, '')
      .trim();
  }

  // ---------------- Catalogue, loaded at the first use ----------------

  function ensureCatalog() {
    if (Engine.isLoaded()) return Promise.resolve(Engine.getCatalog());
    state.loading = true;
    state.failed = false;
    return Engine.loadCatalog(new URL('data/phenotype-catalog.json', document.baseURI).href)
      .catch(function (e) { state.failed = true; console.error(e); throw e; })
      .finally(function () { state.loading = false; });
  }

  // ---------------- Row <-> Phenotype Synchronization ----------------

  function rowConditionsList(row) {
    if (!row) return [];
    var out = [];
    for (var i = 1; i <= 3; i++) {
      var d = row['Disease' + i];
      if (d && String(d).trim() !== '') {
        out.push({ name: String(d).trim(), age: row['Age' + i] });
      }
    }
    Object.keys(row).forEach(function (k) {
      if (/_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age' && row[k] != null) {
        out.push({ name: k.slice(0, -14), age: row[k] });
      }
    });
    return out;
  }

  function sameJson(a, b) { return JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b); }

  // Written in the table as one change: one Ctrl+Z brings everything back
  function saveDraftToHot() {
    if (typeof hot === 'undefined') return;
    var row = (hot.getSourceData() || [])[state.rowIndex];
    if (!row) return;
    var shown = Engine.buildPinnedConditions(state.draft, state.manual, langCode(), state.initialPhenotype);
    // a name already in the table is kept as it is written there ("microcéphalie"): the same disease, the same colour
    var suspected = function (n) { return /\(\?\)\s*$/.test(n); }, written = rowConditionsList(row).map(function (c) { return String(c.name); });
    shown.forEach(function (x) {
      var same = written.filter(function (n) { return Engine.normalizeText(n) === Engine.normalizeText(x.name) && suspected(n) === suspected(x.name); })[0];
      if (same) { x.name = same; x.written = true; }
    });
    var nameOf = function (x) { return x.written ? x.name : sanitizeVanillaLabel(x.name); };
    var next = {};
    Object.keys(row).forEach(function (k) {
      if (/_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age') next[k] = undefined;
    });
    for (var i = 0; i < 3; i++) {
      var item = shown[i];
      next['Disease' + (i + 1)] = item ? nameOf(item) : '';
      next['Age' + (i + 1)] = item && item.age != null ? String(item.age) : '';
    }
    shown.slice(3).forEach(function (extra) {   // more than three: the drawing's form, as FormatToTable does
      var k = nameOf(extra) + '_diagnosis_age', a = extra.age != null ? String(extra.age) : '';
      next[k] = next[k] === undefined ? a : next[k] + ', ' + (a || '?');
    });
    next.phenotype = state.draft.diseases.length || state.draft.hpo.length ? JSON.parse(JSON.stringify(state.draft)) : '';
    // every sign present in the table: those not pinned in the comment, "Scoliose (HPO)"
    next.comment = Engine.commentWithHpo(row.comment, state.draft, langCode(), state.initialPhenotype);

    var changes = Object.keys(next)
      .filter(function (k) { return !sameJson(next[k] === '' ? null : next[k], row[k] === '' ? null : row[k]); })
      .map(function (k) { return [state.rowIndex, k, next[k]]; });
    if (!changes.length) return;
    hot.setDataAtRowProp(changes, 'edit');
    if (window.tableTreeSync) window.tableTreeSync.toTree();
    updateToolbarBadge();
  }

  function updateToolbarBadge() {
    var $btnLabel = $('#phenoBtnLabel');
    var $badge = $('#phenoBtnBadge');
    if (!$btnLabel.length) return;
    $btnLabel.text(isFr() ? 'Phénotype HPO' : 'HPO Phenotype');

    if (typeof hot === 'undefined') return;
    var rows = hot.getSourceData() || [];
    var sel = hot.getSelectedLast ? hot.getSelectedLast() : null;
    var idx = sel && sel[0] >= 0 && sel[0] < rows.length ? sel[0] : 0;
    var row = rows[idx];
    var p = row && row.phenotype;
    var count = p ? ((p.diseases && p.diseases.length) || 0) + ((p.hpo && p.hpo.length) || 0) : 0;
    if (count > 0) {
      $badge.text(count).show();
    } else {
      $badge.hide();
    }
  }

  // ---------------- Download & Copy Helpers ----------------

  function downloadFile(content, filename, mime) {
    var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);
  }

  function copyToClip(text, $btn, feedback) {
    var done = function () {
      var orig = $btn.text();
      $btn.text(feedback);
      setTimeout(function () { $btn.text(orig); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, cb) {
    var $ta = $('<textarea>').appendTo('body').val(text).select();
    document.execCommand('copy');
    $ta.remove();
    if (cb) cb();
  }

  // ---------------- Draft Mutations ----------------

  function setHpoStatus(id, status) {
    var term = Engine.getTerm(id, langCode());
    if (!term) return;
    var existingIdx = state.draft.hpo.findIndex(function (h) { return h.id === term.id; });
    if (existingIdx >= 0) {
      if (state.draft.hpo[existingIdx].status === status) {
        state.draft.hpo.splice(existingIdx, 1);
      } else {
        state.draft.hpo[existingIdx].status = status;
        if (status === 'excluded') state.draft.hpo[existingIdx].pin = false;
      }
    } else {
      state.draft.hpo.push({
        id: term.id,
        label: term.labelFr || term.label,
        labelEn: term.labelEn || term.label,
        status: status,
        pin: status === 'present' && Engine.hasFreeColumn(state.draft, state.manual),   // a free column, else the comment
      });
    }
  }

  function setOrphaStatus(id, status) {
    var dis = Engine.getTerm(id, langCode());
    if (!dis) return;
    var idx = state.draft.diseases.findIndex(function (d) { return d.id === dis.id; });
    if (idx >= 0) {
      if (state.draft.diseases[idx].status === status) {
        state.draft.diseases.splice(idx, 1);
      } else {
        state.draft.diseases[idx].status = status;
        state.draft.diseases[idx].pin = status !== 'excluded';
      }
    } else {
      state.draft.diseases.push({
        id: dis.id,
        label: dis.labelFr || dis.label,
        labelEn: dis.labelEn || dis.label,
        status: status,
        pin: status !== 'excluded',
      });
    }
    if (!state.checklistOrphaId) state.checklistOrphaId = dis.id;
  }

  // ---------------- Rendering ----------------

  function ensureModalDom(pageBox) {
    if ($backdrop) return;
    var inside = '<div class="gtp-modal">' +
        '<div class="gtp-header" id="gtpHeader"></div>' +
        '<div class="gtp-tabs" id="gtpTabs"></div>' +
        '<div class="gtp-body" id="gtpBody"></div>' +
        '<div class="gtp-footer" id="gtpFooter"></div>' +
      '</div>';
    $backdrop = pageBox ? $(pageBox).addClass('gtp-page').html(inside)
      : $('<div class="gtp-backdrop" id="gtPhenotypeModal" role="dialog" aria-modal="true" style="display:none;">' + inside + '</div>').appendTo('body');

    // Escape closes; a click beside the window does not (nothing typed is lost by accident)
    $(document).on('keydown.gtPheno', function (e) {
      if (state.open && !state.page && e.key === 'Escape') cancelModal();
    });
    $backdrop.on('keydown', '#gtpManualInput', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); addManual(); }
    });

    // Delegated UI events (100% CSP-compliant, zero inline handlers)
    $backdrop.on('click', '[data-gtp-action]', function (e) {
      e.preventDefault();
      var $el = $(this);
      var act = $el.attr('data-gtp-action');
      var id = $el.attr('data-id');
      var val = $el.attr('data-val');

      if (act === 'close') cancelModal();
      else if (act === 'reset') resetPage();
      else if (act === 'save') { saveDraftToHot(); closeModal(); }
      else if (act === 'tab') { state.activeTab = val; renderModal(); }
      else if (act === 'kind') { state.kindFilter = val; renderBody(); }
      else if (act === 'hpo-status') { setHpoStatus(id, val); renderHeaderAndFooter(); renderBodyKeepScroll(); }
      else if (act === 'orpha-status') { setOrphaStatus(id, val); renderHeaderAndFooter(); renderBodyKeepScroll(); }
      else if (act === 'orpha-checklist') { state.checklistOrphaId = id; state.activeTab = 'orpha'; renderModal(); }
      else if (act === 'remove-manual') { state.manual.splice(Number(id), 1); renderBodyKeepScroll(); }
      else if (act === 'add-manual') addManual();
      else if (act === 'view-checklist') { state.checklistOrphaId = id; renderBody(); }
      else if (act === 'toggle-hpo-pin') {
        state.draft.hpo.forEach(function (h) { if (h.id === id) h.pin = !h.pin; });
        renderBodyKeepScroll();
      }
      else if (act === 'toggle-orpha-pin') {
        state.draft.diseases.forEach(function (d) { if (d.id === id) d.pin = d.pin === false; });
        renderBodyKeepScroll();
      }
      else if (act === 'remove-hpo') {
        state.draft.hpo = state.draft.hpo.filter(function (h) { return h.id !== id; });
        renderHeaderAndFooter(); renderBodyKeepScroll();
      }
      else if (act === 'remove-orpha') {
        state.draft.diseases = state.draft.diseases.filter(function (d) { return d.id !== id; });
        renderHeaderAndFooter(); renderBodyKeepScroll();
      }
      else if (act === 'ext-sel') {
        state.extractedSelection[id] = val;
        renderBodyKeepScroll();
      }
      else if (act === 'ext-apply') {
        applyFreeTextExtraction();
        state.activeTab = 'exports';
        renderModal();
      }
      else if (act === 'copy-codes') {
        var txt = Engine.formatPrescriptionHpo(state.draft, { includeExcluded: state.includeExcludedInCopy });
        copyToClip(txt, $el, isFr() ? 'Copié !' : 'Copied!');
        markTaken();
      }
      else if (act === 'copy-summary') {
        var row = getCurrentRow();
        var sum = Engine.formatClinicalSummary(Object.assign({}, row, { phenotype: state.draft }), langCode());
        copyToClip(sum, $el, isFr() ? 'Copié !' : 'Copied!');
        markTaken();
      }
      else if (act === 'dl-phenopacket-ind') {
        var r1 = Object.assign({}, getCurrentRow(), { phenotype: state.draft });
        var pkt1 = Engine.buildPhenopacket(r1);
        downloadFile(JSON.stringify(pkt1, null, 2), 'phenopacket_' + safePersonStem(r1) + '.json');
        markTaken();
      }
      else if (act === 'dl-phenopacket-fam') {
        var fam = familyRows(true);
        var pktFam = Engine.buildPhenopacket(fam.find(function (x) { return x.proband; }) || fam[0], fam);
        downloadFile(JSON.stringify(pktFam, null, 2), 'phenopacket_family_' + safePersonStem(getCurrentRow()) + '.json');
      }
      else if (act === 'dl-tsv') {
        downloadFile(Engine.exportFamilyTsv(state.page ? [Object.assign({}, getCurrentRow(), { phenotype: state.draft })] : familyRows(true), langCode()),
          state.page ? 'phenotype.tsv' : 'phenotypes_family.tsv', 'text/tab-separated-values;charset=utf-8');
        markTaken();
      }
    });

    $backdrop.on('input', '#gtpSearchInput', function () {
      state.query = $(this).val();
      renderCatalogList();
    });

    $backdrop.on('change', '#gtpSystemSelect', function () {
      state.systemFilter = $(this).val();
      renderCatalogList();
    });

    $backdrop.on('input', '#gtpFreeTextarea', function () {
      state.freeText = $(this).val();
      recomputeFreeTextExtraction();
      renderFreeTextResults();
    });

    // the text of a letter (PDF, Word, .txt) put in the box (js/text-file.js)
    $backdrop.on('click', '#gtpFile', function () { $('#gtpFileInput').trigger('click'); });
    $backdrop.on('change', '#gtpFileInput', function () {
      window.GeneTreeTextFile.load(this.files, fileTarget);
      this.value = '';
    });
    window.GeneTreeTextFile.bind($backdrop, '#gtpFreeTextarea', fileTarget);

    $backdrop.on('change', '[data-gtp-suggest]', function () {
      var key = $(this).attr('data-gtp-suggest'), id = $(this).val();
      suggestions.forEach(function (x) { if (suggestKey(x) === key) x.pick = id; });
      renderBodyKeepScroll();
    });

    $backdrop.on('change', '#gtpInclExclCheck', function () {
      state.includeExcludedInCopy = $(this).prop('checked');
    });

    $backdrop.on('change', '[data-gtp-orpha-status-select]', function () {
      var id = $(this).attr('data-gtp-orpha-status-select');
      var st = $(this).val();
      state.draft.diseases.forEach(function (d) {
        if (d.id === id) { d.pin = st !== 'excluded' && (d.status === 'excluded' || d.pin !== false); d.status = st; }
      });
      renderHeaderAndFooter(); renderBodyKeepScroll();
    });

    $backdrop.on('input', '[data-gtp-orpha-age]', function () {
      var id = $(this).attr('data-gtp-orpha-age');
      var v = $(this).val();
      state.draft.diseases.forEach(function (d) {
        if (d.id === id) d.age = v !== '' ? Number(v) : undefined;
      });
    });
  }

  function getCurrentRow() {
    if (state.page) return { Name: 'Patient' };
    if (typeof hot === 'undefined') return {};
    var rows = hot.getSourceData() || [];
    return rows[state.rowIndex] || {};
  }

  // the family for the exports, the diseases of the table included, without the "SansEnfant" rows
  function familyRows(withDraft) {
    var rows = JSON.parse(JSON.stringify((typeof hot !== 'undefined' && hot.getSourceData()) || []));
    if (withDraft && rows[state.rowIndex]) rows[state.rowIndex].phenotype = state.draft;
    rows.forEach(function (r, i) { if (!(withDraft && i === state.rowIndex)) r.conditions = rowConditionsList(r); });
    rows = typeof window.withoutNoChildrenRows === 'function' ? window.withoutNoChildrenRows(rows) : rows;
    return window.family && window.family.expandGroups ? window.family.expandGroups(rows) : rows;      // "3" in a symbol: three people
  }

  function safePersonStem(row) {
    var raw = (row && (row.civil_name || row.Name || row.IndivID)) || 'patient';
    return String(raw).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');
  }

  function renderHeaderAndFooter() {
    var fr = isFr();
    var row = getCurrentRow();
    var personName = row.civil_name || row.Name || ('Id. ' + (row.IndivID || '1'));
    var presCount = state.draft.hpo.filter(function (h) { return h.status === 'present'; }).length;
    var exclCount = state.draft.hpo.filter(function (h) { return h.status === 'excluded'; }).length;
    var orphaCount = state.draft.diseases.length;

    $('#gtpHeader').html(
      '<div>' +
        '<h3 class="gtp-title">' +
          (fr ? 'Phénotypage clinique structuré' : 'Structured Clinical Phenotyping') +
          (state.page ? '' : ' — <span class="gtp-title-person">' + esc(personName) + '</span>') +
          '<span class="gtp-pill gtp-pill-orpha">' + orphaCount + ' Orphanet</span>' +
          '<span class="gtp-pill gtp-pill-pres">' + presCount + ' HPO +</span>' +
          (exclCount ? '<span class="gtp-pill gtp-pill-excl">' + exclCount + ' NOT</span>' : '') +
        '</h3>' +
      '</div>' +
      (state.page ? '<button type="button" class="gtp-btn" data-gtp-action="reset"><i class="fa fa-eraser"></i> ' + (fr ? 'Nouveau patient' : 'New patient') + '</button>'
        : '<button type="button" class="gtp-btn" data-gtp-action="close" aria-label="' + (fr ? 'Fermer' : 'Close') + '">✕</button>')
    );

    var tabs = [
      { id: 'catalog', label: fr ? 'Catalogue HPO & Orphanet' : 'HPO & Orphanet Catalog' },
      { id: 'orpha', label: fr ? 'Checklist & Pistes Orphanet' : 'Orphanet Checklist & Matches' },
      { id: 'freetext', label: fr ? 'Extraction Texte Libre' : 'Free-Text Extractor' },
      { id: 'exports', label: (fr ? 'Dossier & Exports (' : 'Summary & Exports (') + (orphaCount + presCount + exclCount) + ')' },
    ];
    if (state.page) tabs.unshift(tabs.splice(2, 1)[0]);   // the free text first
    $('#gtpTabs').html(tabs.map(function (t, n) {
      return '<button type="button" class="gtp-tab' + (state.activeTab === t.id ? ' gtp-active' : '') + '" data-gtp-action="tab" data-val="' + t.id + '">' + (n + 1) + '. ' + esc(t.label) + '</button>';
    }).join(''));

    $('#gtpFooter').html(
      '<span class="text-muted small">' +
        sourcesText() +
      '</span>' +
      (state.page ? '' : '<div>' +
        '<button type="button" class="gtp-btn" data-gtp-action="close" style="margin-right:8px;padding:6px 12px;">' + (fr ? 'Annuler' : 'Cancel') + '</button>' +
        '<button type="button" class="gtp-btn gtp-btn-primary" data-gtp-action="save">' + (fr ? 'Appliquer à l’individu' : 'Apply to individual') + '</button>' +
      '</div>')
    );
  }

  // HPO and Orphadata ask to be named, with their version
  function sourcesText() {
    var c = Engine.getCatalog();
    return 'HPO ' + (c ? esc(c.version) : '') + ' · Orphadata (CC BY 4.0)';
  }

  function renderBodyKeepScroll() {
    var $list = $('#gtpCatalogList');
    var scroll = $list.length ? $list.scrollTop() : $('#gtpBody').scrollTop();
    if (state.activeTab === 'catalog' && $list.length) {
      renderCatalogList();
      $('#gtpCatalogList').scrollTop(scroll);
    } else if (state.activeTab === 'freetext' && $('#gtpFreeTextResults').length) {
      renderFreeTextResults();
    } else {
      renderBody();
      $('#gtpBody').scrollTop(scroll);
    }
  }

  function renderModal() {
    renderHeaderAndFooter();
    renderBody();
  }

  function renderBody() {
    var fr = isFr();
    var $body = $('#gtpBody');
    if (state.failed) {
      $body.html('<div style="padding:40px;text-align:center;color:var(--text-rose-title);">' +
        (fr ? 'Le catalogue HPO / Orphanet n’a pas pu être chargé. Rechargez la page.' : 'The HPO / Orphanet catalogue could not be loaded. Reload the page.') + '</div>');
      return;
    }
    if (state.loading || !Engine.isLoaded()) {
      $body.html('<div style="padding:40px;text-align:center;color:var(--text-muted);">' +
        (fr ? 'Chargement local du référentiel HPO & Orphanet...' : 'Loading local HPO & Orphanet catalog...') +
      '</div>');
      return;
    }

    if (state.activeTab === 'catalog') {
      var systems = Engine.getSystems(langCode());
      var sysOpts = '<option value="">' + (fr ? 'Tous les systèmes anatomiques' : 'All anatomical systems') + '</option>' +
        systems.map(function (s) {
          return '<option value="' + esc(s.code) + '"' + (state.systemFilter === s.code ? ' selected' : '') + '>' + esc(s.label) + '</option>';
        }).join('');

      $body.html(
        '<div class="gtp-search-bar">' +
          '<input type="search" id="gtpSearchInput" class="form-control input-sm" autocomplete="off" value="' + esc(state.query) + '" placeholder="' +
            esc(fr ? 'Rechercher un signe HPO (FR/EN), une maladie Orphanet, un synonyme, HP:0001250, ORPHA:558...' : 'Search HPO sign, Orphanet disease, synonym, HP:0001250, ORPHA:558...') + '">' +
          '<div class="gtp-filters">' +
            '<div class="gtp-seg">' +
              '<button type="button" class="' + (state.kindFilter === 'all' ? 'gtp-on' : '') + '" data-gtp-action="kind" data-val="all">' + (fr ? 'Tout' : 'All') + '</button>' +
              '<button type="button" class="' + (state.kindFilter === 'hpo' ? 'gtp-on' : '') + '" data-gtp-action="kind" data-val="hpo">' + (fr ? 'Signes HPO' : 'HPO Signs') + '</button>' +
              '<button type="button" class="' + (state.kindFilter === 'orpha' ? 'gtp-on' : '') + '" data-gtp-action="kind" data-val="orpha">' + (fr ? 'Maladies Orphanet' : 'Orphanet Diseases') + '</button>' +
            '</div>' +
            (state.kindFilter !== 'orpha' && systems.length ? '<select id="gtpSystemSelect" class="form-control input-sm" style="width:auto;max-width:280px;">' + sysOpts + '</select>' : '') +
          '</div>' +
        '</div>' +
        '<div class="gtp-list" id="gtpCatalogList"></div>'
      );
      renderCatalogList();
      $('#gtpSearchInput').trigger('focus');
      return;
    }

    if (state.activeTab === 'orpha') {
      renderOrphaTab($body);
      return;
    }

    if (state.activeTab === 'freetext') {
      $body.html(
        '<div class="gtp-card">' +
          '<h4 class="gtp-card-title">' + (fr ? 'Observation clinique ou courrier (extraction 100 % navigateur)' : 'Clinical observation (100% browser extraction)') + '</h4>' +
          '<textarea id="gtpFreeTextarea" class="form-control" rows="' + (state.page ? 10 : 4) + '" placeholder="' +
            esc(fr ? 'Ex : Enfant avec retard psychomoteur, microcéphalie et arachnodactylie, sans épilepsie ni anomalie cardiaque...' : 'E.g., Child with global developmental delay, microcephaly, without seizures or cardiac defect...') + '">' +
            esc(state.freeText) + '</textarea>' +
          '<div style="padding-top:6px;">' +
            '<button type="button" id="gtpFile" class="gtp-btn" title="' + esc(fr ? 'PDF, Word (.docx, .doc) ou .txt : lu sur cet ordinateur, rien n\'est envoyé. Le fichier peut aussi être déposé sur le texte.' : 'PDF, Word (.docx, .doc) or .txt: read on this computer, nothing is sent. The file can also be dropped on the text.') + '">' +
              '<i class="fa fa-file-text-o" aria-hidden="true"></i> ' + (fr ? 'Charger un courrier' : 'Load a letter') + '</button>' +
            '<input type="file" id="gtpFileInput" accept="' + window.GeneTreeTextFile.ACCEPT + '" aria-label="' + (fr ? 'Charger un courrier' : 'Load a letter') + '" style="display:none;">' +
            ' <span id="gtpFileStatus" class="small" aria-live="polite"></span>' +
          '</div>' +
          '<div id="gtpFreeTextHighlight"></div>' +
        '</div>' +
        '<div id="gtpFreeTextResults"></div>'
      );
      recomputeFreeTextExtraction();
      renderFreeTextResults();
      return;
    }

    if (state.activeTab === 'exports') {
      renderExportsTab($body);
    }
  }

  function collectFamilyReusableTerms() {
    if (typeof hot === 'undefined') return [];
    var rows = hot.getSourceData() || [];
    var seen = new Map();
    rows.forEach(function (r, idx) {
      if (idx === state.rowIndex || !r) return;
      var p = Engine.ensurePhenotype(r.phenotype, rowConditionsList(r));
      p.diseases.forEach(function (d) {
        if (!seen.has(d.id)) seen.set(d.id, { kind: 'orpha', id: d.id, label: isFr() ? (d.label || d.labelEn) : (d.labelEn || d.label) });
      });
      p.hpo.forEach(function (h) {
        if (!seen.has(h.id)) seen.set(h.id, { kind: 'hpo', id: h.id, label: isFr() ? (h.label || h.labelEn) : (h.labelEn || h.label) });
      });
    });
    return Array.from(seen.values());
  }

  // the status of a sign ("hpo") or of a disease ("orpha"): cur, what the record has of it
  function statusButtons(kind, id, cur, fr) {
    var button = function (cls, val, text) {
      var on = cur && cur.status === val;
      return '<button type="button" class="gtp-btn ' + cls + (on ? ' gtp-on' : '') + '" aria-pressed="' + !!on + '" data-gtp-action="' + kind + '-status" data-id="' + esc(id) + '" data-val="' + val + '">' + text + '</button>';
    };
    return kind === 'orpha'
      ? button('gtp-btn-susp', 'suspected', fr ? '? Suspecté' : '? Suspected') + button('gtp-btn-conf', 'confirmed', fr ? '✓ Confirmé' : '✓ Confirmed') + button('gtp-btn-excl', 'excluded', fr ? '✕ Exclu' : '✕ Excluded')
      : button('gtp-btn-pres', 'present', fr ? '✓ Présent' : '✓ Present') + button('gtp-btn-excl', 'excluded', fr ? '✕ Exclu (NOT)' : '✕ Excluded');
  }

  // what the record already has, above the search while nothing is searched
  function recordedHtml(fr) {
    var list = state.draft.diseases.map(function (d) { return ['orpha', d]; }).concat(state.draft.hpo.map(function (h) { return ['hpo', h]; }))
      .filter(function (x) { return state.kindFilter === 'all' || state.kindFilter === x[0]; });
    if (!list.length) return '';
    return '<div class="gtp-recorded"><div class="gtp-card-title">' + (fr ? 'Déjà enregistrés' : 'Already recorded') + ' (' + list.length + ')</div>' + list.map(function (x) {
      var label = fr ? (x[1].label || x[1].labelEn) : (x[1].labelEn || x[1].label), remove = fr ? 'Retirer' : 'Remove';
      return '<div class="gtp-row"><div class="gtp-row-main"><span class="gtp-code' + (x[0] === 'orpha' ? ' gtp-code-orpha' : '') + '">' + esc(x[1].id) + '</span><strong>' + esc(label) + '</strong></div>' +
        '<div class="gtp-actions">' + statusButtons(x[0], x[1].id, x[1], fr) +
        '<button type="button" class="gtp-btn" data-gtp-action="remove-' + x[0] + '" data-id="' + esc(x[1].id) + '" title="' + remove + '" aria-label="' + esc(remove + ' : ' + label) + '"><i class="fa fa-trash" aria-hidden="true"></i></button></div></div>';
    }).join('') + '</div>';
  }

  function renderCatalogList() {
    var fr = isFr();
    var $list = $('#gtpCatalogList');
    if (!$list.length) return;

    var hpoMap = new Map(state.draft.hpo.map(function (h) { return [h.id, h]; }));
    var disMap = new Map(state.draft.diseases.map(function (d) { return [d.id, d]; }));
    var html = '';

    if (state.query.trim().length < 2 && !state.systemFilter) html += recordedHtml(fr);
    if (state.query.trim().length < 2) {
      var famTerms = collectFamilyReusableTerms();
      if (famTerms.length) {
        html += '<div class="gtp-fam-bar"><div class="gtp-card-title" style="margin-bottom:4px;">' +
          (fr ? 'Déjà utilisés dans cette famille' : 'Already used in this family') + '</div>';
        famTerms.forEach(function (ft) {
          var on = ft.kind === 'orpha' ? disMap.has(ft.id) : hpoMap.has(ft.id);
          var act = ft.kind === 'orpha' ? 'orpha-status' : 'hpo-status';
          var val = ft.kind === 'orpha' ? 'confirmed' : 'present';
          html += '<button type="button" class="gtp-chip' + (on ? ' gtp-on' : '') + '" data-gtp-action="' + act + '" data-id="' + esc(ft.id) + '" data-val="' + val + '">+ ' + esc(ft.label) + ' <small>(' + esc(ft.id) + ')</small></button>';
        });
        html += '</div>';
      }
    }

    var results = Engine.searchCatalog(state.query, {
      lang: langCode(),
      kind: state.kindFilter,
      system: state.kindFilter === 'orpha' ? '' : state.systemFilter,
      limit: 90,
    });

    if (!results.length) {
      html += '<div style="padding:30px;text-align:center;color:var(--text-muted);">' + (state.query.trim().length < 2
        ? (fr ? 'Tapez un signe, une abréviation (DI, RCIU, CIA…), une maladie ou un code, ou choisissez un système.' : 'Type a sign, an abbreviation, a disease or a code, or choose a system.')
        : (fr ? 'Aucun résultat. Essayez le terme anglais : tous les signes HPO ne sont pas traduits.' : 'No matching terms.')) + '</div>';
      $list.html(html);
      return;
    }

    results.forEach(function (it) {
      if (it.kind === 'orpha') {
        var curD = disMap.get(it.id);
        html += '<div class="gtp-row">' +
          '<div class="gtp-row-main">' +
            '<span class="gtp-code gtp-code-orpha">' + esc(it.id) + '</span>' +
            '<strong>' + esc(it.label) + '</strong>' +
            (it.untranslated ? ' <span class="gtp-pill-en" title="Libellé anglais officiel (non traduit)">EN</span>' : '') +
            (it.matchedSynonym ? '<div class="gtp-sub">≈ ' + esc(it.matchedSynonym) + '</div>' : (fr && it.labelFr && it.labelEn ? '<div class="gtp-sub">' + esc(it.labelEn) + '</div>' : '')) +
          '</div>' +
          '<div class="gtp-actions">' +
            (it.hpoCount > 0 ? '<button type="button" class="gtp-btn" data-gtp-action="orpha-checklist" data-id="' + esc(it.id) + '">' + (fr ? 'Signes' : 'Signs') + ' (' + it.hpoCount + ') →</button>' : '') +
            statusButtons('orpha', it.id, curD, fr) +
          '</div>' +
        '</div>';
      } else {
        var curH = hpoMap.get(it.id);
        html += '<div class="gtp-row">' +
          '<div class="gtp-row-main">' +
            '<span class="gtp-code">' + esc(it.id) + '</span>' +
            '<span>' + esc(it.label) + '</span>' +
            (it.untranslated ? ' <span class="gtp-pill-en" title="Terme HPO non traduit en français">EN</span>' : '') +
            (it.systems && it.systems[0] ? ' <span class="gtp-pill-sys">' + esc(it.systems[0]) + '</span>' : '') +
            (it.matchedSynonym ? '<div class="gtp-sub">≈ ' + esc(it.matchedSynonym) + '</div>' : (fr && !it.untranslated && it.labelEn ? '<div class="gtp-sub">' + esc(it.labelEn) + '</div>' : '')) +
          '</div>' +
          '<div class="gtp-actions">' +
            statusButtons('hpo', it.id, curH, fr) +
          '</div>' +
        '</div>';
      }
    });

    $list.html(html);
  }

  function renderOrphaTab($body) {
    var fr = isFr();
    var presentIds = state.draft.hpo.filter(function (h) { return h.status === 'present'; }).map(function (h) { return h.id; });
    var excludedIds = state.draft.hpo.filter(function (h) { return h.status === 'excluded'; }).map(function (h) { return h.id; });
    // a disease is recorded (confirmed or suspected): no other one is suggested. A ruled out one does not count
    var known = state.draft.diseases.some(function (d) { return d.status !== 'excluded'; });
    var suggestions = presentIds.length && !known ? Engine.suggestDiseases(presentIds, excludedIds, { lang: langCode(), limit: 8 }) : [];
    var disMap = new Map(state.draft.diseases.map(function (d) { return [d.id, d]; }));
    var hpoMap = new Map(state.draft.hpo.map(function (h) { return [h.id, h]; }));

    var sugHtml = '<div class="gtp-card"><h4 class="gtp-card-title">' +
      (fr ? 'Pistes Orphanet suggérées selon les signes HPO saisis' : 'Suggested Orphanet matches from recorded HPO signs') + '</h4>';

    if (!presentIds.length) {
      sugHtml += '<p class="text-muted small" style="margin:0;">' + (fr ? 'Saisissez au moins un signe HPO présent pour afficher les pistes diagnostiques Orphanet.' : 'Add at least one present HPO sign to see matching Orphanet disorders.') + '</p>';
    } else if (!suggestions.length) {
      sugHtml += '<p class="text-muted small" style="margin:0;">' + (fr ? 'Aucune piste Orphanet annotée trouvée.' : 'No Orphanet matches found.') + '</p>';
    } else {
      sugHtml += '<p class="text-muted small">' + (fr ? 'Classement par ressemblance des signes : une aide à la réflexion, pas un diagnostic.' : 'Ranked by similarity of the signs: a prompt, not a diagnosis.') + '</p>';
      suggestions.forEach(function (sd) {
        var retenu = disMap.has(sd.id);
        sugHtml += '<div class="gtp-row" style="padding:6px 0;">' +
          '<div class="gtp-row-main">' +
            '<span class="gtp-code gtp-code-orpha">' + esc(sd.id) + '</span>' +
            '<strong>' + esc(sd.label) + '</strong> ' +
            '<span class="gtp-pill gtp-pill-pres">' + sd.matchedHpoIds.length + '/' + presentIds.length + ' HPO (score ' + sd.score + ')</span>' +
            (sd.contradicted && sd.contradicted.length ? '<div class="gtp-sub" style="color:var(--text-rose-against);">' + (fr ? 'Discordant : ' : 'Against: ') + esc(sd.contradicted.join(', ')) + '</div>' : '') +
          '</div>' +
          '<div class="gtp-actions">' +
            '<button type="button" class="gtp-btn" data-gtp-action="view-checklist" data-id="' + esc(sd.id) + '">' + (fr ? 'Voir checklist' : 'View checklist') + '</button>' +
            '<button type="button" class="gtp-btn gtp-btn-conf' + (retenu ? ' gtp-on' : '') + '" data-gtp-action="orpha-status" data-id="' + esc(sd.id) + '" data-val="' + (retenu ? disMap.get(sd.id).status : 'suspected') + '">' + (retenu ? (fr ? '✓ Retenu' : '✓ Selected') : (fr ? '+ Suspecter' : '+ Suspect')) + '</button>' +
          '</div>' +
        '</div>';
      });
    }
    sugHtml += '</div>';

    var chkHtml = '<div class="gtp-card"><h4 class="gtp-card-title">' + (fr ? 'Checklist des signes HPO par fréquence (Orphadata)' : 'HPO Checklist by Frequency (Orphadata)') + '</h4>';
    if (state.draft.diseases.length) {
      chkHtml += '<div style="margin-bottom:10px;">' + state.draft.diseases.map(function (d) {
        return '<button type="button" class="gtp-chip' + (state.checklistOrphaId === d.id ? ' gtp-on' : '') + '" data-gtp-action="view-checklist" data-id="' + esc(d.id) + '">' + esc(fr ? (d.label || d.labelEn) : (d.labelEn || d.label)) + '</button>';
      }).join('') + '</div>';
    }

    var checklist = state.checklistOrphaId ? Engine.getDiseaseChecklist(state.checklistOrphaId, langCode()) : null;
    if (!checklist) {
      chkHtml += '<p class="text-muted small" style="margin:0;">' + (fr ? 'Choisissez une maladie Orphanet dans le Catalogue ou parmi les pistes ci-dessus pour cocher rapidement ses signes cliniques.' : 'Select an Orphanet disorder to display its clinical checklist.') + '</p>';
    } else if (!checklist.groups.length) {
      chkHtml += '<p class="text-muted small" style="margin:0;">' + esc(checklist.label) + ' (' + esc(checklist.id) + ') : ' + (fr ? 'aucune annotation HPO dans Orphadata.' : 'no HPO annotations in Orphadata.') + '</p>';
    } else {
      chkHtml += '<div style="margin-bottom:8px;"><strong>' + esc(checklist.label) + '</strong> <span class="gtp-code gtp-code-orpha">' + esc(checklist.id) + '</span>' +
        (disMap.has(checklist.id) ? '' : ' <button type="button" class="gtp-btn" data-gtp-action="orpha-status" data-id="' + esc(checklist.id) + '" data-val="suspected">' + (fr ? '+ Ajouter en hypothèse' : '+ Add as suspected') + '</button>') + '</div>';
      checklist.groups.forEach(function (grp) {
        chkHtml += '<div class="gtp-freq-head">' + esc(grp.freqLabel) + ' (' + grp.terms.length + ')</div>';
        grp.terms.forEach(function (term) {
          var cur = hpoMap.get(term.id);
          chkHtml += '<div class="gtp-row" style="padding:5px 8px;">' +
            '<div class="gtp-row-main"><span class="gtp-code">' + esc(term.id) + '</span>' + esc(term.label) +
              (term.untranslated ? ' <span class="gtp-pill-en">EN</span>' : '') +
            '</div>' +
            '<div class="gtp-actions">' +
              '<button type="button" class="gtp-btn gtp-btn-pres' + (cur && cur.status === 'present' ? ' gtp-on' : '') + '" data-gtp-action="hpo-status" data-id="' + esc(term.id) + '" data-val="present">✓ ' + (fr ? 'Présent' : 'Present') + '</button>' +
              '<button type="button" class="gtp-btn gtp-btn-excl' + (cur && cur.status === 'excluded' ? ' gtp-on' : '') + '" data-gtp-action="hpo-status" data-id="' + esc(term.id) + '" data-val="excluded">✕ ' + (fr ? 'Exclu' : 'Excluded') + '</button>' +
            '</div>' +
          '</div>';
        });
      });
    }
    chkHtml += '</div>';

    $body.html((known ? '' : sugHtml) + chkHtml);
  }

  // Signs that the rules did not read (typing mistakes, other wordings), proposed by js/hpo-suggest.js in a
  // Web Worker started at the first text. Always "Ignorer" until the clinician chooses.
  var suggestions = [], suggestState = '', suggestWorker = null, suggestTimer = null;
  function suggestKey(x) { return 'sug-' + x.start + '-' + x.end; }
  function askSuggestions() {
    suggestions = []; suggestState = 'wait';
    clearTimeout(suggestTimer);
    var key = lastKey, text = state.freeText, lang = langCode();
    suggestTimer = setTimeout(function () {
      try {
        if (!suggestWorker) {
          suggestWorker = new Worker(new URL('js/hpo-suggest-worker.js', document.baseURI).href);
          suggestWorker.onmessage = function (e) { onSuggestions(e.data.id, e.data.list, e.data.error); };
          suggestWorker.onerror = function (e) { suggestWorker = null; onSuggestions(lastKey, null, e.message); };
        }
        suggestWorker.postMessage({ id: key, text: text, lang: lang });
      } catch (e) { onSuggestions(key, null, e.message); }
    }, 400);
  }
  function onSuggestions(key, list, error) {
    if (key !== lastKey) return;                      // the text changed meanwhile
    if (error) console.warn('hpo-suggest: ' + error);
    suggestState = error ? 'failed' : 'done';
    suggestions = list || [];
    suggestions.forEach(function (x) {
      x.pick = x.options[0].id;
      state.extractedSelection[suggestKey(x)] = 'off';
    });
    if (state.activeTab === 'freetext' && $('#gtpFreeTextResults').length) renderFreeTextResults();
  }

  var lastKey = '';
  // What js/text-file.js needs of this window. ticket(): another person, the window closed or emptied, so
  // that the text of a file still being read is never put in the wrong place.
  var opened = 0;
  var fileTarget = {
    next: { fr: ' et vérifiez chaque signe', en: ' and check each sign' },
    language: langCode,
    ticket: function () { return state.open ? opened : -1; },
    get: function () { return state.freeText; },
    set: function (text) {
      state.freeText = text;
      if ($('#gtpFreeTextarea').length) $('#gtpFreeTextarea').val(text).trigger('input');   // else another tab is shown: there on coming back
    },
    say: function (message, kind) {
      $('#gtpFileStatus').text(message).css('color', { ok: 'var(--text-ok-hpo)', warn: 'var(--text-warning)', error: 'var(--text-red-strong)' }[kind] || 'var(--text-muted)');
    }
  };

  var lastExtraction = { terms: [], diseases: [], spans: [] };
  function recomputeFreeTextExtraction() {
    if (!state.freeText.trim()) {
      lastExtraction = { terms: [], diseases: [], spans: [] };
      state.extractedSelection = {};
      lastKey = '';
      suggestions = [];
      return;
    }
    // back on this tab with the same text: the choices made are kept
    var key = [state.rowIndex, langCode(), state.freeText].join('|');
    if (key === lastKey) return;
    lastKey = key;
    lastExtraction = Engine.extractHpoFromText(state.freeText, { lang: langCode() });
    var sel = {};
    lastExtraction.terms.forEach(function (t) {
      sel[t.id] = t.isRelative || t.uncertain ? 'off' : t.status;   // a doubt: the clinician decides
    });
    lastExtraction.diseases.forEach(function (d) {
      sel[d.id] = 'suspected';
    });
    state.extractedSelection = sel;
    askSuggestions();
  }

  function renderFreeTextResults() {
    var fr = isFr();
    var text = state.freeText;
    if (!text.trim()) {
      $('#gtpFreeTextHighlight').empty();
      $('#gtpFreeTextResults').empty();
      return;
    }

    // Build highlighted preview safely
    var spans = (lastExtraction.spans || []).concat(suggestions.map(function (x) {
      return { start: x.start, end: x.end, id: x.pick, suggested: true };
    })).sort(function (a, b) { return a.start - b.start; });
    var cursor = 0;
    var hlHtml = '';
    spans.forEach(function (sp) {
      if (sp.start < cursor) return;
      if (sp.start > cursor) hlHtml += esc(text.slice(cursor, sp.start));
      var cls = sp.suggested ? 'gtp-hl-sugg' : sp.isRelative || sp.uncertain ? 'gtp-hl-check' : sp.status === 'excluded' ? 'gtp-hl-excl' : 'gtp-hl-pres';
      hlHtml += '<span class="' + cls + '" title="' + esc(sp.id) + '">' + esc(text.slice(sp.start, sp.end)) + '</span>';
      cursor = sp.end;
    });
    if (cursor < text.length) hlHtml += esc(text.slice(cursor));
    $('#gtpFreeTextHighlight').html('<div class="gtp-highlight-box">' + hlHtml + '</div>');

    var resHtml = '<div class="gtp-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
        '<h4 class="gtp-card-title" style="margin:0;">' + (fr ? 'Signes détectés (' : 'Detected signs (') + lastExtraction.terms.length + ')</h4>' +
        (lastExtraction.terms.length || lastExtraction.diseases.length || suggestions.length ? '<button type="button" class="gtp-btn gtp-btn-primary" data-gtp-action="ext-apply">' + (fr ? 'Ajouter la sélection au dossier' : 'Import selected terms') + '</button>' : '') +
      '</div>';

    if (!lastExtraction.terms.length) {
      resHtml += '<p class="text-muted small" style="margin:0;">' + (fr ? 'Aucun terme HPO reconnu dans ce texte.' : 'No HPO term detected yet.') + '</p>';
    } else {
      lastExtraction.terms.forEach(function (t) {
        var cur = state.extractedSelection[t.id] || 'off';
        resHtml += '<div class="gtp-row" style="padding:6px 0;">' +
          '<div class="gtp-row-main">' +
            '<span class="gtp-code">' + esc(t.id) + '</span><strong>' + esc(t.label) + '</strong> ' +
            '<span class="text-muted small">« ' + esc(t.evidence) + ' »</span>' +
            (t.isRelative ? ' <span class="gtp-pill-en">' + (fr ? 'Apparenté' : 'Relative') + '</span>' : '') +
            (t.uncertain ? ' <span class="gtp-pill-en">' + (t.conflict ? (fr ? 'Présent et absent dans le texte' : 'Both present and absent in the text') : (fr ? 'À vérifier' : 'To check')) + '</span>' : '') +
          '</div>' +
          '<div class="gtp-actions">' +
            '<button type="button" class="gtp-btn gtp-btn-pres' + (cur === 'present' ? ' gtp-on' : '') + '" data-gtp-action="ext-sel" data-id="' + esc(t.id) + '" data-val="present">' + (fr ? 'Présent' : 'Present') + '</button>' +
            '<button type="button" class="gtp-btn gtp-btn-excl' + (cur === 'excluded' ? ' gtp-on' : '') + '" data-gtp-action="ext-sel" data-id="' + esc(t.id) + '" data-val="excluded">' + (fr ? 'Exclu (NOT)' : 'Excluded') + '</button>' +
            '<button type="button" class="gtp-btn' + (cur === 'off' ? ' gtp-on' : '') + '" data-gtp-action="ext-sel" data-id="' + esc(t.id) + '" data-val="off">' + (fr ? 'Ignorer' : 'Ignore') + '</button>' +
          '</div>' +
        '</div>';
      });
    }
    lastExtraction.diseases.forEach(function (d) {
      var on = state.extractedSelection[d.id] !== 'off';
      resHtml += '<div class="gtp-row" style="padding:6px 0;"><div class="gtp-row-main"><span class="gtp-code gtp-code-orpha">' + esc(d.id) + '</span><strong>' + esc(d.label) + '</strong></div>' +
        '<div class="gtp-actions">' +
          '<button type="button" class="gtp-btn gtp-btn-susp' + (on ? ' gtp-on' : '') + '" data-gtp-action="ext-sel" data-id="' + esc(d.id) + '" data-val="suspected">' + (fr ? '? Suspecté' : '? Suspected') + '</button>' +
          '<button type="button" class="gtp-btn' + (on ? '' : ' gtp-on') + '" data-gtp-action="ext-sel" data-id="' + esc(d.id) + '" data-val="off">' + (fr ? 'Ignorer' : 'Ignore') + '</button>' +
        '</div></div>';
    });
    resHtml += '</div>' + suggestionsHtml(fr);
    $('#gtpFreeTextResults').html(resHtml);
  }

  function suggestionsHtml(fr) {
    if (!suggestions.length) {
      return suggestState === 'wait' ? '<p class="text-muted small" id="gtpSuggestWait">' + (fr ? 'Recherche d’autres formulations…' : 'Looking for other wordings…') + '</p>'
        : suggestState === 'failed' ? '<p class="text-muted small">' + (fr ? 'Les propositions n’ont pas pu être chargées ; les signes détectés ci-dessus restent valables.' : 'The proposals could not be loaded; the signs detected above are not affected.') + '</p>' : '';
    }
    var name = function (o) { return fr ? (o.label || o.labelEn) : (o.labelEn || o.label); };
    return '<div class="gtp-card" id="gtpSuggestions">' +
      '<h4 class="gtp-card-title" style="margin:0 0 4px;">' + (fr ? 'Propositions à vérifier (' : 'Proposals to check (') + suggestions.length + ') <span class="gtp-pill-en">' + (fr ? 'bêta' : 'beta') + '</span></h4>' +
      '<p class="text-muted small" style="margin:0 0 4px;">' + (fr ? 'Fautes de frappe et formulations absentes du dictionnaire, souvent justes mais pas toujours. Rien n’est ajouté sans votre choix.' : 'Typing mistakes and wordings the dictionary does not have, often right but not always. Nothing is added unless you choose it.') + '</p>' +
      suggestions.map(function (x) {
        var key = suggestKey(x), cur = state.extractedSelection[key] || 'off';
        var button = function (val, cls, text) {
          return '<button type="button" class="gtp-btn' + cls + (cur === val ? ' gtp-on' : '') + '" data-gtp-action="ext-sel" data-id="' + esc(key) + '" data-val="' + val + '">' + text + '</button>';
        };
        return '<div class="gtp-row" style="padding:6px 0;"><div class="gtp-row-main">' +
            (x.options.length > 1
              ? '<select class="form-control input-sm gtp-suggest-select" data-gtp-suggest="' + esc(key) + '" aria-label="' + (fr ? 'Signe proposé' : 'Proposed sign') + '">' +
                x.options.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === x.pick ? ' selected' : '') + '>' + esc(name(o)) + ' (' + esc(o.id) + ')</option>'; }).join('') + '</select> '
              : '<span class="gtp-code">' + esc(x.options[0].id) + '</span><strong>' + esc(name(x.options[0])) + '</strong> ') +
            '<span class="text-muted small">« ' + esc(x.evidence) + ' »</span>' +
            (x.kind === 'typo' ? ' <span class="gtp-pill-en">' + (fr ? 'Faute de frappe ?' : 'Typing mistake?') + '</span>' : '') +
            (x.isRelative ? ' <span class="gtp-pill-en">' + (fr ? 'Apparenté' : 'Relative') + '</span>' : '') +
            (x.status === 'excluded' ? ' <span class="gtp-pill-en">' + (fr ? 'Négation dans la phrase' : 'Negation in the sentence') + '</span>' : '') +
          '</div><div class="gtp-actions">' +
            button('present', ' gtp-btn-pres', fr ? 'Présent' : 'Present') +
            button('excluded', ' gtp-btn-excl', fr ? 'Exclu (NOT)' : 'Excluded') +
            button('off', '', fr ? 'Ignorer' : 'Ignore') +
          '</div></div>';
      }).join('') + '</div>';
  }

  function applyFreeTextExtraction() {
    lastExtraction.terms.forEach(function (t) {
      var st = state.extractedSelection[t.id];
      var known = state.draft.hpo.find(function (h) { return h.id === t.id; });
      if ((st === 'present' || st === 'excluded') && !(known && known.status === st)) setHpoStatus(t.id, st);
    });
    lastExtraction.diseases.forEach(function (d) {
      var st = state.extractedSelection[d.id];
      if (st && st !== 'off' && !state.draft.diseases.some(function (x) { return x.id === d.id; })) setOrphaStatus(d.id, st);
    });
    suggestions.forEach(function (x) {
      var st = state.extractedSelection[suggestKey(x)];
      var known = state.draft.hpo.find(function (h) { return h.id === x.pick; });
      if ((st === 'present' || st === 'excluded') && !(known && known.status === st)) setHpoStatus(x.pick, st);
    });
  }

  function renderExportsTab($body) {
    var fr = isFr();
    var pres = state.draft.hpo.filter(function (h) { return h.status === 'present'; });
    var excl = state.draft.hpo.filter(function (h) { return h.status === 'excluded'; });

    var html = '<div class="gtp-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-bottom:10px;">' +
        '<h4 class="gtp-card-title" style="margin:0;">' + (fr ? 'Exports rapides (sans serveur)' : 'Quick Serverless Exports') + '</h4>' +
        '<label style="font-weight:normal;font-size:12px;margin:0;cursor:pointer;">' +
          '<input type="checkbox" id="gtpInclExclCheck"' + (state.includeExcludedInCopy ? ' checked' : '') + '> ' +
          (fr ? 'Inclure les NOT HP:... dans la copie des codes' : 'Include NOT HP:... in code copy') +
        '</label>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;">' +
        '<button type="button" class="gtp-btn" data-gtp-action="copy-codes"><i class="fa fa-clipboard"></i> ' + (fr ? 'Copier codes HPO (SeqOIA / Auragen)' : 'Copy HPO IDs') + '</button>' +
        '<button type="button" class="gtp-btn" data-gtp-action="copy-summary"><i class="fa fa-file-text-o"></i> ' + (fr ? 'Copier résumé (Courrier / DPI)' : 'Copy clinical summary') + '</button>' +
        '<button type="button" class="gtp-btn" data-gtp-action="dl-phenopacket-ind"><i class="fa fa-download"></i> Phenopacket v2 (' + (state.page ? '' : fr ? 'Individu ' : 'Individual ') + '.json)</button>' +
        (state.page ? '' : '<button type="button" class="gtp-btn" data-gtp-action="dl-phenopacket-fam"><i class="fa fa-download"></i> Phenopacket v2 (' + (fr ? 'Famille' : 'Family') + ' .json)</button>') +
        '<button type="button" class="gtp-btn" data-gtp-action="dl-tsv"><i class="fa fa-table"></i> Export TSV' + (state.page ? '' : fr ? ' (Famille)' : ' (Family)') + '</button>' +
      '</div>' +
    '</div>';

    html += '<div class="gtp-card">' +
      (state.page ? '' : '<p class="text-muted small"><i class="fa fa-thumb-tack"></i> ' +
        (fr ? 'Les éléments épinglés (📌) remplissent les colonnes Pathologie 1..3 de la table et s’affichent sur l’arbre ; tous les autres signes restent sauvegardés dans le JSON.' : 'Pinned items (📌) populate Disease1..3 and show on the pedigree drawing; all other HPO signs remain saved in the JSON.') +
      '</p>') +
      '<h4 class="gtp-card-title">' + (fr ? 'Maladies Orphanet (' : 'Orphanet diseases (') + state.draft.diseases.length + ')</h4>';

    if (!state.draft.diseases.length) {
      html += '<p class="text-muted small">' + (fr ? 'Aucune maladie Orphanet.' : 'No Orphanet disease.') + '</p>';
    } else {
      state.draft.diseases.forEach(function (d) {
        html += '<div class="gtp-row" style="padding:6px 0;">' +
          '<div class="gtp-row-main"><span class="gtp-code gtp-code-orpha">' + esc(d.id) + '</span><strong>' + esc(fr ? (d.label || d.labelEn) : (d.labelEn || d.label)) + '</strong></div>' +
          '<div class="gtp-actions">' +
            '<select class="form-control input-sm" style="width:auto;height:26px;padding:2px 6px;font-size:11px;" data-gtp-orpha-status-select="' + esc(d.id) + '">' +
              '<option value="confirmed"' + (d.status === 'confirmed' ? ' selected' : '') + '>' + (fr ? 'Confirmé' : 'Confirmed') + '</option>' +
              '<option value="suspected"' + (d.status === 'suspected' ? ' selected' : '') + '>' + (fr ? 'Suspecté (?)' : 'Suspected') + '</option>' +
              '<option value="excluded"' + (d.status === 'excluded' ? ' selected' : '') + '>' + (fr ? 'Exclu' : 'Excluded') + '</option>' +
            '</select>' +
            '<input type="number" min="0" placeholder="' + (fr ? 'Âge' : 'Age') + '" value="' + esc(d.age != null ? d.age : '') + '" data-gtp-orpha-age="' + esc(d.id) + '" class="form-control input-sm" style="width:62px;height:26px;padding:2px 6px;font-size:11px;">' +
            (d.status !== 'excluded' && !state.page ? '<button type="button" class="gtp-btn gtp-btn-pin' + (d.pin !== false ? ' gtp-on' : '') + '" data-gtp-action="toggle-orpha-pin" data-id="' + esc(d.id) + '" title="Afficher sur l’arbre">📌</button>' : '') +
            '<button type="button" class="gtp-btn" data-gtp-action="remove-orpha" data-id="' + esc(d.id) + '"><i class="fa fa-trash"></i></button>' +
          '</div>' +
        '</div>';
      });
    }

    html += '<h4 class="gtp-card-title" style="margin-top:14px;">' + (fr ? 'Signes HPO présents (' : 'Present HPO signs (') + pres.length + ')</h4>';
    if (!pres.length) {
      html += '<p class="text-muted small">' + (fr ? 'Aucun signe HPO présent.' : 'No present HPO sign.') + '</p>';
    } else {
      pres.forEach(function (h) {
        html += '<div class="gtp-row" style="padding:5px 0;">' +
          '<div class="gtp-row-main"><span class="gtp-code">' + esc(h.id) + '</span>' + esc(fr ? (h.label || h.labelEn) : (h.labelEn || h.label)) + '</div>' +
          '<div class="gtp-actions">' +
            (state.page ? '' : '<button type="button" class="gtp-btn gtp-btn-pin' + (h.pin ? ' gtp-on' : '') + '" data-gtp-action="toggle-hpo-pin" data-id="' + esc(h.id) + '" title="Épingler sur l’arbre">📌</button>') +
            '<button type="button" class="gtp-btn" data-gtp-action="hpo-status" data-id="' + esc(h.id) + '" data-val="excluded">→ NOT</button>' +
            '<button type="button" class="gtp-btn" data-gtp-action="remove-hpo" data-id="' + esc(h.id) + '"><i class="fa fa-trash"></i></button>' +
          '</div>' +
        '</div>';
      });
    }

    if (excl.length) {
      html += '<h4 class="gtp-card-title" style="margin-top:14px;color:var(--text-rose-title);">' + (fr ? 'Signes HPO exclus / NOT (' : 'Excluded HPO signs (') + excl.length + ')</h4>';
      excl.forEach(function (h) {
        html += '<div class="gtp-row" style="padding:5px 0;">' +
          '<div class="gtp-row-main" style="text-decoration:line-through;color:var(--text-muted);"><span class="gtp-code" style="text-decoration:none;color:var(--text-rose-title);">NOT ' + esc(h.id) + '</span>' + esc(fr ? (h.label || h.labelEn) : (h.labelEn || h.label)) + '</div>' +
          '<div class="gtp-actions">' +
            '<button type="button" class="gtp-btn" data-gtp-action="hpo-status" data-id="' + esc(h.id) + '" data-val="present">→ +</button>' +
            '<button type="button" class="gtp-btn" data-gtp-action="remove-hpo" data-id="' + esc(h.id) + '"><i class="fa fa-trash"></i></button>' +
          '</div>' +
        '</div>';
      });
    }

    if (state.page) { $body.html(html + '</div>'); return; }   // without a table, only what has a code is exported

    html += '<h4 class="gtp-card-title" style="margin-top:14px;">' + (fr ? 'Autres pathologies, sans code' : 'Other diseases, without a code') + '</h4>';
    state.manual.forEach(function (c, i) {
      html += '<div class="gtp-row" style="padding:5px 0;"><div class="gtp-row-main">' + esc(String(c.name).replace(/_/g, ' ')) + (c.age ? ' <span class="text-muted small">(' + esc(c.age) + ')</span>' : '') + '</div>' +
        '<div class="gtp-actions"><button type="button" class="gtp-btn" data-gtp-action="remove-manual" data-id="' + i + '"><i class="fa fa-trash"></i></button></div></div>';
    });
    html += '<div style="display:flex;gap:6px;margin-top:6px;"><input type="text" id="gtpManualInput" class="form-control input-sm" autocomplete="off" placeholder="' + (fr ? 'Pathologie absente du catalogue' : 'A disease missing from the catalogue') + '">' +
      '<button type="button" class="gtp-btn" data-gtp-action="add-manual">' + (fr ? 'Ajouter' : 'Add') + '</button></div>';

    html += '</div>';
    $body.html(html);
  }

  // ---------------- Public Entry Points ----------------

  function addManual() {
    var v = String($('#gtpManualInput').val() || '').trim();
    if (!v) return;
    state.manual.push({ name: v, age: '' });
    renderBodyKeepScroll();
    $('#gtpManualInput').trigger('focus');
  }

  function readRow(row) {
    var conds = rowConditionsList(row);
    state.draft = Engine.ensurePhenotype(row.phenotype, conds);
    state.initialPhenotype = JSON.parse(JSON.stringify(state.draft));
    state.manual = Engine.buildPinnedConditions(null, conds, langCode(), state.draft);
    state.before = JSON.stringify([state.draft, state.manual]);
    state.checklistOrphaId = state.draft.diseases[0] ? state.draft.diseases[0].id : '';
  }

  function openForRow(rowIndex) {
    if (typeof hot === 'undefined' || state.open) return;
    ensureModalDom();
    var rows = hot.getSourceData() || [];
    var idx = rowIndex >= 0 && rowIndex < rows.length ? rowIndex : 0;
    var row = rows[idx] || {};

    state.open = true;
    state.rowIndex = idx;
    state.activeTab = 'catalog';
    state.query = '';
    state.systemFilter = '';
    state.freeText = row.comment || '';
    opened++;
    readRow(row);
    $backdrop.css('display', 'flex');
    renderModal();
    if (Engine.isLoaded()) return;
    ensureCatalog().then(function () {
      if (!state.open || state.rowIndex !== idx) return;
      readRow(row);   // the diseases already typed in the table get their code
      renderModal();
    }, function () { if (state.open) renderModal(); });
    renderModal();
  }

  // ---- phenotype.html ----
  function openPage(box) {
    state.page = state.open = true;
    ensureModalDom(box);
    clearPage();
    var loading = ensureCatalog();
    renderModal();
    loading.then(renderModal, renderModal);
    // nothing is kept: leaving with signs neither copied nor downloaded asks first
    window.addEventListener('beforeunload', function (e) {
      if (state.before !== JSON.stringify(state.draft)) { e.preventDefault(); e.returnValue = ''; }
    });
  }
  function clearPage() {
    opened++;
    state.activeTab = 'freetext';
    state.query = state.systemFilter = state.freeText = state.checklistOrphaId = '';
    state.kindFilter = 'all';
    state.draft = { diseases: [], hpo: [] };
    markTaken();
  }
  function markTaken() { if (state.page) state.before = JSON.stringify(state.draft); }
  function resetPage() {
    var filled = state.freeText.trim() || state.draft.hpo.length || state.draft.diseases.length;
    if (filled && !window.confirm(isFr() ? 'Effacer le texte et les signes de ce patient ?' : 'Clear the text and the signs of this patient?')) return;
    clearPage();
    renderModal();
    $('#gtpFreeTextarea').trigger('focus');
  }

  function openForIndivId(indivId) {
    if (typeof hot === 'undefined') return;
    if (window.tableTreeSync) window.tableTreeSync.toTable();   // someone just added on the drawing
    var idx = (hot.getSourceData() || []).findIndex(function (r) { return String(r.IndivID) === String(indivId); });
    if (idx >= 0) openForRow(idx);
  }

  function cancelModal() {
    var changed = state.before !== JSON.stringify([state.draft, state.manual]);
    if (changed && !window.confirm(isFr() ? 'Fermer sans enregistrer les modifications ?' : 'Close without saving the changes?')) return;
    closeModal();
  }

  function closeModal() {
    state.open = false;
    if ($backdrop) $backdrop.hide();
  }

  // ---------------- Initialization & Hooks ----------------

  $(document).ready(function () {
    var box = document.getElementById('phenotypePage');
    if (box) openPage(box);

    $('#pheno_edit_btn').on('click', function () {
      var sel = typeof hot !== 'undefined' && hot.getSelectedLast ? hot.getSelectedLast() : null;
      openForRow(sel ? sel[0] : 0);
    });

    $('#myCheckHPO').on('change', function () {
      if (this.checked) ensureCatalog().catch(function () {});
    });

    $('#exportPhenopacket').on('click', function () {
      ensureCatalog().catch(function () {}).then(function () {
        var clean = familyRows(false);
        var proband = clean.find(function (r) { return r.proband; }) || clean[0] || {};
        var pkt = Engine.buildPhenopacket(proband, clean);
        downloadFile(JSON.stringify(pkt, null, 2), 'GeneTree_phenopacket_' + safePersonStem(proband) + '_' + getFormattedTime() + '.json');
        tellLeftOut(clean);
      });
    });
    // said when the file is saved, once for the same family (not for comments alone): what a Phenopacket has no place for, and who is written without parents
    var leftTold = '';
    function tellLeftOut(rows) {
      var some = function (f) { return rows.some(f); }, kind = function (r) { return optionKind(r.Option); };
      var left = [[some(function (r) { return r.carrier; }), 'pheno_left_carrier'], [some(function (r) { return /twin$/.test(kind(r)); }), 'pheno_left_twins'],
        [some(function (r) { return r.normal_workup; }), 'pheno_left_workup'], [some(function (r) { return /^(?:miscarriage|termination|stillbirth|ectopic|pregnancy)$/.test(kind(r)); }), 'pheno_left_pregnancy'],
        [some(function (r) { return String(r.comment || '').split(/,\s*/).some(function (x) { return x.trim() && !/\(HPO\)$/.test(x.trim()); }); }), 'pheno_left_comments']]
        .filter(function (x) { return x[0]; }).map(function (x) { return lang[x[1]]; });
      var adopted = rows.filter(function (r) { return kind(r) === 'adopted_in' && r.FathID && String(r.FathID) !== '0'; }).map(function (r) { return r.civil_name || r.Name || r.IndivID; });
      var said = [left.length ? lang.pheno_left.replace('{list}', function () { return left.join(', '); }) : '', adopted.length ? lang.pheno_adopted.replace('{names}', function () { return adopted.join(', '); }) : ''].filter(Boolean).join('\n\n');
      if (!said || said === leftTold || (!adopted.length && left.join() === lang.pheno_left_comments)) return;
      leftTold = said;
      alert(lang.pheno_saved + '\n\n' + said);
    }

    $('#exportPhenotypeTsv').on('click', function () {
      ensureCatalog().catch(function () {}).then(function () {
        var clean = familyRows(false);
        downloadFile(Engine.exportFamilyTsv(clean, langCode()), datedName('GeneTree_phenotypes_') + '.tsv', 'text/tab-separated-values;charset=utf-8');
      });
    });

    if (typeof hot !== 'undefined' && hot.addHook) {
      hot.addHook('afterSelectionEndByProp', updateToolbarBadge);
      hot.addHook('afterChange', updateToolbarBadge);
    }

    var prevLangHook = window.onLanguageChanged;
    window.onLanguageChanged = function () {
      if (typeof prevLangHook === 'function') prevLangHook.apply(this, arguments);
      updateToolbarBadge();
      if (state.open) renderModal();
    };

    updateToolbarBadge();
  });

  window.GeneTreePhenotypeUI = {
    openForRow: openForRow,
    openForIndivId: openForIndivId,
    openPage: openPage,
    close: closeModal,
    ensureCatalog: ensureCatalog,
    // where a letter dropped on the page goes when the text of the HPO window is on screen (js/main_front.js)
    letterTarget: function () { return state.open && $('#gtpFreeTextarea').is(':visible') ? fileTarget : null; },
  };
})(window, jQuery);