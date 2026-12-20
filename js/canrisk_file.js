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
	// Save the CanRisk file at once, named after the index case and dated:
	// canrisk_Dupont_Anne_2026-12-09.txt (canrisk_2026-12-09.txt when there is no name)
	saveCanRisk = function(dataset) {
		dataset = withBirthDates(dataset || gtHistory.current(opts));
		let text = get_non_anon_pedigree(dataset, get_meta(dataset));
		let id = familyIdentifier(dataset), famid = canriskFamId(id);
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
			if(!born || (p.yob && String(p.yob) !== String(born.year))) return p;
			return $.extend({}, p, {yob: String(born.year)}, String(p.status) === '1' ? {} : {age: String(born.age)});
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
				return Math.max(1850, Math.min(mean, thisYear - (parseInt(people[name].age, 10) || 0)));
			}
			level = next;
		}
		return null;
	};

	// The CanRisk file, after the checks. The years of birth missing for deceased members are asked for, with an
	// estimate: they go in the file only, not in the table.
	downloadCanRisk = function(dataset) {
		dataset = withBirthDates(dataset);
		let missing = deceasedWithoutYob(dataset);
		// everything else first: no estimate is asked for a file that is blocked anyway
		let names = missing.map(function(p) { return p.name; });
		if(!canrisk_check(dataset.filter(function(p) { return names.indexOf(p.name) < 0; }))) return;
		if(!missing.length) { saveCanRisk(dataset); return; }

		let thisYear = new Date().getFullYear(), $box = $('<div class="nm-form" id="canrisk_yob"></div>');
		$box.append($('<p>').text(lang.canrisk_yob_text));
		missing.forEach(function(p) {
			let guess = estimateYob(dataset, p.name);
			$box.append($('<label class="nm-field"></label>')
				.append($('<span>').text((p.display_name || p.name) + ' (' + lang.canrisk_yob_death.replace('{age}', p.age) + ')'))
				.append($('<input class="nm-input" type="number" min="1850">').attr({'data-name': p.name, max: thisYear - p.age}).val(guess === null ? '' : guess)));
		});
		$box.append($('<div class="nm-warn" role="alert"></div>').hide());
		$box.dialog({
			title: lang.canrisk_yob_title,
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
						if(!(y >= 1850 && y + parseInt(p.age, 10) <= thisYear)) bad.push(p.display_name || p.name);
						years[p.name] = String(y);
					});
					if(bad.length) { $box.find('.nm-warn').text(lang.canrisk_yob_bad + ' ' + bad.join(', ')).show(); return; }
					dataset = dataset.map(function(p) { return p.name in years ? $.extend({}, p, {yob: years[p.name]}) : p; });
					if(!canrisk_check(dataset)) return;
					$(this).dialog('close');
					saveCanRisk(dataset);
				}
			}, {text: lang.cancel, 'class': 'gt-tb-btn', click: function() { $(this).dialog('close'); }}],
			close: function() { $(this).dialog('destroy').remove(); }
		});
	};

	// Tool: the CanRisk download is blocked while a member with a cancer used by CanRisk
	// (breast, ovary, prostate, pancreas) has no valid age (see canriskAgeErrors, main.js)
	canrisk_check = function(dataset) {
		let errors = canriskAgeErrors(dataset || []);
		if(errors.length) {
			alert(boadicea.title_canrisk + '\n' + canriskAgeMessage(errors));
			return false;
		}
		return true;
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

	// The text of a CanRisk file -> [the header lines (risk factors, "OVARY2=y"...), the people]. The people come
	// in the reverse order of the rows. An error for a version not handled or a row of the wrong length.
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
			let p = {famid: cells[0], display_name: cells[1], name: cells[3], sex: cells[6], status: cells[8]};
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
				if(result === 'HET' || result === 'HOM') result = 'P';	// version 4: a carrier, homozygous or not
				if(type === '0') return;
				if((type === 'S' || type === 'T') && (result === 'P' || result === 'N')) p[gene + '_gene_test'] = {type: type, result: result};
				else console.warn('UNRECOGNISED GENE TEST ON LINE ' + (at+1) + ': ' + type + ' ' + result);
			});
			cells[col].split(':').forEach(function(v, k) {
				if(v === '0') return;
				if(v === 'N' || v === 'P') p[PATHOLOGY_TESTS[k] + '_bc_pathology'] = v;
				else console.warn('UNRECOGNISED PATHOLOGY ON LINE ' + (at+1) + ': ' + PATHOLOGY_TESTS[k] + ' ' + v);
			});
			people.unshift(p);
		});
		return [header, people];
	};

	// The family -> the text of a CanRisk file. famid: the first column ("XXXX" if none); meta: added to the first
	// line (";OVARY2=y"); isanon: the names replaced by numbers (default); version: 2, or 4 when HOXB13 was tested.
	// The risk factors of a woman index case in "##" lines. People excluded (exclude) are left out, and their
	// children written without parents.
	get_pedigree = function(dataset, famid, meta, isanon, version) {
		if(!version) version = (dataset || []).some(function(p) { return p.hoxb13_gene_test; }) ? 4 : 2;
		if(typeof withoutNoChildren === 'function') dataset = withoutNoChildren(dataset);	// "SansEnfant": not a person
		famid = famid || 'XXXX';
		if(isanon === undefined) isanon = true;
		let excluded = dataset.filter(function(p) { return p.exclude; }).map(function(p) { return p.name; });
		let out = ['##CanRisk ' + (version === 4 ? '4' : version + '.0') + (meta || '')];

		let at = family.probandIndex(dataset), index = (at === undefined ? null : dataset[at]);
		if(index && index.sex !== 'M') {
			[['menarche', 'menarche'], ['parity', 'parity'], ['first_birth', 'first_live_birth'], ['oc_use', 'oc_use'],
			 ['mht_use', 'mht_use'], ['bmi', 'BMI'], ['alcohol', 'alcohol'], ['menopause', 'menopause'],
			 ['mdensity', 'birads'], ['hgt', 'height']].forEach(function(f) {
				if(index[f[0]] !== undefined) out.push('##' + f[1] + '=' + index[f[0]]);
			});
			if(index.tl !== undefined) out.push('##TL=' + (index.tl === 'n' || index.tl === 'N' ? 'N' : 'Y'));
			if(index.endo !== undefined) out.push('##endo=' + index.endo);
		}

		let genes = canriskGenes(version);
		out.push(['##FamID', 'Name', 'Target', 'IndivID', 'FathID', 'MothID', 'Sex', 'MZtwin', 'Dead', 'Age', 'Yob',
			'BC1', 'BC2', 'OC', 'PRO', 'PAN', 'Ashkn'].concat(genes.map(function(g) { return g.toUpperCase(); }), 'ER:PR:HER2:CK14:CK56').join('\t'));

		let given = function(v) { return v !== undefined && v !== '' ? v : 0; };
		dataset.forEach(function(p, i) {
			if(excluded.indexOf(p.name) >= 0) return;
			let parents = ('mother' in p && 'father' in p && !('noparents' in p) &&
				excluded.indexOf(p.mother) < 0 && excluded.indexOf(p.father) < 0);
			let row = [famid, isanon ? i : (p.display_name || 'NA'), 'proband' in p ? '1' : 0, p.name,
				parents ? p.father : 0, parents ? p.mother : 0, p.sex,
				'mztwin' in p ? p.mztwin : 0, 'status' in p ? p.status : 0, given(p.age), given(p.yob)];
			Object.keys(cancers_canrisk).forEach(function(c) {
				let key = cancers_canrisk[c];
				if(!(key in p)) { row.push('0'); return; }
				// the same cancer twice ("56, 62"): the first; no age: AU
				let a = (typeof firstDiagnosisAge === 'function' ? firstDiagnosisAge(p[key]) : p[key]);
				row.push(a !== '' && a != null ? a : 'AU');
			});
			row.push('ashkenazi' in p ? p.ashkenazi : 0);
			genes.forEach(function(g) {
				let t = p[g + '_gene_test'];
				row.push(t && t.type !== '-' && t.result !== '-' ? t.type + ':' + t.result : '0:0');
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
			risk_factors_keys = String(risk_factors).split(',');

		// loop through risk_factors and append it
		for (let j = 0; j < risk_factors_keys.length; j++) {
			let key=risk_factors_keys[j].split('=')[0],
				val=risk_factors_keys[j].split('=')[1];
			if (key!= "") {
				key = FIELDS[key] || key;
				if(key === 'mdensity') val = ({1: 'a', 2: 'b', 3: 'c', 4: 'd'})[val] || String(val).toLowerCase();
				if(/^(tl|endo|ovary2|mast2)$/.test(key)) val = String(val).toUpperCase();
				obj[indexRow][key]=val
			};
		};
	}
})