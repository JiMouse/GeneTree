// GeneTree: the buttons above the drawing (Undo, Redo, New family, Centre, Full screen, Rearrange).
// Written for GeneTree (it replaces pedigreejs's pbuttons); the history is js/history.js.
//
//   gtToolbar.add(opts)            the buttons, in #opts.btn_target, and what they do
//   gtToolbar.update(opts)         Undo and Redo greyed out when there is nothing to undo or redo
//   gtToolbar.newFamily(opts)      the history forgotten, a new family: the index case and his/her parents
//   gtToolbar.retitle(opts)        the titles of the buttons in the language of the page
//   gtToolbar.isFullscreen()       the drawing is full screen
(function(gtToolbar, $) {

	var BUTTONS = [		// icon, its title (lang), id
		['fa-undo', 'undo'],
		['fa-repeat', 'redo'],
		['fa-refresh', 'reset'],
		['fa-arrows', 'center', 'center'],
		['fa-arrows-alt', 'fullscreen', 'fullscreen'],
		['fa-th', 'rearrange']		// "Réorganiser": shown while someone has been moved (js/pedigree.js)
	];

	function target(opts) { return $('#' + ((opts && opts.btn_target) || 'pedigree_history')); }
	function words() { return (typeof title !== 'undefined' && title) || {}; }

	gtToolbar.add = function(opts) {
		var bar = target(opts);
		BUTTONS.forEach(function(b) {
			var icon = $('<i class="fa fa-lg" aria-hidden="true"></i>').addClass(b[0]);
			if(b[2]) icon.attr('id', b[2]);
			bar.append($('<span class="gt-history-btn"></span>').append('&nbsp;', icon));	// side by side
		});
		gtToolbar.retitle(opts);
		bar.find('.fa-th').toggle(!!(opts.dataset && ptree.hasPositions(opts.dataset)));
		listen(opts);
	};

	// the titles of the buttons in the language of the page (again after a change of language)
	gtToolbar.retitle = function(opts) {
		var bar = target(opts), t = words();
		BUTTONS.forEach(function(b) { bar.find('.' + b[0]).attr('title', t[b[1]] || ''); });
	};

	gtToolbar.isFullscreen = function() {
		return !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement);
	};

	function toggleFullscreen(opts) {
		if(gtToolbar.isFullscreen()) {
			var exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
			if(exit) exit.call(document);
			return;
		}
		var el = document.getElementById(opts.targetDiv);
		var enter = el && (el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen);
		if(enter) enter.call(el);
	}

	// the family shown again, from the history (after Undo or Redo, entering or leaving full screen)
	function show(opts, dataset) {
		if(dataset) opts.dataset = dataset;
		$('#' + opts.targetDiv).empty();
		ptree.build(opts);
	}

	function confirmNewFamily(opts) {
		var L = (typeof lang !== 'undefined' && lang) || {};
		$('<div id="msgDialog"></div>').text(L.confirmReset || '').dialog({
			title: L.reset_dialogs, resizable: false, height: 'auto', width: 400, modal: true,
			buttons: [
				{text: L.continue, click: function() {
					$(document).trigger('gtReset');
					gtToolbar.newFamily(opts);
					$(this).dialog('close');
				}},
				{text: L.cancel, click: function() { $(this).dialog('close'); }}
			]
		});
	}

	function listen(opts) {
		$(document).on('fullscreenchange webkitfullscreenchange mozfullscreenchange', function() {
			show(opts, gtHistory.current(opts));
		});
		$('#fullscreen').on('click', function() { toggleFullscreen(opts); });

		target(opts).on('click', function(e) {
			e.stopPropagation();
			var b = $(e.target);
			if(b.hasClass('disabled')) return false;
			if(b.hasClass('fa-undo')) show(opts, gtHistory.undo(opts));
			else if(b.hasClass('fa-repeat')) show(opts, gtHistory.redo(opts));
			else if(b.hasClass('fa-refresh')) confirmNewFamily(opts);
			else if(b.hasClass('fa-th')) {		// "Réorganiser": everyone back to his/her place in the layout
				var dataset = ptree.copy_dataset(gtHistory.current(opts));
				dataset.forEach(function(p) { delete p.Position; });
				opts.dataset = dataset;
				ptree.rebuild(opts);
			} else if(b.hasClass('fa-arrows')) gtZoom.fit(opts);
			$(document).trigger('fhChange', [opts]);
		});
	}

	// A new family: the index case (a woman by default) and his/her parents; the history and what the tab
	// kept in sessionStorage forgotten (js/history.js, clear)
	gtToolbar.newFamily = function(opts) {
		var L = (typeof lang !== 'undefined' && lang) || {};
		gtHistory.clear(opts);
		opts.dataset = [
			{name: 'm21', display_name: L.father, sex: 'M', top_level: true},
			{name: 'f21', display_name: L.mother, sex: 'F', top_level: true},
			{name: 'ch1', display_name: 'Index', sex: 'F', mother: 'f21', father: 'm21', proband: true, status: '0'}
		];
		ptree.rebuild(opts);
	};

	gtToolbar.update = function(opts) {
		var bar = target(opts), at = gtHistory.index(opts);
		bar.find('.fa-undo').toggleClass('disabled', at <= 1);
		bar.find('.fa-repeat').toggleClass('disabled', at >= gtHistory.size(opts));
	};

}(window.gtToolbar = window.gtToolbar || {}, jQuery));
