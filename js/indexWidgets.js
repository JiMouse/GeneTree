
$(document).ready(function(){
	
	// Set dialog form
	var dialog, obj, index;
	var sex;
	var width;
	// wide box (2 columns of fields) when the screen allows it, so the dialog fits without scrolling
	function dialogSize() {
		var w = $(window).width(), h = $(window).height();
		var wide = w >= 768;
		return {
			wide: wide,
			width: wide ? Math.min(860, w - 40) : Math.min(480, w - 16),
			maxHeight: wide ? Math.max(400, h - 40) : h - 16
		};
	}
	// beside the editor of the person when the window has the room for both; else over it. On a phone, at the top: the next
	// tab can be higher, and its buttons have to stay in the window
	function placeBox() {
		var size = dialogSize(), panel = fromEditor ? $('#node_properties').closest('.ui-dialog') : $();
		dialog.dialog("widget").toggleClass("gt-info-wide", size.wide).toggleClass("gt-info-tabs-only", fromEditor);
		dialog.dialog("option", {width: size.width, maxHeight: size.maxHeight});
		var room = panel.is(':visible') && panel.get(0).getBoundingClientRect().left - size.width - 12 >= 0;
		dialog.dialog("option", "position", room ? { my: "right-12 top", at: "left top", of: panel, collision: "fit" }
			: !size.wide ? { my: "center top", at: "center top+8", of: window }
			: panel.is(':visible') ? { my: "left top", at: "left+8 top+8", of: window }
			: { my: "center", at: "center", of: window });
	}
	// a phone turned on its side (its keyboard changes the height only: the box stays where it is)
	var windowWidth = $(window).width();
	$(window).on('resize', function() {
		if($(window).width() === windowWidth) return;
		windowWidth = $(window).width();
		if(dialog && dialog.dialog('isOpen')) placeBox();
	});
	width = dialogSize().width;
	// same look as the person editor of the pedigree (.nm-editor, css/drawing.css)
	dialog = $( "#supp_info" ).dialog({
		autoOpen: false,
		classes: {
			"ui-dialog": "nm-editor gt-info-dialog"
		},
		width: width,
		maxHeight: dialogSize().maxHeight,
		// modal: true,
		buttons: {
			"Sauvegarder": updateHot,
			"Annuler": function() {
				$( this ).dialog( "close" );
			}
		}
	})
	$(".ui-dialog-buttonset .ui-button").addClass('custom-btn');
	$(".gt-info-dialog .ui-dialog-buttonset .ui-button").removeClass('custom-btn')
		.first().addClass('gt-tb-btn gt-tb-primary').end().last().addClass('gt-tb-btn');

	// The person shown: obj is a working copy of the table, index his/her row in it, before the row as it was when
	// the box opened. "Sauvegarder" writes in the table, as it is then, only what the box changed.
	var before = null, consultandNow, fromEditor = false;
	var GENE_TESTS = ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'rad51d', 'rad51c', 'brip1', 'bard1', 'hoxb13'];
	var $info = $( "#supp_info" );
	function clone(o) { return JSON.parse(JSON.stringify(o)); }
	function sexRadios() { return $info.find('input[name=sex]'); }	// the person editor of the drawing has its own "sex"

	// "Consultant(e)": the one whom the files and the letters are about ("proband"), or seen with him or her ("consultand")
	$("#proband").on('click', function(e) {
		if(!$(this).is(':checked')) { consultandNow = null; return; }
		e.preventDefault();		// ticked by the answer
		let first = obj.find(function(r) { return r.proband === true || r.proband === 'true'; }), named = function(r) { return r ? $.trim(r.civil_name || r.Name || '') : ''; };
		askConsultand(named(first), named(obj[index]), function() {
			consultandNow = 'with';
			$('#proband').prop('checked', true);
		}, function() {
			consultandNow = 'first';
			$('#proband').prop({checked: true, disabled: true});
		});
	});
	// row i is the consultand the files and the letters are about; keep: the one before stays a consultand
	window.setFirstConsultand = function(rows, i, keep) {
		rows.forEach(function(r, j) {
			let was = r.proband === true || r.proband === 'true';
			if(j === i) { r.proband = true; delete r.consultand; return; }
			delete r.proband;
			if(was) { if(keep) r.consultand = true; else delete r.consultand; }
		});
	};
	// someone is the consultand already: this person too, or instead? (also the box of the editor of the drawing, js/nodes.js)
	window.askConsultand = function(first, name, add, replace) {
		var agreed = null, fill = function(s) { return s.replace(/\{(first|name)\}/g, function(m, k) { return k === 'first' ? first : name; }); };
		var answer = function(what) { return function() { agreed = what; $( this ).dialog( "close" ); }; };
		$('<div id="msgDialog" style="white-space: pre-line"></div>').text(fill(lang.consultand_dialog)).dialog({
			title: lang.consultand_title,
			width: Math.min(420, window.innerWidth - 20),
			// modal: true,
			classes: {
				"ui-dialog": "custom-background",
				"ui-dialog-titlebar": "custom-theme",
				"ui-dialog-title": "custom-theme text-center",
				// "ui-dialog-titlebar-close":"custom-btn",
				"ui-dialog-content": "custom-background",
				"ui-dialog-buttonpane": "custom-background"
			},
			buttons: [
				{ text: lang.consultand_add, click: answer(add) },
				{ text: lang.consultand_replace, click: answer(replace) },
				{ text: lang.consultand_cancel, click: answer(null) }
			],
			close: function() {
				$( this ).dialog( "destroy" ).remove();
				if(agreed) agreed();
			}
		});
		$(".ui-dialog-buttonset .ui-button").not('.gt-info-dialog .ui-button').addClass('custom-btn');
	};

	// every field empty, the first tab shown: nothing is left of the person shown before
	function resetForm() {
		$info.add('#oc_use_div, #alcohol_div, #mht_use_div').find('input, textarea, select').each(function() {
			if(this.type === 'radio' || this.type === 'checkbox') this.checked = false;
			else if(this.tagName === 'SELECT') this.value = $(this).find('option[value="-"]').length ? '-' : this.value;
			else this.value = '';
		});
		$('#select_all_gene_tests').val('reset');
		$('#proband').prop('disabled', false);
		$('#dbirth_msg').hide();
		oc_use = undefined; alcohol = 0;
		$('#mht_use_detail').hide();
		consultandNow = undefined;
	}

	// another family (file, template, reset...): the person shown is no longer there
	$(document).on('gtFamilyReplaced', function() {
		if(dialog.dialog('isOpen')) dialog.dialog('close');
		resetForm();
		obj = undefined; index = undefined; before = null;
	});

	// one tab at a time; the risk factors of CanRisk and the receptors are for women only
	function showTab(href) {
		$('#info .hideTab').hide();
		$('#tablist .current').removeClass("current custom-btn-light").attr('aria-selected', 'false');
		$('#tablist a[href="' + href + '"]').addClass('current custom-btn-light').attr('aria-selected', 'true');
		$('#info ' + href).show();
	}
	// The tabs of someone of this sex. Oncology ("canrisk": all but the genes) and NeuroDev can be hidden (menu Affichage,
	// js/view-settings.js); their values are kept.
	function personInfoTabs(s) {
		var shown = window.gtView ? gtView.tabs() : {canrisk: true, neurodev: true};
		return {canrisk: s === 'F' && shown.canrisk, bc_pathology: shown.canrisk, surgery: shown.canrisk, gene_test: true, neurodev: shown.neurodev};
	}
	// The editor of the drawing (js/nodes.js) opens the form on one part only: oncology (risk factors, genes, pathology,
	// operations; "canrisk"), or NeuroDev, without the row of tabs. From the table: every tab (part null).
	var PARTS = {canrisk: ['canrisk', 'gene_test', 'bc_pathology', 'surgery'], neurodev: ['neurodev']}, part = null;
	function showTabsFor(s) {
		sex = s;
		var tabs = personInfoTabs(s), of = PARTS[part] || Object.keys(tabs);
		Object.keys(tabs).forEach(function(t) { $('#tablist a[href="#' + t + '"]').closest('li').toggle(tabs[t] && of.indexOf(t) >= 0); });
		$('#tablist').toggle(of.length > 1);
		$('#receptors').toggle(s === 'F');
		showTab('#' + (part === 'neurodev' ? 'neurodev' : tabs.canrisk ? 'canrisk' : 'gene_test'));
	}
	// the title of the box: the person, and the part shown
	function boxTitle(name) {
		return part ? name + ' · ' + lang[part === 'neurodev' ? 'neurodevTab' : 'ed_tab_canrisk'] : name;
	}
	$(document).on('gtTabsChanged', function() { if(before && !part) showTabsFor(sex); });
	sexRadios().on('change', function() { showTabsFor(this.value); showSD(); });

	// the live-born children of the person: neither a pregnancy (ongoing or lost, whatever its sex) nor someone adopted
	// into the family. CanRisk counts the births, not the children raised
	function childrenRows(rows, i) {
		return rows.filter(function(r) {
			if(r.FathID != rows[i].IndivID && r.MothID != rows[i].IndivID) return false;
			return !/^(miscarriage|termination|stillbirth|ectopic|pregnancy|no_children|infertility|adopted_in)$/.test(optionKind(r.Option));
		});
	}
	function year(v) { let n = Number(v); return /^\s*\d{4}\s*$/.test(String(v)) ? n : null; }
	function showChildren(yob) {
		let kids = childrenRows(obj, index),
			years = kids.map(function(r) { return year(r.Yob); }).filter(function(y) { return y !== null; }),
			first = years.length && year(yob) !== null ? Math.min.apply(null, years) - year(yob) : null;
		$( "#parity" ).val(kids.length);
		$( "#first_birth" ).val(first !== null && first > 0 ? first : '');
	}

	// height (cm) and weight (kg) -> BMI, as they are typed
	function bmiFrom(hgt, wgt) {
		let h = parseFloat(String(hgt).replace(',', '.')), w = parseFloat(String(wgt).replace(',', '.'));
		return h > 0 && w > 0 ? (w / ((h/100)*(h/100))).toFixed(2) : '';
	}
	// the same height and weight in the tab NeuroDev, when the form is open on every tab
	let measures = null;
	// who the person is now, for the standard deviations of the tab NeuroDev: the record beside the form, or the table, can
	// change the sex or the date of birth while it is open. From the table, the form has these fields itself
	function personNow() {
		let r = hot.getSourceData().find(function(q) { return before && String(q.IndivID) === String(before.IndivID); }) || before || {},
			p = {sex: r.Sex, dbirth: r.dbirth, yob: r.Yob, age: r.Age, status: r.Deceased};
		if(!fromEditor) {
			let typed = $('#dbirth').val(), born = readBirthDate(typed);
			if(born) p.dbirth = born.date; else if(!/\d/.test(typed)) delete p.dbirth;
			p.sex = sexRadios().filter(':checked').val() || p.sex;
		}
		return p;
	}
	function showSD() {
		if(!before || !measures || !dialog.dialog('isOpen')) return;
		$('#birthData').get(0).__show();
		measures.show();
	}
	if(window.hot && $info.length) hot.addHook('afterChange', showSD);
	$('#hgt, #wgt').on('input', function() { if(measures) measures.set(this.id, this.value); });
	$('#neurodev').on('gtmeasure', function(e, key, value) { if(key !== 'hc') $('#' + key).val(value).trigger('change'); });
	$('#hgt, #wgt').on('input change', function() {
		let bmi = bmiFrom($('#hgt').val(), $('#wgt').val());
		// a BMI read from a CanRisk file, without a weight, is kept
		if(bmi !== '' || (before && before.wgt)) $('#bmi').val(bmi);
	});

	if($info.length) maskBirthDate().on('input change', function() {
		let born = readBirthDate($(this).val());
		$('#dbirth_msg').hide();
		if(born && obj) showChildren(born.year);	// age at first birth
		showSD();
	});

	// "Nom" and "Prénom": saved only once one of them is changed (civilEdited), an older name is left as it was
	let civilEdited = false;
	$('#civil_last, #civil_first').on('input change', function() {
		civilEdited = true;
		$('#civil_check').hide();
	}).on('change', function() {	// as they are kept: "DUPONT", "Marie"
		let parts = cleanCivilParts($('#civil_last').val(), $('#civil_first').val());
		$('#civil_last').val(parts.last); $('#civil_first').val(parts.first);
	});
	$('#civil_confirm').on('click', function() { $('#civil_last').trigger('change'); });

	// Set onclick action
	$( "#supp_edit_info" ).on( "click", function() {
		let sel = hot.getSelectedLast();
		openPersonInfo(sel ? sel[0] : 0); //selected row
	});
	// from the drawing: the person of the editor (js/nodes.js), on this part ("canrisk" or "neurodev"). The identity and
	// the comment are in the editor, beside the box: not shown here a second time.
	window.openPersonInfoById = function(name, wanted) {
		let i = family.idx(gtHistory.current(opts), name);
		if(window.tableTreeSync) tableTreeSync.toTable();	// someone just added on the drawing
		let rows = hot.getSourceData(), row = rows.findIndex(function(r) { return String(r.IndivID) === String(name); });
		if(row < 0) row = i;	// added on the drawing: the Id. made there became a number in the table, the rows keep their order
		// already open for this person: the other part, what is typed and not saved yet is kept
		let me = rows[row];
		if(me && before && fromEditor && dialog.dialog('isOpen') && String(before.IndivID) === String(me.IndivID) && (before.Sex === me.Sex || part === 'neurodev' && wanted === part)) {
			if(part !== wanted) {
				part = wanted;
				showTabsFor(me.Sex);
				dialog.dialog('option', 'title', boxTitle(me.Name));
			}
			dialog.dialog('moveToTop');
			return;
		}
		openPersonInfo(row, wanted);
	};

	function openPersonInfo(row, wanted) {
		resetForm();
		obj = clone(hot.getSourceData());
		// the selection can point past the end of the table (e.g. after a reset)
		index = row >= 0 && row < obj.length ? row : 0;
		before = clone(obj[index]);
		part = wanted || null;
		fromEditor = !!part;
		let me = obj[index], has = function(v) { return v !== undefined && v !== null && v !== ''; };

		//name
		var name = me['Name'];
		$( "#form_id_name" ).val(name);

		//proband
		let proband = me.proband === true || me.proband === 'true';
		$("#proband").prop({checked: proband || me.consultand === true, disabled: proband});

		//civil_name, date of birth, comment
		let civilParts = civilNameParts(me);
		$( "#civil_last" ).val(civilParts.last);
		$( "#civil_first" ).val(civilParts.first);
		$( "#civil_check" ).toggle(!civilParts.sure);
		civilEdited = false;
		$( "#dbirth" ).val(has(me['dbirth']) ? me['dbirth'] : '');
		$( "#form_id_comment" ).val(has(me['comment']) ? me['comment'] : '');

		//sex
		sexRadios().filter('[value="' + me['Sex'] + '"]').prop("checked",true);
		showTabsFor(me['Sex']);

		//genetic tests 
		GENE_TESTS.forEach(function(g) {
			let t = gtTests.testOf(me, g+'_gene_test');		// or what the negative panel says of it
			if(!t || !t.type) return;
			$( '#'+g+'_gene_test' ).val(t.type);
			$( '#'+g+'_gene_test_result' ).val(t.result);
		});

		let byPanel = gtTests.byPanel(me);
		$('#gene_panel_note').text(byPanel.length ? lang.gt_by_panel + ' ' + byPanel.join(', ') + '.' : '').toggle(byPanel.length > 0);

		//CanRisk and anapath fields
		showChildren(me.Yob);
		['menarche','bmi','menopause','mdensity','hgt','wgt','tl','endo',
			'er_bc_pathology','pr_bc_pathology','her2_bc_pathology','ck14_bc_pathology','ck56_bc_pathology'].forEach(function(key) {
			if(has(me[key])) $( '#'+key ).val(me[key]);
		});
		// files saved before the BMI was computed, or with a height changed since
		let bmi = bmiFrom(me.hgt, me.wgt);
		if(bmi !== '') $( '#bmi' ).val(bmi);

		//oc use
		oc_use = me['oc_use'];
		if(has(oc_use)) {
			if(oc_use == 'N') {
				$("#oc_use").val('N');
			} else {
				$("#oc_use").val('Y');
				let parts = String(oc_use).replace("<","").split(':');
				$("input[name=oc_usage][value=Yes]").prop("checked",true)
				$('input[name=oc_use_2_radio][value=' + (parts[0] == 'C' ? 'Yes' : 'No') + ']').prop("checked",true);
				$("input[name=OC_yrs_radio]").filter(function() { return this.value === parts[1]; }).prop("checked",true);
			}
		}

		//alcohol
		alcohol = me['alcohol'];
		if(has(alcohol)) $("#alcohol").val(alcohol > 0 ? 'Y' : 'N');

		//mht_use
		showMht();

		//neurodevelopment (js/neurodev.js): the tab in the language of the page, the person's values
		if(window.gtNeurodev && document.getElementById('neurodev')) {
			gtNeurodev.render(document.getElementById('neurodev'), window.GT_LANG === 'eng' ? 'en' : 'fr');
			gtNeurodev.fill(document.getElementById('neurodev'), me.neurodev);
			//the pregnancy and the birth, above (js/birth.js)
			let born = $('<div id="birthData"></div>').prependTo('#neurodev').get(0);
			gtBirth.render(born, window.GT_LANG === 'eng' ? 'en' : 'fr', function() { return personNow().sex; });
			gtBirth.fill(born, me.birth);
			//the measurements, below the birth: those of the record (js/growth.js)
			measures = window.gtGrowth ? gtGrowth.fields($('<div id="measuresData"></div>').insertAfter(born).get(0), me, personNow) : null;
		}

		//operations, MMR and polyps (js/oncology.js)
		if(document.getElementById('surgery')) gtOnco.render(document.getElementById('tumours'), document.getElementById('surgery'), me);

		//title, and the buttons in the language of the page
		dialog.dialog({title: boxTitle(name)})
		dialog.dialog("widget").find('.ui-dialog-buttonset button').first().text(lang.save_btn || 'Sauvegarder')
			.end().last().text(lang.cancel || 'Annuler');
		placeBox();
		dialog.dialog( "open" );
		placeBox();		// once its height is known
		$info.scrollTop(0);
		// on a touch screen, no field is chosen: the keyboard would cover half of the form
		if(window.matchMedia && matchMedia('(pointer: coarse)').matches) dialog.dialog("widget").trigger('focus');
		else if(fromEditor) $('#info > .hideTab:visible').find('input:enabled:visible, select:enabled:visible').first().trigger('focus');
	}

	function updateHot() {
		if(!before) return;
		let me = obj[index];

		//opened from the drawing: only the tabs are shown, the identity stays as it is
		if(!fromEditor) {
			//date of birth: a date that does not exist is not saved
			let date = /\d/.test($( "#dbirth" ).val()) ? $( "#dbirth" ).val() : '', born = readBirthDate(date);
			if(date !== '' && !born) {
				$('#dbirth_msg').text(lang.ui_v_ddn).show();
				$( "#dbirth" ).focus();
				return;
			}

			//name
			me['Name'] = $( "#form_id_name" ).val();

			//civil_name
			if(civilEdited) setCivilName(me, $( "#civil_last" ).val(), $( "#civil_first" ).val());

			//"Nom" and "Prénom" also become the name in the table and on the drawing,
			//unless the name is one the user typed
			let civil = $.trim(me['civil_name'] || '');
			if (civil !== '' && (isDefaultName(me['Name'], me) || (before.civil_name && me['Name'] === before.civil_name))) me['Name'] = civil;

			//date of birth, with the year of birth and the age (not the age at death)
			if(!born) delete me['dbirth'];
			else if(born.date !== before.dbirth) { $.extend(me, birthCellChanges(born.date, me)); $.extend(me, diagnosisAgesAgain(me)); }

			//sex ("U": none of the two buttons)
			let checked = sexRadios().filter(':checked').val();
			if(checked) me['Sex'] = checked;

			//comment
			addKeyToObject(obj, index, 'comment', 'form_id_comment');
		}

		//genetic tests
		GENE_TESTS.forEach(function(g) {
			let type = $( '#'+g+'_gene_test' ).val(), result = $( '#'+g+'_gene_test_result' ).val(), was = before[g+'_gene_test'], shown = gtTests.testOf(before, g+'_gene_test');
			if(shown && shown.type === type && shown.result === result) return;	// not touched here: a test without its result yet is kept, one of the panel is not written
			if((type === 'S' || type === 'T') && /^[PNV]$/.test(result)) {
				// the variant, its class and the other details are kept, in agreement with the result (js/gene-tests.js)
				let one = [{name: 'me'}];
				if(was) one[0][g+'_gene_test'] = was;
				gtTests.set(one, 'me', g+'_gene_test', 'type', type);
				if(!was || was.result !== result) gtTests.set(one, 'me', g+'_gene_test', 'result', result);
				me[g+'_gene_test'] = one[0][g+'_gene_test'];
			}
			else
				delete me[g+'_gene_test'];
		});

		//neurodevelopment: the tab, and its diagnoses as diseases of the person (drawn, in the legend, in the text)
		if(window.gtNeurodev && document.getElementById('neurodev')) {
			let nd = gtNeurodev.read(document.getElementById('neurodev'));
			if(JSON.stringify(nd) !== JSON.stringify(before.neurodev)) {
				if(nd) me.neurodev = nd; else delete me.neurodev;
				gtNeurodev.syncDiseases(me, before.neurodev, nd, window.GT_LANG === 'eng' ? 'en' : 'fr', window.GeneTreePhenotype);
			}
		}

		//the pregnancy and the birth
		if(document.getElementById('birthData')) {
			let b = gtBirth.read(document.getElementById('birthData'));
			if(b) me.birth = b; else delete me.birth;
		}

		//operations, MMR and polyps: an age that cannot be is said, and nothing is saved
		if(document.getElementById('surgery') && gtOnco.read(document.getElementById('tumours'), document.getElementById('surgery'), me)) {
			showTab('#surgery');
			return;
		}

		//CanRisk fields
		if(me['Sex'] == 'F') {
			let Canriskfield=['menarche','parity','first_birth','menopause','mdensity','hgt','wgt','bmi','tl','endo', //except 'oc_use','alcohol','mht_use'
				'er_bc_pathology','pr_bc_pathology','her2_bc_pathology','ck14_bc_pathology','ck56_bc_pathology'];
			for (let j = 0; j < Canriskfield.length; j++) {  
				addKeyToObject(obj, index, Canriskfield[j])
			};
			//a height or a weight typed over the one of an earlier day: a new visit, of today, the earlier one kept (js/measures.js)
			if(before.measured_on && before.measured_on !== gtMeasures.today() && gtMeasures.changes(before, me).changed.length && !(measures && measures.typed())) gtMeasures.renew(me, before);
		}
		if(measures && measures.typed()) measures.save(me, before);

		//the table as it is now, with what changed here
		let rows = clone(hot.getSourceData()),
			i = rows.findIndex(function(r) { return String(r.IndivID) === String(before.IndivID); });
		if(i < 0) { dialog.dialog( "close" ); return; }	// deleted meanwhile
		Object.keys($.extend({}, before, me)).forEach(function(key) {
			if(JSON.stringify(before[key]) === JSON.stringify(me[key])) return;
			if(me[key] === undefined || me[key] === null) delete rows[i][key]; else rows[i][key] = me[key];
		});
		if(consultandNow === 'first') setFirstConsultand(rows, i, false);
		else if(consultandNow === 'with') rows[i].consultand = true;
		else if(consultandNow === null) delete rows[i].consultand;

		//sex changed: the partners and the children follow, after the same question as in the table
		let touched = me['Sex'] !== before.Sex ? changeSexInRows(rows, i) : [];
		if(touched.length) {
			confirmSexChange(rows, i, touched, function() { save(rows, i); }, function() {
				sexRadios().prop('checked', false).filter('[value="' + before.Sex + '"]').prop('checked', true);
				showTabsFor(before.Sex);
			});
			return;
		}
		save(rows, i);
	}

	function save(rows, i) {
		let shown = fromEditor ? String(rows[i].IndivID) : $('#id_name').val();	// person of the editor of the drawing
		//reinject in hot (whole table)
		hot.loadData(rows);

		//close dialog
		dialog.dialog( "close" );
		before = null;

		//the drawing at once, and its editor with the new values
		if(window.tableTreeSync) {
			tableTreeSync.toTree();
			gtNodes.refreshEditor(opts, shown);
		}
	}

	addKeyToObject=function(obj,i, key, jsname=key){
		if($( "#"+jsname ).val()=="" || $( "#"+jsname ).val()=="-") {	// "-": nothing chosen in a list
			delete obj[i][key];
		} else if($( "#"+jsname ).val()!=null && $( "#"+jsname ).val()!=undefined) {
			obj[i][key]=$( "#"+jsname ).val();
		}
	}

	$('#tablist li').click(function(e) {
		e.preventDefault();
		showTab($(this).find('a:first').attr('href'));
	});

	// the buttons of the boxes opened by a list, and their texts in the language of the page (it can change)
	function boxButtons(save) {
		return [{text: 'Sauvegarder', click: save}, {text: 'Annuler', click: function() { $( this ).dialog( "close" ); }}];
	}
	// width: on a wide screen; never wider or higher than the window
	function boxInLanguage(box, title, width) {
		$(box).dialog('option', {width: Math.min(width, $(window).width() - 16), maxHeight: $(window).height() - 16, position: {my: 'center', at: 'center', of: window}})
			.dialog('widget').find('.ui-dialog-buttonset .ui-button').addClass('custom-btn');
		$(box).dialog('option', 'title', title).dialog('widget').find('.ui-dialog-buttonset button').first().text(lang.save_btn)
			.end().last().text(lang.cancel);
	}

	// oc_use
	dialogOc_use = $("#oc_use_div").dialog({
		autoOpen: false,
		classes: {
			"ui-dialog": "custom-background",
			"ui-dialog-titlebar": "custom-theme",
			"ui-dialog-title": "custom-theme text-center",
			// "ui-dialog-titlebar-close":"custom-btn",
			"ui-dialog-content": "custom-background",
			"ui-dialog-buttonpane": "custom-background"
		},
		modal: true,
		open: function() { boxInLanguage(this, lang.oc_use_title, 420); },
		buttons: boxButtons(function() {
			let recent = $('input[name="oc_use_2_radio"]:checked').val(), years = $('input[name="OC_yrs_radio"]:checked').val();
			if($('input[name=oc_usage]:checked').val() === 'No') oc_use = 'N';
			// both answers make the code ("F:7"): without them CanRisk would read a former use of an unknown duration
			else if(!recent || !years) { $('#oc_use_msg').text(lang.oc_use_missing).show(); return; }
			else oc_use = (recent === 'Yes' ? 'C' : 'F') + ':' + (years === '1' ? '<' : '') + years;
			obj[index]['oc_use'] = oc_use;
			$( this ).dialog( "close" );
		}),
		close: function() { showOc(); }
	})
	$(".ui-dialog-buttonset .ui-button").addClass('custom-btn');

	let oc_use;
	// The list as recorded: the box closed without saving changes nothing
	function showOc() {
		let me = obj && obj[index], code = me && me['oc_use'];
		$("#oc_use").val(!code || code === '-' ? '-' : (code === 'N' ? 'N' : 'Y'));
	}
	$('#oc_use_div input').on('change', function() { $('#oc_use_msg').hide(); });
	$("#oc_use").on("change", function () { 
		let oc_use_cat =$("#oc_use").val();
		if(oc_use_cat == "Y") {
			$("input[name=oc_usage][value=Yes]").prop("checked",true)
			$('#oc_use_msg').hide();
			dialogOc_use.dialog( "open" );
		} else if(oc_use_cat == "N") {
			oc_use="N";
			obj[index]['oc_use']=oc_use;
		} else delete obj[index]['oc_use'];
	});

	// alcohol: CanRisk takes grams of pure alcohol per day. The French standard drink is 10 g (10 cl of wine at 12°, 25 cl of
	// beer at 5°, 3 cl of spirits at 40°: Santé publique France); a pint, 50 cl of beer, is two of them.
	const STANDARD_DRINK = 10, DRINKS = {wine: 1, pint: 2, beer: 1, shots: 1};
	// the grams per day of the drinks typed, null when nothing is typed
	function alcoholGrams() {
		let typed = Object.keys(DRINKS).map(function(id) { return [DRINKS[id], parseFloat($('#' + id).val())]; }).filter(function(d) { return d[1] >= 0; });
		if(!typed.length) return null;
		return Math.round(10*STANDARD_DRINK*typed.reduce(function(sum, d) { return sum + d[0]*d[1]; }, 0))/10;
	}
	// under the drinks: the grams given to CanRisk, those recorded while nothing is typed
	function showGrams() {
		let grams = alcoholGrams(), kept = obj && obj[index] ? parseFloat(obj[index]['alcohol']) : NaN;
		if(grams === null && kept >= 0) grams = Math.round(10*kept)/10;
		$('#alcohol_total').text(grams === null ? '' : lang.alcohol_total.replace('{g}', window.GT_LANG === 'eng' ? grams : String(grams).replace('.', ',')));
	}
	$('#alcohol_div input').attr('step', 'any').css('width', '100%').on('input', showGrams);
	dialogAlcohol = $("#alcohol_div").dialog({
		autoOpen: false,
		classes: {
			"ui-dialog": "custom-background",
			"ui-dialog-titlebar": "custom-theme",
			"ui-dialog-title": "custom-theme text-center",
			// "ui-dialog-titlebar-close":"custom-btn",
			"ui-dialog-content": "custom-background",
			"ui-dialog-buttonpane": "custom-background"
		},
		modal: true,
		open: function() { $('#alcohol_div input').val(''); showGrams(); boxInLanguage(this, lang.alcohol_title, 400); },
		buttons: boxButtons(function() {
				let grams = alcoholGrams(), before = obj[index]['alcohol'];
				if(grams !== null) alcohol = obj[index]['alcohol'] = grams;
				// nothing typed: what was recorded is kept; with nothing recorded, an empty box is not "no alcohol"
				else if(before === undefined || before === null || before === '') { $('#alcohol_total').text(lang.alcohol_missing); return; }
				$( this ).dialog( "close" );
		}),
		// closed without saving: what was recorded before is kept, and shown again
		close: function() { showAlcohol(); }
	})
	function showAlcohol() {
		let g = obj && obj[index] ? obj[index]['alcohol'] : undefined;
		$("#alcohol").val(g === undefined || g === null || g === '' ? '-' : (g > 0 ? 'Y' : 'N'));
	}

	let alcohol=0;
	$("#alcohol").on("change", function () { 
		let alcohol_cat =$("#alcohol").val();
		if(alcohol_cat == "Y") {
			dialogAlcohol.dialog( "open" );
		} else if(alcohol_cat == "N") {
			alcohol=0;
			obj[index]['alcohol']=alcohol;
		} else delete obj[index]['alcohol'];
	});

	// mht_use
	dialogMht_use = $("#mht_use_div").dialog({
		autoOpen: false,
		classes: {
			"ui-dialog": "custom-background",
			"ui-dialog-titlebar": "custom-theme",
			"ui-dialog-title": "custom-theme text-center",
			// "ui-dialog-titlebar-close":"custom-btn",
			"ui-dialog-content": "custom-background",
			"ui-dialog-buttonpane": "custom-background"
		},
		modal: true,
		open: function() { boxInLanguage(this, lang.mht_use_title, 600); },
		buttons: boxButtons(function() {
				let recent = $('input[name=mht_use_5]:checked').val(), years = parseFloat($("#mht_use_yrs").val());
				if(!recent) { $('#mht_use_msg').text(lang.mht_use_5_missing).show(); return; }
				let type = $('input[name=mht_use_radio]:checked').val() || 'Unknown', me = obj[index];
				me['mht_use'] = mhtCode(recent, type);
				if(recent === 'Yes') me['mht_use_type'] = type; else delete me['mht_use_type'];
				if(years >= 0) me['mht_use_yrs'] = years; else delete me['mht_use_yrs'];
				$( this ).dialog( "close" );
		}),
		// closed without saving: what was recorded before is shown again
		close: function() { showMht(); }
	})

	// Code of the CanRisk file (bws/risk_factors/bc.py): N never, F former, E current, oestrogen only,
	// C current, other or unknown type. Current: in the last five years, as CanRisk asks it.
	function mhtCode(recent, type) {
		return recent !== 'Yes' ? 'F' : (type === 'KnownEtype' ? 'E' : 'C');
	}
	// The list and, under it, what is recorded: a button that opens the questions again.
	function showMht() {
		let me = obj && obj[index], code = me && me['mht_use'];
		$("#mht_use").val(!code || code === '-' ? '-' : (code === 'N' ? 'N' : 'Y'));
		let text = {F: lang.mht_use_F, E: lang.mht_use_E, C: lang.mht_use_C}[code] || '';
		// "E" without its type: a CanRisk file, or a family saved when GeneTree wrote "E" for a former use
		if(code === 'E' && !me['mht_use_type']) text += ' ' + lang.mht_use_check;
		$('#mht_use_detail').text(text).toggle(text !== '');
	}
	function openMht() {
		let me = obj[index], code = me['mht_use'], type = me['mht_use_type'];
		$('#mht_use_div input[type=radio]').prop('checked', false);
		$('#mht_use_msg').hide();
		$("#mht_use_yrs").val(me['mht_use_yrs'] >= 0 ? me['mht_use_yrs'] : '');
		// "E" without its type is asked again
		let recent = code === 'F' ? 'No' : (code === 'C' || (code === 'E' && type) ? 'Yes' : '');
		$('input[name=mht_use_5]').filter(function() { return this.value === recent; }).prop('checked', true);
		$('input[name=mht_use_radio]').filter(function() { return this.value === type; }).prop('checked', true);
		$('#mhc_use_type').toggle(recent === 'Yes');
		dialogMht_use.dialog( "open" );
	}
	$('input[name=mht_use_5]').on('change', function() {
		$('#mht_use_msg').hide();
		$('#mhc_use_type').toggle(this.value === 'Yes');
	});
	$('#mht_use_detail').on('click', openMht);
	$("#mht_use").on("change", function () {
		let choice = $(this).val(), me = obj[index];
		if(choice == "Y") { openMht(); return; }
		if(choice == "N") me['mht_use'] = 'N'; else delete me['mht_use'];
		delete me['mht_use_yrs'];
		delete me['mht_use_type'];
		showMht();
	});

	// "All the genes": S (searched) or T (direct test), negative; N: every result negative; reset: nothing
	$('#select_all_gene_tests').on('change', function () {
		var tests = $('#gene_test').find("select[name$='_gene_test']"), results = $('#gene_test').find("select[name$='_gene_test_result']");
		// BARD1 and HOXB13 are not in the usual panel: each is filled in by itself (emptied with the others)
		if(this.value !== 'reset') { tests = tests.not('[data-gt-extra-gene]'); results = results.not('[data-gt-extra-gene]'); }
		var set = {S: ['S', 'N'], T: ['T', 'N'], N: [null, 'N'], reset: ['-', '-']}[this.value];
		if(!set) return;
		if(set[0] !== null) tests.val(set[0]).change();
		results.val(set[1]).change();
	});



});