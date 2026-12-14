//zoom
(function(pzoom, $, undefined) {
    
    // initialise zoom and drag
    pzoom.init_zoom= function(opts, svg) {
        
        // offsets
        let xi = opts.symbol_size/2;
        let yi = -opts.symbol_size*2.5;

        zoom = d3.zoom()
            .scaleExtent([min_scale(opts, svg), opts.zoomOut])
            // the wheel alone scrolls the page; Ctrl (or Cmd) + wheel, and a trackpad pinch, zoom the drawing
            .filter(function() {
                let e = d3.event;
                if (e.type === 'wheel') return e.ctrlKey || e.metaKey;
                return !e.ctrlKey && !e.button;
            })
            .on('zoom', function() { zooming(opts); });
        svg.call(zoom);
        svg.on('wheel.hint', function() {
            if (!d3.event.ctrlKey && !d3.event.metaKey) wheel_hint(svg);
        });
        
        // set initial position & scale
        let xyk = pedcache.getposition(opts);		// cached position
        let k = (xyk.length == 3 ? xyk[2] : 1);
        let x = (xyk[0] !== null ? xyk[0]/k: (xi*k));
        let y = (xyk[1] !== null ? xyk[1]/k: (yi*k));

        var transform = d3.zoomIdentity
        .scale(k)
        .translate(x, y);
    svg.call(zoom.transform, transform);
    }

    // Tell, for a moment, how to zoom with the wheel (once the page has been scrolled over the drawing)
    let hint_timer;
    function wheel_hint(svg) {
        let box = $(svg.node()).closest('#pedigrees');
        if (!box.length) return;
        let hint = box.children('.gt-wheel-hint');
        if (!hint.length) {
            let mac = /Mac|iPhone|iPad/.test(navigator.platform);
            let txt = (typeof lang !== 'undefined' && lang.wheelZoomHint) || 'Ctrl + wheel to zoom';
            hint = $('<div class="gt-wheel-hint" role="status"></div>')
                .text(mac ? txt.replace('Ctrl', '⌘') : txt).appendTo(box);
        }
        hint.addClass('gt-show');
        clearTimeout(hint_timer);
        hint_timer = setTimeout(function() { hint.removeClass('gt-show'); }, 1200);
    }

    // Smallest scale reachable with the mouse wheel: opts.zoomIn, or less for a large family,
    // so that the whole family can be seen with room around it (70 % of the fitting scale).
    function min_scale(opts, svg) {
        let min = opts.zoomIn;
        try {
            let d = get_dimensions(opts), size = get_svg_size(svg);
            let w = size.w || opts.width, h = size.h || opts.height;
            if (d.wid > 0 && d.hgt > 0 && isFinite(d.wid) && isFinite(d.hgt)) {
                let fit = Math.min(w / d.wid, h / d.hgt);
                min = Math.min(min, fit * 0.7);
            }
        } catch (e) {}
        return Math.max(min, 0.02);
    }

    // the user moved or zoomed the drawing (wheel, drag, + and - buttons): kept when the family is
    // drawn again; set back by scale_to_fit
    pzoom.user_moved = false;

    function zooming(opts) {
        (opts.DEBUG && console.log("zoom", d3.event, d3.event.transform));
        let t = d3.event.transform;
        if (d3.event.sourceEvent) pzoom.user_moved = true;
        let k = (t.k ? t.k : 1);   // stored also when back to 1 (an older zoom stayed in the cache)
        pedcache.setposition(opts, t.x, t.y, k);
        let ped = d3.select("#"+opts.targetDiv).select(".diagram");
        ped.attr('transform', 'translate(' + t.x + ',' + t.y + ')' + (k ? ' scale(' + k + ')' : ''));
        if (window.NodeMenu) NodeMenu.reposition();   // the floating menu follows its person
    };

    // Is every person of the drawing inside the drawing area (with the current zoom and position)?
    pzoom.fits_in_view = function(opts) {
        let svg = d3.select("#"+opts.targetDiv).select("svg");
        if (svg.empty()) return true;
        let size = get_svg_size(svg), t = d3.zoomTransform(svg.node()), half = opts.symbol_size/2, ok = true;
        d3.select("#"+opts.targetDiv).selectAll('.diagram > g').each(function(d) {
            if (!ok || !d || !d.data || (d.data.hidden && !d.data.ghost_of) || typeof d.x !== 'number') return;
            let x = t.applyX(d.x), y = t.applyY(d.y), r = half*t.k;
            if (x - r < 0 || x + r > size.w || y - r < 0 || y + r > size.h) ok = false;
        });
        return ok;
    };

    // scale size the pedigree
    pzoom.btn_zoom=function(opts, scale) {
        pzoom.user_moved = true;
        let svg = d3.select("#"+opts.targetDiv).select("svg");
        svg.transition().duration(50).call(zoom.scaleBy, scale);
    }

    // maxScale: never enlarge beyond it (a small family stays at its normal size)
    pzoom.scale_to_fit=function(opts, duration=700, maxScale) {
        pzoom.user_moved = false;
        let d = get_dimensions(opts);
        let svg = d3.select("#"+opts.targetDiv).select("svg");
        let size = get_svg_size(svg);
        let f = (size.w-opts.symbol_size*2)/size.w;
        let k = (f / Math.max(d.wid/size.w, d.hgt/size.h));
        if (maxScale !== undefined && k > maxScale) k = maxScale;
        if (duration === 0) {   // at once, e.g. after each change of the patient's questionnaire
            // room for the names beside the symbols and the lines of text below them
            k = Math.min((size.w - opts.symbol_size*8)/Math.max(d.wid, 1), (size.h - opts.symbol_size*4)/Math.max(d.hgt, 1));
            if (maxScale !== undefined && k > maxScale) k = maxScale;
            if(k < zoom.scaleExtent()[0]) zoom.scaleExtent([k, opts.zoomOut]);
            let c = get_pedigree_center(opts);
            svg.call(zoom.transform, d3.zoomIdentity.translate(size.w/2, size.h/2).scale(k).translate(-c.x, -c.y));
            return;
        }

        if(k < zoom.scaleExtent()[0]) zoom.scaleExtent([k, opts.zoomOut]);

        let ped = get_pedigree_center(opts);
        svg.call(zoom.translateTo, ped.x, ped.y);
        setTimeout(function(){svg.transition().duration(duration).call(zoom.scaleTo, k)}, 400);
    }

    function get_pedigree_center(opts) {
        let b = get_bounds(opts);
        return {x: b.xmin+(b.xmax-b.xmin)/2, y: b.ymin+(b.ymax-b.ymin)/2};
    }

    // find width/height of pedigree graphic
    function get_dimensions(opts) {
        let b = get_bounds(opts);
        return {wid: Math.abs(b.xmax-b.xmin), hgt: Math.abs(b.ymax-b.ymin)};
    }

    function get_bounds(opts) {
        let ped = d3.select("#"+opts.targetDiv).select(".diagram");
        let xmin = Number.MAX_VALUE;
        let xmax = -1000000;
        let ymin = Number.MAX_VALUE;
        let ymax = -1000000;
        let sym2 = opts.symbol_size/2;
        ped.selectAll('g').each(function(d, _i) {
            // x may be 0 (the person furthest left): test that it is a number, not that it is truthy
            if(d && d.data && typeof d.x === 'number' && isFinite(d.x) && isFinite(d.y) && d.data.name !== 'hidden_root') {
                if(d.x-sym2 < xmin) xmin = d.x-sym2;
                if(d.x+sym2 > xmax) xmax = d.x+sym2;
                if(d.y-sym2 < ymin) ymin = d.y-sym2;
                if(d.y+sym2 > ymax) ymax = d.y+sym2;
            }
        });
        return {xmin:xmin, xmax:xmax, ymin:ymin, ymax:ymax};
    }

    function get_svg_size(svg) {
        return {w: svg.node().clientWidth, h:svg.node().clientHeight};
    }

}(window.pzoom = window.pzoom || {}, jQuery));


