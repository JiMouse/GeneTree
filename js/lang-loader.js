// Chooses the page language (saved choice, else the browser's) and loads its texts.
//check if one prefered langages is french else set english as default
var userLang = navigator.languages || navigator.userLanguage;
function isFr(lang) {
	return /fr/.test(lang)
}
default_lang = (userLang.some(isFr) ? "fr" : "eng");

//define load lang : check if localStorage
var local_lang = localStorage.getItem("language");
if (local_lang !== undefined && local_lang !== null) {
	load_lang = local_lang;
} else {
	load_lang = default_lang;
}

// The language files are listed in tool.html (deferred, so they download in parallel with the
// other scripts); each one runs only if it is the chosen language. document.write, used
// before, made the page load its scripts one after the other.
window.GT_LANG = load_lang;
