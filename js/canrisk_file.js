// the pathology tests of the CanRisk file (oestrogen, progesterone, HER2, CK14, CK5/6 receptors)
var PATHOLOGY_TESTS = ['er', 'pr', 'her2', 'ck14', 'ck56'];

$(document).ready(function(){
	// The family is identified by the index case's name, "Nom Prénom" (field civil_name):
	// "Lefèvre Hélène" -> "Lefevre_Helene". Accents and characters other than letters,
	// digits, "-" and "_" are dropped, so that the file name works everywhere.
	familyIdentifier = function(dataset) {
		let proband = (dataset || []).find(function (p) { return p.proband; });
		let name = proband && proband.civil_name ? String(proband.civil_name) : '';
		return name.replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/ß/g, 'ss')
			.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_\s-]+/g, ' ')
			.trim().replace(/\s+/g, '_');
	};
	// FamID written in the CanRisk file: 13 characters at most
	canriskFamId = function(identifier) {
		return identifier.slice(0, 13);
	};
	// The family without the names typed, for a file given to a website (CanRisk, BOADICEA): each person is called by his/her
	// place in the family ("Consultant", "Sœur", "Tante mat2", "Fille-Sœur"), or by the Id. of the table when it has no name. The
	// names that GeneTree gave stay. As it is when the box of the menu Affichage is ticked (gtView.riskNames).
	riskFileNames = function() { return typeof gtView !== 'undefined' && gtView.riskNames(); };
	withoutTypedNames = function(dataset) {
		if(riskFileNames()) return dataset;
		let bare = function(s) { return String(s || '').toLowerCase().trim(); };
		let typed = dataset.filter(function(p) { return p.display_name && !isDefaultName(p.display_name, p); }).map(function(p) { return bare(p.display_name); });
		let out = dataset.map(function(p) {
			let n = bare(p.display_name);
			// "Fils-Marie", "Conjoint(e) de Marie": a name GeneTree gave, with a typed one in it
			let holds = typed.some(function(t) { return n === t || n.slice(-t.length - 1) === '-' + t || n.slice(-t.length - 1) === ' ' + t; });
			return $.extend({}, p, holds ? {display_name: ''} : {}, {civil_name: '', last_name: '', first_name: ''});
		});
		let unnamed = function() { return out.filter(function(p) { return !p.display_name; }); };
		// from the index case outwards: a child is named after his/her parent
		for(let left = -1; unnamed().length && unnamed().length !== left;) {
			left = unnamed().length;
			nameAdded(out, []);
			unnamed().forEach(function(p) {
				let parents = (family.realParents(out, p) || []).filter(function(id) { let q = family.get(out, id); return q && q.display_name; });
				// after the parent of the family, not the one married in
				parents.sort(function(a, b) { let own = function(id) { return family.get(out, id).proband || family.realParents(out, family.get(out, id)) ? 1 : 0; }; return own(b) - own(a); });
				if(parents.length) nameAdded(out, out.filter(function(q) { return q !== p; }).map(function(q) { return q.name; }), parents[0]);
			});
		}
		unnamed().forEach(function(p) { p.display_name = String(p.name); });
		return out;
	};
	// Save the CanRisk file at once, named after the index case and dated:
	// canrisk_Dupont_Anne_2026-12-09.txt (canrisk_2026-12-09.txt when there is no name). The name of the file stays on
	// the computer; those in it (the family, the people) are written only when asked for
	saveCanRisk = function(dataset) {
		dataset = withBirthDates(dataset || gtHistory.current(opts));
		let id = familyIdentifier(dataset), famid = riskFileNames() ? canriskFamId(id) : '';
		let text = get_non_anon_pedigree(withoutTypedNames(dataset), get_meta(dataset));
		if(famid) text = text.replace(/^XXXX/mg, famid);
		gtExport.saveFile(opts, text, "canrisk_" + (id ? id + "_" : "") + getFormattedTime() + ".txt");
	};

	$('#save_canrisk').on('click', function (e) {
		downloadCanRisk(gtHistory.current(opts));
	});

	// The CanRisk file has no column for a date of birth, only the year of birth and the age (format
	// specification, canrisk.atlassian.net): both are taken from the date of birth, when it is known.
	// The age of a deceased person is the age at death: left as it is.
	withBirthDates = function(dataset) {
		return (dataset || []).map(function(p) {
			let born = readBirthDate(p.dbirth);
			if(!born || (p.yob && String(p.yob) !== String(born.year))) return withDiagnosisAges(p);
			return withDiagnosisAges($.extend({}, p, {yob: String(born.year)}, String(p.status) === '1' ? {} : {age: String(born.age)}));
		});
	};

	// Deceased members with a cancer used by CanRisk and an age at death, but no year of birth. CanRisk refuses
	// the whole file then ("All family members with cancer must have a valid year of birth", bws/cancer.py) and
	// asks for an estimate.
	deceasedWithoutYob = function(dataset) {
		return (dataset || []).filter(function(p) {
			let age = parseInt(p.age, 10);
			return String(p.status) === '1' && !p.hidden && !p.exclude && !p.no_children && (p.yob === undefined || p.yob === null || $.trim(p.yob) === '' || p.yob == 0) &&
				age >= 1 && age <= 110 && canriskCancers(p).length > 0;
		});
	};

	// The same for someone alive, or not said to be deceased: a cancer used by CanRisk, and neither an age nor a year of birth ("sa tante a
	// eu un cancer du sein à 49 ans"). Asked for with the others, so that the file is not refused once their years are given.
	affectedWithoutAge = function(dataset) {
		let none = function(v) { return v === undefined || v === null || $.trim(v) === '' || v == 0; };
		return (dataset || []).filter(function(p) {
			return String(p.status) !== '1' && !p.proband && !p.hidden && !p.exclude && !p.no_children && none(p.age) && none(p.yob) && canriskCancers(p).length > 0;
		});
	};
	// the youngest this person can be: the age at death, or the latest age at diagnosis
	const leastAge = function(p) {
		if(String(p.status) === '1') return parseInt(p.age, 10) || 0;
		return Math.max.apply(null, [1].concat(Object.keys(p).filter(function(k) { return /_diagnosis_age$/.test(k); })
			.reduce(function(a, k) { return a.concat(splitDiagnosisAges(p[k])); }, []).map(function(a) { return parseInt(a, 10) || 0; })));
	};

	// Year of birth estimated from the closest relatives whose year is known: the same for a brother, a sister
	// or a partner, 28 years from a parent to a child. null when nobody's is known.
	estimateYob = function(dataset, name) {
		const GENERATION = 28, thisYear = new Date().getFullYear();
		let people = {}, seen = {}, level = [[name, 0]];
		dataset.forEach(function(p) { people[p.name] = p; });
		let parentsOf = function(p) { return p.noparents ? [] : [p.father, p.mother].filter(function(n) { return n && people[n]; }); };
		seen[name] = true;
		while(level.length) {
			let found = [], next = [];
			level.forEach(function(x) {
				let p = people[x[0]], yob = parseInt(p.yob, 10), age = parseInt(p.age, 10);
				if(isNaN(yob) && String(p.status) !== '1' && !isNaN(age)) yob = thisYear - age;
				if(x[0] !== name && yob >= 1850 && yob <= thisYear) found.push(yob - x[1]);
				let add = function(n, shift) { if(!seen[n]) { seen[n] = true; next.push([n, x[1] + shift]); } };
				let mine = parentsOf(p);
				dataset.forEach(function(q) {
					let theirs = parentsOf(q);
					if(mine.length && q.name !== p.name && theirs[0] === mine[0] && theirs[1] === mine[1]) add(q.name, 0);
					if(theirs.indexOf(p.name) >= 0) {
						add(q.name, GENERATION);
						theirs.forEach(function(n) { add(n, 0); });
					}
				});
				mine.forEach(function(n) { add(n, -GENERATION); });
			});
			if(found.length) {
				let mean = Math.round(found.reduce(function(a, b) { return a + b; }, 0)/found.length);
				// not after the year that gives the age at death today
				return Math.max(1850, Math.min(mean, thisYear - leastAge(people[name])));
			}
			level = next;
		}
		return null;
	};

	// The people of the family that go in the CanRisk file -> {people, left: [people left out who had something to tell:
	// an unknown sex with an age, a year of birth or a cancer; someone adopted; someone unrelated with a cancer]}.
	// The file knows only men and women related to the index case (format specification: sex "M or F"; bws/pedigree.py
	// refuses the whole file for anyone else, or for someone "not physically connected"):
	//   - a pregnancy, ongoing or lost, is not a member of the family;
	//   - a person of unknown sex is left out, but a parent has the sex of a father or of a mother;
	//   - a person adopted into the family (Option "Adopté") is not a child of the parents who adopted him/her: the file
	//     has no field for it, and the cancers of one side would count for the other. An adopted index case is written
	//     with his/her own descendants only;
	//   - so a person with no blood link to the index case is left out (adopted, a partner without a child).
	canriskMembers = function(dataset) {
		let people = (typeof withoutNoChildren === 'function' ? withoutNoChildren(dataset) : dataset).filter(function(p) { return !p.exclude; });
		let hasParents = function(p) { return p.father !== undefined && p.mother !== undefined && !('noparents' in p) && !p.adopted_in; };
		let sexOfParent = {};
		people.forEach(function(p) { if(hasParents(p)) { sexOfParent[p.father] = 'M'; sexOfParent[p.mother] = 'F'; } });
		let isPregnancy = function(p) { return p.miscarriage || p.termination || p.stillbirth || p.ectopic || p.ongoing === true; };
		let out = [], kept = people.filter(function(p) {
			if(sexOfParent[p.name] || p.proband || (!isPregnancy(p) && (p.sex === 'M' || p.sex === 'F'))) return true;
			if(!isPregnancy(p)) out.push(p);
			return false;
		}).map(function(p) { return p.sex !== 'M' && p.sex !== 'F' && sexOfParent[p.name] ? $.extend({}, p, {sex: sexOfParent[p.name]}) : p; });

		// the people linked to the index case, up by the parents and down by the children
		let index = kept.find(function(p) { return p.proband; });
		if(index) {
			let linked = {}, found = true;
			linked[index.name] = true;
			while(found) {
				found = false;
				kept.forEach(function(p) {
					if(!hasParents(p)) return;
					if(linked[p.name]) [p.father, p.mother].forEach(function(n) { if(!linked[n]) found = linked[n] = true; });
					else if(linked[p.father] || linked[p.mother]) found = linked[p.name] = true;
				});
			}
			kept = kept.filter(function(p) { if(!linked[p.name]) out.push(p); return linked[p.name]; });
		}
		let told = function(p) {
			let sexed = p.sex === 'M' || p.sex === 'F';
			return canriskCancers(p).length > 0 || p.adopted_in || (!sexed && (/[1-9]/.test(String(p.age || '')) || /[1-9]/.test(String(p.yob || ''))));
		};
		return {people: kept, left: out.filter(told)};
	};
	// Identical twins: {name: the character of the pair, "1" to "9" then "A"}. The table marks every twin alike ("JumMZ"):
	// a pair is two of them with the same parents. A third one, or one alone, is not accepted by the file.
	const identicalTwins = function(people) {
		let pairs = {};
		people.forEach(function(p) {
			if(!p.mztwin || p.adopted_in) return;
			let key = [p.father, p.mother, p.mztwin].join('|');
			(pairs[key] = pairs[key] || []).push(p.name);
		});
		return pairs;
	};
	// those written as ordinary brothers or sisters: the third of identical triplets, a pair after the tenth
	canriskTwinsLeft = function(people) {
		let pairs = identicalTwins(people), twin = canriskTwins(people), names = {};
		Object.keys(pairs).filter(function(k) { return pairs[k].length > 1; }).forEach(function(k) {
			pairs[k].forEach(function(n) { if(!twin[n]) names[n] = true; });
		});
		return people.filter(function(p) { return names[p.name]; });
	};
	// A result written in the comment ("BRCA2+", as the free text writes it) and not among the genetic tests of the person:
	// the file gives him/her as untested -> ["Marie : BRCA2+"]
	canriskGenesInComments = function(people, format) {
		let genes = format === 'BOADICEA' ? BOADICEA_GENES : canriskGenes(4), out = [];
		people.forEach(function(p) {
			let found = [];
			String(p.comment || '').replace(/(^|[^\p{L}\p{N}])([A-Z][A-Z0-9]{2,7})([+\-\u2212])(?![\p{L}\p{N}])(\s*\((?:tumeur|tumour)\))?/gu, function(all, before, gene, sign, tumour) {
				let t = gtTests.testOf(p, gene.toLowerCase() + '_gene_test');
				if(tumour || genes.indexOf(gene.toLowerCase()) < 0) return all;
				if(!t || !/^[ST]$/.test(t.type) || !/^[PNV]$/.test(t.result)) found.push(gene + (sign === '+' ? '+' : '\u2212'));
				return all;
			});
			if(found.length) out.push((p.display_name || p.name) + ' : ' + found.join(', '));
		});
		return out;
	};
	canriskTwins = function(people) {
		let pairs = identicalTwins(people), twin = {};
		// sorted: the same character whatever the order of the people (a file read back)
		Object.keys(pairs).filter(function(k) { return pairs[k].length > 1; }).sort().slice(0, 10).forEach(function(k, n) {
			pairs[k].slice(0, 2).forEach(function(name) { twin[name] = '123456789A'.charAt(n); });
		});
		return twin;
	};
	// said once the file is saved: the people left out, who count in no risk, and what CanRisk will ask for before it
	// computes (bws/pedigree.py: the age and the year of birth of the index case)
	// format: "CanRisk", or "BOADICEA" (ExportBOADICEv4, js/main.js), which has the same rules
	tellAfterSaving = function(dataset, format) {
		let members = canriskMembers(dataset), index = members.people.find(function(p) { return p.proband; }), notes = [];
		let newborn = index && yearOnly(index.yob) !== '0' && String(index.age === undefined || index.age === null ? '' : index.age).trim() === '0';	// an age of 0 is one not known, in this file
		if(newborn) notes.push(lang.canrisk_index_newborn);
		else if(index && (wholeNumber(index.age) === '0' || yearOnly(index.yob) === '0')) notes.push(lang.canrisk_index_missing);
		if(index && index.adopted_in) notes.push(lang.canrisk_index_adopted);
		if(members.left.length) notes.push(lang.canrisk_left_out + '\n   - ' + members.left.map(function(p) { return p.display_name || p.name; }).join('\n   - '));
		let triplets = canriskTwinsLeft(members.people);
		if(triplets.length) notes.push(lang.canrisk_triplets + '\n   - ' + triplets.map(function(p) { return p.display_name || p.name; }).join('\n   - '));
		// first: a cancer that CanRisk would use is missing from the file
		let unread = [];
		members.people.forEach(function(p) { canriskCancersUnread(p).forEach(function(d) { unread.push((p.display_name || p.name) + lang.canrisk_colon + d); }); });
		if(unread.length) notes.unshift(lang.canrisk_cancer_unread + '\n   - ' + unread.join('\n   - '));
		let several = members.people.filter(function(p) { return family.groupSize(p) === 'n'; });
		if(several.length) notes.push(lang.canrisk_group_n + '\n   - ' + several.map(function(p) { return p.display_name || p.name; }).join('\n   - '));
		let vus = gtTests.notForCanrisk(members.people, format === 'BOADICEA' ? BOADICEA_GENES : canriskGenes(4));
		if(vus.length) notes.push(lang.canrisk_vus + '\n   - ' + vus.join('\n   - '));
		let inComment = canriskGenesInComments(members.people, format);
		if(inComment.length) notes.push(lang.canrisk_gene_comment + '\n   - ' + inComment.join('\n   - '));
		if(notes.length) alert((lang.canrisk_saved + '\n\n' + notes.join('\n\n')).replace(/CanRisk/g, format || 'CanRisk'));
	};

	// The CanRisk file, after the checks
	downloadCanRisk = function(dataset) {
		askMissingYob(withBirthDates(dataset), canriskErrors, function(dataset) {
			if(!canrisk_check(dataset)) return;
			saveCanRisk(dataset);
			tellAfterSaving(dataset);
		});
	};

	// done(dataset), once the years of birth missing for deceased members have been asked for, with an estimate: they
	// go in the file only (CanRisk's or BOADICEA's), not in the table. Not asked when something else blocks the file
	// (errorsOf): done tells it.
	askMissingYob = function(dataset, errorsOf, done, format) {
		let T = function(k) { return format ? lang[k].replace(/CanRisk/g, format) : lang[k]; };
		let people = canriskMembers(dataset).people, missing = deceasedWithoutYob(people);
		if(missing.length) missing = missing.concat(affectedWithoutAge(people));
		let names = missing.map(function(p) { return p.name; });
		// (left in the family: without them, those linked through them were not checked, and refused once the years were given)
		let withoutCancers = function(p) {
			let q = $.extend({}, p);
			if(names.indexOf(p.name) >= 0) Object.keys(q).forEach(function(k) { if(/_diagnosis_age$/.test(k)) delete q[k]; });
			return q;
		};
		if(!missing.length || errorsOf(dataset.map(withoutCancers)).length) { done(dataset); return; }

		let thisYear = new Date().getFullYear(), $box = $('<div class="nm-form" id="canrisk_yob"></div>');
		$box.append($('<p>').text(T('canrisk_yob_text')));
		missing.forEach(function(p) {
			let guess = String(p.status) === '1' ? estimateYob(dataset, p.name) : null;		// alive: nothing is proposed, the age of today would be made up with it
			$box.append($('<label class="nm-field"></label>')
				.append($('<span>').text((p.display_name || p.name) + ' (' + (String(p.status) === '1' ? lang.canrisk_yob_death.replace('{age}', p.age) : lang.canrisk_yob_alive) + ')'))
				.append($('<input class="nm-input" type="number" min="1850">').attr({'data-name': p.name, max: thisYear - leastAge(p)}).val(guess === null ? '' : guess)));
		});
		$box.append($('<div class="nm-warn" role="alert"></div>').hide());
		$box.dialog({
			title: T('canrisk_yob_title'),
			width: Math.min(440, $(window).width() - 30),
			maxHeight: $(window).height() - 40,
			modal: true,
			classes: {"ui-dialog": "nm-editor gt-info-dialog"},
			buttons: [{
				text: lang.canrisk_yob_ok, 'class': 'gt-tb-btn gt-tb-primary',
				click: function() {
					let years = {}, bad = [];
					$box.find('input').each(function() {
						let y = parseInt(this.value, 10), p = missing.find(function(q) { return q.name === $(this).attr('data-name'); }.bind(this));
						if(!(y >= 1850 && y + leastAge(p) <= thisYear)) bad.push(p.display_name || p.name);
						years[p.name] = String(y);
					});
					if(bad.length) { $box.find('.nm-warn').text(lang.canrisk_yob_bad + ' ' + bad.join(', ')).show(); return; }
					dataset = dataset.map(function(p) { return p.name in years ? withDiagnosisAges($.extend({}, p, {yob: years[p.name]}, String(p.status) === '1' ? {} : {age: String(thisYear - years[p.name])})) : p; });
					$(this).dialog('close');
					done(dataset);
				}
			}, {text: lang.cancel, 'class': 'gt-tb-btn', click: function() { $(this).dialog('close'); }}],
			close: function() { $(this).dialog('destroy').remove(); }
		});
	};

	// Tool: the CanRisk download is blocked while a member with a cancer used by CanRisk
	// (breast, ovary, prostate, pancreas) has no valid age (see canriskAgeErrors, main.js)
	canrisk_check = function(dataset) {
		let errors = canriskErrors(dataset);
		if(errors.length) {
			alert(boadicea.title_canrisk + '\n' + canriskAgeMessage(errors));
			return false;
		}
		return true;
	};
	// one line per person at fault (for the BOADICEA file too, js/main.js)
	canriskErrors = function(dataset) {
		let members = canriskMembers(dataset || []), errors = canriskAgeErrors(members.people);
		// a cancer in someone of unknown sex would be lost: the sex is asked for
		members.left.forEach(function(p) {
			if(p.sex !== 'M' && p.sex !== 'F' && canriskCancers(p).length) errors.push(boadicea.sex_missing.replace('{name}', p.display_name || p.name));
		});
		return errors;
	};

	// added to the first line of the CanRisk file: the surgery of the index case (both ovaries, both breasts removed)
	get_meta = function(dataset) { return get_surgical_ops(dataset); };
	get_surgical_ops = function(dataset) {
		let at = family.probandIndex(dataset), p = (at === undefined ? {} : dataset[at]);
		return (p.ovary2 === 'Y' ? ';OVARY2=y' : '') + (p.mast2 === 'Y' ? ';MAST2=y' : '');
	};

	// Genes of the CanRisk file, in the order of its columns: BARD1 since version 2, HOXB13 since version 4
	const canriskGenes = function(version) {
		if(version === 1) return ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'rad51d', 'rad51c', 'brip1'];
		let genes = ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'bard1', 'rad51d', 'rad51c', 'brip1'];
		return version >= 4 ? genes.concat('hoxb13') : genes;
	};

	// ---- The CanRisk file (format of canrisk.org: "##" lines, then one tab-separated row per person) ----------
	// columns of a person: family, name, index (1), IndivID, father, mother, sex, MZ twin, deceased (1), age,
	// year of birth, the ages of 5 cancers (cancers_canrisk, 0 = none, AU = age unknown), Ashkenazi (1), one
	// "type:result" per gene (canriskGenes; S search, T direct test; P positive, N negative), then the pathology
	// of the breast cancer "ER:PR:HER2:CK14:CK56" (P, N or 0).
	const CANRISK_COLUMNS = {1: 26, 2: 27, 3: 27, 4: 28};

	// Header lines that GeneTree has no field for, kept as they are for the index case: the polygenic scores
	// ("PRS_BC=alpha=0.45,zscore=0.12"), the density measured by Stratus or Volpara, the ethnicity
	const CANRISK_KEPT = {prs_bc: 'PRS_BC', prs_oc: 'PRS_OC', prs_pc: 'PRS_PC', stratus: 'Stratus', volpara: 'Volpara', ethnicity: 'Ethnicity'};

	// a name in the file: letters, digits, "-" and "_" ("Tante pat2" -> "Tante_pat2", "Conjoint(e)" -> "Conjoint"). The CanRisk web service splits
	// the columns at any space (bws/pedigree_file.py) and refuses other characters (bws/person.py).
	const canriskName = function(name) {
		return String(name || '').normalize('NFC').replace(/\((?:e|ne)\)/g, '').trim().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_-]/gu, '') || 'NA';
	};
	const wholeNumber = function(v) { let m = /^\s*(\d+)/.exec(String(v === undefined || v === null ? '' : v)); return m ? String(+m[1]) : '0'; };
	// a risk factor that was given: not empty, not the "-" of a list nor "NA", not a use of the pill without its duration ("F:undefined")
	const told = function(v) { return v !== undefined && v !== null && !/^\s*(-|NA|NaN|null|undefined|.*:undefined)?\s*$/i.test(String(v)); };
	const yearOnly = function(v) { let m = /\b(1[89]|20)\d\d\b/.exec(String(v === undefined || v === null ? '' : v)); return m ? m[0] : '0'; };

	// The text of a CanRisk file -> [the header lines (risk factors, "OVARY2=y"...), the people]. The people come
	// in the order of the rows. An error for a version not handled or a row of the wrong length.
	readCanRisk = function(text) {
		let version = 2, header = [], people = [];
		text.trim().split('\n').forEach(function(raw, at) {
			let line = raw.trim();
			if(line.indexOf('##') === 0) {
				if(line.indexOf('##CanRisk') === 0) {
					version = parseInt(line.match(/([0-9])/)[1]);
					if(!CANRISK_COLUMNS[version]) throw new Error('CanRisk version ' + version + ' not supported');
					// "##CanRisk 2.0;OVARY2=y;MAST2=y": the surgery of the index case
					line.split(';').slice(1).forEach(function(op) { if(op.split('=').length === 2) header.push(op); });
				} else if(line.indexOf('CanRisk') < 0 && line.indexOf('##FamID') !== 0) header.push(line.replace('##', ''));
				return;
			}
			let cells = line.split(line.indexOf('\t') >= 0 ? /\t/ : /\s+/).map(function(c) { return c.trim(); });
			if(cells.length < 2) return;
			if(cells.length !== CANRISK_COLUMNS[version])
				throw new Error('Line ' + (at+1) + ': found number of columns ' + cells.length + '; expected ' + CANRISK_COLUMNS[version] + ' for CanRisk version ' + version);
			let p = {famid: cells[0], display_name: cells[1].replace(/_/g, ' '), name: cells[3], sex: cells[6], status: cells[8]};
			if(cells[2] == 1) p.proband = true;
			[['father', 4], ['mother', 5], ['mztwin', 7], ['age', 9], ['yob', 10]].forEach(function(f) {
				if(cells[f[1]] !== '0') p[f[0]] = cells[f[1]];
			});
			let col = 11;
			Object.keys(cancers_canrisk).forEach(function(c) {
				if(cells[col] !== '0') p[cancers_canrisk[c]] = cells[col];
				col++;
			});
			if(cells[col++] !== '0') p.ashkenazi = 1;
			canriskGenes(version).forEach(function(gene) {
				let t = cells[col++].split(':'), type = t[0], result = t[1];
				let hom = result === 'HOM';
				if(result === 'HET' || result === 'HOM') result = 'P';	// HOXB13: a carrier, homozygous or not
				if(type === '0') return;
				if((type === 'S' || type === 'T') && (result === 'P' || result === 'N')) p[gene + '_gene_test'] = $.extend({type: type, result: result}, hom ? {hom: true} : {});
				else console.warn('UNRECOGNISED GENE TEST ON LINE ' + (at+1) + ': ' + type + ' ' + result);
			});
			cells[col].split(':').forEach(function(v, k) {
				if(v === '0') return;
				if(v === 'N' || v === 'P') p[PATHOLOGY_TESTS[k] + '_bc_pathology'] = v;
				else console.warn('UNRECOGNISED PATHOLOGY ON LINE ' + (at+1) + ': ' + PATHOLOGY_TESTS[k] + ' ' + v);
			});
			people.push(p);
		});
		return [header, people];
	};

	// The family -> the text of a CanRisk file. famid: the first column ("XXXX" if none); meta: added to the first
	// line (";OVARY2=y"); isanon: the names replaced by numbers (default); version: 4, the current one.
	// The risk factors of a woman index case in "##" lines. The people who cannot be in the file (canriskMembers) are
	// left out, and the children of someone left out written without parents.
	get_pedigree = function(dataset, famid, meta, isanon, version) {
		version = version || 4;
		dataset = canriskMembers(family.expandGroups(dataset)).people;		// ("3" in a symbol: three people)
		famid = famid || 'XXXX';
		if(isanon === undefined) isanon = true;
		let members = {};
		dataset.forEach(function(p) { members[p.name] = true; });
		let out = ['##CanRisk ' + version + '.0' + (meta || '')];

		let at = family.probandIndex(dataset), index = (at === undefined ? null : dataset[at]);
		if(index && index.sex !== 'M') {
			[['menarche', 'menarche'], ['parity', 'parity'], ['first_birth', 'first_live_birth'], ['oc_use', 'oc_use'],
			 ['mht_use', 'mht_use'], ['bmi', 'BMI'], ['alcohol', 'alcohol'], ['menopause', 'menopause'],
			 ['mdensity', 'birads'], ['hgt', 'height']].forEach(function(f) {
				let v = index[f[0]];
				// grams per day: a number, "12,5" read as 12.5; anything else is not known
				if(f[0] === 'alcohol' && told(v)) { v = Number(String(v).trim().replace(',', '.')); if(!(v >= 0)) return; }
				if(told(v)) out.push('##' + f[1] + '=' + v);
			});
			// yes or no only: anything else is not known, and not a "yes"
			[['tl', 'TL'], ['endo', 'endo']].forEach(function(f) {
				let v = /^\s*([yn])/i.exec(told(index[f[0]]) ? String(index[f[0]]) : '');
				if(v) out.push('##' + f[1] + '=' + v[1].toUpperCase());
			});
		}
		if(index) Object.keys(CANRISK_KEPT).forEach(function(k) { if(index[k]) out.push('##' + CANRISK_KEPT[k] + '=' + index[k]); });

		let twin = canriskTwins(dataset);

		let genes = canriskGenes(version);
		out.push(['##FamID', 'Name', 'Target', 'IndivID', 'FathID', 'MothID', 'Sex', 'MZtwin', 'Dead', 'Age', 'Yob',
			'BC1', 'BC2', 'OC', 'PRO', 'PAN', 'Ashkn'].concat(genes.map(function(g) { return g.toUpperCase(); }), 'ER:PR:HER2:CK14:CK56').join('\t'));

		dataset.forEach(function(p, i) {
			let parents = ('mother' in p && 'father' in p && !('noparents' in p) && !p.adopted_in && members[p.mother] && members[p.father]);
			let row = [famid, isanon ? i : canriskName(p.display_name), 'proband' in p ? '1' : 0, p.name,
				parents ? p.father : 0, parents ? p.mother : 0, p.sex,
				twin[p.name] || 0, String(p.status) === '1' ? 1 : 0, wholeNumber(p.age), yearOnly(p.yob)];
			Object.keys(cancers_canrisk).forEach(function(c) {
				let key = cancers_canrisk[c];
				if(!(key in p)) { row.push('0'); return; }
				// the same cancer twice ("56, 62"): the first; no age: AU
				let a = (typeof firstDiagnosisAge === 'function' ? firstDiagnosisAge(p[key]) : p[key]);
				row.push(/^\d+$/.test(String(a).trim()) ? String(a).trim() : 'AU');
			});
			row.push(/^(1|true|y(es)?)$/i.test(String(p.ashkenazi)) ? 1 : 0);
			genes.forEach(function(g) {
				let t = gtTests.canrisk(gtTests.testOf(p, g + '_gene_test'));		// a VUS: not tested; a negative panel (js/gene-tests.js)
				if(!t) row.push('0:0');
				// HOXB13 (version 4): a direct test, its result HET, HOM or N
				else if(g === 'hoxb13') row.push('T:' + (t.result === 'N' ? 'N' : t.hom ? 'HOM' : 'HET'));
				else row.push(t.type + ':' + t.result);
			});
			row.push(PATHOLOGY_TESTS.map(function(k) { return (k + '_bc_pathology') in p ? p[k + '_bc_pathology'] : '0'; }).join(':'));
			out.push(row.join('\t'));
		});
		return out.join('\n');
	};

	get_non_anon_pedigree=function(dataset, meta) {
		return get_pedigree(dataset, undefined, meta, false);
	}

	get_risk_factors=function(obj, risk_factors=risk_factors){
		// names of the CanRisk file -> fields of GeneTree
		const FIELDS = {first_live_birth: 'first_birth', BMI: 'bmi', birads: 'mdensity', height: 'hgt', TL: 'tl', OVARY2: 'ovary2', MAST2: 'mast2'};
		let indexRow = getIndexRow(obj),
			// a line at a time: a polygenic score has a comma and "=" in its value (PRS_BC=alpha=0.45,zscore=0.12)
			risk_factors_keys = Array.isArray(risk_factors) ? risk_factors : String(risk_factors).split(',');

		// loop through risk_factors and append it
		for (let j = 0; j < risk_factors_keys.length; j++) {
			let at=risk_factors_keys[j].indexOf('='),
				key=risk_factors_keys[j].slice(0, at).trim(),
				val=risk_factors_keys[j].slice(at + 1).trim();
			if (at > 0) {
				if(CANRISK_KEPT[key.toLowerCase()]) { obj[indexRow][key.toLowerCase()] = val; continue; }
				key = FIELDS[key] || key;
				if(key === 'mdensity') val = ({1: 'a', 2: 'b', 3: 'c', 4: 'd'})[val] || String(val).toLowerCase();
				if(/^(tl|endo|ovary2|mast2)$/.test(key)) val = String(val).toUpperCase();
				obj[indexRow][key]=val
			};
		};
	}
})