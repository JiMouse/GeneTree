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

	// get surgical ops and PRS for canrisk header
	get_meta=function(dataset) {
		let meta = get_surgical_ops(dataset);
		let prs;
		// try {
		// 	prs = io.get_prs_values();
		// 	if(prs.breast_cancer_prs && prs.breast_cancer_prs.alpha !== 0 && prs.breast_cancer_prs.zscore !== 0) {
		// 		meta += "\n##PRS_BC=alpha="+prs.breast_cancer_prs.alpha+",zscore="+prs.breast_cancer_prs.zscore;
		// 	}

		// 	if(prs.ovarian_cancer_prs && prs.ovarian_cancer_prs.alpha !== 0 && prs.ovarian_cancer_prs.zscore !== 0) {
		// 		meta += "\n##PRS_OC=alpha="+prs.ovarian_cancer_prs.alpha+",zscore="+prs.ovarian_cancer_prs.zscore;
		// 	}
		// } catch(err) { alert("PRS", prs); }
		return meta;
	}

	get_surgical_ops = function(dataset) {
		let meta = "";
		let probandIdx  = pedigree_util.getProbandIndex(dataset);

		if(dataset[probandIdx]['ovary2'] === "Y") {
			meta += ";OVARY2=y";
		}
		if(dataset[probandIdx]['mast2'] === "Y") {
			meta += ";MAST2=y";
		}
		return meta;
	};

	// Genes of the CanRisk file, in the order of its columns: BARD1 since version 2, HOXB13 since version 4
	const canriskGenes = function(version) {
		if(version === 1) return ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'rad51d', 'rad51c', 'brip1'];
		let genes = ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'bard1', 'rad51d', 'rad51c', 'brip1'];
		return version >= 4 ? genes.concat('hoxb13') : genes;
	};

	readCanRisk=function(boadicea_lines) {//import CanRisk File
		let cancers = cancers_canrisk //language dependant
		let pathology_tests = ['er', 'pr', 'her2', 'ck14', 'ck56'];

		let lines = boadicea_lines.trim().split('\n');
		let ped = [];
		let hdr = [];  // collect risk factor header lines
		const regexp = /([0-9])/;
		let version = 2;
		let gt = canriskGenes(version);
		let ncol = [26, 27, 27, 28];	// number of columns - v1, v2, v3, v4
		// assumes two line header
		for(let i = 0;i < lines.length;i++){
			let ln = lines[i].trim();
			if(ln.indexOf("##") === 0) {
				if(ln.indexOf("##CanRisk") === 0) {
					const match = ln.match(regexp);
					version = parseInt(match[1]);
					if(!ncol[version-1]) throw new Error('CanRisk version '+version+' not supported');
					gt = canriskGenes(version);
					console.log("CanRisk File Format version "+version);
	
					if(ln.indexOf(";") > -1) {   // contains surgical op data
						let ops = ln.split(";");
						for(let j=1; j<ops.length; j++) {
							let opdata = ops[j].split("=");
							if(opdata.length === 2) {
								hdr.push(ops[j]);
							}
						}
					}
				}
				if(ln.indexOf("CanRisk") === -1 && ln.indexOf("##FamID") !== 0) {
					hdr.push(ln.replace("##", ""));
				}
				continue;
			}
	
			let delim = /\t/;
			if(ln.indexOf('\t') < 0) {
				delim = /\s+/;
				console.log("NOT TAB DELIM");
			}
			let attr = $.map(ln.split(delim), function(val, _i){return val.trim();});
	
			if(attr.length > 1) {
				if(attr.length !== ncol[version-1]) {
					console.error(ln, attr);
					throw new Error('Line '+(i+1)+': found number of columns '+attr.length+'; expected '+ncol[version-1]+' for CanRisk version '+version);
				}
				let indi = {
					'famid': attr[0],
					'display_name': attr[1],
					'name':	attr[3],
					'sex': attr[6],
					'status': attr[8]
				};
				if(attr[2] == 1) indi.proband = true;
				if(attr[4] !== "0") indi.father = attr[4];
				if(attr[5] !== "0") indi.mother = attr[5];
				if(attr[7] !== "0") indi.mztwin = attr[7];
				if(attr[9] !== "0") indi.age = attr[9];
				if(attr[10] !== "0") indi.yob = attr[10];
	
				let idx = 11;
				$.each(cancers, function(cancer, diagnosis_age) {
					// Age at 1st cancer or 0 = unaffected, AU = unknown age at diagnosis (affected unknown)
					if(attr[idx] !== "0") {
						indi[diagnosis_age] = attr[idx];
					}
					idx++;
				});
	
				if(attr[idx++] !== "0") indi.ashkenazi = 1;
				// BRCA1, BRCA2, PALB2, ATM, CHEK2, .... genetic tests
				// genetic test type, 0 = untested, S = mutation search, T = direct gene test
				// genetic test result, 0 = untested, P = positive, N = negative
				for(let j=0; j<gt.length; j++) {
					let gene_test = attr[idx].split(":");
					// version 4 tells a heterozygous from a homozygous carrier: GeneTree records a carrier
					if(gene_test[1] === 'HET' || gene_test[1] === 'HOM') gene_test[1] = 'P';
					if(gene_test[0] !== '0') {
						if((gene_test[0] === 'S' || gene_test[0] === 'T') && (gene_test[1] === 'P' || gene_test[1] === 'N'))
							indi[gt[j] + '_gene_test'] = {'type': gene_test[0], 'result': gene_test[1]};
						else
							console.warn('UNRECOGNISED GENE TEST ON LINE '+ (i+1) + ": " + gene_test[0] + " " + gene_test[1]);
					}
					idx++;
				}
				// status, 0 = unspecified, N = negative, P = positive
				let path_test = attr[idx].split(":");
				for(let j=0; j<path_test.length; j++) {
					if(path_test[j] !== '0') {
						if(path_test[j] === 'N' || path_test[j] === 'P')
							indi[pathology_tests[j] + '_bc_pathology'] = path_test[j];
						else
							console.warn('UNRECOGNISED PATHOLOGY ON LINE '+ (i+1) + ": " +pathology_tests[j] + " " +path_test[j]);
					}
				}
				ped.unshift(indi);
			}
		}
		return [hdr, ped];
	}

	get_pedigree=function(dataset, famid, meta, isanon, version) { //Write CanRisk File
		// version 2, or 4 when HOXB13 was tested: it has no column before
		if(!version) version = (dataset || []).some(function(p) { return p.hoxb13_gene_test; }) ? 4 : 2;
		if(typeof withoutNoChildren === 'function') dataset = withoutNoChildren(dataset);  // "SansEnfant": not a person
		let cancers = cancers_canrisk //language dependant

		let RISK_FACTOR_STORE = new Object();

		let msg = "##CanRisk " + (version === 4 ? "4" : version + ".0");
		if(!famid) {
			famid = "XXXX";
		}
		if(meta) {
			msg += meta;
		}
		if(typeof isanon === 'undefined') {
			isanon = true;
		}
		// array of individuals excluded from the calculation
		let excl = $.map(dataset, function(p, _i){return 'exclude' in p && p.exclude ? p.name : null;});

		// female risk factors
		let probandIdx  = pedigree_util.getProbandIndex(dataset);
		let sex = 'F';
		if(probandIdx !== undefined) {	// 0 too: the index case is often the first
			sex = dataset[probandIdx].sex;
		}

		if(sex !== 'M') {
			let menarche    = dataset[probandIdx]['menarche'];
			let parity      = dataset[probandIdx]['parity'];
			let first_birth = dataset[probandIdx]['first_birth'];
			let oc_use      = dataset[probandIdx]['oc_use'];
			let mht_use     = dataset[probandIdx]['mht_use'];
			let bmi         = dataset[probandIdx]['bmi'];
			let alcohol     = dataset[probandIdx]['alcohol'];
			let menopause   = dataset[probandIdx]['menopause'];
			let mdensity    = dataset[probandIdx]['mdensity'];
			let hgt         = dataset[probandIdx]['hgt'];
			let tl          = dataset[probandIdx]['tl'];
			let endo        = dataset[probandIdx]['endo'];

			if(menarche !== undefined)
				msg += "\n##menarche="+menarche;
			if(parity !== undefined)
				msg += "\n##parity="+parity;
			if(first_birth !== undefined)
				msg += "\n##first_live_birth="+first_birth;
			if(oc_use !== undefined)
				msg += "\n##oc_use="+oc_use;
			if(mht_use !== undefined)
				msg += "\n##mht_use="+mht_use;
			if(bmi !== undefined)
				msg += "\n##BMI="+bmi;
			if(alcohol !== undefined)
				msg += "\n##alcohol="+alcohol;
			if(menopause !== undefined)
				msg += "\n##menopause="+menopause;
			if(mdensity !== undefined)
				msg += "\n##birads="+mdensity;
			if(hgt !== undefined)
				msg += "\n##height="+hgt;
			if(tl !== undefined)
				if(tl !== "n" && tl !== "N")
					msg += "\n##TL=Y";
				else
					msg += "\n##TL=N";

			if(endo !== undefined)
				msg += "\n##endo="+endo;
		}
		msg += "\n##FamID\tName\tTarget\tIndivID\tFathID\tMothID\tSex\tMZtwin\tDead\tAge\tYob\tBC1\tBC2\tOC\tPRO\tPAN\tAshkn"

		let gt = canriskGenes(version);
		for(let i=0; i<gt.length; i++) {
			msg += "\t"+gt[i].toUpperCase();
		}
		msg += "\tER:PR:HER2:CK14:CK56";

		for(let i=0; i<dataset.length; i++) {
			let p = dataset[i];
			if($.inArray(p.name, excl) != -1) {
				console.log('EXCLUDE: '+p.name);
				continue;
			}

			msg += '\n'+famid+'\t';		
			// max 13 chars
			if(isanon)
				msg += i+'\t';													// display_name (ANONIMISE) max 8 chars
			else
				msg += (p.display_name ? p.display_name : "NA")+'\t';
			msg += ('proband' in p ? '1' : 0)+'\t';
			msg += p.name+'\t';													// max 7 chars
			msg += ('father' in p && !('noparents' in p) && ($.inArray(p.mother, excl) == -1)? p.father : 0)+'\t';	// max 7 chars
			msg += ('mother' in p && !('noparents' in p) && ($.inArray(p.mother, excl) == -1)? p.mother : 0)+'\t';	// max 7 chars
			msg += p.sex+'\t';
			msg += ('mztwin' in p ? p.mztwin : 0)+'\t'; 						// MZtwin
			msg += ('status' in p ? p.status : 0)+'\t';							// current status: 0 = alive, 1 = dead
			msg += ('age' in p && p.age!=='' ? p.age : 0)+'\t';								// Age at last follow up or 0 = unspecified
			msg += ('yob' in p && p.yob!=='' ? p.yob : 0)+'\t';								// YOB or 0 = unspecified

			$.each(cancers, function(cancer, diagnosis_age) {
				// Age at 1st cancer or 0 = unaffected, AU = unknown age at diagnosis (affected unknown)
				if(diagnosis_age in p) {
					// the same cancer twice ("56, 62"): the first
					let a = (typeof firstDiagnosisAge === 'function' ? firstDiagnosisAge(p[diagnosis_age]) : p[diagnosis_age]);
					msg += (a !== '' && a != null ? a : 'AU')+'\t';
				} else
					msg += '0\t';
			});

			// Ashkenazi status, 0 = not Ashkenazi, 1 = Ashkenazi
			msg += ('ashkenazi' in p ? p.ashkenazi : 0)+'\t';

			for(let j=0; j<gt.length; j++) {
				if(gt[j]+'_gene_test' in p &&
				p[gt[j]+'_gene_test']['type'] !== '-' &&
				p[gt[j]+'_gene_test']['result'] !== '-') {
					msg += p[gt[j]+'_gene_test']['type'] + ':';
					msg += p[gt[j]+'_gene_test']['result'] + '\t';
				} else {
					msg += '0:0\t';		// type, 0=untested, S=mutation search, T=direct gene test
										// result, 0=untested, P=positive, N=negative
				}
			}
			

			for(let j=0; j<PATHOLOGY_TESTS.length; j++) {
				// status, 0 = unspecified, N = negative, P = positive
				if(PATHOLOGY_TESTS[j]+'_bc_pathology' in p) {
					msg += p[PATHOLOGY_TESTS[j]+'_bc_pathology'];
					console.log('pathology '+p[PATHOLOGY_TESTS[j]+'_bc_pathology']+' for '+p.display_name);
				} else {
					msg += '0';
				}
				if(j<(PATHOLOGY_TESTS.length-1))
					msg += ":";
			}
		
		}

		// console.log(msg, RISK_FACTOR_STORE);
		// alert(msg, RISK_FACTOR_STORE);
		return msg;
	}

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