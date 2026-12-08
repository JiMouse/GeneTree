// The fill patterns of the drawing (defined in index.html).
var patternsId = function () {//all id
	items = ['circles-1', 'diagonal-stripe-1', 'dots-8', 'horizontal-stripe-2', 'vertical-stripe-2', 'crosshatch', 'lightstripe'];
	for (let i = 0; i < items.length; i++) {
		items[i] = 'url(#' + items[i] + ')';
	}
	return items
}
