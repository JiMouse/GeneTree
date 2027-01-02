// GeneTree: the people of the drawing under the mouse (click, double-click, Ctrl+click to select several) and the
// editor of a person. Adding and deleting people: the floating menu, js/node-menu.js.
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

		// the box behind a person: shown under the mouse, and for the people selected. First in the group, under the
		// symbol and the texts: over them, it would take the mouse from the block of texts to move (js/pedigree.js)
		node.filter(function(d) { return !d.data.hidden || opts.DEBUG; }).insert('rect', ':first-child')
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
				// over the texts, what a drag moves is their block, outlined (css/drawing.css), not the person
				if($(d3.event.target).closest('.gt-labels[data-person]').length) return;
				d3.select(this).select('.indi_rect').style('opacity', 0.2);
			})
			.on('mouseout', function(d) {
				if(selected.indexOf(d) < 0) d3.select(this).select('.indi_rect').style('opacity', 0);
			});
	};

	// Shift + drag on the drawing: a box; the people in it are added to the selection, to be moved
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

	// The keyboard on the drawing, when no field has the focus:
	//   Delete / Backspace   the people selected deleted (as the menu deletes: the index case and his/her ancestors kept)
	//   ↑ the father, Shift+↑ the mother, ↓ the first child (Shift+↓: all the children selected), ← → the brothers
	//   and sisters, in their order on the drawing: the person reached opens as by a click
	//   Esc                  the editor of the person and the floating menu closed, the selection emptied (also from a
	//                        field of the editor: what is typed there is saved, js/person-form.js)
	$(document).on('keydown', function(e) {
		var cur = gtNodes.current, t = e.target;
		if(!cur || !cur.opts.edit || e.ctrlKey || e.metaKey || e.altKey) return;
		if(e.key === 'Escape') { escape(e, cur, t); return; }
		if(t && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) || t.isContentEditable)) return;
		if($('.ui-dialog:visible').not('.nm-docked').length) return;		// a window open (only the docked editor allowed)
		if(typeof NodeMenu !== 'undefined' && NodeMenu.isLinking && NodeMenu.isLinking()) return;
		if(!document.getElementById(cur.opts.targetDiv) || !$('#' + cur.opts.targetDiv).is(':visible')) return;
		var sel = cur.selected().filter(function(d) { return d.data && !d.data.hidden; });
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

	function escape(e, cur, t) {
		if(e.isDefaultPrevented() || $('.gt-colour-box').length) return;		// the box of a colour closes first
		if($('.ui-dialog:visible').not('.nm-editor').length) return;		// a window above
		if(typeof NodeMenu !== 'undefined' && NodeMenu.isLinking && NodeMenu.isLinking()) return;
		var $ed = $('#node_properties'), open = $ed.hasClass('ui-dialog-content') && $ed.dialog('isOpen');
		var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
		if(typing) {
			if(!open || !$.contains($ed.get(0), t)) return;		// another field of the page
			// a disease or a gene typed, not added yet: the field emptied first
			if($(t).is('.nm-dx-new, .nm-gene-new') && t.value) { t.value = ''; $(t).trigger('input'); return; }
			t.blur();		// its change is saved before the editor closes
			cur = gtNodes.current;
		}
		if(cur.selected().length) cur.select([]);
		if(open) $ed.dialog('close');
	}

	// open the editor of a person (d: node of the drawing)
	gtNodes.editPerson = function(opts, d) {
		if(typeof opts.edit === 'function')
			opts.edit(opts, d);
		else
			openEditDialog(opts, d);
	};

	// consultand, index case of the family and carriers (js/person-form.js saves them as the switches: true, or absent)
	var MARKS = ['consultand', 'index_case', 'carrier'];
	var PROOFS = ['', 'doc', 'said'];		// of a diagnosis: not said, report seen, told by the family
	var targetedNext = null;		// the person whose next variant typed was looked for alone ("Recherche ciblée")
	var REPEAT_GENES = /^(?:HTT|FMR1|AFF2|C9orf72|DMPK|CNBP|FXN|AR|ATXN\d+|ATN1|TBP|CACNA1A|JPH3|PPP2R2B|PABPN1|RFC1|FGF14|PHOX2B|CSTB|NOP56|ARX|NOTCH2NLC|HOXD13)$/;
	var testsOpen = {};		// the genetic tests whose details are shown: "<name>|<key>", "<name>|<key>|1" for the second variant of the gene
	var CHOICES = ['copy_number', 'gender_identity', 'donor_type'];	// lists of the editor (js/person-form.js)

	// the fields of the CanRisk form (js/indexWidgets.js); the genetic tests are objects
	var CANRISK_FORM = ['menarche', 'parity', 'first_birth', 'menopause', 'mdensity', 'tl', 'endo', 'ovary2', 'mast2', 'polyps_note', 'oc_use', 'alcohol',
		'mht_use', 'mht_use_yrs', 'mht_use_type', 'er_bc_pathology', 'pr_bc_pathology', 'her2_bc_pathology', 'ck14_bc_pathology', 'ck56_bc_pathology'];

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

	// the values of a person changed elsewhere (table, "Fiche détaillée") or by a button of the editor (a genetic test, a
	// disease…): shown again in the open editor, made again where it was scrolled to
	// typing: the field being typed in keeps the focus and what is typed, saved when it is left (the table drawn meanwhile)
	// a person in a sentence: the name entered, or the place in the family ("Mère")
	gtNodes.nameOf = function(p) { return p ? $.trim(p.civil_name || p.display_name || p.name || '') : ''; };

	gtNodes.refreshEditor = function(opts, name, typing) {
		var $ed = $('#node_properties');
		if (!$ed.hasClass('ui-dialog-content') || !$ed.dialog('isOpen')) return;
		var g = $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && String(this.__data__.data.name) === String(name);
		}).get(0);
		if (!g) { $ed.dialog('close'); return; }
		var field = document.activeElement;
		typing = typing && field && field.id && $.contains($ed.get(0), field) && /^(?:text|number|textarea)$/.test(field.type) ? field.id : null;
		var typed = typing && field.value !== field.defaultValue ? field.value : null;
		var top = $ed.scrollTop();
		openEditDialog(opts, g.__data__);
		$ed.scrollTop(top);
		if (typing && document.getElementById(typing)) {
			field = document.getElementById(typing);
			field.focus({preventScroll: true});
			if (typed !== null) {
				var changed = false;
				field.value = typed;
				if (field.setSelectionRange && field.type !== 'number') field.setSelectionRange(typed.length, typed.length);
				$(field).trigger('input').one('change', function () { changed = true; }).one('blur', function () { if (!changed) $(field).trigger('change'); });
			}
		}
	};

	// the buttons of oncology and NeuroDev, each hidden with its tab in the menu "Affichage"
	function showInfoTabs() {
		var shown = window.gtView ? gtView.tabs() : {canrisk: true, neurodev: true};
		$('#id_info_tabs button').each(function () { $(this).toggle(!!shown[$(this).attr('data-info-tab')]); });
		$('#id_info_part').toggle(shown.canrisk || shown.neurodev);
	}
	$(document).on('gtTabsChanged', showInfoTabs);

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

	// ---------- the sections of the editor, folded by a click on their title ----------
	// Kept in the browser, for everyone: with the diseases folded, what is below them is at hand for each person opened.
	// Folded, a section says how many things are filled in it, and still shows its warnings (css/drawing.css).
	// Kept for a section: true folded, false open. Nothing kept: open, but for the seldom used ones (SELDOM), folded while empty.
	// 'others_onco', 'others': the list of the diseases nobody of the family has, in cancer genetics and elsewhere; folded unless false.
	var FOLD_KEY = 'genetree_editor_folded', foldedNow = null;		// foldedNow: also when the browser keeps nothing
	var SELDOM = ['pregnancy', 'marks', 'measures'];
	var inSight = {name: null, parts: {}};		// the sections open for the person shown: not folded under the hand once emptied
	function foldedParts() {
		if (!foldedNow) {
			try { foldedNow = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { foldedNow = {}; }
		}
		return foldedNow;
	}
	function keepFolded(part, folded) {		// folded: true, false, or null for what is done without a choice
		var parts = foldedParts();
		if (folded === null) delete parts[part]; else parts[part] = folded;
		try { localStorage.setItem(FOLD_KEY, JSON.stringify(parts)); } catch (e) { /* for this page only */ }
	}
	// how many things are filled in a section
	function filledIn($part) {
		return $part.find('.nm-disease.nm-filled, .nm-gene, input:checkbox:checked').length +
			$part.find('.nm-measure, .nm-twin-type, select[name], .nm-field > input[type=text][name]').filter(function () { return this.value !== ''; }).length;
	}
	// nothing in it to be seen: the box of the consultand, ticked and locked, is said by the arrow of the drawing
	function isEmpty($part) { return filledIn($part) === $part.find('#id_proband:checked').length && !$part.find('.nm-consultand').length; }
	function setFolded($title, folded) {
		var $part = $title.next('.nm-part'), part = $title.attr('data-part');
		inSight.parts[part] = !folded;
		$part.toggleClass('nm-folded', folded);
		$title.children('.nm-fold').attr('aria-expanded', String(!folded));
		$title.find('.nm-fold-n').text((folded && part !== 'identity' && filledIn($part)) || '');
	}
	// each title becomes a button, what follows it (up to the next title) the part it shows or hides
	function foldSections(name) {
		if (inSight.name !== name) inSight = {name: name, parts: {}};
		$('#person_details .nm-section').each(function () {
			var $title = $(this), part = $title.attr('data-part'), id = 'id_part_' + part;
			$title.nextUntil('.nm-section').wrapAll("<div class='nm-part' id='" + id + "'></div>");
			$title.wrapInner("<span></span>").wrapInner("<button type='button' class='nm-fold' aria-controls='" + id + "'></button>");
			$title.children('.nm-fold').append("<b class='nm-fold-n'></b><i class='fa fa-chevron-down' aria-hidden='true'></i>").on('click', function () {
				var $part = $title.next('.nm-part'), fold = !$part.hasClass('nm-folded'), usual = SELDOM.indexOf(part) >= 0 && isEmpty($part);
				keepFolded(part, fold === usual ? null : fold);
				setFolded($title, fold);
			});
			var kept = foldedParts()[part];
			setFolded($title, typeof kept === 'boolean' ? kept : SELDOM.indexOf(part) >= 0 && !inSight.parts[part] && isEmpty($title.next('.nm-part')));
		});
		$('#person_details .nm-dx-more').on('toggle', function () { keepFolded($(this).attr('data-list'), this.open ? false : null); });
	}
	// a field of a folded section is asked for (floating menu, "Ajouter une pathologie"): the section opened
	gtNodes.unfold = function(part) {
		$('#person_details .nm-section[data-part="' + part + '"] .nm-fold[aria-expanded="false"]').trigger('click');
	};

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
		    closeOnEscape: false,		// Esc: the keyboard of the drawing, above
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
		    close: function () { visit = null; if (docked && window.PedigreeArea) PedigreeArea.dock(false); }
		});

		// the mode HPO: what is for cancer genetics only is not shown, unless it is filled in
		var oncoBox = document.getElementById('myCheckOnco'), onco = !oncoBox || oncoBox.checked;
		var oncoFilled = Object.keys(p).some(function (k) { return p[k] !== '' && p[k] != null && /_bc_pathology$|^(?:menarche|first_birth|oc_use|mht_use|mht_use_type|alcohol|menopause|mdensity|tl|endo|surgeries|tumours|polyps_note|ashkenazi)$/.test(k); });
		var h = "<div id='person_details' class='nm-form'>";

		// oncology (risk factors, genes, pathology, operations; "canrisk") and NeuroDev: the two parts of the detailed form (js/indexWidgets.js),
		// a button each
		if (docked && window.openPersonInfoById) {
			h += "<div id='id_info_part'><div class='nm-section nm-first' data-part='more'>" + esc(lang.ed_more) + "</div><div class='nm-info-tabs' id='id_info_tabs'>";
			[['canrisk', 'fa-stethoscope', lang.ed_tab_canrisk, lang.ed_tab_canrisk_hint],
			 ['neurodev', 'fa-child', lang.neurodevTab, lang.ed_tab_neurodev_hint]].forEach(function (b) {
				if (b[0] === 'canrisk' && !onco && !oncoFilled) return;
				h += "<button type='button' class='nm-btn nm-edit' data-info-tab='" + b[0] + "' title='" + esc(b[3]) + "'>" +
				     "<i class='fa " + b[1] + "' aria-hidden='true'></i><span>" + esc(b[2]) + "</span></button>";
			});
			h += "</div></div>";
		}

		// identity
		h += "<div class='nm-section" + (docked && window.openPersonInfoById ? "" : " nm-first") + "' data-part='identity'>" + esc(lang.ed_identity) + "</div>";
		// (the Id. beside the name: a line less above the diseases)
		h += "<div class='nm-grid2 nm-name-id'><label class='nm-field'><span>" + esc(lang.ed_tree_name) + "</span>" +
		     "<input class='nm-input' type='text' id='id_display_name' name='display_name' value='" + esc(p.display_name) + "'></label>" +
		     "<label class='nm-field nm-muted'><span>" + esc(lang.ed_id) + "</span>" +
		     "<input class='nm-input' type='text' id='id_name' name='name' value='" + esc(p.name) + "'></label></div>";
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
		var worked = p.yob && String(p.yob_from_age || '') === String(p.yob) && !p.dbirth;		// a year nobody gave
		h += "<div class='nm-grid3 nm-when'><label class='nm-field'><span>" + esc(lang.ui_dbirth) + "</span>" +
		     "<input class='nm-input' type='text' id='id_dbirth' name='dbirth' placeholder='" + esc(lang.ed_dbirth_hint) + "' value='" + esc(p.dbirth) + "'></label>";
		h += "<div class='nm-field'><label class='nm-field nm-age'><span id='id_age_label'>" + esc(String(p.status) === '1' ? lang.ed_age_death : lang.age) + "</span>" +
		     "<input class='nm-input' type='" + (isNumber(p.age) ? "number" : "text") + "' id='id_age' min='0' max='2100' name='age' value='" + esc(p.age) + "'>" +
		     "</label><label class='nm-about'><input type='checkbox' id='id_age_about'" + (typeof isAboutAge === 'function' && isAboutAge(p) ? " checked" : "") + "><span>" + esc(lang.ed_age_about) + "</span></label></div>" +
		     "<label class='nm-field'><span>" + esc(lang.yob) + "</span>" +
		     "<input class='nm-input" + (worked ? " nm-worked' title='" + esc(lang.ed_yob_worked) : '') + "' type='" + (isNumber(p.yob) ? "number" : "text") + "' id='id_yob' min='1900' max='2050' name='yob' value='" + esc(p.yob) + "'></label>" +
		     "</div>";
		h += "<div class='nm-warn' id='id_identity_warn' role='alert' style='display:none'></div>";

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
		// several people in one symbol (Bennett 2022): not for someone who has a partner, a child, a twin (js/family.js, canGroup)
		var people_ = gtHistory.current(opts) || opts.dataset || [], single = family.get(people_, p.name) || p;
		if (family.canGroup(people_, single) || family.groupSize(single) !== 1)
			h += "<label class='nm-field' id='id_count_row' title='" + esc(lang.ed_count_title) + "'><span>" + esc(lang.ed_count) + "</span>" +
			     "<input class='nm-input nm-own' type='text' id='id_count' maxlength='2' autocomplete='off' placeholder='1' value='" + esc(family.groupSize(single) === 1 ? '' : family.groupSize(single)) + "'></label>" +
			     "<div class='nm-warn' id='id_count_warn' role='alert' style='display:none'></div>";
		h += "<label class='nm-field'><span>" + esc(lang.ui_f_comment) + "</span>" +
		     "<textarea class='nm-input nm-comment' id='id_comment' name='comment' rows='1'>" + esc(p.comment) + "</textarea></label>";

		// diseases, just under the identity: any disease added here in one step (the field below), the person's
		// diseases first, then the others of the legend
		var exclude = ["children", "name", "parent_node", "top_level", "id", "noparents",
			           "level", "age", "sex", "status", "display_name", "mother", "father",
			           "yob", "mztwin", "dztwin", "utwin", "famid", "civil_name", "last_name", "first_name", "dbirth", "comment", "death_cause", "count"];
		h += "<div class='nm-section' data-part='diseases'>" + esc(lang.ed_diseases) + "</div>";
		// the window "Phénotype HPO", outside cancer genetics (there, its button is in the floating menu only)
		if (docked && !onco && window.GeneTreePhenotypeUI) {
			var signs = ((p.phenotype || {}).hpo || []).length + ((p.phenotype || {}).diseases || []).length;
			h += "<button type='button' class='nm-btn nm-edit nm-hpo' id='id_hpo' title='" + esc(lang.ed_hpo_hint) + "'><i class='fa fa-stethoscope' aria-hidden='true'></i><span>" +
			     esc(lang.ed_hpo) + (signs ? " (" + signs + ")" : "") + "</span></button>";
		}
		// fields without a name: neither read by personForm.read nor saved by the change of a field (see below)
		h += "<div class='nm-dx-add'>" +
		     "<input class='nm-input nm-dx-new' type='text' id='id_dx_new' list='id_dx_list' autocomplete='off' maxlength='80'" +
		     " placeholder='" + esc(lang.ed_dx_new) + "' title='" + esc(lang.ed_dx_hint) + "' aria-label='" + esc(lang.nm_disease) + "'>" +
		     "<input class='nm-input nm-dx-new' type='number' id='id_dx_new_age' min='0' max='2100' placeholder='" + esc(lang.ed_dx_age) + "'" +
		     " aria-label='" + esc(lang.diagnosticAge) + "'>" +
		     "<button type='button' class='nm-btn' id='id_dx_add' title='" + esc(lang.ed_dx_add) + "' aria-label='" + esc(lang.ed_dx_add) + "'>" +
		     "<i class='fa fa-plus' aria-hidden='true'></i></button>" +
		     "<datalist id='id_dx_list'></datalist></div>";
		h += "<div class='nm-warn' id='id_dx_new_warn' role='alert' style='display:none'></div>";
		h += "<div class='nm-diseases'>";
		// the diseases of the legend that nobody of the family has: folded under one line (the field above adds them too)
		var rows = {filled: '', family: '', empty: ''}, fills = ptree.fills(opts), people = gtHistory.current(opts) || opts.dataset || [],
		    others = typeof storyOnco !== 'function' || storyOnco(people) ? 'others_onco' : 'others', folded = 0;
		// the colour of the disease, or its pattern: a click changes it (js/disease-colour.js)
		function dot(v, name) {
			var at = patterns().indexOf(fills[v.type]), label = esc((lang.colour_of || '') + ' ' + name);
			return "<button type='button' class='nm-dot nm-dot-btn' data-type='" + esc(v.type) + "' title='" + esc(lang.colour_change) + "' aria-label='" + label + "'" +
			       (at < 0 ? " style='background:" + esc(v.colour) + "'></button>" :
			                 "><svg aria-hidden='true'><rect width='100%' height='100%' fill='" + patternsId()[at] + "'></rect></svg></button>");
		}
		// where the diagnosis comes from: the report was seen ("*" on the drawing, Bennett), or told by the family; a click changes it
		function proofButton(type, proof, name) {
			var kind = PROOFS.indexOf(proof) > 0 ? proof : '', say = lang['ed_proof_' + (kind || 'none')];
			return "<button type='button' class='gt-icon-btn nm-dx-proof" + (kind ? " nm-proof-" + kind : "") + "' data-type='" + esc(type) + "' data-proof='" + kind + "'" +
			       " title='" + esc(say + '. ' + lang.ed_proof_hint) + "' aria-label='" + esc(name + ' : ' + say) + "'><i class='fa " +
			       ({doc: 'fa-file-text', said: 'fa-comment-o'}[kind] || 'fa-file-o') + "' aria-hidden='true'></i></button>";
		}
		var cancers = typeof onco_full === 'function' ? onco_full() : [], onlyCancers = true;
		$.each(opts.diseases, function(k, v) {
			exclude.push(v.type+"_diagnosis_age");
			var diagnosis_age = p[v.type + "_diagnosis_age"];
			var filled = diagnosis_age !== undefined && diagnosis_age !== '';
			// a disease without age ("" in the data): shown as the person's, kept when the editor saves
			var noage = diagnosis_age === '';
			var name = diseaseName(v.type), mine = filled || noage;
			var had = !mine && people.some(function (q) { return (v.type + '_diagnosis_age') in q; }), fold = !mine && !had;
			if (fold && !onco && cancers.indexOf(v.type) >= 0) return;		// outside cancer genetics, the cancers nobody has are not listed (the field above adds them)
			if (fold) { folded++; if (cancers.indexOf(v.type) < 0) onlyCancers = false; }
			rows[mine ? 'filled' : had ? 'family' : 'empty'] += "<label class='nm-disease" + (mine ? " nm-filled" : "") + "'>" +
			     dot(v, name) +
			     "<span>" + esc(name) + "</span>" +
			     "<input class='nm-input' id='id_" + esc(v.type) + "_diagnosis_age_0' max='2100' min='0' name='" + esc(v.type) + "_diagnosis_age_0' type='" +
			     // the same disease twice ("56, 62") or an age in words ("vers 50") does not fit a number field: it would
			     // look empty, and the disease was erased when the editor saved
			     (filled && !isNumber(diagnosis_age) ? "text" : "number") + "' value='" + esc(filled ? diagnosis_age : "") + "'" +
			     (noage ? " data-noage='1' placeholder='?'" : "") + ">" +
			     (mine ? proofButton(v.type, p[v.type + '_diagnosis_proof'], name) : '') +
			     // a disease of the person, with or without an age: taken off in one click
			     (mine ? "<button type='button' class='gt-icon-btn nm-dx-del' data-type='" + esc(v.type) + "'" +
			             " title='" + esc(lang.ed_dx_remove + ' : ' + name) + "' aria-label='" + esc(lang.ed_dx_remove + ' : ' + name) + "'>" +
			             "<i class='fa fa-times' aria-hidden='true'></i></button>" : "<i class='nm-dx-del-space'></i>") +
			     "</label>";
		});
		h += rows.filled + rows.family + (folded ? "<details class='nm-dx-more' data-list='" + others + "'" + (foldedParts()[others] === false ? " open" : "") + "><summary>" + esc((onlyCancers ? lang.ed_dx_others_onco : lang.ed_dx_others).replace('{n}', folded)) + "</summary>" + rows.empty + "</details>" : "") + "</div>";
		h += "<div class='nm-warn' id='id_dx_warn' role='alert' style='display:none'></div>";

		// said to have no disease, or explored with a normal result (family.saidHealthy): not for someone who has one
		var ill = !!rows.filled || ((p.phenotype || {}).hpo || []).some(function (t) { return t.status === 'present'; });
		exclude.push('no_disease', 'no_cancer', 'normal_workup', 'normal_workup_age', 'normal_workup_type');
		h += "<div class='nm-chips nm-healthy' role='group' aria-label='" + esc(lang.ed_healthy) + "' title='" + esc(lang.ed_healthy_hint) + "'>";
		(ill ? ['normal_workup'] : ['no_disease'].concat(others === 'others_onco' || p.no_cancer ? ['no_cancer'] : [], ['normal_workup'])).forEach(function (k) {
			if (ill && !p[k]) return;		// (a disease found after a normal work-up: what was entered stays in view)
			h += "<label class='nm-chip'><input type='checkbox' id='id_" + k + "' name='" + k + "' value='0'" + (p[k] ? " checked" : "") + "><span>" + esc(lang['ed_' + k]) + "</span></label>";
		});
		h += "</div><div class='nm-grid2' id='id_workup'" + (p.normal_workup ? "" : " style='display:none'") + ">" +
		     "<label class='nm-field'><span>" + esc(lang.ed_workup_age) + "</span><input class='nm-input' type='number' min='0' max='120' id='id_normal_workup_age' name='normal_workup_age' value='" + esc(p.normal_workup_age) + "'></label>" +
		     "<label class='nm-field'><span>" + esc(lang.ed_workup_type) + "</span><input class='nm-input' type='text' maxlength='80' id='id_normal_workup_type' name='normal_workup_type' placeholder='" + esc(lang.ed_workup_type_ph) + "' value='" + esc(p.normal_workup_type) + "'></label></div>";

		// pregnancy and adoption: chips
		var switches = ["adopted_in", "adopted_out", "miscarriage", "stillbirth", "termination", "ectopic", "ongoing", "only_child"];
		h += "<div class='nm-section' data-part='pregnancy'>" + esc(lang.ed_pregnancy) + "</div><div class='nm-chips'>";
		for(var iswitch=0; iswitch<switches.length; iswitch++){
			var attr = switches[iswitch];
			h += "<label class='nm-chip'><input type='checkbox' id='id_" + attr + "' name='" + attr + "' value='0'" +
			     ((attr === 'ongoing' ? family.isPregnancy(gtHistory.current(opts) || opts.dataset || [], p) : p[attr]) ? " checked" : "") + "><span>" + esc(switches_fr[iswitch]) + "</span></label>";
		}
		h += "</div><div class='nm-warn' id='id_adopted_warn' role='alert' style='display:none'></div>";

		// consultand (the person seen: an arrow), index case of the family (an arrow with a P) and carriers (half of the
		// symbol hatched).
		h += "<div class='nm-section' data-part='marks'>" + esc(lang.ed_marks) + "</div><div class='nm-chips'>";
		// one box for the consultands: the one whom the files and the letters are about ("proband") cannot be unticked, only changed
		var index = p.proband === true || p.proband === 'true';
		if (window.askConsultand) {
			exclude.push('proband');
			if (index) h += "<label class='nm-chip nm-ro'><input type='checkbox' id='id_proband' checked disabled><span>" + esc(lang.ed_consultand) + "</span></label>";
		}
		MARKS.forEach(function (attr) {
			if (attr === 'consultand' && index && window.askConsultand) return;
			h += "<label class='nm-chip'" + (lang['ed_' + attr + '_hint'] ? " title='" + esc(lang['ed_' + attr + '_hint']) + "'" : '') + "><input type='checkbox' id='id_" + attr + "' name='" + attr + "' value='0'" +
			     (p[attr] ? " checked" : "") + "><span>" + esc(lang['ed_' + attr]) + "</span></label>";
		});
		h += "</div>";
		// seen with someone else: whom the files and the letters are about
		var seen = window.askConsultand ? (gtHistory.current(opts) || opts.dataset || []).filter(function (q) { return q.proband || q.consultand; }) : [];
		if (seen.length > 1 && (index || p.consultand)) {
			var first = seen.filter(function (q) { return q.proband; })[0];
			h += "<div class='nm-consultand'>" + esc(index ? lang.ed_letters_own : lang.ed_letters_of.replace('{name}', function () { return gtNodes.nameOf(first); })) +
			     (index ? "" : " <button type='button' class='nm-btn' id='id_first_consultand'>" + esc(lang.ed_letters_take) + "</button>") + "</div>";
		}
		// the copy number of a carrier; gender identity and ART role, drawn beside the symbol
		function choice(key, values, cls) {
			var out = "<label class='nm-field " + (cls || '') + "'><span>" + esc(lang['ed_' + key]) + "</span><select class='nm-input' id='id_" + key + "' name='" + key + "'>" +
			          "<option value=''>" + esc(lang.ed_none) + "</option>";
			values.forEach(function (v) { out += "<option value='" + v + "'" + (p[key] === v ? " selected" : "") + ">" + esc(lang['ed_' + v]) + "</option>"; });
			return out + "</select></label>";
		}
		h += choice('copy_number', ['het', 'hom', 'compound_het'], 'nm-copy');
		h += "<div class='nm-grid2'>" + choice('gender_identity', ['TM', 'TF', 'NB', 'GNC']) + choice('donor_type', ['egg', 'sperm', 'embryo', 'surrogate']) + "</div>";
		// with a gender identity, the sex above is the one assigned at birth (CanRisk reads it); a trans man entered as a man: to be corrected
		h += "<div class='nm-assigned' id='nm_assigned' role='status'></div>";

		// the couples of the person: divorced or separated (Bennett: two strokes on the line of the
		// couple), consanguineous (a double line). A couple related in the tree is consanguineous without the box.
		var ds = gtHistory.current(opts) || opts.dataset || [];
		var mates = gtNodes.partnersOf(ds, p.name);
		if (mates.length) {
			h += "<div class='nm-section' data-part='couples'>" + esc(lang.ed_couples) + "</div>";
			mates.forEach(function (q) {
				var auto = family.consanguineous(ds, p.name, q.name), none = family.sameSex(ds, p.name, q.name) ? null : family.noChildrenOf(ds, p.name, q.name);
				h += "<div class='nm-couple' data-partner='" + esc(q.name) + "'><span class='nm-couple-name'>" + esc(q.display_name || q.name) + "</span>" +
				     "<label class='nm-chip'><input type='checkbox' class='nm-couple-box' data-field='divorced'" +
				     (gtNodes.coupleFlag(ds, p.name, q.name, 'divorced') ? " checked" : "") + "><span>" + esc(lang.ed_divorced) + "</span></label>" +
				     "<label class='nm-chip" + (auto ? " nm-ro" : "") + "'" + (auto ? " title='" + esc(lang.ed_consang_auto) + "'" : "") + ">" +
				     "<input type='checkbox' class='nm-couple-box' data-field='consanguineous'" +
				     (auto || gtNodes.coupleFlag(ds, p.name, q.name, 'consanguineous') ? " checked" : "") + (auto ? " disabled" : "") +
				     "><span>" + esc(lang.ed_consanguineous) + "</span></label>" +
				     // a couple with no children (Bennett 2022): an infertility or not, and the reason, under the bar
				     (none ? "<label class='nm-chip'><input type='checkbox' class='nm-own nm-infertility'" + (none.infertility ? " checked" : "") + "><span>" + esc(lang.ed_infertility) + "</span></label>" +
				      "<input type='text' class='nm-input nm-own nm-nochild-why' maxlength='60' autocomplete='off' aria-label='" + esc(lang.ed_nochild_why) + "' placeholder='" + esc(lang.ed_nochild_why) + "' value='" + esc(none.comment) + "'>" : "") + "</div>";
			});
		}

		// twins: a brother or a sister of the family made a twin, or no longer (the Option column of the table)
		var me = family.get(ds, p.name), sibs = me && !me.no_children ? family.siblingsOf(ds, me).filter(function (q) { return !q.no_children && !q.hidden; }) : [];
		if (sibs.length) {
			h += "<div class='nm-section' data-part='twins'>" + esc(lang.ed_twins) + "</div>";
			sibs.forEach(function (q) {
				var now = family.TWINS.filter(function (k) { return family.twinOf(me, q, k); })[0] || '', who = q.display_name || q.name;
				h += "<label class='nm-twin'><span>" + esc(who) + "</span><select class='nm-input nm-twin-type' data-sibling='" + esc(q.name) + "'" +
				     " aria-label='" + esc(lang.ed_twins + ' : ' + who) + "'>";
				[''].concat(family.TWINS).forEach(function (k) {
					h += "<option value='" + k + "'" + (k === now ? " selected" : "") + ">" + esc(lang['ed_twin_' + (k || 'none')]) + "</option>";
				});
				h += "</select></label>";
			});
			h += "<div class='nm-warn' id='id_twin_warn' role='alert' style='display:none'></div>";
		}

		// height, weight and head circumference, with their standard deviations (js/biometry-core.js) on the day they
		// were measured. hgt and wgt are those of the CanRisk tab.
		h += "<div class='nm-section' data-part='measures'>" + esc(lang.ed_measures) + "</div><div class='nm-grid3' id='id_measures'>";
		[['hgt', lang.ed_hgt, 30, 230], ['wgt', lang.ed_wgt, 0.3, 300], ['hc', lang.ed_hc, 20, 70]].forEach(function (m) {
			h += "<label class='nm-field'><span>" + esc(m[1]) + "</span>" +
			     "<input class='nm-input nm-measure' type='number' step='any' id='id_" + m[0] + "' name='" + m[0] + "' min='" + m[2] + "' max='" + m[3] + "' value='" + esc(p[m[0]]) + "'>" +
			     "<b class='nm-ds' data-for='" + m[0] + "'></b></label>";
		});
		h += "</div><label class='nm-field' id='id_measured_row'><span>" + esc(lang.ed_measured_on) + "</span>" +
		     "<input class='nm-input' type='date' id='id_measured_on' value='" + esc(p.measured_on) + "'></label>" +
		     "<div class='nm-ds-note' id='id_measured_note' role='status'></div><div class='nm-ds-note' id='id_ds_note'></div>" +
		     (window.gtGrowth ? "<button type='button' class='nm-btn' id='id_growth'><i class='fa fa-line-chart' aria-hidden='true'></i> " + esc(lang.ed_growth) +
		      (gtMeasures.visits(p).length > 1 ? " (" + gtMeasures.visits(p).length + ")" : "") + "</button>" : "");
		$.merge(exclude, ['hgt', 'wgt', 'hc', 'bmi', 'measured_on']);

		// genetic tests: any gene, its test (S: the whole gene searched, T: only a known variant looked for, as in the CanRisk file) and its result (P, N).
		// The genes of CanRisk are the same tests as in the box "Fiche détaillée" (key "<gene>_gene_test")
		var tests = gtTests.entries(p);
		function testId(t) { return p.name + '|' + t.key + (t.n ? '|' + t.n : ''); }
		function choices(list, prefix, cur) {
			return list.map(function (v) { return "<option value='" + v + "'" + (String(cur || '') === String(v) ? " selected" : "") + ">" + esc(lang[prefix + v]) + "</option>"; }).join('');
		}
		// the variant, its class, the technique, the year, the number of repeats: one line when folded
		function geneDetails(t) {
			var text = gtTests.details(t.t), x = t.t;
			if (!testsOpen[testId(t)]) return text ? "<button type='button' class='nm-gene-said nm-gene-edit' title='" + esc(lang.gt_edit) + "'>" + esc(text) + "</button>" : '';
			var field = function (name, label, input) { return "<label class='nm-field'><span>" + esc(label) + "</span>" + input + "</label>"; };
			var text_in = function (name, max, hint) { return "<input type='text' class='nm-input nm-own nm-gene-field' data-field='" + name + "' maxlength='" + max + "' autocomplete='off' placeholder='" + esc(hint) + "' value='" + esc(x[name]) + "'>"; };
			var list_in = function (name, values, prefix) { return "<select class='nm-input nm-gene-field' data-field='" + name + "'><option value=''>" + esc(lang.ed_none) + "</option>" + choices(values, prefix, x[name]) + "</select>"; };
			// the number of repeats: of the genes where it is what is measured, or once one is known
			var repeats = x.repeats || x.method === 'repeats' || REPEAT_GENES.test(t.gene);
			return "<div class='nm-gene-details'>" + field('variant', lang.gt_variant, text_in('variant', 160, 'c.…')) +
			       "<div class='nm-grid2'>" + field('acmg', lang.gt_acmg, list_in('acmg', [5, 4, 3, 2, 1], 'gt_acmg_')) + field('method', lang.gt_method, list_in('method', gtTests.METHODS, 'gt_method_')) +
			       (x.method === 'panel' ? "</div>" + field('panel', lang.gt_panel, panelInput('nm-gene-field', x.panel)) + "<div class='nm-grid2'>" : '') +
			       field('year', lang.gt_year, text_in('year', 4, '')) + (repeats ? field('repeats', lang.gt_repeats_label, text_in('repeats', 20, '17/42')) : '') + "</div>" +
			       field('note', lang.gt_remark, text_in('note', 200, '')) + "</div>";
		}
		// the variant opened in variant-toolbox, another site, when it can read it
		function toolboxLink(t) {
			var site = gtTests.toolboxUrl(t.gene, t.t);
			return site ? "<a class='gt-toolbox' href='" + esc(site) + "' target='_blank' rel='noopener noreferrer' title='" + esc(lang.gt_toolbox_hint) + "'>" + esc(lang.gt_toolbox) + " <i class='fa fa-external-link' aria-hidden='true'></i></a>" : '';
		}
		// which panel, and where: "sein-ovaire, Nancy"; those already typed in the family are offered
		function panelInput(cls, value, label) {
			return "<input type='text' class='nm-input nm-own " + cls + "' data-field='panel' list='id_panel_list' maxlength='80' autocomplete='off' placeholder='" + esc(label ? lang.gt_panel_hint : '') + "'" +
			       (label ? " aria-label='" + esc(label + ' : ' + lang.gt_panel) + "'" : '') + " value='" + esc(value) + "'>";
		}
		h += "<datalist id='id_panel_list'>" + gtTests.panels(people).map(function (v) { return "<option value='" + esc(v) + "'></option>"; }).join('') + "</datalist>";
		h += "<div class='nm-section' data-part='genes'>" + esc(lang.ed_gene_tests) + "</div><div class='nm-genes'>";
		tests.forEach(function (t) {
			var opt = function (v, label, cur) { return "<option value='" + v + "'" + (cur === v ? " selected" : "") + ">" + esc(label) + "</option>"; };
			var open = !!testsOpen[testId(t)], targeted = t.type === 'T', found = {yes: 'P', no: 'N', W: 'W', '-': '-'}[gtTests.foundIn(t.t)];
			h += "<div class='nm-gene' data-gene='" + esc(t.key) + "' data-n='" + t.n + "'><span class='nm-gene-name'>" + esc(t.gene) + "</span>" +
			     "<select class='nm-input nm-gene-type' aria-label='" + esc(lang.ed_gene_type) + "'>" + opt('-', lang.ed_gene_type_unknown, t.type) +
			     opt('S', lang.ed_gene_type_S, t.type) + opt('T', lang.ed_gene_type_T, t.type) + "</select>" +
			     "<select class='nm-input nm-gene-result' aria-label='" + esc(lang.ed_gene_result) + "'>" + opt('-', lang.ed_gene_result_unknown, targeted ? found : t.result) +
			     // a variant looked for is there or not; its class says the rest
			     (targeted ? ['P', 'N', 'W'].map(function (v) { return opt(v, lang['gt_found_' + {P: 'yes', N: 'no', W: 'W'}[v]], found); })
			               : ['P', 'V', 'N', 'W'].map(function (v) { return opt(v, lang['ed_gene_result_' + v], t.result); })).join('') + "</select>" +
			     "<button type='button' class='gt-icon-btn nm-gene-more' aria-expanded='" + open + "' title='" + esc(open ? lang.gt_edit_close : lang.gt_edit) + "' aria-label='" + esc((open ? lang.gt_edit_close : lang.gt_edit) + ' : ' + t.gene) + "'>" +
			     "<i class='fa " + (open ? 'fa-chevron-up' : 'fa-pencil') + "' aria-hidden='true'></i></button>" +
			     "<button type='button' class='gt-icon-btn nm-gene-del' title='" + esc(lang.ed_dx_remove + ' : ' + t.gene) + "' aria-label='" + esc(lang.ed_dx_remove + ' : ' + t.gene) + "'>" +
			     "<i class='fa fa-times' aria-hidden='true'></i></button>" + geneDetails(t) + toolboxLink(t) + "</div>";
		});
		// the variants known in the family, not looked for yet in this person: one click each
		var known = gtTests.toLookFor(people, p.name);
		if (known.length) h += "<div class='nm-known'><span class='nm-known-title'>" + esc(lang.gt_known) + "</span>" + known.map(function (v, n) {
			var name = v.symbol + ' ' + gtTests.shortVariant(v.variant);
			return "<div class='nm-known-row' data-known='" + n + "' role='group' aria-label='" + esc(name) + "'><span class='nm-known-name' title='" + esc(v.symbol + ' ' + v.variant) + "'><b>" + esc(v.symbol) + "</b> " + esc(gtTests.shortVariant(v.variant)) +
			       (v.acmg ? " <small>" + esc(lang.gt_class.replace('{n}', v.acmg)) + "</small>" : '') + "</span><span class='nm-known-answers'>" +
			       ['yes', 'no', 'W'].map(function (k) { return "<button type='button' class='nm-btn nm-known-set' data-found='" + k + "'>" + esc(lang['gt_found_' + k]) + "</button>"; }).join('') + "</span></div>";
		}).join('') + "</div>";
		h += "<div class='nm-dx-add'><input class='nm-input nm-gene-new' type='text' id='id_gene_new' maxlength='300' autocomplete='off'" +
		     " placeholder='" + esc(targetedNext === p.name ? lang.gt_targeted_hint : lang.ed_gene_new) + "' title='" + esc(lang.gt_paste_hint) + "' aria-label='" + esc(lang.ed_gene_new) + "'>" +
		     "<button type='button' class='nm-btn' id='id_gene_add' title='" + esc(lang.ed_gene_add) + "' aria-label='" + esc(lang.ed_gene_add) + "'>" +
		     "<i class='fa fa-plus' aria-hidden='true'></i></button></div>";
		// what is not a test of one gene: an exome, a chromosomal microarray
		var byPanel = gtTests.byPanel(p);
		gtTests.analyses(p).forEach(function (a, n) {
			var name = lang['gt_method_' + a.method] || a.method;
			h += "<div class='nm-gene nm-analysis' data-at='" + n + "'><span class='nm-gene-name'>" + esc(name) + "</span>" +
			     "<input type='text' class='nm-input nm-own nm-analysis-field' data-field='year' maxlength='4' placeholder='" + esc(lang.gt_year) + "' aria-label='" + esc(name + ' : ' + lang.gt_year) + "' value='" + esc(a.year) + "'>" +
			     "<select class='nm-input nm-analysis-field' data-field='result' aria-label='" + esc(name + ' : ' + lang.ed_gene_result) + "'><option value='-'>" + esc(lang.ed_gene_result_unknown) + "</option>" +
			     choices(['P', 'V', 'N', 'W'], gtTests.analysisWords(a.method), gtTests.result(a)) + "</select>" +
			     "<button type='button' class='gt-icon-btn nm-analysis-del nm-gene-del' title='" + esc(lang.ed_dx_remove + ' : ' + name) + "' aria-label='" + esc(lang.ed_dx_remove + ' : ' + name) + "'><i class='fa fa-times' aria-hidden='true'></i></button>" +
			     (a.method === 'panel' ? panelInput('nm-analysis-field nm-analysis-note', a.panel, name) : '') +
			     "<input type='text' class='nm-input nm-own nm-analysis-field nm-analysis-note' data-field='note' maxlength='200' placeholder='" + esc(/^(cma|karyotype)$/.test(a.method) ? lang.gt_note : a.method === 'methylation' ? lang.gt_note_plain : lang.gt_note_variant) + "' aria-label='" + esc(name + ' : ' + lang.gt_note) + "' value='" + esc(a.note) + "'>" +
			     // the negative panel of Nancy: said once, its genes are only in the CanRisk file
			     (a.method === 'panel_nancy' && a.result === 'N' && byPanel.length ? "<div class='nm-gene-said nm-canrisk-said' title='" + esc(byPanel.join(', ')) + "'>" + esc(lang.gt_canrisk_updated.replace('{n}', byPanel.length)) + "</div>" : '') +
			     // a family saved before: the variant is only in these words
			     (gtTests.variantIn(a) ? "<button type='button' class='nm-btn nm-full nm-analysis-file'>" + esc(lang.gt_file_one.replace('{gene}', gtTests.variantIn(a).map(function (v) { return v.gene; }).join(', '))) + "</button>" : '') + "</div>";
		});
		h += "<select class='nm-input' id='id_analysis_new' aria-label='" + esc(lang.gt_analysis_new) + "'><option value=''>" + esc(lang.gt_analysis_new) + "</option><option value='targeted'>" + esc(lang.gt_targeted) + "</option>" + choices(gtTests.ANALYSES.filter(function (m) { return onco || m !== 'panel_nancy'; }), 'gt_method_') + "</select>" +
		     "<div class='nm-warn' id='id_gene_warn' role='status' style='display:none'></div></div>";

		$.merge(exclude, switches);
		$.merge(exclude, MARKS);
		$.merge(exclude, CHOICES);
		$.merge(exclude, ['divorced', 'consanguineous', 'Labels', 'Position']);		// (Labels, Position: what was moved by hand on the drawing)

		// other details (those of a file, without a field above). Not the fields of the CanRisk form, shown there in words
		// rather than as codes, nor the Option column, which only the table uses: their values are kept (personForm.read)
		$.merge(exclude, CANRISK_FORM);
		exclude.push('Option', 'ongoing', 'only_child', 'Year1');
		// said elsewhere in the record, or beside the clinical history (js/main.js)
		exclude.push('yob_from_age', 'age_approx', 'patient_note', 'consultation');
		var other = "";
		$.each(p, function(k, v) {
			// a genetic test ({type, result}) has its own box: shown as text here, it would be overwritten
			if(v !== null && typeof v === 'object') return;
			if(/_diagnosis_(year|proof)$/.test(k)) return;		// with the age at diagnosis (storyDiagnosisYear, js/main.js; proofButton)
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
			h += "<div class='nm-section' data-part='other'>" + esc(lang.ed_other) + "</div>" + other;
		h += "</div>";

		$('#node_properties').html(h);
		foldSections(p.name);
		$('#node_properties').dialog('open');

		// the standard deviations shown, from what the fields say
		$('#id_wgt').data('was', p.wgt);
		function showSD() {
			var r = gtNodes.measureSD({sex: $('#id_sex input:checked').val(), hgt: $('#id_hgt').val(), wgt: $('#id_wgt').val(), hc: $('#id_hc').val(),
				dbirth: $('#id_dbirth').val(), yob: $('#id_yob').val(), age: $('#id_age').val(), status: $('#id_status input:checked').val(),
				measured_on: $('#id_measured_on').val(), birth: p.birth});
			$('#id_measures .nm-ds').each(function () {
				var v = r.sd[$(this).attr('data-for')];
				$(this).text(v === null || v === undefined ? '' : (r.approx ? '≈ ' : '') + sdText(v)).toggleClass('nm-ds-out', Math.abs(v) >= 2);
			});
			var any = $('#id_measures input').filter(function () { return this.value !== ''; }).length > 0;
			$('#id_measured_row').toggle(any);
			$('#id_ds_note').text(any ? [r.bmi ? lang.ed_bmi + ' ' + decimal(r.bmi.toFixed(1)) + (r.sd.bmi === null ? '' : ' (' + (r.approx ? '≈ ' : '') + sdText(r.sd.bmi) + ')') : '',
				r.reason ? lang['ed_ds_' + r.reason] : r.corrected !== null ? lang.ed_ds_corrected.replace('{n}', gtMeasures.preterm(p).weeks) : '', r.approx && !r.reason ? lang.ed_ds_approx : ''].filter(Boolean).join(' · ') : '');
		}
		function decimal(t) { return window.GT_LANG === 'eng' ? t : t.replace('.', ','); }
		function sdText(v) { return decimal(GTBio.formatSD(v, lang.ed_ds)); }
		// a measurement typed: made today, unless another day is said. Typed over the one of an earlier day: a new visit, the
		// earlier one kept in the list (js/measures.js, renew); it may be a correction, a button says so
		var last = visitOf(p), old = last.was.measured_on && last.was.measured_on !== last.day ? last.was.measured_on : '', en = window.GT_LANG === 'eng';
		function typedMeasures() { return {hgt: $('#id_hgt').val(), wgt: $('#id_wgt').val(), hc: $('#id_hc').val()}; }
		// the measurements changed by `change(person)`, one Undo step, and the record shown again
		function changeMeasures(change, more) {
			readDiagnoses();
			var dataset = ptree.copy_dataset(gtHistory.current(opts)), person = family.get(dataset, p.name);
			if (!person) return;
			change(person);
			visit = Object.assign({name: p.name, day: last.day, now: person.measured_on || '', was: measuresOf(person), byHand: false, split: null}, more);
			opts.dataset = dataset;
			ptree.rebuild(opts);
			// (once the field left has given the focus to the next one)
			setTimeout(function () { gtNodes.refreshEditor(opts, p.name, true); }, 0);
		}
		function newVisit() {
			var typed = typedMeasures(), was = last.was;
			changeMeasures(function (person) { Object.assign(person, typed); gtMeasures.renew(person, was); }, {split: was});
		}
		// "it was a correction": the earlier visit with what was typed, at its day
		function correction(byHand) {
			var was = last.split, typed = typedMeasures(), fixed = {on: was.measured_on};
			['hgt', 'wgt', 'hc'].forEach(function (k) { fixed[k] = typed[k] || was[k]; });
			changeMeasures(function (person) {
				gtMeasures.put(person, gtMeasures.visits(person).filter(function (v) { return v.on !== was.measured_on && v.on !== last.day; }).concat(fixed));
			}, {byHand: byHand});
		}
		function showDay() {
			var $note = $('#id_measured_note').empty(), say = function (key, day, button, act) {
				$note.text(lang[key].replace('{d}', gtMeasures.dayWords(day, !en)) + ' ');
				$('<button type="button" class="btn btn-link btn-xs"></button>').text(lang[button]).on('click', act).appendTo($note);
			};
			if (last.split) return say('ed_measured_new', last.split.measured_on, 'ed_measured_correction', function () { correction(true); });
			if (!old || last.byHand) return;
			var c = gtMeasures.changes(last.was, typedMeasures());
			if (!c.changed.length && c.added.length) say('ed_measured_kept', old, 'ed_measured_today', newVisit);
		}
		$('#id_measures input').on('input', function () {
			if (!last.byHand && !last.split) $('#id_measured_on').val(gtMeasures.dayAfter(last.was, typedMeasures()) || $('#id_measured_on').val());
			else if (!$('#id_measured_on').val()) $('#id_measured_on').val(gtNodes.today());
			showSD(); showDay();
		}).on('change', function (e) {
			var typed = typedMeasures();
			// the last visit emptied: the one before it takes its place
			if (p.earlier_measures && !typed.hgt && !typed.wgt && !typed.hc) {
				e.stopImmediatePropagation();
				changeMeasures(function (person) { Object.assign(person, typed); gtMeasures.put(person, gtMeasures.visits(person)); });
				return;
			}
			// the value of the earlier visit typed again: there was no new one
			var back = last.split && gtMeasures.changes(last.split, typed);
			if (back && !back.changed.length && !back.added.length) { e.stopImmediatePropagation(); correction(false); return; }
			if (!old || last.byHand || last.split || !gtMeasures.changes(last.was, typed).changed.length) return;
			e.stopImmediatePropagation();		// saved here, not as a change of the earlier visit
			newVisit();
		});
		$('#id_measured_on, #id_dbirth, #id_yob, #id_age').on('input change', showSD);
		$('#id_measured_on').on('change', function () {
			var day = this.value;
			// with visits of the past, it may no longer be the last one
			if (p.earlier_measures) {
				changeMeasures(function (person) { Object.assign(person, typedMeasures(), {measured_on: day}); gtMeasures.put(person, gtMeasures.visits(person)); }, {byHand: true});
				return;
			}
			last.byHand = true; last.now = day; last.split = null;
			showDay(); readDiagnoses(); personForm.save(opts);
		});
		$(document).off('gtReferencesChanged.record').on('gtReferencesChanged.record', function () { if ($('#id_measures').length) showSD(); });
		$('#id_growth').on('click', function () { gtGrowth.open(p.name, opts); });
		showSD(); showDay();

		$('#id_info_tabs button').on('click', function () {
			// added on the drawing a moment ago: the Id. of the person may have changed, the field has the one drawn
			if (window.NodeMenu) NodeMenu.close();
			openPersonInfoById($('#id_name').val(), $(this).attr('data-info-tab'));
		});
		$('#id_hpo').on('click', function () {
			if (window.NodeMenu) NodeMenu.close();
			GeneTreePhenotypeUI.openForIndivId($('#id_name').val());
		});
		showInfoTabs();
		// another consultand: added, or instead of the first one, after the same question as in the detailed form of the table
		function setFirst(keep) {
			var name = $('#id_name').val(), at = family.idx(gtHistory.current(opts) || [], name);
			tableTreeSync.toTable();
			var rows = JSON.parse(JSON.stringify(hot.getSourceData()));
			var i = rows.findIndex(function (r) { return String(r.IndivID) === String(name); });
			if (i < 0) i = at;		// added on the drawing: its Id. became a number in the table
			if (!rows[i]) return;
			setFirstConsultand(rows, i, keep);
			hot.loadData(rows);
			tableTreeSync.toTree();
			gtNodes.refreshEditor(opts, rows[i].IndivID);
		}
		if (window.askConsultand) $('#id_consultand').on('click', function (e) {
			var box = this;
			if (!box.checked) return;
			e.preventDefault();		// ticked by the answer
			if (window.NodeMenu) NodeMenu.close();		// it would cover the question
			var first = (gtHistory.current(opts) || []).filter(function (q) { return q.proband; })[0];
			askConsultand(gtNodes.nameOf(first), gtNodes.nameOf(p), function () { $(box).prop('checked', true).trigger('change'); }, function () { setFirst(false); });
		});
		$('#id_first_consultand').on('click', function () { setFirst(true); });
		// once it is saved: in whose name the letters are
		if (window.askConsultand) $('#id_consultand').on('change', function () { setTimeout(function () { gtNodes.refreshEditor(opts, $('#id_name').val()); }, 0); });
		// a child of two women or two men is an adopted one (js/family.js, sameSex)
		$('#id_adopted_in').on('change', function () {
			if (this.checked || !family.sameSex(gtHistory.current(opts) || [], p.father, p.mother)) return;
			this.checked = true;
			$('#id_adopted_warn').text(lang.ed_same_sex).show();
		});
		// "Exploré, bilan normal": its age and its kind, shown once it is ticked
		$('#id_normal_workup').on('change', function () {
			$('#id_workup').toggle(this.checked);
			if (!this.checked) $('#id_normal_workup_age, #id_normal_workup_type').val('');
		});
		// "Grossesse en cours": not a loss, nor someone who has an age or children; the sex of the fetus is kept, known or not
		$('#id_ongoing').on('change', function () {
			if (!this.checked) return;
			if (family.childrenOf(gtHistory.current(opts) || [], p.name).length || parseFloat($('#id_age').val()) > 0) { this.checked = false; return; }
			$('#id_miscarriage, #id_stillbirth, #id_termination, #id_ectopic').prop('checked', false);
		});
		$('#id_miscarriage, #id_stillbirth, #id_termination, #id_ectopic').on('change', function () { if (this.checked) $('#id_ongoing').prop('checked', false); });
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
			// neither an age nor a year of birth: said, and not saved
			$('#id_age').val(ageCell($('#id_age').val()));
			if (!bad && isBadAge($('#id_age').val())) { bad = true; warn.push(lang.ui_v_age); }
			$('#id_age').data('invalid', bad);
			var badYob = isBadBirthCell($('#id_yob').val());
			if (badYob) warn.push(lang.ui_v_yob);
			$('#id_yob').data('invalid', badYob);
			$('#id_identity_warn').text(warn.join(' ')).toggle(warn.length > 0);
		}
		// the year of a diagnosis ("2021"): the age is worked out from the year of birth, as in the table. When it cannot
		// be, it stays in its field with the reason (checkDiagnosisAges) and is not saved.
		var DX_ERROR = {yob: 'ed_dx_needs_yob', birth: 'ui_v_dx_birth', future: 'ui_v_dx_future', age: 'ed_dx_age_bad'};
		function readDiagnoses() {
			$('#node_properties .nm-disease input').each(function () {
				var r = diagnosisAge(this.value, $('#id_yob').val());
				if (r.value !== this.value) { if (!r.error) $(this).data('year', yearsTyped(this.value) || null).data('yearAge', r.value); this.value = r.value; }
				$(this).data('invalid', !!r.error);
			});
			checkDiagnosisAges(true);
		}
		$('#node_properties .nm-name-part').on('input change', function() {
			$('#id_civil_name').val(joinCivilName($('#id_civil_last').val(), $('#id_civil_first').val())).data('edited', true);
			$('#id_civil_check').hide();
		}).on('change', function() {	// as they are kept: "DUPONT", "Marie"
			var parts = cleanCivilParts($('#id_civil_last').val(), $('#id_civil_first').val());
			$('#id_civil_last').val(parts.last); $('#id_civil_first').val(parts.first);
		});
		$('#id_civil_confirm').on('click', function() { $('#id_civil_last').trigger('change'); });
		// the copy number: for a carrier (or a value already given)
		var copyShown = function () { $('#node_properties .nm-copy').toggle($('#id_carrier').is(':checked') || !!$('#id_copy_number').val()); };
		$('#id_carrier').on('change', copyShown);
		copyShown();
		// what the sex and the gender identity give on the drawing
		var assignedShown = function () {
			var me = {sex: $('#id_sex input:checked').val(), gender_identity: $('#id_gender_identity').val()}, clash = family.sexClash(me);
			$('#nm_assigned').text(!me.gender_identity ? '' : clash ? lang['ed_assigned_clash_' + me.gender_identity] : lang.ed_assigned).toggleClass('nm-warn', clash).toggle(!!me.gender_identity);
		};
		$('#id_gender_identity, #id_sex input').on('change', assignedShown);
		assignedShown();
		// alive <-> deceased: the age of today is not the age at death (deathChanges, js/main.js). Before the change is saved
		$('#id_status input').on('change', function () {
			if (typeof deathChanges !== 'function') return;
			var change = deathChanges(this.value === '1', {age: $('#id_age').val(), yob: $('#id_yob').val(), dbirth: $('#id_dbirth').val()}, ageTyped[$('#id_name').val()]);
			if ('age' in change) $('#id_age').val(change.age);
			if ('yob' in change) $('#id_yob').val(change.yob);
			checkDiagnosisAges();
		});
		$('#node_properties select[name]').on('change', function() { readDiagnoses(); personForm.save(opts); });
		$('#node_properties input[type=radio], #node_properties input[type=checkbox], #node_properties input[type=text], #node_properties input[type=number], #node_properties textarea').not('.nm-dx-new, .nm-gene-new, .nm-own').change(function() {
			readIdentity();
			readDiagnoses();
			if (this.name === 'sex' && this.value !== p.sex && changeSex(this.value)) return;
	    	personForm.save(opts);
	    });
		$('#node_properties .nm-disease input').on('input change', function() {
			$(this).closest('.nm-disease').toggleClass('nm-filled', this.value !== '' || $(this).data('noage') === 1);
		});
		// warning: an age at diagnosis above the age (age at death if deceased); the values are kept
		// (read: also what could not be used, once the field is left)
		function checkDiagnosisAges(read) {
			if (typeof diagnosisAboveAge !== 'function') return;
			var age = $('#id_age').val(), names = [], bads = [];
			$('#node_properties .nm-disease').each(function () {
				var input = $(this).find('input'), bad = diagnosisAboveAge(input.val(), age).length > 0;
				$(this).toggleClass('nm-dx-over-age', bad);
				if (bad) names.push($(this).find('span').text() + ' (' + input.val() + ')');
				var error = read === true && diagnosisAge(input.val(), $('#id_yob').val()).error;
				if (error) bads.push($(this).find('span').text() + ' (' + input.val() + ') : ' + lang[DX_ERROR[error]]);
			});
			if (names.length) bads.push(lang.ui_v_dx_age + ' ' + names.join(', '));
			$('#id_dx_warn').text(bads.join(' ')).toggle(bads.length > 0);
		}
		// "environ" ticked for an age worked out from the year of birth alone (57, or 56), unticked by an age typed or a full date
		function ageSaid(typed) {
			var box = $('#id_age_about'), worked = typed === 'id_yob' && $('#id_status input:checked').val() !== '1' ? ageFromYear($('#id_yob').val()) : undefined;
			if (worked && !readBirthDate($('#id_dbirth').val())) box.prop('checked', true).data('worked', true);
			else if (typed === 'id_dbirth' || box.data('worked')) box.prop('checked', false).data('worked', false);
		}
		if ($('#id_age_about').is(':checked') && $('#id_age').val() === ageFromYear($('#id_yob').val()) && !$('#id_yob').hasClass('nm-worked')) $('#id_age_about').data('worked', true);
		// a living person's age fills in the year of birth and the reverse (as the table); saved
		// together on the change of the field typed in
		$('#id_age, #id_yob').on('input', function () {
			if (typeof linkedAgeYob !== 'function') return;
			if (this.id === 'id_yob') $(this).removeClass('nm-worked').removeAttr('title');
			var dead = $('#id_status input:checked').val() === '1',
			    isAge = this.id === 'id_age',
			    other = linkedAgeYob(isAge ? 'age' : 'yob', this.value, dead, new Date().getFullYear());
			// a full date of birth: kept with its own year and age, emptied when they change
			var born = readBirthDate($('#id_dbirth').val());
			if (born && isAge && !dead && String(born.age) === this.value) other = String(born.year);
			var beside = $(isAge ? '#id_yob' : '#id_age').val();
			var together = other !== null && !born && typedTogether($('#id_name').val(), isAge ? 'age' : 'yob', this.value, beside);
			ageSaid(together ? 'id_age' : this.id);
			if (together) {		// both typed, a year apart: kept
				rememberAgeTyped($('#id_name').val(), isAge ? 'age' : 'yob', this.value, beside);
			} else if (other !== null) {
				$(isAge ? '#id_yob' : '#id_age').val(other);
				rememberAgeTyped($('#id_name').val(), isAge ? 'age' : 'yob', this.value);
			}
			if (born && $('#id_yob').val() !== String(born.year) && !(isAge && (dead || other === null))) $('#id_dbirth').val('');
			checkDiagnosisAges();
		});
		$('#id_dbirth').on('input', function () {
			var born = typeof readBirthDate === 'function' ? readBirthDate(this.value) : null;
			if (!born) return;
			$('#id_yob').val(born.year);
			if ($('#id_status input:checked').val() !== '1') $('#id_age').val(born.age);
			ageSaid('id_dbirth');
			checkDiagnosisAges();
		});
		$('#id_age, #node_properties .nm-disease input').on('input', checkDiagnosisAges);		// (the change: readDiagnoses)
		checkDiagnosisAges();

		// a disease added in one step: written in the person's data, in the legend if it is new (with a colour),
		// then in the table and the clinical history by the drawing; one Undo step
		function addDisease() {
			var text = $.trim($('#id_dx_new').val()).replace(/\s+/g, ' ');
			var $age = $('#id_dx_new_age'), age = $.trim($age.val());
			if (!text) { $('#id_dx_new').focus(); return; }
			// a number field gives "" for what is not a number
			if ((age === '' && $age.get(0).validity && $age.get(0).validity.badInput) || (age !== '' && !/^\d{1,4}$/.test(age))) {
				$('#id_dx_new_warn').text(lang.ed_dx_age_bad).show();
				$age.focus();
				return;
			}
			var read = diagnosisAge(age, $('#id_yob').val());		// "2021": the age that year
			if (read.error) {
				$('#id_dx_new_warn').text(lang[DX_ERROR[read.error]]).show();
				$age.focus();
				return;
			}
			var year = yearsTyped(age);
			age = read.value;
			var type = gtNodes.diseaseKey(text, opts);
			// an HPO sign or an Orphanet disease of the catalogue: also in the person's record, as the window
			// "Phénotype HPO" records it (the window finds it under the name written, whatever its case or apostrophe)
			var term = gtNodes.catalogTerm(text, gtNodes.knownDiseaseKey(text, opts));
			var dataset = ptree.copy_dataset(gtHistory.current(opts));
			var person = family.get(dataset, p.name);
			if (!person) return;
			var was = JSON.stringify(person);
			var key = type + '_diagnosis_age', before = person[key];
			// the same disease again with another age: a second diagnosis ("56, 62"), as in the table
			if (before === undefined || before === '') person[key] = age;
			else if (age !== '' && typeof splitDiagnosisAges === 'function' && splitDiagnosisAges(before).indexOf(age) < 0) { person[key] = before + ', ' + age; delete person[type + '_diagnosis_year']; }
			if (year && person[key] === age) person[type + '_diagnosis_year'] = year;
			if (person.comment && !(person.comment = answeredComment(person))) delete person.comment;		// "cancer : sans réponse"
			if (term) gtNodes.pinTerm(person, term, person[key]);
			gtNodes.addToLegend(opts, type, true);
			if (JSON.stringify(person) !== was) {
				opts.dataset = dataset;
				ptree.rebuild(opts);
			}
			gtNodes.refreshEditor(opts, p.name);
			var $row = $('#node_properties [name="' + type.replace(/(["\\])/g, '\\$1') + '_diagnosis_age_0"]').closest('.nm-disease');
			$row.addClass('nm-dx-just');
			setTimeout(function () { $row.removeClass('nm-dx-just'); }, 1500);
			$('#id_dx_new').focus();
		}
		$('#id_dx_add').on('click', addDisease);

		// the couple: divorced, consanguineous (one Undo step each)
		$('#node_properties .nm-couple-box').on('change', function () {
			var dataset = ptree.copy_dataset(gtHistory.current(opts));
			gtNodes.setCoupleFlag(dataset, p.name, $(this).closest('.nm-couple').attr('data-partner'), $(this).attr('data-field'), this.checked);
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
		});
		// several people in one symbol: 2 to 99, or n; empty or 1, one person
		$('#id_count').on('change', function () {
			var v = this.value.trim().toLowerCase(), ok = /^(|n|[1-9]\d?)$/.test(v);
			$('#id_count_warn').text(ok ? '' : lang.ed_count_bad).toggle(!ok);
			if (!ok) return;
			var dataset = ptree.copy_dataset(gtHistory.current(opts)), person = family.get(dataset, p.name);
			if (!person) return;
			if (v === '' || v === '1') delete person.count; else person.count = v;
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
		});
		// a couple with no children: an infertility, the reason (kept on the row that ties them)
		$('#node_properties .nm-infertility, #node_properties .nm-nochild-why').on('change', function () {
			var dataset = ptree.copy_dataset(gtHistory.current(opts)), $c = $(this).closest('.nm-couple');
			var row = family.noChildrenOf(dataset, p.name, $c.attr('data-partner')), why = $c.find('.nm-nochild-why').val().trim();
			if (!row) { gtNodes.refreshEditor(opts, p.name); return; }		// (a child added since the record was opened)
			var on = $c.find('.nm-infertility').prop('checked');
			if (on) row.infertility = true; else delete row.infertility;
			row.display_name = on ? lang.infertility_name : lang.no_children_name;
			if (why) row.comment = why; else delete row.comment;
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
		});
		// a twin among the brothers and sisters (one Undo step each); refused with the reason, the list put back
		$('#node_properties .nm-twin-type').on('change', function () {
			var dataset = ptree.copy_dataset(gtHistory.current(opts));
			var person = family.get(dataset, p.name), sibling = family.get(dataset, $(this).attr('data-sibling'));
			if (!person || !sibling) return;
			var no = family.linkTwins(dataset, person, sibling, this.value || null);
			if (no) {
				$(this).find('option').each(function () { this.selected = this.defaultSelected; });
				$('#id_twin_warn').text(lang['ed_twin_no_' + no]).show();
				return;
			}
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
		});
		// the genetic tests: one Undo step each change
		function changeTests(fn) {
			var dataset = ptree.copy_dataset(gtHistory.current(opts));
			var person = family.get(dataset, p.name);
			if (!person) return;
			var was = JSON.stringify(dataset), others = fn(dataset, person) || [];
			if (JSON.stringify(dataset) === was) return;
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
			// the class of a variant is the same for everyone tested for it
			if (others.length) $('#id_gene_warn').text(lang.gt_class_others + ' ' + others.map(function (n) { var q = family.get(dataset, n); return q.display_name || q.name; }).join(', ') + '.').show();
		}
		$('#node_properties').find('.nm-gene-type, .nm-gene-result, .nm-gene-field').on('change', function () {
			var $gene = $(this).closest('.nm-gene'), key = $gene.attr('data-gene'), n = +$gene.attr('data-n'), value = this.value;
			var field = $(this).attr('data-field') || ($(this).hasClass('nm-gene-type') ? 'type' : 'result'), t = gtTests.entries(p).filter(function (x) { return x.key === key && x.n === n; })[0];
			// a variant was found: its name and its class are asked for, unless both are known
			if (field === 'result' && /^[PV]$/.test(value) && !(t && t.t.variant && t.t.acmg)) testsOpen[p.name + '|' + key + (n ? '|' + n : '')] = true;
			if (field === 'result' && t && t.type === 'T') { field = 'found'; value = {P: 'yes', N: 'no'}[value] || value; }
			// a result pasted here: its gene and its class are read as well
			var pasted = field === 'variant' ? gtTests.parse(value) : [];
			if (pasted.length === 1 && pasted[0].variant && (!pasted[0].gene || gtTests.keyOf(pasted[0].gene) === key) && !pasted[0].note) {
				changeTests(function (ds) {
					var others = gtTests.set(ds, p.name, key, 'variant', pasted[0].variant, n);
					return pasted[0].acmg ? others.concat(gtTests.set(ds, p.name, key, 'acmg', pasted[0].acmg, gtTests.entries(family.get(ds, p.name)).filter(function (x) { return x.key === key && gtTests.sameVariant(x.t.variant, pasted[0].variant); })[0].n)) : others;
				});
			} else changeTests(function (ds) { return gtTests.set(ds, p.name, key, field, value, n); });
			// a year that is not one is not kept: the field is emptied
			if (field === 'year') { t = gtTests.entries(family.get(gtHistory.current(opts), p.name)).filter(function (x) { return x.key === key && x.n === n; })[0]; $('#node_properties .nm-gene[data-gene="' + key + '"][data-n="' + n + '"] [data-field="year"]').val((t && t.t.year) || ''); }
		});
		$('#node_properties').find('.nm-gene-more, .nm-gene-edit').on('click', function () {
			var $gene = $(this).closest('.nm-gene'), key = p.name + '|' + $gene.attr('data-gene') + (+$gene.attr('data-n') ? '|' + $gene.attr('data-n') : '');
			testsOpen[key] = !testsOpen[key];
			gtNodes.refreshEditor(opts, p.name);
		});
		$('#node_properties .nm-gene-del').not('.nm-analysis-del').on('click', function () {
			var $gene = $(this).closest('.nm-gene'), key = $gene.attr('data-gene'), n = +$gene.attr('data-n');
			changeTests(function (ds, person) { gtTests.remove(person, key, n); });
		});
		// the analyses that are not of one gene
		$('#id_analysis_new').on('change', function () {
			var method = this.value;
			if (method === 'targeted') {			// which variant: the box above
				this.value = '';
				targetedNext = p.name;
				$('#id_gene_new').attr('placeholder', lang.gt_targeted_hint).get(0).focus();
				return;
			}
			if (method) changeTests(function (ds, person) { person.genetic_analyses = gtTests.analyses(person).concat([{method: method, result: '-', pending: true}]); });
		});
		$('#node_properties .nm-analysis-field').on('change', function () {
			var n = +$(this).closest('.nm-analysis').attr('data-at'), field = $(this).attr('data-field'), value = $.trim(this.value);
			var filed = [];
			changeTests(function (ds, person) {
				gtTests.setAnalysis(person, n, field, value);
				if (field !== 'note') return;
				// "NM_000059.4(BRCA2):c.1234dup": the result of a gene, put with it
				var said = gtTests.variantIn(gtTests.analyses(person)[n]);
				if (said && gtTests.fileAnalysis(ds, p.name, n, true)) { filed = said; openFiled(person, said); }
			});
			if (filed.length) { say(lang.gt_filed.replace('{gene}', filed.map(function (v) { return v.gene; }).join(', '))); return; }
			if (field === 'year') this.value = ((gtTests.analyses(family.get(gtHistory.current(opts), p.name))[n]) || {}).year || '';
		});
		$('#node_properties .nm-analysis-del').on('click', function () {
			var n = +$(this).closest('.nm-analysis').attr('data-at');
			changeTests(function (ds, person) {
				person.genetic_analyses = gtTests.analyses(person).filter(function (a, k) { return k !== n; });
				if (!person.genetic_analyses.length) delete person.genetic_analyses;
			});
		});
		function say(text) { $('#id_gene_warn').text([$('#id_gene_warn:visible').text(), text].filter(Boolean).join(' ')).show(); }
		// the class of a variant just written is still to be given: its details are opened
		function openFiled(person, said) {
			gtTests.entries(person).forEach(function (x) {
				if (said.some(function (v) { return gtTests.keyOf(v.gene) === x.key && gtTests.sameVariant(v.variant, x.t.variant); }) && gtTests.carries(x.t) && !x.t.acmg) testsOpen[p.name + '|' + x.key + (x.n ? '|' + x.n : '')] = true;
			});
		}
		$('#node_properties .nm-analysis-file').on('click', function () {
			var n = +$(this).closest('.nm-analysis').attr('data-at');
			changeTests(function (ds, person) { var said = gtTests.variantIn(gtTests.analyses(person)[n]) || []; gtTests.fileAnalysis(ds, p.name, n); openFiled(person, said); });
		});
		// a variant of the family: there, not there, or awaited, in one click
		$('#node_properties .nm-known-set').on('click', function () {
			var v = gtTests.toLookFor(gtHistory.current(opts), p.name)[+$(this).closest('.nm-known-row').attr('data-known')], found = $(this).attr('data-found');
			if (v) changeTests(function (ds) { gtTests.record(ds, p.name, {key: v.key, variant: v.variant, type: 'T', found: found}); });
		});
		// a result as the laboratory wrote it, or a variant without its gene
		function addResult(text) {
			var said = gtTests.parse(text), named = said.filter(function (v) { return v.variant || v.found || v.acmg; }), lost = false;
			if (!named.length) return false;
			var type = targetedNext === p.name ? 'T' : undefined;
			changeTests(function (ds, person) {
				var others = [];
				said.forEach(function (v) {
					var done = gtTests.record(ds, p.name, $.extend({type: type}, v));
					if (!done) { lost = true; return; }
					v.gene = v.gene || gtTests.geneOf(done.key, person[done.key]);
					others = others.concat(done.others);
				});
				openFiled(person, said);
				return others;
			});
			if (lost) { say(lang.gt_no_gene); $('#id_gene_new').val(text); }
			else targetedNext = null;
			return true;
		}
		function addGene() {
			var gene = $.trim($('#id_gene_new').val());
			if (!gene) { $('#id_gene_new').focus(); return; }
			if (addResult(gene)) { $('#id_gene_new').get(0).focus({preventScroll: true}); return; }
			var key = gtNodes.geneKey(gene);
			if (!key) { say(lang.gt_no_gene); return; }
			targetedNext = null;
			changeTests(function (ds) { gtTests.add(ds, p.name, key, gene); });		// the variant of the family, if one is known
			$('#id_gene_new').get(0).focus({preventScroll: true});
		}
		$('#id_gene_add').on('click', addGene);
		$('#id_gene_new').on('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addGene(); } });
		$('#id_dx_new, #id_dx_new_age').on('keydown', function (e) {
			if (e.key === 'Enter') { e.preventDefault(); addDisease(); }
		}).on('input', function () { $('#id_dx_new_warn').hide(); });
		// the suggestions: the cancers of the list, the diseases of the legend and of the family, the NeuroDev
		// diagnoses, and the HPO and Orphanet terms once their catalogue is there (loaded at the first letters typed)
		var asked = false;
		$('#id_dx_new').on('focus input', function () {
			var q = this.value;
			if (!asked && $.trim(q).length >= 2 && window.GeneTreePhenotype && !GeneTreePhenotype.isLoaded() &&
			    window.GeneTreePhenotypeUI && GeneTreePhenotypeUI.ensureCatalog) {
				asked = true;
				var field = this;
				GeneTreePhenotypeUI.ensureCatalog().then(function () {
					if (document.activeElement === field) fillSuggestions(field.value);
				}, function () { /* no catalogue: the other suggestions */ });
			}
			fillSuggestions(q);
		});
		function fillSuggestions(q) {
			var mine = {};
			$.each(p, function (k) { var m = /^(.*)_diagnosis_age$/.exec(k); if (m) mine[m[1]] = 1; });
			var list = gtNodes.diseaseSuggestions(q, opts).filter(function (s) { return !s.type || !mine[s.type]; });
			$('#id_dx_list').html(list.map(function (s) {
				return "<option value='" + esc(s.value) + "'" + (s.hint ? " label='" + esc(s.hint) + "'" : "") + "></option>";
			}).join(''));
		}
		$('#node_properties .nm-dot-btn').on('click', function (e) {
			e.preventDefault(); e.stopPropagation();
			gtColours.open(String($(this).attr('data-type')), this);
		});
		$('#node_properties .nm-dx-proof').on('click', function (e) {
			e.preventDefault();
			var key = $(this).attr('data-type') + '_diagnosis_proof', next = PROOFS[(PROOFS.indexOf($(this).attr('data-proof')) + 1) % PROOFS.length];
			changeTests(function (ds, person) { if (next) person[key] = next; else delete person[key]; });
			$('#node_properties .nm-dx-proof').filter(function () { return $(this).attr('data-type') + '_diagnosis_proof' === key; }).focus();
		});
		// a disease of the person taken off (with its age)
		$('#node_properties .nm-dx-del').on('click', function (e) {
			e.preventDefault();
			var type = String($(this).data('type'));
			var dataset = ptree.copy_dataset(gtHistory.current(opts));
			var person = family.get(dataset, p.name);
			if (!person || !((type + '_diagnosis_age') in person)) return;
			delete person[type + '_diagnosis_age'];
			delete person[type + '_diagnosis_proof'];
			delete person[type + '_diagnosis_year'];
			gtNodes.unpinTerm(person, type);
			opts.dataset = dataset;
			ptree.rebuild(opts);
			gtNodes.refreshEditor(opts, p.name);
		});
		return;
    }

	// ---------- height, weight, head circumference ----------

	gtNodes.today = gtMeasures.today;
	gtNodes.measureSD = gtMeasures.sd;		// (js/measures.js)

	// The visit of the person when the record was opened, to tell a new measurement from the last ones (js/measures.js, dayAfter):
	// {name, day, now: the day saved, was: {hgt, wgt, hc, measured_on}, byHand: the day was chosen, split: the earlier visit
	// that a new one has just replaced}. Changed elsewhere (Undo, the table, another window): read again.
	var visit = null;
	function measuresOf(p) { return {hgt: p.hgt, wgt: p.wgt, hc: p.hc, measured_on: p.measured_on}; }
	function visitOf(p) {
		if (!visit || visit.name !== p.name || visit.day !== gtNodes.today() || visit.now !== (p.measured_on || ''))
			visit = {name: p.name, day: gtNodes.today(), now: p.measured_on || '', was: measuresOf(p), byHand: false, split: null};
		return visit;
	}

	// a value that a number field can show ("" included)
	function isNumber(v) { return v === undefined || v === null || /^\s*(?:-?\d+(?:\.\d+)?)?\s*$/.test(String(v)); }

	// ---------- diseases typed in the editor ----------

	function plain(s) {
		return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
			.replace(/[_\s]+/g, ' ').replace(/[’]/g, "'").trim();
	}

	// ---- couples and genetic tests of the editor ----

	// the partners of a person: the other parent of each of his/her children (a "SansEnfant" row too), in order
	gtNodes.partnersOf = function (ds, name) {
		var out = [], seen = {};
		(ds || []).forEach(function (c) {
			if (c.noparents) return;		// a partner placed with the parents of his/her partner: not their child
			var other = c.father === name ? c.mother : (c.mother === name ? c.father : null);
			if (!other || seen[other]) return;
			var q = family.get(ds, other);
			if (q) { seen[other] = true; out.push(q); }
		});
		return out;
	};
	// a flag of a couple, kept on the partners as GeneTree writes "divorced": the name of the other (a list for several)
	function flagHas(p, field, other) {
		var v = p && p[field];
		if (v === true) return true;
		return [].concat(v === undefined || v === null || v === false ? [] : v).map(String).indexOf(String(other)) >= 0;
	}
	gtNodes.coupleFlag = function (ds, a, b, field) {
		return flagHas(family.get(ds, a), field, b) || flagHas(family.get(ds, b), field, a);
	};
	gtNodes.setCoupleFlag = function (ds, a, b, field, on) {
		var A = family.get(ds, a), B = family.get(ds, b);
		var drop = function (p, other) {
			if (!p || p[field] === undefined) return;
			var l = (p[field] === true ? [] : [].concat(p[field])).map(String).filter(function (x) { return x !== String(other); });
			if (p[field] === true && gtNodes.partnersOf(ds, p.name).length > 1) {	// "true": every partner but this one
				l = gtNodes.partnersOf(ds, p.name).map(function (q) { return q.name; }).filter(function (x) { return String(x) !== String(other); });
			}
			if (l.length) p[field] = (l.length === 1 ? l[0] : l); else delete p[field];
		};
		drop(A, b); drop(B, a);
		if (on && A) {
			var l = [].concat(A[field] === undefined ? [] : A[field]);
			l.push(b);
			A[field] = (l.length === 1 ? l[0] : l);
		}
	};

	// "BRCA 2", "brca2" -> "brca2_gene_test"; null for what is not a gene name
	gtNodes.geneKey = function (gene) { return gtTests.keyOf(gene); };
	// the genetic tests of a person: [{key, gene, type, result, t}], those of CanRisk without a test left out (js/gene-tests.js)
	gtNodes.geneTests = function (p) { return gtTests.list(p); };

	// the key of a disease typed ("Cancer du sein", "cancer sein", "épilepsie", "Maladie d'Alzheimer"): a disease
	// of the list (dicoD), of the legend, of the family or of NeuroDev when it is the same words, else the text as the
	// table writes a disease typed in a cell, its first letter in lower case ("épilepsie", but "TDAH")
	gtNodes.diseaseKey = function (text, opts) {
		var k = gtNodes.knownDiseaseKey(text, opts);
		if (k !== null) return k;
		var s = String(text).trim().replace(/\s+/g, ' ');
		return /^\S\S/.test(s) && s.charAt(1) === s.charAt(1).toLowerCase() ? s.charAt(0).toLowerCase() + s.slice(1) : s;
	};
	// the key of a disease already known by these words, else null
	gtNodes.knownDiseaseKey = function (text, opts) {
		var t = plain(text), names = (typeof dicoD === 'function' ? dicoD() : {});
		var known = Object.keys(names).concat(
			(opts && opts.diseases || []).map(function (d) { return d.type; }),
			familyDiseases(opts),
			// a NeuroDev diagnosis as its tab writes it ("Épilepsie"): the tab finds it ticked, with its colour
			window.gtNeurodev ? [].concat.apply([], Object.keys(gtNeurodev.keyPairs()).map(function (f) { return gtNeurodev.keyPairs()[f]; })) : []);
		for (var i = 0; i < known.length; i++)
			if (plain(known[i]) === t || (names[known[i]] && plain(names[known[i]]) === t)) return known[i];
		var cell = typeof diseaseCell === 'function' ? diseaseCell(String(text)) : text;		// "K sein", as in the table
		return cell !== String(text) ? cell : null;
	};

	// the diseases written for someone of the family ("<key>_diagnosis_age")
	function familyDiseases(opts) {
		var out = [], ds = (opts && typeof gtHistory !== 'undefined' && gtHistory.current(opts)) || [];
		ds.forEach(function (p) {
			Object.keys(p).forEach(function (k) {
				var m = /^(.*)_diagnosis_age$/.exec(k);
				if (m && out.indexOf(m[1]) < 0) out.push(m[1]);
			});
		});
		return out;
	}

	// a disease put in the legend (opts.diseases, kept for a reload) if it is not there: the own colour of a
	// NeuroDev diagnosis, else the next one of the palette, as the table does (newDiseaseColour, js/main.js)
	// fromEditor: added by the field of the editor, followed by Undo and Redo (gtNodes.syncLegend)
	gtNodes.addToLegend = function (opts, type, fromEditor) {
		if (opts.diseases.some(function (d) { return d.type === type; })) return false;
		var added = editorDiseases();
		var colour = added[type] || (window.gtNeurodev && gtNeurodev.colourOf(type)) ||
			newDiseaseColour(opts.diseases);
		opts.diseases = opts.diseases.concat([{type: type, colour: colour}]);
		shareDiseases(opts);
		if (fromEditor) { added[type] = colour; store(EDITOR_KEY, added); }
		store('diseases', opts.diseases);
		return true;
	};

	// each drawing is built with a copy of the options (js/pedigree.js), which the editor opened on it holds: the
	// legend changed there is the page's too (the table, the menu Affichage and the next drawing read window.opts)
	function shareDiseases(o) {
		if (window.opts && window.opts !== o && window.opts.targetDiv === o.targetDiv) window.opts.diseases = o.diseases;
	}

	// the diseases the editor put in the legend, with their colours: {type: colour}, for the tab
	var EDITOR_KEY = 'diseases_from_editor';
	function editorDiseases() {
		try { return JSON.parse(sessionStorage.getItem(EDITOR_KEY) || '{}') || {}; } catch (e) { return {}; }
	}
	function store(k, v) {
		try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* not kept for a reload */ }
	}

	// The legend follows the family drawn (Undo, Redo, the table): a disease the editor added leaves the legend once
	// no one has it, and comes back, with its colour, when someone has it again. The others of the legend (the
	// cancers, those added with "Maladies et couleurs…") are left as they are. Called before each drawing.
	gtNodes.syncLegend = function (opts) {
		if (!opts || !opts.node_menu || opts.history === 'patient' || !Array.isArray(opts.diseases) || !Array.isArray(opts.dataset)) return false;
		var added = editorDiseases(), types = Object.keys(added);
		if (!types.length) return false;
		var has = function (t) { return opts.dataset.some(function (p) { return (t + '_diagnosis_age') in p; }); };
		var changed = false, list = [];
		opts.diseases.forEach(function (d) {
			if (d.type in added && !has(d.type)) { added[d.type] = d.colour; changed = true; }   // its colour of now, for later
			else list.push(d);
		});
		types.forEach(function (t) {
			if (has(t) && !list.some(function (d) { return d.type === t; })) { list.push({type: t, colour: added[t]}); changed = true; }
		});
		if (!changed) return false;
		opts.diseases = list; shareDiseases(opts);
		store(EDITOR_KEY, added);
		store('diseases', opts.diseases);
		return true;
	};
	if (window.ptree && ptree.build) {
		var build = ptree.build;
		ptree.build = function (o) {
			gtNodes.syncLegend(o);
			return build.apply(this, arguments);
		};
	}

	// ---------- HPO signs and Orphanet diseases of the catalogue ----------

	function catalog() { return window.GeneTreePhenotype && GeneTreePhenotype.isLoaded() ? GeneTreePhenotype : null; }
	function sameText(a, b) { var E = catalog(); return !!E && E.normalizeText(a) === E.normalizeText(b); }

	// The term of the catalogue for a disease typed, when the catalogue is loaded: {kind, id, labelFr, labelEn}.
	// known: the key of a disease already known by these words (gtNodes.knownDiseaseKey), or null. A cancer of the list
	// is not a term; a NeuroDev diagnosis or a disease of the family written as the term ("Épilepsie") is.
	gtNodes.catalogTerm = function (text, known) {
		var E = catalog(), t = E && E.resolveByLabel(text);
		if (!t || (t.kind !== 'hpo' && t.kind !== 'orpha')) return null;
		if (known !== null && known !== undefined && !sameText(known, t.labelFr) && !sameText(known, t.labelEn)) return null;
		return {kind: t.kind, id: t.id, labelFr: t.labelFr, labelEn: t.labelEn, term: t.term};
	};

	// the term in the person's record (phenotype), present and pinned, as the window "Phénotype HPO" records a sign
	// added by hand: the table and the drawing show it under its name, the window finds it there
	gtNodes.pinTerm = function (person, term, age) {
		var E = catalog();
		var ph = E ? E.ensurePhenotype(person.phenotype) : {diseases: [], hpo: []};
		var list = term.kind === 'hpo' ? ph.hpo : ph.diseases;
		var x = list.filter(function (y) { return y.id === term.id; })[0];
		if (!x) { x = {id: term.id}; list.push(x); }
		x.label = term.labelFr || term.labelEn;
		x.labelEn = term.labelEn || term.labelFr;
		if (term.term) x.term = term.term; else delete x.term;
		x.status = term.kind === 'hpo' ? 'present' : (x.status === 'suspected' ? 'suspected' : 'confirmed');
		x.pin = true;
		if (age !== undefined && age !== '') x.age = age; else delete x.age;
		person.phenotype = ph;
	};

	// a disease taken off: its sign or disease taken out of the record too (by its name)
	gtNodes.unpinTerm = function (person, type) {
		var ph = person.phenotype;
		if (!ph || typeof ph !== 'object') return;
		var E = catalog(), norm = function (v) { return E ? E.normalizeText(v) : plain(String(v || '').replace(/’/g, "'")); };
		var name = norm(type);
		var other = function (x) { return norm(x.label) !== name && norm(x.labelEn) !== name; };
		var hpo = (ph.hpo || []).filter(other), diseases = (ph.diseases || []).filter(other);
		if (hpo.length === (ph.hpo || []).length && diseases.length === (ph.diseases || []).length) return;
		if (hpo.length || diseases.length) person.phenotype = $.extend({}, ph, {hpo: hpo, diseases: diseases});
		else delete person.phenotype;
	};

	// the suggestions of the field: [{value, type (a key already known), hint}], those starting with the text first.
	// Nothing typed: the diseases of the family and, outside cancer genetics, the others of the legend and the NeuroDev
	// diagnoses; the cancers of the list are under the field. Once something is typed, everything can be found in every mode
	gtNodes.diseaseSuggestions = function (q, opts) {
		var names = (typeof dicoD === 'function' ? dicoD() : {}), out = [], seen = {}, t = plain(q);
		var box = document.getElementById('myCheckOnco'), onco = !box || box.checked;
		var cancers = typeof onco_full === 'function' ? onco_full() : [];
		function add(type, value, hint) {
			var k = plain(value);
			if (!k || seen[k]) return;
			seen[k] = 1;
			out.push({value: value, type: type, hint: hint || ''});
		}
		if (t) Object.keys(names).forEach(function (k) { add(k, diseaseName(k)); });
		if (t || !onco) (opts.diseases || []).forEach(function (d) { if (t || cancers.indexOf(d.type) < 0) add(d.type, diseaseName(d.type)); });
		familyDiseases(opts).forEach(function (k) { add(k, diseaseName(k)); });
		if (window.gtNeurodev && (t || !onco)) gtNeurodev.DIAGNOSES.forEach(function (d) {
			var v = window.GT_LANG === 'eng' ? d.en : d.fr;
			add(v, v, lang.neurodevTab);
		});
		if (t.length >= 2) {
			out = out.filter(function (s) { return plain(s.value).indexOf(t) >= 0; });
			out.sort(function (a, b) { return (plain(a.value).indexOf(t) === 0 ? 0 : 1) - (plain(b.value).indexOf(t) === 0 ? 0 : 1); });
			if (window.GeneTreePhenotype && GeneTreePhenotype.isLoaded()) {
				GeneTreePhenotype.searchCatalog(q, {lang: window.GT_LANG === 'eng' ? 'en' : 'fr', limit: 25}).forEach(function (r) {
					// (a name that is both a sign and a disease: said as it will be recorded, catalogTerm)
					var kept = r.label && GeneTreePhenotype.resolveByLabel(r.label);
					if (r.label) add(null, r.label, (kept || r).kind === 'orpha' ? 'Orphanet' : 'HPO');
				});
			}
		}
		return out.slice(0, 40);
	};

}(window.gtNodes = window.gtNodes || {}, jQuery));
