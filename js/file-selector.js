// Hover colours of the "load a file" box.
document.getElementById('file-selector').onmouseover = function(){
	$("#file-selector").css("background-color","rgba(211,211,211,1)");
	$("#file-selector").css("border-color","rgba(120,120,90,1)");
};
document.getElementById('file-selector').onmouseleave = function(){
	$("#file-selector").css("background-color","#fff");
	$("#file-selector").css("border-color","#ccc");
};
