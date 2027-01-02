// Floating menu of a person of the drawing (tool page).
//
// A click on a person opens a small card beside him/her:
// edit the details, add parents,
// a partner, a brother or sister, a son or daughter, a twin, a pregnancy (ongoing,
// FCS, MFIU, IMG), link to an existing partner, delete.
//
// Each button uses the functions of js/family.js, then rebuilds the
// drawing and triggers fhChange: undo/redo and the table work as before.
// The card follows its person when the drawing is zoomed or moved, can be dragged by
// its title bar, stays open on the same person after an addition (to add several
// children in a row), and closes with Esc, its ✕, or a click elsewhere.
(function (NodeMenu, $) {
	'use strict';

	var menu = null;        // the card (HTML element)
	var state = null;       // {opts, name, anchor, dx, dy}
	var linking = null;     // {opts, name, sex}: waiting for the click on the partner
	var banner = null;

	function t(key) { return (window.lang && lang[key]) || key; }

	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text !== undefined) e.textContent = text;
		return e;
	}

	function button(cls, icon, label, action, title) {
		var b = el('button', 'nm-btn ' + cls);
		b.type = 'button';
		if (icon) { var i = el('i', 'fa ' + icon); i.setAttribute('aria-hidden', 'true'); b.appendChild(i); }
		b.appendChild(el('span', null, label));
		if (title) b.title = title;
		if (action) b.addEventListener('click', function (e) { e.stopPropagation(); action(); });
		return b;
	}

	// ---------- data ----------

	function current(opts) { return gtHistory.current(opts); }

	function person(opts, name) { return family.get(current(opts), name); }

	// a person and all his/her ancestors (names)
	function lineage(dataset, name) {
		var seen = {}, todo = [name];
		while (todo.length) {
			var n = todo.pop();
			if (seen[n]) continue;
			seen[n] = true;
			var p = family.get(dataset, n);
			if (p && p.mother) todo.push(p.mother);
			if (p && p.father) todo.push(p.father);
		}
		return seen;
	}

	// the index case and his/her ancestors cannot be deleted (as in the table)
	function isLocked(dataset, name) {
		var proband = dataset.filter(function (p) { return p.proband; })[0];
		return !!(proband && lineage(dataset, proband.name)[name]);
	}

	// change a copy of the family, draw it again; keepOpen: the card stays on the same person
	function apply(change, keepOpen) {
		var opts = state.opts, name = state.name;
		var dataset = ptree.copy_dataset(current(opts));
		var node = family.get(dataset, name);
		var moved = {dx: state.dx, dy: state.dy};
		NodeMenu.close();
		var known = dataset.map(function (p) { return p.name; });
		change(dataset, node, opts);
		nameAdded(dataset, known, name);		// "Frère2", "Oncle pat"…, as the buttons of the table (js/main.js)
		opts.dataset = dataset;
		redraw(opts);
		$(document).trigger('fhChange', [opts]);
		if (keepOpen) {
			var g = findNode(opts, name);
			if (g) { NodeMenu.open(opts, g.__data__, g); state.dx = moved.dx; state.dy = moved.dy; NodeMenu.reposition(); }
		}
	}

	// drawn again; someone added outside the drawing area: the whole family fitted in it, unless the user placed it
	function redraw(opts) {
		ptree.rebuild(opts);
		if (window.gtZoom && !gtZoom.userMoved && !opts.a4 && !gtZoom.fitsInView(opts)) gtZoom.fit(opts, 0, 1);
	}

	// why a family cannot be drawn (js/pedigree.js, js/layout.js), null when it can. Looked at before a change that the menu cannot be sure
	// of: once drawn, the drawing would be empty
	function undrawable(dataset) {
		try {
			ptree.validate_pedigree({validate: true, dataset: dataset});
			return pedigree_layout.drawable(dataset) ? null : 'loop';
		} catch (e) { return e.message; }
	}

	function findNode(opts, name) {
		return $('#' + opts.targetDiv + ' .diagram > g').filter(function () {
			return this.__data__ && this.__data__.data && this.__data__.data.name === name;
		}).get(0);
	}

	// ---------- actions ----------

	function addParents() {
		apply(function (dataset, node) { family.addParents(dataset, node.name); }, true);
	}
	function addPartner(without, same) {
		apply(function (dataset, node) {
			var added = family.addPartner(dataset, node.name, without, same);
			if (without || same) added[1].display_name = t('no_children_name');
			chosen = {name: node.name, partner: added[0].name};		// the next child is with this partner
		}, true);
	}
	// with whom is the next child, for someone who has had several partners: chosen in the card, or just added, else the first
	var chosen = null;
	function withPartner(dataset, name) {
		var list = family.partnersOf(dataset, name);
		if (chosen && chosen.name === name && list.indexOf(chosen.partner) >= 0) return chosen.partner;
		return list.filter(function (n) { return !family.sameSex(dataset, name, n); })[0] || list[0];
	}
	function addSibling(sex, twin) {
		apply(function (dataset, node) {
			if (!family.realParents(dataset, node)) family.addParents(dataset, node.name);		// as the buttons of the table
			family.addSibling(dataset, node.name, sex, false, twin);
		}, true);
	}
	function addChild(sex) {
		apply(function (dataset, node) { family.addChild(dataset, node.name, sex, 1, undefined, withPartner(dataset, node.name)); }, true);
	}
	function addFetus(type, weeks, of) {
		apply(function (dataset, node) {
			// of: [the mother, the father] of a young child, when it is their pregnancy
			if (of) node = family.get(dataset, of[0]);
			var mate = of ? of[1] : withPartner(dataset, node.name), c;
			if (mate && family.sameSex(dataset, node.name, mate)) {		// two women, two men: with a donor, or a surrogate, just added
				var added = family.addPartner(dataset, node.name, false), woman = node.sex === 'F';
				added[0].donor_type = woman ? 'sperm' : 'surrogate';
				added[0].display_name = t(woman ? 'nm_donor_name' : 'nm_surrogate_name');
				chosen = {name: node.name, partner: added[0].name};
				c = added[1]; c.sex = 'U';
			}
			else c = family.addChild(dataset, node.name, 'U', 1, undefined, mate)[0];
			if (type === 'pregnancy') c.ongoing = true;
			if (type === 'miscarriage') c.miscarriage = true;
			if (type === 'ectopic') c.ectopic = true;
			if (type === 'termination') { c.termination = true; c.status = 1; }
			if (type === 'stillbirth') { c.stillbirth = true; c.status = 1; }
			if (weeks) c.comment = weeks + ' ' + t('stillbirth_term');
		}, true);
	}
	NodeMenu.isPregnancy = family.isPregnancy;
	// ... and what became of it: born, a boy or a girl, the
	// term taken off the comment; or a loss, the term kept
	NodeMenu.endPregnancy = function (dataset, c, outcome) {
		// "Grossesse" is no longer his/her name: the one of what he/she is now
		var named = !c.display_name || isDefaultName(c.display_name, {IndivID: c.name}), known = dataset.filter(function (p) { return p !== c; }).map(function (p) { return p.name; });
		end(dataset, c, outcome);
		if (named) { c.display_name = ''; nameAdded(dataset, known, (family.realParents(dataset, c) || [])[1]); }
	};
	function end(dataset, c, outcome) {
		delete c.ongoing;
		if (outcome === 'M' || outcome === 'F') {
			c.sex = outcome;
			var note = String(c.comment || '').replace(/(^|[\s,;]+)\d{1,2}\s*(?:SA|sem\w*|wk|weeks?|w|GA)(?=$|[\s,;.])/i, '').replace(/^[\s,;]+/, '').trim();
			if (note) c.comment = note; else delete c.comment;
			family.syncTwins(dataset, c);
			return;
		}
		c[outcome] = true;
		if (outcome !== 'miscarriage') c.status = 1;
	}
	function endPregnancy(outcome) {
		apply(function (dataset, node) { NodeMenu.endPregnancy(dataset, node, outcome); }, true);
		var opts = state.opts;		// the editor open on this person: its new sex and status
		if (opts && window.gtNodes && gtNodes.refreshEditor) gtNodes.refreshEditor(opts, state.name);
	}
	function remove() {
		var opts = state.opts, name = state.name;
		var dataset = ptree.copy_dataset(current(opts));
		NodeMenu.close();
		ptree.delete_person(opts, dataset, name, function (opts, dataset) {
			opts.dataset = dataset;
			redraw(opts);
			$(document).trigger('fhChange', [opts]);
		});
	}
	function edit() {
		var opts = state.opts, g = findNode(opts, state.name);
		NodeMenu.close();
		if (g) gtNodes.editPerson(opts, g.__data__);
	}

	// "Ajouter une pathologie": the field of the person editor (js/nodes.js), opened if it is not, the cursor in it
	function addDisease() {
		var opts = state.opts, name = state.name, g = findNode(opts, name);
		NodeMenu.close();
		if (!g) return;
		if (!$('#person_details').is(':visible') || $('#id_name').val() !== String(name)) gtNodes.editPerson(opts, g.__data__);
		gtNodes.unfold('diseases');
		var f = document.getElementById('id_dx_new');
		if (f) { f.scrollIntoView({block: 'nearest'}); f.focus(); }
	}

	// "Lier à un conjoint existant": the next click on the drawing chooses the partner;
	// "Fusionner avec…" (mode 'merge'): the person to merge with
	function startLink(mode) {
		var p = person(state.opts, state.name);
		linking = {opts: state.opts, name: state.name, sex: p.sex, mode: mode === 'merge' ? 'merge' : 'partner'};
		NodeMenu.close();
		// the docked editor narrows the drawing and may hide the partner: closed, the whole drawing to choose from
		var $ed = $('#node_properties');
		if ($ed.hasClass('ui-dialog-content') && $ed.dialog('isOpen')) $ed.dialog('close');
		banner = el('div', 'nm-banner');
		banner.id = 'node_menu_banner';
		banner.appendChild(el('span', 'nm-banner-text', linking.mode === 'merge'
			? t('nm_merge_hint').replace('{name}', p.display_name || p.name) : t('nm_link_hint')));
		banner.appendChild(button('nm-banner-cancel', 'fa-times', t('cancel'), endLink));
		document.body.appendChild(banner);
		$('#' + linking.opts.targetDiv).addClass('nm-linking');
	}
	function endLink() {
		if (linking) $('#' + linking.opts.targetDiv).removeClass('nm-linking');
		linking = null;
		if (banner) banner.remove();
		banner = null;
	}
	NodeMenu.isLinking = function () { return !!linking; };
	NodeMenu.link = function (d) {
		var from = linking, other = d.data;
		var opts = from.opts;
		var dataset = ptree.copy_dataset(current(opts));
		if (from.mode === 'merge') {
			var plan = family.mergePlan(dataset, from.name, other.name);
			if (!plan.error && undrawable(family.merge(dataset, from.name, other.name, {}))) plan.error = 'loop';
			if (plan.error) { $(banner).find('.nm-banner-text').text(t('merge_err_' + plan.error)); return; }
			endLink();
			openMerge(opts, dataset, plan);
			return;
		}
		// another person, whose sex is known, who is neither an ancestor nor a descendant
		if (other.name === from.name || other.sex === 'U' || from.sex === 'U' ||
		    lineage(dataset, from.name)[other.name] || lineage(dataset, other.name)[from.name]) {
			$(banner).find('.nm-banner-text').text(t('nm_link_bad'));
			return;
		}
		// already a couple: nothing to add
		if (family.partnersOf(dataset, from.name).indexOf(other.name) >= 0) { endLink(); return; }
		// tied by a "SansEnfant" row, which leaves with their first child: not a pregnancy, which the clinical history would tell
		var child = family.noChildren(dataset, from.name, other.name);
		if (undrawable(dataset.concat([child]))) { $(banner).find('.nm-banner-text').text(t('nm_link_loop')); return; }
		endLink();
		child.display_name = t('no_children_name');
		chosen = {name: from.name, partner: other.name};
		var known = dataset.map(function (p) { return p.name; });
		dataset.splice(family.idx(dataset, from.name) + 1, 0, child);
		nameAdded(dataset, known, from.name);
		opts.dataset = dataset;
		redraw(opts);
		$(document).trigger('fhChange', [opts]);
	};

	// ---------- merging two people: the window that asks which details to keep ----------
	function detailLabel(key) {
		var m = /^(.*)_diagnosis_age$/.exec(key);
		if (m) {
			var names = (typeof dicoD === 'function' ? dicoD() : {}), n = names[m[1]] || m[1].replace(/_/g, ' ');
			return n.charAt(0).toUpperCase() + n.slice(1) + ' (' + t('merge_dx') + ')';
		}
		var g = /^(.+)_gene_test$/.exec(key);
		if (g) return g[1].toUpperCase();
		var known = {display_name: t('ed_tree_name'), age: t('merge_age'), yob: t('merge_yob'), status: t('merge_status'),
		             comment: t('ui_f_comment'), civil_name: t('ui_name'), dbirth: t('ui_dbirth')};
		return known[key] || (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, ' ');
	}
	function detailValue(key, v) {
		if (key === 'status') return String(v) === '1' ? t('yes') : t('no');
		if (/_gene_test$/.test(key) && v && typeof v === 'object')
			return (gtTests.resultText(v) || t('ed_gene_result_unknown')) + (gtTests.details(v) ? ' · ' + gtTests.details(v) : '') + (v.more || []).map(function (x) { return ' ; ' + gtTests.details(x, true); }).join('') + ' (' + (v.type === 'S' ? t('ed_gene_type_S') : v.type === 'T' ? t('ed_gene_type_T') : t('ed_gene_type_unknown')) + ')';
		return v === true ? t('yes') : String(v);
	}
	function openMerge(opts, dataset, plan) {
		var keep = plan.keep, other = plan.remove, locked = family.isProband(family.get(dataset, keep));
		var $d = $('<div id="merge_dialog" class="nm-form"></div>');
		function card(name) {
			var p = family.get(dataset, name);
			var c = $('<label class="nm-merge-card"><input type="radio" name="merge_keep"><span class="nm-merge-tag"></span>' +
			          '<b class="nm-merge-name"></b><span class="nm-merge-meta"></span></label>');
			c.find('input').val(name).prop('checked', name === keep).prop('disabled', locked);
			c.find('.nm-merge-name').text(p.display_name || p.name);
			c.find('.nm-merge-meta').text([p.sex, p.yob, p.age].filter(function (x) { return x; }).join(' · '));
			return c;
		}
		function draw() {
			$d.empty();
			$d.append($('<p class="nm-merge-intro"></p>').text(t('merge_intro')));
			var cards = $('<div class="nm-merge-cards"></div>').append(card(plan.keep)).append(card(plan.remove));
			$d.append(cards);
			cards.find('.nm-merge-card').each(function () {
				$(this).toggleClass('nm-on', $(this).find('input').val() === keep)
					.find('.nm-merge-tag').text($(this).find('input').val() === keep ? t('merge_keep') : t('merge_remove'));
			});
			if (locked) $d.append($('<p class="nm-merge-note"></p>').text(t('merge_index')));
			var now = family.mergePlan(dataset, keep, other);
			if (now.conflicts.length) {
				$d.append($('<div class="nm-section"></div>').text(t('merge_conflicts')));
				now.conflicts.forEach(function (c) {
					var row = $('<div class="nm-merge-conflict"><span class="nm-merge-key"></span></div>');
					row.find('.nm-merge-key').text(detailLabel(c.key));
					[['keep', c.keep], ['remove', c.remove]].forEach(function (o) {
						var l = $('<label class="nm-chip"><input type="radio"><span></span></label>');
						l.find('input').attr('name', 'merge_' + c.key).val(o[0]).prop('checked', o[0] === 'keep').attr('data-key', c.key);
						l.find('span').text(detailValue(c.key, o[1]));
						row.append(l);
					});
					$d.append(row);
				});
			}
			if (now.children.length) {
				var names = now.children.map(function (n) { var p = family.get(dataset, n); return p.display_name || p.name; });
				$d.append($('<p class="nm-merge-note"></p>').text(t('merge_children') + ' ' + names.join(', ')));
			}
			$d.find('input[name=merge_keep]').on('change', function () {
				if (this.value !== keep) { other = keep; keep = this.value; }
				draw();
			});
		}
		draw();
		$d.dialog({
			title: t('merge_title'), modal: true, width: Math.min(460, $(window).width() - 20), dialogClass: 'nm-editor nm-merge',
			close: function () { $d.dialog('destroy').remove(); },
			buttons: [
				{text: t('cancel'), click: function () { $d.dialog('close'); }},
				{text: t('merge_confirm'), 'class': 'nm-merge-ok', click: function () {
					var choices = {};
					$d.find('.nm-merge-conflict input:checked').each(function () { choices[$(this).attr('data-key')] = this.value; });
					var merged = family.merge(dataset, keep, other, choices);
					$d.dialog('close');
					var $ed = $('#node_properties');
					if ($ed.hasClass('ui-dialog-content') && $ed.dialog('isOpen')) $ed.dialog('close');
					opts.dataset = merged;
					redraw(opts);
					$(document).trigger('fhChange', [opts]);
				}}
			]
		});
	}
	NodeMenu.openMerge = openMerge;		// for the tests

	// ---------- the card ----------

	function build(opts, d) {
		var p = d.data, dataset = current(opts);
		var m = el('div', 'nm-menu');
		m.id = 'node_menu';
		m.setAttribute('role', 'dialog');

		var head = el('div', 'nm-head');
		head.appendChild(el('i', 'fa fa-ellipsis-v nm-grip'));
		head.appendChild(el('span', 'nm-title', p.display_name || p.name));
		// in the title bar: the card stays as tall as it was and covers no one more on the drawing
		if (window.GeneTreePhenotypeUI)
			head.appendChild(button('nm-close nm-pheno', 'fa-stethoscope', 'HPO', function () {
				NodeMenu.close();
				GeneTreePhenotypeUI.openForIndivId(p.name);
			}, window.GT_LANG === 'eng' ? 'HPO phenotype' : 'Phénotype HPO'));
		// a disease, the first thing written about someone: one click, in the title bar too (the field of the editor)
		if (typeof opts.edit !== 'function') {
			var dx = button('nm-close nm-dx', 'fa-plus-square', '', addDisease, t('nm_disease'));
			dx.setAttribute('aria-label', t('nm_disease'));
			head.appendChild(dx);
		}
		var x = button('nm-close', 'fa-times', '', function () { NodeMenu.close(); }, t('nm_close'));
		head.appendChild(x);
		m.appendChild(head);
		dragBy(head, m);

		// the editor already opened docked beside the drawing by the same click: no button for it
		var docked = window.gtNodes && gtNodes.isDocked(opts);
		if (!docked)
			m.appendChild(button('nm-full nm-edit', 'fa-pencil', t('nm_edit'), edit));

		// a pregnancy: what became of it, first
		var pregnancy = NodeMenu.isPregnancy(dataset, p);
		if (pregnancy) {
			m.appendChild(el('div', 'nm-section' + (docked ? ' nm-first' : ''), t('nm_end')));
			var born = el('div', 'nm-row nm-end'), lost = el('div', 'nm-row nm-end');
			[[born, 'nm-m', 'nm_end_boy', 'M'], [born, 'nm-f', 'nm_end_girl', 'F'], [lost, '', 'nm_fetus_fcs', 'miscarriage'],
			 [lost, '', 'nm_fetus_img', 'termination'], [lost, '', 'nm_fetus_mfiu', 'stillbirth']].forEach(function (o) {
				var b = button(o[1], null, t(o[2]), function () { endPregnancy(o[3]); });
				b.setAttribute('data-end', o[3]);
				o[0].appendChild(b);
			});
			m.appendChild(born);
			m.appendChild(lost);
		}

		var add = el('div', 'nm-section' + (docked && !pregnancy ? ' nm-first' : ''), t('nm_add'));
		m.appendChild(add);
		// (js/family.js: the parents given to a partner to place him/her, noparents, are not his/her parents)
		if (!family.realParents(dataset, p))
			m.appendChild(button('nm-full', 'fa-level-up', t('nm_parents'), addParents));
		var partners = family.partnersOf(dataset, p.name), size = family.groupSize(p);
		// a couple is a man and a woman on the drawing, or two of the same sex: nothing for someone whose sex is not known, nor for a
		// pregnancy or a loss (said only of someone born)
		var couple = /^[MF]$/.test(p.sex) && !pregnancy && p.ongoing !== true, unborn = pregnancy || p.miscarriage || p.termination || p.stillbirth || p.ectopic;
		if (!couple && !unborn && size === 1) m.appendChild(el('div', 'nm-hint nm-sex-hint', t('nm_sex_hint')));
		if (!couple && size === 1) { /* no partner */ }
		else if (size !== 1) {		// several people in one symbol: no partner nor child for all of them
			m.appendChild(el('div', 'nm-hint nm-group-hint', t(size === 'n' ? 'nm_group_n' : 'nm_group_hint')));
			if (size !== 'n') m.appendChild(button('nm-full nm-group-split', 'fa-th-large', t('nm_group_split').replace('{n}', size), function () {
				apply(function (dataset, node) { family.splitGroup(dataset, node.name); }, true);
			}));
		}
		else if (partners.length < 5) {
			m.appendChild(button('nm-full', 'fa-user-plus', t('nm_partner'), function () { addPartner(false); }, t('nm_partner_title')));
			m.appendChild(button('nm-full nm-nochild', 'fa-user-plus', t('nm_partner_nochild'), function () { addPartner(true); }, t('nm_partner_nochild_title')));
			m.appendChild(button('nm-full nm-samesex', 'fa-user-plus', t(p.sex === 'F' ? 'nm_partner_same_f' : 'nm_partner_same_m'), function () { addPartner(true, true); }, t('nm_partner_same_title')));
		}

		var hasParents = !!family.realParents(dataset, p);
		// (someone without parents in the tree: they are added too, two empty symbols)
		var sib = el('div', 'nm-row'), withThem = hasParents ? undefined : t('nm_sibling_parents');
		sib.appendChild(button('nm-m', 'fa-user-plus', t('nm_brother'), function () { addSibling('M'); }, withThem));
		sib.appendChild(button('nm-f', 'fa-user-plus', t('nm_sister'), function () { addSibling('F'); }, withThem));
		m.appendChild(sib);
		// several unions: with whom the son, the daughter or the pregnancy is
		if (partners.length > 1) {
			var unions = el('div', 'nm-choices nm-with'), now = withPartner(dataset, p.name);
			unions.appendChild(el('span', 'nm-with-label', t('nm_with')));
			partners.forEach(function (n) {
				var q = family.get(dataset, n), b = button('nm-choice' + (n === now ? ' nm-on' : ''), null, q.display_name || q.civil_name || n, function () {
					chosen = {name: p.name, partner: n};
					$(unions).children('.nm-choice').removeClass('nm-on').attr('aria-pressed', 'false');
					$(b).addClass('nm-on').attr('aria-pressed', 'true');
				});
				b.setAttribute('aria-pressed', n === now ? 'true' : 'false');
				b.setAttribute('data-partner', n);
				// which one on the drawing: outlined while the mouse is on the button
				b.addEventListener('mouseenter', function () { $(findNode(opts, n)).addClass('nm-selected'); });
				b.addEventListener('mouseleave', function () { $(findNode(opts, n)).removeClass('nm-selected'); });
				unions.appendChild(b);
			});
			m.appendChild(unions);
		}
		var kids = el('div', 'nm-row');
		if (partners.some(function (n) { return family.sameSex(dataset, p.name, n); })) m.appendChild(el('div', 'nm-hint nm-samesex-hint', t('nm_same_hint')));
		if (size !== 1 || !couple) kids.style.display = 'none';
		kids.appendChild(button('nm-m', 'fa-user-plus', t('nm_son'), function () { addChild('M'); }));
		kids.appendChild(button('nm-f', 'fa-user-plus', t('nm_daughter'), function () { addChild('F'); }));
		m.appendChild(kids);

		if (hasParents && size === 1) {
			var twins = el('div', 'nm-sub');
			twins.appendChild(button('nm-m', null, t('nm_twin_dz_m'), function () { addSibling('M', 'dztwin'); }));
			twins.appendChild(button('nm-f', null, t('nm_twin_dz_f'), function () { addSibling('F', 'dztwin'); }));
			if (p.sex === 'M' || p.sex === 'F')
				twins.appendChild(button(p.sex === 'M' ? 'nm-m' : 'nm-f', null, t(p.sex === 'M' ? 'nm_twin_mz_m' : 'nm_twin_mz_f'),
					function () { addSibling(p.sex, 'mztwin'); }));
			// (of two sexes, they are dizygotic)
			if (p.sex === 'M' || p.sex === 'F')
				twins.appendChild(button(p.sex === 'M' ? 'nm-m' : 'nm-f', null, t(p.sex === 'M' ? 'nm_twin_u_m' : 'nm_twin_u_f'),
					function () { addSibling(p.sex, 'utwin'); }, t('nm_twin_u_title')));
			m.appendChild(toggle('fa-clone', t('nm_twin'), twins));
		}

		// a child under 12: a pregnancy of his or her mother, not his or her own
		var young = parseInt(p.age, 10) < 12 && !partners.length, both = young && family.realParents(dataset, p);
		var ofMother = both ? (family.get(dataset, both[0]).sex === 'F' ? both : [both[1], both[0]]) : null;
		var fetus = el('div', 'nm-sub');
		var types = el('div', 'nm-choices');
		var outcome = 'pregnancy';
		[['pregnancy', 'nm_fetus_ongoing'], ['miscarriage', 'nm_fetus_fcs'], ['stillbirth', 'nm_fetus_mfiu'], ['termination', 'nm_fetus_img'], ['ectopic', 'nm_fetus_geu']]
			.forEach(function (o) {
				var b = button('nm-choice' + (o[0] === outcome ? ' nm-on' : ''), null, t(o[1]), function () {
					outcome = o[0];
					$(types).children().removeClass('nm-on');
					$(b).addClass('nm-on');
				});
				b.setAttribute('data-type', o[0]);
				types.appendChild(b);
			});
		fetus.appendChild(types);
		var weeks = el('input', 'form-control nm-weeks');
		weeks.type = 'number'; weeks.min = 1; weeks.max = 45; weeks.placeholder = t('nm_weeks');
		weeks.addEventListener('click', function (e) { e.stopPropagation(); });
		fetus.appendChild(weeks);
		fetus.appendChild(button('nm-full nm-confirm', null, t('nm_fetus_add'), function () {
			addFetus(outcome, parseInt(weeks.value, 10) || null, ofMother);
		}));
		if (size === 1 && couple) m.appendChild(toggle('fa-circle-o', t(ofMother ? 'nm_fetus_mother' : 'nm_fetus'), fetus, 'nm-fetus'));

		if (size === 1 && couple) m.appendChild(button('nm-full', 'fa-link', t('nm_link'), function () { startLink('partner'); }));

		// merge and delete on one row: the card no taller than before
		var last = el('div', 'nm-row nm-last');
		last.appendChild(button('nm-merge', 'fa-compress', t('nm_merge'), function () { startLink('merge'); }));
		var locked = isLocked(dataset, p.name);
		// a short label: the two buttons hold in the width of the card; the whole one is the tooltip
		var del = button('nm-delete', 'fa-trash', t('nm_delete_short'), locked ? null : remove,
			locked ? t('nm_delete_locked') : t('nm_delete'));
		del.setAttribute('aria-label', t('nm_delete'));
		if (locked) del.disabled = true;
		last.appendChild(del);
		m.appendChild(last);
		return m;
	}

	// a button that shows or hides a small panel below it
	function toggle(icon, label, panel, cls) {
		var box = el('div', 'nm-toggle' + (cls ? ' ' + cls : ''));
		var b = button('nm-full', icon, label, function () {
			$(box).toggleClass('nm-open');
			NodeMenu.reposition();
		});
		box.appendChild(b);
		box.appendChild(panel);
		return box;
	}

	// move the card by its title bar
	function dragBy(handle, m) {
		handle.addEventListener('mousedown', function (e) {
			if (e.target.closest('.nm-close')) return;
			e.preventDefault();
			var sx = e.clientX, sy = e.clientY, dx = state.dx, dy = state.dy;
			function move(ev) { state.dx = dx + ev.clientX - sx; state.dy = dy + ev.clientY - sy; NodeMenu.reposition(); }
			function up() { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); }
			document.addEventListener('mousemove', move);
			document.addEventListener('mouseup', up);
		});
	}

	NodeMenu.open = function (opts, d, anchor) {
		endLink();
		var same = state && state.name === d.data.name;
		var dx = same ? state.dx : 0, dy = same ? state.dy : 0;
		NodeMenu.close();
		state = {opts: opts, name: d.data.name, anchor: anchor, dx: dx, dy: dy};
		menu = build(opts, d);
		document.body.appendChild(menu);
		$(anchor).addClass('nm-selected');
		NodeMenu.reposition();
	};

	NodeMenu.close = function () {
		if (menu) menu.remove();
		if (state && state.anchor) $(state.anchor).removeClass('nm-selected');
		menu = null;
		state = null;
	};

	NodeMenu.isOpen = function () { return !!menu; };
	NodeMenu.current = function () { return state ? state.name : null; };

	// place the card beside its person, inside the window
	NodeMenu.reposition = function (again) {
		if (!menu) return;
		var a = state.anchor;
		if (!a || !document.body.contains(a)) {
			a = findNode(state.opts, state.name);       // the drawing was built again
			if (!a) { NodeMenu.close(); return; }
			state.anchor = a;
			$(a).addClass('nm-selected');
		}
		var r = a.getBoundingClientRect();
		var w = menu.offsetWidth, h = menu.offsetHeight;
		var vw = window.innerWidth, vh = window.innerHeight;
		// the editor docked on the right of the drawing (js/nodes.js): the card stays on its left
		var side = document.querySelector('#pedigree_area.gt-side-open .gt-side');
		if (side) {
			var sr = side.getBoundingClientRect();
			if (sr.width && sr.top < vh && sr.bottom > 0 && sr.left > r.right) vw = Math.min(vw, sr.left);
		}
		// beside the person, on the side where the card hides the fewest people (the partner is often on the right); the
		// same side afterwards, while the page scrolls
		var places = [[r.right + 12, r.top - 8], [r.left - w - 12, r.top - 8], [r.left - w / 2 + r.width / 2, r.bottom + 12], [r.left - w / 2 + r.width / 2, r.top - h - 12],
			[r.left - w - 12, r.top - h - 12], [r.right + 12, r.top - h - 12], [r.left - w - 12, r.bottom + 12], [r.right + 12, r.bottom + 12]];
		if (state.place === undefined) {
			var drawing = document.getElementById(state.opts.targetDiv), zone = drawing ? drawing.getBoundingClientRect() : {left: 0, top: 0, right: vw, bottom: vh};
			var others = $('#' + state.opts.targetDiv + ' .diagram > g').filter(function () { return this !== a && this.__data__ && this.__data__.data && !this.__data__.data.hidden; })
				.map(function () { return this.getBoundingClientRect(); }).get()
				.filter(function (b) { return b.width && b.right > zone.left && b.left < zone.right && b.bottom > zone.top && b.top < zone.bottom; });
			var best = Infinity;
			places.forEach(function (at, i) {
				var x = Math.max(8, Math.min(at[0], vw - w - 8)), y = Math.max(8, Math.min(at[1], vh - h - 8));
				var over = function (b) { return b.left < x + w && b.right > x && b.top < y + h && b.bottom > y; };
				var cost = others.filter(over).length + (over(r) ? 100 : 0) + i * 0.1;       // never on the person
				if (cost < best) { best = cost; state.place = i; }
			});
		}
		var left = places[state.place][0] + state.dx, top = places[state.place][1] + state.dy;
		left = Math.max(8, Math.min(left, vw - w - 8));
		top = Math.max(8, Math.min(top, vh - h - 8));
		// less room since the side was chosen (the editor has opened on the right): not on the person, another side
		if (again !== true && !state.dx && !state.dy && left < r.right && left + w > r.left && top < r.bottom && top + h > r.top) {
			state.place = undefined;
			return NodeMenu.reposition(true);
		}
		menu.style.left = left + 'px';
		menu.style.top = top + 'px';
	};

	$(document).on('keydown', function (e) {
		if (e.key !== 'Escape') return;
		if (linking) endLink();
		else NodeMenu.close();
	});
	// a click elsewhere closes the card (a click on a person is handled by the drawing)
	document.addEventListener('mousedown', function (e) {
		if (e.target.closest && (e.target.closest('#node_menu') || e.target.closest('.diagram > g'))) return;
		NodeMenu.close();     // while choosing a partner, the drawing can still be moved: Esc or Annuler stop it
	}, true);
	$(window).on('resize', function () { NodeMenu.reposition(); });
	window.addEventListener('scroll', function () { NodeMenu.reposition(); }, true);

}(window.NodeMenu = window.NodeMenu || {}, jQuery));
