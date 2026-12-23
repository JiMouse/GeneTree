// The foot of every page ([data-gt-footer]): version, licence, what GeneTree is for, where the data go, how to cite it.
// In the language of the page (<html lang>, set by js/main.js and js/home.js), written again when it changes.
(function () {
	'use strict';
	var TEXT = {
		fr: {
			purpose: "GeneTree aide à dessiner l'arbre et à rédiger l'histoire familiale. Il ne calcule aucun risque et n'est pas un dispositif médical marqué CE : le contenu et les fichiers exportés sont à vérifier par le professionnel qui les utilise.",
			data: "Toutes les données restent dans ce navigateur : rien n'est envoyé à un serveur, il n'y a ni compte ni mesure d'audience.",
			version: 'version {n} du {d}', licence: 'licence GPL-3.0', authors: 'Jean-Marie Ravel, service de génétique clinique du CHRU de Nancy',
			formats: 'Formats, validation et données', cite: 'Citer GeneTree', source: 'Code source', contact: 'Contact', label: 'À propos de cette page'
		},
		en: {
			purpose: 'GeneTree helps to draw the pedigree and to write the family history. It computes no risk and is not a CE-marked medical device: what it writes and exports must be checked by the professional who uses it.',
			data: 'All the data stay in this browser: nothing is sent to a server, there is no account and no audience tracking.',
			version: 'version {n}, {d}', licence: 'GPL-3.0 licence', authors: 'Jean-Marie Ravel, clinical genetics department, CHRU de Nancy (France)',
			formats: 'Formats, validation and data', cite: 'Cite GeneTree', source: 'Source code', contact: 'Contact', label: 'About this page'
		}
	};
	function link(href, text, outside) {
		var a = document.createElement('a');
		a.href = href;
		a.textContent = text;
		if (outside) { a.target = '_blank'; a.rel = 'noopener'; }
		return a;
	}
	function write() {
		document.querySelectorAll('[data-gt-version]').forEach(function (e) { e.textContent = GT_VERSION.number; });
		document.querySelectorAll('[data-gt-year]').forEach(function (e) { e.textContent = GT_VERSION.date.slice(0, 4); });
		var fr = document.documentElement.lang !== 'en', t = TEXT[fr ? 'fr' : 'en'];
		var d = GT_VERSION.date, date = fr ? d.split('-').reverse().join('/') : d;
		document.querySelectorAll('[data-gt-footer]').forEach(function (foot) {
			var line = function (cls, parts) {
				var p = document.createElement('p');
				p.className = cls;
				parts.forEach(function (x, i) { if (i) p.appendChild(document.createTextNode(' · ')); p.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
				foot.appendChild(p);
			};
			foot.textContent = '';
			foot.setAttribute('aria-label', t.label);
			line('gt-footer-purpose', [t.purpose]);
			line('gt-footer-data', [t.data]);
			line('gt-footer-line', ['GeneTree ' + t.version.replace('{n}', GT_VERSION.number).replace('{d}', date),
				'© 2022-' + d.slice(0, 4) + ' ' + t.authors, t.licence]);
			line('gt-footer-line', [link('/GeneTree/docs/formats.html', t.formats), link('/GeneTree/docs/formats.html#citer', t.cite),
				link('https://github.com/JiMouse/GeneTree/', t.source, true), link('mailto:jmravel.dev@gmail.com?subject=GeneTree', t.contact)]);
		});
	}
	function start() {
		write();
		new MutationObserver(write).observe(document.documentElement, {attributes: true, attributeFilter: ['lang']});
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
