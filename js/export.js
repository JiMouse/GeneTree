// GeneTree: the drawing exported (JPEG picture, SVG file, print on an A4 page) and files saved.
// Written for GeneTree (it replaces pedigreejs's io and utils).
//
//   gtExport.add(opts)                      the buttons: picture, SVG, print, BOADICEA file
//   gtExport.exportSvg(opts)                a copy of the drawing for the picture and the SVG file
//   gtExport.fittedSvg(opts)                the drawing cropped to the family, without the zoom of the screen
//   gtExport.drawnBounds(diagram)           the box around what is drawn
//   gtExport.printPedigree(opts)            the print: one A4 page in landscape, the legend at its foot
//   gtExport.print($content, style, title)  a window that prints the content, then closes
//   gtExport.saveFile(opts, content, filename, type)   a file downloaded
(function(gtExport, $) {

	function stamp() { return getFormattedTime(); }
	function download(href, filename) {
		var a = document.createElement('a');
		a.href = href;
		a.download = filename;
		a.target = '_blank';
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
	}
	function svgText(svg) { return new XMLSerializer().serializeToString(svg.get(0)); }

	gtExport.add = function(opts) {
		$('#boadicea_download').on('click', function() { ExportBOADICEv4(JSON.stringify(gtHistory.current(opts))); });
		$('#print').on('click', function() { gtExport.printPedigree(opts); });
		$('#svg_download').on('click', function() { gtExport.svgDownload(gtExport.exportSvg(opts)); });
		$('#png_download').on('click', function() {
			var svg = gtExport.exportSvg(opts);
			if(!svg) return;
			gtExport.addHeading(svg, gtExport.patientName(opts));
			setTimeout(function() {
				gtExport.jpeg(svg).then(function(url) { download(url, 'GeneTree_' + lang.pedigree + '_' + stamp() + '.jpg'); });
			}, 400);
		});
	};

	gtExport.svgDownload = function(svg) {
		if(!svg) return;
		download('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText(svg)))), 'GeneTree_' + lang.pedigree + '_' + stamp() + '.svg');
	};

	// The SVG drawn on a white canvas: a JPEG, 5 pixels for one (fewer for a very wide family: the browsers
	// limit the size of a canvas). A promise of its data URL.
	gtExport.jpeg = function(svg) {
		var width = parseFloat(svg.attr('width')) || svg.width(), height = parseFloat(svg.attr('height')) || svg.height();
		var ratio = Math.min(5, 10000 / Math.max(width, height));
		return new Promise(function(resolve, reject) {
			var img = new Image();
			img.onload = function() {
				var canvas = document.createElement('canvas');
				canvas.width = Math.round(width * ratio);
				canvas.height = Math.round(height * ratio);
				var ctx = canvas.getContext('2d');
				ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
				ctx.fillStyle = '#fff';
				ctx.fillRect(0, 0, width, height);
				ctx.drawImage(img, 0, 0, width, height);
				resolve(canvas.toDataURL('image/jpeg'));
			};
			img.onerror = reject;
			img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText(svg))));
		});
	};

	// The drawing for the picture and the SVG file: the whole family, centred, on a white background,
	// whatever the zoom, the open editor, the person selected or under the mouse on the screen.
	gtExport.exportSvg = function(opts) {
		var live = $('#'+opts.targetDiv).find('svg').first();
		var copy = gtExport.fittedSvg(opts);
		if(!copy) return null;
		var box = copy.get(0).viewBox.baseVal;
		if(!box || !box.width || !box.height) {		// nothing measured: the size of the screen
			copy.attr({width: live.width(), height: live.height()});
			return copy;
		}
		copy.attr({width: Math.ceil(box.width), height: Math.ceil(box.height)});
		// out of the page, the text keeps its font and its size
		copy.css({'font-family': live.css('font-family'), 'font-size': live.css('font-size')});
		var white = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
		$(white).attr({x: box.x, y: box.y, width: box.width, height: box.height, fill: '#fff'});
		copy.prepend(white);
		if(opts.show_legend) gtExport.addLegend(copy, ptree.legend_entries(opts), opts.font_family);
		return copy;
	};

	// the legend of the diseases (menu Affichage) under the exported drawing, on its left (the picture made taller)
	gtExport.addLegend = function(svg, entries, font_family) {
		var box = svg.get(0).viewBox.baseVal;
		if(!entries || !entries.length || !box || !box.width || !box.height) return;
		var g = d3.select(svg.get(0)).append('g').attr('class', 'gt-legend-export');
		var size = ptree.draw_legend_box(g, entries, font_family || 'Helvetica');
		var x = box.x, y = box.y, w = Math.max(box.width, size.width + 20), h = box.height + size.height + 20;
		g.attr('transform', 'translate(' + (x + 10) + ',' + (y + box.height + 10) + ')');
		svg.get(0).setAttribute('viewBox', [x, y, w, h].join(' '));
		svg.attr({width: Math.ceil(w), height: Math.ceil(h)});
		svg.children('rect').first().attr({x: x, y: y, width: w, height: h});		// the white background
	};

	// name of the index case: "Nom Prénom", or the name typed for him/her ('' for "Index")
	gtExport.patientName = function(opts) {
		var p = $.grep(gtHistory.current(opts) || opts.dataset || [], function(q) { return q.proband; })[0];
		if(!p) return '';
		if($.trim(p.civil_name || '')) return $.trim(p.civil_name);
		return isDefaultName(p.display_name, p) ? '' : $.trim(p.display_name);
	};

	// a line of text above the exported drawing (the picture is made larger, the family is not moved)
	gtExport.addHeading = function(svg, text) {
		if(!text) return;
		var box = svg.get(0).viewBox.baseVal;
		if(!box || !box.width || !box.height) return;
		var x = box.x, y = box.y, w = box.width, h = box.height;
		var size = Math.max(18, Math.min(60, w/45)), band = size*2;
		var context = document.createElement('canvas').getContext('2d');
		context.font = 'bold ' + size + 'px Helvetica, Arial, sans-serif';
		var width = Math.max(w, Math.ceil(context.measureText(text).width*1.05 + 2*size));	// a long name above a small family
		x -= (width - w)/2; y -= band; w = width; h += band;
		svg.get(0).setAttribute('viewBox', [x, y, w, h].join(' '));
		svg.attr({width: Math.ceil(w), height: Math.ceil(h)});
		svg.children('rect').first().attr({x: x, y: y, width: w, height: h});		// the white background
		var line = document.createElementNS('http://www.w3.org/2000/svg', 'text');
		$(line).attr({x: x + w/2, y: y + size*1.4, 'text-anchor': 'middle', 'class': 'patient-name', fill: '#000'})
			.css({'font-family': 'Helvetica, Arial, sans-serif', 'font-size': size + 'px', 'font-weight': 'bold'}).text(text);
		svg.append(line);
	};

	// the box behind a person (under the mouse, selected): not exported
	var EDIT_WIDGETS = '.indi_rect';

	// Box around what is drawn (symbols, lines, names and labels), in the coordinates of
	// the .diagram group, without the editing buttons
	function drawn_bounds(diagram) {
		var screen = diagram.getScreenCTM();
		if(!screen) return null;
		var inv = screen.inverse(), b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
		$(diagram).find('*').each(function() {
			if(this.tagName === 'g' || !this.getBBox || $(this).closest('defs').length || $(this).is(EDIT_WIDGETS)) return;
			// shapes of the hidden nodes (the root of the tree, the couples): not drawn, not in the frame
			var top = this, d;
			while(top.parentNode && top.parentNode !== diagram) top = top.parentNode;
			d = top.__data__;
			if(top.tagName === 'g' && d && d.data && d.data.hidden && !d.data.ghost_of) return;
			if(parseFloat(window.getComputedStyle(this).opacity) === 0) return;
			var bb = this.getBBox(), ctm = this.getScreenCTM();
			if(!ctm || (!bb.width && !bb.height)) return;
			var m = inv.multiply(ctm);
			[[bb.x, bb.y], [bb.x+bb.width, bb.y], [bb.x, bb.y+bb.height], [bb.x+bb.width, bb.y+bb.height]].forEach(function(c) {
				var x = m.a*c[0] + m.c*c[1] + m.e, y = m.b*c[0] + m.d*c[1] + m.f;
				if(x < b.x1) b.x1 = x; if(x > b.x2) b.x2 = x;
				if(y < b.y1) b.y1 = y; if(y > b.y2) b.y2 = y;
			});
		});
		return isFinite(b.x1) ? {x: b.x1, y: b.y1, width: b.x2-b.x1, height: b.y2-b.y1} : null;
	}
	gtExport.drawnBounds = drawn_bounds;

	// The fill patterns of the diseases ("Motifs") are defined in the page, outside the drawing: those
	// it uses are copied into it, otherwise an affected person is drawn blank out of the page.
	function add_patterns(svg) {
		var ids = {}, match, find = /url\((?:&quot;|["'])?#([\w-]+)/g, html = svg.innerHTML;
		while((match = find.exec(html))) ids[match[1]] = true;
		Object.keys(ids).forEach(function(id) {
			var pattern = document.getElementById(id);
			if(!pattern || pattern.tagName !== 'pattern' || svg.contains(pattern) || svg.querySelector('pattern[id="' + id + '"]')) return;
			var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
			defs.appendChild(pattern.cloneNode(true));
			svg.insertBefore(defs, svg.firstChild);
		});
	}

	// A copy of the drawn pedigree cropped to the family (labels included), without the
	// zoom of the screen, the frame and the editing buttons: it fills the box it is put in.
	gtExport.fittedSvg = function(opts) {
		var live = $('#'+opts.targetDiv).find('svg').get(0);
		if(!live) return null;
		// the mouse over a person hides his/her age, diseases... on the screen: shown again
		$(live).find('.indi_details').css('opacity', 1);
		var diagram = $(live).find('.diagram').get(0), bb = null;
		try { bb = drawn_bounds(diagram); } catch(e) { console.warn(e); }
		var copy = $(live.cloneNode(true));
		copy.children('rect').first().remove();				// frame of the screen
		copy.find(EDIT_WIDGETS).remove();
		copy.find('.gt-legend').remove();				// the legend of the screen (exportSvg puts it under the family)
		copy.find('.diagram').removeAttr('transform');		// zoom and drag of the screen
		if(bb && bb.width > 0 && bb.height > 0) {
			var pad = opts.symbol_size/2;
			copy.get(0).setAttribute('viewBox', [bb.x-pad, bb.y-pad, bb.width+2*pad, bb.height+2*pad].join(' '));
		}
		copy.get(0).setAttribute('preserveAspectRatio', 'xMidYMid meet');
		copy.removeAttr('width').removeAttr('height');
		add_patterns(copy.get(0));
		return copy;
	};

	// The family drawn off screen for the print: the labels chosen for the print (names by
	// default), the A4 spacing (measured for these labels, kept for the next print), whatever the screen shows.
	gtExport.printRender = function(opts) {
		var div = $('#print_render');
		if(!div.length)
			div = $('<div id="print_render" aria-hidden="true" style="position:absolute;left:-30000px;top:0;visibility:hidden;"></div>').appendTo('body');
		div.empty();
		var dataset = gtHistory.current(opts) || opts.dataset;
		var o = $.extend({}, opts, {targetDiv: 'print_render', dataset: JSON.parse(JSON.stringify(dataset)),
			preview: true, a4: true, _a4_sync: true, screen_names: false});
		ptree.a4_apply(o);
		opts._a4_fit = o._a4_fit; opts._a4_sig = o._a4_sig;	// measured once for the screen and the print
		ptree.build(o);
		return o;
	};

	// Print the pedigree on one A4 page in landscape (the usual shape of a family tree),
	// enlarged or reduced to fill the page, with the index case's name and the date above it;
	// at the foot, when it is ticked, the legend (numbers, diseases, hidden comments) and the colours of the diseases.
	gtExport.printPedigree = function(opts) {
		var o = gtExport.printRender(opts);
		var svg = gtExport.fittedSvg(o);
		if(!svg) return;
		var dataset = o.dataset || [], title = '';
		var proband = $.grep(dataset, function(p){ return p.proband; })[0];
		if(proband && proband.civil_name && !opts.hide_names) title = String(proband.civil_name);
		var d = new Date(), pad2 = function(n){ return (n < 10 ? '0' : '') + n; };
		var date = pad2(d.getDate()) + '/' + pad2(d.getMonth()+1) + '/' + d.getFullYear();
		var header = $('<div class="print-header"></div>').text((title ? title + ' — ' : '') + date);
		svg.attr('class', 'print-pedigree');
		// legend at the foot of the page: the drawing gets the rest
		var entries = (ptree.legends && ptree.legends[o.targetDiv]) || [];
		var keys = (o.print_legend && ptree.disease_keys && ptree.disease_keys[o.targetDiv]) || [];
		var footer = null, drawing_mm = 180;
		if(o.print_legend && entries.length) {
			drawing_mm = ptree.drawing_mm(entries, keys);
			footer = $('<div class="print-footer"></div>');
			if(keys.length) {
				var key = $('<div class="print-keys"></div>');
				keys.forEach(function(k) {
					// a colour, or a pattern as the drawing fills it (defined in the drawing, see add_patterns)
					var pattern = patterns().indexOf(k.colour);
					key.append($('<div class="print-key"></div>')
						.append(pattern < 0 ? $('<span class="print-swatch"></span>').css('background', k.colour) :
							$('<svg class="print-swatch"><rect width="100%" height="100%" fill="' + patternsId()[pattern] + '"></rect></svg>'))
						.append(document.createTextNode(' ' + k.label)));
				});
				footer.append(key);
			}
			var legend = $('<div class="print-legend"></div>');
			entries.forEach(function(e) {
				var item = $('<div class="print-legend-item"></div>');
				item.append($('<b></b>').text(e.key));
				// "IV-5 Index — ca. sein: 40 — comment"; without a name: "IV-5 : ca. sein: 40 — comment"
				var text = (e.name ? ' ' + e.name : ''), sep = (e.name ? ' — ' : ' : ');
				[e.diseases, e.comment].forEach(function(t) { if(t) { text += sep + t; sep = ' — '; } });
				item.append(document.createTextNode(text));
				legend.append(item);
			});
			footer.append(legend);
		}
		$('#print_render').empty();
		var layout = ptree.legend_layout(entries, keys);
		var style = '<style>' +
			// no page margin: the browser then prints no header or footer (date, about:blank, page number);
			// the 10 mm white border is padding instead, repeated on each page if the print ever runs over
			'@page { size: A4 landscape; margin: 0; }' +
			'html, body { margin: 0; padding: 0; background: #fff; }' +
			'body { padding: 10mm 10mm 0; -webkit-box-decoration-break: clone; box-decoration-break: clone; }' +
			'body { font-family: Helvetica, Arial, sans-serif; font-size: ' + $("body").css('font-size') + '; }' +
			'.print-header { font-size: 10pt; color: #333; height: 7mm; line-height: 7mm; }' +
			'.print-pedigree { display: block; width: 277mm; height: ' + drawing_mm + 'mm; }' +
			'.print-footer { display: flex; gap: 5mm; padding-top: 2mm; border-top: 0.2mm solid #999; color: #000;' +
			' font-size: ' + layout.pt + 'pt; line-height: ' + layout.line_mm + 'mm; }' +
			'.print-keys { flex: 0 0 auto; max-width: 60mm; }' +
			'.print-key { white-space: nowrap; }' +
			'.print-swatch { display: inline-block; width: 1em; height: 1em; border: 0.2mm solid #555; vertical-align: -0.4mm;' +
			' -webkit-print-color-adjust: exact; print-color-adjust: exact; }' +
			'.print-legend { flex: 1 1 auto; column-count: ' + layout.columns + '; column-gap: 5mm; }' +
			'.print-legend-item { break-inside: avoid; }' +
			'</style>';
		gtExport.print($('<div></div>').append(header).append(svg).append(footer), style, 'GeneTree — ' + header.text());
	};


	// A window with the content (and style: <style> for its page), printed, then closed. The title names the PDF
	// in place of about:blank. Only local files: no request to another site from the print window.
	gtExport.print = function(content, style, title) {
		var w = window.open('', 'PrintMap', 'width=' + ($(window).width()*0.9) + ',height=' + ($(window).height() - 10));
		if(!w) { alert(lang.print_blocked); return; }		// a browser that blocks the new windows
		var fa = new URL('package/font-awesome-4.7.0/css/font-awesome.min.css', document.baseURI).href;
		w.document.write('<meta charset="utf-8"><title>' + $('<div></div>').text(title || 'GeneTree').html() + '</title>' +
			'<link href="' + fa + '" rel="stylesheet" type="text/css" media="all">' +
			'<style>body {font-size: ' + $('body').css('font-size') + ';}</style>' + (style || ''));
		w.document.write($(content).html());
		w.document.close();
		w.focus();
		setTimeout(function() { w.print(); w.close(); }, 300);
	};

	gtExport.saveFile = function(opts, content, filename, type) {
		var url = URL.createObjectURL(new Blob([content], {type: type || 'text/plain'}));
		download(url, filename);
		setTimeout(function() { URL.revokeObjectURL(url); }, 10000);	// after the browser has read it
	};

}(window.gtExport = window.gtExport || {}, jQuery));
