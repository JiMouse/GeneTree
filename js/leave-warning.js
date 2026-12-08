// Asks for confirmation before leaving the page (the family would be lost).
window.onbeforeunload = function (e) {
	e = e || window.event;

	// For IE and Firefox prior to version 4
	if (e) {
		e.returnValue = 'Sure?';
	}

	// For Safari
	return 'Sure?';
};
