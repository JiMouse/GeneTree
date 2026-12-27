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
	// "GeneTree_arbre_DUPONT_Marie_2026-12-27.jpg": named after the index case, as the other files
	function pictureName(opts, ext) {
		var id = '';
		try { id = familyIdentifier(gtHistory.current(opts)); } catch(e) {}
		return 'GeneTree_' + lang.pedigree + '_' + (id ? id + '_' : '') + stamp() + ext;
	}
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
		$('#svg_download').on('click', function() { gtExport.svgDownload(gtExport.exportSvg(opts), opts); });
		$('#png_download').on('click', function() {
			var svg = gtExport.exportSvg(opts);
			if(!svg) return;
			gtExport.addHeading(svg, gtExport.patientName(opts));
			setTimeout(function() {
				gtExport.jpeg(svg).then(function(url) { download(url, pictureName(opts, '.jpg')); });
			}, 400);
		});
	};

	gtExport.svgDownload = function(svg, opts) {
		if(!svg) return;
		download('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText(svg)))), pictureName(opts, '.svg'));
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
		var b = {x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity};
		each_drawn(diagram, function(el, bb, m) {
			var r = box_through(bb, m);
			b.x1 = Math.min(b.x1, r.x1); b.x2 = Math.max(b.x2, r.x2);
			b.y1 = Math.min(b.y1, r.y1); b.y2 = Math.max(b.y2, r.y2);
		});
		return isFinite(b.x1) ? {x: b.x1, y: b.y1, width: b.x2-b.x1, height: b.y2-b.y1} : null;
	}
	gtExport.drawnBounds = drawn_bounds;

	// a box {x, y, width, height} through the matrix m: {x1, y1, x2, y2}
	function box_through(bb, m) {
		var xs = [], ys = [];
		[[bb.x, bb.y], [bb.x+bb.width, bb.y], [bb.x, bb.y+bb.height], [bb.x+bb.width, bb.y+bb.height]].forEach(function(c) {
			xs.push(m.a*c[0] + m.c*c[1] + m.e); ys.push(m.b*c[0] + m.d*c[1] + m.f);
		});
		return {x1: Math.min.apply(null, xs), y1: Math.min.apply(null, ys), x2: Math.max.apply(null, xs), y2: Math.max.apply(null, ys)};
	}

	// each shape or text drawn: f(element, its box, the matrix from it to the .diagram group)
	function each_drawn(diagram, f) {
		var screen = diagram.getScreenCTM();
		if(!screen) return;
		var inv = screen.inverse();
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
			f(this, bb, inv.multiply(ctm));
		});
	}

	// What is drawn, as small boxes: a symbol or a text by its box, a line (of a couple, to the children) by
	// points along it, since the box of a bent line covers a corner that is empty.
	function drawn_boxes(diagram, size) {
		var out = [];
		each_drawn(diagram, function(el, bb, m) {
			if(el.tagName === 'text' || !el.getPointAtLength || Math.max(bb.width, bb.height) <= 2*size) { out.push(box_through(bb, m)); return; }
			var length = el.getTotalLength(), n = Math.min(400, Math.ceil(length/(size/4)));
			for(var i=0; i<=n; i++) {
				var p = el.getPointAtLength(length*i/n);
				out.push(box_through({x: p.x, y: p.y, width: 0, height: 0}, m));
			}
		});
		return out;
	}

	// The legend of the diseases in a corner of the printed page: the corner it is nearest to on the screen, else
	// another one that the family leaves free; the family is moved to the other side, then made a little
	// smaller, until one is. {x, y: place of the legend (mm), px: mm for one of its pixels,
	// k: size of the family (1: not reduced), view: viewBox of the drawing}, null without a disease.
	var KEY_PX = 0.2646, KEY_GAP = 2;		// mm: text of 12 px printed at 9 pt; white around the legend
	gtExport.keyPlace = function(opts, page_height) {
		var diagram = $('#'+opts.targetDiv+' .diagram').get(0);
		if(!diagram || !(opts.show_legend || (opts.print_legend && opts.name_mode !== 'none'))) return null;
		var entries = ptree.legend_entries(opts), bb = null;
		if(!entries.length) return null;
		try { bb = drawn_bounds(diagram); } catch(e) { console.warn(e); }
		if(!bb || !(bb.width > 0) || !(bb.height > 0)) return null;
		var W = ptree.A4.width, H = page_height || ptree.A4.height, pad = opts.symbol_size/2;
		var bx = bb.x-pad, by = bb.y-pad, bw = bb.width+2*pad, bh = bb.height+2*pad;
		var hidden = d3.select(diagram.ownerSVGElement).append('g');
		var size = ptree.draw_legend_box(hidden, entries, opts.font_family);
		hidden.remove();
		var px = Math.min(KEY_PX, W/2/size.width, H/2/size.height), kw = size.width*px, kh = size.height*px;
		var pos = ptree.legend_position() || {x: 0, y: 0};
		var right = pos.x + size.width/2 > (opts.width || Infinity)/2, bottom = pos.y + size.height/2 > (opts.height || Infinity)/2;
		var corners = [[right, bottom], [!right, bottom], [right, !bottom], [!right, !bottom]];
		var boxes = drawn_boxes(diagram, opts.symbol_size), full = Math.min(W/bw, H/bh);
		for(var k=1; k>0.3; k-=0.02) {
			var s = full*k, fx = W - bw*s, fy = H - bh*s;		// free width and height
			for(var side=0; side<4; side++) {					// the family centred, then away from the corner
				for(var c=0; c<4; c++) {
					var x = (corners[c][0] ? W-kw : 0), y = (corners[c][1] ? H-kh : 0);
					var ox = (side & 1 ? (corners[c][0] ? 0 : fx) : fx/2), oy = (side & 2 ? (corners[c][1] ? 0 : fy) : fy/2);
					var x1 = bx + (x-KEY_GAP-ox)/s, x2 = bx + (x+kw+KEY_GAP-ox)/s, y1 = by + (y-KEY_GAP-oy)/s, y2 = by + (y+kh+KEY_GAP-oy)/s;
					if(!boxes.some(function(b) { return b.x1 < x2 && b.x2 > x1 && b.y1 < y2 && b.y2 > y1; }))
						return {x: x, y: y, px: px, k: k, view: [bx - ox/s, by - oy/s, W/s, H/s], entries: entries};
				}
			}
		}
		return null;
	};

	// the legend drawn at that place, in the copy of the drawing that is printed
	function add_key(svg, place, page_height, font_family) {
		var mm = place.view[3]/page_height;		// units of the drawing in one mm
		svg.get(0).setAttribute('viewBox', place.view.join(' '));
		var g = d3.select(svg.get(0)).append('g').attr('class', 'gt-legend-print')
			.attr('transform', 'translate(' + (place.view[0] + place.x*mm) + ',' + (place.view[1] + place.y*mm) + ') scale(' + place.px*mm + ')');
		ptree.draw_legend_box(g, place.entries, font_family || 'Helvetica');
	}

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
	// the legend of the diseases in a corner; at the foot, when it is ticked, the legend of the people (diseases, hidden comments).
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
		var footer = null, drawing_mm = 180;
		if(o.print_legend && entries.length) {
			drawing_mm = ptree.drawing_mm(entries);
			footer = $('<div class="print-footer"></div>');
			var legend = $('<div class="print-legend"></div>');
			entries.forEach(function(e) {
				var item = $('<div class="print-legend-item"></div>');
				item.append($('<b></b>').text(e.key));
				// "IV-5 Index — ca. sein: 40 — comment", "Jeanne Martin — ca. sein: 40"; a number alone: "IV-5 : ca. sein: 40"
				var text = (e.name ? ' ' + e.name : ''), sep = (e.name || !e.numbered ? ' — ' : ' : ');
				[e.diseases, e.comment].forEach(function(t) { if(t) { text += sep + t; sep = ' — '; } });
				item.append(document.createTextNode(text));
				legend.append(item);
			});
			footer.append(legend);
		}
		var place = gtExport.keyPlace(o, drawing_mm);
		if(place) add_key(svg, place, drawing_mm, o.font_family);
		$('#print_render').empty();
		var layout = ptree.legend_layout(entries);
		var style = '<style>' +
			// no page margin: the browser then prints no header or footer (date, about:blank, page number);
			// the 10 mm white border is padding instead, repeated on each page if the print ever runs over
			'@page { size: A4 landscape; margin: 0; }' +
			'html, body { margin: 0; padding: 0; background: #fff; }' +
			'body { padding: 10mm 10mm 0; -webkit-box-decoration-break: clone; box-decoration-break: clone; }' +
			'body { font-family: Helvetica, Arial, sans-serif; font-size: ' + $("body").css('font-size') + '; }' +
			'.print-header { font-size: 10pt; color: #333; height: 7mm; line-height: 7mm; }' +
			'.print-pedigree { display: block; width: 277mm; height: ' + drawing_mm + 'mm; }' +
			'.print-footer { padding-top: 2mm; border-top: 0.2mm solid #999; color: #000;' +
			' font-size: ' + layout.pt + 'pt; line-height: ' + layout.line_mm + 'mm; }' +
			'.print-legend { column-count: ' + layout.columns + '; column-gap: 5mm; }' +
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
