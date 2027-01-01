// The reference curves of the user, for the whole tool (menu "Affichage", "Courbes de référence"): growth, and size at birth by
// term, such as curves that GeneTree may not publish (the French curves of 2018, AUDIPOG). A CSV file, read on this device by
// js/biometry-own.js, is kept in this browser (localStorage) until it is removed. Never sent, never in the file of a family.
// Without one, the curves are those of GeneTree: js/biometry-core.js, and js/birth-reference.js (INTERGROWTH-21st).
//
//   gtReferences.growth()              the curves of the user (GTBioOwn.parse), null without a file or when it is set aside
//   gtReferences.birth()               the curves at birth: those of the user (GTBioOwn.parseBirth), else INTERGROWTH-21st
//   gtReferences.open()                the window where they are chosen
//   $(document) 'gtReferencesChanged'  after a change: the SD shown are computed again
//
// The growth curves are those of the growth assessment (js/biometry-ui.js): same key, same record {version, text, name, use}.
(function (gtReferences, $) {
	'use strict';

	var SETS = {
		growth: {key: 'gtGrowthCurves', parse: GTBioOwn.parse},
		birth: {key: 'gtBirthCurves', parse: GTBioOwn.parseBirth, own: gtBirthReference, link: 'https://www.audipog.net/Courbes-morpho'}
	};
	var TEXT = {
		fr: {
			title: 'Courbes de référence', close: 'Fermer',
			intro: 'Pour utiliser des courbes que GeneTree ne peut pas publier. Le fichier est lu sur cet appareil et gardé dans ce navigateur ; il n\'est jamais envoyé, ni écrit dans le fichier d\'une famille. Il vous revient de vérifier que vous avez le droit de l\'utiliser.',
			growth: 'Croissance (taille, poids, PC)', birth: 'Naissance, selon le terme (poids, taille, PC)',
			growth_none: 'Courbes de GeneTree : OMS, et étude néerlandaise de 1997 pour le PC.', birth_none: 'Courbes de GeneTree : INTERGROWTH-21st (internationales), de 24 SA à 42 SA + 6 jours. Avant 28 SA, peu d\'enfants : à lire avec prudence.',
			growth_rest: 'Aux âges que le fichier ne couvre pas : courbes de GeneTree. Le même fichier sert au bilan auxologique.', birth_rest: 'Hors de ces termes : aucune DS.',
			link: 'Courbes AUDIPOG', link_hint: ' : à consulter sur leur site ; leur reproduction demande l\'accord écrit d\'AUDIPOG.',
			load: 'Charger un fichier (CSV)', replace: 'Remplacer', remove: 'Retirer', model: 'Modèle à remplir', use: 'Utiliser ce fichier', name: 'Nom écrit dans le texte',
			holds: 'Contient : {d}.', from: '{k} de {a} à {b}', mo: '{n} mois', yr: '{n} ans', wk: '{n} SA', day: '+ {n} jours', height: 'taille', weight: 'poids', hc: 'PC',
			not_kept: 'Le navigateur n\'a pas pu garder le fichier : il servira jusqu\'à la fermeture de la page.',
			format: 'Format du fichier',
			growth_format: 'Colonnes : sexe, indicateur (taille_cm, poids_kg, perimetre_cranien_cm), age_mois, puis une colonne par courbe (P3, P50, P97… ou -2 DS, M, +2 DS…). La médiane et au moins une courbe de chaque côté.',
			birth_format: 'Colonnes : sexe, indicateur (poids_g, taille_cm, perimetre_cranien_cm), sa_revolues, puis une colonne par courbe (P3, P50, P97… ou -2 DS, M, +2 DS…). La médiane et au moins une courbe de chaque côté. Avec terme_sa au lieu de sa_revolues, les valeurs sont celles du terme exact et les jours comptent.',
			err_empty: 'Le fichier est vide.', err_columns: 'Il manque une colonne : {d}.', err_line: 'Ligne {d} : valeur non reconnue.', err_twice: 'Ligne {d} : ce point figure déjà, avec une autre valeur.',
			err_sexes: 'Il faut les courbes des garçons et des filles ({d}).', err_nothing: 'Le fichier ne contient ni taille, ni poids, ni PC.', err_ages: 'Il faut au moins deux âges ou deux termes ({d}).',
			err_gap: 'Il manque des âges ou des termes dans le fichier ({d}).', err_curves: 'Il faut la médiane et au moins une courbe de chaque côté, partout ({d}).', err_order: 'Les courbes se croisent ({d}).',
			err_far: 'La médiane n\'est pas plausible ({d}) : vérifier l\'unité et l\'indicateur.', err_big: 'Fichier trop gros (plus de 5 Mo).', err_read: 'Le fichier n\'a pas pu être lu.'
		},
		en: {
			title: 'Reference curves', close: 'Close',
			intro: 'To use curves that GeneTree cannot publish. The file is read on this device and kept in this browser; it is never sent, nor written in the file of a family. It is for you to check that you may use it.',
			growth: 'Growth (height, weight, head)', birth: 'Birth, by term (weight, length, head)',
			growth_none: 'Curves of GeneTree: WHO, and the Dutch study of 1997 for the head.', birth_none: 'Curves of GeneTree: INTERGROWTH-21st (international), from 24 weeks to 42 weeks + 6 days. Few children under 28 weeks: to be read with caution.',
			growth_rest: 'At the ages that the file does not cover: curves of GeneTree. The growth assessment uses the same file.', birth_rest: 'Out of these terms: no SD.',
			link: 'AUDIPOG curves (France)', link_hint: ': to read on their site; reproducing them needs the written agreement of AUDIPOG.',
			load: 'Load a file (CSV)', replace: 'Replace', remove: 'Remove', model: 'Blank file to fill in', use: 'Use this file', name: 'Name written in the text',
			holds: 'Holds: {d}.', from: '{k} from {a} to {b}', mo: '{n} months', yr: '{n} years', wk: '{n} weeks', day: '+ {n} days', height: 'height', weight: 'weight', hc: 'head',
			not_kept: 'The browser could not keep the file: it is used until the page is closed.',
			format: 'Format of the file',
			growth_format: 'Columns: sex, measure (height, weight, hc), age_months, then one column for each curve (P3, P50, P97… or -2 SD, M, +2 SD…). The median and at least one curve on each side.',
			birth_format: 'Columns: sex, measure (weight_g, height_cm, hc_cm), completed_weeks, then one column for each curve (P3, P50, P97… or -2 SD, M, +2 SD…). The median and at least one curve on each side. With weeks instead of completed_weeks, the values are those of the exact term and the days count.',
			err_empty: 'The file is empty.', err_columns: 'A column is missing: {d}.', err_line: 'Line {d}: value not recognised.', err_twice: 'Line {d}: this point is already there, with another value.',
			err_sexes: 'The curves of boys and girls are both needed ({d}).', err_nothing: 'The file holds no height, weight or head circumference.', err_ages: 'At least two ages or two terms are needed ({d}).',
			err_gap: 'Ages or terms are missing in the file ({d}).', err_curves: 'The median and at least one curve on each side are needed throughout ({d}).', err_order: 'The curves cross ({d}).',
			err_far: 'The median is not plausible ({d}): check the unit and the measure.', err_big: 'File too large (more than 5 MB).', err_read: 'The file could not be read.'
		}
	};
	function L() { return window.GT_LANG === 'eng' ? 'en' : 'fr'; }
	function T(k, d) { return TEXT[L()][k].replace('{d}', d === undefined ? '' : d); }

	// ---------- the curves ----------

	// {ref: the curves, text: of the file, use: true | false, kept: in this browser} | null
	var held = {growth: null, birth: null};
	function take(which) {
		held[which] = null;
		try {
			var r = JSON.parse(localStorage.getItem(SETS[which].key));
			if (!r || r.version !== 1) return;
			var ref = SETS[which].parse(r.text);		// read again, with the same checks as a file
			['fr', 'en'].forEach(function (l) { if (r.name && typeof r.name[l] === 'string' && r.name[l]) ref.name[l] = r.name[l].slice(0, 120); });
			held[which] = {ref: ref, text: r.text, use: r.use !== false, kept: true};
		} catch (e) { /* unreadable or blocked: without them */ }
	}
	function keep(which) {
		var h = held[which], key = SETS[which].key;
		try {
			if (h) localStorage.setItem(key, JSON.stringify({version: 1, text: h.text, name: h.ref.name, use: h.use}));
			else localStorage.removeItem(key);
			if (h) h.kept = true;
		} catch (e) {
			if (h) h.kept = false;
			try { localStorage.removeItem(key); } catch (e2) { /* blocked */ }		// (never the former file under the new one)
		}
		changed();
	}
	function changed() {
		if (typeof autoStory === 'function') autoStory();
		$(document).trigger('gtReferencesChanged');
	}
	Object.keys(SETS).forEach(function (which) {
		take(which);
		gtReferences[which] = function () { var h = held[which]; return h && h.use ? h.ref : SETS[which].own || null; };
	});
	// changed in another tab (the growth assessment)
	window.addEventListener('storage', function (e) {
		Object.keys(SETS).forEach(function (which) { if (e.key === SETS[which].key || e.key === null) { take(which); changed(); } });
	});

	// ---------- the window ----------

	// a file to fill in: every line, no value
	function model(which) {
		var fr = L() === 'fr', kinds = which === 'birth' ? (fr ? ['poids_g', 'taille_cm', 'perimetre_cranien_cm'] : ['weight_g', 'height_cm', 'hc_cm'])
			: (fr ? ['taille_cm', 'poids_kg', 'perimetre_cranien_cm'] : ['height', 'weight', 'hc']);
		var ages = [], i;
		if (which === 'birth') for (i = 24; i <= 42; i++) ages.push(i);
		else { for (i = 0; i < 36; i += 3) ages.push(i); for (i = 36; i <= 216; i += 6) ages.push(i); }
		var head = (fr ? ['sexe', 'indicateur', which === 'birth' ? 'sa_revolues' : 'age_mois'] : ['sex', 'measure', which === 'birth' ? 'completed_weeks' : 'age_months']).concat(['P3', 'P10', 'P50', 'P90', 'P97']);
		var lines = [(fr ? '# nom : ' : '# name: '), head.join(';')];
		(fr ? ['Garçons', 'Filles'] : ['M', 'F']).forEach(function (s) { kinds.forEach(function (k) { ages.forEach(function (a) { lines.push([s, k, a, '', '', '', '', ''].join(';')); }); }); });
		return '\ufeff' + lines.join('\r\n') + '\r\n';
	}
	function download(name, text) {
		var a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'})); a.download = name;
		document.body.appendChild(a); a.click(); a.remove();
		setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
	}
	function ranges(which, ref) {
		var term = function (v) { var d = Math.round(v * 7), w = Math.floor(d / 7); return T('wk').replace('{n}', w) + (d % 7 ? ' ' + T('day').replace('{n}', d % 7).replace(/^(\+ 1 (?:jour|day))s$/, '$1') : ''); };
		var word = function (v) { return which === 'birth' ? term(v) : v * 12 < 35.9 ? T('mo').replace('{n}', Math.round(v * 12)) : T('yr').replace('{n}', Math.round(v)); };
		return GTBioOwn.KINDS.filter(function (k) { return ref[k]; }).map(function (k) {
			return T('from').replace('{k}', T(k)).replace('{a}', word(ref[k].from + (which === 'birth' ? 0 : 1 / 365.25))).replace('{b}', word(ref[k].to));
		}).join(', ');
	}

	gtReferences.open = function () {
		if ($('#referencesDialog').length) return;
		var $d = $('<div id="referencesDialog" class="gt-references">').append($('<p class="gr-note">').text(T('intro')));
		function card(which) {
			var $c = $('<section>').attr('data-set', which).appendTo($d);
			function show(error) {
				var h = held[which], focus = $c.find(':focus').attr('data-do');
				$c.empty().append($('<div class="nm-section">').text(T(which)));
				if (h) {
					$('<label class="gt-view-item">').append($('<input type="checkbox" data-do="use">').prop('checked', h.use).on('change', function () { h.use = this.checked; keep(which); show(); }), $('<span>').text(T('use'))).appendTo($c);
					$('<label class="gt-ref-name">').append($('<span>').text(T('name')), $('<input type="text" class="form-control" maxlength="120">').val(h.ref.name[L()])
						.on('change', function () { var v = $.trim(this.value); if (v) h.ref.name[L()] = v; else this.value = h.ref.name[L()]; keep(which); })).appendTo($c);
					$('<p class="gr-note">').text(T('holds', ranges(which, h.ref)) + ' ' + T(which + '_rest')).appendTo($c);
					if (!h.kept) $('<p class="gr-error">').text(T('not_kept')).appendTo($c);
				} else $('<p class="gr-note">').text(T(which + '_none')).appendTo($c);
				if (SETS[which].link && !h) $('<p class="gr-note">').append($('<a target="_blank" rel="noopener noreferrer">').attr('href', SETS[which].link).text(T('link')), document.createTextNode(T('link_hint'))).appendTo($c);
				var $file = $('<input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden>').on('change', function () { if (this.files[0]) load(this.files[0]); }).appendTo($c);
				var button = function (k, act) { return $('<button type="button" class="nm-btn">').attr('data-do', k).text(T(k)).on('click', act); };
				$('<div class="gt-ref-buttons">').append(button(h ? 'replace' : 'load', function () { $file.trigger('click'); }),
					h ? button('remove', function () { held[which] = null; keep(which); show(); }) : button('model', function () { download(which === 'birth' ? 'courbes_naissance.csv' : 'courbes_croissance.csv', model(which)); })).appendTo($c);
				$('<p class="gr-error" role="alert">').text(error || '').appendTo($c);
				if (!h) $('<details class="gr-note">').append($('<summary>').text(T('format')), $('<div>').text(T(which + '_format'))).appendTo($c);
				if (focus) $c.find('[data-do="' + focus + '"], [data-do=load], [data-do=replace]').first().trigger('focus');
			}
			function load(file) {
				var failed = function (e) {		// the file loaded before, if any, stays
					var k = 'err_' + (e && e.code), detail = String(e && e.detail || '').replace(/^(height|weight|hc)\b/, function (x) { return T(x); });
					show(TEXT[L()][k] ? T(k, detail) : T('err_read'));
				};
				if (file.size > 5e6) { failed({code: 'big'}); return; }
				file.arrayBuffer().then(function (bytes) {
					var text = GTBioOwn.decode(new Uint8Array(bytes));
					held[which] = {ref: SETS[which].parse(text, file.name), text: text, use: true, kept: true};
					keep(which);
					show();
				}).catch(failed);
			}
			show();
		}
		card('growth'); card('birth');
		$d.dialog({
			title: T('title'), modal: true, resizable: false, width: Math.min(560, $(window).width() - 16), maxHeight: $(window).height() - 16,
			classes: {'ui-dialog': 'nm-editor gt-info-dialog'},
			buttons: [{text: T('close'), 'class': 'gt-tb-btn', click: function () { $d.dialog('close'); }}],
			close: function () { $d.dialog('destroy').remove(); }
		});
	};
}(window.gtReferences = window.gtReferences || {}, jQuery));
