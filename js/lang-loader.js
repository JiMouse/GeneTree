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

//load languages scripts
document.write('<scr' + 'ipt type="text/javascript" src="lang/lang.' + load_lang + '.js"></sc' + 'ript>');
document.write('<scr' + 'ipt type="text/javascript" src="lang/story.' + load_lang + '.js"></sc' + 'ript>');
