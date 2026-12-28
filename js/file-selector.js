// Hover colours of the "load a file" box.
document.getElementById('file-selector').onmouseover = function(){
	$("#file-selector").css("background-color","var(--bg-drag)");
	$("#file-selector").css("border-color","var(--line-drag)");
};
document.getElementById('file-selector').onmouseleave = function(){
	$("#file-selector").css("background-color","var(--bg-surface)");
	$("#file-selector").css("border-color","var(--line-grey)");
};
