// FHIR R4: the family as a Bundle of FamilyMemberHistory, written from the table and read back into it.
// Checked with the validator of HL7 (tests/formats/). Files of earlier versions are still read. Written:
//   - each relative's relationship to the index case (v3-RoleCode: MTH, PGRFTH, MAUNT, NIECE, HSIS…);
//   - the diseases with their ICD-10 code when the table's disease has one (js/icd10.js), the HPO signs and
//     Orphanet diseases of the phenotype, the age at onset; the age, the age at death; the comment as a note;
//   - the index case also as a Patient (sex, year or date of birth), which the FamilyMemberHistory point to;
//   - the parents of each person in HL7's extension family-member-history-genetics-parent (it was at
//     example.org before, an address that no validator accepts); the resources refer to each other by a UUID;
//   - FHIR takes the date of birth or the age, not both (rule fhs-1): with a year of birth, the age is in GeneTree's
//     extension "age", as of the "date" of the resource.
// The disease keys of the table, and GeneTree's options (twins, pregnancies, adoption…), are kept in GeneTree's
// own extensions (defined in fhir/), so that a file written here is read back as it was.
//
//   gtFhir.toBundle(rows, env)    rows of the table -> Bundle (object)
//   gtFhir.fromBundle(bundle, env) Bundle (object or text) -> rows of the table; throws if it is not a family.
//                                 Also the GA4GH Pedigree profile, the FHIR file of Open Pedigree (fromGa4gh)
//   gtFhir.relationship(rows, id)  the v3-RoleCode of a person, relative to the index case: {code, display}
// env: {diseaseName(key) -> label, icd(key) -> {code, en} | null, diseaseKey(text) -> key of the table | null,
//       uuid() -> a new UUID, year -> this year (tests)}
// Runs in the page (window.gtFhir) and in Node (module.exports), for tests/tool-page/fhir.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtFhir = factory();
})(this, function () {
	'use strict';

	var ROLE = 'http://terminology.hl7.org/CodeSystem/v3-RoleCode';
	var GENDER = 'http://hl7.org/fhir/administrative-gender';
	var PARENT = 'http://hl7.org/fhir/StructureDefinition/family-member-history-genetics-parent';
	var OLD_PARENT = 'http://example.org/fhir/StructureDefinition/parent-relationship';	// written until 2026: still read
	var GT = 'https://jimouse.github.io/GeneTree/fhir/';								// GeneTree's own extensions
	var ICD10 = 'http://hl7.org/fhir/sid/icd-10';
	var HPO = 'http://human-phenotype-ontology.org';
	var ORPHA = 'http://www.orpha.net';
	var UCUM = 'http://unitsofmeasure.org';
	var COLUMNS = 3;		// Disease1..3 / Age1..3 of the table

	var DISPLAY = {
		ONESELF: 'self', FTH: 'father', MTH: 'mother', PRN: 'parent', BRO: 'brother', SIS: 'sister', SIB: 'sibling',
		HBRO: 'half-brother', HSIS: 'half-sister', HSIB: 'half-sibling', SON: 'natural son', DAU: 'natural daughter', CHILD: 'child',
		PGRFTH: 'paternal grandfather', PGRMTH: 'paternal grandmother', PGRPRN: 'paternal grandparent',
		MGRFTH: 'maternal grandfather', MGRMTH: 'maternal grandmother', MGRPRN: 'maternal grandparent',
		GGRFTH: 'great grandfather', GGRMTH: 'great grandmother', GGRPRN: 'great grandparent',
		PUNCLE: 'paternal uncle', PAUNT: 'paternal aunt', MUNCLE: 'maternal uncle', MAUNT: 'maternal aunt',
		PCOUSN: 'paternal cousin', MCOUSN: 'maternal cousin', NEPHEW: 'nephew', NIECE: 'niece', NIENEPH: 'niece/nephew',
		GRNDSON: 'grandson', GRNDDAU: 'granddaughter', GRNDCHILD: 'grandchild',
		HUSB: 'husband', WIFE: 'wife', SPS: 'spouse', FAMMEMB: 'family member'
	};

	function str(v) { return v === undefined || v === null ? '' : String(v); }
	// a sign read: "Trouble du spectre autistique" is Autism for HPO (`term`), and keeps its two names (clinicName, js/phenotype-core.js)
	function signOf(id, label, labelEn) {
		var P = typeof GeneTreePhenotype !== 'undefined' ? GeneTreePhenotype : null, mine = P && P.clinicName(label, id);
		if (mine) return {id: id, label: mine.labelFr, labelEn: mine.labelEn, status: 'present', term: mine.term};
		return {id: id, label: label, labelEn: labelEn, status: 'present'};
	}
	function zero(id) { return str(id) === '' || str(id) === '0'; }
	function isNoChildren(r) { return /^(sansenfant|sans enfant|no ?children|infertilit(?:é|e|y))$/i.test(str(r.Option).trim()); }

	// ---------- relationships to the index case ----------

	function relationship(rows, id) {
		var by = {};
		rows.forEach(function (r) { by[str(r.IndivID)] = r; });
		var index = rows.filter(function (r) { return r.proband === true; })[0] || by['1'];
		var me = by[str(id)];
		if (!index || !me) return {code: 'FAMMEMB', display: DISPLAY.FAMMEMB};
		var pick = function (code) { return {code: code, display: DISPLAY[code]}; };
		var sexed = function (m, f, u) { return pick(me.Sex === 'M' ? m : me.Sex === 'F' ? f : u); };
		var I = str(index.IndivID), M = str(me.IndivID);
		var father = function (r) { return r && !zero(r.FathID) ? str(r.FathID) : null; };
		var mother = function (r) { return r && !zero(r.MothID) ? str(r.MothID) : null; };
		var parents = function (x) { var r = by[x]; return [father(r), mother(r)].filter(Boolean); };
		var children = function (x) { return rows.filter(function (r) { return father(r) === x || mother(r) === x; }).map(function (r) { return str(r.IndivID); }); };
		// siblings: {full: [...], half: [...]}
		var siblings = function (x) {
			var r = by[x], out = {full: [], half: []};
			if (!r || (!father(r) && !mother(r))) return out;
			rows.forEach(function (s) {
				var S = str(s.IndivID);
				if (S === x || isNoChildren(s)) return;
				var sameF = father(s) && father(s) === father(r), sameM = mother(s) && mother(s) === mother(r);
				if (sameF && sameM) out.full.push(S); else if (sameF || sameM) out.half.push(S);
			});
			return out;
		};
		var sibsOf = function (x) { var s = siblings(x); return s.full.concat(s.half); };
		var has = function (list, x) { return list.indexOf(x) >= 0; };

		if (M === I) return pick('ONESELF');
		if (M === father(index)) return pick('FTH');
		if (M === mother(index)) return pick('MTH');
		var sib = siblings(I);
		if (has(sib.full, M)) return sexed('BRO', 'SIS', 'SIB');
		if (has(sib.half, M)) return sexed('HBRO', 'HSIS', 'HSIB');
		if (has(children(I), M)) return sexed('SON', 'DAU', 'CHILD');
		var pf = father(index), pm = mother(index);
		if (pf && has(parents(pf), M)) return sexed('PGRFTH', 'PGRMTH', 'PGRPRN');
		if (pm && has(parents(pm), M)) return sexed('MGRFTH', 'MGRMTH', 'MGRPRN');
		var grand = [].concat(pf ? parents(pf) : [], pm ? parents(pm) : []);
		if (grand.some(function (g) { return has(parents(g), M); })) return sexed('GGRFTH', 'GGRMTH', 'GGRPRN');
		if (children(I).some(function (c) { return has(children(c), M); })) return sexed('GRNDSON', 'GRNDDAU', 'GRNDCHILD');
		if (pf && has(sibsOf(pf), M)) return sexed('PUNCLE', 'PAUNT', 'FAMMEMB');
		if (pm && has(sibsOf(pm), M)) return sexed('MUNCLE', 'MAUNT', 'FAMMEMB');
		if (sibsOf(I).some(function (s) { return has(children(s), M); })) return sexed('NEPHEW', 'NIECE', 'NIENEPH');
		if (pf && sibsOf(pf).some(function (u) { return has(children(u), M); })) return pick('PCOUSN');
		if (pm && sibsOf(pm).some(function (u) { return has(children(u), M); })) return pick('MCOUSN');
		// the other parent of a child of the index case
		if (rows.some(function (c) { return (father(c) === I && mother(c) === M) || (mother(c) === I && father(c) === M); }))
			return sexed('HUSB', 'WIFE', 'SPS');
		return pick('FAMMEMB');
	}

	// ---------- writing ----------

	// the diseases of a row: [{key, age}] (the table's columns, then those kept by the drawing, "<key>_diagnosis_age")
	function diseasesOf(row) {
		var out = [];
		for (var i = 1; i <= COLUMNS; i++) {
			var d = str(row['Disease' + i]).trim();
			// the same disease twice: "56, 62"
			if (d) str(row['Age' + i]).split(',').forEach(function (a) { out.push({key: d, age: a.trim()}); });
		}
		Object.keys(row).forEach(function (k) {
			if (!/_diagnosis_age$/.test(k) || k === 'approx_diagnosis_age') return;
			str(row[k]).split(',').forEach(function (a) { out.push({key: k.replace(/_diagnosis_age$/, ''), age: a.trim()}); });
		});
		out.forEach(function (d) { if (d.age === '?') d.age = ''; });
		return out;
	}

	// "21/11/1960" -> "1960-11-21"; "1960" -> "1960"
	function fhirDate(row) {
		var m = str(row.dbirth).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
		if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
		var y = str(row.Yob).match(/^\d{4}$/);
		return y ? y[0] : null;
	}
	function gender(sex) { return sex === 'M' ? 'male' : sex === 'F' ? 'female' : 'unknown'; }
	// an age: a quantity, which FHIR wants above 0 (rule age-1); 0 is written in words
	function setAge(res, field, value) {
		var n = parseFloat(value);
		if (!isFinite(n) || n < 0) return false;
		if (n > 0) res[field + 'Age'] = {value: n, unit: 'a', system: UCUM, code: 'a'};
		else res[field + 'String'] = '0 a';
		return true;
	}
	function getAge(res, field) {
		var a = res[field + 'Age'], t = /^\s*(\d+(?:\.\d+)?)/.exec(str(res[field + 'String']));
		return a && isFinite(a.value) ? String(a.value) : t ? t[1] : '';
	}
	// the onset of a disease: an age, or the year of the diagnosis when the year of birth is not known ("2012" is not an age)
	function setOnset(c, value) {
		var year = /^\s*((?:18[5-9]|19\d|20\d)\d)\s*$/.exec(str(value));
		if (year) c.onsetPeriod = {start: year[1], end: year[1]};
		else setAge(c, 'onset', value);
	}
	function getOnset(c) {
		var p = c.onsetPeriod, year = p && /^\d{4}/.exec(str(p.start || p.end));
		return year ? year[0] : getAge(c, 'onset');
	}
	// the characters of an id: letters, digits, "-" and "."
	function fhirId(id) { return str(id).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9.-]+/g, '-').slice(0, 64) || 'x'; }
	function newUuid() {
		var c = typeof crypto !== 'undefined' ? crypto : null;
		if (c && c.randomUUID) return c.randomUUID();
		return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); });
	}

	function toBundle(rows, env) {
		env = env || {};
		var people = rows.filter(function (r) { return !isNoChildren(r); });
		var index = people.filter(function (r) { return r.proband === true; })[0] || people.filter(function (r) { return str(r.IndivID) === '1'; })[0];
		var pid = index ? fhirId(index.IndivID) : 'unknown';
		var uuid = env.uuid || newUuid, now = new Date().toISOString(), patientUrl = 'urn:uuid:' + uuid(), url = {};
		people.forEach(function (r) { url[str(r.IndivID)] = 'urn:uuid:' + uuid(); });
		var label = function (k) { return (env.diseaseName && env.diseaseName(k)) || k.replace(/_/g, ' '); };
		var entries = [];
		if (index) {
			var patient = {resourceType: 'Patient', id: pid, gender: gender(index.Sex)};
			var born = fhirDate(index);
			if (born) patient.birthDate = born;
			if (str(index.Deceased) === '1') patient.deceasedBoolean = true;
			entries.push({fullUrl: patientUrl, resource: patient});
		}
		people.forEach(function (r) {
			var id = str(r.IndivID), rel = relationship(rows, id);      // with the "SansEnfant" rows: a partner without a child is a partner
			var res = {
				resourceType: 'FamilyMemberHistory', id: fhirId(id), status: 'completed',
				patient: index ? {reference: patientUrl} : {display: 'unknown'},
				date: now,
				name: str(r.Name) || id,
				relationship: {coding: [{system: ROLE, code: rel.code, display: rel.display}]},
				sex: {coding: [{system: GENDER, code: gender(r.Sex)}]},
				extension: []
			};
			var adopted = /^adopt/i.test(str(r.Option).trim());
			[['FathID', adopted ? 'ADOPTF' : 'FTH', adopted ? 'adoptive father' : 'father'],
			 ['MothID', adopted ? 'ADOPTM' : 'MTH', adopted ? 'adoptive mother' : 'mother']].forEach(function (x) {
				var to = url[str(r[x[0]])];
				if (!zero(r[x[0]]) && to) res.extension.push({url: PARENT, extension: [
					{url: 'type', valueCodeableConcept: {coding: [{system: ROLE, code: x[1], display: x[2]}]}},
					{url: 'reference', valueReference: {reference: to}}]});
			});
			if (str(r.Option).trim()) res.extension.push({url: GT + 'option', valueString: str(r.Option).trim()});
			['consultand', 'index_case', 'carrier', 'no_disease', 'no_cancer', 'normal_workup'].forEach(function (k) { if (r[k] === true) res.extension.push({url: GT + k.replace('_', '-'), valueBoolean: true}); });
			if (r.normal_workup === true) {
				if (isFinite(parseFloat(r.normal_workup_age))) res.extension.push({url: GT + 'normal-workup-age', valueDecimal: parseFloat(r.normal_workup_age)});
				if (str(r.normal_workup_type).trim()) res.extension.push({url: GT + 'normal-workup-type', valueString: str(r.normal_workup_type).trim()});
			}
			if (r.carrier === true && /^(?:het|hom|compound_het)$/.test(str(r.copy_number))) res.extension.push({url: GT + 'copy-number', valueString: str(r.copy_number)});
			// the name written is the person's own, and not the one of the drawing ("Consultant(e)"): said, with its two parts when they are
			// known. A name kept out of the drawing is not in the file
			if (str(r.civil_name).trim() && str(r.civil_name).trim() === str(r.Name).trim()) {
				res.extension.push({url: GT + 'civil-name', valueBoolean: true});
				['last_name', 'first_name'].forEach(function (k) { if (str(r[k]).trim()) res.extension.push({url: GT + k.replace('_', '-'), valueString: str(r[k]).trim()}); });
			}
			// a year of birth worked out from the age ("44 ans": 1983, or 1982) is not written as known: the age of that day is
			var worked = !str(r.dbirth) && str(r.yob_from_age) !== '' && str(r.yob_from_age) === str(r.Yob) && str(r.Age) !== '' && str(r.Deceased) !== '1';
			var born = worked ? null : fhirDate(r);
			if (worked) res.extension.push({url: GT + 'yob-from-age', valueBoolean: true});
			if (born) res.bornDate = born;
			if (str(r.Deceased) === '1') { if (!setAge(res, 'deceased', r.Age)) res.deceasedBoolean = true; }
			else if (!born) setAge(res, 'age', r.Age);
			else if (isFinite(parseFloat(r.Age))) res.extension.push({url: GT + 'age', valueDecimal: parseFloat(r.Age)});
			// "about 30": estimatedAge is for the age of today (fhs-2), the extension for the three
			if (str(r.age_approx) !== '' && str(r.age_approx) === str(r.Age)) { res.extension.push({url: GT + 'age-approx', valueBoolean: true}); if (res.ageAge) res.estimatedAge = true; }
			var conditions = diseasesOf(r).map(function (d) {
				var c = {code: {text: label(d.key)}, extension: [{url: GT + 'disease', valueString: d.key}]};
				var icd = env.icd && env.icd(d.key);
				if (icd) c.code.coding = [{system: ICD10, code: icd.code, display: icd.en}];
				setOnset(c, d.age);
				return c;
			});
			// a sign or a disease of the record that is also in the table: one condition, with its code. Found by its name
			var plain = function (v) { return str(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").trim(); };
			var coded = function (t, code) {
				var names = [t.label, t.labelEn, t.term, t.name].filter(Boolean).map(plain);
				var same = conditions.filter(function (c) { return !c.code.coding && c.extension && names.indexOf(plain(c.extension[0].valueString)) >= 0; });
				if (same.length) same.forEach(function (c) { c.code = code; }); else conditions.push({code: code});
			};
			var ph = r.phenotype || {};
			// a condition is something the person has: an excluded sign, a disease excluded or only suspected are not written
			(ph.hpo || []).filter(function (t) { return t && t.id && t.observed !== false && (t.status || 'present') === 'present'; }).forEach(function (t) {
				coded(t, {coding: [{system: HPO, code: t.id, display: t.term || t.labelEn || t.label}], text: t.label || t.labelEn || t.id});
			});
			(ph.diseases || []).filter(function (t) { return t && t.id && (t.status || 'confirmed') === 'confirmed'; }).forEach(function (t) {
				coded(t, {coding: [{system: ORPHA, code: String(t.id).replace(/^ORPHA:/i, ''), display: t.labelEn || t.label || t.name}], text: t.label || t.name || t.id});
			});
			if (conditions.length) res.condition = conditions;
			if (str(r.comment).trim()) res.note = [{text: str(r.comment).trim()}];
			if (!res.extension.length) delete res.extension;
			entries.push({fullUrl: url[id], resource: res});
		});
		var famid = str(index && index.FamID) || '1';
		return {resourceType: 'Bundle', id: fhirId(famid), identifier: {system: GT + 'family', value: famid}, type: 'collection',
		        timestamp: now, entry: entries};
	}

	// ---------- reading ----------

	function ext(res, url) {
		return (res.extension || []).filter(function (e) { return e.url === url || (url.slice(-1) === '/' ? false : e.url.slice(-url.length) === url); })[0];
	}
	// the parent of a person: {father, mother}, as references. HL7's extension, else the former one
	function parentRefs(res) {
		var out = {}, old = {father: ext(res, '/father'), mother: ext(res, '/mother')};
		(res.extension || []).filter(function (e) { return e.url === PARENT; }).forEach(function (e) {
			var type = ext(e, 'type'), to = ext(e, 'reference');
			var code = str((((type && type.valueCodeableConcept) || {}).coding || [{}])[0].code);
			var which = /FTH$|^ADOPTF$/.test(code) ? 'father' : /MTH$|^ADOPTM$/.test(code) ? 'mother' : null;
			if (which && to && to.valueReference) out[which] = str(to.valueReference.reference);
		});
		['father', 'mother'].forEach(function (k) {
			if (!out[k] && old[k] && old[k].valueReference) out[k] = str(old[k].valueReference.reference);
		});
		return out;
	}

	// a person with one parent only: the other parent added, unknown (GeneTree draws both parents or none). next: a free number
	function bothParents(rows, famid, next) {
		rows.slice().forEach(function (r) {
			if (zero(r.FathID) === zero(r.MothID)) return;
			var other = {FamID: famid, Name: '', IndivID: String(next++), FathID: '0', MothID: '0', Sex: zero(r.FathID) ? 'M' : 'F',
			             Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: ''};
			rows.push(other);
			rows.filter(function (s) { return zero(r.FathID) ? s.MothID === r.MothID && zero(s.FathID) : s.FathID === r.FathID && zero(s.MothID); })
				.forEach(function (s) { if (zero(r.FathID)) s.FathID = other.IndivID; else s.MothID = other.IndivID; });
		});
		return rows;
	}

	function fromBundle(bundle, env) {
		env = env || {};
		if (typeof bundle === 'string') bundle = JSON.parse(bundle);
		if (!bundle || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) throw new Error('not a FHIR Bundle');
		var byUrl = {};		// fullUrl -> resource
		var res = bundle.entry.map(function (e) { if (e && e.resource && e.fullUrl) byUrl[e.fullUrl] = e.resource; return e && e.resource; })
			.filter(function (r) { return r && r.resourceType === 'FamilyMemberHistory'; });
		if (!res.length) throw new Error('no FamilyMemberHistory in the FHIR Bundle');
		if (bundle.entry.some(function (e) { return e && e.resource && isPedigree(e.resource); }) || res.some(kinOf)) return fromGa4gh(bundle, env);
		// a FamilyMemberHistory that says nothing of the person (another profile): refused, not a table of empty rows
		if (!res.some(function (r) { return str(r.name) || r.sex || (r.condition || []).length || parentRefs(r).father || parentRefs(r).mother; })) throw new Error('no family member found');

		// the index case: ONESELF, else the person the others are the relatives of
		var isSelf = function (r) { return ((r.relationship && r.relationship.coding) || []).some(function (c) { return c.code === 'ONESELF'; }); };
		var indexRes = res.filter(isSelf)[0] || res[0];
		// new numbers: the index case 1, the others in the order of the file
		var num = {}, next = 2;
		res.forEach(function (r, i) { var id = str(r.id) || ('n' + i); r.__id = id; });
		num[indexRes.__id] = '1';
		res.forEach(function (r) { if (!num[r.__id]) num[r.__id] = String(next++); });
		var idOf = function (reference) {
			if (!reference) return null;
			return byUrl[reference] ? byUrl[reference].__id : reference.replace(/^.*\//, '');
		};
		var family = bundle.identifier && bundle.identifier.system === GT + 'family' && str(bundle.identifier.value);
		var famid = family || str(bundle.id) && !/^FHIR/i.test(bundle.id) ? str(bundle.id).slice(0, 20) : '1';

		var rows = res.map(function (r) {
			var code = (((r.sex || {}).coding || [])[0] || {}).code;
			// an unnamed person was written with his number as name: no name again
			var row = {FamID: famid, Name: str(r.name) === r.__id ? '' : str(r.name), IndivID: num[r.__id], FathID: '0', MothID: '0',
			           Sex: code === 'male' ? 'M' : code === 'female' ? 'F' : 'U', Affected: '1', Deceased: '0',
			           Age: '', Yob: '', Option: ''};
			var parents = parentRefs(r), f = idOf(parents.father), m = idOf(parents.mother);
			if (f && num[f]) row.FathID = num[f];
			if (m && num[m]) row.MothID = num[m];
			var born = str(r.bornDate || (r.bornPeriod && r.bornPeriod.start) || r.bornString);
			var y = born.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/);
			if (y) { row.Yob = y[1]; if (y[2]) row.dbirth = y[3] + '/' + y[2] + '/' + y[1]; }
			if (r.deceasedBoolean === true || r.deceasedAge || r.deceasedDate || r.deceasedString) row.Deceased = '1';
			var gtAge = ext(r, GT + 'age');
			row.Age = getAge(r, 'deceased') || getAge(r, 'age') || (gtAge && gtAge.valueDecimal !== undefined ? String(gtAge.valueDecimal) : '');
			// the year of birth GeneTree had worked out from the age, as when it is typed in the table
			var told = parseInt(str(r.date).slice(0, 4), 10);
			var flag = ext(r, GT + 'yob-from-age');
			if (!y && flag && flag.valueBoolean && /^\d{1,3}$/.test(row.Age) && told > 1900) { row.Yob = String(told - row.Age); row.yob_from_age = row.Yob; }
			var about = ext(r, GT + 'age-approx');
			if (row.Age && (r.estimatedAge === true || (about && about.valueBoolean))) row.age_approx = row.Age;
			var opt = ext(r, GT + 'option');
			if (opt && opt.valueString) row.Option = opt.valueString;
			var copies = ext(r, GT + 'copy-number'), own = ext(r, GT + 'civil-name');
			if (copies && copies.valueString) row.copy_number = copies.valueString;
			if (own && own.valueBoolean && row.Name) {
				row.civil_name = row.Name;
				['last_name', 'first_name'].forEach(function (k) { var e = ext(r, GT + k.replace('_', '-')); if (e && e.valueString) row[k] = e.valueString; });
			}
			var workupAge = ext(r, GT + 'normal-workup-age'), workupType = ext(r, GT + 'normal-workup-type');
			if (workupAge && workupAge.valueDecimal !== undefined) row.normal_workup_age = String(workupAge.valueDecimal);
			if (workupType && workupType.valueString) row.normal_workup_type = workupType.valueString;
			['consultand', 'index_case', 'carrier', 'obligate', 'no_disease', 'no_cancer', 'normal_workup'].forEach(function (k) { var e = ext(r, GT + k.replace('_', '-')); if (e && e.valueBoolean) row[k === 'obligate' ? 'carrier' : k] = true; });		// 'obligate': files written before 2027
			if (r.__id === indexRes.__id) row.proband = true;

			var diseases = [], hpo = [], orpha = [];
			(r.condition || []).forEach(function (c) {
				var coding = (c.code && c.code.coding) || [], text = str(c.code && c.code.text), key = ext(c, GT + 'disease');
				key = key && key.valueString;		// of the table too
				var h = coding.filter(function (x) { return x.system === HPO || /^HP:\d+$/.test(str(x.code)); })[0];
				if (h) {
					if (!hpo.some(function (x) { return x.id === h.code; })) hpo.push(signOf(h.code, text || h.display, h.display || text));
					if (key) diseases.push({key: key, age: getOnset(c)});
					return;
				}
				var o = coding.filter(function (x) { return x.system === ORPHA || /^ORPHA:/i.test(str(x.code)); })[0];
				if (o) {
					var oid = 'ORPHA:' + str(o.code).replace(/^ORPHA:/i, '');
					if (!orpha.some(function (x) { return x.id === oid; })) orpha.push({id: oid, label: text || o.display, labelEn: o.display || text, status: 'confirmed'});
					if (key) diseases.push({key: key, age: getOnset(c)});
					return;
				}
				if (!key && env.diseaseKey) key = env.diseaseKey(text) || coding.map(function (x) { return env.diseaseKey(x.code); }).filter(Boolean)[0];
				if (!key) key = text || (coding[0] && (coding[0].display || coding[0].code)) || 'condition';
				diseases.push({key: key, age: getOnset(c)});
			});
			diseases.forEach(function (d, i) {
				if (i < COLUMNS) { row['Disease' + (i + 1)] = d.key; row['Age' + (i + 1)] = d.age; }
				else {      // more than the columns: kept as the drawing keeps them
					var k = d.key + '_diagnosis_age';
					row[k] = row[k] ? row[k] + ', ' + (d.age || '?') : d.age;
				}
			});
			for (var i = diseases.length; i < COLUMNS; i++) { row['Disease' + (i + 1)] = ''; row['Age' + (i + 1)] = ''; }
			if (hpo.length || orpha.length) row.phenotype = {hpo: hpo, diseases: orpha};
			var notes = (r.note || []).map(function (n) { return str(n.text).trim(); }).filter(Boolean);
			if (notes.length) row.comment = notes.join(' ');
			return row;
		});

		bothParents(rows, famid, next);
		// the index case first, as GeneTree writes its table
		rows.sort(function (a, b) { return (b.proband === true) - (a.proband === true); });
		return rows;
	}

	// ---------- the GA4GH Pedigree profile (Open Pedigree) ----------
	// http://purl.org/ga4gh/pedigree-fhir-ig: a Patient for each person, a FamilyMemberHistory for each link between two
	// of them ("patient" has for mother, father, partner, twin… the person of the extension), Condition and Observation
	// apart, a Composition that names the index case.

	var KIN = 'http://purl.org/ga4gh/kin.fhir', PEDIGREE = 'http://purl.org/ga4gh/pedigree-fhir-ig/StructureDefinition/';
	var RECORD = 'http://hl7.org/fhir/StructureDefinition/familymemberhistory-patient-record', SNOMED = 'http://snomed.info/sct';

	function isPedigree(r) { return r.resourceType === 'Composition' && ((r.meta && r.meta.profile) || []).some(function (p) { return str(p).indexOf(PEDIGREE + 'Pedigree') === 0; }); }
	function kinOf(r) { return (((r.relationship && r.relationship.coding) || []).filter(function (c) { return c.system === KIN; })[0] || {}).code || null; }

	function fromGa4gh(bundle, env) {
		var thisYear = env.year || new Date().getFullYear(), res = [], by = {}, patients = [];
		var ref = function (x) { return str(x).replace(/^(?:.*\/)?(?:urn:uuid:)?/, ''); };
		bundle.entry.forEach(function (e) {
			var r = e && e.resource;
			if (!r) return;
			res.push(r);
			if (r.resourceType !== 'Patient') return;
			var p = {res: r, father: null, mother: null};
			patients.push(p);
			[e.fullUrl, r.id].forEach(function (k) { if (k) by[ref(k)] = p; });
		});
		if (!patients.length) throw new Error('no family member found');
		var of = function (x) { return (x && by[ref(x.reference)]) || null; };

		// the index case: the section "proband" of the Composition, else its subject, else the first person
		var doc = res.filter(isPedigree)[0] || {}, named = null;
		(doc.section || []).forEach(function (s) {
			if (((s.code && s.code.coding) || []).some(function (c) { return c.code === 'proband'; })) named = named || of((s.entry || [])[0]);
		});
		var index = named || of(doc.subject) || patients[0];
		patients.sort(function (a, b) { return (b === index) - (a === index); });
		patients.forEach(function (p, i) { p.id = String(i + 1); });

		var rows = patients.map(function (p) {
			var r = p.res, name = (r.name || [])[0] || {}, row = {FamID: '1', Name: str(name.text) || [str(name.family)].concat(name.given || []).filter(Boolean).join(' '),
				IndivID: p.id, FathID: '0', MothID: '0', Sex: r.gender === 'male' ? 'M' : r.gender === 'female' ? 'F' : 'U', Affected: '1', Deceased: '0', Age: '', Yob: '', Option: ''};
			// the 1st of January: Open Pedigree writes it when only the year is known
			var born = str(r.birthDate).match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/), dead = str(r.deceasedDateTime).match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/);
			if (born) { row.Yob = born[1]; if (born[2] && born[2] + born[3] !== '0101') row.dbirth = born[3] + '/' + born[2] + '/' + born[1]; }
			if (r.deceasedBoolean === true || dead || r.deceasedString) row.Deceased = '1';
			var years = born && (dead ? dead[1] - born[1] - (born[2] && dead[2] && dead[2] + dead[3] < born[2] + born[3] ? 1 : 0) : row.Deceased === '1' ? null : thisYear - born[1]);
			if (typeof years === 'number' && years >= 0 && years <= 120) row.Age = String(years);
			// "stillborn 28 weeks", "miscarriage", "aborted", "unborn"
			var end = str(r.deceasedString).match(/^(stillborn|miscarriage|aborted|unborn)\b(?:\s+(\d+)\s+weeks)?/), notYet = ext(r, PEDIGREE + 'patient-unborn');
			if (end || (notYet && notYet.valueBoolean === true)) {
				row.Option = {stillborn: 'MFIU', miscarriage: 'FCS', aborted: 'IMG'}[end && end[1]] || 'Grossesse';
				if (row.Option === 'Grossesse') row.Deceased = '0';
				if (end && end[2]) row.comment = end[2] + ' SA';
				row.Age = '';
			}
			if (p === index) row.proband = true;
			p.row = row; p.diseases = []; p.hpo = []; p.orpha = [];
			return row;
		});

		res.filter(function (r) { return r.resourceType === 'FamilyMemberHistory'; }).forEach(function (r) {
			var link = ext(r, RECORD), a = of(r.patient), b = of(link && link.valueReference), kin = kinOf(r);
			if (!a || !b || a === b) return;
			var take = function (k) { if (!a[k]) a[k] = b; };
			if (kin === 'KIN:027') { if (a.mother && a.mother !== b && !a.father) a.father = a.mother; a.mother = b; }
			else if (kin === 'KIN:028') { if (a.father && a.father !== b && !a.mother) a.mother = a.father; a.father = b; }
			else if (kin === 'KIN:003' || kin === 'KIN:022') {
				take(b.row.Sex === 'M' ? 'father' : b.row.Sex === 'F' ? 'mother' : !a.father ? 'father' : 'mother');
				if (kin === 'KIN:022') a.row.Option = a.row.Option || 'Adopté';
			}
			else if (/^KIN:0(?:30|48|49)$/.test(kin)) {
				if (kin !== 'KIN:048') a.row.consanguineous = b.id;
				if (kin !== 'KIN:030') a.row.divorced = b.id;
			}
			else if (/^KIN:0(?:09|10|11)$/.test(kin)) [a, b].forEach(function (p) { p.row.Option = p.row.Option || {'KIN:010': 'JumMZ', 'KIN:011': 'JumDZ'}[kin] || 'Jum?'; });
		});
		patients.forEach(function (p) {
			if (p.father) { p.row.FathID = p.father.id; if (p.father.row.Sex === 'U') p.father.row.Sex = 'M'; }
			if (p.mother) { p.row.MothID = p.mother.id; if (p.mother.row.Sex === 'U') p.mother.row.Sex = 'F'; }
		});

		var note = function (p, text) { text = str(text).trim(); if (text) p.row.comment = p.row.comment ? p.row.comment + ', ' + text : text; };
		// a concept: an HPO sign, an Orphanet disease, else a disease of the table or as it is written
		var concept = function (p, code, age) {
			var coding = (code && code.coding) || [], text = str(code && code.text), first = coding[0] || {}, label = text || str(first.display) || str(first.code);
			var h = coding.filter(function (x) { return /^HP:?\d+$/.test(str(x.code)); })[0], o = coding.filter(function (x) { return x.system === ORPHA || /^ORPHA:/i.test(str(x.code)); })[0];
			if (h) { p.hpo.push(signOf(str(h.code).replace(/^HP:?/, 'HP:'), label, str(h.display) || text)); return; }
			if (o) { p.orpha.push({id: 'ORPHA:' + str(o.code).replace(/^ORPHA:/i, ''), label: label, labelEn: str(o.display) || text, status: 'confirmed'}); return; }
			if (label) p.diseases.push({key: (env.diseaseKey && env.diseaseKey(label)) || label, age: age || ''});
		};
		res.forEach(function (r) {
			var p = of(r.subject);
			if (!p) return;
			if (r.resourceType === 'Condition') concept(p, r.code, getAge(r, 'onset'));
			if (r.resourceType !== 'Observation') return;
			var value = r.valueCodeableConcept, codes = ((value && value.coding) || []).filter(function (c) { return c.system === SNOMED; }).map(function (c) { return str(c.code); });
			if (codes.indexOf('87955000') >= 0 || codes.indexOf('24800002') >= 0) p.row.carrier = true;
			else if (value) concept(p, value);
			else if (/^phenotype: /.test(str(r.valueString))) concept(p, {text: r.valueString.slice(11)});
			else note(p, str(r.valueString).replace(/^gene: /, ''));
		});
		patients.forEach(function (p) {
			for (var i = 0; i < Math.max(COLUMNS, p.diseases.length); i++) {
				var d = p.diseases[i] || {key: '', age: ''};
				if (i < COLUMNS) { p.row['Disease' + (i + 1)] = d.key; p.row['Age' + (i + 1)] = d.age; } else p.row[d.key + '_diagnosis_age'] = d.age;
			}
			if (p.hpo.length || p.orpha.length) p.row.phenotype = {hpo: p.hpo, diseases: p.orpha};
		});
		return bothParents(rows, '1', patients.length + 1);
	}

	return {toBundle: toBundle, fromBundle: fromBundle, relationship: relationship};
});
