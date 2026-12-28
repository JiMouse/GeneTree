// The colours of the pages: light, dark, or automatic (the setting of the device). css/colours.css and css/dark.css hold them.
//
// Loaded without "defer", before the stylesheets: data-theme is on <html> before anything is drawn, no white flash.
//   <script src="js/theme.js" data-default="light"></script>      what the page does while nothing has been chosen
//
// One choice for every page that loads this script, kept in the browser (localStorage 'genetree_theme'), and followed at
// once by the other pages open. The pedigree is always on white, as it is printed and exported; so is the paper.
//
//   gtTheme.get()        'auto' | 'light' | 'dark'
//   gtTheme.set(choice)
//   gtTheme.shown()      'light' | 'dark'
// The event 'gtthemechange' is sent to the document when the choice changes.
var gtTheme = (function () {
	'use strict';
	var KEY = 'genetree_theme', FORMER = 'genetic_test_theme';		// FORMER: when only "Comprendre mon test" had the choice
	var CHOICES = ['auto', 'light', 'dark'];
	var script = document.currentScript, byDefault = script && script.getAttribute('data-default');
	if (CHOICES.indexOf(byDefault) < 0) byDefault = 'light';
	var device = window.matchMedia('(prefers-color-scheme: dark)');
	var choice = read();

	function read() {
		var saved = null;
		try { saved = localStorage.getItem(KEY) || localStorage.getItem(FORMER); } catch (e) { /* storage blocked */ }
		return CHOICES.indexOf(saved) < 0 ? byDefault : saved;
	}
	function shown() { return choice === 'auto' ? (device.matches ? 'dark' : 'light') : choice; }
	function show() { document.documentElement.setAttribute('data-theme', shown()); }
	function changed() {
		show();
		document.dispatchEvent(new CustomEvent('gtthemechange'));
	}
	show();
	if (device.addEventListener) device.addEventListener('change', show); else device.addListener(show);
	window.addEventListener('storage', function (e) {
		if (e.key === KEY || e.key === null) { choice = read(); changed(); }
	});

	return {
		get: function () { return choice; },
		set: function (c) {
			if (CHOICES.indexOf(c) < 0) return;
			choice = c;
			try { localStorage.setItem(KEY, c); localStorage.removeItem(FORMER); } catch (e) { /* storage blocked: for this page only */ }
			changed();
		},
		shown: shown
	};
})();
