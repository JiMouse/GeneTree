// The growth curve, drawn with d3: the reference at -3, -2, M, +2 and +3 SD, the measurements of the child, the target height.
// Shared by the growth assessment (js/biometry-ui.js) and the window "Mesures et courbe" of the tool (js/growth.js).
//
//   gtGrowthChart.draw(svg, {
//     kind: 'height' | 'weight' | 'bmi' | 'hc',  table: the reference for the sex (GTBio.referenceFor), years: its last age,
//     baby: true for 0 to 3 years,  axis: the name of the ages,
//     points: [{age, value, before, title}]      in order; the last one stands out; an age or a value null is not drawn
//     target: {value, range: [from, to]} | null})
//   gtGrowthChart.BABY                           under this age (years), the curve can be that of 0 to 3 years
(function (root) {
	'use strict';
	var CHART_W = 520, CHART_H = 340, MARGIN = {top: 20, right: 30, bottom: 40, left: 50}, BABY = 3;
	var SD_LEVELS = [-3, -2, 0, 2, 3];
	var SD_COLORS = {'-3': 'var(--chart-3sd)', '-2': 'var(--chart-2sd)', '0': 'var(--chart-median)', '2': 'var(--chart-2sd)', '3': 'var(--chart-3sd)'};
	var SD_DASH = {'-3': '4,3', '-2': '6,3', '0': null, '2': '6,3', '3': '4,3'};
	var SD_WIDTH = {'-3': 1, '-2': 1.5, '0': 2, '2': 1.5, '3': 1};
	var UNITS = {height: 'cm', weight: 'kg', bmi: 'kg/m²', hc: 'cm'};

	function draw(node, o) {
		var svg = d3.select(node), table = o.table, baby = o.baby;
		svg.selectAll('*').remove();
		if (!table || !table.length) return;
		var w = CHART_W - MARGIN.left - MARGIN.right, h = CHART_H - MARGIN.top - MARGIN.bottom;
		var maxAge = baby ? BABY : o.years;
		var known = function (v) { return v !== null && v !== undefined && !isNaN(v); };
		// no reference there, or before the term: not drawn
		var points = (o.points || []).filter(function (p) { return known(p.age) && p.age >= 0 && known(p.value) && (p.before || GTBio.interpolate(table, p.age) !== null); });
		// a file of percentiles may stop at P1 and P99: no curve drawn past its last ones
		var levels = !table[0].z ? SD_LEVELS : SD_LEVELS.filter(function (l) { return l >= table[0].z[0] && l <= table[0].z[table[0].z.length - 1]; });
		var x = d3.scaleLinear().domain([0, maxAge]).range([0, w]);
		var vals = [], shown = table.filter(function (d) { return d.age <= maxAge; });
		shown.forEach(function (e) { levels.forEach(function (l) { vals.push(GTBio.valueAt(e, l)); }); });
		points.forEach(function (p) { vals.push(p.value); });
		var y = d3.scaleLinear().domain([Math.max(0, d3.min(vals) - 2), d3.max(vals) + 2]).range([h, 0]);

		var g = svg.append('g').attr('transform', 'translate(' + MARGIN.left + ',' + MARGIN.top + ')');
		g.append('rect').attr('width', w).attr('height', h).attr('fill', 'var(--chart-back)').attr('rx', 4);
		var months = d3.axisBottom(x).tickValues(d3.range(0, 13).map(function (q) { return q / 4; })).tickFormat(function (v) { return Math.round(v * 12); });
		g.append('g').attr('transform', 'translate(0,' + h + ')').call(baby ? months : d3.axisBottom(x).ticks(10)).selectAll('text').attr('font-size', '10px');
		g.append('g').call(d3.axisLeft(y).ticks(8)).selectAll('text').attr('font-size', '10px');
		g.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(8)).enter().append('line')
			.attr('x1', 0).attr('x2', w).attr('y1', function (d) { return y(d); }).attr('y2', function (d) { return y(d); })
			.attr('stroke', 'var(--chart-grid)').attr('stroke-dasharray', '2,2');

		levels.forEach(function (level) {
			var line = shown.map(function (d) { return {age: d.age, val: GTBio.valueAt(d, level)}; });
			g.append('path').datum(line)
				.attr('class', 'bio-curve').attr('data-sd', level)
				.attr('d', d3.line().x(function (d) { return x(d.age); }).y(function (d) { return y(d.val); }).curve(d3.curveMonotoneX))
				.attr('fill', 'none').attr('stroke', SD_COLORS[level]).attr('stroke-width', SD_WIDTH[level])
				.attr('stroke-dasharray', SD_DASH[level]);
			var last = line[line.length - 1];
			if (last) g.append('text').attr('x', x(last.age) + 3).attr('y', y(last.val) + 3)
				.attr('font-size', '9px').attr('fill', SD_COLORS[level]).text(level === 0 ? 'M' : (level > 0 ? '+' : '') + level);
		});
		if (levels.indexOf(-2) >= 0 && levels.indexOf(2) >= 0) g.append('path').datum(shown)
			.attr('d', d3.area().x(function (d) { return x(d.age); })
				.y0(function (d) { return y(GTBio.valueAt(d, -2)); }).y1(function (d) { return y(GTBio.valueAt(d, 2)); }).curve(d3.curveMonotoneX))
			.attr('fill', 'var(--chart-median)').attr('opacity', 0.06);

		if (o.target && !baby) {		// (the target height is an adult's)
			g.append('rect').attr('x', 0).attr('width', w).attr('y', y(o.target.range[1])).attr('height', y(o.target.range[0]) - y(o.target.range[1]))
				.attr('fill', 'var(--chart-target)').attr('opacity', 0.08);
			g.append('line').attr('class', 'bio-tmp-line').attr('x1', 0).attr('x2', w).attr('y1', y(o.target.value)).attr('y2', y(o.target.value))
				.attr('stroke', 'var(--chart-target)').attr('stroke-width', 1.5).attr('stroke-dasharray', '6,4');
			g.append('text').attr('x', 4).attr('y', y(o.target.value) - 4).attr('font-size', '9px').attr('fill', 'var(--chart-target)').text('TMP');
		}

		// the measurements; an adult is at the last age of the curves; past the 0 to 3 years shown, not drawn
		points = points.filter(function (p) { return !baby || p.age <= maxAge; });
		var at = function (p) { return x(Math.min(p.age, maxAge)); }, end = points[points.length - 1];
		if (end && end.before) { points = []; end = null; }		// a previous visit alone
		if (points.length > 1) g.append('path').datum(points).attr('class', 'bio-track').attr('d', d3.line().x(at).y(function (p) { return y(p.value); }))
			.attr('fill', 'none').attr('stroke', 'var(--chart-point)').attr('stroke-width', 1.5).attr('stroke-dasharray', '4,3');
		points.forEach(function (p) {
			var c = g.append('circle').attr('class', p === end ? 'bio-point' : 'bio-prev').attr('cx', at(p)).attr('cy', y(p.value)).attr('r', p === end ? 5 : 4)
				.attr('fill', p === end ? 'var(--chart-point)' : 'var(--chart-before)').attr('stroke', p === end ? 'var(--chart-point-ring)' : 'var(--chart-point)').attr('stroke-width', p === end ? 2 : 1.5);
			if (p.title) c.append('title').text(p.title);
		});
		g.append('text').attr('x', w / 2).attr('y', h + 35).attr('text-anchor', 'middle').attr('font-size', '11px').attr('fill', 'var(--chart-text)').text(o.axis);
		g.append('text').attr('transform', 'rotate(-90)').attr('x', -h / 2).attr('y', -38).attr('text-anchor', 'middle')
			.attr('font-size', '11px').attr('fill', 'var(--chart-text)').text(UNITS[o.kind]);
	}

	root.gtGrowthChart = {draw: draw, BABY: BABY, WIDTH: CHART_W, HEIGHT: CHART_H};
})(window);
