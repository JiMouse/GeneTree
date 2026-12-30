// The examples of the bar (menu Exemples / Examples): two invented families, opened as a file is, so that every export
// can be tried at once. No real person: the comment of the index case says so, on the drawing and in the exports.
//
//   onco  a woman of 42 whose mother carries a BRCA1 variant: all that CanRisk reads (ages and years of birth, receptors,
//         genetic tests, risk factors of the index case), and what a prescription or a report asks for: an invented name
//         and date of birth, and the pathogenic variant of the family, found in the mother and not yet looked for in the index case
//   hpo   a boy of 6 and his parents: HPO signs present and excluded, a suspected Orphanet disease
//
//   gtDemo.rows('onco' | 'hpo', {lang, year, index, sister…}) -> rows of the table; the years of birth follow the
//   current year, so that ages and years always agree (CanRisk refuses the file otherwise).
// Runs in the page (window.gtDemo) and in Node (module.exports), for tests/tool-page/release.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtDemo = factory();
})(this, function () {
	'use strict';

	function rows(which, env) {
		var fr = env.lang !== 'eng', L = env.L || {}, year = env.year;
		var C = fr ? {breast: 'cancer_sein', ovary: 'cancer_ovaire', prostate: 'cancer_prostate'} : {breast: 'breast_cancer', ovary: 'ovarian_cancer', prostate: 'prostate_cancer'};
		// sex, age and, for someone deceased, how many years ago
		var person = function (id, name, sex, father, mother, age, diedAgo, more) {
			var r = {FamID: which === 'onco' ? 'DEMO1' : 'DEMO2', Name: name, IndivID: String(id), FathID: String(father), MothID: String(mother), Sex: sex,
				Affected: '1', Deceased: diedAgo === null ? '0' : '1', Age: String(age), Yob: String(year - age - (diedAgo || 0)), Option: '',
				Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: '', comment: ''};
			Object.keys(more || {}).forEach(function (k) { r[k] = more[k]; });
			return r;
		};
		var neg = function (type) { return {type: type, result: 'N'}; }, pos = function (type) { return {type: type, result: 'P'}; };

		// the variant of the family, class 5 in ClinVar (17662)
		var familial = {variant: 'NM_007294.4:c.68_69del p.(Glu23ValfsTer17)', acmg: 5};

		if (which === 'onco') return [
			// The name as the form of the index case keeps it (setCivilName, js/main.js). Born on the 2nd of January: 42 all the year
			// but its first day; the 1st is read as a year alone in a FHIR file (js/fhir.js)
			person(1, 'DUPONT Marie', 'F', 2, 3, 42, null, {proband: true, civil_name: 'DUPONT Marie', last_name: 'DUPONT', first_name: 'Marie', dbirth: '02/01/' + (year - 42), comment: L.demo_comment,
				menarche: '12', parity: '1', first_birth: '30', oc_use: 'F:7', mht_use: 'N',
				hgt: '165', wgt: '60', bmi: '22.04', alcohol: '5', menopause: 'N', mdensity: 'c', tl: 'N', endo: 'N'}),
			person(2, L.father, 'M', 4, 5, 70, null, {Disease1: C.prostate, Age1: '66'}),
			person(3, L.mother, 'F', 6, 7, 68, null, {Disease1: C.breast, Age1: '44', er_bc_pathology: 'N', pr_bc_pathology: 'N', her2_bc_pathology: 'N', brca1_gene_test: Object.assign(pos('S'), familial)}),
			person(4, L.gpp, 'M', 0, 0, 81, 12), person(5, L.gmp, 'F', 0, 0, 92, null),
			person(6, L.gpm, 'M', 0, 0, 77, 15), person(7, L.gmm, 'F', 0, 0, 58, 36, {Disease1: C.breast, Age1: '51'}),
			person(8, L.sister, 'F', 2, 3, 38, null, {brca1_gene_test: Object.assign(neg('T'), familial)}),
			person(9, L.auntMat, 'F', 6, 7, 57, 6, {Disease1: C.ovary, Age1: '54'}),
			person(10, L.unclePat, 'M', 4, 5, 65, null),
			person(11, L.ft_partner, 'M', 0, 0, 44, null), person(12, L.daughter, 'F', 11, 1, 12, null)
		];

		var sign = function (id, labelFr, labelEn, status, pin) { return {id: 'HP:' + id, label: labelFr, labelEn: labelEn, status: status || 'present', pin: !!pin}; };
		var t = function (a, b) { return fr ? a : b; };
		return [
			person(1, L.index, 'M', 2, 3, 6, null, {proband: true, comment: L.demo_comment,
				Disease1: t('Syndrome Kabuki (?)', 'Kabuki syndrome (?)'), Disease2: t('Retard de développement global', 'Global developmental delay'), Disease3: t('Microcéphalie', 'Microcephaly'),
				phenotype: {
					diseases: [{id: 'ORPHA:2322', label: 'Syndrome Kabuki', labelEn: 'Kabuki syndrome', status: 'suspected', pin: true}],
					hpo: [sign('0001263', 'Retard de développement global', 'Global developmental delay', 'present', true), sign('0000252', 'Microcéphalie', 'Microcephaly', 'present', true),
						sign('0000637', 'Fente palpébrale anormalement longue', 'Long palpebral fissure'), sign('0001252', 'Hypotonie musculaire', 'Hypotonia'),
						sign('0008897', 'Retard de croissance postnatal', 'Postnatal growth retardation'),
						sign('0001250', 'Épilepsie', 'Seizure', 'excluded'), sign('0001627', 'Anomalie morphologique du coeur', 'Abnormal heart morphology', 'excluded')]
				}}),
			person(2, L.father, 'M', 0, 0, 38, null), person(3, L.mother, 'F', 0, 0, 36, null)
		];
	}

	return {rows: rows};
});

if (typeof window !== 'undefined' && window.jQuery) $(document).ready(function () {
	if (!document.getElementById('demoMenu')) return;
	// the family shown has something typed in it: a question first
	var typed = function () {
		var data = hot.getSourceData();
		return data.length > 3 || data.some(function (r) { return ['Age', 'Yob', 'Disease1', 'comment', 'civil_name'].some(function (k) { return r[k]; }); });
	};
	var open = function (which) {
		$('#dropdownDemo').removeClass('open');
		if (typed() && !window.confirm(lang.demo_replace)) return;
		var mode = document.getElementById(which === 'onco' ? 'myCheckOnco' : 'myCheckHPO');
		window.gtDemoOpening = true;		// the mode of the user is not changed for the next time (js/main_front.js)
		if (!mode.checked) $(mode).trigger('click');
		window.gtDemoOpening = false;
		var family = gtDemo.rows(which, {lang: window.GT_LANG, year: new Date().getFullYear(), L: lang});
		loadFile(new File([JSON.stringify(family)], 'GeneTree_demo_' + which + '.json', {type: 'application/json'}), true);
	};
	// the button is at the end of the bar in the drawing mode: the menu is moved back into the window
	$('#dropdownDemo').on('shown.bs.dropdown', function () {
		var panel = $('#demoPanel').css('margin-left', 0)[0];
		var over = panel.getBoundingClientRect().right + 8 - document.documentElement.clientWidth;
		if (over > 0) panel.style.marginLeft = -over + 'px';
	});
	$('#demoOnco').on('click', function () { open('onco'); });
	$('#demoHpo').on('click', function () { open('hpo'); });
});
