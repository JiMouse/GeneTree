
// pedigree widgets
(function(widgets, $, undefined) {

	function getTranslation(transform) {
    	  // Create a dummy g for calculation purposes only. This will never
    	  // be appended to the DOM and will be discarded once this function
    	  // returns.
    	  var g = document.createElementNS("http://www.w3.org/2000/svg", "g");

    	  // Set the transform attribute to the provided string value.
    	  g.setAttributeNS(null, "transform", transform);

    	  // consolidate the SVGTransformList containing all transformations
    	  // to a single SVGTransform of type SVG_TRANSFORM_MATRIX and get
    	  // its SVGMatrix.
    	  var matrix = g.transform.baseVal.consolidate().matrix;

    	  // As per definition values e and f are the ones for the translation.
    	  return [matrix.e, matrix.f];
    	}

	var dragging;
	var last_mouseover;
	//
	// Add widgets to nodes and bind events
    widgets.addWidgets = function(opts, node) {

		// the floating menu (js/node-menu.js) replaces the small icons shown on hover
		var useMenu = widgets.usesMenu(opts);

    	// popup gender selection box
    	var font_size = parseInt($("body").css('font-size'));
    	var popup_selection = d3.select('.diagram');
    	popup_selection.append("rect").attr("class", "popup_selection")
    							.attr("rx", 6)
    							.attr("ry", 6)
    							.attr("transform", "translate(-1000,-100)")
    							.style("opacity", 0)
    							.attr("width",  font_size*7.9)
    							.attr("height", font_size*2)
    							.style("stroke", "darkgrey")
    							.attr("fill", "white");

		var square = popup_selection.append("text")  // male
			.attr('font-family', 'FontAwesome')
			.style("opacity", 0)
			.attr('font-size', '1.em' )
			.attr("class", "popup_selection fa-lg fa-square persontype")
			.attr("transform", "translate(-1000,-100)")
			.attr("x", font_size/3)
			.attr("y", font_size*1.5)
			.text("\uf096 ");
		var square_title = square.append("svg:title").text(lang.addMale);

		var circle = popup_selection.append("text")  // female
			.attr('font-family', 'FontAwesome')
			.style("opacity", 0)
			.attr('font-size', '1.em' )
			.attr("class", "popup_selection fa-lg fa-circle persontype")
			.attr("transform", "translate(-1000,-100)")
			.attr("x", font_size*1.7)
			.attr("y", font_size*1.5)
			.text("\uf10c ");
		var circle_title = circle.append("svg:title").text(lang.addFemale);

		var unspecified = popup_selection.append("text")  // unspecified
			.attr('font-family', 'FontAwesome')
			.style("opacity", 0)
			.attr('font-size', '1.em' )
			.attr("transform", "translate(-1000,-100)")
			.attr("class", "popup_selection fa-lg fa-unspecified popup_selection_rotate45 persontype")
			.text("\uf096 ");
		var unspecified_title = unspecified.append("svg:title").text(lang.addUnknown);

		var dztwin = popup_selection.append("text")  // dizygotic twins
			.attr('font-family', 'FontAwesome')
			.style("opacity", 0)
			.attr("transform", "translate(-1000,-100)")
			.attr("class", "popup_selection fa-2x fa-angle-up persontype dztwin")
			.attr("x", font_size*4.6)
			.attr("y", font_size*1.5)
			.text("\uf106 ");
		var dztwin_title = dztwin.append("svg:title").text(lang.addDZTwin);

		var mztwin = popup_selection.append("text")  // monozygotic twins
		.attr('font-family', 'FontAwesome')
		.style("opacity", 0)
		.attr("transform", "translate(-1000,-100)")
		.attr("class", "popup_selection fa-2x fa-caret-up persontype mztwin")
		.attr("x", font_size*6.2)
		.attr("y", font_size*1.5)
		.text("\uf0d8");
		var mztwin_title = mztwin.append("svg:title").text(lang.addDZTwin);

		var add_person = {};
		// click the person type selection
		d3.selectAll(".persontype")
		  .on("click", function () {
			var newdataset = ptree.copy_dataset(pedcache.current(opts));
			var mztwin = d3.select(this).classed("mztwin");
			var dztwin = d3.select(this).classed("dztwin");
			var twin_type;
			var sex;
			if(mztwin || dztwin) {
				sex = add_person.node.datum().data.sex;
				twin_type = (mztwin ? "mztwin" : "dztwin");
			} else {
				sex = d3.select(this).classed("fa-square") ? 'M' : (d3.select(this).classed("fa-circle") ? 'F' : 'U');
			}

			if(add_person.type === 'addsibling')
				ptree.addsibling(newdataset, add_person.node.datum().data, sex, false, twin_type);
			else if(add_person.type === 'addchild')
				ptree.addchild(newdataset, add_person.node.datum().data, (twin_type ? 'U' : sex), (twin_type ? 2 : 1), twin_type);
			else
				return;
			opts.dataset = newdataset;
			ptree.rebuild(opts);
			d3.selectAll('.popup_selection').style("opacity", 0);
			add_person = {};
		  })
		  .on("mouseover", function() {
			  if(add_person.node)
				  add_person.node.select('rect').style("opacity", 0.2);
			  d3.selectAll('.popup_selection').style("opacity", 1);
			  // add tooltips to font awesome widgets
			  if(add_person.type === 'addsibling'){
				 if(d3.select(this).classed("fa-square"))
					  square_title.text(title.add_brother);
				  else
					  circle_title.text(title.add_sister);
			  } else if(add_person.type === 'addchild'){
				  if(d3.select(this).classed("fa-square"))
					  square_title.text(title.add_son);
				  else
					  circle_title.text(title.add_daughter);
			  }
		  });

		// handle mouse out of popup selection
		d3.selectAll(".popup_selection").on("mouseout", function () {
			// hide rect and popup selection
			if(add_person.node !== undefined && highlight.indexOf(add_person.node.datum()) == -1)
				add_person.node.select('rect').style("opacity", 0);
			d3.selectAll('.popup_selection').style("opacity", 0);
		});


		// drag line between nodes to create partners (with the floating menu: "Lier à un conjoint existant";
		// the line, left where the mouse last passed, could also cover a symbol and take its click)
		if(!useMenu)
			drag_handle(opts);

		// rectangle used to highlight on mouse over
		node.append("rect")
			.filter(function (d) {
			    return d.data.hidden && !opts.DEBUG ? false : true;
			})
			.attr("class", 'indi_rect')
			.attr("rx", 6)
			.attr("ry", 6)
			.attr("x", function(d) { return - 0.75*opts.symbol_size; })
			.attr("y", function(d) { return - opts.symbol_size; })
			.attr("width",  (1.5 * opts.symbol_size)+'px')
			.attr("height", (2 * opts.symbol_size)+'px')
			.style("stroke", "black")
			.style("stroke-width", 0.7)
			.style("opacity", 0)
			.attr("fill", "lightgrey");

		// widgets
		var fx = function(d) {return off - 0.75*opts.symbol_size;};
		var fy = opts.symbol_size -2;
		var off = 0;
		var icons = {
			'addchild':   {'text': '\uf063', 'title': lang.addChild,   'fx': fx, 'fy': fy},
			'addsibling': {'text': '\uf234', 'title': lang.addSiblings, 'fx': fx, 'fy': fy},
			'addpartner': {'text': '\uf0c1', 'title': lang.addSpouse, 'fx': fx, 'fy': fy},
			'addparents': {
				'text': '\uf062', 'title': lang.addParents,
				'fx': - 0.75*opts.symbol_size,
				'fy': - opts.symbol_size + 11
			},
			'delete': {
				'text': 'X', 'title': lang.delete,
				'fx': opts.symbol_size/2 - 1,
				'fy': - opts.symbol_size + 12,
				'styles': {"font-weight": "bold", "fill": "darkred", "font-family": "monospace"}
			}
		};

		if(opts.edit) {
			icons.settings = {'text': '\uf013', 'title': lang.parameters, 'fx': -font_size/2+2, 'fy': -opts.symbol_size + 11};
		}

		for(var key in icons) {
			if(useMenu) break;
			var widget = node.append("text")
				.filter(function (d) {
			    	return  (d.data.hidden && !opts.DEBUG ? false : true) &&
			    	       !((d.data.mother === undefined || d.data.noparents) && key === 'addsibling') &&
			    	       !(d.data.parent_node !== undefined && d.data.parent_node.length > 1 && key === 'addpartner') &&
			    	       !(d.data.parent_node === undefined && key === 'addchild') &&
			    	       !((d.data.noparents === undefined && d.data.top_level === undefined) && key === 'addparents');
				})
				.attr("class", key)
				.style("opacity", 0)
				.attr('font-family', 'FontAwesome')
				.attr("xx", function(d){return d.x;})
				.attr("yy", function(d){return d.y;})
				.attr("x", icons[key].fx)
				.attr("y", icons[key].fy)
				.attr('font-size', '0.9em' )
				.text(icons[key].text);

			if('styles' in icons[key])
				for(var style in icons[key].styles){
					widget.attr(style, icons[key].styles[style]);
				}

			widget.append("svg:title").text(icons[key].title);
			off += 17;
		}

		// add sibling or child
		d3.selectAll(".addsibling, .addchild")
		  .on("mouseover", function () {
			  var type = d3.select(this).attr('class');
			  d3.selectAll('.popup_selection').style("opacity", 1);
			  add_person = {'node': d3.select(this.parentNode), 'type': type};

			  //var translate = getTranslation(d3.select('.diagram').attr("transform"));
			  var x = parseInt(d3.select(this).attr("xx")) + parseInt(d3.select(this).attr("x"));
			  var y = parseInt(d3.select(this).attr("yy")) + parseInt(d3.select(this).attr("y"));
			  d3.selectAll('.popup_selection').attr("transform", "translate("+x+","+(y+2)+")");
			  d3.selectAll('.popup_selection_rotate45')
			  	.attr("transform", "translate("+(x+3*font_size)+","+(y+(font_size*1.2))+") rotate(45)");
		  });

		// the sibling widget works with its popup: a click on it is not a click on the person
		d3.selectAll(".addsibling").on("click", function () { d3.event.stopPropagation(); });

		// handle widget clicks
		d3.selectAll(".addchild, .addpartner, .addparents, .delete, .settings")
		  .on("click", function () {
			d3.event.stopPropagation();
			var opt = d3.select(this).attr('class');
			var d = d3.select(this.parentNode).datum();
			if(opts.DEBUG) {
				console.log(opt);
			}

			var newdataset;
			if(opt === 'settings') {
				widgets.editPerson(opts, d);
			} else if(opt === 'delete') {
				newdataset = ptree.copy_dataset(pedcache.current(opts));
				function onDone(opts, dataset) {
					// assign new dataset and rebuild pedigree
					opts.dataset = dataset;
					ptree.rebuild(opts);
				}
				ptree.delete_node_dataset(newdataset, d.data, opts, onDone);
			} else if(opt === 'addparents') {
				newdataset = ptree.copy_dataset(pedcache.current(opts));
				opts.dataset = newdataset;
				ptree.addparents(opts, newdataset, d.data.name);
				ptree.rebuild(opts);
			} else if(opt === 'addpartner') {
				newdataset = ptree.copy_dataset(pedcache.current(opts));
				ptree.addpartner(opts, newdataset, d.data.name);
				opts.dataset = newdataset;
				ptree.rebuild(opts);
			}
			// trigger fhChange event
			$(document).trigger('fhChange', [opts]);
		});

		// other mouse events
		var highlight = [];
		// the people selected with Ctrl+click: moved together on the drawing (js/pedigree.js, add_move)
		ptree.selected_names = function() { return highlight.map(function(d) { return d.data.name; }); };

		node.filter(function (d) { return !d.data.hidden; })
		.style("cursor", opts.edit ? "pointer" : null)
		.on("click", function (d) {
			// a click that ends a pan of the drawing or a drag of the partner line is not a click on the person
			if (d3.event.defaultPrevented || dragging)
				return;
			// "Lier à un conjoint existant": this click chooses the partner
			if (useMenu && NodeMenu.isLinking()) {
				d3.event.stopPropagation();
				NodeMenu.link(d);
				return;
			}
			if (d3.event.ctrlKey) {
				if(highlight.indexOf(d) == -1)
					highlight.push(d);
				else
					highlight.splice(highlight.indexOf(d), 1);
			} else
				highlight = [d];

			if('nodeclick' in opts) opts.nodeclick(d.data);
			// the people selected (Ctrl+click) shown, so that one sees who moves together
			d3.selectAll(".indi_rect").style("opacity", 0);
			if(highlight.length > 1 || d3.event.ctrlKey || d3.event.metaKey)
				d3.selectAll('.indi_rect').filter(function(d) {return highlight.indexOf(d) != -1;}).style("opacity", 0.5);

			// a click on the person opens the floating menu (or, without it, his/her editor)
			// (Ctrl+click keeps selecting several people)
			// With the editor docked beside the drawing (tool page, opts.editor_dock), the click also shows
			// the person in it, as GenoTree does with its side panel.
			if (opts.edit && !d3.event.ctrlKey && !d3.event.metaKey) {
				if (useMenu)
					NodeMenu.open(opts, d, this);
				if (!useMenu || widgets.isDocked(opts))
					widgets.editPerson(opts, d);
			}
     	})
		.on("dblclick", function (d) {
			if (!opts.edit)
				return;
			// a double-click opens the editor at once (and does not zoom the drawing)
			d3.event.stopPropagation();
			d3.event.preventDefault();
			if (useMenu && !widgets.isDocked(opts))
				NodeMenu.close();
			widgets.editPerson(opts, d);
		})
		.on("mouseover", function(d){
			d3.event.stopPropagation();
			last_mouseover = d;
			if(dragging) {
				if(dragging.data.name !== last_mouseover.data.name &&
				   dragging.data.sex !== last_mouseover.data.sex) {
					d3.select(this).select('rect').style("opacity", 0.2);
				}
				return;
			}
			d3.select(this).select('rect').style("opacity", 0.2);
			d3.select(this).selectAll('.addchild, .addsibling, .addpartner, .addparents, .delete, .settings').style("opacity", 1);
			d3.select(this).selectAll('.indi_details').style("opacity", 0);
			setLineDragPosition(opts.symbol_size-10, 0, opts.symbol_size-2, 0, d.x+","+(d.y+2));
		})
		.on("mouseout", function(d){
			if(dragging)
				return;

			d3.select(this).selectAll('.addchild, .addsibling, .addpartner, .addparents, .delete, .settings').style("opacity", 0);
			if(highlight.indexOf(d) == -1)
				d3.select(this).select('rect').style("opacity", 0);
			d3.select(this).selectAll('.indi_details').style("opacity", 1);
			// hide popup if it looks like the mouse is moving north
	        if(d3.mouse(this)[1] < 0.8*opts.symbol_size)
	        	d3.selectAll('.popup_selection').style("opacity", 0);
	        if(!dragging) {
	        	// hide popup if it looks like the mouse is moving north, south or west
	        	if(Math.abs(d3.mouse(this)[1]) > 0.25*opts.symbol_size ||
	        	   Math.abs(d3.mouse(this)[1]) < -0.25*opts.symbol_size ||
	        	   d3.mouse(this)[0] < 0.2*opts.symbol_size){
	        		setLineDragPosition(0, 0, 0, 0);
	        	}
	        }
		});
	};

	// drag line between nodes to create partners
	function drag_handle(opts) {
		var line_drag_selection = d3.select('.diagram');
		var dline = line_drag_selection.append("line").attr("class", 'line_drag_selection')
	        .attr("stroke-width", 6)
	        .style("stroke-dasharray", ("2, 1"))
	        .attr("stroke","black")
	        .call(d3.drag()
	                .on("start", dragstart)
	                .on("drag", drag)
	                .on("end", dragstop));
		dline.append("svg:title").text(lang.addConsang);

		setLineDragPosition(0, 0, 0, 0);

		function dragstart(d) {
			d3.event.sourceEvent.stopPropagation();
			dragging = last_mouseover;
			d3.selectAll('.line_drag_selection')
				.attr("stroke","darkred");
		}

		function dragstop(d) {
			if(last_mouseover &&
			   dragging.data.name !== last_mouseover.data.name &&
			   dragging.data.sex  !== last_mouseover.data.sex) {
				// make partners
				var child = {"name": ptree.makeid(4), "sex": 'U',
					     "mother": (dragging.data.sex === 'F' ? dragging.data.name : last_mouseover.data.name),
				         "father": (dragging.data.sex === 'F' ? last_mouseover.data.name : dragging.data.name)};
				newdataset = ptree.copy_dataset(opts.dataset);
				opts.dataset = newdataset;

				var idx = pedigree_util.getIdxByName(opts.dataset, dragging.data.name)+1;
				opts.dataset.splice(idx, 0, child);
				ptree.rebuild(opts);
			}
			setLineDragPosition(0, 0, 0, 0);
			d3.selectAll('.line_drag_selection')
				.attr("stroke","black");
			dragging = undefined;
			return;
		}

		function drag(d) {
			d3.event.sourceEvent.stopPropagation();
			var dx = d3.event.dx;
			var dy = d3.event.dy;
            var xnew = parseFloat(d3.select(this).attr('x2'))+ dx;
            var ynew = parseFloat(d3.select(this).attr('y2'))+ dy;
            setLineDragPosition(opts.symbol_size-10, 0, xnew, ynew);
		}
	}

	function setLineDragPosition(x1, y1, x2, y2, translate) {
		if(translate)
			d3.selectAll('.line_drag_selection').attr("transform", "translate("+translate+")");
		d3.selectAll('.line_drag_selection')
	    	.attr("x1", x1)
	    	.attr("y1", y1)
	    	.attr("x2", x2)
	        .attr("y2", y2);
	}

	// open the editor of a person (d: node of the drawing)
	widgets.editPerson = function(opts, d) {
		if(typeof opts.edit === 'function')
			opts.edit(opts, d);
		else
			openEditDialog(opts, d);
	};

	// the floating menu is used when the drawing can be edited, the page loads js/node-menu.js
	// and opts.node_menu is set (the tool page); otherwise the icons shown on hover
	widgets.usesMenu = function(opts) {
		return !!(opts.edit && opts.node_menu && window.NodeMenu);
	};

	// the editor opens in a panel beside the drawing (opts.editor_dock: its selector), not in a
	// floating window; not in full screen, where only the drawing is shown
	widgets.isDocked = function(opts) {
		var fs = document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement;
		return !!(opts.editor_dock && $(opts.editor_dock).length && !fs);
	};

	// the person shown in the docked editor was deleted (or undone away): the panel closes
	$(document).on('fhChange', function(e, opts) {
		if (!opts || !widgets.isDocked(opts)) return;
		var $ed = $('#node_properties');
		if (!$ed.hasClass('ui-dialog-content') || !$ed.dialog('isOpen')) return;
		var name = $('#id_name').val();
		if (name && !pedigree_util.getNodeByName(pedcache.current(opts), name))
			$ed.dialog('close');
	});

	// the values of a person changed elsewhere (table, "Ajouter des informations…"): shown again in the open editor
	widgets.refreshEditor = function(opts, name) {
		var $ed = $('#node_properties');
		if (!$ed.hasClass('ui-dialog-content') || !$ed.dialog('isOpen')) return;
		var g = $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && String(this.__data__.data.name) === String(name);
		}).get(0);
		if (g) openEditDialog(opts, g.__data__);
		else $ed.dialog('close');
	};

	function capitaliseFirstLetter(string) {
	    return string.charAt(0).toUpperCase() + string.slice(1);
	}

    // escape a value for an HTML attribute or text
	function esc(v) {
		return String(v === undefined || v === null ? '' : v)
			.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	}

	// label of an attribute of the "other details" section
	function otherLabel(k) {
		var known = {comment: lang.ui_f_comment, civil_name: lang.ui_name, dbirth: lang.ui_dbirth, proband: 'Index'};
		return known[k] || capitaliseFirstLetter(k.replace(/_/g, ' '));
	}

    // if opt.edit is set true (rather than given a function) this is called to edit node attributes.
    // The editor has the look of the floating menu (js/node-menu.js, css/pedigreejs.css .nm-*):
    // the ids and names of its fields are those pedigree_form.save reads, every change is saved at once.
    function openEditDialog(opts, d) {
		var p = d.data;
		var anchor = $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && this.__data__.data.name === p.name;
		}).get(0);
		var docked = widgets.isDocked(opts);
		var $ed = $('#node_properties');
		// docked and floating windows are not the same dialog: made again when the mode changes
		// (full screen entered or left)
		if ($ed.hasClass('ui-dialog-content') && $ed.data('docked') !== docked)
			$ed.dialog('destroy');
		$ed.data('docked', docked);
		$ed.dialog({
		    autoOpen: false,
		    title: p.display_name || p.name,      // as the floating menu: the Id. of a person without a name
		    dialogClass: 'nm-editor' + (docked ? ' nm-docked' : ''),
		    appendTo: docked ? opts.editor_dock : 'body',
		    draggable: !docked,
		    resizable: !docked,
		    width: ($(window).width() > 360 ? 320 : $(window).width() - 20),
		    maxHeight: Math.min(680, $(window).height() - 24),
		    position: docked ? {my: 'left top', at: 'left top', of: opts.editor_dock} :
		              anchor ? {my: 'left top', at: 'right+12 top-8', of: anchor, collision: 'flipfit'}
		                     : {my: 'center', at: 'center', of: window},
		    open: function () { if (docked && window.PedigreeArea) PedigreeArea.dock(true); },
		    close: function () { if (docked && window.PedigreeArea) PedigreeArea.dock(false); }
		});

		var h = "<div id='person_details' class='nm-form'>";

		// risk factors, pathology, genetic tests (CanRisk): the box of the table's toolbar, for this person
		var moreInfo = docked && window.openPersonInfoById;
		if (moreInfo)
			h += "<button type='button' id='id_more_info' class='nm-btn nm-full nm-edit' title='" + esc(title.addInfo) + "'>" +
			     "<i class='fa fa-pencil-square-o' aria-hidden='true'></i><span>" + esc(lang.addInfo) + "</span></button>";

		// identity
		h += "<div class='nm-section nm-first'>" + esc(lang.ed_identity) + "</div>";
		h += "<label class='nm-field'><span>" + esc(lang.ed_tree_name) + "</span>" +
		     "<input class='nm-input' type='text' id='id_display_name' name='display_name' value='" + esc(p.display_name) + "'></label>";
		// "Nom" and "Prénom": saved by pedigree_form.save once one of them is changed; id_civil_name: both together
		var civilParts = civilNameParts(p);
		h += "<div class='nm-grid2'>" +
		     "<label class='nm-field'><span>" + esc(lang.civil_last_txt) + "</span>" +
		     "<input class='nm-input nm-name-part' type='text' id='id_civil_last' maxlength='60' value='" + esc(civilParts.last) + "'></label>" +
		     "<label class='nm-field'><span>" + esc(lang.civil_first_txt) + "</span>" +
		     "<input class='nm-input nm-name-part' type='text' id='id_civil_first' maxlength='60' value='" + esc(civilParts.first) + "'></label>" +
		     "<input type='hidden' id='id_civil_name' name='civil_name' value='" + esc(p.civil_name) + "'></div>";
		// a name written in one piece (older file, free text): the two fields are a guess
		if(!civilParts.sure) h += "<div class='nm-warn' id='id_civil_check'>" + esc(lang.civil_check_txt) +
		     " <button type='button' class='btn btn-link btn-xs' id='id_civil_confirm'>" + esc(lang.civil_confirm_txt) + "</button></div>";
		h += "<label class='nm-field'><span>" + esc(lang.ui_dbirth) + "</span>" +
		     "<input class='nm-input' type='text' id='id_dbirth' name='dbirth' placeholder='" + esc(lang.ed_dbirth_hint) + "' value='" + esc(p.dbirth) + "'></label>";
		h += "<div class='nm-grid2'>" +
		     "<label class='nm-field'><span id='id_age_label'>" + esc(String(p.status) === '1' ? lang.ed_age_death : lang.age) + "</span>" +
		     "<input class='nm-input' type='number' id='id_age' min='0' max='2100' name='age' value='" + esc(p.age) + "'></label>" +
		     "<label class='nm-field'><span>" + esc(lang.yob) + "</span>" +
		     "<input class='nm-input' type='number' id='id_yob' min='1900' max='2050' name='yob' value='" + esc(p.yob) + "'></label>" +
		     "</div>";
		h += "<div class='nm-warn' id='id_identity_warn' role='alert' style='display:none'></div>";
		h += "<label class='nm-field nm-muted'><span>" + esc(lang.id) + "</span>" +
		     "<input class='nm-input' type='text' id='id_name' name='name' value='" + esc(p.name) + "'></label>";

		// sex and status: segmented buttons (the radios are kept, hidden, for pedigree_form.save)
		function seg(group, id, items) {
			var out = "<div class='nm-seg' id='" + id + "' role='radiogroup'>";
			items.forEach(function (it) {
				out += "<label class='nm-seg-item " + (it[2] || '') + "'><input type='radio' name='" + group + "' value='" + it[0] + "'" +
				       (it[3] ? " checked" : "") + "><span>" + esc(it[1]) + "</span></label>";
			});
			return out + "</div>";
		}
		h += "<div class='nm-field'><span>" + esc(lang.ed_sex) + "</span>" +
		     seg('sex', 'id_sex', [['M', lang.man, 'nm-seg-m', p.sex === 'M'], ['F', lang.woman, 'nm-seg-f', p.sex === 'F'], ['U', lang.unknown, '', p.sex === 'U']]) +
		     "</div>";
		// alive status = 0; dead status = 1
		h += "<div class='nm-field'><span>" + esc(lang.ed_status) + "</span>" +
		     seg('status', 'id_status', [['0', lang.alive, '', String(p.status) !== '1'], ['1', lang.dead, 'nm-dead', String(p.status) === '1']]) +
		     "</div>";

		// pregnancy and adoption: chips
		var switches = ["adopted_in", "adopted_out", "miscarriage", "stillbirth", "termination"];
		h += "<div class='nm-section'>" + esc(lang.ed_pregnancy) + "</div><div class='nm-chips'>";
		for(var iswitch=0; iswitch<switches.length; iswitch++){
			var attr = switches[iswitch];
			h += "<label class='nm-chip'><input type='checkbox' id='id_" + attr + "' name='" + attr + "' value='0'" +
			     (p[attr] ? " checked" : "") + "><span>" + esc(switches_fr[iswitch]) + "</span></label>";
		}
		h += "</div>";

		// age at diagnosis
		var exclude = ["children", "name", "parent_node", "top_level", "id", "noparents",
			           "level", "age", "sex", "status", "display_name", "mother", "father",
			           "yob", "mztwin", "dztwin", "famid", "civil_name", "last_name", "first_name", "dbirth"];
		$.merge(exclude, switches);
h += "<div class='nm-section'>" + esc(lang.diagnosticAge) + "</div><div class='nm-diseases'>";
		// the diseases of the person first
		var rows = {filled: '', empty: ''};
		$.each(opts.diseases, function(k, v) {
			exclude.push(v.type+"_diagnosis_age");
			var diagnosis_age = p[v.type + "_diagnosis_age"];
			var filled = diagnosis_age !== undefined && diagnosis_age !== '';
			// a disease without age ("" in the data): shown as the person's, kept when the editor saves
			var noage = diagnosis_age === '';
			rows[filled || noage ? 'filled' : 'empty'] += "<label class='nm-disease" + (filled || noage ? " nm-filled" : "") + "'>" +
			     "<i class='nm-dot' style='background:" + esc(v.colour) + "'></i>" +
			     "<span>" + esc(capitaliseFirstLetter(v.type.replace("_", " "))) + "</span>" +
			     "<input class='nm-input' id='id_" + esc(v.type) + "_diagnosis_age_0' max='110' min='0' name='" + esc(v.type) + "_diagnosis_age_0' type='" +
			     // the same disease twice ("56, 62") does not fit a number field
			     (filled && String(diagnosis_age).indexOf(',') >= 0 ? "text" : "number") + "' value='" + esc(filled ? diagnosis_age : "") + "'" +
			     (noage ? " data-noage='1' placeholder='?'" : "") + ">" +
			     "</label>";
		});
		h += rows.filled + rows.empty + "</div>";
		h += "<div class='nm-warn' id='id_dx_warn' role='alert' style='display:none'></div>";

		// other details (comment, name, date of birth…)
		var other = "";
		$.each(p, function(k, v) {
			// a genetic test ({type, result}) has its own box: shown as text here, it would be overwritten
			if(v !== null && typeof v === 'object') return;
			if($.inArray(k, exclude) == -1 && k.length > 0) {
				if(v === true || v === false) {
					// only the "…cancer" yes/no are saved (pedigree_form.save): the others are shown, read-only
					var ro = !/cancer2?$/.test(k);
					other += "<label class='nm-chip" + (ro ? " nm-ro" : "") + "'><input type='checkbox' id='id_" + esc(k) + "' name='" + esc(k) + "' value='" + v + "'" +
					         (v ? " checked" : "") + (ro ? " disabled" : "") + "><span>" + esc(otherLabel(k)) + "</span></label>";
				} else {
					other += "<label class='nm-field'><span>" + esc(otherLabel(k)) + "</span>" +
					         "<input class='nm-input' type='text' id='id_" + esc(k) + "' name='" + esc(k) + "' value='" + esc(v) + "'></label>";
				}
			}
	    });
		if(other)
			h += "<div class='nm-section'>" + esc(lang.ed_other) + "</div>" + other;
		h += "</div>";

		$('#node_properties').html(h);
		$('#node_properties').dialog('open');

		$('#id_more_info').on('click', function () {
			// added on the drawing a moment ago: the Id. of the person may have changed, the field has the one drawn
			if (window.NodeMenu) NodeMenu.close();
			openPersonInfoById($('#id_name').val());
		});
		// the sex of someone who has children: the partner and the children follow after the same question as in
		// the table (the family could not be drawn otherwise). Returns true when it is dealt with here.
		function changeSex(sex) {
			if (!window.tableTreeSync || !window.changeSexInRows) return false;
			var at = pedigree_util.getIdxByName(pedcache.current(opts), p.name);
			tableTreeSync.toTable();
			var rows = JSON.parse(JSON.stringify(hot.getSourceData()));
			var i = rows.findIndex(function (r) { return String(r.IndivID) === String(p.name); });
			if (i < 0) i = at;       // added on the drawing: its Id. became a number in the table
			var me = rows[i], parent = rows.some(function (r) { return String(r.FathID) === String(me.IndivID) || String(r.MothID) === String(me.IndivID); });
			function back() { $('#id_sex input').prop('checked', false).filter('[value="' + p.sex + '"]').prop('checked', true); }
			if (!parent) return false;
			if (sex === 'U') {
				back();
				$('#id_identity_warn').text(lang.ed_sex_parent).show();
				return true;
			}
			if (window.NodeMenu) NodeMenu.close();       // it would cover the question
			me.Sex = sex;
			var touched = changeSexInRows(rows, i);
			function done() { hot.loadData(rows); tableTreeSync.toTree(); widgets.refreshEditor(opts, me.IndivID); }
			if (touched.length) confirmSexChange(rows, i, touched, done, back);
			else done();
			return true;
		}
		// "Nom" and "Prénom", date of birth, age or year of death: read before they are saved. A value that cannot be
		// used (data "invalid") stays in its field with the reason; pedigree_form.save leaves the person's as it was.
		var civilBefore = p.civil_name || '';
		function readIdentity() {
			var warn = [], dead = $('#id_status input:checked').val() === '1';
			$('#id_age_label').text(dead ? lang.ed_age_death : lang.age);

			// "Nom Prénom" together is also the name while that one is a default name ("Index", "Père"), as in the table's box
			var civil = $.trim($('#id_civil_name').val()), name = $('#id_display_name').val();
			if (civil && civil !== name && (isDefaultName(name, {name: p.name}) || (civilBefore && name === civilBefore))) {
				$('#id_display_name').val(civil);
				$ed.dialog('option', 'title', civil);
			}
			civilBefore = civil;

			var typed = $.trim($('#id_dbirth').val()), born = readBirthDate(typed);
			if (typed && !born) warn.push(lang.ui_v_ddn);
			$('#id_dbirth').data('invalid', !!typed && !born);
			if (born) {
				$('#id_dbirth').val(born.date);
				$('#id_yob').val(born.year);
				if (!dead) $('#id_age').val(born.age);
			}

			// deceased: "2010" is the year of death, the age at death comes from the year of birth
			var death = parseInt($('#id_age').val(), 10), yob = parseInt($('#id_yob').val(), 10), bad = false;
			if (dead && death > 150) {
				if (isNaN(yob)) { bad = true; warn.push(lang.ed_death_needs_yob); }
				else if (death < yob || death - yob > 120 || death > new Date().getFullYear()) { bad = true; warn.push(lang.ed_death_year_bad); }
				else $('#id_age').val(death - yob);
			}
			$('#id_age').data('invalid', bad);
			$('#id_identity_warn').text(warn.join(' ')).toggle(warn.length > 0);
		}
		$('#node_properties .nm-name-part').on('input change', function() {
			$('#id_civil_name').val(joinCivilName($('#id_civil_last').val(), $('#id_civil_first').val())).data('edited', true);
			$('#id_civil_check').hide();
		}).on('change', function() {	// as they are kept: "DUPONT", "Marie"
			var parts = cleanCivilParts($('#id_civil_last').val(), $('#id_civil_first').val());
			$('#id_civil_last').val(parts.last); $('#id_civil_first').val(parts.first);
		});
		$('#id_civil_confirm').on('click', function() { $('#id_civil_last').trigger('change'); });
		$('#node_properties input[type=radio], #node_properties input[type=checkbox], #node_properties input[type=text], #node_properties input[type=number]').change(function() {
			readIdentity();
			if (this.name === 'sex' && this.value !== p.sex && changeSex(this.value)) return;
	    	pedigree_form.save(opts);
	    });
		$('#node_properties .nm-disease input').on('input change', function() {
			$(this).closest('.nm-disease').toggleClass('nm-filled', this.value !== '' || $(this).data('noage') === 1);
		});
		// warning: an age at diagnosis above the age (age at death if deceased); the values are kept
		function checkDiagnosisAges() {
			if (typeof diagnosisAboveAge !== 'function') return;
			var age = $('#id_age').val(), names = [];
			$('#node_properties .nm-disease').each(function () {
				var input = $(this).find('input'), bad = diagnosisAboveAge(input.val(), age).length > 0;
				$(this).toggleClass('nm-dx-over-age', bad);
				if (bad) names.push($(this).find('span').text() + ' (' + input.val() + ')');
			});
			$('#id_dx_warn').text(names.length ? lang.ui_v_dx_age + ' ' + names.join(', ') : '').toggle(names.length > 0);
		}
		// a living person's age fills in the year of birth and the reverse (as the table); saved
		// together on the change of the field typed in
		$('#id_age, #id_yob').on('input', function () {
			if (typeof linkedAgeYob !== 'function') return;
			var dead = $('#id_status input:checked').val() === '1',
			    isAge = this.id === 'id_age',
			    other = linkedAgeYob(isAge ? 'age' : 'yob', this.value, dead, new Date().getFullYear());
			// a full date of birth: kept with its own year and age, emptied when they change
			var born = readBirthDate($('#id_dbirth').val());
			if (born && isAge && !dead && String(born.age) === this.value) other = String(born.year);
			if (other !== null) $(isAge ? '#id_yob' : '#id_age').val(other);
			if (born && $('#id_yob').val() !== String(born.year) && !(isAge && (dead || other === null))) $('#id_dbirth').val('');
			checkDiagnosisAges();
		});
		$('#id_dbirth').on('input', function () {
			var born = typeof readBirthDate === 'function' ? readBirthDate(this.value) : null;
			if (!born) return;
			$('#id_yob').val(born.year);
			if ($('#id_status input:checked').val() !== '1') $('#id_age').val(born.age);
			checkDiagnosisAges();
		});
		$('#id_age, #node_properties .nm-disease input').on('input change', checkDiagnosisAges);
		checkDiagnosisAges();
		pedigree_form.update(opts);
		return;
    }

}(window.widgets = window.widgets || {}, jQuery));
