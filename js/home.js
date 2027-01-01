// Home page (index.html): one box per tool, in French or English. Also the menu bar, the language
// and the texts of phenotype.html, biometrie.html, docs/formats.html and docs/guide.html (the bar).
//
// The tool used to be the home page (/GeneTree/). Old links that carry a query or an anchor
// (/GeneTree/?debug, /GeneTree/#…) are forwarded to it, before anything is drawn.
(function () {
	if (/(phenotype|biometrie|formats|guide)\.html$/.test(window.location.pathname)) return;
	if (window.location.search || window.location.hash) {
		window.location.replace('tool.html' + window.location.search + window.location.hash);
	}
})();

var HOME_TEXT = {
	fr: {
		home: 'Accueil',
		nav_tool: 'Interface médecin',
		user_friendly: 'Interface patient',
		guide: 'Guide',
		about: 'À propos',
		home_lead: 'Outils de génétique clinique : arbre généalogique, histoire familiale du compte rendu, questionnaire et information du patient, bilan auxologique et signes HPO.',
		home_choose: 'Choisissez un outil',
		home_docs: 'Documentation',
		open: 'Ouvrir',
		card_tool_badge: 'Clinicien',
		card_tool_label: 'Outil GeneTree',
		card_tool_desc: 'Table familiale et arbre liés, saisie de l\'histoire familiale en texte libre, texte automatique du compte rendu, mode oncogénétique et HPO. Exports BOADICEA, CanRisk, PED, GEDCOM.',
		card_patient_badge: 'Patient · avant',
		card_patient_label: 'Interface patient',
		card_patient_desc: 'Le patient remplit ses antécédents familiaux avant une consultation d\'oncogénétique ou de génétique générale, sur ordinateur ou téléphone, avec l\'arbre dessiné à côté. Il envoie le fichier obtenu au praticien.',
		card_test_badge: 'Patient · pendant et après',
		card_test_label: 'Comprendre mon test génétique',
		card_test_desc: 'L\'ADN, la transmission, les tests (cancer, maladies rares), leurs résultats et le consentement, en images. À montrer en consultation, puis à relire chez soi. Rien à remplir.',
		card_bio_badge: 'Auxologie',
		card_bio_label: 'Bilan auxologique',
		card_bio_desc: 'Scores DS, courbes de croissance, taille cible, rapport bilingue. Biométries fœtales en percentiles (OMS).',
		card_hpo_badge: 'Clinicien · HPO',
		card_hpo_label: 'Extraction de signes HPO',
		card_hpo_desc: 'Collez un courrier ou une observation : les signes HPO présents et exclus sont repérés, à valider un par un. Catalogue HPO et Orphanet, codes à copier, Phenopacket. Sans arbre.',
		bio_title: 'Bilan auxologique',
		bio_lead: 'Saisissez les mesures de l\'enfant : scores DS (taille, poids, IMC, périmètre crânien), courbe de croissance, taille cible, et le texte du compte rendu à copier. Avant la naissance : biométries fœtales en percentiles.',
		bio_privacy: 'Les mesures restent dans votre navigateur : elles ne sont ni envoyées, ni conservées. Fermer la page les efface.',
		pheno_title: 'Signes HPO et maladies Orphanet',
		pheno_lead: 'Collez un texte, chargez un courrier (PDF, Word, .txt) ou cherchez dans le catalogue, vérifiez chaque signe, puis copiez les codes.',
		pheno_privacy: 'Le texte est lu dans votre navigateur : il n\'est ni envoyé, ni conservé. Fermer la page efface tout.',
		card_variant: 'Analyse d\'une variation',
		card_variant_badge: 'Laboratoire · autre site',
		card_variant_desc: 'Avec variant-toolbox. Saisissez une variation : fréquences, prédictions, ClinVar, critères ACMG à discuter, et un commentaire à copier. La variation est envoyée à des bases publiques : n\'y écrivez rien sur le patient.',
		card_guide_label: 'Guide',
		card_guide_desc: 'Prise en main de l\'outil, pas à pas.',
		card_about_label: 'À propos',
		card_about_desc: 'Le projet, l\'équipe, les posters.',
		card_github_desc: 'Code source et suivi des évolutions.',
		home_privacy: 'GeneTree fonctionne dans le navigateur : aucune donnée n\'est envoyée ni conservée sur un serveur. variant-toolbox est un autre site, qui interroge des bases publiques.'
	},
	eng: {
		home: 'Home',
		nav_tool: 'Clinician interface',
		user_friendly: 'Patient interface',
		guide: 'Guide',
		about: 'About',
		home_lead: 'Clinical genetics tools: pedigree drawing, the family history of the consultation letter, patient questionnaire and information, growth assessment and HPO terms.',
		home_choose: 'Choose a tool',
		home_docs: 'Documentation',
		open: 'Open',
		card_tool_badge: 'Clinician',
		card_tool_label: 'GeneTree tool',
		card_tool_desc: 'Family table and pedigree linked together, family history typed as free text, automatic letter text, cancer and HPO modes. BOADICEA, CanRisk, PED, GEDCOM exports.',
		card_patient_badge: 'Patient · before',
		card_patient_label: 'Patient interface',
		card_patient_desc: 'The patient fills in their family history before a cancer genetics or general genetics consultation, on a computer or a phone, with the pedigree drawn beside it, and sends the file to the practitioner.',
		card_test_badge: 'Patient · during and after',
		card_test_label: 'Understanding my genetic test',
		card_test_desc: 'DNA, inheritance, the tests (cancer, rare diseases), their results and consent, in pictures. To show during the consultation, then to read again at home. Nothing to fill in.',
		card_bio_badge: 'Auxology',
		card_bio_label: 'Growth assessment',
		card_bio_desc: 'SD scores, growth curves, target height, bilingual report. Fetal biometry in percentiles (WHO).',
		card_hpo_badge: 'Clinician · HPO',
		card_hpo_label: 'HPO term extraction',
		card_hpo_desc: 'Paste a letter or a clinical note: present and excluded HPO terms are found, for you to check one by one. HPO and Orphanet catalogue, codes to copy, Phenopacket. No pedigree needed.',
		bio_title: 'Growth assessment',
		bio_lead: 'Enter the child\'s measurements: SD scores (height, weight, BMI, head circumference), growth curve, target height, and the paragraph of the letter to copy. Before birth: fetal biometry in percentiles.',
		bio_privacy: 'The measurements stay in your browser: they are neither sent nor kept. Closing the page clears them.',
		pheno_title: 'HPO terms and Orphanet diseases',
		pheno_lead: 'Paste a text, load a letter (PDF, Word, .txt) or search the catalogue, check each term, then copy the codes.',
		pheno_privacy: 'The text is read in your browser: it is neither sent nor kept. Closing the page erases everything.',
		card_variant: 'Variant analysis',
		card_variant_badge: 'Laboratory · other site',
		card_variant_desc: 'With variant-toolbox. Enter a variant: frequencies, predictions, ClinVar, ACMG criteria to discuss, and a comment to copy. The variant is sent to public databases: write nothing about the patient there.',
		card_guide_label: 'Guide',
		card_guide_desc: 'Getting started with the tool, step by step.',
		card_about_label: 'About',
		card_about_desc: 'The project, the team, the posters.',
		card_github_desc: 'Source code and changes.',
		home_privacy: 'GeneTree runs in the browser: no data is sent to or stored on any server. variant-toolbox is another site, which asks public databases.'
	}
};

// Same choice as the other pages: saved language ("fr" | "eng"), else the browser's.
function homeLanguage() {
	var saved = null;
	try { saved = localStorage.getItem('language'); } catch (e) { /* storage blocked */ }
	if (saved === 'fr' || saved === 'eng') return saved;
	var langs = navigator.languages || [navigator.language || navigator.userLanguage || ''];
	return langs.some(function (l) { return /fr/.test(l); }) ? 'fr' : 'eng';
}

function setHomeLanguage(newLang) {
	var text = HOME_TEXT[newLang];
	window.GT_LANG = newLang;
	document.documentElement.lang = newLang === 'fr' ? 'fr' : 'en';
	document.querySelectorAll('.lang[id]').forEach(function (el) {
		if (text[el.id] !== undefined) el.textContent = text[el.id];
	});
	document.querySelectorAll('.lang-open').forEach(function (el) { el.textContent = text.open; });

	var img = document.getElementById('LangSetterImg');
	img.src = '/GeneTree/data/images/' + newLang + '.svg';
	img.alt = newLang === 'fr' ? 'Français' : 'English';
	document.getElementById('LangSetterText').textContent = newLang === 'fr' ? 'Fr' : 'Eng';

	try {
		localStorage.setItem('language', newLang);
	} catch (e) { /* storage blocked: the choice lasts for this page only */ }
	if (typeof window.onLanguageChanged === 'function') window.onLanguageChanged();   // js/phenotype-ui.js
}

document.addEventListener('DOMContentLoaded', function () {
	setHomeLanguage(homeLanguage());
	document.getElementById('LangSetterFr').addEventListener('click', function () { setHomeLanguage('fr'); });
	document.getElementById('LangSetterEng').addEventListener('click', function () { setHomeLanguage('eng'); });
});
