// GeneTree's drawing of a family: symbols, texts, lines, Format A4, print legend. See
// docs/moteur-dessin.md.
(function(ptree, $) {
	ptree.legends = {};		// legend of each drawing, for the print (see print_legend)
	ptree.build = function(options) {
		if(options && options.a4 && !options.measure_only)
			ptree.a4_apply(options);	// spacing chosen for an A4 page, again when the family changed
		var opts = $.extend({}, ptree.defaults(), options);

		if(!opts.measure_only) {
			if(!$('#fullscreen').length) {		// the buttons above the drawing and the export buttons, once
				gtToolbar.add(opts);
				gtExport.add(opts);
			}
			if(gtHistory.size(opts) === 0) gtHistory.add(opts);
			gtToolbar.update(opts);
		}

		ptree.validate_pedigree(opts);
		opts.dataset = founders_first(opts.dataset);

		var size = svg_size(opts);
		var svg = d3.select('#' + opts.targetDiv).append('svg:svg').attr('width', size.width).attr('height', size.height);
		svg.append('rect')		// the frame of the drawing area
			.attr('width', '100%').attr('height', '100%').attr('rx', 6).attr('ry', 6)
			.style('stroke', 'darkgrey').style('fill', opts.background).style('stroke-width', 1);
		// where the drawing was left (js/history.js), else a little to the right and up
		var view = gtHistory.view(opts), k = view[2] || 1;
		var tx = (view[0] === null || view[1] === null ? opts.symbol_size/2 : view[0]);
		var ty = (view[0] === null || view[1] === null ? -opts.symbol_size*2.5 : view[1]);
		var ped = svg.append('g').attr('class', 'diagram').attr('transform', 'translate(' + tx + ',' + ty + ') scale(' + k + ')');
		var tree_dimensions = ptree.get_tree_dimensions(opts);
		opts._fills = ptree.fills(opts);		// the colour, or the pattern, of each disease

		// the places of the people: js/layout.js. One node per person and one hidden node per
		// couple with children (where the line to them leaves)
		var flattenNodes = flat_nodes(opts.dataset);
		ptree.layered_coords(opts, flattenNodes, tree_dimensions);
		flattenNodes.forEach(function(d) {	// a hidden node the engine did not place: not drawn
			if(d.x === undefined || d.y === undefined) { d.x = 0; d.y = 0; }
		});

		// (the lines of couples go over the symbols between the partners: js/relationship-geometry.js)

		// one group per node, at its place; the symbols of the people
		var node = ped.selectAll('g.gt-node').data(flattenNodes).enter().append('g')
			.attr('transform', function(d) { return 'translate(' + d.x + ',' + d.y + ')'; });
		draw_symbols(opts, node);

		// The labels chosen for the print (name_mode: names, numbers or none) are those of the A4 page and
		// of its preview; with screen_names, the usual screen drawing (not compact) keeps the names.
		var name_mode = (opts.screen_names && !opts.compact ? 'name' : (opts.name_mode || 'name'));
		// numbers and legend: the diseases are written in the legend, not under the symbols
		var diseases_in_legend = (name_mode === 'number' && opts.print_legend && opts.legend_diseases !== false);
		// the "DUPONT Marie" written under a symbol
		var civil_name = function(d) {
			return (!opts.hide_names && opts.labels.indexOf('civil_name') >= 0 && d.data.civil_name) || '';
		};
		// names of individuals
		var name_text = function(d) {
			if(opts.DEBUG)
				return ('display_name' in d.data ? d.data.display_name : d.data.name) + '  ' + d.data.id;
			if(name_mode === 'none') return '';
			if(name_mode === 'number') return bennett_numbers[d.data.name] || '';
			var n = ('display_name' in d.data && !opts.hide_names ? shown_name(opts, d.data) : '');
			if(opts.hide_default_names && typeof isDefaultName === 'function' && isDefaultName(n, {IndivID: d.data.name}))
				n = '';
			// on the page, a person of the legend without a name on the drawing is found by his/her number
			return n || (opts.compact && in_legend(d) && !civil_name(d) ? bennett_numbers[d.data.name] || '' : '');
		};
		// Bennett numbering: generation in roman numerals, individuals numbered left to right
		var bennett_numbers = {};
		if(name_mode === 'number' || (name_mode === 'name' && (opts.print_legend || opts.compact))) {
			var roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
			var bygen = {};
			flattenNodes.forEach(function(d) { if(!d.data.hidden && !d.data.no_children) (bygen[d.depth] = bygen[d.depth] || []).push(d); });
			Object.keys(bygen).sort(function(a, b){ return a-b; }).forEach(function(depth, g) {
				var i = 0;
				bygen[depth].sort(function(a, b){ return a.x - b.x; }).forEach(function(d) {
					var n = family.groupSize(d.data);		// three people in one symbol: "II-3–5"
					n = (n === 'n' ? 1 : n);
					bennett_numbers[d.data.name] = (roman[g+1] || (g+1)) + '-' + (i+1) + (n > 1 ? '–' + (i+n) : '');
					i += n;
				});
			});
		}
		// Comments on the drawing: shown unless the user hid them (button "Commentaires").
		var show_comments = (opts.show_comments !== false);
		// Legend at the foot of the printed page: only the people with a disease or a comment (shown on the
		// drawing or hidden), so that it stays short. Each one by the label of the drawing (number
		// or name; the number when no name is shown), with the name when the labels are numbers, the
		// diseases, and the comment when it is hidden from the drawing. With the names, the diseases stay
		// under the symbols too. A comment shown on the drawing is never taken off it by the legend.
		var legend = [];
		var disease_text = function(d) {	// "ca. sein à 40 ans, ca. ovaire à 49 ans"
			var out = [];
			for(var j=0; j<opts.diseases.length; j++) {
				var t = opts.diseases[j].type;
				if(t+'_diagnosis_age' in d.data) out.push(disease_text_long(t, d.data[t+'_diagnosis_age'], d.data[t+'_diagnosis_proof']));
			}
			return out.join(', ');
		};
		// on the page, what the symbol does not say in full: a comment cut ("bilan cardiologique et ophtalmologiqu…") and the HPO
		// signs only counted ("+ 2 signes HPO"). Written at the foot of the page, the legend ticked or not
		var cut_text = function(d) {
			if(!opts.compact || d.data.hidden || d.data.no_children) return '';
			var parts = comment_parts(d.data), out = [];
			if(parts.signs.length) out.push(parts.signs.join(', '));
			if(show_comments && parts.text && /…$/.test(comment_lines(parts.text, opts.comment_wrap, parts.hpo ? Math.max((opts.comment_lines || 3)-1, 1) : opts.comment_lines || 3).pop())) out.push(parts.text);
			return out.join(' — ');
		};
		// with the names: a person whose legend would only repeat what is on the drawing is left out
		var in_legend = function(d) {
			return !!cut_text(d) || !!opts.print_legend && !d.data.hidden && !d.data.no_children &&
				!!(disease_text(d) || ((name_mode === 'number' || !show_comments) && comment_on_drawing(d.data)));
		};
		if((opts.print_legend || opts.compact) && name_mode !== 'none') {
			flattenNodes.filter(in_legend)
				.sort(function(a, b) { return a.depth - b.depth || a.x - b.x; })
				.forEach(function(d) {
					var key = name_text(d) || civil_name(d) || bennett_numbers[d.data.name];
					if(!key) return;
					// the term of a stillbirth alone ("26") is written on the drawing: not a comment
					var note = comment_on_drawing(d.data);
					var name = '';
					if(name_mode === 'number' && !opts.hide_names) {
						name = 'display_name' in d.data ? String(d.data.display_name || '') : '';
						if(opts.hide_default_names && typeof isDefaultName === 'function' && isDefaultName(name, {IndivID: d.data.name}))
							name = '';
					}
					var comment = (show_comments || !opts.print_legend ? cut_text(d) : [comment_parts(d.data).signs.join(', '), comment_parts(d.data).text].filter(Boolean).join(' — ') || note);
					var diseases = (opts.legend_diseases !== false && opts.print_legend ? disease_text(d) : '');
					if(name || comment || diseases)
						legend.push({key: key, name: name, diseases: diseases, comment: comment, numbered: key === bennett_numbers[d.data.name]});
				});
		}
		ptree.legends[opts.targetDiv] = legend;

		var name_lines = {};	// lines of each name under its symbol (name_below)
		var name_lh = parseFloat(text_px(opts.font_size))*1.1 + 1;	// height of a line of text under a symbol
		// where the texts under a symbol start: lower under a square turned by 45° (an unknown sex, a pregnancy), whose foot is lower
		var under = function(d) { return opts.symbol_size*(roomy(opts) && turn_of(d.data) ? 0.66 : 0.5) + (roomy(opts) ? 5 : 0); };
		if(opts.name_below) {
			node.filter(function (d) { return !d.data.hidden || opts.DEBUG; }).each(function(d) {
				var lines = wrap_name(name_text(d), opts.name_wrap);
				name_lines[d.data.name] = lines.length;
				var t = d3.select(this).append("text")
					.attr("class", "ped_label ped_name")
					.attr("text-anchor", "middle")
					.attr("font-family", opts.font_family)
					.attr("font-size", opts.font_size)
					.attr("font-weight", opts.font_weight);
				lines.forEach(function(l, i) {
					t.append("tspan").attr("x", 0).attr("y", under(d) + (i+1)*name_lh).text(l);
				});
			});
		} else {
			node.filter(function(d) { return !d.data.hidden || opts.DEBUG; }).each(function(d) {
				label_text(opts, d3.select(this), 'ped_name ped_label', -0.4*opts.symbol_size, -0.1*opts.symbol_size, name_text(d));
			});
		}

		// under the name: the labels of opts.labels (age, year of birth...), one line each, then the diseases with
		// their ages ("ca. sein: 40"); a line, font_size high
		var font_size = parseInt(text_px(opts.font_size)) + 4;
		var first_line = function(d, f) {
			return opts.name_below ? under(d) + ((name_lines[d.data.name] || 0) + 1)*name_lh : font_size*f;
		};
		var detail_x = (opts.name_below ? 0 : -0.7*opts.symbol_size);
		node.filter(function(d) { return !d.data.hidden || opts.DEBUG; }).each(function(d) {
			var g = d3.select(this), y = undefined;
			opts.labels.forEach(function(label, at) {
				if(label === 'comment') return;		// last, below the diseases
				var onco = (label === 'oncology' ? onco_lines(opts, d.data) : null);
				var text = (label === 'civil_name' && opts.hide_names ? undefined : onco ? onco.join(' ') || undefined : detail_text(opts, d.data, label));
				if(text === undefined) return;
				y = (at === 0 || !y ? first_line(d, 2.25) : y + font_size);
				var cut = (label === 'gene_tests' ? gene_lines(opts, d.data) : label === 'normal_workup' ? wrap_name(text, 18) : label === 'civil_name' && opts.name_below ? wrap_name(text, opts.name_wrap) : onco || [text]);
				var line = label_text(opts, g, 'indi_details ped_label', detail_x, y, cut.length > 1 ? '' : text);
				if(cut.length > 1) cut.forEach(function(l, i) {
					line.append('tspan').attr('x', detail_x).attr('y', y + i*font_size).text(l + (i < cut.length - 1 ? ' ' : ''));
				});
				y += (cut.length - 1)*font_size;
			});
			d.y_offset = y;
			var dy = 0;
			opts.diseases.forEach(function(dis) {
				var key = dis.type + '_diagnosis_age';
				var lines = [''];
				if(!diseases_in_legend && key in d.data) {
					var at = (y ? y + font_size : first_line(d, 2.2)) + dy;
					lines = disease_lines(opts, disease_text_of(dis.type, d.data[key], d.data[dis.type+'_diagnosis_proof']));
					var t = label_text(opts, g, 'indi_details ped_label', detail_x, at, lines.length > 1 ? '' : lines[0]);
					if(lines.length > 1) lines.forEach(function(l, i) {		// (a space at the end: the text read whole)
						t.append('tspan').attr('x', detail_x).attr('y', at + i*(font_size - 1)).text(l + (i < lines.length - 1 ? ' ' : ''));
					});
				}
				if(has_disease(dis.type, d.data)) dy += (font_size - 1)*lines.length;
			});
			d.disease_depth = dy;
		});

		// the comment: always the last lines, below the name, the age, the date of birth and the diseases; cut into
		// lines (comment_wrap characters, at most comment_lines), its HPO signs counted ("+ 11 signes HPO")
		if(show_comments && opts.labels.indexOf('comment') >= 0) {
			node.filter(function (d) { return (!d.data.hidden || opts.DEBUG) && comment_on_drawing(d.data); }).each(function(d) {
				var parts = comment_parts(d.data), nmax = opts.comment_lines || 3;
				var y = (d.y_offset ? d.y_offset+font_size :
					(opts.name_below ? under(d) + ((name_lines[d.data.name]||0)+1)*name_lh : font_size*2.2));
				if(!diseases_in_legend) y += d.disease_depth || 0;
				// the count of the HPO signs on a last line of its own, never cut
				var lines = (parts.text ? comment_lines(parts.text, opts.comment_wrap, parts.hpo ? Math.max(nmax-1, 1) : nmax) : []);
				if(parts.hpo) lines.push(parts.hpo);
				var t = d3.select(this).append("text")
					.attr("text-anchor", (opts.name_below ? "middle" : null))
					.attr("class", "indi_details ped_label ped_comment")
					.attr("font-family", opts.font_family)
					.attr("font-size", opts.font_size)
					.attr("font-weight", opts.font_weight);
				lines.forEach(function(l, i) {
					t.append("tspan").attr("x", (opts.name_below ? 0 : -(0.7 * opts.symbol_size))).attr("y", y + i*(font_size-1)).text(l);
				});
			});
		}

		// the ages, diseases and comment of each person in one block, moved with the mouse
		draw_label_blocks(opts, node);

		// editing buttons around each person (none on a preview, e.g. the patient page)
		if(!opts.preview) gtNodes.add(opts, node);
		// "SansEnfant" (a couple with no children): no symbol, no label, no button; only the link drawn below
		node.filter(function (d) { return d.data.no_children; }).selectAll('*').remove();
		draw_ghosts(opts, ped, node);

		// lines between people (couples, lines to the children, twins, "no children"): the geometry of
		// js/relationship-geometry.js, from the positions of the people drawn. One path per couple and one
		// per child, bound to the nodes ({mother, father}, {source, target}).
		draw_lines(opts, ped, flattenNodes);
		if(opts.edit && !opts.preview && !opts.measure_only)
			add_move(opts, ped, node, flattenNodes);
		// "Réorganiser": shown while someone has been moved
		$('#' + (opts.btn_target || 'pedigree_history') + ' .fa-th').toggle(ptree.hasPositions(opts.dataset));

		draw_proband_arrow(opts, ped, flattenNodes);
		draw_generation_numbers(opts, ped);
		draw_screen_legend(opts, svg);

		// drag and zoom
		if(!opts.measure_only) {
			gtZoom.init(opts,svg);
			if(typeof ptree.onbuilt === 'function') ptree.onbuilt(opts);
			if(window.gtChecks && !opts.preview) gtChecks.show(opts);	// what is impossible or unlikely (js/checks.js)
			if(window.gtTests && !opts.preview) gtTests.show(opts);		// the genetic tests of the family (js/gene-tests.js)
		}

		return opts;
	};

	// The options of a drawing when the page gives none (the tool page gives most: js/main_front.js)
	ptree.defaults = function() {
		var L = (typeof lang !== 'undefined' && lang) || {};
		return {
			targetDiv: 'pedigree_edit',
			dataset: [{name: 'm21', display_name: L.father || 'father', sex: 'M', top_level: true},
			          {name: 'f21', display_name: L.mother || 'mother', sex: 'F', top_level: true},
			          {name: 'ch1', display_name: L.index || 'Consultand', sex: 'F', mother: 'f21', father: 'm21', proband: true}],
			width: 600, height: 400,
			symbol_size: 35,
			zoomIn: 3, zoomOut: 0.3,
			diseases: (typeof DEFAULT_DISEASES !== 'undefined' ? $.extend(true, [], DEFAULT_DISEASES) : []),
			labels: ['stillbirth', 'assigned_sex', 'age', 'yob', 'alleles'],
			font_size: '.75em', font_family: 'Helvetica', font_weight: 700,
			background: '#FFF',			// the drawing area
			node_background: '#fdfdfd',		// a person without a disease
			// Compact layout (A4): the spacing no longer depends on the size of the screen
			compact: false,       // true: fixed spacing between symbols, set by hgap and vgap
			hgap: 1.0,            // horizontal spacing, in symbol widths (between siblings ~1.2*hgap)
			vgap: 3.0,            // vertical spacing between generations, in symbol heights
			family_gap: 2.2,      // spacing between two sibships (cousins), in hgap units (siblings: 1.2)
			couple_gap: 1.2,      // spacing between a partner and the couple's line, in hgap units
			a4: false,            // "Format A4": compact layout whose spacing is chosen to fill an A4 page
			measure_only: false,  // internal: a drawing built off screen to be measured (no buttons, no zoom)
			name_mode: 'name',    // 'name', 'number' (Bennett: II-3, generations in roman numerals) or 'none'
			name_below: false,    // names centred under the symbol (Bennett), wrapped, not beside it
			name_wrap: 10,        // characters per line for the names under the symbols
			comment_wrap: 26,     // characters per line for the comment under the symbols
			comment_lines: 3,     // at most so many lines of comment, the last one ending with "…"
			hide_names: false,    // no name at all, on the screen, the picture and the print (menu Affichage)
			name_seen: null,      // function: the word drawn for the person seen without a name typed (the patient page: "Vous")
			hide_default_names: false, // hide the names GeneTree gave ("Oncle pat2", "Fils-Frère4"...)
			// the drawing as the menu Affichage of the tool page sets it (js/view-settings.js)
			generation_numbers: false, // generations numbered I, II, III on the left
			sort_by_birth: true,  // brothers and sisters by year of birth, the eldest on the left
			draw_twice: true,     // a person drawn twice (Bennett) when that removes a crossing
			show_legend: false,   // the legend of the diseases on the drawing
			show_onco: false,     // the operations and the MMR / MSI of the tumours under the symbols (js/oncology.js)
			row_step: 0,          // between two generations, in symbol heights (0: after the height of the drawing area)
			pregnancy_mark: true, // "P" in the symbol of an ongoing pregnancy (false: the sex may not be answered yet)
			spacing: 1,           // horizontal spacing of the screen drawing (1: fitted to the width)
			print_legend: false,  // legend at the foot of the printed page: people with a disease or a comment
			show_comments: true,  // comments written under the symbols (false: hidden, or in the legend)
			validate: true,
			DEBUG: false
		};
	};

	// ---- The symbols (Bennett) ----------------------------------------------------------------------
	// a square for a man, a circle for a woman, a diamond (a square turned by 45°) for an unknown sex, a triangle for
	// a pregnancy that ended early (miscarriage, termination)
	function shape_of(p) {
		if(p.miscarriage || p.termination || p.ectopic) return d3.symbolTriangle;
		return family.shownSex(p) === 'F' ? d3.symbolCircle : d3.symbolSquare;
	}
	function turn_of(p) { return family.shownSex(p) === 'U' && !(p.miscarriage || p.termination || p.ectopic) ? 'rotate(45)' : ''; }
	// the outline: darker and thicker with both the age and the year of birth; dashed for a person excluded
	// In the mode Onco, a thicker outline for who has an age and a year of birth, which CanRisk asks for. Outside it, and for
	// the patient, this says nothing: the same outline for everyone
	function marksKnown() { var box = document.getElementById('myCheckOnco'); return !!box && box.checked; }
	function outline(p) { return !p.exclude && (!marksKnown() || p.age && p.yob) ? '#303030' : 'grey'; }

	// a disease of opts.diseases in the person's data: its key, or a key that starts with it ("cancer_sein_...")
	function has_disease(type, data) {
		return !!data && Object.keys(data).some(function(k) { return k === type || k === type + '_diagnosis_age'; });
	}
	// A variant that causes disease found in someone who has no disease nor sign written (Bennett 2022, figure 2: asymptomatic or
	// presymptomatic carrier): the genes, ['BRCA1']. A carrier of a recessive condition is ticked as such, and has another mark
	ptree.presymptomatic = function(opts, p) {
		if(!p || p.hidden || p.no_children || p.exclude || p.affected || p.carrier || p.miscarriage || p.termination || p.stillbirth || p.ectopic) return [];
		if(Object.keys(p).some(function(k) { return /_diagnosis_age$/.test(k); }) || (opts.diseases || []).some(function(dis) { return has_disease(dis.type, p); })) return [];
		var ph = p.phenotype || {};
		if((ph.hpo || []).some(function(h) { return h.status === 'present'; }) || (ph.diseases || []).some(function(d) { return d.status === 'confirmed' || d.status === 'suspected'; })) return [];
		if(family.isPregnancy(opts.dataset, p)) return [];
		return gtTests.list(p).filter(function(x) { return x.result === 'P'; }).map(function(x) { return x.gene; });
	};
	function disease_label(type) { return type.replace('_', ' ').replace('cancer', 'ca.'); }
	// a disease and its age at diagnosis, "ca. sein: 40"; the name alone when the age is not given
	// proof 'doc': the report was seen, "*" (Bennett: documented evaluation)
	function disease_text_of(type, age, proof) {
		var a = (age === undefined || age === null ? '' : String(age).trim());
		// found before one year: "mucoviscidose: < 1 an", as the age under the symbol
		var La = (typeof lang !== 'undefined' && lang) || {};
		return disease_label(type) + (a === '' ? '' : ': ' + (a === '0' ? '< 1 ' + (La.age_unit_one || 'an') : a)) + (proof === 'doc' ? '*' : '');
	}
	// the same in the legend of the print, where there is room for words: "ca. sein à 40 ans", "mélanome à 56 et 62 ans",
	// "ca. colon en 2012"; an age in words or with a "?" ("44, ?") as under the symbol
	function disease_text_long(type, age, proof) {
		var La = (typeof lang !== 'undefined' && lang) || {}, ages = String(age === undefined || age === null ? '' : age).split(',').map(function(a) { return a.trim(); });
		var all = function(re) { return ages.every(function(a) { return re.test(a); }); };
		var say = all(/^(?:[1-9]\d?|1[0-4]\d)$/) ? (ages.length === 1 && ages[0] === '1' ? La.legend_at_one : La.legend_at) : all(/^\d{4}$/) ? La.legend_in : null;
		if(!say) return disease_text_of(type, age, proof);
		var list = ages.length < 2 ? ages[0] : ages.slice(0, -1).join(', ') + ' ' + La.on_and + ' ' + ages[ages.length-1];
		return disease_label(type) + ' ' + say.replace('{n}', list) + (proof === 'doc' ? '*' : '');
	}
	// the fill of a disease: its colour, or the pattern drawn for it ("Motifs")
	function fill_of(colour) {
		var at = patterns().indexOf(colour);
		return at >= 0 ? patternsId()[at] : colour;
	}

	// "Motifs" (menu Affichage, for a print in black and white): each disease of the family drawn with a pattern in
	// place of its colour, the colours kept in opts.diseases. -> {type: colour, or the name of a pattern}
	ptree.fills = function(opts) {
		var out = {}, all = (typeof patterns === 'function' ? patterns() : []), n = 0;
		var mine = (opts.diseases || []).filter(function(dis) {
			out[dis.type] = dis.colour;
			return (opts.dataset || []).some(function(p) { return !p.no_children && has_disease(dis.type, p); });
		});
		if(!opts.use_patterns || !all.length) return out;
		// a pattern the user chose for a disease is kept; the others go first to the diseases without one
		var taken = mine.map(function(dis) { return dis.colour; });
		var free = all.filter(function(p) { return taken.indexOf(p) < 0; });
		if(!free.length) free = all;
		mine.forEach(function(dis) { if(all.indexOf(dis.colour) < 0) out[dis.type] = free[n++ % free.length]; });
		return out;
	};

	// the drawing on the screen, the same for the tool (js/view-settings.js) and the patient page (js/user-interface.js):
	// larger symbols, clearer lines, the partners closer, the names under the symbols
	// the lowest text under a symbol, from the centre of the symbol
	ptree.text_depth = function(opts) {
		var low = 0;
		d3.select('#' + opts.targetDiv).selectAll('.diagram > g').each(function(d) {
			if(!d || !d.data || d.data.hidden) return;
			$(this).find('text').each(function() {
				var b = this.getBBox();
				if(b.width) low = Math.max(low, b.y + b.height);
			});
		});
		return low;
	};
	ptree.screen_look = function() { return {roomy: true, symbol_size: 40, name_below: true, name_wrap: 14, disease_wrap: 14, comment_wrap: 15, comment_lines: 4}; };
	function roomy(opts) { return !!opts.roomy && !opts.compact; }
	// "rupture d'anévrisme de l'aorte: 33": on the screen, lines of about disease_wrap characters, so that it does not
	// cover the text of the person beside; the printed page (compact) finds the spacing its labels need
	function disease_lines(opts, text) {
		if(!roomy(opts) || !opts.name_below || !opts.disease_wrap || (/^ca\. /.test(text) && text.length < 18)) return [text];	// "ca. prostate: 66": one line
		// ("< 1 an" on one line)
		return wrap_name(text.replace(/< 1 (?=\S+$)/, '<\ue0001\ue000'), opts.disease_wrap).map(function(l) { return l.replace(/\ue000/g, ' '); });
	}
	// the variants named in the legend, numbered under the symbols when a gene has several; no number without the legend to explain it
	function legend_variants(opts) {
		return opts.show_legend || (opts.preview && opts.print_legend && opts.name_mode !== 'none') ? gtTests.legendVariants(opts.dataset) : [];
	}
	// the genetic tests of a person under the symbol (gtTests.labels): "BRCA1+, PALB2 VUS, Exome en cours", cut between two tests, so that it does not cover the person beside
	function gene_lines(opts, p) {
		var max = (roomy(opts) ? 18 : 28), out = [];
		gtTests.labels(p, gtTests.list(p).length ? legend_variants(opts) : []).forEach(function(t, i, all) {
			var word = t + (i < all.length - 1 ? ',' : ''), last = out.length - 1;
			if(last >= 0 && (out[last] + ' ' + word).length <= max) out[last] += ' ' + word; else out.push(word);
		});
		return out;
	}
	// the operations and the MMR / MSI of the tumours, one line each (menu Affichage; not shown by default)
	function onco_lines(opts, p) {
		if(!opts.show_onco) return [];
		return [].concat.apply([], gtOnco.labels(p).map(function(t) { return wrap_name(t, roomy(opts) ? 20 : 28); }));
	}
	// the name under a symbol: the person's, or opts.name_seen ("Vous") for the person seen while no name is typed
	function shown_name(opts, p) {
		return p.proband && opts.name_seen && typeof isDefaultName === 'function' && isDefaultName(p.display_name, {IndivID: p.name}) ? opts.name_seen() : p.display_name;
	}
	// the texts under a symbol, in lines, before they are drawn: for the distance between two generations, and between
	// two people side by side
	// as_drawn: without the default names that are hidden, with the name of the person's sheet
	function lines_under(opts, p, as_drawn) {
		var hidden = opts.hide_names || (as_drawn && opts.hide_default_names && typeof isDefaultName === 'function' && isDefaultName(p.display_name, {IndivID: p.name}));
		var out = (hidden ? [] : wrap_name(shown_name(opts, p), opts.name_wrap));
		(opts.labels || []).forEach(function(label) {
			if(label === 'oncology') { out = out.concat(onco_lines(opts, p)); return; }
			var text = (label !== 'comment' && (label !== 'civil_name' || (as_drawn && !opts.hide_names)) ? detail_text(opts, p, label) : '');
			if(text && label === 'gene_tests') out = out.concat(gene_lines(opts, p));
			else if(text && label === 'normal_workup') out = out.concat(wrap_name(text, 18));
			else if(text && label === 'civil_name' && opts.name_below) out = out.concat(wrap_name(text, opts.name_wrap));
			else if(text) out.push(String(text));
		});
		(opts.diseases || []).forEach(function(dis) { var k = dis.type + '_diagnosis_age'; if(k in p) out = out.concat(disease_lines(opts, disease_text_of(dis.type, p[k], p[dis.type+'_diagnosis_proof']))); });
		if(opts.show_comments !== false && (opts.labels || []).indexOf('comment') >= 0) {
			var parts = comment_parts(p);
			if(parts.text) out = out.concat(comment_lines(parts.text, opts.comment_wrap, opts.comment_lines));
			if(parts.hpo) out.push(parts.hpo);
		}
		return out;
	}
	// the width of a text under a symbol, before it is drawn
	var measure = null;
	function text_width(opts, text) {
		if(!measure) measure = document.createElement('canvas').getContext('2d');
		if(!measure) return 0;
		measure.font = (opts.font_weight || 'normal') + ' ' + parseFloat(text_px(opts.font_size)) + 'px ' + opts.font_family;
		return measure.measureText(text).width;
	}
	// How much wider the drawing must be (1: as it is; MOST_WIDER at most) for the texts of two people side by side not to
	// touch: "conductrice DMD" beside "myopathie de Duchenne". rows: {generation: [{x, lines}]}, x in the drawing
	var MOST_WIDER = 1.3;
	function wider_for_texts(opts, rows) {
		var more = 1;
		Object.keys(rows).forEach(function(g) {
			var row = rows[g].sort(function(a, b) { return a.x - b.x; });
			for(var i=1; i<row.length; i++) {
				var a = row[i-1], b = row[i], far = b.x - a.x;
				if(far < 1) continue;
				for(var l=0; l<Math.min(a.lines.length, b.lines.length); l++)
					more = Math.max(more, ((text_width(opts, a.lines[l]) + text_width(opts, b.lines[l]))/2 + 7)/far);
			}
		});
		return Math.min(more, MOST_WIDER);
	}

	function draw_symbols(opts, node) {
		var S = opts.symbol_size, people = node.filter(function(d) { return !d.data.hidden; });
		var symbol = function(area) { return d3.symbol().size(area).type(function(d) { return shape_of(d.data); }); };

		people.append('path')
			.attr('shape-rendering', 'geometricPrecision')
			.attr('transform', function(d) { return turn_of(d.data); })
			.attr('d', symbol(S*S + 2))
			.style('stroke', function(d) { return roomy(opts) ? '#334155' : outline(d.data); })
			.style('stroke-width', function(d) {
				if(!marksKnown()) return roomy(opts) ? '4px' : '.2em';
				var known = d.data.age && d.data.yob && !d.data.exclude;
				return roomy(opts) ? (known ? '5px' : '3.6px') : (known ? '.3em' : '.1em');		// half of it is under the symbol
			})
			.style('stroke-dasharray', function(d) { return d.data.exclude ? '3, 3' : null; })
			.style('fill', 'none');

		// the inside of the symbol, cut by the symbol itself: one slice per disease, in its colour
		// (an id of its own, not the person's Id.: "I (2)" is not read in url(#...), and a page can hold two drawings)
		var clip = 'gt-clip-' + (opts.targetDiv || 'svg').replace(/[^\w-]/g, '-') + '-';
		people.append('clipPath').attr('id', function(d, i) { return clip + i; })
			.append('path').attr('class', 'node')
			.attr('transform', function(d) { return turn_of(d.data); })
			.attr('d', symbol(S*S));
		var arc = d3.arc().innerRadius(0).outerRadius(S), pie = d3.pie().sort(null).value(function() { return 1; });
		var hatch = draw_hatches(opts, d3.select(node.node() && node.node().parentNode));
		people.each(function(d, i) {
			var p = d.data, ill = opts.diseases.filter(function(dis) { return has_disease(dis.type, p); });
			// a carrier (Bennett 2022): one section for each variant carried, hatched, beside those of the diseases; with nothing
			// else, on the left half
			var carried = ptree.carried(p).map(function(gene) { return {gene: gene}; });
			var slices = pie(ill.length || carried.length > 1 ? ill.concat(carried) : [null].concat(carried));
			d3.select(this).append('g').selectAll('path').data(slices).enter().append('path')
				.attr('clip-path', 'url(#' + clip + i + ')')
				.attr('class', 'pienode')
				.attr('d', arc)
				.classed('carrier', function(sl) { return !!sl.data && 'gene' in sl.data; })
				.style('stroke', function() { return carried.length && slices.length > 1 && slices[0].data ? '#334155' : null; })
				.style('fill', function(sl) {
					if(sl.data && 'gene' in sl.data) return hatch[sl.data.gene];
					if(p.exclude) return 'lightgrey';
					if(!sl.data) return p.affected ? 'darkgrey' : opts.node_background;
					return fill_of((opts._fills || {})[sl.data.type] || sl.data.colour);
				});
		});

		// a positive genetic test, no disease: a vertical line from the top to the foot of the symbol
		people.filter(function(d) { return ptree.presymptomatic(opts, d.data).length; }).append('g')
			.attr('clip-path', function(d) { return 'url(#' + d3.select(this.parentNode).select('clipPath').attr('id') + ')'; })
			.append('line').attr('class', 'presymptomatic').attr('y1', -S).attr('y2', S)
			.style('stroke', '#1f2937').style('stroke-width', roomy(opts) ? 2.4 : 1.6);

		// an ongoing pregnancy (Bennett): a "P" in the symbol. A child of unknown sex who is alive, without an age, a past
		// year of birth or children: someone else of unknown sex has none
		var now = new Date().getFullYear();
		people.filter(function(d) {
			var p = d.data;
			return (opts.pregnancy_mark !== false || p.ongoing === true) && !p.exclude && p.status != 1 && !(parseFloat(p.age) > 0) && !(parseInt(p.yob, 10) < now) &&
				family.isPregnancy(opts.dataset, p) && !family.childrenOf(opts.dataset, p.name).length;
		}).append('text').attr('class', 'pregnancy-mark')
			.attr('text-anchor', 'middle')
			.attr('y', 0.14*S)
			.attr('font-family', opts.font_family)
			.style('font-size', 0.4*S + 'px')
			.style('font-weight', 600).style('fill', '#1f2937').style('pointer-events', 'none')
			.style('stroke', '#fff').style('stroke-width', 3).style('paint-order', 'stroke')		// read over the hatching of a carrier
			.text('P');

		// adopted (in or out): brackets on both sides of the symbol (Bennett; the line to the parents who adopted is dashed)
		var bracket = function(x, inward) {
			var top = -0.64*S, bottom = top + 1.28*S;
			return 'M' + (x + inward) + ',' + top + 'L' + x + ' ' + top + 'L' + x + ' ' + bottom + 'L' + (x + inward) + ',' + bottom;
		};
		people.filter(function(d) { return d.data.adopted_in || d.data.adopted_out; }).append('path')
			.attr('d', bracket(-0.66*S, S/4) + bracket(0.66*S, -S/4))
			.style('stroke', function(d) { return outline(d.data); })
			.style('stroke-width', '.1em')
			.style('stroke-dasharray', function(d) { return d.data.exclude ? '3, 3' : null; })
			.style('fill', 'none');
		// adopted out of the family: an arrow leaving the brackets on the right
		people.filter(function(d) { return d.data.adopted_out; }).append('path').attr('class', 'adopted-out')
			.attr('d', 'M' + 0.56*S + ',' + 0.36*S + 'H' + 0.92*S + 'M' + 0.81*S + ',' + 0.27*S + 'L' + 0.92*S + ',' + 0.36*S + 'L' + 0.81*S + ',' + 0.45*S)
			.style('stroke', function(d) { return outline(d.data); })
			.style('stroke-width', '.12em').style('fill', 'none');

		// assisted reproduction (Bennett 2022, figure 5): "D" in the symbol of a donor, "S" in that of a surrogate
		people.filter(function(d) { return family.artLetter(d.data); }).append('text').attr('class', 'art-letter')
			.attr('text-anchor', 'middle').attr('y', 0.14*S).attr('font-family', opts.font_family)
			.style('font-size', 0.4*S + 'px').style('font-weight', 600).style('fill', '#1f2937').style('pointer-events', 'none')
			.style('stroke', '#fff').style('stroke-width', 3).style('paint-order', 'stroke')
			.text(function(d) { return family.artLetter(d.data); });

		// several people in one symbol (Bennett 2022, figure 1): their number, "n" when it is not known
		people.filter(function(d) { return family.groupSize(d.data) !== 1; }).append('text').attr('class', 'group-count')
			.attr('text-anchor', 'middle').attr('y', 0.16*S).attr('font-family', opts.font_family)
			.style('font-size', 0.46*S + 'px').style('font-weight', 600).style('fill', '#1f2937').style('pointer-events', 'none')
			.style('stroke', '#fff').style('stroke-width', 3).style('paint-order', 'stroke')
			.text(function(d) { return family.groupSize(d.data); });

		// the copy number above the symbol (Het, Hom, CH)
		var BADGE = {copy_number: {het: 'Het', hom: 'Hom', compound_het: 'CH'}};
		people.filter(function(d) { return BADGE.copy_number[d.data.copy_number]; }).append('text').attr('class', 'badge-copy')
			.attr('text-anchor', 'start').attr('x', 3).attr('y', -0.62*S).style('fill', '#16a34a')		// beside the line to the parents, not over it
			.style('font-size', '9px').style('font-weight', 700)
			.text(function(d) { return BADGE.copy_number[d.data.copy_number]; });

		// deceased: a stroke across the symbol
		node.filter(function(d) { return d.data.status == 1; }).append('line')
			.style('stroke', 'black')
			.attr('x1', -0.6*S).attr('y1', 0.6*S).attr('x2', 0.6*S).attr('y2', -0.6*S);
	}

	// ---- The texts under the symbols ------------------------------------------------------------------
	// one line of text in the group of a person (empty and skip: not written)
	function label_text(opts, g, cls, x, y, text, skip) {
		if(skip && (text === undefined || text === null || text === '')) return null;
		return g.append('text')
			.attr('text-anchor', opts.name_below ? 'middle' : null)
			.attr('class', cls)
			.attr('x', x).attr('y', y)
			.attr('font-family', opts.font_family)
			.attr('font-size', opts.font_size)
			.attr('font-weight', opts.font_weight)
			.text(text);
	}
	// the text of a label of opts.labels for a person, undefined when there is nothing to write
	function detail_text(opts, p, label) {
		if(label === 'assigned_sex') return family.assignedAtBirth(p) || undefined;		// first, above the age (Bennett 2022)
		var v = p[label];
		if(!v && v !== 0 && label !== 'gene_tests') return undefined;		// (an age of 0, typed in the table: "< 1 an")
		if(v === 0 && label !== 'age') return undefined;
		if(label === 'yob' && p.dbirth) return undefined;		// the full date of birth is written instead
		if(label === 'yob' && typeof workedYob === 'function' && workedYob(p)) return undefined;		// worked out from the age, which is written: it may be a year off
		if(label === 'civil_name' && p.civil_name === p.display_name) return undefined;	// already the name
		if(label === 'age') {
			// "40 ans", "1 an", "8 mois" (a living child under two, from the date of birth), "< 1 an"; not an age ("2015"): as typed
			var La = (typeof lang !== 'undefined' && lang) || {}, unit = La.age_unit || 'ans', one = La.age_unit_one || 'an';
			var months = typeof ageInMonths === 'function' ? ageInMonths(p) : null;
			if(months !== null) return (months < 1 ? '< 1' : months) + ' ' + (La.age_unit_month || 'mois');
			if(typeof isBadAge === 'function' && isBadAge(v)) return String(v);
			return Number(v) === 0 ? '< 1 ' + one : (typeof isAboutAge === 'function' && isAboutAge(p) ? '~' : '') + v + ' ' + (Number(v) < 2 ? one : unit);
		}
		if(label === 'alleles') return String(v).split(';').filter(function(a) { return a !== ''; }).map(function(a) { return a + ';'; }).join('');
		if(label === 'ectopic') {
			// an ectopic pregnancy: "GEU" ("ECT" in English, Bennett), with its term
			var Le = (typeof lang !== 'undefined' && lang) || {}, weeks = pregnancyTerm(p);
			return (Le.ectopic_label || 'ECT') + (weeks ? ' ' + weeks + ' ' + (Le.stillbirth_term || 'wk') : '');
		}
		if(label === 'gene_tests') return gene_lines(opts, p).join(' ') || undefined;
		// explored, with a normal result: "bilan normal à 45 ans"; what was explored is in the clinical history
		if(label === 'normal_workup') return ptree.workup_text(p);
		if(label === 'stillbirth') {
			// Bennett: "SB 26 wk"; in French "MFIU 26 SA" (the term is written in the comment)
			var L = (typeof lang !== 'undefined' && lang) || {}, term = stillbirthTerm(p);
			return (L.stillbirth_label || 'SB') + (term ? ' ' + term + ' ' + (L.stillbirth_term || 'wk') : '');
		}
		return v;
	}

	// "bilan normal à 45 ans", "bilan cardiologique normal à 45 ans" (long: with its kind, for the clinical history and the legend)
	ptree.workup_text = function(p, long) {
		var age = parseInt(p.normal_workup_age, 10), kind = String(p.normal_workup_type || '').trim();
		var text = workupAt(age);
		return long && kind ? text + ' (' + kind + ')' : text;
	};

	// Bennett (1995, figure 1): an arrow pointing to the lower left of the symbol of each consultand (the person seen: "proband"
	// in the data, one only, whom the files and the letters are about; "consultand": seen with him or her), and the same
	// arrow with a "P" for the index case of the family (the first affected person who came: "index_case").
	// beside the symbol, above its foot: lower, the arrow crossed the name written under it
	function draw_proband_arrow(opts, ped, flattenNodes) {
		var S = opts.symbol_size;
		ped.append('svg:defs').append('svg:marker')
			.attr('id', 'triangle').attr('refX', 6).attr('refY', 6).attr('markerWidth', 20).attr('markerHeight', 20).attr('orient', 'auto')
			.append('path').attr('d', 'M 0 0 12 6 0 12 3 6').style('fill', 'black');
		var drawn = function(name) { return flattenNodes.filter(function(n) { return n.data && n.data.name === name && !n.data.hidden; })[0]; };
		var at = family.probandIndex(opts.dataset);
		(opts.dataset || []).forEach(function(p, i) {
			var seen = i === at ? 'proband-arrow' : p.consultand ? 'consultand-arrow' : '';
			var d = (seen || p.index_case) && drawn(p.name);
			if(!d) return;
			ped.append('line').attr('class', seen || 'index-arrow')
				.attr('x1', d.x - 1.1*S - 4).attr('y1', d.y + 0.48*S).attr('x2', d.x - S/2 - 7).attr('y2', d.y + 0.2*S)
				.attr('stroke-width', 1).attr('stroke', 'black').attr('marker-end', 'url(#triangle)');
			// between the line of the couple, the line down to the children and the arrow
			if(p.index_case) ped.append('text').attr('class', 'index-case-p').text('P')
				.attr('x', d.x - 1.1*S - 2).attr('y', d.y + 0.48*S - 8).attr('text-anchor', 'start')
				.attr('font-family', opts.font_family).attr('font-size', Math.round(0.3*S) + 'px').attr('font-weight', 700).style('fill', 'black');
		});
	}

	// The family must be drawable: both parents or none, present, a mother a woman and a father a man, a unique
	// IndivID each, one family. The reason in English, thrown (the table shows it above the drawing). opts.validate:
	// false skips it, a function replaces it.
	ptree.validate_pedigree = function(opts) {
		if(!opts.validate) return;
		if(typeof opts.validate === 'function') return opts.validate.call(this, opts);
		var fail = function(msg) { console.error(msg); throw new Error(msg); };
		var ds = opts.dataset, seen = {}, famids = [];
		ds.forEach(function(p) {
			var who = (p.display_name || 'unnamed') + ' (IndivID: ' + p.name + ')';
			if(p.mother || p.father) {
				if(!p.mother || !p.father) fail('Missing parent for ' + who);
				var mother = family.get(ds, p.mother), father = family.get(ds, p.father);
				if(!mother) fail('The mother (IndivID: ' + p.mother + ') of family member ' + who + ' is missing from the pedigree.');
				if(!father) fail('The father (IndivID: ' + p.father + ') of family member ' + who + ' is missing from the pedigree.');
				if(mother.ongoing === true || father.ongoing === true) fail('An ongoing pregnancy has children: ' + who + '.');		// (told by js/main_front.js)
				// two women, two men: a couple with no child of both, a child they adopted, a partner placed like them (noparents)
				if(family.sameSex(ds, p.father, p.mother)) {
					if(!p.no_children && !p.adopted_in && !p.noparents) fail('same_sex_parents:' + p.name);
				}
				else if(mother.sex !== 'F')
					fail('The mother of family member ' + who + " is not specified as female. All mothers in the pedigree must have sex specified as 'F'.");
				else if(father.sex !== 'M')
					fail('The father of family member ' + who + " is not specified as male. All fathers in the pedigree must have sex specified as 'M'.");
			}
			if(!p.name) fail(who + ' has no IndivID.');
			if(seen[p.name]) fail('IndivID for family member ' + who + ' is not unique.');
			seen[p.name] = true;
			if(p.famid && famids.indexOf(p.famid) < 0) famids.push(p.famid);
		});
		if(famids.length > 1) fail('More than one family found: ' + famids.join(', ') + '.');
	};

	// The people whose texts would reach a line of the generation below: those who have children, and those who stand over the
	// line of a sibship that is not theirs (an uncle above his nephews: "bilan normal" was written over the twins).
	// L: the layout (js/layout.js), x in its own units. {name: true}
	function above_a_line(L, dataset) {
		var out = {}, sibships = {};
		dataset.forEach(function(p) {
			if(p.hidden || p.no_children || !p.father || !p.mother || p.noparents || L.x[p.name] === undefined) return;
			out[p.father] = out[p.mother] = true;
			var key = p.father + '|' + p.mother, s = sibships[key] = sibships[key] || {gen: L.gen[p.name], from: Infinity, to: -Infinity};
			s.from = Math.min(s.from, L.x[p.name]); s.to = Math.max(s.to, L.x[p.name]);
			var f = L.x[p.father], m = L.x[p.mother], drop = (L.drop || {})[key];
			if(drop === undefined && f !== undefined && m !== undefined) drop = (f + m)/2;
			if(drop !== undefined) { s.from = Math.min(s.from, drop); s.to = Math.max(s.to, drop); }
		});
		dataset.forEach(function(p) {
			if(out[p.name] || p.hidden || p.no_children || L.x[p.name] === undefined) return;
			out[p.name] = Object.keys(sibships).some(function(k) {
				var s = sibships[k];
				return s.gen === L.gen[p.name] + 1 && L.x[p.name] > s.from - 1 && L.x[p.name] < s.to + 1;
			});
		});
		return out;
	}

	// Positions from the layered layout (js/layout.js): generations, order of each generation
	// chosen to avoid crossings (Bennett: twins side by side, the eldest on the left, the man on the left), each family
	// under its parents. depth is the generation (1 = the top one).
	ptree.layered_coords = function(opts, flattenNodes, dims) {
		var couple = (opts.compact ? Math.max(opts.couple_gap, 0.85/opts.hgap) : roomy(opts) ? 0.85 : 1.2);
		// "Trier la fratrie par ordre de naissance" off (menu Affichage): the years of birth left out of the layout,
		// the brothers and sisters in the order of the table; "Dessiner une personne deux fois" off: no copy
		var people = (opts.sort_by_birth === false ?
			opts.dataset.map(function(p) { var q = $.extend({}, p); delete q.yob; return q; }) : opts.dataset);
		var L = pedigree_layout.compute(people, {partner: 2*couple, sibling: 1.2, family: (opts.compact ? opts.family_gap : roomy(opts) ? 1.7 : 2.2),
			duplicate: opts.draw_twice !== false});
		ptree.layouts[opts.targetDiv] = L;
		var unit, offset, vy;
		if(opts.compact) {
			unit = opts.symbol_size*opts.hgap;
			offset = opts.symbol_size;
			vy = function(g) { return (g+1)*opts.symbol_size*opts.vgap; };
		} else if(roomy(opts)) {	// the tool page: the same distances whatever the window, the zoom fits the family in it
			unit = opts.symbol_size*1.65*(opts.spacing > 0 ? opts.spacing : 1);
			offset = opts.symbol_size;
			var step = (opts.row_step ? opts.row_step*opts.symbol_size :
				Math.max(3.5*opts.symbol_size, Math.min(4.4*opts.symbol_size, (dims.height - 1.5*opts.symbol_size)/L.ngen)));
			// a person with many diseases and a comment: the generations further apart, the line of the children under the text
			if(!opts.row_step) {
				var lh = parseFloat(text_px(opts.font_size))*1.1 + 2, most = 0;
				var above = above_a_line(L, opts.dataset);
				opts.dataset.forEach(function(p) { if(!p.hidden && !p.no_children && above[p.name]) most = Math.max(most, lines_under(opts, p).length); });
				step = Math.max(step, Math.min(7*opts.symbol_size, (opts.symbol_size*0.5 + 8 + most*lh)/sibship_at(opts)));
			}
			vy = function(g) { return (g+1)*step; };
			// two long texts side by side: the symbols further apart, unless the user has drawn them closer ("Espacement")
			if(opts.name_below && !(opts.spacing < 1)) {
				var rows_of = {};
				opts.dataset.forEach(function(p) {
					if(p.hidden || p.no_children || L.x[p.name] === undefined) return;
					(rows_of[L.gen[p.name]] = rows_of[L.gen[p.name]] || []).push({x: L.x[p.name]*unit, lines: lines_under(opts, p, true)});
				});
				unit *= wider_for_texts(opts, rows_of);
			}
		} else {	// the screen: as wide as the drawing area allows, within readable limits
			unit = Math.min(Math.max(dims.width/Math.max(L.span, 1), opts.symbol_size), opts.symbol_size*3);
			unit *= (opts.spacing > 0 ? opts.spacing : 1);		// "Espacement" (menu Affichage): wider or tighter
			offset = Math.max((dims.width - L.span*unit)/2, opts.symbol_size);	// the symbol furthest left not cut
			vy = function(g) { return (g+1)/L.ngen*dims.height; };
		}
		var byName = {};
		flattenNodes.forEach(function(d) {
			if(!d.data.hidden && L.x[d.data.name] !== undefined) {
				d.x = offset + L.x[d.data.name]*unit;
				d.y = vy(L.gen[d.data.name]);
				d.depth = L.gen[d.data.name]+1;
				byName[d.data.name] = d;
			}
		});
		flattenNodes.forEach(function(d) {	// a couple's hidden node: between the partners
			if(d.data.hidden && d.data.father && d.data.mother) {
				var f = byName[d.data.father.name], m = byName[d.data.mother.name];
				var drop = L.drop[d.data.father.name + '|' + d.data.mother.name];
				if(f && m) {
					d.x = (drop !== undefined ? offset + drop*unit : (f.x + m.x)/2); d.y = f.y; d.depth = f.depth;
					d.drop_t = (Math.abs(m.x - f.x) > 0.01 ? (d.x - f.x) / (m.x - f.x) : 0.5);	// where the line to the children leaves, between the partners
				}
			}
		});
		// people moved by hand (Position "dx,dy", in symbol sizes): from their place in the
		// layout; the line to a couple's children keeps its place between the partners
		var S = opts.symbol_size, moved = false;
		Object.keys(byName).forEach(function(n) {
			var o = ptree.position(byName[n].data);
			if(!o) return;
			byName[n].x += o.dx*S;
			byName[n].y += o.dy*S;
			moved = true;
		});
		if(moved) flattenNodes.forEach(function(d) {
			if(!(d.data.hidden && d.data.father && d.data.mother)) return;
			var f = byName[d.data.father.name], m = byName[d.data.mother.name];
			if(f && m) { d.x = f.x + (m.x - f.x)*d.drop_t; d.y = (f.y + m.y)/2; }
		});
		// people drawn twice (Bennett): the copy's place, in its sibship
		var ghosts = {};
		Object.keys(L.ghosts || {}).forEach(function(name) {
			var g = L.ghosts[name];
			if(byName[name] && g && g.x !== undefined) ghosts[name] = {x: offset + g.x*unit, y: vy(g.gen)};
		});
		ptree.ghosts[opts.targetDiv] = ghosts;
		// the generations (numbers in roman numerals on the left, menu Affichage): their height, the left of the drawing
		var rows = {}, left = Infinity;
		Object.keys(byName).forEach(function(n) {
			var d = byName[n];
			if(d.data.no_children) return;
			if(!(L.gen[n] in rows)) rows[L.gen[n]] = vy(L.gen[n]);
			if(d.x < left) left = d.x;
		});
		Object.keys(ghosts).forEach(function(n) { if(ghosts[n].x < left) left = ghosts[n].x; });
		ptree.generation_rows[opts.targetDiv] = {y: rows, left: left};
	};
	ptree.ghosts = {};
	ptree.generation_rows = {};

	// The texts under a symbol (age, year of birth, diseases, comment) in one block that can be moved with the
	// mouse when they cover a line or another person. Its place:
	// "Labels" of the person, "dx,dy" in symbol sizes from where it is drawn, kept in the table and the file as the
	// Position of a person; one step of Undo. A double-click on the block puts it back.
	ptree.label_offset = function(p) {
		var m = p && typeof p.Labels === 'string' && p.Labels.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
		if(!m) return null;
		var dx = parseFloat(m[1]), dy = parseFloat(m[2]);
		return (dx || dy) ? {dx: dx, dy: dy} : null;
	};
	function draw_label_blocks(opts, node) {
		var S = opts.symbol_size;
		node.filter(function(d) { return !d.data.hidden && !d.data.no_children; }).each(function(d) {
			var g = d3.select(this), texts = g.selectAll('.indi_details');
			if(texts.empty()) return;
			var block = g.append('g').attr('class', 'gt-labels');
			texts.each(function() { block.node().appendChild(this); });
			var o = ptree.label_offset(d.data) || {dx: 0, dy: 0};
			block.attr('transform', (o.dx || o.dy) ? 'translate(' + o.dx*S + ',' + o.dy*S + ')' : null);
			if(!opts.edit || opts.preview || opts.measure_only) return;
			// texts moved over another person: in front of him/her, so that the mouse can take them again
			if(o.dx || o.dy) this.parentNode.appendChild(this);
			block.style('cursor', 'move').attr('data-person', d.data.name);
			// the whole block takes the mouse, also between its lines (nothing is drawn)
			var box = block.node().getBBox();
			if(box.width) block.insert('path', ':first-child').attr('class', 'gt-label-hit')		// (not a rect: the one of the person selected, js/nodes.js)
				.attr('d', 'M' + box.x + ',' + box.y + 'h' + box.width + 'v' + box.height + 'h' + -box.width + 'z')
				.style('fill', 'none').style('pointer-events', 'all');
			var at = {x: o.dx*S, y: o.dy*S}, from = null, moved = false;
			var save = function(dx, dy) {
				var dataset = ptree.copy_dataset(gtHistory.current(opts));
				var p = family.get(dataset, d.data.name);
				if(!p) return;
				var r = function(v) { return Math.round(v*100)/100; };
				if(Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) delete p.Labels;
				else p.Labels = r(dx) + ',' + r(dy);
				opts.dataset = dataset;
				if(window.gtZoom) gtZoom.userMoved = true;		// placed by hand: the family is not fitted again, which would move it
				ptree.rebuild(opts);
			};
			block.call(d3.drag()
				.clickDistance(4)		// a hand that shakes: still a click, as on a person (add_move)
				.on('start', function() { moved = false; from = {x: at.x, y: at.y}; })
				.on('drag', function() {
					at.x += d3.event.dx; at.y += d3.event.dy;
					if(!moved && Math.hypot(at.x - from.x, at.y - from.y) < 4) return;
					moved = true;
					block.attr('transform', 'translate(' + at.x + ',' + at.y + ')');
				})
				.on('end', function() { if(moved) save(at.x/S, at.y/S); else at = from; }));
			block.on('dblclick', function() {
				d3.event.stopPropagation();
				d3.event.preventDefault();
				if(ptree.label_offset(d.data)) save(0, 0);
			});
		});
	}

	// a couple marked consanguineous in the editor of a person ("consanguineous": the name of the partner, or a list),
	// or in a pedigree-mcp file (a child of the couple marked "consanguineous")
	function marked_consanguineous(ds, a, b) {
		var has = function(p, other) {
			var v = p && p.consanguineous;
			return v !== undefined && v !== null && v !== false && v !== true && [].concat(v).map(String).indexOf(String(other)) >= 0;
		};
		var A = family.get(ds, a), B = family.get(ds, b);
		if(has(A, b) || has(B, a)) return true;
		return (ds || []).some(function(c) {
			return c.consanguineous === true && ((c.father === a && c.mother === b) || (c.father === b && c.mother === a));
		});
	}

	// Bennett: the generations numbered in roman numerals, on the left of the drawing (menu Affichage, "Numéros de
	// génération"); exported with the drawing
	function roman(n) {
		var out = '', table = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
		table.forEach(function(t) { while(n >= t[0]) { out += t[1]; n -= t[0]; } });
		return out;
	}
	ptree.roman = roman;
	function draw_generation_numbers(opts, ped) {
		var r = ptree.generation_rows[opts.targetDiv];
		if(!opts.generation_numbers || !r || !isFinite(r.left)) return;
		var gens = Object.keys(r.y).map(Number).sort(function(a, b) { return a - b; });
		var x = r.left - 2.4*opts.symbol_size;
		gens.forEach(function(g, i) {
			ped.append('text').attr('class', 'gen-number')
				.attr('x', x).attr('y', r.y[g]).attr('dy', '0.35em').attr('text-anchor', 'end')
				.attr('font-family', opts.font_family).attr('font-weight', 700)
				.attr('font-size', Math.round(opts.symbol_size*0.6) + 'px')
				.text(roman(i + 1));
		});
	}

	// The legend of the diseases on the drawing (menu Affichage, "Légende sur le dessin"): the colour and the name of
	// each disease someone of the family has. It stays where it is put on the screen (dragged with the mouse, the place
	// kept in the browser), outside the zoom of the drawing; the picture and the SVG file have it under the family.
	ptree.legend_entries = function(opts) {
		var names = (typeof dicoD === 'function' ? dicoD() : {}), fills = ptree.fills(opts);
		return (opts.diseases || []).filter(function(dis) {
			return (opts.dataset || []).some(function(p) { return !p.no_children && has_disease(dis.type, p); });
		}).map(function(dis) {
			var n = names[String(dis.type).toLowerCase()] || String(dis.type).replace(/_/g, ' ');
			return {type: dis.type, label: n.charAt(0).toUpperCase() + n.slice(1), fill: fill_of(fills[dis.type])};
		}).concat((opts.dataset || []).some(function(p) { return p.index_case && !p.hidden; }) ? [{type: 'index_case', label: (typeof lang !== 'undefined' && lang && lang.legend_index_case) || 'Cas index', letter: 'P'}] : [])
			.concat(carried_genes(opts).map(function(gene, i, all) {
				var La = (typeof lang !== 'undefined' && lang) || {}, name = La.ed_carrier || 'Conducteur/trice';
				return {type: 'carrier', mark: 'hatch', gene: gene, fill: 'url(#' + hatch_ids(opts, all)[gene] + ')', label: gene ? (La.legend_carrier || '{carrier} : {gene}').replace('{carrier}', name).replace('{gene}', function() { return gene; }) : name};
			}))
			.concat(presymptomatic_entry(opts))
			.concat(['AFAB', 'AMAB'].filter(function(k) { return (opts.dataset || []).some(function(p) { return !p.hidden && !p.no_children && family.assignedAtBirth(p) === k; }); }).map(function(k) {
				return {type: k, letter: k, label: (typeof lang !== 'undefined' && lang && lang['legend_' + k]) || k};
			}))
			.concat(['D', 'S'].filter(function(k) { return (opts.dataset || []).some(function(p) { return !p.hidden && !p.no_children && family.artLetter(p) === k; }); }).map(function(k) {
				return {type: 'art_' + k, letter: k, label: (typeof lang !== 'undefined' && lang && lang['legend_art_' + k]) || k};
			}))
			.concat(variant_entries(opts));
	};
	// The genes whose variant a carrier has: the positive tests; [''] when the gene is not entered; [] for someone else
	ptree.carried = function(p) {
		if(!p || !p.carrier || p.hidden || p.no_children) return [];
		var genes = gtTests.list(p).filter(function(x) { return x.result === 'P'; }).map(function(x) { return x.gene; });
		return genes.length ? genes : [''];
	};
	function carried_genes(opts) {
		var out = [];
		(opts.dataset || []).forEach(function(p) { ptree.carried(p).forEach(function(g) { if(out.indexOf(g) < 0) out.push(g); }); });
		return out;
	}
	// One hatching for each gene, drawn in the family itself (the picture and the print keep it). `like`: the pattern of a disease
	// ("Motifs") it could be taken for, then not used while another one is free. No vertical lines: that is a positive test, no disease
	var HATCHES = [
		{like: 'lightstripe', turn: 45, lines: [2.5]},
		{like: 'horizontal-stripe-2', turn: 0, lines: [2.5]},
		{like: 'diagonal-stripe-1', turn: -45, lines: [2.5]},
		{like: 'crosshatch', turn: 45, lines: [3], step: 6, cross: true},
		{like: 'horizontal-stripe-2', turn: 0, lines: [1.5, 3.5], step: 9},
		{like: 'diagonal-stripe-1', turn: -45, lines: [1.5, 3.5], step: 9}
	];
	function hatch_ids(opts, genes) {
		var used = [], fills = ptree.fills(opts), ids = {}, prefix = 'gt-hatch-' + (opts.targetDiv || 'svg').replace(/[^\w-]/g, '-') + '-';
		Object.keys(fills).forEach(function(type) {
			if((opts.dataset || []).some(function(p) { return !p.no_children && has_disease(type, p); })) used.push(String(fill_of(fills[type])).replace(/^url\(#|\)$/g, ''));
		});
		var free = HATCHES.map(function(h, i) { return i; }), clear = free.filter(function(i) { return used.indexOf(HATCHES[i].like) < 0; });
		var order = clear.concat(free.filter(function(i) { return clear.indexOf(i) < 0; }));
		genes.forEach(function(g, n) { ids[g] = prefix + order[n % order.length]; });
		return ids;
	}
	// -> {gene: 'url(#…)'}
	function draw_hatches(opts, parent) {
		var genes = carried_genes(opts), ids = hatch_ids(opts, genes), out = {}, done = {};
		if(!genes.length) return out;
		var defs = parent.insert('svg:defs', ':first-child');
		genes.forEach(function(g) {
			var id = ids[g], h = HATCHES[+id.replace(/^.*-/, '')], step = h.step || 5;
			out[g] = 'url(#' + id + ')';
			if(done[id]) return;
			done[id] = true;
			var pat = defs.append('svg:pattern').attr('id', id).attr('width', step).attr('height', step).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(' + h.turn + ')');
			pat.append('rect').attr('width', step).attr('height', step).style('fill', '#fff');
			h.lines.forEach(function(y) {
				pat.append('line').attr('x2', step).attr('y1', y).attr('y2', y).style('stroke', '#1f2937').style('stroke-width', 1.2);
				if(h.cross) pat.append('line').attr('y2', step).attr('x1', y).attr('x2', y).style('stroke', '#1f2937').style('stroke-width', 1.2);
			});
		});
		return out;
	}
	// Which variant "BRCA1+" and "BRCA1\u2212" are about, last in the legend: "Variation BRCA1", "Variation PALB2 (VUS)", "Variation CFTR (2)",
	// then, smaller, the variant as the laboratory wrote it, the protein on its own line
	function variant_entries(opts) {
		var La = (typeof lang !== 'undefined' && lang) || {};
		return gtTests.legendVariants(opts.dataset).map(function(v) {
			var name = (La.legend_variant || 'Variation {gene}').replace('{gene}', function() { return v.symbol; });
			return {type: 'variant', mark: 'none', gene: v.symbol, label: name + (v.n ? ' (' + v.n + ')' + (v.vus ? ', VUS' : '') : v.vus ? ' (VUS)' : ''), more: variant_lines(gtTests.plainVariant(v.variant))};
		});
	}
	// lines of 36 characters at most, a longer word cut (a long insertion): a legend that covers little of the drawing
	function variant_lines(text) {
		var out = [], max = 36;
		String(text).trim().split(/\s+/).forEach(function(word) {
			var last = out.length - 1;
			if(last >= 0 && !/^\(?p\./.test(word) && (out[last] + ' ' + word).length <= max) { out[last] += ' ' + word; return; }
			for(; word.length > max; word = word.slice(max)) out.push(word.slice(0, max));
			out.push(word);
		});
		return out;
	}
	// the vertical line in the legend, with the genes it stands for (Bennett: "document condition(s) in legend")
	function presymptomatic_entry(opts) {
		var genes = [];
		(opts.dataset || []).forEach(function(p) { ptree.presymptomatic(opts, p).forEach(function(g) { if(genes.indexOf(g) < 0) genes.push(g); }); });
		if(!genes.length) return [];
		var text = (typeof lang !== 'undefined' && lang && lang.legend_presymptomatic) || 'Test positif, pas de maladie : {genes}';
		return [{type: 'presymptomatic', mark: 'line', label: text.replace('{genes}', function() { return genes.slice(0, 5).join(', ') + (genes.length > 5 ? '…' : ''); })}];
	}
	var LEGEND_POS = 'genetree_legend_pos';
	ptree.legend_position = function() {
		try { var p = JSON.parse(localStorage.getItem(LEGEND_POS) || 'null'); if(p && isFinite(p.x) && isFinite(p.y)) return p; } catch(e) {}
		return null;
	};
	// the legend drawn in an SVG group (lines of 18 px: the colour, the name; smaller lines under a variant); its size
	ptree.draw_legend_box = function(g, entries, font_family) {
		var line = 18, small = 14, w = 0, y = 24;
		// a pattern needs more room than a colour to be told from another
		var wide = entries.some(function(e) { return /^url\(/.test(e.fill); }) ? 26 : 12;
		var swatch = wide;
		if(entries.some(function(e) { return e.letter && e.letter.length > 1; })) wide = 36;		// "AFAB"
		var title = (typeof lang !== 'undefined' && lang && lang.legend_title) || 'Légende';
		g.append('text').attr('class', 'gt-legend-title').attr('x', 8).attr('y', 16)
			.attr('font-family', font_family).attr('font-size', '12px').attr('font-weight', 700).text(title);
		entries.forEach(function(e) {
			var x = (e.mark === 'none' ? 8 : 14 + wide);
			if(e.mark === 'none') ;		// a variant: no colour nor mark
			else if(e.letter) g.append('text').attr('class', 'gt-legend-letter').attr('x', 8 + wide/2).attr('y', y + 12).attr('text-anchor', 'middle').attr('font-family', font_family).attr('font-size', '12px').attr('font-weight', 700).text(e.letter);
			else if(e.mark === 'hatch') g.append('rect').attr('class', 'gt-legend-mark').attr('data-type', e.type).attr('data-gene', e.gene).attr('x', 8).attr('y', y + 2).attr('width', swatch).attr('height', swatch > 12 ? 15 : 12).attr('rx', 2)
				.style('fill', e.fill).style('stroke', '#555').style('stroke-width', 0.7);
			else if(e.mark) {
				var m = g.append('g').attr('class', 'gt-legend-mark').attr('data-type', e.type).attr('transform', 'translate(' + (8 + wide/2) + ',' + (y + 8) + ')');
				m.append('circle').attr('r', 6).style('fill', '#fff').style('stroke', '#555');
				m.append('line').attr('y1', -6).attr('y2', 6).style('stroke', '#1f2937').style('stroke-width', 1.5);
			}
			else g.append('rect').attr('class', 'gt-legend-colour').attr('data-type', e.type).attr('x', 8).attr('y', y + 2).attr('width', swatch).attr('height', swatch > 12 ? 15 : 12).attr('rx', 2)
				.style('fill', e.fill).style('stroke', '#555').style('stroke-width', 0.7);
			g.append('text').attr('x', x).attr('y', y + 12).attr('font-family', font_family).attr('font-size', '12px').text(e.label);
			w = Math.max(w, e.label.length*6.6 + 8 + x);
			y += line;
			(e.more || []).forEach(function(t) {
				g.append('text').attr('class', 'gt-legend-variant').attr('x', x).attr('y', y + 8).attr('font-family', font_family).attr('font-size', '11px').style('fill', '#333').text(t);
				w = Math.max(w, t.length*6.1 + t.replace(/[^A-Z]/g, '').length*2 + 8 + x);
				y += small;
			});
		});
		var width = Math.max(w, title.length*7 + 16), height = y + 4;
		g.insert('rect', ':first-child').attr('class', 'gt-legend-frame').attr('width', width).attr('height', height)
			.attr('rx', 5).style('fill', '#fff').style('fill-opacity', 0.92).style('stroke', '#bbb');
		return {width: width, height: height};
	};
	function draw_screen_legend(opts, svg) {
		if(!opts.show_legend || opts.measure_only || opts.preview) return;
		var entries = ptree.legend_entries(opts);
		if(!entries.length) return;
		var pos = ptree.legend_position() || {x: 12, y: 12};
		var g = svg.append('g').attr('class', 'gt-legend').style('cursor', 'move');
		var size = ptree.draw_legend_box(g, entries, opts.font_family);
		// a click on a colour changes it (js/disease-colour.js)
		if(window.gtColours && opts.node_menu) {
			g.selectAll('.gt-legend-colour').style('cursor', 'pointer').attr('tabindex', 0).attr('role', 'button')
				.attr('aria-label', function() { return ((window.lang && lang.colour_of) || '') + ' ' + this.getAttribute('data-type').replace(/_/g, ' '); })
				.on('click', function() { d3.event.stopPropagation(); gtColours.open(this.getAttribute('data-type'), this); })
				.on('keydown', function() {
					if(d3.event.key !== 'Enter' && d3.event.key !== ' ') return;
					d3.event.preventDefault(); d3.event.stopPropagation();
					gtColours.open(this.getAttribute('data-type'), this);
				})
				.append('title').text((window.lang && lang.colour_change) || '');
		}
		var W = +svg.attr('width') || 600, H = +svg.attr('height') || 400;
		var clamp = function(p) { return {x: Math.max(0, Math.min(W - size.width, p.x)), y: Math.max(0, Math.min(H - size.height, p.y))}; };
		pos = clamp(pos);
		g.attr('transform', 'translate(' + pos.x + ',' + pos.y + ')');
		// moved with the mouse, not the drawing under it; the place kept for the next drawings
		g.call(d3.drag()
			.on('start', function() { d3.event.sourceEvent.stopPropagation(); })
			.on('drag', function() {
				pos = clamp({x: pos.x + d3.event.dx, y: pos.y + d3.event.dy});
				g.attr('transform', 'translate(' + pos.x + ',' + pos.y + ')');
			})
			.on('end', function() {
				try { localStorage.setItem(LEGEND_POS, JSON.stringify({x: Math.round(pos.x), y: Math.round(pos.y)})); } catch(e) {}
			}));
		g.on('mousedown.zoom', function() { d3.event.stopPropagation(); });
	}

	// A person moved by hand: Position "dx,dy" (in symbol sizes, from his/her place in the layout), as in the table
	// and the file (_positions in a pedigree-mcp file). null when not moved.
	ptree.position = function(p) {
		var m = p && typeof p.Position === 'string' && p.Position.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
		if(!m) return null;
		var dx = parseFloat(m[1]), dy = parseFloat(m[2]);
		return (dx || dy) ? {dx: dx, dy: dy} : null;
	};
	ptree.setPosition = function(p, dx, dy) {
		var r = function(v) { return Math.round(v*100)/100; };
		dx = r(dx); dy = r(dy);
		if(Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) delete p.Position;
		else p.Position = dx + ',' + dy;
	};
	ptree.hasPositions = function(dataset) { return (dataset || []).some(function(p) { return !!ptree.position(p); }); };

	// Moving people on the drawing (GeneTree's layout only): a person dragged, with the people selected with him/her
	// (Ctrl+click), the lines following; at the end, their Position, one step of Undo. A click without moving stays
	// a click (floating menu).
	function add_move(opts, ped, node, flattenNodes) {
		var S = opts.symbol_size, start = null;
		var couples = flattenNodes.filter(function(d) { return d.data.hidden && d.data.father && d.data.mother; });
		var byName = {};
		flattenNodes.forEach(function(d) { if(!d.data.hidden) byName[d.data.name] = d; });
		var gOf = function(name) { return node.filter(function(d) { return !d.data.hidden && d.data.name === name; }); };
		var redrawLines = function() {
			couples.forEach(function(c) {
				var f = byName[c.data.father.name], m = byName[c.data.mother.name];
				if(f && m && c.drop_t !== undefined) { c.x = f.x + (m.x - f.x)*c.drop_t; c.y = (f.y + m.y)/2; }
			});
			ped.selectAll('path.partner, path.link').remove();
			draw_lines(opts, ped, flattenNodes);
		};
		node.filter(function(d) { return !d.data.hidden && !d.data.no_children; }).call(d3.drag()
			.filter(function() { return !d3.event.button && !d3.event.ctrlKey && !d3.event.metaKey && !(typeof NodeMenu !== 'undefined' && NodeMenu.isLinking && NodeMenu.isLinking()); })
			.clickDistance(4)
			.on('start', function(d) {
				var sel = ptree.selected_names ? ptree.selected_names(opts) : [];
				var names = (sel.indexOf(d.data.name) >= 0 ? sel : [d.data.name]).filter(function(n) { return byName[n]; });
				start = {names: names, from: names.map(function(n) { return {x: byName[n].x, y: byName[n].y}; }), dx: 0, dy: 0};
			})
			.on('drag', function() {
				if(!start) return;
				start.dx += d3.event.dx; start.dy += d3.event.dy;
				if(!start.moving && Math.hypot(start.dx, start.dy) < 4) return;
				if(!start.moving) { start.moving = true; if(typeof NodeMenu !== 'undefined' && NodeMenu.close) NodeMenu.close(); }
				start.names.forEach(function(n, i) {
					var d = byName[n];
					d.x = start.from[i].x + start.dx; d.y = start.from[i].y + start.dy;
					gOf(n).attr('transform', 'translate(' + d.x + ',' + d.y + ')');
				});
				redrawLines();
			})
			.on('end', function() {
				var s = start;
				start = null;
				if(!s || !s.moving) return;
				// as the other edits of the drawing: on a copy of the family as it is in the history
				var dataset = ptree.copy_dataset(gtHistory.current(opts));
				s.names.forEach(function(n) {
					var p = family.get(dataset, n), o = ptree.position(p) || {dx: 0, dy: 0};
					if(p) ptree.setPosition(p, o.dx + s.dx/S, o.dy + s.dy/S);
				});
				opts.dataset = dataset;
				if(window.gtZoom) gtZoom.userMoved = true;		// placed by hand: the family is not fitted again, which would move it
				ptree.rebuild(opts);
				$(document).trigger('fhChange', [opts]);
			}));
	}

	// The nodes of the drawing: {data: the person, x, y, depth} for each person, and for each
	// couple with children {data: {name, hidden: true, father, mother}} (the parents given to a partner,
	// noparents, are not a couple of the family)
	function flat_nodes(dataset) {
		var byName = {}, out = [], seen = {};
		dataset.forEach(function(p) { byName[p.name] = p; out.push({data: p, x: undefined, y: undefined, depth: undefined}); });
		dataset.forEach(function(p) {
			if(p.noparents || !p.father || !p.mother || !byName[p.father] || !byName[p.mother]) return;
			var k = p.father + '|' + p.mother;
			if(seen[k]) return;
			seen[k] = true;
			out.push({data: {name: 'couple_' + p.father + '_' + p.mother, hidden: true, father: byName[p.father], mother: byName[p.mother]},
				x: undefined, y: undefined, depth: undefined});
		});
		return out;
	}

	// The lines of the drawing from js/relationship-geometry.js .
	function draw_lines(opts, ped, flattenNodes) {
		var G = (typeof pedigree_geometry !== 'undefined' ? pedigree_geometry : null);
		if(!G) { console.error('js/relationship-geometry.js not loaded: no lines drawn'); return; }
		var S = opts.symbol_size, ghosts = ptree.ghosts[opts.targetDiv] || {};
		var byName = {}, couple = {};
		flattenNodes.forEach(function(d) {
			if(!d.data) return;
			if(d.data.hidden && d.data.father && d.data.mother) {	// the node of a couple: where its line to the children leaves
				couple[d.data.father.name + '|' + d.data.mother.name] = d;
				return;
			}
			if(!d.data.hidden) byName[d.data.name] = d;
		});
		// the people, with where the line to the children leaves each couple (drops)
		var nodes = Object.keys(byName).map(function(n) {
			var d = byName[n], g = ghosts[n];
			return {id: n, x: d.x, y: d.y, ghost: g ? {x: g.x, y: g.y} : undefined};
		});
		var nodeOf = {};
		nodes.forEach(function(n) { nodeOf[n.id] = n; });
		Object.keys(couple).forEach(function(k) {
			var f = nodeOf[k.split('|')[0]], m = nodeOf[k.split('|')[1]], c = couple[k];
			if(!f || !m || Math.abs(m.x - f.x) < 0.01) return;
			f.drops = f.drops || {};
			f.drops[m.id] = (c.x - f.x) / (m.x - f.x);
		});
		// a partner placed with the parents of their partner (noparents) has no parents of their own
		var individuals = opts.dataset.filter(function(p) { return byName[p.name]; }).map(function(p) {
			var c = $.extend({}, p);
			if(p.noparents) { delete c.father; delete c.mother; }
			return c;
		});
		var fams = G.relationshipGeometry(nodes, {individuals: individuals}, {
			symbolSize: S,
			levelStep: S*0.35,
			// half way between the generations (lower with the names under the symbols, Format A4)
			railY: function(f) { return f.midY + (f.kidY - f.midY) * sibship_at(opts); },
			apart: function(a, b) { return byName[a].depth !== byName[b].depth; },
			// partners related, or of two generations (a double line)
			consanguineous: function(a, b) {
				if(byName[a].depth !== byName[b].depth) return true;
				return family.consanguineous(opts.dataset, a, b) || marked_consanguineous(opts.dataset, a, b);
			}
		});
		var ink = (roomy(opts) ? '#334155' : '#000'), thick = (roomy(opts) ? 1.8 : 1);
		var M = function(x, y) { return 'M' + x + ',' + y; }, L = function(x, y) { return 'L' + x + ',' + y; };
		var segPath = function(s) { return M(s.x1, s.y1) + L(s.x2, s.y2); };
		fams.forEach(function(f) {
			var fa = byName[f.partners[0].id], mo = byName[f.partners[1].id];
			var seg = {};
			f.segments.forEach(function(s) { seg[s.key] = s; });
			// the couple: its line (over the symbols between the partners), doubled when related, Bennett's two strokes when divorced
			// a donor or a surrogate and the other parent (Bennett 2022, figure 5): not a couple, so no line between them; one line
			// of descent from each, which meet above the children. Someone standing between the two: the usual line, over the symbols
			var meet = family.artLetter(fa.data) || family.artLetter(mo.data), at_ = null;
			if(meet && f.kids.length && !f.apart && !f.noChild && !(f.overSpans || []).length) at_ = f.midY + 0.5*(f.railY - f.midY);
			var d = at_ === null ? f.segments.filter(function(s) { return s.kind === 'partner' || s.kind === 'partner2'; }).map(segPath).join('') :
				f.partners.map(function(p) { return M(p.x + (p.x < f.midX ? 1 : -1)*0.45*S, p.y) + L(f.midX, at_); }).join('');
			if(f.divorced && at_ === null) {
				var mx = (f.partners[0].x + f.partners[1].x) / 2, my = f.midY - ((f.overSpans || {}).lift || 0);
				(f.overSpans || []).forEach(function(sp) { if(mx > sp.lo && mx < sp.hi) my = sp.y; });
				d += M(mx+4, my-6) + L(mx-8, my+6) + M(mx+8, my-6) + L(mx-4, my+6);
			}
			ped.insert("path", "g").datum({mother: mo, father: fa})
				.attr("class", at_ === null ? "partner" : "partner donor").attr("fill", "none").attr("stroke", ink).attr("stroke-width", thick).attr("shape-rendering", "auto").attr("d", d);
			if(!f.kids.length) return;
			var source = couple[f.partners[0].id + '|' + f.partners[1].id] || {x: f.midX, y: f.midY, data: {father: fa.data, mother: mo.data}};
			var down = (f.straight ? '' : M(f.midX, at_ === null ? f.startY : at_) + 'V' + f.railY);
			var twinDone = {};
			// twins whose zygosity is not known: "?" between their two lines
			(f.unknownTwins || []).forEach(function(q) {
				ped.insert('text', 'g').datum({twins: q.ids}).attr('class', 'twin-unknown').attr('x', q.x).attr('y', q.y).attr('dy', '.35em').attr('text-anchor', 'middle')
					.attr('font-family', opts.font_family).attr('font-size', 0.42*S + 'px').attr('font-weight', 700).attr('fill', ink).text('?');
			});
			f.kids.forEach(function(k) {
				var t = byName[k.id], path, dashed = false;
				if(!t) return;
				var g = null;
				f.twinGroups.forEach(function(ks, key) { if(ks.some(function(x) { return x.id === k.id; })) g = key; });
				if(g) {
					// twins: a V from one point of the rail (Bennett), a bar between identical twins
					var obl = seg[g + '-obl-' + k.id], bar = seg[g + '-bar'];
					path = down + 'H' + obl.x1 + L(obl.x2, obl.y2) + (bar && !twinDone[g] ? segPath(bar) : '');
					twinDone[g] = true;
				} else if(f.noChild && f.noChild.id === k.id) {
					if(family.sameSex(opts.dataset, f.partners[0].id, f.partners[1].id)) return;		// (the row only ties them)
					// no children: a short line from the couple, a bar as wide as a symbol
					var nc = f.noChild;
					path = M(f.midX, f.startY) + 'V' + nc.y1 + 'H' + nc.x + 'V' + nc.ybar + segPath(seg['ncbar-' + k.id]) + (seg['ncbar2-' + k.id] ? segPath(seg['ncbar2-' + k.id]) : '');
					// the reason, under the bar (vasectomy, azoospermia): the comment of the row, hidden with the comments
					var why = opts.show_comments !== false && t.data.comment ? comment_lines(String(t.data.comment), 16, 3) : [], size = parseFloat(opts.font_size) || 0.75;
					if(why.length) {
						var label = ped.insert('text', 'g').datum({reason_of: k.id}).attr('class', 'nochild-reason').attr('text-anchor', 'middle').attr('font-family', opts.font_family)
							.attr('font-size', opts.font_size).attr('font-weight', opts.font_weight);
						why.forEach(function(l, i) { label.append('tspan').attr('x', nc.x).attr('y', nc.bottom).attr('dy', (1.2 + 1.1*i) + 'em').text(l); });
					}
				} else {
					var c = seg[k.id];
					if(!c) return;
					dashed = !!c.dashed;
					path = (f.straight ? (at_ === null ? segPath(c) : M(f.midX, at_) + L(c.x2, c.y2)) : down + 'H' + c.x1 + 'V' + c.y2);
				}
				ped.insert("path", "g").datum({source: source, target: t})
					.attr("class", "link").attr("fill", "none").attr("stroke", ink).attr("stroke-width", thick)
					.attr("stroke-dasharray", dashed ? "5,5" : null)
					.attr("shape-rendering", g ? "geometricPrecision" : "auto")
					.attr("d", path);
			});
		});
	}

	// Bennett: a person drawn twice. The copy (symbol and name, no buttons) stands in the sibship, the
	// line from the parents ends on it, and a dashed line joins the two.
	function draw_ghosts(opts, ped, node) {
		var ghosts = ptree.ghosts[opts.targetDiv] || {}, s = opts.symbol_size;
		node.each(function(d) {
			var g = ghosts[d.data.name];
			if(!g) return;
			var copy = this.cloneNode(true);
			$(copy).find('.indi_rect, text.indi_details').remove();
			$(copy).find('text').filter(function() { return !$(this).hasClass('ped_label'); }).remove();
			$(copy).find('[id]').removeAttr('id');
			copy.setAttribute('transform', 'translate(' + g.x + ',' + g.y + ')');
			copy.setAttribute('class', 'ghost');
			copy.setAttribute('data-ghost-of', d.data.name);
			copy.style.pointerEvents = 'none';
			// data for the code that walks the drawing (bounds of the zoom...): a hidden node, not a person
			var datum = {x: g.x, y: g.y, depth: d.depth, data: {name: d.data.name + '_copy', hidden: true, ghost_of: d.data.name}};
			copy.__data__ = datum;
			copy.querySelectorAll('*').forEach(function(el) { el.__data__ = datum; });
			this.parentNode.appendChild(copy);
			var up = Math.min(d.y, g.y) - s*1.4;
			ped.insert("path", "g")
				.attr("class", "ghost_link")
				.attr("data-ghost-of", d.data.name)
				.attr("fill", "none")
				.attr("stroke", "#000")
				.attr("stroke-dasharray", "4,3")
				.attr("d", "M" + d.x + "," + (d.y - s/2) + "C" + d.x + "," + up + " " + g.x + "," + up + " " + g.x + "," + (g.y - s/2));
		});
	}

	// where the line of a sibship stands between the parents and the children: half way on the screen;
	// lower with the names under the symbols (Format A4), to pass under the labels of the parents with
	// generations closer together (Bennett: the sibship line nearer the children)
	function sibship_at(opts) { return opts.name_below ? 0.65 : 0.5; }
	ptree.sibship_at = sibship_at;

	ptree.layouts = {};

	// the size of the drawing area: the window in full screen
	function svg_size(opts) {
		var full = gtToolbar.isFullscreen();
		return {width: full ? window.innerWidth : opts.width, height: full ? window.innerHeight : opts.height};
	}

	// The generation of a person counted from the top through the mothers, as the family was first laid out on the
	// screen: 1 for a person without a mother, 2 for a founder (top_level) and the children of a person of rank 1...
	// (the parents given to a partner married in count too).
	function mother_rank(ds, name) {
		var p = family.get(ds, name), rank = 1;
		while(p && ('mother' in p || p.top_level)) {
			p = family.get(ds, p.mother);
			rank++;
		}
		return rank;
	}
	// the children of a person, without the partners married in (noparents)
	function children_of(ds, p) {
		return ds.filter(function(c) { return !('noparents' in c) && (c.mother === p.name || c.father === p.name); });
	}
	// the partners of a person: the other parent of each of his/her children
	function partners_of(ds, p) {
		var out = [];
		ds.forEach(function(c) {
			var other = (c.mother === p.name ? c.father : (c.father === p.name ? c.mother : undefined));
			if(other !== undefined && out.indexOf(other) < 0) out.push(other);
		});
		return out;
	}

	// The room the screen drawing takes (not compact): as wide as the drawing area, or more for a generation with
	// many people (a person counts 1, plus 0.55 and 0.25 a child when he/she has children, plus 0.25 with a father);
	// as tall, or 3.5 symbols a generation.
	ptree.get_tree_dimensions = function(opts) {
		var area = svg_size(opts), S = opts.symbol_size, score = {}, widest = 0;
		opts.dataset.forEach(function(p) {
			var rank = mother_rank(opts.dataset, p.name), n = children_of(opts.dataset, p).length;
			score[rank] = (score[rank] || 0) + 1 + (n ? 0.55 + n*0.25 : 0) + (p.father ? 0.25 : 0);
			widest = Math.max(widest, score[rank]);
		});
		var tall = Object.keys(score).length*S*3.5;
		return {width: Math.max(area.width - S, widest*S*1.65), height: Math.max(area.height - S, tall)};
	};

	// The founders first, each followed by his/her partners, then the others in their order. A founder: rank 2
	// (mother_rank), marked top_level.
	function founders_first(ds) {
		ds.forEach(function(p) { if(mother_rank(ds, p.name) === 2) p.top_level = true; });
		var first = [], taken = {};
		ds.forEach(function(p) {
			if(!('top_level' in p) || taken[p.name]) return;
			taken[p.name] = true;
			first.push(p);
			partners_of(ds, p).forEach(function(n) {
				if(taken[n]) return;
				taken[n] = true;
				first.push(family.get(ds, n));
			});
		});
		return first.concat(ds.filter(function(p) { return !('top_level' in p && p.top_level) && !taken[p.name]; }));		// (a founder's partner may be his own daughter)
	}

	// a size of text in pixels ("0.75em", "12px", 12); an em measured once in the page
	var px_of = {};
	function text_px(size) {
		if(typeof size === 'number') return size;
		size = String(size);
		if(size.indexOf('px') >= 0) return size.replace('px', '');
		if(size.indexOf('em') < 0) return size;
		if(!px_of[size]) {
			var probe = $('<div>&nbsp;</div>').css({display: 'none', 'font-size': size, margin: 0, padding: 0, height: 'auto', 'line-height': 1, border: 0}).appendTo('body');
			var h = probe.height();
			probe.remove();
			if(h > 0) px_of[size] = h;
			return h;
		}
		return px_of[size];
	}

	// A name cut into lines of about max characters, at spaces and hyphens ("Fils2-Tante pat9"
	// -> "Fils2-", "Tante pat9"); a word longer than max stays whole.
	function wrap_name(text, max) {
		text = String(text || '').trim();
		if(!text) return [];
		if(!max || text.length <= max) return [text];
		var words = text.match(/[^\s-]+-?|\s+/g).filter(function(w){ return w.trim() !== ''; });
		var lines = [], cur = '';
		words.forEach(function(w) {
			var sep = (cur && !/-$/.test(cur) ? ' ' : '');
			if(cur && (cur + sep + w).length > max) { lines.push(cur); cur = w; }
			else cur = cur + sep + w;
		});
		if(cur) lines.push(cur);
		return lines;
	}

	// The comment as drawn under the symbol: without the term of a stillbirth said alone (it is in "MFIU 26 SA"),
	// its HPO signs ("Scoliose (HPO)", written by the free text or the Phénotype HPO window) counted, not listed:
	// "suivie + 11 signes HPO". The table keeps the whole comment.
	function comment_on_drawing(data) {
		var parts = comment_parts(data);
		return parts.text + (parts.text && parts.hpo ? ' ' : '') + parts.hpo;
	}
	// {text: the comment without its HPO signs, hpo: "+ 11 signes HPO" or '', signs: their names}
	function comment_parts(data) {
		if(!data || !data.comment || stillbirthTermOnly(data)) return {text: '', hpo: '', signs: []};
		var c = String(data.comment), n = 0, signs = [], own = String(data.patient_note || '').trim();
		// the patient's own words: beside the clinical history, for the doctor; neither drawn nor printed
		if(own) c = c.replace(own, function() { return ''; });
		// the signs of the record first: their names may hold a comma ("Petit nez court, triangulaire")
		var hpo = (data.phenotype && Array.isArray(data.phenotype.hpo) ? data.phenotype.hpo : []);
		hpo.forEach(function(h) {
			var names = [h.label, h.labelEn].filter(Boolean);
			for(var i=0; i<names.length; i++) {
				var said = names[i] + ' (HPO)', at = c.indexOf(said);
				if(at >= 0) { c = c.slice(0, at) + c.slice(at + said.length); n++; signs.push(h.status === 'excluded' ? said : names[typeof window !== 'undefined' && window.GT_LANG === 'eng' && h.labelEn ? names.length - 1 : 0]); return; }
			}
		});
		var rest = c.split(/\s*,\s*/).filter(function(x) {
			if(!x.trim()) return false;
			if(/\(HPO\)\s*$/.test(x)) { n++; signs.push(x.replace(/\s*\(HPO\)\s*$/, '').trim()); return false; }
			return true;
		}).join(', ').trim();
		// what is left to ask the patient ("cancer : sans réponse") is listed beside the clinical history, not drawn nor printed
		if(typeof withoutQuestions === 'function') rest = withoutQuestions(rest);
		var L = (typeof lang !== 'undefined' && lang) || {};
		return {text: rest, hpo: n ? '+ ' + n + ' ' + (n > 1 ? (L.hpo_signs || 'HPO signs') : (L.hpo_sign || 'HPO sign')) : '', signs: signs};
	}
	ptree.comment_on_drawing = comment_on_drawing;

	// A comment cut into lines of about max characters, at most nmax lines, the last ending with "…" when cut
	function comment_lines(text, max, nmax) {
		var lines = wrap_name(text, max || 26);
		nmax = nmax || 3;
		if(lines.length > nmax) {
			lines = lines.slice(0, nmax);
			var last = lines[nmax-1];
			lines[nmax-1] = (last.length > (max || 26) - 1 ? last.slice(0, (max || 26) - 1).trim() : last) + '…';
		}
		return lines;
	}
	ptree.comment_lines = comment_lines;

	// The term of a stillbirth, written in its comment ("26 SA", "26 sem", "26 wk"): 26
	function stillbirthTerm(data) {
		return data && (data.stillbirth || data.ectopic) ? pregnancyTerm(data) : '';
	}
	function pregnancyTerm(data) {
		var m = data && String(data.comment || '').match(/(\d{1,2})\s*(?:SA|sem\w*|wk|weeks?|w|GA)\b/i);
		return m ? m[1] : '';
	}
	// a comment that is only that term: not written twice
	function stillbirthTermOnly(data) {
		return !!stillbirthTerm(data) && /^\s*(?:à\s*|a\s*)?\d{1,2}\s*(?:SA|sem\w*|wk|weeks?|w|GA)\s*\.?\s*$/i.test(String(data.comment || ''));
	}


	// ---- Format A4 -----------------------------------------------------------------------
	// The printed page: A4 in landscape, 10 mm margins, 7 mm of header (see gtExport.printPedigree).
	ptree.A4 = {width: 277, height: 180};
	var PT_PER_MM = 1/0.3528;

	// Size, on the printed page, of the text of a drawing of width x height (drawing units)
	// whose font is font_px drawing units high; pad: margin added around the drawing.
	ptree.paper_text_pt = function(font_px, width, height, pad, page_height) {
		var mm = Math.min(ptree.A4.width/(width+2*pad), (page_height || ptree.A4.height)/(height+2*pad));
		return font_px * mm * PT_PER_MM;
	};

	// a copy of the people without what a drawing adds to them (links to tree nodes)
	function clean_dataset(dataset) {
		return JSON.parse(JSON.stringify(dataset, function(k, v) {
			return (k === 'parent_node' || k === 'children' || k === 'id') ? undefined : v;
		}));
	}

	// Legend at the foot of the printed page: 4 columns. Its text is in 9 pt, as the legend of the diseases and
	// close to the texts of the drawing, which gets the rest of the page; 8 pt when the legend is very long.
	// sizes: [text (pt), height (mm) the legend may take at that size], the last one whatever its height
	ptree.LEGEND = {columns: 4, gap_mm: 5, margin_mm: 4, sizes: [[9, 80], [8, Infinity]]};
	ptree.legend_layout = function(entries) {
		var L = ptree.LEGEND, columns = L.columns, layout;
		for(var i=0; i<L.sizes.length; i++) {
			var pt = L.sizes[i][0], line_mm = Math.round(pt*42.5)/100, char_mm = 0.2*pt;	// a wide average character
			var chars = Math.floor(((ptree.A4.width - (columns-1)*L.gap_mm)/columns)/char_mm), lines = 0;
			(entries || []).forEach(function(e) {
				var len = e.key.length + 1 + e.name.length + (e.diseases ? e.diseases.length + 3 : 0) + (e.comment ? e.comment.length + 3 : 0);
				lines += Math.max(1, Math.ceil(len/chars));
			});
			var rows = Math.ceil(lines/columns);
			layout = {pt: pt, line_mm: line_mm, columns: columns, mm: rows*line_mm + L.margin_mm};
			if(layout.mm <= L.sizes[i][1]) break;
		}
		return layout;
	};
	// height (mm) of the legend, 0 without legend: the drawing gets what is left
	ptree.legend_mm = function(entries) {
		return (entries && entries.length ? ptree.legend_layout(entries).mm : 0);
	};
	// height left to the drawing on the printed page (never less than half the page)
	ptree.drawing_mm = function(entries) {
		return Math.max(ptree.A4.height/2, ptree.A4.height - ptree.legend_mm(entries));
	};

	// Draw the family off screen with the given settings and measure it: size of the drawing,
	// labels overlapping each other or another person's symbol, lowest label under a symbol.
	function a4_measure(options, params) {
		var div = $('#a4_measure');
		if(!div.length)
			div = $('<div id="a4_measure" aria-hidden="true" style="position:absolute;left:-20000px;top:0;visibility:hidden;"></div>').appendTo('body');
		div.empty();
		var o = $.extend({}, options, params, {targetDiv: 'a4_measure', measure_only: true, preview: true, a4: false,
			compact: true, name_below: true, DEBUG: false, dataset: clean_dataset(options.dataset)});
		o = ptree.build(o);
		var s = o.symbol_size, texts = [], syms = [], depths = {}, parents = {};
		var MARGIN = 3;		// room left between two labels, about a space
		parents = ptree.layouts.a4_measure ? above_a_line(ptree.layouts.a4_measure, o.dataset) : parents;		// and those who stand above a sibship
		var y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity, below = 0;
		d3.select('#a4_measure').selectAll('.diagram > g').each(function(d) {
			if(!d || !d.data || d.data.hidden) return;
			depths[d.depth] = true;
			var box = {x1: d.x-s/2, x2: d.x+s/2, y1: d.y-s/2, y2: d.y+s/2, who: d.data.name, depth: d.depth};
			syms.push(box);
			d3.select(this).selectAll('text.ped_label').each(function() {
				if(!this.textContent.trim()) return;
				var bb = this.getBBox();
				if(!bb.width) return;
				texts.push({x1: d.x+bb.x-MARGIN, x2: d.x+bb.x+bb.width+MARGIN, y1: d.y+bb.y, y2: d.y+bb.y+bb.height, who: d.data.name, depth: d.depth});
				if(parents[d.data.name]) below = Math.max(below, bb.y+bb.height);	// above the line of the children
			});
		});
		texts.concat(syms).forEach(function(b) {
			var m = (b.x2-b.x1 > s ? MARGIN : 0);
			x0 = Math.min(x0, b.x1+m); x1 = Math.max(x1, b.x2-m); y0 = Math.min(y0, b.y1); y1 = Math.max(y1, b.y2);
		});
		// what is printed: the same box as the print (lines and the index case's arrow included)
		var diagram = $('#a4_measure .diagram').get(0), bb = null;
		try { bb = (typeof gtExport !== 'undefined' && diagram ? gtExport.drawnBounds(diagram) : null); } catch(e) {}
		if(bb) { x0 = bb.x; x1 = bb.x+bb.width; y0 = bb.y; y1 = bb.y+bb.height; }
		var hit = function(a, b) { return a.x1 < b.x2-0.5 && b.x1 < a.x2-0.5 && a.y1 < b.y2-0.5 && b.y1 < a.y2-0.5; };
		// overlaps on one generation (what the horizontal spacing can fix) and in all (a tall label over
		// the generation below is fixed by the vertical spacing, from 'below')
		var overlaps = 0, same = 0;
		var count = function(a, b) { if(a.who !== b.who && hit(a, b)) { overlaps++; if(a.depth === b.depth) same++; } };
		for(var i=0; i<texts.length; i++) {
			for(var j=i+1; j<texts.length; j++) count(texts[i], texts[j]);
			for(var k=0; k<syms.length; k++) count(texts[i], syms[k]);
		}
		var legend = ptree.legends.a4_measure || [];
		delete ptree.legends.a4_measure;
		div.empty();
		return {width: x1-x0, height: y1-y0, overlaps: overlaps, same_generation: same, below: below, page_height: ptree.drawing_mm(legend),
				generations: Object.keys(depths).length, symbol_size: s};
	}

	ptree.a4_measure = a4_measure;

	// Settings that make the family as legible as possible on an A4 page in landscape:
	// for a few symbol sizes, the tightest horizontal spacing with no label overlapping,
	// then the generations spread over the height the page leaves free. The text size is
	// what counts; among sizes within 5 % of the best text, the largest symbols win.
	ptree.a4_fit = function(options) {
		var font = parseFloat(text_px(options.font_size)) || 10;
		var base = {vgap: 3, family_gap: 1.5, couple_gap: 0.75, name_wrap: options.name_wrap || 10};

		// one symbol size: the tightest spacing without overlap, then the height of the generations
		function fit_size(s, wrap) {
			var b = $.extend({}, base, {symbol_size: s, name_wrap: wrap});
			var lo = 0.9, hi = 3.0;
			var m = a4_measure(options, $.extend({}, b, {hgap: hi}));
			while(m.same_generation && hi < 8) { lo = hi; hi *= 1.6; m = a4_measure(options, $.extend({}, b, {hgap: hi})); }
			for(var it=0; it<5; it++) {
				var mid = (lo+hi)/2, mm = a4_measure(options, $.extend({}, b, {hgap: mid}));
				if(mm.same_generation === 0) { hi = mid; m = mm; } else lo = mid;
			}
			var hgap = Math.round(hi*100)/100;
			// room under the labels of the parents before the line of their children
			var gaps = Math.max(m.generations-1, 1), ratio = m.page_height/ptree.A4.width;
			var vmin = Math.max(2.4, (m.below+4)/(s*sibship_at($.extend({}, options, {name_below: true}))));
			var hmin = m.height + gaps*s*(vmin-3);
			var vgap = vmin, target = m.width*ratio;
			if(hmin < target) vgap = Math.min(5.5, vmin + (target-hmin)/(gaps*s));	// fill the free height
			// check on the drawing itself, and lower the generations if the page is too short
			var p = $.extend({}, b, {hgap: hgap, vgap: vgap}), f = a4_measure(options, p);
			for(var k=0; k<2 && f.height > f.width*ratio*1.01 && vgap > vmin; k++) {
				vgap = Math.max(vmin, vgap - (f.height - f.width*ratio)/(gaps*s));
				f = a4_measure(options, $.extend(p, {vgap: vgap}));
			}
			// still higher than the page allows (a narrow family): the text cannot grow, so the people are
			// spread out to fill the width of the page instead of leaving it empty on both sides
			if(f.height > f.width*ratio*1.05) {
				var wide = Math.min(hgap*3, hgap*(f.height/ratio)/f.width);
				var fw = a4_measure(options, $.extend({}, p, {hgap: wide}));
				if(fw.same_generation === 0 && fw.width*ratio <= fw.height*1.02) { hgap = Math.round(wide*100)/100; f = fw; p.hgap = hgap; }
			}
			return {symbol_size: s, hgap: hgap, vgap: Math.round(vgap*100)/100, family_gap: base.family_gap,
					couple_gap: base.couple_gap, name_wrap: wrap, overlaps: f.overlaps,
					pt: ptree.paper_text_pt(font, f.width, f.height, s/2, f.page_height)};
		}
		var better = function(a, b) { return !b || (!a.overlaps && (b.overlaps || a.pt > b.pt)); };

		// names: the width of their lines, tried at a middle symbol size
		var middle = null;
		if((options.name_mode || 'name') === 'name') {
			[6, 9, 13].forEach(function(w) { var r = fit_size(24, w); if(better(r, middle)) middle = r; });
		} else {
			middle = fit_size(24, base.name_wrap);
		}
		// symbols: the text size counts; among sizes within 5 % of the best text, the largest symbols
		var results = [fit_size(18, middle.name_wrap), middle, fit_size(30, middle.name_wrap)];
		var top = Math.max.apply(null, results.map(function(r){ return r.overlaps ? 0 : r.pt; }));
		var best = null;
		results.forEach(function(r) {
			if(!r.overlaps && r.pt >= 0.95*top && (!best || r.symbol_size > best.symbol_size)) best = r;
		});
		return best || results[0];
	};

	// what the A4 settings depend on: the people, their links and what is written under them
	function a4_signature(options) {
		var keep = ['name', 'display_name', 'mother', 'father', 'sex', 'noparents', 'mztwin', 'dztwin', 'utwin',
					'age', 'age_approx', 'yob', 'count', 'stillbirth', 'ectopic', 'comment', 'dbirth', 'civil_name', 'alleles', 'normal_workup', 'normal_workup_age', 'phenotype'];
		var rows = (options.dataset || []).map(function(p) {
			var r = {};
			keep.forEach(function(k) { if(k in p) r[k] = p[k]; });
			Object.keys(p).forEach(function(k) { if(/_diagnosis_age$|_diagnosis_proof$|_gene_test$|^genetic_analyses$|^surgeries$|^tumours$|^(?:ovary2|mast2)$/.test(k)) r[k] = p[k]; });
			return r;
		});
		return JSON.stringify([rows, options.name_mode, options.hide_names, options.hide_default_names, options.print_legend, !!options.show_legend, options.legend_diseases !== false, options.show_comments !== false, options.font_size, options.labels, !!options.show_onco]);
	}

	// Put the A4 settings in options, measured again only when the family has changed.
	ptree.a4_apply = function(options) {
		if(!options.dataset || !options.dataset.length) return;
		var sig = a4_signature(options);
		if(options._a4_sig !== sig || !options._a4_fit) {
			// the page can measure later, behind a loading box (ptree.a4_deferred): drawn now with
			// the previous spacing, or the usual drawing when there is none yet
			if(!options._a4_sync && typeof ptree.a4_deferred === 'function') {
				ptree.a4_deferred(options);
				if(!options._a4_fit) return;
				var p = options._a4_fit;
				$.extend(options, {compact: true, name_below: true, symbol_size: p.symbol_size, hgap: p.hgap, vgap: p.vgap,
								   family_gap: p.family_gap, couple_gap: p.couple_gap, name_wrap: p.name_wrap || 10});
				return;
			}
			try {
				options._a4_fit = ptree.a4_fit(options);
			} catch(e) {
				console.warn('Format A4', e);
				options._a4_fit = {symbol_size: options.symbol_size, hgap: 1.5, vgap: 3.2, family_gap: 1.5, couple_gap: 0.75, name_wrap: 10};
			}
			options._a4_sig = sig;
		}
		var f = options._a4_fit;
		$.extend(options, {compact: true, name_below: true, symbol_size: f.symbol_size, hgap: f.hgap, vgap: f.vgap,
						   family_gap: f.family_gap, couple_gap: f.couple_gap, name_wrap: f.name_wrap || 10});
	};

	// the family of opts.dataset drawn again, one more step in the history
	ptree.rebuild = function(opts) {
		$('#' + opts.targetDiv).empty();
		gtHistory.add(opts);
		ptree.build(opts);
	};

	// a copy of the family to change (the people copied one level deep, without the keys of the drawing)
	ptree.copy_dataset = function(dataset) {
		var list = dataset.slice();
		if(list.length && list[0].id)		// numbered: in the order of their numbers
			list.sort(function(a, b) { return (!a.id || !b.id) ? 0 : (a.id > b.id ? 1 : (b.id > a.id ? -1 : 0)); });
		return list.map(function(p) {
			var q = {};
			Object.keys(p).forEach(function(k) { if(k !== 'id' && k !== 'parent_node') q[k] = p[k]; });
			return q;
		});
	};

	// Delete a person from the drawing, as the table deletes a row (js/family.js, deletePlan): the index case and
	// his/her ancestors refused; with the person, his/her descendants and the partners left with no child, after
	// "Continue". onDone(opts, dataset) with the family without them.
	// name: one person, or several (the people selected, deleted with the Delete key: js/nodes.js)
	ptree.delete_person = function(opts, dataset, name, onDone) {
		var names = [].concat(name);
		var plan = family.deletePlan(dataset, names);
		var label = function(n) { var p = family.get(dataset, n); return (p && $.trim(p.display_name || '')) || 'Id. ' + n; };
		var fill = function(text, v) { Object.keys(v).forEach(function(k) { text = String(text).split('{' + k + '}').join(v[k]); }); return text; };
		var L = (typeof lang !== 'undefined' && lang) || {};
		if(plan.locked.length) {
			alert(fill(L.removeIndexLine_alert || '{name}: the index case and his/her ancestors cannot be deleted.', {name: plan.locked.map(label).join(', ')}));
			return null;
		}
		var go = function() { if(onDone) onDone(opts, family.remove(dataset, plan.remove)); };
		if(!plan.extra.length && names.length === 1) { go(); return plan; }
		var more = plan.extra.length ? fill(L.removeMany_more || '\nAlso deleted: {list}.', {list: plan.extra.map(label).join(', ')}) : '';
		var msg = names.length === 1 ?
			fill(L.removeBranch_dialog || '{name} has children. Also deleted: {list}.', {name: label(names[0]), list: plan.extra.map(label).join(', ')}) :
			fill(L.removeMany_dialog || 'Delete these {n} people: {list}?{more}', {n: names.length, list: names.map(label).join(', '), more: more});
		if(window.gtConfirm) window.gtConfirm(L.removePartnersAndChildren_title || '', msg, go);
		else if(window.confirm(msg)) go();
		return plan;
	};


}(window.ptree = window.ptree || {}, jQuery));
