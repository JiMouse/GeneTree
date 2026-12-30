// Oncology of a person: the operations, the mismatch repair (MMR) and microsatellites (MSI) of each cancer, the polyps.
// Two tabs of the detailed form (tool.html #bc_pathology and #surgery, js/indexWidgets.js). In the person's row:
//   surgeries: [{type: 'salpingo_oophorectomy'…, side: 'R' / 'L' / 'B', age: '42' (or a year, without a year of birth),
//                aim: 'risk' / 'treatment', note}]
//   tumours:   [{disease: 'cancer_colon', age: '45', mlh1, msh2, msh6, pms2: 'kept' / 'lost', msi: 'MSI' / 'MSS',
//                braf, methylation: 'P' / 'N'}]   one for each cancer, found by its name and its age
//   polyps_note: 'une trentaine, adénomes'        as typed
// "ovary2" and "mast2" (both ovaries, both breasts removed), the only operations of a CanRisk file, follow the list.
//
// The results are shown and told as they are typed. Nothing is concluded from them (sporadic, Lynch…).
//
//   gtOnco.surgeries(p), gtOnco.tumours(p)   what the person has; p: a row of the table or a person of the drawing
//   gtOnco.render(tumourBox, surgeryBox, p)  the fields of the two tabs, filled in
//   gtOnco.read(tumourBox, surgeryBox, row)  the row updated; -> null, or the reason why it cannot be
//   gtOnco.sentences(p), gtOnco.inline(p)    the clinical history; gtOnco.labels(p): under the symbol (menu Affichage)
// Runs in the page (window.gtOnco) and in Node (module.exports), for tests/tool-page/oncology.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtOnco = factory();
})(this, function () {
	'use strict';

	var TYPES = ['mastectomy', 'salpingo_oophorectomy', 'oophorectomy', 'salpingectomy', 'hysterectomy', 'colectomy', 'other'];
	var SIDED = {mastectomy: 1, salpingo_oophorectomy: 1, oophorectomy: 1, salpingectomy: 1};
	var PROTEINS = ['mlh1', 'msh2', 'msh6', 'pms2'];
	var TESTS = {mlh1: ['kept', 'lost'], msh2: ['kept', 'lost'], msh6: ['kept', 'lost'], pms2: ['kept', 'lost'],
		msi: ['MSS', 'MSI'], braf: ['N', 'P'], methylation: ['N', 'P']};
	var CANCER = /cancer|carcinom|m[ée]lanom|lymphom|leuc[ée]mi|leuk[ae]*mi|sarcom|my[ée]lom|gliom|blastom|tum(eu|ou?)r/i;
	var BREAST = /sein|breast|mast2?_/i;

	function str(v) { return v === undefined || v === null ? '' : String(v).trim(); }
	function L(k) { var l = (typeof lang !== 'undefined' && lang) || {}; return l[k] === undefined ? k : l[k]; }
	function fill(k, o) { return L(k).replace(/\{(\w+)\}/g, function (m, n) { return n in o ? o[n] : m; }); }
	function esc(v) { return str(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
	function listOf(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
	function and(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' ' + L('on_and') + ' ' + l[l.length - 1]; }

	// ---------- the data ----------
	// type: also with a prefix ("salpingo_oophorectomy" removes the ovaries)
	function both(list, type) {
		var side = {};
		list.forEach(function (s) { if ((s.type === type || s.type === 'salpingo_' + type) && s.side) side[s.side] = true; });
		return !!(side.B || (side.R && side.L));
	}
	// The operations; "both ovaries removed" said by a CanRisk file or an older family, without the details
	function surgeries(p) {
		var out = listOf(p && p.surgeries).filter(function (s) { return TYPES.indexOf(s.type) >= 0; });
		if (p && p.ovary2 === 'Y' && !both(out, 'oophorectomy')) out = out.concat([{type: 'oophorectomy', side: 'B'}]);
		if (p && p.mast2 === 'Y' && !both(out, 'mastectomy')) out = out.concat([{type: 'mastectomy', side: 'B'}]);
		return out;
	}
	// The cancers of a person: [{disease, age}], the same cancer twice being two tumours
	function cancers(p) {
		var out = [], add = function (disease, ages) {
			if (CANCER.test(disease)) String(ages === undefined || ages === null ? '' : ages).split(',').forEach(function (a) { out.push({disease: disease, age: str(a) === '?' ? '' : str(a)}); });
		};
		[1, 2, 3].forEach(function (n) { if (str(p['Disease' + n])) add(p['Disease' + n], p['Age' + n]); });
		Object.keys(p).forEach(function (k) {
			var m = /^(.*)_diagnosis_age$/.exec(k);
			if (m && k !== 'approx_diagnosis_age' && p[k] !== null && !out.some(function (c) { return c.disease === m[1]; })) add(m[1], p[k]);
		});
		return out;
	}
	// Each cancer with what is known of its tumour: the one recorded at this age; an age corrected since, when only one
	// tumour and one cancer of this name are left. What belongs to a cancer taken off is left out
	function tumours(p) {
		var left = listOf(p && p.tumours).slice(), found = cancers(p || {}), take = function (c, t) { left.splice(left.indexOf(t), 1); c.t = t; };
		found.forEach(function (c) {
			var t = left.filter(function (x) { return x.disease === c.disease && str(x.age) === c.age; })[0];
			if (t) take(c, t);
		});
		found.forEach(function (c) {
			if (c.t) return;
			var same = left.filter(function (x) { return x.disease === c.disease; });
			if (same.length === 1 && found.filter(function (x) { return !x.t && x.disease === c.disease; }).length === 1) take(c, same[0]);
		});
		return found.map(function (c) {
			var o = {disease: c.disease, age: c.age};
			Object.keys(TESTS).forEach(function (k) { if (c.t && TESTS[k].indexOf(c.t[k]) >= 0) o[k] = c.t[k]; });
			return o;
		});
	}
	function known(t) { return Object.keys(TESTS).some(function (k) { return !!t[k]; }); }

	// ---------- words ----------
	function diseaseName(key) {
		return typeof cleanDiseaseText === 'function' ? cleanDiseaseText(key) : key.replace(/_/g, ' ');
	}
	function when(age, short) {
		if (!str(age)) return '';
		return /^\d{4}$/.test(age) ? fill(short ? 'on_year_short' : 'on_year', {n: age}) : fill(short ? 'on_age_short' : (Number(age) < 2 ? 'on_age_one' : 'on_age'), {n: age});
	}
	// "annexectomie bilatérale à 42 ans (réduction de risque)"
	function surgeryText(s) {
		var other = s.type === 'other', name = other && str(s.note) ? str(s.note) : L('on_type_' + s.type);
		if (s.side && SIDED[s.type]) name = fill('on_with_side', {type: name, side: L('on_side_' + s.side)});
		var more = [s.aim ? L('on_aim_' + s.aim) : '', other ? '' : str(s.note)].filter(Boolean).join(', ');
		return name + when(s.age) + (more ? ' (' + more + ')' : '');
	}
	// "perte de MLH1 et PMS2, MSH2 et MSH6 conservées, MSI, BRAF V600E absente"
	function tumourText(t) {
		var up = function (k) { return k.toUpperCase(); }, of = function (v) { return PROTEINS.filter(function (k) { return t[k] === v; }).map(up); };
		var lost = of('lost'), kept = of('kept'), out = [];
		if (lost.length) out.push(fill('on_lost', {list: and(lost)}));
		if (kept.length === 4) out.push(L('on_kept_all'));
		else if (kept.length) out.push(fill(kept.length > 1 ? 'on_kept' : 'on_kept_one', {list: and(kept)}));
		if (t.msi) out.push(t.msi);
		if (t.braf) out.push(L('on_braf_' + t.braf));
		if (t.methylation) out.push(L('on_methylation_' + t.methylation));
		return out.join(', ');
	}
	// for the clinical history: ["Chirurgie : …", "Tumeur (cancer du côlon à 45 ans) : …", "Polypes : …"]
	function sentences(p) {
		var ops = surgeries(p).map(surgeryText), out = [];
		if (ops.length) out.push(L('on_surgery') + ops.join(' ; ') + '.');
		tumours(p).filter(known).forEach(function (t) { out.push(fill('on_tumour', {disease: diseaseName(t.disease) + when(t.age)}) + tumourText(t) + '.'); });
		if (str(p.polyps_note)) out.push(L('on_polyps') + str(p.polyps_note).replace(/\.$/, '') + '.');
		return out;
	}
	// after a relative in a list: " (annexectomie bilatérale à 42 ans ; tumeur : perte de MLH1 et PMS2 ; polypes : 12)"
	function inline(p) {
		var out = surgeries(p).map(surgeryText);
		tumours(p).filter(known).forEach(function (t) { out.push(L('on_tumour_inline') + tumourText(t)); });
		// "polypes : une trentaine"; "une trentaine de polypes" says it already
		if (str(p.polyps_note)) out.push((/polyp|ad[ée]nom/i.test(p.polyps_note) ? '' : L('on_polyps_inline')) + str(p.polyps_note).replace(/\.$/, ''));
		return out.length ? ' (' + out.join(' ; ') + ')' : '';
	}
	// under the symbol, when the menu Affichage asks for it: "annexectomie bilat. : 42", "perte MLH1/PMS2", "MSI"
	function labels(p) {
		var out = surgeries(p).map(function (s) {
			var name = s.type === 'other' && str(s.note) ? str(s.note) : L('on_type_' + s.type);
			return name + (s.side && SIDED[s.type] ? ' ' + L('on_side_short_' + s.side) : '') + when(s.age, true);
		});
		tumours(p).forEach(function (t) {
			var lost = PROTEINS.filter(function (k) { return t[k] === 'lost'; }).map(function (k) { return k.toUpperCase(); });
			if (lost.length) out.push(fill('on_lost_short', {list: lost.join('/')}));
			if (t.msi) out.push(t.msi);
		});
		return out;
	}

	// ---------- the two tabs ----------
	function options(list, prefix, cur) {
		return '<option value="">—</option>' + list.map(function (v) {
			return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + esc(L(prefix + v)) + '</option>';
		}).join('');
	}
	function surgeryRow(s) {
		return '<div class="on-surgery">' +
			'<label class="on-field"><span>' + esc(L('on_type')) + '</span><select class="form-control input-sm" data-on="type">' + options(TYPES, 'on_type_', s.type) + '</select></label>' +
			'<label class="on-field on-side"' + (SIDED[s.type] ? '' : ' style="visibility:hidden"') + '><span>' + esc(L('on_side')) + '</span><select class="form-control input-sm" data-on="side">' + options(['R', 'L', 'B'], 'on_side_', s.side) + '</select></label>' +
			'<label class="on-field on-age"><span>' + esc(L('on_age_label')) + '</span><input class="form-control input-sm" type="number" min="0" max="2100" data-on="age" value="' + esc(s.age) + '"></label>' +
			'<label class="on-field"><span>' + esc(L('on_aim')) + '</span><select class="form-control input-sm" data-on="aim">' + options(['risk', 'treatment'], 'on_aim_', s.aim) + '</select></label>' +
			'<label class="on-field on-note"><span>' + esc(L('on_note')) + '</span><input class="form-control input-sm" type="text" maxlength="100" data-on="note" value="' + esc(s.note) + '"></label>' +
			'<button type="button" class="btn btn-link btn-xs on-remove" title="' + esc(L('on_remove')) + '" aria-label="' + esc(L('on_remove')) + '">✕</button></div>';
	}
	function render(tumourBox, surgeryBox, p) {
		var list = tumours(p), h = '';
		if (!list.length) h += '<div class="on-section">' + esc(L('on_mmr')) + '</div><p class="on-hint">' + esc(L('on_no_cancer')) + '</p>';
		list.forEach(function (t) {
			var name = diseaseName(t.disease), open = known(t) || !BREAST.test(t.disease);
			name = name.charAt(0).toUpperCase() + name.slice(1) + when(t.age);
			h += '<details class="on-tumour" data-disease="' + esc(t.disease) + '" data-age="' + esc(t.age) + '"' + (open ? ' open' : '') + '><summary>' + esc(name) + ' · ' + esc(L('on_mmr')) + '</summary>' +
			     '<div class="on-mss-row"><button type="button" class="on-mss">MSS</button><span>' + esc(L('on_mss_hint')) + '</span></div><div class="on-grid">';
			Object.keys(TESTS).forEach(function (k) {
				h += '<label class="on-field"><span>' + esc(PROTEINS.indexOf(k) >= 0 ? k.toUpperCase() : L('on_label_' + k)) + '</span><select class="form-control input-sm" data-on="' + k + '">' +
				     options(TESTS[k], PROTEINS.indexOf(k) >= 0 ? 'on_ihc_' : k === 'msi' ? 'on_msi_' : 'on_found_', t[k]) + '</select></label>';
			});
			h += '</div></details>';
		});
		h += '<div class="on-section">' + esc(L('on_polyps_label')) + '</div><input class="form-control input-sm" type="text" maxlength="200" data-on="polyps_note" aria-label="' + esc(L('on_polyps_label')) +
		     '" placeholder="' + esc(L('on_polyps_hint')) + '" value="' + esc(p.polyps_note) + '">';
		tumourBox.innerHTML = h;
		// "MSS": the four proteins retained and the microsatellites stable in one click, a second click empties the five
		var stable = function (k) { return k === 'msi' ? 'MSS' : 'kept'; };
		var mssFields = function (tumour) { return PROTEINS.concat('msi').map(function (k) { return tumour.querySelector('[data-on="' + k + '"]'); }); };
		var showMss = function (tumour) {
			var on = mssFields(tumour).every(function (x) { return x.value === stable(x.getAttribute('data-on')); });
			tumour.querySelector('.on-mss').setAttribute('aria-pressed', String(on));
		};
		Array.prototype.forEach.call(tumourBox.querySelectorAll('.on-tumour'), showMss);
		tumourBox.onclick = function (e) {
			var b = e.target.closest ? e.target.closest('.on-mss') : null;
			if (!b) return;
			var tumour = b.closest('.on-tumour'), on = b.getAttribute('aria-pressed') === 'true';
			mssFields(tumour).forEach(function (x) { x.value = on ? '' : stable(x.getAttribute('data-on')); });
			showMss(tumour);
		};
		tumourBox.onchange = function (e) { var tumour = e.target.closest('.on-tumour'); if (tumour) showMss(tumour); };
		surgeryBox.innerHTML = '<div class="on-list">' + surgeries(p).map(surgeryRow).join('') + '</div><button type="button" class="btn btn-default btn-xs on-add">+ ' + esc(L('on_add')) + '</button>' +
			'<div class="gt-field-msg on-msg" role="alert" style="display:none"></div>';
		surgeryBox.onclick = function (e) {
			var b = e.target.closest ? e.target.closest('button') : null;
			if (!b) return;
			if (b.classList.contains('on-remove')) b.parentNode.parentNode.removeChild(b.parentNode);
			if (b.classList.contains('on-add')) {
				surgeryBox.querySelector('.on-list').insertAdjacentHTML('beforeend', surgeryRow({}));
				surgeryBox.querySelector('.on-list').lastChild.querySelector('select').focus();
			}
		};
		surgeryBox.onchange = function (e) {
			if (e.target.getAttribute('data-on') === 'type') e.target.closest('.on-surgery').querySelector('.on-side').style.visibility = SIDED[e.target.value] ? '' : 'hidden';
		};
	}
	function read(tumourBox, surgeryBox, row) {
		var was = {surgeries: surgeries(row), tumours: tumours(row).filter(known)}, ops = [], error = null;
		Array.prototype.forEach.call(surgeryBox.querySelectorAll('.on-surgery'), function (el) {
			var s = {};
			['type', 'side', 'age', 'aim', 'note'].forEach(function (k) {
				var v = el.querySelector('[data-on="' + k + '"]').value.trim();
				if (v && (k !== 'side' || SIDED[s.type])) s[k] = v;
			});
			if (!s.type) { if (Object.keys(s).length) error = error || L('on_type_missing'); return; }
			if (s.age) {
				var r = diagnosisAge(s.age, row.Yob);		// "2012": the age that year; kept as a year without a year of birth
				if (r.error && r.error !== 'yob') error = error || L('on_age_bad');
				else s.age = r.value;
			}
			ops.push(s);
		});
		var msg = surgeryBox.querySelector('.on-msg');
		msg.textContent = error || ''; msg.style.display = error ? '' : 'none';
		if (error) return error;
		if (JSON.stringify(ops) !== JSON.stringify(was.surgeries)) {
			if (ops.length) row.surgeries = ops; else delete row.surgeries;
			follow(row, 'ovary2', both(ops, 'oophorectomy')); follow(row, 'mast2', both(ops, 'mastectomy'));
		}
		var found = [];
		Array.prototype.forEach.call(tumourBox.querySelectorAll('.on-tumour'), function (el) {
			var t = {disease: el.getAttribute('data-disease'), age: el.getAttribute('data-age')};
			Object.keys(TESTS).forEach(function (k) { var v = el.querySelector('[data-on="' + k + '"]').value; if (v) t[k] = v; });
			if (known(t)) found.push(t);
		});
		if (JSON.stringify(found) !== JSON.stringify(was.tumours)) { if (found.length) row.tumours = found; else delete row.tumours; }
		var polyps = tumourBox.querySelector('[data-on="polyps_note"]').value.replace(/\s+/g, ' ').trim();
		if (polyps !== str(row.polyps_note)) { if (polyps) row.polyps_note = polyps; else delete row.polyps_note; }
		return null;
	}
	// the operation of the CanRisk file: 'Y' for a woman whose two organs were removed, 'N' when it was 'Y' and is not any more
	function follow(row, key, removed) {
		if (removed && row.Sex === 'F') row[key] = 'Y';
		else if (row[key] === 'Y') row[key] = 'N';
	}

	// ---------- from a text (js/text-family.js) ----------
	// One operation more; false when it is there already: same type and side, at the same age, or one of the two without an age
	function addSurgery(row, s) {
		var had = surgeries(row), list = listOf(row.surgeries), near = function (a, b) { return !a || !b || str(a) === str(b); };
		var same = list.filter(function (x) { return x.type === s.type && near(x.side, s.side) && near(x.age, s.age) && (s.type !== 'colectomy' || near(x.note, s.note)); })[0];
		if (same) {
			var more = ['side', 'age', 'aim', 'note'].filter(function (k) { return s[k] && !same[k]; });
			more.forEach(function (k) { same[k] = s[k]; });
			if (!more.length) return false;
		} else {
			// "both ovaries removed" of a CanRisk file, now with its details
			if (had.length > list.length && !both([s], 'oophorectomy') && !both([s], 'mastectomy')) list = had.slice();
			list.push(s);
			row.surgeries = list;
		}
		followAll(row);
		return true;
	}
	function followAll(row) {
		var list = listOf(row.surgeries);
		if (both(list, 'oophorectomy')) follow(row, 'ovary2', true);
		if (both(list, 'mastectomy')) follow(row, 'mast2', true);
	}
	// What is known of the tumour of a cancer of the row ({disease, age}): [{k: 'mlh1', v: 'lost'}…] -> the keys that have changed
	function addTumour(row, cancer, facts) {
		var list = tumours(row).filter(known), t = list.filter(function (x) { return x.disease === cancer.disease && str(x.age) === str(cancer.age); })[0], set = [];
		if (!t) { t = {disease: cancer.disease, age: str(cancer.age)}; list.push(t); }
		facts.forEach(function (x) { if (TESTS[x.k] && TESTS[x.k].indexOf(x.v) >= 0 && t[x.k] !== x.v) { t[x.k] = x.v; set.push(x.k); } });
		if (set.length) row.tumours = list;
		return set;
	}

	return {surgeries: surgeries, tumours: tumours, cancers: cancers, addSurgery: addSurgery, addTumour: addTumour, both: both, render: render, read: read, sentences: sentences, inline: inline, labels: labels};
});
