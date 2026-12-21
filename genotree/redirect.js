// GenoTree (genotree/) was removed in December 2026: its features are in GeneTree's tool. The former addresses
// (links, bookmarks) go to the page that replaces each one, with the query and the anchor of the link; the clinician
// interface opens in the drawing mode (?vue=dessin, js/view-settings.js), the closest to GenoTree's page.
(function () {
	var target = document.documentElement.getAttribute('data-target') || '../tool.html';
	var q = window.location.search;
	if (/tool\.html/.test(target)) q = (q ? q + '&' : '?') + 'vue=dessin';
	window.location.replace(target + q + window.location.hash);
})();
