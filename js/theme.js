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
//   <button type="button" data-gt-theme></button>       a button that goes from one choice to the next: its picture and its
//                                                       text are written here, in the language of the page (<html lang>)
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

	// ---- the buttons ----
	var TEXT = {
		fr: {label: 'Couleurs : ', auto: 'Automatique', light: 'Mode clair', dark: 'Mode sombre'},
		en: {label: 'Colours: ', auto: 'Automatic', light: 'Light mode', dark: 'Dark mode'}
	};
	var ICONS = {
		auto: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5A8.5 8.5 0 0 1 12 20.5Z" fill="currentColor"/>',
		light: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2V4.5M12 19.5V22M2 12H4.5M19.5 12H22M4.9 4.9L6.7 6.7M17.3 17.3L19.1 19.1M4.9 19.1L6.7 17.3M17.3 6.7L19.1 4.9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
		dark: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4A7 7 0 0 0 20 14.5Z" fill="currentColor"/>'
	};
	function buttons() {
		var t = TEXT[document.documentElement.lang === 'en' ? 'en' : 'fr'];
		document.querySelectorAll('[data-gt-theme]').forEach(function (b) {
			b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[choice] + '</svg><span>' + t[choice] + '</span>';
			b.title = t.label + t[choice];
			b.setAttribute('aria-label', t.label + t[choice]);
		});
	}
	document.addEventListener('DOMContentLoaded', function () {
		var all = document.querySelectorAll('[data-gt-theme]');
		if (!all.length) return;
		all.forEach(function (b) {
			b.addEventListener('click', function () { api.set(CHOICES[(CHOICES.indexOf(choice) + 1) % CHOICES.length]); });
		});
		buttons();
		document.addEventListener('gtthemechange', buttons);
		new MutationObserver(buttons).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
	});

	var api = {
		get: function () { return choice; },
		set: function (c) {
			if (CHOICES.indexOf(c) < 0) return;
			choice = c;
			try { localStorage.setItem(KEY, c); localStorage.removeItem(FORMER); } catch (e) { /* storage blocked: for this page only */ }
			changed();
		},
		shown: shown
	};
	return api;
})();
