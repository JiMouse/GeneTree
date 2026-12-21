// The colour of a disease, changed by a click on it: in the legend of the drawing (js/pedigree.js) or beside the
// disease in the editor of a person (js/nodes.js). A small box: a palette, any colour, the patterns.
// The list of all the diseases (added, removed, reset) is "Maladies et couleurs…" in the menu Affichage.
//
//   gtColours.open(type, anchor)   the box of a disease (its key in opts.diseases), beside anchor (an element)
//   gtColours.set(type, colour)    its colour changed (or the name of a pattern), the family drawn again (no Undo step)
//   gtColours.close()
var gtColours = (function ($) {
	'use strict';

	var PALETTE = ['#e6194b', '#f58231', '#ffe119', '#bfef45', '#3cb44b', '#469990', '#42d4f4', '#4363d8', '#000075',
	               '#911eb4', '#f032e6', '#fabed4', '#dcbeff', '#aaffc3', '#9a6324', '#800000', '#808000', '#a9a9a9'];
	var box = null, back = null;

	function t(k) { return (window.lang && lang[k]) || k; }
	function find(type) { return (opts.diseases || []).filter(function (d) { return d.type === type; })[0]; }

	function set(type, colour) {
		if (!find(type)) return;
		opts.diseases = opts.diseases.map(function (d) { return $.extend({}, d, d.type === type ? {colour: colour} : {}); });
		try { sessionStorage.setItem('diseases', JSON.stringify(opts.diseases)); } catch (e) {}
		gtView.redrawFamily();
		$(document).trigger('gtColoursChanged');
	}

	function close() {
		if (!box) return;
		box.remove(); box = null;
		$(document).off('.gtcolour');
		$(window).off('.gtcolour');
		if (back && document.contains(back) && back.focus) back.focus();
		back = null;
	}

	function open(type, anchor) {
		close();
		var d = find(type);
		if (!d || !anchor) return;
		var r = anchor.getBoundingClientRect(), now = String(d.colour).toLowerCase();
		var names = (typeof dicoD === 'function' ? dicoD() : {}), name = names[type.toLowerCase()] || type.replace(/_/g, ' ');
		name = name.charAt(0).toUpperCase() + name.slice(1);
		back = anchor;
		box = $('<div class="gt-colour-box" role="dialog"></div>').attr('aria-label', t('colour_of') + ' ' + name);
		box.append($('<div class="gt-colour-title"></div>').text(name));
		var colours = $('<div class="gt-colour-grid"></div>').appendTo(box), pats = $('<div class="gt-colour-grid gt-colour-patterns"></div>').appendTo(box);
		function swatch(value, title) {
			return $('<button type="button" class="gt-colour-swatch"></button>').attr({'data-colour': value, title: title, 'aria-label': title})
				.toggleClass('gt-on', value.toLowerCase() === now).on('click', function () { back = null; close(); set(type, value); });
		}
		PALETTE.forEach(function (c) { swatch(c, c).css('background', c).appendTo(colours); });
		patterns().forEach(function (p, i) {
			swatch(p, p).append($('<svg aria-hidden="true"><rect width="100%" height="100%" fill="' + patternsId()[i] + '"></rect></svg>')).appendTo(pats);
		});
		// any colour: read once chosen (change), not at each move in the picker
		var any = $('<input type="color">').val(/^#[0-9a-f]{6}$/i.test(d.colour) ? d.colour : '#e6194b')
			.on('change', function () { var v = this.value; back = null; close(); set(type, v); });
		box.append($('<label class="gt-colour-any"></label>').append(any, $('<span></span>').text(t('colour_other'))));
		if (opts.use_patterns) box.append($('<p class="gt-colour-note"></p>').text(t('colour_patterns_on')));
		var host = document.fullscreenElement || document.body;
		box.appendTo(host);
		var w = box.outerWidth(), h = box.outerHeight();
		box.css({left: Math.max(8, Math.min(window.innerWidth - w - 8, r.left)),
			top: r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6});
		box.find('.gt-on, button').first().trigger('focus');
		setTimeout(function () {
			$(document).on('mousedown.gtcolour', function (e) { if (!$(e.target).closest('.gt-colour-box').length) { back = null; close(); } });
		}, 0);
		$(document).on('keydown.gtcolour', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
		$(window).on('resize.gtcolour', close);
	}

	return {open: open, close: close, set: set};
})(jQuery);
