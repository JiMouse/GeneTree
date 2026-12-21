// What the tool page shows (menu "Affichage" / "View" of the bar at the top of tool.html).
//
//   - its parts, each shown or hidden: the free text, the table, the pedigree, the clinical history
//     (the elements marked data-gt-section="freetext" | "table" | "pedigree" | "story");
//   - the drawing mode: the pedigree alone, as tall as the window, without the title of the page,
//     the editor of the person clicked docked on its right (as in GenoTree). Turned on, it leaves
//     only the pedigree ticked; turned off, it shows every part again. Ticking another part leaves it.
//
// A part hidden is only hidden: the table, the drawing and the text are kept in step as before
// (js/main_front.js, tableTreeSync), so the free text, the floating menu of the drawing and the
// exports keep working with the table out of sight. While the table is hidden, its "Export ..."
// menu (TSV, PED, GEDCOM, Phenopacket...) moves under the drawing.
//
// The choice is kept in the browser (localStorage 'genetree_view'). An address with ?vue=dessin (the former
// addresses of GenoTree, genotree/redirect.js) opens the drawing mode, ?vue=complet the whole page.
//
//   gtView.get()                 {freetext, table, pedigree, story, draw}
//   gtView.set(changes)          some of these changed, the page shown again, the choice saved
//   gtView.drawMode()            true in the drawing mode
//   gtView.drawingHeight()       the height of the drawing in the drawing mode (js/main_front.js, PedigreeArea)
var gtView = (function ($) {
	'use strict';

	var KEY = 'genetree_view';
	var PARTS = ['freetext', 'table', 'pedigree', 'story'];
	var DEFAULT = {freetext: true, table: true, pedigree: true, story: true, draw: false};
	var state = read();
	if (/[?&]vue=/.test(window.location.search)) save();

	function read() {
		var s = $.extend({}, DEFAULT);
		try {
			var saved = JSON.parse(localStorage.getItem(KEY) || '{}');
			Object.keys(DEFAULT).forEach(function (k) { if (typeof saved[k] === 'boolean') s[k] = saved[k]; });
		} catch (e) { /* no storage, or a damaged record: the whole page */ }
		try {
			var asked = new URLSearchParams(window.location.search).get('vue');
			if (asked === 'dessin' || asked === 'drawing') s.draw = true;
			if (asked === 'complet' || asked === 'full') { s = $.extend({}, DEFAULT); }
		} catch (e) {}
		if (s.draw) PARTS.forEach(function (p) { s[p] = (p === 'pedigree'); });
		return s;
	}

	function save() {
		try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
	}

	// the classes of <body> (css/main.css hides the parts), the boxes of the menu, the "Export ..." menu
	function showParts() {
		var body = document.body;
		if (!body) return;
		PARTS.forEach(function (p) { body.classList.toggle('gt-hide-' + p, !state[p]); });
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
			// drawing mode on: the pedigree alone; off: the whole page
			PARTS.forEach(function (p) { state[p] = changes.draw ? (p === 'pedigree') : true; });
		} else if (state.draw && PARTS.some(function (p) { return p !== 'pedigree' && state[p]; })) {
			state.draw = false;		// another part ticked: no longer the pedigree alone
		}
		save();
		showParts();
		if (state.draw && !before.draw) window.scrollTo(0, 0);
		if (state.pedigree && (!before.pedigree || state.draw !== before.draw || state.table !== before.table))
			redraw(!before.pedigree);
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
		var below = (buttons ? buttons.getBoundingClientRect().bottom - r.bottom : 50) + 20;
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
		$('#viewDrawMode').on('change', function () { set({draw: this.checked}); });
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
		drawingHeight: drawingHeight
	};
})(jQuery);
