// The panels shown as examples on the screen "L'analyse" of docs/genetic-test.html (js/genetic-test.js).
// Another centre can put its own lists here, and nothing else: one entry per indication, with its name in both languages, its
// genes and where the list comes from. The page draws every gene once, in the order of the lists, and a button per indication.
// The patient reads that they are examples (`caption`, lang/genetic-test.*.js): change that sentence too if the source changes.
var GENE_PANELS = [
	{
		id: 'breast_ovary',
		name: { fr: 'Sein et ovaire', en: 'Breast and ovary' },
		// Groupe Génétique et Cancer (GGC), Unicancer, November 2017
		genes: ['BRCA1', 'BRCA2', 'PALB2', 'RAD51C', 'RAD51D', 'TP53', 'PTEN', 'CDH1', 'MLH1', 'MSH2', 'MSH6', 'PMS2', 'EPCAM']
	},
	{
		id: 'digestive',
		name: { fr: 'Tube digestif', en: 'Digestive tract' },
		// GGC, Unicancer: 14 genes in 2019, then NTHL1 (webinar of April 2026)
		genes: ['PTEN', 'CDH1', 'MLH1', 'MSH2', 'MSH6', 'PMS2', 'EPCAM', 'APC', 'MUTYH', 'NTHL1', 'POLE', 'POLD1', 'BMPR1A', 'SMAD4', 'STK11']
	}
];
