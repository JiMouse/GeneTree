// Home page (index.html): one box per tool, in French or English.
//
// The tool used to be the home page (/GeneTree/). Old links that carry a query or an anchor
// (/GeneTree/?debug, /GeneTree/#…) are forwarded to it, before anything is drawn.
(function () {
	if (window.location.search || window.location.hash) {
		window.location.replace('tool.html' + window.location.search + window.location.hash);
	}
})();

var HOME_TEXT = {
	fr: {
		home: 'Accueil',
		nav_tool: 'Interface médecin',
		user_friendly: 'Interface patient',
		genotree: 'Interface médecin (v2)',
		guide: 'Guide',
		about: 'À propos',
		home_lead: 'Outils de génétique clinique : arbre généalogique, histoire familiale du compte rendu, questionnaires patient et bilan auxologique.',
		home_choose: 'Choisissez un outil',
		home_docs: 'Documentation',
		open: 'Ouvrir',
		card_tool_badge: 'Clinicien',
		card_tool_label: 'Outil GeneTree',
		card_tool_desc: 'Table familiale et arbre liés, saisie de l\'histoire familiale en texte libre, texte automatique du compte rendu, mode oncogénétique et HPO. Exports BOADICEA, CanRisk, PED, GEDCOM.',
		card_patient_badge: 'Patient · onco',
		card_patient_label: 'Interface patient',
		card_patient_desc: 'Le patient remplit ses antécédents familiaux avant la consultation, sur ordinateur ou téléphone, avec l\'arbre dessiné à côté. Il envoie le fichier obtenu au praticien.',
		card_gtclin_badge: 'Clinicien · GenoTree',
		card_gtclin_label: 'Éditeur d\'arbre GenoTree',
		card_gtclin_desc: 'Construisez, annotez et exportez des arbres généalogiques médicaux directement sur le dessin. Formats BOADICEA, CanRisk, FHIR, GEDCOM.',
		card_gtquest_badge: 'Patient · GenoTree',
		card_gtquest_label: 'Questionnaire patient GenoTree',
		card_gtquest_desc: 'Questionnaire plus général, pour tout motif de consultation : le patient décrit sa famille pas à pas et télécharge le fichier à transmettre.',
		card_bio_badge: 'Auxologie · GenoTree',
		card_bio_label: 'Bilan auxologique',
		card_bio_desc: 'Scores DS, courbes de croissance, taille cible, rapport bilingue. Références Sempé, Nellhaus, Rolland-Cachera.',
		card_guide_label: 'Guide',
		card_guide_desc: 'Prise en main de l\'outil, pas à pas.',
		card_about_label: 'À propos',
		card_about_desc: 'Le projet, l\'équipe, les posters.',
		card_github_desc: 'Code source et suivi des évolutions.',
		home_privacy: 'Tout fonctionne dans le navigateur : aucune donnée n\'est envoyée ni conservée sur un serveur.',
		home_footer: 'Jean-Marie Ravel · Service de Génétique Clinique · CHRU Nancy'
	},
	eng: {
		home: 'Home',
		nav_tool: 'Clinician interface',
		user_friendly: 'Patient interface',
		genotree: 'Clinician interface (v2)',
		guide: 'Guide',
		about: 'About',
		home_lead: 'Clinical genetics tools: pedigree drawing, the family history of the consultation letter, patient questionnaires and growth assessment.',
		home_choose: 'Choose a tool',
		home_docs: 'Documentation',
		open: 'Open',
		card_tool_badge: 'Clinician',
		card_tool_label: 'GeneTree tool',
		card_tool_desc: 'Family table and pedigree linked together, family history typed as free text, automatic letter text, cancer and HPO modes. BOADICEA, CanRisk, PED, GEDCOM exports.',
		card_patient_badge: 'Patient · onco',
		card_patient_label: 'Patient interface',
		card_patient_desc: 'The patient fills in their family history before the consultation, on a computer or a phone, with the pedigree drawn beside it, and sends the file to the practitioner.',
		card_gtclin_badge: 'Clinician · GenoTree',
		card_gtclin_label: 'GenoTree pedigree editor',
		card_gtclin_desc: 'Build, annotate and export interactive medical pedigrees directly on the drawing. BOADICEA, CanRisk, FHIR, GEDCOM formats.',
		card_gtquest_badge: 'Patient · GenoTree',
		card_gtquest_label: 'GenoTree patient questionnaire',
		card_gtquest_desc: 'A more general questionnaire, for any reason for referral: the patient describes their family step by step and downloads the file to send.',
		card_bio_badge: 'Auxology · GenoTree',
		card_bio_label: 'Growth assessment',
		card_bio_desc: 'SD scores, growth curves, target height, bilingual report. Sempé, Nellhaus, Rolland-Cachera references.',
		card_guide_label: 'Guide',
		card_guide_desc: 'Getting started with the tool, step by step.',
		card_about_label: 'About',
		card_about_desc: 'The project, the team, the posters.',
		card_github_desc: 'Source code and changes.',
		home_privacy: 'Everything runs in the browser: no data is sent to or stored on any server.',
		home_footer: 'Jean-Marie Ravel · Clinical Genetics Department · CHRU Nancy'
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
		// GenoTree keeps its own choice, which wins over GeneTree's: keep them in step
		localStorage.setItem('genotree_lang', newLang === 'fr' ? 'fr' : 'en');
	} catch (e) { /* storage blocked: the choice lasts for this page only */ }
}

document.addEventListener('DOMContentLoaded', function () {
	setHomeLanguage(homeLanguage());
	document.getElementById('LangSetterFr').addEventListener('click', function () { setHomeLanguage('fr'); });
	document.getElementById('LangSetterEng').addEventListener('click', function () { setHomeLanguage('eng'); });
});
