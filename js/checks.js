// Checks of the family drawn: what is impossible or unlikely, listed above the drawing.
// Nothing is changed: a click on a line opens the person concerned.
//
//   - two people with the same name (typed, not a name GeneTree gave): entered twice? ("Fusionner avec…");
//   - a child born the same year as a parent or before, or when the parent was under 12 (unlikely), or when the
//     mother was over 55;
//   - a child born more than a year after the death of the father, or after the death of the mother;
//   - a person over 120 years old;
//   - an age at diagnosis above the age (the age at death for someone deceased).
//
//   gtChecks.run(dataset, env) -> [{level: 'error' | 'warn', kind, people: [names], text}]
//        dataset: the drawing's format (name, display_name, father, mother, sex, status, age, yob, <key>_diagnosis_age)
//        env: {year, today (a Date), isDefaultName(name, person), diseaseName(key), L: texts}
//   gtChecks.show(opts)   the button (with the count) above the drawing and its list; after each drawing
// Runs in the page (window.gtChecks) and in Node (module.exports), for tests/tool-page/checks.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.gtChecks = factory();
})(this, function () {
	'use strict';

	var TEXT = {	// French by default; the page gives its own (lang.chk_*, lang/lang.fr.js and lang/lang.eng.js)
		chk_group: "{name} : plusieurs personnes dans un symbole, mais avec un conjoint, un enfant, un jumeau ou une consultation. Séparez-les (menu de la personne).",
		chk_dup: "Deux personnes s'appellent « {name} » : la même personne saisie deux fois ? (« Fusionner avec… » les réunit)",
		chk_child_older: "{child} (naissance en {cy}) n'est pas plus jeune que son parent {parent} (naissance en {py}).",
		chk_parent_young: "{child} est né(e) quand son parent {parent} avait {age} ans.",
		chk_mother_old: "{child} est né(e) quand sa mère {parent} avait {age} ans.",
		chk_after_death: "{child} (naissance en {cy}) est né(e) après le décès de son parent {parent} (en {dy}).",
		chk_too_old: "{name} aurait {age} ans.",
		chk_age_yob: "{name} : {age} ans, mais né(e) en {by}. L'âge est à mettre à jour ?",
		chk_age_dbirth: "{name} : {age} ans, mais {now} ans aujourd'hui d'après sa date de naissance. L'âge est à mettre à jour ?",
		chk_death_future: "{name} : décès à {age} ans et naissance en {by}, soit un décès en {dy}, dans le futur.",
		chk_dx_age: "{name} : {disease} à {dx} ans, au-delà de son âge ({age} ans).",
		chk_dx_year: "{name} : {disease} à {dx} ans, mais diagnostic en {y} et naissance en {by}. L'âge au diagnostic est à revoir ?"
	};

	function str(v) { return v === undefined || v === null ? '' : String(v); }
	function num(v) { var n = parseInt(v, 10); return isNaN(n) ? null : n; }
	function fill(t, o) { return t.replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }

	// the year of birth: the "Yob" (a year or a date, "31/07/1978"), else the age of a living person
	function birthYear(p, year) {
		var m = /\b(1[89]\d\d|20\d\d)\b/.exec(str(p.yob));
		if (m) return +m[1];
		var age = num(p.age);
		if (age !== null && String(p.status) !== '1' && age >= 0) return year - age;
		return null;
	}
	// the age today of someone living whose full date of birth is known ("07/03/1980"), null otherwise
	function ageToday(p, today) {
		var m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(str(p.dbirth));
		if (!m || String(p.status) === '1' || (str(p.yob) && str(p.yob) !== m[3])) return null;
		return today.getFullYear() - m[3] - (today.getMonth() + 1 < +m[2] || (today.getMonth() + 1 === +m[2] && today.getDate() < +m[1]) ? 1 : 0);
	}
	// the year of death: year of birth + age at death
	function deathYear(p, year) {
		if (String(p.status) !== '1') return null;
		var m = /\b(1[89]\d\d|20\d\d)\b/.exec(str(p.yob)), age = num(p.age);
		if (p.yod && num(p.yod)) return num(p.yod);
		return m && age !== null ? +m[1] + age : null;
	}

	function run(dataset, env) {
		env = env || {};
		var L = env.L || {}, T = function (k) { return L[k] || TEXT[k]; };
		var year = env.year || new Date().getFullYear();
		var people = (dataset || []).filter(function (p) { return p && !p.hidden && !p.no_children; });
		var byName = {};
		people.forEach(function (p) { byName[str(p.name)] = p; });
		var label = function (p) { return str(p.display_name) || str(p.name); };
		// a pregnancy, a loss: no year of its own to compare
		var pregnancy = function (p) { return p.miscarriage || p.termination || p.stillbirth || p.ectopic || p.ongoing === true || (p.sex === 'U' && p.ongoing !== false); };
		var out = [];

		// the same name twice
		var seen = {};
		people.forEach(function (p) {
			var n = str(p.display_name).trim();
			if (!n || pregnancy(p) || (env.isDefaultName && env.isDefaultName(n, p))) return;
			var k = n.toLowerCase().replace(/\s+/g, ' ');
			(seen[k] = seen[k] || []).push(p);
		});
		Object.keys(seen).forEach(function (k) {
			if (seen[k].length < 2) return;
			out.push({level: 'warn', kind: 'dup', people: seen[k].map(function (p) { return str(p.name); }),
				text: fill(T('chk_dup'), {name: str(seen[k][0].display_name).trim()})});
		});

		// several people in one symbol ("3"), one of whom has a place of his/her own in the family
		if (typeof family !== 'undefined' && family.groupSize) people.forEach(function (p) {
			if (family.groupSize(p) !== 1 && !family.canGroup(dataset, p)) out.push({level: 'warn', kind: 'group', people: [str(p.name)], text: fill(T('chk_group'), {name: label(p)})});
		});

		// parents and children
		people.forEach(function (c) {
			if (c.noparents || pregnancy(c)) return;
			var cy = birthYear(c, year);
			if (cy === null) return;
			['father', 'mother'].forEach(function (role) {
				var p = byName[str(c[role])];
				if (!p) return;
				var py = birthYear(p, year), dy = deathYear(p, year);
				var o = {child: label(c), parent: label(p), cy: cy, py: py, dy: dy};
				if (py !== null) {
					o.age = cy - py;
					if (cy <= py) out.push({level: 'error', kind: 'child_older', people: [str(c.name), str(p.name)], text: fill(T('chk_child_older'), o)});
					else if (cy - py < 12) out.push({level: 'warn', kind: 'parent_young', people: [str(c.name), str(p.name)], text: fill(T('chk_parent_young'), o)});
					else if (role === 'mother' && cy - py > 55) out.push({level: 'warn', kind: 'mother_old', people: [str(c.name), str(p.name)], text: fill(T('chk_mother_old'), o)});
				}
				// born after the death of the parent (a year allowed after the father's)
				if (dy !== null && cy > dy + (role === 'father' ? 1 : 0))
					out.push({level: 'error', kind: 'after_death', people: [str(c.name), str(p.name)], text: fill(T('chk_after_death'), o)});
			});
		});

		// over 120, an age at diagnosis above the age
		people.forEach(function (p) {
			var age = num(p.age), dead = String(p.status) === '1';
			// the age and the year of birth that no longer agree (a file opened years later), a death still to come
			var born = /\b(1[89]\d\d|20\d\d)\b/.exec(str(p.yob));
			var now = env.year && !env.today ? null : ageToday(p, env.today || new Date());
			if (age !== null && now !== null && !pregnancy(p)) {
				if (now !== age) out.push({level: 'warn', kind: 'age_yob', people: [str(p.name)], text: fill(T('chk_age_dbirth'), {name: label(p), age: age, now: now})});
			}
			else if (age !== null && born && !pregnancy(p)) {
				var gap = year - born[1] - age;
				if (dead ? gap < 0 : gap < 0 || gap > 1) out.push({level: 'warn', kind: dead ? 'death_future' : 'age_yob', people: [str(p.name)],
					text: fill(T(dead ? 'chk_death_future' : 'chk_age_yob'), {name: label(p), age: age, by: born[1], dy: +born[1] + age})});
			}
			// an age at diagnosis and its year that do not agree with the year of birth (which may be a year off, when worked out from the age)
			if (born && !pregnancy(p)) Object.keys(p).forEach(function (k) {
				var m = /^(.*)_diagnosis_year$/.exec(k);
				if (!m) return;
				var years = str(p[k]).split(','), ages = str(p[m[1] + '_diagnosis_age']).split(','), worked = !dead && str(p.yob_from_age) === str(p.yob);
				if (years.length === ages.length) years.forEach(function (y, i) {
					var dx = num(ages[i]), apart = num(y) - born[1] - dx;
					if (dx === null || dx >= 1850 || num(y) === null || apart === 0 || apart === 1 || (worked && apart === -1)) return;
					out.push({level: 'warn', kind: 'dx_year', people: [str(p.name)],
						text: fill(T('chk_dx_year'), {name: label(p), disease: (env.diseaseName && env.diseaseName(m[1])) || m[1].replace(/_/g, ' '), dx: dx, y: num(y), by: born[1]})});
				});
			});
			if (age === null && !dead) {
				var by = birthYear(p, year);
				if (by !== null) age = year - by;
			}
			if (age !== null && !dead && age > 120) out.push({level: 'error', kind: 'too_old', people: [str(p.name)], text: fill(T('chk_too_old'), {name: label(p), age: age})});
			if (age === null) return;
			Object.keys(p).forEach(function (k) {
				var m = /^(.*)_diagnosis_age$/.exec(k);
				if (!m || k === 'approx_diagnosis_age') return;
				str(p[k]).split(',').forEach(function (a) {
					var dx = num(a);
					if (dx >= 1850) return;		// the year of the diagnosis, the year of birth not being known
					if (dx !== null && dx > age) out.push({level: 'warn', kind: 'dx_age', people: [str(p.name)],
						text: fill(T('chk_dx_age'), {name: label(p), disease: (env.diseaseName && env.diseaseName(m[1])) || m[1].replace(/_/g, ' '), dx: dx, age: age})});
				});
			});
		});
		return out;
	}

	// ---- in the page ----
	function show(opts) {
		if (typeof $ === 'undefined' || !opts || opts.preview || opts.measure_only) return;
		var bar = $('#' + (opts.btn_target || 'pedigree_history'));
		if (!bar.length) return;
		var L = (typeof lang !== 'undefined' && lang) || {};
		var names = (typeof dicoD === 'function' ? dicoD() : {});
		var list = run(opts.dataset, {
			L: L,
			isDefaultName: (typeof isDefaultName === 'function' ? isDefaultName : null),
			diseaseName: function (k) { return names[k] || null; }
		});
		var btn = bar.find('.gt-checks-btn');
		if (!btn.length) {
			btn = $('<button type="button" class="gt-checks-btn"><i class="fa fa-exclamation-triangle" aria-hidden="true"></i> <span class="gt-checks-n"></span></button>')
				.appendTo(bar).on('click', function (e) {
					e.stopPropagation();
					$('#gtTestsPanel').hide();
					$('#gtChecksPanel').toggle();
				});
		}
		btn.attr('title', L.chk_title || 'Contrôles').toggle(list.length > 0)
			.toggleClass('gt-checks-error', list.some(function (c) { return c.level === 'error'; }));
		btn.find('.gt-checks-n').text(list.length);
		var panel = $('#gtChecksPanel');
		if (!panel.length) {
			panel = $('<div id="gtChecksPanel" class="gt-checks-panel" role="dialog" style="display:none"></div>');
			$('#' + opts.targetDiv).before(panel);
		}
		var wasOpen = panel.is(':visible');
		panel.empty();
		var head = $('<div class="gt-checks-head"></div>').appendTo(panel);
		$('<span></span>').text(L.chk_title || 'Contrôles').appendTo(head);
		$('<button type="button" class="gt-icon-btn" aria-label="×"><i class="fa fa-times" aria-hidden="true"></i></button>')
			.attr('title', L.nm_close || 'Fermer').appendTo(head).on('click', function () { panel.hide(); });
		var ul = $('<ul></ul>').appendTo(panel);
		list.forEach(function (c) {
			$('<li></li>').addClass('gt-check-' + c.level).text(c.text).attr('data-kind', c.kind).appendTo(ul)
				.on('click', function () {		// the first person concerned opened, as by a click on the drawing
					if (!window.gtNodes || !gtNodes.current) return;
					panel.hide();
					var d = gtNodes.current.people().filter(function (x) { return x.data && String(x.data.name) === c.people[0]; })[0];
					if (d) gtNodes.current.open(d);
				});
		});
		$('<p class="gt-checks-hint"></p>').text(L.chk_hint || '').appendTo(panel);
		panel.toggle(wasOpen && list.length > 0);
	}

	return {run: run, show: show, birthYear: birthYear};
});
