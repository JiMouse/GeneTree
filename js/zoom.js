// GeneTree: moving and zooming the drawing.
//
//   gtZoom.init(opts, svg)               the drawing can be dragged, and zoomed with Ctrl (Cmd) + wheel or a pinch;
//                                        it opens where it was left (js/history.js, view)
//   gtZoom.fit(opts, duration, maxScale) the whole family centred in the drawing area; duration 0: at once, with room
//                                        for the labels; maxScale: never enlarged beyond it (a small family)
//   gtZoom.zoomBy(opts, factor)          zoom in (> 1) or out (< 1) around the centre
//   gtZoom.fitsInView(opts)              every person, with the texts under the symbol, inside the drawing area, as it is zoomed now
//   gtZoom.setTransform(opts, t)         the drawing moved or zoomed to a d3 transform
//   gtZoom.userMoved                     the user moved or zoomed it: kept when the family is drawn again
(function(gtZoom, $) {

	var behavior = null;		// the d3 zoom of the drawing shown
	gtZoom.userMoved = false;

	function svgOf(opts) { return d3.select('#' + opts.targetDiv).select('svg'); }
	function sizeOf(svg) { var n = svg.node(); return {w: n.clientWidth, h: n.clientHeight}; }

	// the box around the symbols (and the hidden nodes, placed between them), in the drawing's own units
	function bounds(opts) {
		var half = opts.symbol_size / 2, b = {x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity};
		d3.select('#' + opts.targetDiv).select('.diagram').selectAll('g').each(function(d) {
			// x may be 0 (the person furthest left): a number, not a truthy value
			if(!d || !d.data || typeof d.x !== 'number' || !isFinite(d.x) || !isFinite(d.y)) return;
			b.x0 = Math.min(b.x0, d.x - half); b.x1 = Math.max(b.x1, d.x + half);
			b.y0 = Math.min(b.y0, d.y - half); b.y1 = Math.max(b.y1, d.y + half);
		});
		return {width: Math.abs(b.x1 - b.x0), height: Math.abs(b.y1 - b.y0), cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2};
	}

	// the box around what is drawn, the texts under the symbols included: without them, the signs of the last generation were
	// below the frame. null when it cannot be measured (a drawing not shown)
	function drawnBox(opts, svg) {
		if(opts.measure_only || !(opts.preview || opts.compact || opts.roomy)) return null;
		var d = null;
		try { d = gtExport.drawnBounds(svg.select('.diagram').node()); } catch(e) { /* not measured */ }
		return d && d.width > 0 && d.height > 0 ? {width: d.width, height: d.height, cx: d.x + d.width/2, cy: d.y + d.height/2} : null;
	}
	var MARGIN = 14;		// around what is drawn, in pixels

	// the smallest scale of the wheel: opts.zoomIn, or less for a large family, so that it can be seen whole with
	// room around it (70 % of the scale that fits it)
	function minScale(opts, svg) {
		var min = opts.zoomIn;
		try {
			var b = bounds(opts), s = sizeOf(svg), w = s.w || opts.width, h = s.h || opts.height;
			if(b.width > 0 && b.height > 0 && isFinite(b.width) && isFinite(b.height))
				min = Math.min(min, 0.7 * Math.min(w / b.width, h / b.height));
		} catch(e) { /* not drawn yet */ }
		return Math.max(min, 0.02);
	}

	// the wheel alone zooms where there is no page to scroll: the drawing mode (js/view-settings.js), the full screen
	function freeWheel() {
		return !!((window.gtView && gtView.drawMode && gtView.drawMode()) || (window.gtToolbar && gtToolbar.isFullscreen && gtToolbar.isFullscreen()));
	}

	// for a moment, how to zoom with the wheel (the page was scrolled over the drawing)
	var hintTimer;
	function wheelHint(svg) {
		var box = $(svg.node()).closest('#pedigrees');
		if(!box.length) return;
		var hint = box.children('.gt-wheel-hint');
		if(!hint.length) {
			var text = (typeof lang !== 'undefined' && lang.wheelZoomHint) || 'Ctrl + wheel to zoom';
			if(/Mac|iPhone|iPad/.test(navigator.platform)) text = text.replace('Ctrl', '⌘');
			hint = $('<div class="gt-wheel-hint" role="status"></div>').text(text).appendTo(box);
		}
		hint.addClass('gt-show');
		clearTimeout(hintTimer);
		hintTimer = setTimeout(function() { hint.removeClass('gt-show'); }, 1200);
	}

	function moved(opts) {
		var e = d3.event, t = e.transform, k = t.k || 1;
		// the wheel, a drag, a pinch, a double-click: not a move made by the page while a click is dealt with (d3 gives it that
		// click as its source), such as the drawing shifted when the editor opens: the family was never fitted again after it
		if(e.sourceEvent && /^(?:wheel|mousemove|touch|pointer|dblclick)/.test(e.sourceEvent.type)) gtZoom.userMoved = true;
		gtHistory.saveView(opts, t.x, t.y, k);		// kept also when back to 1
		d3.select('#' + opts.targetDiv).select('.diagram').attr('transform', 'translate(' + t.x + ',' + t.y + ') scale(' + k + ')');
		if(window.NodeMenu) NodeMenu.reposition();		// the floating menu follows its person
	}

	gtZoom.init = function(opts, svg) {
		behavior = d3.zoom()
			.scaleExtent([minScale(opts, svg), opts.zoomOut])
			// the wheel alone scrolls the page (it zooms in the drawing mode and in full screen); Ctrl (or Cmd) + wheel, and a pinch of the trackpad, zoom the drawing
			.filter(function() {
				var e = d3.event;
				// Shift + drag: a box that selects people (js/nodes.js), not a move of the drawing
				return e.type === 'wheel' ? (e.ctrlKey || e.metaKey || freeWheel()) : (!e.ctrlKey && !e.shiftKey && !e.button);
			})
			.on('zoom', function() { moved(opts); });
		svg.call(behavior);
		svg.on('wheel.hint', function() { if(!d3.event.ctrlKey && !d3.event.metaKey && !freeWheel()) wheelHint(svg); });

		// where it was left, or the default place of a new drawing
		var v = gtHistory.view(opts), k = v[2] || 1;
		var x = v[0] !== null ? v[0] / k : opts.symbol_size / 2 * k;
		var y = v[1] !== null ? v[1] / k : -opts.symbol_size * 2.5 * k;
		svg.call(behavior.transform, d3.zoomIdentity.scale(k).translate(x, y));
	};

	gtZoom.setTransform = function(opts, t) {
		var svg = svgOf(opts);
		if(behavior && !svg.empty()) svg.call(behavior.transform, t);
	};

	gtZoom.zoomBy = function(opts, factor) {
		gtZoom.userMoved = true;
		svgOf(opts).transition().duration(50).call(behavior.scaleBy, factor);
	};

	gtZoom.fitsInView = function(opts) {
		var svg = svgOf(opts);
		if(svg.empty()) return true;
		var s = sizeOf(svg), t = d3.zoomTransform(svg.node()), r = opts.symbol_size / 2 * t.k, inside = true;
		d3.select('#' + opts.targetDiv).selectAll('.diagram > g').each(function(d) {
			if(!inside || !d || !d.data || (d.data.hidden && !d.data.ghost_of) || typeof d.x !== 'number') return;
			var x = t.applyX(d.x), y = t.applyY(d.y);
			if(x - r < 0 || x + r > s.w || y - r < 0 || y + r > s.h) inside = false;
		});
		var drawn = inside && drawnBox(opts, svg);
		if(drawn) inside = t.applyX(drawn.cx - drawn.width/2) >= 0 && t.applyX(drawn.cx + drawn.width/2) <= s.w && t.applyY(drawn.cy - drawn.height/2) >= 0 && t.applyY(drawn.cy + drawn.height/2) <= s.h;
		return inside;
	};

	gtZoom.fit = function(opts, duration, maxScale) {
		if(duration === undefined) duration = 700;
		gtZoom.userMoved = false;
		var svg = svgOf(opts), s = sizeOf(svg), b = bounds(opts), S = opts.symbol_size, k;
		var room = function(k) {		// a scale the wheel could not reach: the wheel goes down to it
			if(k < behavior.scaleExtent()[0]) behavior.scaleExtent([k, opts.zoomOut]);
		};
		var drawn = drawnBox(opts, svg);
		if(drawn) {		// the symbols and all their texts in the drawing; the patient page never enlarges
			k = Math.min((s.w - 2*MARGIN) / drawn.width, (s.h - 2*MARGIN) / drawn.height, maxScale || (opts.preview ? 1 : opts.zoomOut || 3));
			room(k);
			(duration ? svg.transition().duration(duration) : svg).call(behavior.transform, d3.zoomIdentity.translate(s.w/2, s.h/2).scale(k).translate(-drawn.cx, -drawn.cy));
			return;
		}
		if(duration === 0) {	// at once: room for the names and the texts
			var side = (opts.roomy && !opts.compact ? S*2.5 : S*8);		// the names are under the symbols there
			k = Math.min((s.w - side) / Math.max(b.width, 1), (s.h - S*4) / Math.max(b.height, 1));
			if(maxScale !== undefined && k > maxScale) k = maxScale;
			room(k);
			svg.call(behavior.transform, d3.zoomIdentity.translate(s.w/2, s.h/2).scale(k).translate(-b.cx, -b.cy));
			return;
		}
		k = ((s.w - S*2) / s.w) / Math.max(b.width / s.w, b.height / s.h);
		if(maxScale !== undefined && k > maxScale) k = maxScale;
		room(k);
		svg.call(behavior.translateTo, b.cx, b.cy);
		setTimeout(function() { svg.transition().duration(duration).call(behavior.scaleTo, k); }, 400);
	};

}(window.gtZoom = window.gtZoom || {}, jQuery));
