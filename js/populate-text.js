// Fills in the texts of the page in the chosen language.
$(document).ready(function () {
	populateText=function() {
		$('.lang').each(function () {
			var value = $(this).attr('id');
			if (typeof (lang[value]) != 'undefined') $('#' + value).text(lang[value]); //add text
			if (typeof (title[value]) != 'undefined') $('#' + value).prop('title', title[value]); //add title
			if (typeof (placeholder[value]) != 'undefined') $('#' + value).prop('placeholder', placeholder[value]); // add placeholder

			// class yes and no
			$('.lang.lang-yes').text(lang["yes"]);
			$('.lang.lang-no').text(lang["no"]);
			$('.lang.lang-dont-know').text(lang["ui_dont_know"]);
			$('.lang.lang-unknown').text(lang["unknown"]);
			$('.lang.lang-pos').text(lang["pos"]);
			$('.lang.lang-neg').text(lang["neg"]);
			$('.lang.lang-full').text(lang["full"]);
			$('.lang.lang-untested').text(lang["untested"]);
			$('.lang.lang-targeted').text(lang["targeted"]);

		})
	}
	populateText();

	//Load load_lang
	setSetterLanguage(load_lang);

	// patient interface link: start from an empty family (was an onclick attribute)
	$('#userLink').on('click', function () {
		gtToolbar.newFamily(opts);
	});

	// (function () {
	// 	var strLink = '/GeneTree/docs/'+ 'user-interface.html'
	// 	document.getElementById("userLink").setAttribute("href", strLink);
	// 	var strLink2 = '/GeneTree/docs/' + load_lang + '/guide.html'
	// 	document.getElementById("guideLink").setAttribute("href", strLink2);
	// })();
});
