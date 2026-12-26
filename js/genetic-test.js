// docs/genetic-test.html: "Comprendre mon test génétique", information for the patient during or after the consultation.
// Three situations (first person tested for a cancer, variant known in the family, rare disease), five or six screens each.
// The texts are in lang/genetic-test.fr.js and lang/genetic-test.eng.js, and nowhere else: nothing typed or
// received from outside is written in the page. Nothing is kept but the language, shared with the other pages.
(function () {
	'use strict';
	const SITE = 'https://jimouse.github.io/GeneTree/docs/genetic-test.html';   // the address of data/images/qr/*.svg
	const PATHS = {
		onco: ['dna', 'cancer', 'transmission', 'test', 'results', 'choices'],
		rare: ['dna', 'rare', 'transmission', 'results', 'choices'],
		family: ['dna', 'cancer', 'transmission', 'test', 'results', 'choices']
	};
	const EXAMS = ['target', 'array', 'exome', 'genome'];
	const PANEL = ['BRCA1', 'BRCA2', 'PALB2', 'RAD51C', 'RAD51D', 'TP53', 'PTEN', 'CDH1', 'MLH1', 'MSH2', 'MSH6', 'PMS2', 'EPCAM'];
	const $ = id => document.getElementById(id);

	let lang = 'fr', T = null, path = null, screen = 'start', paper = false;
	const first = () => ({ zoom: 0, mode: 'dominant', parent: 'mother', kids: null, children: 4, exam: 'target', gene: 'FMR1', read: false, who: 'me', answers: {} });
	let S = first();

	// ---------- drawings ----------
	// chromosomes: length and centromere, in millions of letters (GRCh38, rounded)
	const CHROMOSOMES = [['1', 248, 123], ['2', 242, 94], ['3', 198, 91], ['4', 190, 50], ['5', 182, 49], ['6', 171, 60], ['7', 159, 60], ['8', 145, 45],
		['9', 138, 43], ['10', 134, 40], ['11', 135, 53], ['12', 133, 36], ['13', 114, 18], ['14', 107, 17], ['15', 102, 19], ['16', 90, 37], ['17', 83, 25],
		['18', 80, 18], ['19', 59, 26], ['20', 64, 28], ['21', 47, 12], ['22', 51, 15], ['X', 156, 61], ['Y', 57, 10]];
	const LOCUS = { CFTR: ['7', 117.5], FMR1: ['X', 147.9] };

	function chromosomes(exam, gene) {
		const k = .74, t = T.rare;
		let seed = 7, rods = '', marks = '';
		const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;   // the same drawing each time
		const label = (x, y, text, size) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="middle" style="fill:var(--variant)">${text}</text>`;
		CHROMOSOMES.forEach(([name, length, centromere], i) => {
			const x = 16 + (i % 12) * 52, base = i < 12 ? 200 : 390, h = length * k, y = base - h, c = centromere * k;
			const fill = exam === 'genome' || exam === 'array' ? 'var(--button)' : 'var(--rod)';
			rods += `<rect x="${x}" y="${y}" width="20" height="${c - 1}" rx="${Math.min(9, c / 2)}" fill="${fill}"/><rect x="${x}" y="${y + c + 1}" width="20" height="${h - c - 1}" rx="9" fill="${fill}"/>` +
				`<text x="${x + 10}" y="${base + 23}" font-size="20" text-anchor="middle">${name}</text>`;
			if (exam === 'exome') for (let j = 0; j < length / 5.5; j++) {
				const at = y + 5 + random() * (h - 10);
				if (Math.abs(at - y - c) > 3) rods += `<rect x="${x + 1}" y="${at}" width="18" height="1.6" fill="var(--button)"/>`;
			}
			if (exam === 'array') for (let at = y + 14; at < base - 8; at += 14) if (Math.abs(at - y - c) > 5) rods += `<rect x="${x}" y="${at}" width="20" height="2" fill="var(--field)"/>`;
			if (exam === 'target' && LOCUS[gene][0] === name) {
				const at = y + LOCUS[gene][1] * k;
				marks += `<rect x="${x - 1}" y="${at - 3}" width="22" height="6" fill="var(--variant)"/><circle cx="${x + 10}" cy="${at}" r="15" fill="none" stroke="var(--variant)" stroke-width="4"/>` +
					`<path d="M${x + 21} ${at + 10}l12 9" stroke="var(--variant)" stroke-width="6" stroke-linecap="round"/>` + label(x + 10, at - 24, gene, 22);
			}
			if (exam === 'array' && name === '15') marks += `<rect x="${x - 1}" y="${y + c + 10}" width="22" height="13" fill="var(--field)" stroke="var(--variant)" stroke-width="2.5" stroke-dasharray="4 3"/>` + label(x + 10, y - 12, t.missing, 21);
			if ((exam === 'exome' || exam === 'genome') && name === '17') marks += `<rect x="${x - 3}" y="${y + c + 16}" width="26" height="5" fill="var(--variant)"/>` + label(x + 10, y - 12, t.letter, 21);
		});
		return `<svg viewBox="0 0 640 420" role="img" aria-label="${t.alt}">${rods}${marks}</svg>`;
	}

	const person = (x, y, size, fill) => `<g transform="translate(${x} ${y}) scale(${size})" fill="${fill}"><circle cx="10" cy="5.5" r="4.6"/><path d="M2.5 28V17a7.5 6 0 0 1 15 0V28Z"/></g>`;

	function crowd() {
		let people = '';
		for (let i = 0; i < 100; i++) people += person((i % 20) * 31 + 6, Math.floor(i / 20) * 50 + 4, 1.35, i < 5 ? 'var(--variant)' : i < 10 ? 'url(#ctHatch)' : 'var(--rod)');
		return `<svg viewBox="0 0 630 256" role="img" aria-label="${T.cancer.alt}"><defs><pattern id="ctHatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
			`<rect width="5" height="5" fill="var(--rod)"/><rect width="2.6" height="5" fill="var(--variant)"/></pattern></defs>${people}</svg>`;
	}

	function helix(y, height, turn, x0, x1, gene) {
		let a = '', b = '', steps = '';
		for (let x = x0; x <= x1; x += 4) {
			const s = height * Math.sin((x - x0) / turn * Math.PI);
			a += (a ? 'L' : 'M') + x + ' ' + (y + s);
			b += (b ? 'L' : 'M') + x + ' ' + (y - s);
			if ((x - x0) % 16 === 0 && Math.abs(s) > 8) steps += `<path d="M${x} ${y - s}V${y + s}" stroke="${gene && x > gene[0] && x < gene[1] ? 'var(--button)' : 'var(--rod)'}" stroke-width="6"/>`;
		}
		const strand = (d, colour) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="7" stroke-linecap="round"/>`;
		return steps + strand(a, 'var(--ink)') + strand(b, 'var(--blue)');
	}

	// the steps of an analysis: the person, the blood sample, the DNA, then below the sequencing and the result, back under the person
	function introduction() {
		const t = T.start, [who, sample, dna, analysis, result] = t.steps;
		const name = (x, y, text) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="21">${text}</text>`;
		const arrow = (path, tip) => `<path d="${path}" fill="none" stroke="var(--soft)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="${tip}" fill="none" stroke="var(--soft)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
		const tube = '<rect x="259" y="44" width="42" height="126" rx="20" fill="var(--paper)"/><path d="M259 96H301V150A20 20 0 0 1 281 170H279A20 20 0 0 1 259 150Z" fill="var(--blood)"/>' +
			'<rect x="259" y="44" width="42" height="126" rx="20" fill="none" stroke="var(--ink)" stroke-width="4"/><rect x="252" y="30" width="56" height="28" rx="6" fill="var(--cap)"/>';
		const letters = [...'ATGTCT'].map((l, i) => `<rect x="${276 + i * 40}" y="288" width="35" height="46" rx="5" fill="${i === 3 ? 'var(--variant)' : 'var(--paper)'}"/>` +
			`<text x="${293.5 + i * 40}" y="319" text-anchor="middle" font-size="22" font-weight="700"${i === 3 ? ' style="fill:var(--on-variant)"' : ''}>${l}</text>`).join('');
		const lens = '<circle cx="413.5" cy="311" r="28.5" fill="none" stroke="var(--ink)" stroke-width="5"/><path d="M435 333L455 354" stroke="var(--ink)" stroke-width="10" stroke-linecap="round"/>';
		const sheet = '<path d="M48 252H112L136 276V370H48Z" fill="var(--paper)" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/><path d="M112 252V276H136" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/>' +
			'<path d="M62 294H122M62 312H122M62 330H122M62 348H98" stroke="var(--blue)" stroke-width="5" stroke-linecap="round"/>';
		return `<svg viewBox="0 0 560 412" role="img" aria-label="${t.alt}">${person(42, 30, 5, 'var(--button)')}${tube}${helix(100, 46, 58, 416, 532)}${letters}${lens}${sheet}` +
			arrow('M162 100H218', 'M206 88L218 100L206 112') + arrow('M334 100H390', 'M378 88L390 100L378 112') + arrow('M474 220V258', 'M462 246L474 258L486 246') + arrow('M254 311H168', 'M180 299L168 311L180 323') +
			name(92, 204, who) + name(280, 204, sample) + name(474, 204, dna) + name(394, 400, analysis) + name(92, 400, result) + `</svg><p>${t.caption}</p>`;
	}

	// from the body to the letters
	const LEVELS = [
		() => person(150, 20, 9, 'var(--button)') + [[228, 150], [246, 178], [212, 196], [262, 214], [232, 232]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="var(--field)"/><circle cx="${x}" cy="${y}" r="4" fill="var(--ink)"/>`).join(''),
		() => '<path d="M70 160C60 60 190 10 300 36S440 150 410 230 260 320 160 290 78 240 70 160Z" fill="var(--rod)"/><circle cx="250" cy="165" r="84" fill="var(--button)"/>' +
			[[205, 125, 20], [245, 110, -15], [290, 130, 30], [210, 175, -30], [255, 165, 10], [300, 180, -20], [235, 215, 35], [280, 218, -5]].map(([x, y, a]) =>
				`<path d="M${x - 9} ${y - 13}q9 13 0 26M${x + 9} ${y - 13}q-9 13 0 26" transform="rotate(${a} ${x} ${y})" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/>`).join(''),
		() => helix(162, 70, 92, 20, 460),
		t => [[145, 'var(--button)', t.mother], [335, 'var(--ink)', t.father]].map(([x, colour, text]) =>
			`<rect x="${x - 22}" y="24" width="44" height="105" rx="22" fill="${colour}"/><rect x="${x - 22}" y="133" width="44" height="140" rx="22" fill="${colour}"/><rect x="${x - 22}" y="190" width="44" height="22" fill="var(--rod)"/>` +
			`<text x="${x}" y="306" text-anchor="middle" font-size="19">${text}</text>`).join('') + `<text x="240" y="207" text-anchor="middle" font-size="17">${t.same}</text>`,
		t => helix(150, 62, 92, 20, 460, [150, 330]) + `<path d="M150 240v12h180v-12" fill="none" stroke="var(--ink)" stroke-width="3"/><text x="240" y="282" text-anchor="middle" font-size="21" font-weight="700">${t.gene}</text>`,
		t => ['ATGCCTGAAC', 'ATGCCTTAAC'].map((line, r) => [...line].map((letter, i) => {
			const variant = r === 1 && i === 6;
			return `<rect x="${14 + i * 46}" y="${60 + r * 120}" width="40" height="52" rx="6" fill="${variant ? 'var(--variant)' : 'var(--paper)'}"/>` +
				`<text x="${34 + i * 46}" y="${95 + r * 120}" text-anchor="middle" font-size="25" font-weight="700"${variant ? ' style="fill:var(--on-variant)"' : ''}>${letter}</text>`;
		}).join('')).join('') + `<text x="14" y="46" font-size="18">${t.usual}</text><text x="14" y="166" font-size="18">${t.changed}</text>`
	];
	const level = z => `<svg class="zoom" viewBox="0 0 480 324" role="img" aria-label="${T.dna.levels[z][0]}">${LEVELS[z](T.dna)}</svg>`;

	// ---------- a family drawn at random ----------
	// a person: the two copies of the gene, 1 for the changed one, 'Y' for a boy's other chromosome in the X-linked mode
	const SEXES = ['M', 'F', 'F', 'M', 'F'], EXAMPLE = { dominant: [[0, 1], [0, 0], [0, 0], [0, 1]], recessive: [[0, 1], [1, 1], [0, 0], [1, 0]], x: [['Y', 0], [0, 1], [0, 0], ['Y', 1]] };
	const changed = copies => copies.filter(c => c === 1).length;
	const counted = (mode, copies) => mode === 'recessive' ? changed(copies) === 2 : changed(copies) > 0;
	function parents(mode) {
		if (mode === 'recessive') return [[0, 1], [1, 0]];
		if (mode === 'x') return [[0, 'Y'], [1, 0]];
		if (mode === 'denovo') return [[0, 0], [0, 0]];
		return S.parent === 'father' && !paper ? [[1, 0], [0, 0]] : [[0, 0], [1, 0]];
	}
	function drawChild(i) {
		const [father, mother] = parents(S.mode), half = () => +(Math.random() < .5);
		if (S.mode === 'denovo') return [i === Math.min(2, S.children - 1) ? 1 : 0, 0];
		return [S.mode === 'x' ? (SEXES[i] === 'M' ? 'Y' : father[0]) : father[half()], mother[half()]];
	}
	// keep: when only the number of children changes, those already drawn stay
	function drawFamily(keep) {
		const old = keep && S.mode !== 'denovo' && S.kids || [];
		S.kids = SEXES.slice(0, S.children).map((sex, i) => old[i] || drawChild(i));
	}
	// what is written under a child, and its symbol: 0 empty, 1 a dot (carrier), 2 full (ill)
	function state(mode, copies, sex) {
		const n = changed(copies), t = T.transmission.states;
		if (mode === 'dominant') return n ? [t.got, 1] : [t.not, 0];
		if (mode === 'denovo') return n ? [t.ill, 2] : ['', 0];
		if (mode === 'recessive') return n === 2 ? [t.ill, 2] : n ? [sex === 'F' ? t.carrierF : t.carrierM, 1] : [t.none, 0];
		return n ? (sex === 'M' ? [t.ill, 2] : [t.carrierF, 1]) : [t.none, 0];
	}
	function symbol(x, y, sex, copies, text, look, narrow) {
		const style = `fill="${look === 2 ? 'var(--variant)' : 'var(--paper)'}" stroke="var(--ink)" stroke-width="3.5"`;
		let out = sex === 'M' ? `<rect x="${x - 24}" y="${y - 24}" width="48" height="48" ${style}/>` : `<circle cx="${x}" cy="${y}" r="26" ${style}/>`;
		if (look === 1) out += `<circle cx="${x}" cy="${y}" r="8" fill="var(--variant)"/>`;
		copies.forEach((c, i) => {
			const at = x - 13 + i * 16;
			out += `<rect x="${at}" y="${y + 34}" width="10" height="${c === 'Y' ? 20 : 38}" rx="5" fill="${c === 'Y' ? 'var(--soft)' : 'var(--blue)'}"/>`;
			if (c === 1) out += `<rect x="${at - 1.5}" y="${y + 46}" width="13" height="9" fill="var(--variant)"/>`;
		});
		const cut = narrow && text.length > 9 ? text.lastIndexOf(' ') : -1;   // five children: a long name on two lines
		const lines = cut < 0 ? text : `${text.slice(0, cut)} <tspan x="${x}" dy="23">${text.slice(cut + 1)}</tspan>`;
		return out + `<text x="${x}" y="${y + 94}" text-anchor="middle" font-size="20" font-weight="${look ? 700 : 400}">${lines}</text>`;
	}
	function pedigree(mode, kids) {
		const [father, mother] = parents(mode), t = T.transmission, n = kids.length, gap = n === 5 ? 112 : 140;
		const at = kids.map((k, i) => 285 + (i - (n - 1) / 2) * gap);
		return `<svg viewBox="0 0 570 ${n === 5 ? 370 : 346}" role="img" aria-label="${t.alt}"><path d="M214 60H346M285 60V188M${at[0]} 188H${at[n - 1]}${at.map(x => `M${x} 188V216`).join('')}" stroke="var(--ink)" stroke-width="3" fill="none"/>` +
			symbol(190, 60, 'M', father, t.father, changed(father) ? 1 : 0) + symbol(372, 60, 'F', mother, t.mother, changed(mother) ? 1 : 0) +
			kids.map((k, i) => { const [text, look] = state(mode, k, SEXES[i]); return symbol(at[i], 242, SEXES[i], k, text, look, n === 5); }).join('') + '</svg>';
	}

	// ---------- screens: [picture, title, text]; without a text, the picture takes the whole width ----------
	const choice = (key, current, list) => `<div class="row">${list.map(([value, text]) => `<button type="button" data-set="${key}" data-value="${value}" class="${value === String(current) ? 'on' : ''}" aria-pressed="${value === String(current)}">${text}</button>`).join('')}</div>`;
	const paragraphs = list => list.map(p => `<p>${p}</p>`).join('');
	const more = (title, html) => `<details${paper ? ' open' : ''}><summary>${title}</summary>${html}</details>`;
	const facts = e => `<dl class="facts"><dt>${T.rare.sees}</dt><dd>${e.sees}</dd><dt>${T.rare.misses}</dt><dd>${e.misses}</dd><dt>${T.rare.incidental}</dt><dd>${e.incidental}</dd></dl>`;

	const SCREENS = {
		start() {
			const t = T.start;
			return [introduction(), T.title, `<p class="lead">${t.lead}</p><div class="situations">${Object.keys(PATHS).map(p => `<button type="button" data-go="${p}">${t.paths[p][0]}<small>${t.paths[p][1]}</small></button>`).join('')}</div>`];
		},
		dna() {
			const t = T.dna, z = paper ? LEVELS.length - 1 : S.zoom;
			const examples = `<div class="pair">${t.examples.map(([a, b, text]) => `<div><b>${a} → <span class="v">${b}</span></b><br>${text}</div>`).join('')}</div><p>${t.end}</p>`;
			if (paper) return [level(z), T.screens.dna, paragraphs(t.levels.slice(1).map(l => `<b>${l[1]}.</b> ${l[2]}`)) + examples];
			return [level(z) + choice('zoom', z, t.levels.map((l, i) => [String(i), l[0]])), t.levels[z][1],
				`<p class="lead">${t.levels[z][2]}</p>` + (z === LEVELS.length - 1 ? examples : `<div class="row"><button type="button" data-set="zoom" data-value="${z + 1}">${t.zoom}</button></div>`)];
		},
		cancer() {
			const t = T.cancer;
			return [crowd() + `<p>${t.caption}</p>`, t.title, `<p class="lead">${t.lead}</p>${paragraphs(t.text)}` + more(t.more, `<ul>${t.signs.map(s => `<li>${s}</li>`).join('')}</ul>`)];
		},
		rare() {
			const t = T.rare, e = t.exams[S.exam], gene = t.genes[S.gene];
			return [choice('exam', S.exam, EXAMS.map(k => [k, t.exams[k].name])) + `<p>${t.caption} ${S.exam === 'target' ? t.spot : t.wide}</p>` + chromosomes(S.exam, S.gene) +
				(S.exam === 'target' ? choice('gene', S.gene, [['FMR1', 'FMR1'], ['CFTR', 'CFTR']]) : `<p class="note">${t.simplified}</p>`), t.title,
			`<p class="lead">${e.lead}</p>` + (S.exam === 'target' ? `<p><b>${gene[0]}.</b> ${gene[1]}</p>` : '') + facts(e) +
				`<div><div class="scale" aria-hidden="true">${EXAMS.map((k, i) => `<i class="${i <= EXAMS.indexOf(S.exam) ? 'on' : ''}"></i>`).join('')}</div><p class="note">${t.scale}</p></div>` + more(t.more, `<p>${t.how}</p>`)];
		},
		transmission() {
			const t = T.transmission, rare = path === 'rare', mode = S.mode;
			if (!S.kids) drawFamily();
			const what = mode === 'recessive' ? 'ill' : 'got', n = S.kids.length, hit = S.kids.filter(k => counted(mode, k)).length;
			const tally = n === 1 ? t.one[what][hit] : t.count[what][hit > 1 ? 1 : 0].replace('{n}', hit).replace('{t}', n);
			return [(rare ? choice('mode', mode, Object.keys(t.modes).map(m => [m, t.modes[m].name])) : '') + pedigree(mode, S.kids) +
				`<div class="row" role="group" aria-label="${t.childrenLabel}"><span>${t.children}</span>${choice('children', S.children, SEXES.map((s, i) => [String(i + 1), String(i + 1)]))}</div>` +
				(mode === 'denovo' ? '' : `<div class="row"><button type="button" class="on" data-do="draw">${t.draw}</button><span id="ctCount" aria-live="polite">${t.inThis} <b>${tally}</b></span></div>`),
			t.modes[mode].title, `<p class="lead">${t.modes[mode].lead}</p>` +
				(mode === 'dominant' ? `<p>${rare ? t.bothRare : t.both}</p>` + choice('parent', S.parent, [['mother', t.fromMother], ['father', t.fromFather]]) : '') +
				(mode === 'denovo' ? '' : `<p>${t.chance}</p>`) + (mode === 'x' ? `<p class="note">${t.fragileX}</p>` : '') + (rare && mode === 'dominant' ? `<p>${t.varies}</p>` : '')];
		},
		test() {
			const known = path === 'family', t = T.test[path];
			return [`<div class="genes${S.read && !paper ? ' run' : ''}">${PANEL.map((g, i) => `<span style="--i:${known ? 0 : i}"${known && g !== 'BRCA2' ? ' class="off"' : ''}>${g}</span>`).join('')}</div>` +
				`<div class="row"><button type="button" data-do="read">${S.read ? T.test.again : T.test.run}</button><span class="note">${t.caption}</span></div>`, t.title,
			`<p class="lead">${t.lead}</p><ol class="steps">${t.steps.map(s => `<li>${s}</li>`).join('')}</ol><p>${t.end}</p>`];
		},
		results() {
			const t = T.results, cards = t[path === 'family' ? 'familyKnown' : path], order = path === 'family' ? ['none', 'found', 'unsure'] : ['found', 'none', 'unsure'];
			const letters = kind => `<div class="letters" aria-hidden="true">${[...'ATGCCT'].map((l, i) => i === 3 && kind !== 'none' ? `<span class="${kind}">${kind === 'found' ? 'T' : '?'}</span>` : `<span>${l}</span>`).join('')}</div>`;
			return [`<div class="cards">${order.map(kind => {
				const [title, meaning, me, family] = cards[kind];
				return `<article>${letters(kind)}<h2>${title}</h2><p>${meaning}</p><p><b>${path === 'rare' ? t.meOrChild : t.me}</b><br>${me}</p><p><b>${t.family}</b><br>${family}</p></article>`;
			}).join('')}</div>`, t.titles[path]];
		},
		choices
	};

	// the questions of the form of the decree of 26 October 2026 (adult, or child); on paper, all of them
	function choices() {
		const t = T.choices, a = S.answers, child = path === 'rare' && S.who === 'child', c = child ? 1 : 0;
		const has = (key, value) => [].concat(a[key] || []).includes(value), box = '\u2610 ', ticked = '\u2611 ';
		const question = (key, title, list, help) => `<div class="question"><h2>${title}</h2>${help ? `<p>${help}</p>` : ''}<div class="row">${list.map(([value, text]) => paper
			? `<span class="box">${has(key, value) ? ticked : box}${text}</span>`
			: `<button type="button" data-answer="${key}" data-value="${value}" class="${has(key, value) ? 'on' : ''}" aria-pressed="${has(key, value)}">${text}</button>`).join('')}</div></div>`;
		const yesNo = [['yes', t.yes], ['no', t.no]], note = list => `<div class="question"><h2>${list[0]}</h2><p>${list.slice(1).join('<br>')}</p></div>`;
		let q = '';
		if (path === 'rare') q += `<div class="question"><h2>${t.who[0]}</h2>${paper ? `<p>${t.who[child ? 2 : 1]}</p>` : choice('who', S.who, [['me', t.who[1]], ['child', t.who[2]]])}</div>`;
		q += question('exam', t.exam[c], [...yesNo, ['think', t.exam[2]]]);
		if (paper || a.exam === 'yes') {
			if (!child) q += question('result', t.result, yesNo);
			q += question('incidental', t.incidental, yesNo, child ? t.incidentalChild : t.incidentalMe + (path === 'family' ? ' ' + t.incidentalFamily : ''));
			if (paper || a.incidental === 'yes') {
				q += question('whom', t.whom, child ? [['child', t.forChild], ['childFamily', t.forChildFamily]] : [['me', t.forMe], ['family', t.forFamily]]);
				if (!child) q += question('which', t.which, [['care', t.care], ['noCare', t.noCare]], t.whichExample);
			}
			if (paper || a.incidental) q += question('tell', t.tell[c], [['me', t.tellMe], ['doctor', t.tellDoctor]], t.tellWhy);
		}
		const notes = note(t.changeMind) + note(t.words) + (child ? note(t.child) : '');
		if (paper) return [`<p>${t.intro}</p><div class="questions">${q}${notes}</div>`, t.title];
		const said = answersInWords(child);
		return [`<p>${t.intro}</p><div class="two"><div class="questions">${q}</div><div class="questions"><div class="recap" aria-live="polite"><h2>${t.recap}</h2>` +
			(said.length ? `<ul>${said.map(s => `<li>${s}</li>`).join('')}</ul>` : `<p>${t.recapEmpty}</p>`) + `<p>${t.recapKept}</p></div>${notes}</div></div>`, t.title];
	}
	function answersInWords(child) {
		const a = S.answers, t = T.choices.said, out = [];
		if (a.exam === 'no') return [t.noExam];
		if (a.exam === 'think') return [t.think];
		if (a.exam !== 'yes') return out;
		out.push(t.exam[child ? 1 : 0]);
		if (!child && a.result) out.push(a.result === 'yes' ? t.result : t.noResult);
		if (a.incidental === 'no') out.push(t.noIncidental);
		if (a.incidental === 'yes') {
			const whom = (a.whom || []).map(w => t[w]).join(t.and), which = child ? [t.childOnly] : (a.which || []).map(w => t[w]);
			out.push(t.incidental + (whom ? ' ' + whom : '') + which.map(w => ', ' + w).join(''));
		}
		if (a.incidental && a.tell) out.push(a.tell === 'me' ? t.tellMe : t.tellDoctor);
		return out;
	}

	// ---------- on paper: every screen of the situation ----------
	function writePaper() {
		if (!path) return;
		paper = true;
		const sheet = (picture, text, more) => `<div class="sheet ${more || ''}"><div>${picture.replace(/<button[\s\S]*?<\/button>/g, '')}</div><div>${text}</div></div>`;
		const pages = PATHS[path].map(name => {
			if (name === 'rare') {
				const t = T.rare;
				return `<section><h1>${t.title}</h1><p>${t.caption} ${t.wide} ${t.simplified}</p>` + EXAMS.map(k => sheet(chromosomes(k, 'FMR1'), `<h2>${t.exams[k].name}</h2><p>${t.exams[k].lead}${k === 'target' ? ' ' + t.spot : ''}</p>${facts(t.exams[k])}` +
					(k === 'target' ? Object.keys(t.genes).map(g => `<p><b>${g}, ${t.genes[g][0]}.</b> ${t.genes[g][1]}</p>`).join('') : ''), 'exam')).join('') + `<p>${t.scale}</p><p>${t.how}</p></section>`;
			}
			if (name === 'transmission') {
				const t = T.transmission, rare = path === 'rare';
				const part = m => `<h2>${t.modes[m].title}</h2><p>${t.modes[m].lead}</p>`;
				if (!rare) return `<section><h1>${T.screens.transmission}</h1>` + sheet(pedigree('dominant', EXAMPLE.dominant), part('dominant') + paragraphs([t.both, t.chance])) + '</section>';
				return `<section><h1>${T.screens.transmission}</h1>` + ['dominant', 'recessive', 'x'].map(m => sheet(pedigree(m, EXAMPLE[m]), `<p class="note">${t.modes[m].name}</p>` + part(m) +
					(m === 'dominant' ? `<p>${t.varies}</p>` : m === 'x' ? `<p>${t.fragileX}</p>` : ''), 'exam')).join('') + part('denovo') + `<p>${t.chance}</p></section>`;
			}
			const [picture, title, text] = SCREENS[name]();
			return `<section><h1>${title}</h1>${text ? sheet(picture, text) : picture}</section>`;
		});
		paper = false;
		$('ctPaper').innerHTML = `<p class="note">${T.title} · ${SITE.replace('https://', '')}<br>${T.draft} ${T.scope}</p>` + pages.join('');
		spaces($('ctPaper'));
		document.body.classList.add('paper');
	}
	function clearPaper() {
		document.body.classList.remove('paper');
		$('ctPaper').textContent = '';
	}

	// ---------- the page ----------
	// French typography: the spaces that must not break a line
	function spaces(element) {
		if (lang !== 'fr') return;
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) walker.currentNode.data = walker.currentNode.data.replace(/ ([?:;!»%])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (\d{3})/g, '$1\u00a0$2');
	}
	const buttonKey = b => ['set', 'answer', 'do', 'value'].map(k => (k === 'value' && b.dataset.do ? '' : b.dataset[k] || '')).join('|');

	function show(top) {
		const active = document.activeElement, focused = active && active.closest && active.closest('#ctStage button') ? buttonKey(active) : null;
		const [picture, title, text] = SCREENS[screen](), start = screen === 'start';
		$('ctPicture').innerHTML = (start ? '' : `<h1${text ? ' class="small"' : ''}>${title}</h1>`) + picture;
		$('ctText').innerHTML = text ? `<h1>${title}</h1>${text}` : '';
		$('ctText').hidden = !text;
		$('ctStage').className = start ? 'start' : text ? '' : 'wide';
		spaces($('ctStage'));
		const list = path ? PATHS[path] : [], i = list.indexOf(screen);
		['ctNav', 'ctSteps', 'ctChange', 'ctPhone', 'ctPrint'].forEach(id => { $(id).hidden = !path; });
		$('ctNav').innerHTML = list.map(s => `<button type="button" data-go="${path}-${s}"${s === screen ? ' aria-current="step"' : ''}>${T.screens[s]}</button>`).join('');
		$('ctPrevious').textContent = i > 0 ? T.bar.previous : T.bar.start;
		$('ctNext').textContent = i === list.length - 1 ? T.bar.restart : T.bar.next + (lang === 'fr' ? '\u00a0: ' : ': ') + T.screens[list[i + 1]];
		if (top) {
			window.scrollTo(0, 0);
			const current = $('ctNav').querySelector('[aria-current]');
			if (current) $('ctNav').scrollLeft = current.offsetLeft - 60;
		} else if (focused) {
			const again = [...document.querySelectorAll('#ctStage button')].find(b => buttonKey(b) === focused);
			if (again) again.focus({ preventScroll: true });
		}
	}

	// the address: #rare-results, or #rare for the first screen of the situation
	function route() {
		const [p, s] = location.hash.slice(1).split('-'), known = Object.prototype.hasOwnProperty.call(PATHS, p) ? p : null;
		if (known !== path) S = first();
		path = known;
		screen = path ? (PATHS[path].includes(s) ? s : PATHS[path][0]) : 'start';
		show(true);
	}
	function go(address) { if (location.hash.slice(1) === address) route(); else location.hash = address; }
	function step(by) {
		if (!path) return;
		const list = PATHS[path], i = list.indexOf(screen) + by;
		go(i < 0 ? 'start' : path + '-' + list[i % list.length]);
	}

	function setLanguage(l) {
		lang = l;
		T = GENETIC_TEST_TEXT[l];
		document.documentElement.lang = l;
		document.title = 'GeneTree - ' + T.title;
		const texts = { ctTitle: T.title, ctChange: T.bar.change, ctPhone: T.bar.phone, ctPrint: T.bar.print, ctLang: T.bar.other, ctDraft: T.draft, ctScope: T.scope, ctSources: T.sources,
			ctPhoneTitle: T.phone.title, ctPhoneText: T.phone.text, ctPhoneClose: T.phone.close };
		Object.keys(texts).forEach(id => { $(id).textContent = texts[id]; });
		$('ctDraft').hidden = !T.draft;
		$('ctLang').lang = l === 'fr' ? 'en' : 'fr';
		$('ctHome').title = T.bar.home;
		$('ctNav').setAttribute('aria-label', T.bar.screens);
		$('ctPhoneCode').alt = T.phone.alt;
		consultText();
	}
	function consultText() {
		const on = document.body.classList.contains('consult');
		$('ctConsult').textContent = on ? T.bar.read : T.bar.consult;
		$('ctConsult').classList.toggle('on', on);
		$('ctConsult').setAttribute('aria-pressed', on);
	}
	// same choice as the other pages (js/home.js): saved language ("fr" | "eng"), else the browser's
	function savedLanguage() {
		let saved = null;
		try { saved = localStorage.getItem('language'); } catch (e) { /* storage blocked */ }
		if (saved === 'fr' || saved === 'eng') return saved === 'fr' ? 'fr' : 'en';
		return (navigator.languages || [navigator.language || '']).some(l => /fr/.test(l)) ? 'fr' : 'en';
	}

	function clicked(e) {
		const b = e.target.closest('button');
		if (!b) return;
		const d = b.dataset;
		if (d.go) return go(d.go);
		if (d.set) {
			const same = String(S[d.set]) === d.value;
			S[d.set] = d.set === 'zoom' || d.set === 'children' ? +d.value : d.value;
			if (d.set === 'children' && !same) drawFamily(true);
			if (d.set === 'mode' || d.set === 'parent') S.kids = null;
			if (d.set === 'who') S.answers = {};
			return show();
		}
		if (d.do === 'draw') { drawFamily(); return show(); }
		if (d.do === 'read') { S.read = false; show(); void $('ctStage').offsetWidth; S.read = true; return show(); }
		if (d.answer) {
			const order = ['me', 'child', 'family', 'childFamily', 'care', 'noCare'];
			if (d.answer === 'whom' || d.answer === 'which') {
				const now = S.answers[d.answer] || [];
				S.answers[d.answer] = (now.includes(d.value) ? now.filter(v => v !== d.value) : [...now, d.value]).sort((x, y) => order.indexOf(x) - order.indexOf(y));
			} else S.answers[d.answer] = d.value;
			show();
		}
	}

	document.addEventListener('DOMContentLoaded', () => {
		setLanguage(savedLanguage());
		document.addEventListener('click', clicked);
		$('ctPrevious').addEventListener('click', () => step(-1));
		$('ctNext').addEventListener('click', () => step(1));
		$('ctChange').addEventListener('click', () => go('start'));
		$('ctPrint').addEventListener('click', () => window.print());
		$('ctLang').addEventListener('click', () => {
			setLanguage(lang === 'fr' ? 'en' : 'fr');
			try { localStorage.setItem('language', lang === 'fr' ? 'fr' : 'eng'); } catch (e) { /* storage blocked: for this page only */ }
			show();
		});
		$('ctConsult').addEventListener('click', () => {
			const on = document.body.classList.toggle('consult');
			consultText();
			const full = on ? document.documentElement.requestFullscreen && document.documentElement.requestFullscreen() : document.fullscreenElement && document.exitFullscreen();
			if (full && full.catch) full.catch(() => { /* full screen refused: the larger text is enough */ });
		});
		$('ctPhone').addEventListener('click', () => {
			$('ctPhoneCode').src = '../data/images/qr/genetic-test-' + path + '.svg';
			$('ctPhoneAddress').href = $('ctPhoneAddress').textContent = SITE + '#' + path;
			$('ctPhoneBox').showModal();
		});
		$('ctPhoneClose').addEventListener('click', () => $('ctPhoneBox').close());
		document.addEventListener('keydown', e => {
			if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || $('ctPhoneBox').open) return;
			if (e.key === 'ArrowRight') step(1);
			if (e.key === 'ArrowLeft') step(-1);
		});
		window.addEventListener('beforeprint', writePaper);
		window.addEventListener('afterprint', clearPaper);
		window.addEventListener('hashchange', route);
		route();
	});
})();
