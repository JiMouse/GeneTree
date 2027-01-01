// What the tool page shows (menu "Affichage" / "View" of the bar at the top of tool.html).
//
//   - its parts, each shown or hidden: the free text, the table, the pedigree, the clinical history, the
//     prescription, the report
//     (the elements marked data-gt-section="freetext" | "table" | "pedigree" | "story" | "prescription" | "report");
//   - the drawing mode: the pedigree alone, as tall as the window, without the title of the page,
//     the editor of the person clicked docked on its right. Turned on, it leaves
//     only the pedigree ticked; turned off, it shows every part again. Ticking another part leaves it.
//
// The prescription and the report (js/report.js) are not touched by the drawing mode: ticked, they are under the clinical
// history, on the page and in the window of the drawing mode; unticked, in neither, until ticked again.
//
// A part hidden is only hidden: the table, the drawing and the text are kept in step as before
// (js/main_front.js, tableTreeSync), so the free text, the floating menu of the drawing and the
// exports keep working with the table out of sight. While the table is hidden, its "Export ..."
// menu (TSV, PED, GEDCOM, Phenopacket...) moves under the drawing.
//
// The choice is kept in the browser (localStorage 'genetree_view'). The address tool.html?vue=dessin (where the
// former addresses, genotree/, lead) opens the drawing mode, as if it were ticked.
//
// The drawing too (section "Dessin" of the menu): the generations numbered
// I, II, III on the left; the brothers and sisters by year of birth (off: in the order of the table); a person drawn
// twice when that removes a crossing; the legend of the diseases on the drawing; the horizontal spacing. Kept in
// localStorage 'genetree_drawing', given to the drawing as options of js/pedigree.js (window.opts).
//
// In the drawing mode, the free text and the clinical history open each in a window over the drawing (the buttons
// #popFreeText and #popStory above the drawing, shown in that mode only), without leaving it: the part itself is moved into
// the window, and back to its place when the window closes.
//
// The tabs of oncology ("canrisk") and NeuroDev of "Fiche détaillée" (section "Fiche" of the menu): each shown
// or hidden, kept in localStorage 'genetree_tabs'. A tab hidden keeps its values (js/indexWidgets.js).
//
// The reference curves (growth, birth) are chosen in a window opened from the menu; js/references.js keeps them.
//
// The colours of the page (light, dark, automatic) are in the menu too; js/theme.js keeps the choice.
//
//   gtView.get()                 {freetext, table, pedigree, story, prescription, report, draw}
//   gtView.set(changes)          some of these changed, the page shown again, the choice saved
//   gtView.drawMode()            true in the drawing mode
//   gtView.drawingHeight()       the height of the drawing in the drawing mode (js/main_front.js, PedigreeArea)
//   gtView.drawing()             {generation_numbers, sort_by_birth, draw_twice, show_legend, spacing, hide_names, use_patterns, show_onco}
//   gtView.setDrawing(changes)   some of these changed, the family drawn again (no Undo step), the choice saved
//   gtView.look()                the options of js/pedigree.js for the screen: larger symbols, the names under them…
//   gtView.redrawFamily()        the family drawn again as it is (no Undo step)
//   gtView.pop(part)             'freetext' | 'story': its window opened (drawing mode), closed if it is open
//   gtView.tabs()                {canrisk, neurodev}; gtView.setTabs(changes)
//   gtView.riskNames()           true when the names are written in the CanRisk and BOADICEA files; gtView.setRiskNames(on)
var gtView = (function ($) {
	'use strict';

	var KEY = 'genetree_view';
	var PARTS = ['freetext', 'table', 'pedigree', 'story'];
	var DEFAULT = {freetext: true, table: true, pedigree: true, story: true, prescription: true, report: true, draw: false};
	var state = read();
	if (/[?&]vue=dessin(&|$)/.test(window.location.search)) {
		state.draw = true;
		PARTS.forEach(function (p) { state[p] = (p === 'pedigree'); });
		save();
		// asked once: a reload keeps what the user has chosen since
		try {
			var q = new URLSearchParams(window.location.search);
			q.delete('vue');
			history.replaceState(history.state, '', window.location.pathname + (q.toString() ? '?' + q : '') + window.location.hash);
		} catch (e) {}
	}

	function read() {
		var s = $.extend({}, DEFAULT);
		try {
			var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
			Object.keys(DEFAULT).forEach(function (k) { if (typeof saved[k] === 'boolean') s[k] = saved[k]; });
			// saved before the report had its box: it was hidden with the clinical history
			if (typeof saved.report !== 'boolean' && saved.story === false && !saved.draw) s.report = false;
			// saved before the prescription had its own box: as the report
			if (typeof saved.prescription !== 'boolean') s.prescription = s.report;
		} catch (e) { /* no storage, or a damaged record: the whole page */ }
		if (s.draw) PARTS.forEach(function (p) { s[p] = (p === 'pedigree'); });
		return s;
	}

	function save() {
		try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
	}

	// ---- the drawing ----
	var DRAW_KEY = 'genetree_drawing';
	var DRAW_DEFAULT = {generation_numbers: false, sort_by_birth: true, draw_twice: true, show_legend: true, spacing: 1, hide_names: false, use_patterns: false, show_onco: false};
	var drawing = (function () {
		var d = $.extend({}, DRAW_DEFAULT);
		try {
			var saved = JSON.parse(localStorage.getItem(DRAW_KEY) || '{}');
			Object.keys(DRAW_DEFAULT).forEach(function (k) {
				if (typeof saved[k] === typeof DRAW_DEFAULT[k] && (k !== 'spacing' || (saved[k] >= 0.5 && saved[k] <= 2.5))) d[k] = saved[k];
			});
		} catch (e) {}
		return d;
	})();
	function setDrawing(changes) {
		$.extend(drawing, changes);
		try { localStorage.setItem(DRAW_KEY, JSON.stringify(drawing)); } catch (e) {}
		showDrawing();
		var o = window.opts;
		if (!o) return drawing;
		$.extend(o, drawing);
		redrawFamily();
		return drawing;
	}
	// the options of the page may still hold the family before the last changes made on the drawing: the one of now
	function familyOfNow(o) {
		var now = window.gtHistory && gtHistory.current(o);
		if (now) o.dataset = ptree.copy_dataset(now);
	}
	function redrawFamily() {
		var o = window.opts;
		if (!o || !window.ptree || !$('#' + o.targetDiv + ' > svg').length) return;
		familyOfNow(o);
		$('#' + o.targetDiv).empty();
		ptree.build(o);
		// the colours beside the diseases of the editor open
		if (window.gtNodes && gtNodes.refreshEditor) gtNodes.refreshEditor(o, $('#id_name').val());
	}
	// the drawing on the screen, the same in the drawing mode and on the whole page. Format A4 has its own sizes
	// (js/main_front.js, A4_SCREEN when it is turned off)
	function look() { return ptree.screen_look(); }
	function showDrawing() {
		$('#viewPanel input[data-gt-draw]').each(function () {
			var k = this.getAttribute('data-gt-draw');
			if (this.type === 'checkbox') this.checked = !!drawing[k];
			else this.value = Math.round(drawing[k] * 100);
		});
		$('#viewSpacingValue').text(Math.round(drawing.spacing * 100) + ' %');
	}

	// ---- the tabs of the person's box ----
	var TABS_KEY = 'genetree_tabs';
	var tabs = {canrisk: true, neurodev: true};
	try {
		var savedTabs = JSON.parse(localStorage.getItem(TABS_KEY) || '{}');
		Object.keys(tabs).forEach(function (k) { if (typeof savedTabs[k] === 'boolean') tabs[k] = savedTabs[k]; });
	} catch (e) {}
	function setTabs(changes) {
		$.extend(tabs, changes);
		try { localStorage.setItem(TABS_KEY, JSON.stringify(tabs)); } catch (e) {}
		showTabBoxes();
		$(document).trigger('gtTabsChanged');
		return tabs;
	}
	function showTabBoxes() {
		$('#viewPanel input[data-gt-tab]').each(function () { this.checked = !!tabs[this.getAttribute('data-gt-tab')]; });
	}

	// ---- the names in the CanRisk and BOADICEA files: left out unless this box is ticked (js/canrisk_file.js) ----
	var RISK_NAMES_KEY = 'genetree_risk_names', riskNames = false;
	try { riskNames = localStorage.getItem(RISK_NAMES_KEY) === '1'; } catch (e) {}
	function setRiskNames(on) {
		riskNames = !!on;
		try { if (riskNames) localStorage.setItem(RISK_NAMES_KEY, '1'); else localStorage.removeItem(RISK_NAMES_KEY); } catch (e) {}
		$('#viewRiskNamesBox').prop('checked', riskNames);
	}

	// ---- the windows of the drawing mode ----
	var POPS = {
		freetext: {part: '#freeTextBlock', title: 'viewFreeText', button: '#popFreeText', at: 'left+8 top+36', focus: '#freeText'},
		story: {part: '#storyBlock', title: 'viewStory', button: '#popStory', at: 'left+8 bottom-8'}
	};
	function closePop(k) { if (POPS[k].win) POPS[k].win.dialog('close'); }
	function pop(k) {
		var o = POPS[k];
		if (!o) return;
		if (o.win) { closePop(k); return; }
		if (!state.draw) return;
		if (window.NodeMenu) NodeMenu.close();		// it would stay over the window
		var part = $(o.part), place = $('<span hidden></span>').insertBefore(part);
		o.win = $('<div class="gt-pop"></div>').append(part);
		o.win.dialog({
			title: (window.lang && lang[o.title]) || '',
			dialogClass: 'nm-editor gt-pop-window',
			width: Math.min(620, $(window).width() - 20),
			height: Math.min(k === 'story' ? 280 : 330, $(window).height() - 40),
			position: {my: k === 'story' ? 'left bottom' : 'left top', at: o.at, of: '#pedigrees', collision: 'fit'},
			close: function () {
				place.replaceWith(part);
				o.win.dialog('destroy').remove();
				o.win = null;
				$(o.button).attr('aria-pressed', 'false').removeClass('active');
			}
		});
		$(o.button).attr('aria-pressed', 'true').addClass('active');
		if (o.focus) $(o.focus).trigger('focus');
	}

	// the classes of <body> (css/main.css hides the parts), the boxes of the menu, the "Export ..." menu
	function showParts() {
		var body = document.body;
		if (!body) return;
		PARTS.forEach(function (p) { body.classList.toggle('gt-hide-' + p, !state[p]); });
		['prescription', 'report'].forEach(function (p) { body.classList.toggle('gt-hide-' + p, !state[p]); });
		body.classList.toggle('gt-view-draw', !!state.draw);
		$('#viewPanel input[data-gt-view]').each(function () { this.checked = !!state[this.getAttribute('data-gt-view')]; });
		$('#viewDrawMode').prop('checked', !!state.draw);
		var menu = $('#exportMenu');
		if (menu.length) {
			if (state.table) { $('#exportMenuHome').after(menu); menu.removeClass('dropup'); }
			else { $('#exportMenuDraw').after(menu); menu.addClass('dropup'); }
		}
	}

	// the drawing fitted to its new size (and drawn again if it was hidden: drawn out of sight, it has no size)
	function redraw(wasHidden) {
		var o = window.opts;
		if (!o || !window.PedigreeArea || !state.pedigree) return;
		PedigreeArea.resize(o);
		if (wasHidden && window.ptree && $('#' + o.targetDiv + ' > svg').length) {
			familyOfNow(o);		// the people just added were off the drawing after a change of mode
			$('#' + o.targetDiv).empty();
			ptree.build(o);
		}
		if (window.gtZoom && $('#' + o.targetDiv + ' > svg').length && (wasHidden || !gtZoom.userMoved || !gtZoom.fitsInView(o)))
			gtZoom.fit(o, 0, 1);
	}

	function set(changes) {
		var before = $.extend({}, state);
		$.extend(state, changes);
		if ('draw' in changes) {
			// drawing mode on: the pedigree alone; off: the whole page (the prescription and the report as the user left them)
			PARTS.forEach(function (p) { state[p] = changes.draw ? (p === 'pedigree') : true; });
		} else if (state.draw && PARTS.some(function (p) { return p !== 'pedigree' && state[p]; })) {
			state.draw = false;		// another part ticked: no longer the pedigree alone
		}
		save();
		if (!state.draw) Object.keys(POPS).forEach(closePop);		// the parts back in the page
		showParts();
		if (state.draw && !before.draw) window.scrollTo(0, 0);
		if (state.pedigree && (!before.pedigree || state.draw !== before.draw || state.table !== before.table))
			redraw(!before.pedigree || state.draw !== before.draw);
		return state;
	}

	function drawingHeight() {
		var pedigrees = document.getElementById('pedigrees');
		if (!pedigrees) return 500;
		// above the drawing: the bar of the menu and the buttons over it; below: the buttons under it,
		// whatever the height of the drawing is now, and 20 px (the pattern fills at the end of the page
		// reach 15 px below it)
		var r = pedigrees.getBoundingClientRect();
		var top = r.top + window.pageYOffset;
		var buttons = document.getElementById('pedigreeButtons');
		var below = (buttons ? buttons.getBoundingClientRect().bottom - r.bottom : 50) + (state.draw ? 4 : 20);
		// the buttons Undo, Redo... are in #pedigrees, above the SVG (in #pedigree, opts.targetDiv)
		var svg = window.opts && document.querySelector('#' + opts.targetDiv + ' > svg');
		var over = svg ? Math.max(0, r.height - svg.getBoundingClientRect().height) : 26;
		return Math.max(360, Math.floor(window.innerHeight - top - over - below));
	}

	// at once, before the page is shown (the scripts are deferred: the page is read, not yet drawn)
	showParts();

	$(function () {
		$('#viewPanel').on('click', function (e) { e.stopPropagation(); });		// the menu stays open
		$('#viewPanel input[data-gt-view]').on('change', function () {
			var c = {};
			c[this.getAttribute('data-gt-view')] = this.checked;
			set(c);
		});
		// the diseases proposed (Onco, HPO): the two boxes above the table, which the drawing mode hides
		var showDiseases = function () {
			$('#viewPanel input[data-gt-diseases]').each(function () { this.checked = $('#' + this.getAttribute('data-gt-diseases')).prop('checked') === true; });
		};
		$('#viewPanel input[data-gt-diseases]').on('change', function () {
			document.getElementById(this.getAttribute('data-gt-diseases')).click();
			showDiseases();
		});
		$('#dropdownView').on('show.bs.dropdown', showDiseases);
		$('#viewDrawMode').on('change', function () { set({draw: this.checked}); });
		var showTheme = function () { $('#viewPanel input[name=gtTheme]').each(function () { this.checked = this.value === gtTheme.get(); }); };
		$('#viewPanel input[name=gtTheme]').on('change', function () { if (this.checked) gtTheme.set(this.value); });
		$(document).on('gtthemechange', showTheme);
		showTheme();
		// the bar: the other language, "Maladies et couleurs…"
		$('#barLanguage').on('click', function () { $(window.GT_LANG === 'eng' ? '#LangSetterFr' : '#LangSetterEng').trigger('click'); });
		$('#fh_edit_settings').on('click', function () { $('#dropdownView').removeClass('open'); $('#viewMenu').attr('aria-expanded', 'false'); });
		// the reference curves of the user (js/references.js)
		$('#viewCurves').on('click', function () {
			$('#dropdownView').removeClass('open'); $('#viewMenu').attr('aria-expanded', 'false');
			gtReferences.open();
		});
		$('#popFreeText').on('click', function () { pop('freetext'); });
		$('#popStory').on('click', function () { pop('story'); });
		showTabBoxes();
		$('#viewPanel input[data-gt-tab]').on('change', function () {
			var c = {};
			c[this.getAttribute('data-gt-tab')] = this.checked;
			setTabs(c);
		});
		$('#viewRiskNamesBox').prop('checked', riskNames).on('change', function () { setRiskNames(this.checked); });
		showDrawing();
		$('#viewPanel input[data-gt-draw][type=checkbox]').on('change', function () {
			var c = {};
			c[this.getAttribute('data-gt-draw')] = this.checked;
			setDrawing(c);
		});
		// the spacing: shown while the slider moves, the family drawn again when it is let go
		$('#viewPanel input[data-gt-draw=spacing]').on('input', function () {
			$('#viewSpacingValue').text(this.value + ' %');
		}).on('change', function () { setDrawing({spacing: (+this.value || 100) / 100}); });
		// the texts of the page (and the bar at the top) are in place: the drawing as tall as the window allows
		$(window).on('load', function () { if (state.draw) redraw(false); });
		// in the drawing mode, what is above or below the drawing may change (the bar at the top on two
		// lines, the message of a table that cannot be drawn, the A4 info): the drawing follows
		if (window.ResizeObserver) {
			new ResizeObserver(function () {
				var o = window.opts;
				if (!state.draw || !o || !window.PedigreeArea) return;
				if (Math.abs(drawingHeight() - o.height) > 1) PedigreeArea.resize(o);
			}).observe(document.body);
		}
	});

	return {
		get: function () { return $.extend({}, state); },
		set: set,
		drawMode: function () { return !!state.draw; },
		drawing: function () { return $.extend({}, drawing); },
		setDrawing: setDrawing,
		look: look,
		redrawFamily: redrawFamily,
		pop: pop,
		tabs: function () { return $.extend({}, tabs); },
		setTabs: setTabs,
		riskNames: function () { return riskNames; },
		setRiskNames: setRiskNames,
		drawingHeight: drawingHeight
	};
})(jQuery);
