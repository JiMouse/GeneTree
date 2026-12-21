// GeneTree: the people of the drawing under the mouse (click, double-click, Ctrl+click to select several) and the
// editor of a person (written for GeneTree; it replaces pedigreejs's widgets, whose icons shown on hover, popup and
// line dragged between two people gave way to the floating menu, js/node-menu.js).
//
//   gtNodes.add(opts, node)          the events of the people drawn (node: their d3 selection)
//   gtNodes.editPerson(opts, d)      the editor of a person (d: node of the drawing), docked or floating
//   gtNodes.isDocked(opts)           the editor opens beside the drawing (opts.editor_dock), not in full screen
//   gtNodes.refreshEditor(opts, n)   the open editor shows the person n again (changed elsewhere)
(function(gtNodes, $) {

	gtNodes.add = function(opts, node) {
		var useMenu = gtNodes.usesMenu(opts);
		var selected = [];		// Ctrl+click: people moved together on the drawing (js/pedigree.js, add_move)
		ptree.selected_names = function() { return selected.map(function(d) { return d.data.name; }); };
		var people = node.filter(function(d) { return !d.data.hidden; });

		// the people selected shown (their box); one person: his/her floating menu and editor, as a click
		function show(many) {
			d3.selectAll('.indi_rect').style('opacity', 0);
			if(selected.length > 1 || many)
				d3.selectAll('.indi_rect').filter(function(x) { return selected.indexOf(x) >= 0; }).style('opacity', 0.5);
		}
		function open(d, g) {
			selected = [d];
			show(false);
			// the floating menu (and the editor docked beside the drawing), or the editor alone
			if(opts.edit) {
				if(useMenu) NodeMenu.open(opts, d, g);
				if(!useMenu || gtNodes.isDocked(opts)) gtNodes.editPerson(opts, d);
			}
		}
		// for the keyboard and the box (below): the drawing shown now
		gtNodes.current = {
			opts: opts,
			selected: function() { return selected.slice(); },
			select: function(list) { selected = list.slice(); show(true); },
			open: function(d) {
				var g = people.filter(function(x) { return x === d; }).node();
				if(g) open(d, g);
			},
			people: function() { return people.data(); }
		};
		if(opts.edit && !opts.preview) boxSelect(opts, people);

		// the box behind a person: shown under the mouse, and for the people selected
		node.filter(function(d) { return !d.data.hidden || opts.DEBUG; }).append('rect')
			.attr('class', 'indi_rect')
			.attr('rx', 6).attr('ry', 6)
			.attr('x', -0.75*opts.symbol_size).attr('y', -opts.symbol_size)
			.attr('width', (1.5*opts.symbol_size) + 'px').attr('height', (2*opts.symbol_size) + 'px')
			.style('stroke', 'black').style('stroke-width', 0.7).style('opacity', 0)
			.attr('fill', 'lightgrey');

		people.style('cursor', opts.edit ? 'pointer' : null)
			.on('click', function(d) {
				var e = d3.event;
				if(e.defaultPrevented) return;		// the end of a pan of the drawing or of a move of the person
				if(useMenu && NodeMenu.isLinking()) {	// "Lier à un conjoint existant": this click chooses the partner
					e.stopPropagation();
					NodeMenu.link(d);
					return;
				}
				var many = e.ctrlKey || e.metaKey || e.shiftKey;
				if(many) {
					var at = selected.indexOf(d);
					if(at < 0) selected.push(d); else selected.splice(at, 1);
					show(true);
				} else open(d, this);
			})
			.on('dblclick', function(d) {		// the editor at once, without zooming the drawing
				if(!opts.edit) return;
				d3.event.stopPropagation();
				d3.event.preventDefault();
				if(useMenu && !gtNodes.isDocked(opts)) NodeMenu.close();
				gtNodes.editPerson(opts, d);
			})
			.on('mouseover', function() {
				d3.event.stopPropagation();
				d3.select(this).select('rect').style('opacity', 0.2);
				d3.select(this).selectAll('.indi_details').style('opacity', 0);
			})
			.on('mouseout', function(d) {
				if(selected.indexOf(d) < 0) d3.select(this).select('rect').style('opacity', 0);
				d3.select(this).selectAll('.indi_details').style('opacity', 1);
			});
	};

	// Shift + drag on the drawing: a box; the people in it are added to the selection (as GenoTree does), to be moved
	// together or deleted with the Delete key
	function boxSelect(opts, people) {
		var svg = document.querySelector('#' + opts.targetDiv + ' > svg');
		if(!svg || svg.__gtBox) return;
		svg.__gtBox = true;
		var start = null, box = null;
		svg.addEventListener('mousedown', function(e) {
			if(!e.shiftKey || e.button || !gtNodes.current) return;
			e.preventDefault();
			start = {x: e.clientX, y: e.clientY};
			box = document.createElement('div');
			box.className = 'gt-select-box';
			document.body.appendChild(box);
		});
		window.addEventListener('mousemove', function(e) {
			if(!start) return;
			var x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY);
			box.style.left = x + 'px'; box.style.top = y + 'px';
			box.style.width = Math.abs(e.clientX - start.x) + 'px'; box.style.height = Math.abs(e.clientY - start.y) + 'px';
		});
		window.addEventListener('mouseup', function(e) {
			if(!start) return;
			var r = {x0: Math.min(start.x, e.clientX), x1: Math.max(start.x, e.clientX), y0: Math.min(start.y, e.clientY), y1: Math.max(start.y, e.clientY)};
			start = null;
			box.remove();
			if(r.x1 - r.x0 < 4 && r.y1 - r.y0 < 4) return;		// a click, not a box
			var cur = gtNodes.current, list = cur.selected();
			d3.selectAll('#' + cur.opts.targetDiv + ' .diagram > g').each(function(d) {
				if(!d || !d.data || d.data.hidden || d.data.no_children || list.indexOf(d) >= 0) return;
				var s = this.querySelector('path');
				if(!s) return;
				var b = s.getBoundingClientRect(), cx = b.x + b.width/2, cy = b.y + b.height/2;
				if(cx >= r.x0 && cx <= r.x1 && cy >= r.y0 && cy <= r.y1) list.push(d);
			});
			if(typeof NodeMenu !== 'undefined' && NodeMenu.close) NodeMenu.close();
			cur.select(list);
		});
	}

	// The keyboard on the drawing (as in GenoTree), when no field has the focus:
	//   Delete / Backspace   the people selected deleted (as the menu deletes: the index case and his/her ancestors kept)
	//   ↑ the father, Shift+↑ the mother, ↓ the first child (Shift+↓: all the children selected), ← → the brothers
	//   and sisters, in their order on the drawing: the person reached opens as by a click
	//   Esc                  the selection emptied
	$(document).on('keydown', function(e) {
		var cur = gtNodes.current, t = e.target;
		if(!cur || !cur.opts.edit || e.ctrlKey || e.metaKey || e.altKey) return;
		if(t && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) || t.isContentEditable)) return;
		if($('.ui-dialog:visible').not('.nm-docked').length) return;		// a window open (only the docked editor allowed)
		if(typeof NodeMenu !== 'undefined' && NodeMenu.isLinking && NodeMenu.isLinking()) return;
		if(!document.getElementById(cur.opts.targetDiv) || !$('#' + cur.opts.targetDiv).is(':visible')) return;
		var sel = cur.selected().filter(function(d) { return d.data && !d.data.hidden; });
		if(e.key === 'Escape' && sel.length > 1) { cur.select([]); return; }
		if(e.key === 'Delete' || e.key === 'Backspace') {
			if(!sel.length) return;
			e.preventDefault();
			var opts = cur.opts, dataset = ptree.copy_dataset(gtHistory.current(opts));
			if(typeof NodeMenu !== 'undefined' && NodeMenu.close) NodeMenu.close();
			ptree.delete_person(opts, dataset, sel.map(function(d) { return d.data.name; }), function(o, ds) {
				o.dataset = ds;
				ptree.rebuild(o);
				$(document).trigger('fhChange', [o]);
			});
			return;
		}
		if(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.key) < 0 || sel.length !== 1) return;
		var me = sel[0], ds = gtHistory.current(cur.opts), all = cur.people();
		var drawn = function(name) { return all.filter(function(d) { return d.data.name === name; })[0]; };
		var byX = function(list) { return list.map(function(p) { return drawn(p.name); }).filter(Boolean).sort(function(a, b) { return a.x - b.x; }); };
		var target = null;
		if(e.key === 'ArrowUp') {
			var pr = family.realParents(ds, family.get(ds, me.data.name));
			target = pr && drawn(pr[e.shiftKey ? 1 : 0]);
		} else if(e.key === 'ArrowDown') {
			var kids = byX(family.childrenOf(ds, me.data.name));
			if(e.shiftKey && kids.length) { e.preventDefault(); if(NodeMenu.close) NodeMenu.close(); cur.select(kids); return; }
			target = kids[0];
		} else {
			var p = family.get(ds, me.data.name), sibs = family.realParents(ds, p) ? byX(family.siblingsOf(ds, p).concat([p])) : [];
			var at = sibs.indexOf(me);
			target = at < 0 ? null : sibs[at + (e.key === 'ArrowLeft' ? -1 : 1)];
		}
		if(!target) return;
		e.preventDefault();
		cur.open(target);
	});

	// open the editor of a person (d: node of the drawing)
	gtNodes.editPerson = function(opts, d) {
		if(typeof opts.edit === 'function')
			opts.edit(opts, d);
		else
			openEditDialog(opts, d);
	};

	// consultand and carriers (js/person-form.js saves them as the switches: true, or absent)
	var MARKS = ['consultand', 'carrier', 'obligate'];
	var CHOICES = ['copy_number', 'gender_identity', 'donor_type'];	// lists of the editor (js/person-form.js)

	// the floating menu is used when the drawing can be edited, the page loads js/node-menu.js
	// and opts.node_menu is set (the tool page); otherwise a click opens the editor
	gtNodes.usesMenu = function(opts) {
		return !!(opts.edit && opts.node_menu && window.NodeMenu);
	};

	// the editor opens in a panel beside the drawing (opts.editor_dock: its selector), not in a
	// floating window; not in full screen, where only the drawing is shown
	gtNodes.isDocked = function(opts) {
		var fs = document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement;
		return !!(opts.editor_dock && $(opts.editor_dock).length && !fs);
	};

	// the person shown in the docked editor was deleted (or undone away): the panel closes
	$(document).on('fhChange', function(e, opts) {
		if (!opts || !gtNodes.isDocked(opts)) return;
		var $ed = $('#node_properties');
		if (!$ed.hasClass('ui-dialog-content') || !$ed.dialog('isOpen')) return;
		var name = $('#id_name').val();
		if (name && !family.get(gtHistory.current(opts) || [], name))
			$ed.dialog('close');
	});

	// the values of a person changed elsewhere (table, "Ajouter des informations…"): shown again in the open editor
	gtNodes.refreshEditor = function(opts, name) {
		var $ed = $('#node_properties');
		if (!$ed.hasClass('ui-dialog-content') || !$ed.dialog('isOpen')) return;
		var g = $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && String(this.__data__.data.name) === String(name);
		}).get(0);
		if (g) openEditDialog(opts, g.__data__);
		else $ed.dialog('close');
	};

	// the name of a disease of the legend in the language of the page ("Breast cancer", "Cancer du sein"), else its key
	function diseaseName(type) {
		var names = (typeof dicoD === 'function' ? dicoD() : {});
		return capitaliseFirstLetter(names[String(type).toLowerCase()] || String(type).replace(/_/g, ' '));
	}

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
    // The editor has the look of the floating menu (js/node-menu.js, css/drawing.css .nm-*):
    // the ids and names of its fields are those personForm.save (js/person-form.js) reads, every change is saved at once.
    function openEditDialog(opts, d) {
		var p = d.data;
		var anchor = $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && this.__data__.data.name === p.name;
		}).get(0);
		var docked = gtNodes.isDocked(opts);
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
		// "Nom" and "Prénom": saved by personForm.save once one of them is changed; id_civil_name: both together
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

		// sex and status: segmented buttons (the radios are kept, hidden, for personForm.save)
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

		// consultand (the person who consults, Bennett: an arrow on the right) and carriers (a dot; obligate: a ring),
		// as in GenoTree. Carrier and obligate carrier: one or the other.
		h += "<div class='nm-section'>" + esc(lang.ed_marks) + "</div><div class='nm-chips'>";
		MARKS.forEach(function (attr) {
			h += "<label class='nm-chip'><input type='checkbox' id='id_" + attr + "' name='" + attr + "' value='0'" +
			     (p[attr] ? " checked" : "") + "><span>" + esc(lang['ed_' + attr]) + "</span></label>";
		});
		h += "</div>";
		// the copy number of a carrier; gender identity and ART role (as in GenoTree), drawn beside the symbol
		function choice(key, values, cls) {
			var out = "<label class='nm-field " + (cls || '') + "'><span>" + esc(lang['ed_' + key]) + "</span><select class='nm-input' id='id_" + key + "' name='" + key + "'>" +
			          "<option value=''>" + esc(lang.ed_none) + "</option>";
			values.forEach(function (v) { out += "<option value='" + v + "'" + (p[key] === v ? " selected" : "") + ">" + esc(lang['ed_' + v]) + "</option>"; });
			return out + "</select></label>";
		}
		h += choice('copy_number', ['het', 'hom', 'compound_het'], 'nm-copy');
		h += "<div class='nm-grid2'>" + choice('gender_identity', ['TM', 'TF', 'NB', 'GNC']) + choice('donor_type', ['egg', 'sperm', 'embryo', 'surrogate']) + "</div>";

		// age at diagnosis
		var exclude = ["children", "name", "parent_node", "top_level", "id", "noparents",
			           "level", "age", "sex", "status", "display_name", "mother", "father",
			           "yob", "mztwin", "dztwin", "famid", "civil_name", "last_name", "first_name", "dbirth"];
		$.merge(exclude, switches);
		$.merge(exclude, MARKS);
		$.merge(exclude, CHOICES);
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
			     "<span>" + esc(diseaseName(v.type)) + "</span>" +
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
					// only the "…cancer" yes/no are saved (personForm.save): the others are shown, read-only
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
			var at = family.idx(gtHistory.current(opts) || [], p.name);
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
			function done() { hot.loadData(rows); tableTreeSync.toTree(); gtNodes.refreshEditor(opts, me.IndivID); }
			if (touched.length) confirmSexChange(rows, i, touched, done, back);
			else done();
			return true;
		}
		// "Nom" and "Prénom", date of birth, age or year of death: read before they are saved. A value that cannot be
		// used (data "invalid") stays in its field with the reason; personForm.save leaves the person's as it was.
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
		// a carrier or an obligate carrier, not both: the other box unticked before saving
		$('#id_carrier, #id_obligate').on('change', function() {
			if (this.checked) $(this.id === 'id_carrier' ? '#id_obligate' : '#id_carrier').prop('checked', false);
		});
		// the copy number: for a carrier (or a value already given)
		var copyShown = function () { $('#node_properties .nm-copy').toggle($('#id_carrier').is(':checked') || $('#id_obligate').is(':checked') || !!$('#id_copy_number').val()); };
		$('#id_carrier, #id_obligate').on('change', copyShown);
		copyShown();
		$('#node_properties select[name]').on('change', function() { personForm.save(opts); });
		$('#node_properties input[type=radio], #node_properties input[type=checkbox], #node_properties input[type=text], #node_properties input[type=number]').change(function() {
			readIdentity();
			if (this.name === 'sex' && this.value !== p.sex && changeSex(this.value)) return;
	    	personForm.save(opts);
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
		return;
    }

}(window.gtNodes = window.gtNodes || {}, jQuery));
