// FHIR R4: the family as a Bundle of FamilyMemberHistory, written from the table and read back into it.
// Brought from GenoTree (genotree-src/src/App.jsx, generateFHIR / parseFHIR), whose files it reads and writes
// (the parents in the same extensions), with more of FHIR filled in:
//   - each relative's relationship to the index case (v3-RoleCode: MTH, PGRFTH, MAUNT, NIECE, HSIS…),
//     where GenoTree wrote REL for everyone;
//   - the diseases with their ICD-10 code when the table's disease has one (js/icd10.js), the HPO signs and
//     Orphanet diseases of the phenotype, the age at onset; the age, the age at death; the comment as a note;
//   - the index case also as a Patient (sex, year or date of birth), which the FamilyMemberHistory point to.
// The disease keys of the table, and GeneTree's options (twins, pregnancies, adoption…), are kept in GeneTree's
// own extensions, so that a file written here is read back as it was.
//
//   gtFhir.toBundle(rows, env)    rows of the table -> Bundle (object)
//   gtFhir.fromBundle(bundle, env) Bundle (object or text) -> rows of the table; throws if it is not a family
//   gtFhir.relationship(rows, id)  the v3-RoleCode of a person, relative to the index case: {code, display}
// env: {diseaseName(key) -> label, icd(key) -> {code, en} | null, diseaseKey(text) -> key of the table | null}
// Runs in the page (window.gtFhir) and in Node (module.exports), for tests/tool-page/fhir.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtFhir = factory();
})(this, function () {
	'use strict';

	var ROLE = 'http://terminology.hl7.org/CodeSystem/v3-RoleCode';
	var GENDER = 'http://hl7.org/fhir/administrative-gender';
	var PARENT = 'http://example.org/fhir/StructureDefinition/parent-relationship';	// GenoTree's, read by it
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
	function zero(id) { return str(id) === '' || str(id) === '0'; }
	function isNoChildren(r) { return /^(sansenfant|sans enfant|no ?children)$/i.test(str(r.Option).trim()); }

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
			if (d) out.push({key: d, age: str(row['Age' + i]).trim()});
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
	function age(value) { var n = parseFloat(value); return isFinite(n) ? {value: n, unit: 'a', system: UCUM, code: 'a'} : null; }

	function toBundle(rows, env) {
		env = env || {};
		var people = rows.filter(function (r) { return !isNoChildren(r); });
		var index = people.filter(function (r) { return r.proband === true; })[0] || people.filter(function (r) { return str(r.IndivID) === '1'; })[0];
		var pid = index ? str(index.IndivID) : 'unknown';
		var label = function (k) { return (env.diseaseName && env.diseaseName(k)) || k.replace(/_/g, ' '); };
		var entries = [];
		if (index) {
			var patient = {resourceType: 'Patient', id: pid, gender: gender(index.Sex)};
			var born = fhirDate(index);
			if (born) patient.birthDate = born;
			if (str(index.Deceased) === '1') patient.deceasedBoolean = true;
			entries.push({fullUrl: 'urn:uuid:patient-' + pid, resource: patient});
		}
		people.forEach(function (r) {
			var id = str(r.IndivID), rel = relationship(people, id);
			var res = {
				resourceType: 'FamilyMemberHistory', id: id, status: 'completed',
				patient: {reference: 'Patient/' + pid},
				name: str(r.Name) || id,
				relationship: {coding: [{system: ROLE, code: rel.code, display: rel.display}]},
				sex: {coding: [{system: GENDER, code: gender(r.Sex)}]},
				extension: []
			};
			if (!zero(r.FathID)) res.extension.push({url: PARENT + '/father', valueReference: {reference: 'FamilyMemberHistory/' + str(r.FathID)}});
			if (!zero(r.MothID)) res.extension.push({url: PARENT + '/mother', valueReference: {reference: 'FamilyMemberHistory/' + str(r.MothID)}});
			if (str(r.Option).trim()) res.extension.push({url: GT + 'option', valueString: str(r.Option).trim()});
			['consultand', 'carrier', 'obligate'].forEach(function (k) { if (r[k] === true) res.extension.push({url: GT + k, valueBoolean: true}); });
			var born = fhirDate(r);
			if (born) res.bornDate = born;
			var a = age(r.Age);
			if (str(r.Deceased) === '1') { if (a) res.deceasedAge = a; else res.deceasedBoolean = true; }
			else if (a) res.ageAge = a;
			var conditions = diseasesOf(r).map(function (d) {
				var c = {code: {text: label(d.key)}, extension: [{url: GT + 'disease', valueString: d.key}]};
				var icd = env.icd && env.icd(d.key);
				if (icd) c.code.coding = [{system: ICD10, code: icd.code, display: icd.en}];
				var o = age(d.age);
				if (o) c.onsetAge = o;
				return c;
			});
			var ph = r.phenotype || {};
			(ph.hpo || []).filter(function (t) { return t && t.id && t.observed !== false; }).forEach(function (t) {
				conditions.push({code: {coding: [{system: HPO, code: t.id, display: t.label}], text: t.label || t.id}});
			});
			(ph.diseases || []).filter(function (t) { return t && t.id; }).forEach(function (t) {
				conditions.push({code: {coding: [{system: ORPHA, code: String(t.id).replace(/^(?!ORPHA:)/, 'ORPHA:'), display: t.label || t.name}], text: t.label || t.name || t.id}});
			});
			if (conditions.length) res.condition = conditions;
			if (str(r.comment).trim()) res.note = [{text: str(r.comment).trim()}];
			if (!res.extension.length) delete res.extension;
			entries.push({fullUrl: 'urn:uuid:fmh-' + id, resource: res});
		});
		return {resourceType: 'Bundle', type: 'collection', id: str(index && index.FamID) || '1', timestamp: new Date().toISOString(), entry: entries};
	}

	// ---------- reading ----------

	function ext(res, url) {
		return (res.extension || []).filter(function (e) { return e.url === url || (url.slice(-1) === '/' ? false : e.url.slice(-url.length) === url); })[0];
	}
	function ref(e) { return e && e.valueReference && str(e.valueReference.reference).replace(/^.*\//, ''); }

	function fromBundle(bundle, env) {
		env = env || {};
		if (typeof bundle === 'string') bundle = JSON.parse(bundle);
		if (!bundle || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) throw new Error('not a FHIR Bundle');
		var res = bundle.entry.map(function (e) { return e && e.resource; })
			.filter(function (r) { return r && r.resourceType === 'FamilyMemberHistory'; });
		if (!res.length) throw new Error('no FamilyMemberHistory in the FHIR Bundle');

		// the index case: ONESELF, else the person the others are the relatives of
		var isSelf = function (r) { return ((r.relationship && r.relationship.coding) || []).some(function (c) { return c.code === 'ONESELF'; }); };
		var indexRes = res.filter(isSelf)[0] || res[0];
		// new numbers: the index case 1, the others in the order of the file
		var num = {}, next = 2;
		res.forEach(function (r, i) { var id = str(r.id) || ('n' + i); r.__id = id; });
		num[indexRes.__id] = '1';
		res.forEach(function (r) { if (!num[r.__id]) num[r.__id] = String(next++); });
		var famid = str(bundle.id) && !/^FHIR/i.test(bundle.id) ? str(bundle.id).slice(0, 20) : '1';

		var rows = res.map(function (r) {
			var code = (((r.sex || {}).coding || [])[0] || {}).code;
			// an unnamed person was written with his number as name: no name again
			var row = {FamID: famid, Name: str(r.name) === r.__id ? '' : str(r.name), IndivID: num[r.__id], FathID: '0', MothID: '0',
			           Sex: code === 'male' ? 'M' : code === 'female' ? 'F' : 'U', Affected: '1', Deceased: '0',
			           Age: '', Yob: '', Option: ''};
			var f = ref(ext(r, '/father')), m = ref(ext(r, '/mother'));
			if (f && num[f]) row.FathID = num[f];
			if (m && num[m]) row.MothID = num[m];
			var born = str(r.bornDate || (r.bornPeriod && r.bornPeriod.start) || r.bornString);
			var y = born.match(/^(\d{4})(?:-(\d{2})-(\d{2}))?/);
			if (y) { row.Yob = y[1]; if (y[2]) row.dbirth = y[3] + '/' + y[2] + '/' + y[1]; }
			if (r.deceasedBoolean === true || r.deceasedAge || r.deceasedDate || r.deceasedString) row.Deceased = '1';
			var a = r.deceasedAge || r.ageAge;
			if (a && isFinite(a.value)) row.Age = String(a.value);
			var opt = ext(r, GT + 'option');
			if (opt && opt.valueString) row.Option = opt.valueString;
			['consultand', 'carrier', 'obligate'].forEach(function (k) { var e = ext(r, GT + k); if (e && e.valueBoolean) row[k] = true; });
			if (r.__id === indexRes.__id) row.proband = true;

			var diseases = [], hpo = [], orpha = [];
			(r.condition || []).forEach(function (c) {
				var coding = (c.code && c.code.coding) || [], text = str(c.code && c.code.text);
				var h = coding.filter(function (x) { return x.system === HPO || /^HP:\d+$/.test(str(x.code)); })[0];
				if (h) { hpo.push({id: h.code, label: h.display || text, observed: true}); return; }
				var o = coding.filter(function (x) { return x.system === ORPHA || /^ORPHA:/i.test(str(x.code)); })[0];
				if (o) { orpha.push({id: str(o.code).replace(/^ORPHA:/i, ''), label: o.display || text}); return; }
				var key = ext(c, GT + 'disease');
				key = key && key.valueString;
				if (!key && env.diseaseKey) key = env.diseaseKey(text) || coding.map(function (x) { return env.diseaseKey(x.code); }).filter(Boolean)[0];
				if (!key) key = text || (coding[0] && (coding[0].display || coding[0].code)) || 'condition';
				var on = c.onsetAge && isFinite(c.onsetAge.value) ? String(c.onsetAge.value) : '';
				diseases.push({key: key, age: on});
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

		// a person with one parent only: the other parent added, unknown (GeneTree draws both parents or none)
		rows.slice().forEach(function (r) {
			if (zero(r.FathID) === zero(r.MothID)) return;
			var other = {FamID: famid, Name: '', IndivID: String(next++), FathID: '0', MothID: '0', Sex: zero(r.FathID) ? 'M' : 'F',
			             Affected: '1', Deceased: '0', Age: '', Yob: '', Option: '', Disease1: '', Age1: '', Disease2: '', Age2: '', Disease3: '', Age3: ''};
			rows.push(other);
			rows.filter(function (s) { return zero(r.FathID) ? s.MothID === r.MothID && zero(s.FathID) : s.FathID === r.FathID && zero(s.MothID); })
				.forEach(function (s) { if (zero(r.FathID)) s.FathID = other.IndivID; else s.MothID = other.IndivID; });
		});
		// the index case first, as GeneTree writes its table
		rows.sort(function (a, b) { return (b.proband === true) - (a.proband === true); });
		return rows;
	}

	return {toBundle: toBundle, fromBundle: fromBundle, relationship: relationship};
});
