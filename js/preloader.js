// Hides the loading icon once the page is ready (the table and the pedigree are drawn by the
// ready handlers of the scripts above, which run first), without waiting for every image.
$(function () {
	$(".se-pre-con").fadeOut(200);
});
