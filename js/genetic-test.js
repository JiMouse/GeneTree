// docs/genetic-test.html: "Comprendre mon test génétique", information for the patient during or after the consultation.
// Three situations (first person tested for a cancer, variant known in the family, rare disease), five or six screens each.
// The texts are in lang/genetic-test.fr.js and lang/genetic-test.eng.js, and nowhere else: nothing typed or
// received from outside is written in the page. Nothing is kept but the language, shared with
// the other pages, and the choice of the light or dark colours.
(function () {
	'use strict';
	const SITE = 'https://jimouse.github.io/GeneTree/docs/genetic-test.html';   // the address of data/images/qr/*.svg
	const PATHS = {
		onco: ['dna', 'cancer', 'transmission', 'test', 'results', 'choices'],
		rare: ['dna', 'rare', 'transmission', 'results', 'choices'],
		family: ['dna', 'cancer', 'transmission', 'test', 'results', 'choices']
	};
	const EXAMS = ['target', 'array', 'exome', 'genome'];
	const GENES = [...new Set(GENE_PANELS.flatMap(p => p.genes))];   // js/gene-panels.js, each gene once
	const $ = id => document.getElementById(id);

	// ---------- light or dark colours: automatic (the setting of the device), light, dark ----------
	const THEMES = ['auto', 'light', 'dark'], device = window.matchMedia('(prefers-color-scheme: dark)');
	const THEME_ICONS = {
		auto: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3.5A8.5 8.5 0 0 1 12 20.5Z" fill="currentColor"/>',
		light: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2V4.5M12 19.5V22M2 12H4.5M19.5 12H22M4.9 4.9L6.7 6.7M17.3 17.3L19.1 19.1M4.9 19.1L6.7 17.3M17.3 6.7L19.1 4.9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
		dark: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4A7 7 0 0 0 20 14.5Z" fill="currentColor"/>'
	};
	let theme = 'auto';
	try { theme = localStorage.getItem('genetic_test_theme') || 'auto'; } catch (e) { /* storage blocked */ }
	if (!THEMES.includes(theme)) theme = 'auto';
	const applyTheme = () => { document.documentElement.dataset.theme = theme === 'auto' ? (device.matches ? 'dark' : 'light') : theme; };
	applyTheme();   // at once, before the page is drawn
	if (device.addEventListener) device.addEventListener('change', applyTheme); else device.addListener(applyTheme);
	function themeButton() {
		const name = T.bar.themes[theme];
		$('ctTheme').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${THEME_ICONS[theme]}</svg><span>${name}</span>`;
		$('ctTheme').title = T.bar.theme + ' ' + name;
		$('ctTheme').setAttribute('aria-label', T.bar.theme + ' ' + name);
	}
	function nextTheme() {
		theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
		try { if (theme === 'auto') localStorage.removeItem('genetic_test_theme'); else localStorage.setItem('genetic_test_theme', theme); } catch (e) { /* storage blocked: for this page only */ }
		applyTheme();
		themeButton();
	}

	let lang = 'fr', T = null, path = null, screen = 'start', paper = false;
	const first = () => ({ zoom: 0, mode: 'dominant', parent: 'mother', kids: null, children: 4, exam: 'target', gene: 'FMR1', panel: GENE_PANELS[0].id, who: 'me', answers: {} });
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

	// one person, head and shoulders in a round frame: the outline of the human body (bodies), with hair and a T-shirt
	function portrait(x, y) {
		return `<defs><clipPath id="ctFrame"><circle cx="${x}" cy="${y}" r="63"/></clipPath><clipPath id="ctShirt"><path d="M-130 97H-21Q0 124 21 97H130V260H-130Z"/></clipPath></defs>` +
			`<circle cx="${x}" cy="${y}" r="63" fill="var(--paper)"/><g clip-path="url(#ctFrame)"><g transform="translate(${x} ${y - 53}) scale(.66)"><path d="${outline(MAN)}" fill="var(--rod)"/>` +
			`<path d="M-14 84Q0 96 14 84L15 92Q0 103 -15 92Z" fill="var(--ink)" fill-opacity=".16"/><g clip-path="url(#ctShirt)"><path d="${outline(MAN)}" fill="var(--button)"/></g>` +
			`<path d="M-61 172V240M61 172V240" stroke="var(--ink)" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><path d="M-31 50C-39 12 -26 -7 2 -5C30 -5 38 16 30 50C28 41 27 34 22 27C8 31 -7 27 -14 18C-17 28 -27 33 -31 50Z" fill="var(--hair)"/></g></g>` +
			`<circle cx="${x}" cy="${y}" r="63" fill="none" stroke="var(--ink)" stroke-width="4"/>`;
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
		return `<svg viewBox="0 0 560 412" role="img" aria-label="${t.alt}">${portrait(92, 100)}${tube}${helix(100, 46, 58, 416, 532)}${letters}${lens}${sheet}` +
			arrow('M174 100H224', 'M212 88L224 100L212 112') + arrow('M334 100H390', 'M378 88L390 100L378 112') + arrow('M474 220V258', 'M462 246L474 258L486 246') + arrow('M254 311H168', 'M180 299L168 311L180 323') +
			name(92, 204, who) + name(280, 204, sample) + name(474, 204, dna) + name(394, 400, analysis) + name(92, 400, result) + `</svg><p>${t.caption}</p>`;
	}

	// ---------- a man and a woman, down to the thighs, with their main organs ----------
	// half an outline, from the top of the head (0, y) to the crotch: curves [x1, y1, x2, y2, x, y]; the other half is its mirror
	const MAN = [10, [20, 10, 29, 26, 28, 46], [27, 60, 21, 70, 15, 77], [15, 87, 15, 93, 19, 98], [36, 107, 66, 104, 79, 122], [91, 142, 89, 180, 95, 215], [99, 250, 104, 300, 106, 402],
		[99, 402, 92, 402, 85, 402], [83, 320, 79, 260, 73, 225], [69, 200, 63, 187, 61, 170], [61, 200, 53, 225, 52, 255], [52, 280, 59, 300, 60, 330], [61, 352, 60, 378, 58, 402], [41, 402, 24, 402, 7, 402], [7, 392, 5, 382, 0, 376]];
	const WOMAN = [12, [19, 12, 26, 27, 25, 46], [24, 60, 18, 69, 12, 76], [12, 86, 12, 92, 15, 98], [29, 107, 54, 105, 65, 122], [76, 142, 75, 180, 81, 215], [86, 250, 94, 300, 97, 402],
		[91, 402, 85, 402, 78, 402], [76, 320, 69, 262, 63, 225], [59, 203, 55, 190, 53, 172], [55, 198, 43, 214, 42, 240], [42, 268, 63, 286, 66, 326], [67, 352, 64, 378, 62, 402], [43, 402, 24, 402, 5, 402], [5, 392, 4, 384, 0, 378]];
	const MAN_HAIR = 'M-29 41C-36 1 36 1 29 41C28 31 25 24 19 20C8 15 -8 15 -19 20C-25 24 -28 31 -29 41Z';
	function outline([top, ...curves]) {
		const ends = [[0, top], ...curves.map(c => c.slice(4))];
		return `M0 ${top}` + curves.map(c => 'C' + c.join(' ')).join('') +
			curves.map((c, i) => `C${-c[2]} ${c[3]} ${-c[0]} ${c[1]} ${-ends[i][0]} ${ends[i][1]}`).reverse().join('') + 'Z';
	}
	const ORGANS = { brain: '#c77fb0', lungs: '#e7a3b4', heart: '#a81f3d', vessel: '#5b7fc4', liver: '#8b4a3a', stomach: '#dfa53a', pancreas: '#f0d27a', kidneys: '#7d3f78', bowel: '#d99a7c', small: '#f1c7a8', bladder: '#e8d15c', breasts: '#f3c9da', womb: '#b06bc0', ovaries: '#7b3fa0', prostate: '#2f9c8c' };

	function organs(woman) {
		const o = ORGANS, line = 'stroke="#1b2b3c" stroke-opacity=".45" stroke-width="1.3" stroke-linejoin="round"', fold = 'fill="none" stroke="#1b2b3c" stroke-opacity=".35" stroke-width="1.3" stroke-linecap="round"';
		const both = d => d + `<g transform="scale(-1 1)">${d}</g>`;
		const brain = `<path d="M0 17C6 13 14 14 17 19C23 21 25 28 23 33C25 40 20 46 14 46C10 50 4 50 0 47C-4 50 -10 50 -14 46C-20 46 -25 40 -23 33C-25 28 -23 21 -17 19C-14 14 -6 13 0 17Z" fill="${o.brain}" ${line}/>` +
			`<path d="M0 17V47M5 21Q11 21 10 26T17 29M6 33Q12 31 14 36T8 42M-5 21Q-11 21 -10 26T-17 29M-6 33Q-12 31 -14 36T-8 42" ${fold}/>`;
		const airway = '<path d="M0 84V128M0 126L-14 142M0 126L14 142" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M0 84V128M0 126L-14 142M0 126L14 142" fill="none" stroke="#7fa6c9" stroke-width="7" stroke-linecap="butt" stroke-dasharray="2 4"/>';
		const lungs = both(`<path d="M9 134C14 116 30 113 38 130C46 148 49 178 47 203C38 208 24 206 12 199C8 180 7 154 9 134Z" fill="${o.lungs}" ${line}/><path d="M14 142Q26 146 30 160M22 147Q32 150 38 162M16 160Q28 168 32 184" ${fold}/>`);
		const heart = `<path d="M3 164V152C3 143 15 143 15 153" fill="none" stroke="${o.heart}" stroke-width="6" stroke-linecap="round"/><path d="M-5 166V150" stroke="${o.vessel}" stroke-width="6" stroke-linecap="round"/>` +
			`<path d="M-9 168C-7 160 2 160 6 164C13 159 24 163 25 174C26 187 17 199 10 204C-2 198 -13 184 -9 168Z" fill="${o.heart}" ${line}/><path d="M6 164Q9 176 5 186M9 180Q15 184 14 192" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linecap="round"/>`;
		const kidneys = both(`<path d="M37 245C48 242 50 270 39 272C31 273 29 265 33 261C35 259 35 257 33 255C29 251 30 246 37 245Z" fill="${o.kidneys}" ${line}/>`);
		const liver = `<path d="M-46 214C-34 205 0 205 21 213C18 224 2 227 -10 236C-22 246 -42 250 -46 238C-48 229 -48 220 -46 214Z" fill="${o.liver}" ${line}/><path d="M-6 208Q-9 220 -12 235" ${fold}/>`;
		const stomach = `<path d="M10 206C11 212 14 214 20 211C31 206 44 212 44 226C44 241 30 252 16 251C8 251 1 247 -1 242C5 238 15 238 17 229C18 222 7 218 6 206Z" fill="${o.stomach}" ${line}/><path d="M25 218Q35 224 29 238M32 216Q41 225 35 238" ${fold}/>`;
		const pancreas = `<path d="M-16 254C-4 246 14 258 33 249C37 256 20 265 5 263C-7 264 -17 262 -16 254Z" fill="${o.pancreas}" ${line}/>`;
		const tube = (d, colour, width) => `<path d="${d}" fill="none" stroke="#1b2b3c" stroke-opacity=".45" stroke-width="${width + 2.4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
		const colon = 'M-33 322V285Q-33 276 -24 277Q0 285 24 277Q34 275 34 286V314Q34 326 22 327Q9 327 8 338';
		const bowel = tube('M-15 296H14Q21 296 21 302T14 308H-14Q-21 308 -21 314T-14 320H8', o.small, 8) + tube(colon, o.bowel, 11) + `<path d="${colon}" fill="none" stroke="#1b2b3c" stroke-opacity=".28" stroke-width="11" stroke-dasharray="1.3 7"/>`;
		const breasts = both(`<path d="M13 172C16 158 40 156 45 172C47 187 36 195 27 194C18 193 12 184 13 172Z" fill="${o.breasts}" fill-opacity=".72" ${line}/><path d="M28 177L20 168M28 177L28 164M28 177L36 168M28 177L18 178M28 177L39 178" ${fold}/><circle cx="28" cy="178" r="3.2" fill="#c9819f"/>`);
		const female = `<path d="M0 337C-8 331 -20 330 -26 337M0 337C8 331 20 330 26 337" fill="none" stroke="${o.womb}" stroke-width="4" stroke-linecap="round"/><path d="M-10 336C-9 330 9 330 10 336C10 345 5 349 4 357H-4C-5 349 -10 345 -10 336Z" fill="${o.womb}" ${line}/>` +
			both(`<ellipse cx="28" cy="341" rx="6.5" ry="5" fill="${o.ovaries}" ${line}/>`) + `<path d="M-9 366C-9 358 9 358 9 366C9 373 -9 373 -9 366Z" fill="${o.bladder}" ${line}/>`;
		const male = `<path d="M-13 350C-13 339 13 339 13 350C13 359 5 361 0 361C-5 361 -13 359 -13 350Z" fill="${o.bladder}" ${line}/><ellipse cx="0" cy="366" rx="8" ry="5.5" fill="${o.prostate}" ${line}/>`;
		return brain + `<g${woman ? ' transform="scale(.9 1)"' : ''}>${airway}${kidneys}${lungs}${heart}${pancreas}${liver}${stomach}${bowel}${woman ? female + breasts : male}</g>`;
	}

	// names: brain, lungs, breasts, heart, liver, stomach, kidneys, bowel, ovaries, prostate; each one points at the man (x, y), the woman, or both
	function bodies(names) {
		const man = 118, woman = 452, middle = 285;
		const POINTS = [[[20, 33], [-20, 33]], [[43, 160], [-39, 142]], [null, [-32, 172]], [[18, 178], null], [null, [-36, 222]], [[38, 226], null], [[42, 262], null], [[34, 300], [-30, 300]], [null, [-28, 341]], [[7, 366], null]];
		const labels = names.map((name, i) => {
			const y = 38 + i * 37, [m, w] = POINTS[i], half = name.length * 5.4 + 9;
			const pointer = (from, x, to) => `<path d="M${from} ${y - 6}L${x} ${to}" stroke="var(--ink)" stroke-width="1.3" stroke-opacity=".7"/><circle cx="${x}" cy="${to}" r="3.4" fill="var(--ink)" stroke="var(--paper)" stroke-width="1.4"/>`;
			return (m ? pointer(middle - half, man + m[0], m[1]) : '') + (w ? pointer(middle + half, woman + w[0], w[1]) : '') + `<text x="${middle}" y="${y}" text-anchor="middle" font-size="19">${name}</text>`;
		}).join('');
		const hair = { man: MAN_HAIR, woman: 'M0 1C27 1 36 20 35 45C35 64 42 80 36 98C26 104 16 98 12 88H-12C-16 98 -26 104 -36 98C-42 80 -35 64 -35 45C-36 20 -27 1 0 1Z' };
		const figure = (x, curves, isWoman) => `<g transform="translate(${x} 0)">${isWoman ? `<path d="${hair.woman}" fill="var(--button)"/>` : ''}<path d="${outline(curves)}" fill="url(#ctBody)"/>${isWoman ? '' : `<path d="${hair.man}" fill="var(--button)"/>`}${organs(isWoman)}</g>`;
		return '<defs><linearGradient id="ctBody" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="402"><stop offset=".86" stop-color="var(--rod)"/><stop offset="1" stop-color="var(--rod)" stop-opacity="0"/></linearGradient></defs>' +
			figure(man, MAN, false) + figure(woman, WOMAN, true) + labels;
	}

	// a chromosome whose end comes undone like a ball of wool: loops, looser and looser, then the double helix, larger and larger
	function unwinding(t) {
		const curve = ([ax, ay, bx, by, cx, cy, dx, dy]) => u => {
			const v = 1 - u, p = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
			const x = p[0] * ax + p[1] * bx + p[2] * cx + p[3] * dx, y = p[0] * ay + p[1] * by + p[2] * cy + p[3] * dy;
			const tx = v * v * (bx - ax) + 2 * v * u * (cx - bx) + u * u * (dx - cx), ty = v * v * (by - ay) + 2 * v * u * (cy - by) + u * u * (dy - cy), n = Math.hypot(tx, ty);
			return [x, y, tx / n, ty / n];
		};
		const line = points => 'M' + points.map(p => p.map(c => c.toFixed(1)).join(' ')).join('L');
		// the thread, wound around a line that leaves the lower end of the chromosome
		const loops = [], wool = curve([62, 218, 62, 306, 142, 326, 204, 256]);
		for (let i = 0; i <= 420; i++) {
			const u = i / 420, [x, y, tx, ty] = wool(u), r = 27 * Math.min(1, .45 + 9 * u) * Math.pow(1 - u, .75), turn = 2 * Math.PI * 9.5 * (1 - Math.pow(1 - u, 1.5));
			loops.push([x - ty * r * Math.cos(turn) + tx * r * .45 * (1 - u) * Math.sin(turn), y + tx * r * Math.cos(turn) + ty * r * .45 * (1 - u) * Math.sin(turn)]);
		}
		// the double helix: the two strands cross at each half turn
		const a = [], b = [], steps = [], axis = curve([204, 256, 256, 198, 320, 212, 432, 96]);
		let phase = 0, last = null, since = 0;
		for (let i = 0; i <= 400; i++) {
			const u = i / 400, [x, y, tx, ty] = axis(u), size = 5 + 43 * Math.pow(u, .8), length = last ? Math.hypot(x - last[0], y - last[1]) : 0;
			phase += length * Math.PI / (12 + 58 * u); since += length; last = [x, y];
			const s = size * Math.sin(phase);
			a.push([x - ty * s, y + tx * s]); b.push([x + ty * s, y - tx * s]);
			if (since > 4 + 8 * u && Math.abs(s) > 6) { since = 0; steps.push(`<path d="${line([a[i], b[i]])}" stroke="var(--rod)" stroke-width="${(1.5 + 4 * u).toFixed(1)}"/>`); }
		}
		// strands thinner at the beginning: drawn in pieces
		const strand = (points, colour) => [0, 80, 160, 240, 320].map((from, i) => `<path d="${line(points.slice(from, from + 81))}" fill="none" stroke="${colour}" stroke-width="${3 + i}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
		const arm = (y, h) => `<rect x="34" y="${y}" width="56" height="${h}" rx="26" fill="var(--button)"/>` +
			Array.from({ length: Math.floor((h - 22) / 11) }, (x, i) => `<path d="M39 ${y + 14 + i * 11}q23 11 46 0" fill="none" stroke="var(--field)" stroke-opacity=".45" stroke-width="2.4" stroke-linecap="round"/>`).join('');
		return `<path d="${line(loops)}" fill="none" stroke="var(--button)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>${arm(12, 84)}${arm(100, 136)}` +
			steps.join('') + strand(a, 'var(--ink)') + strand(b, 'var(--blue)') +
			`<text x="104" y="40" font-size="20">${t.wound}</text><text x="352" y="288" text-anchor="middle" font-size="20">${t.unwound}</text>`;
	}

	// from the body to the letters
	const LEVELS = [
		t => bodies(t.organs),
		() => '<path d="M70 160C60 60 190 10 300 36S440 150 410 230 260 320 160 290 78 240 70 160Z" fill="var(--rod)"/><circle cx="250" cy="165" r="84" fill="var(--button)"/>' +
			[[205, 125, 20], [245, 110, -15], [290, 130, 30], [210, 175, -30], [255, 165, 10], [300, 180, -20], [235, 215, 35], [280, 218, -5]].map(([x, y, a]) =>
				`<path d="M${x - 9} ${y - 13}q9 13 0 26M${x + 9} ${y - 13}q-9 13 0 26" transform="rotate(${a} ${x} ${y})" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none"/>`).join(''),
		t => unwinding(t),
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
	const level = z => `<svg class="zoom" viewBox="${z ? '0 0 480 324' : '0 0 570 402'}" role="img" aria-label="${T.dna.levels[z][0]}">${LEVELS[z](T.dna)}</svg>`;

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
			return [introduction(), T.title, `<p class="lead">${t.lead}</p><div class="situations">${Object.keys(PATHS).map(p => `<button type="button" data-go="${p}">${t.paths[p]}</button>`).join('')}</div>`];
		},
		dna() {
			const t = T.dna, z = paper ? LEVELS.length - 1 : S.zoom;
			const examples = `<p>${t.meaning}</p><div class="pair">${t.examples.map(([a, b, text]) => `<div><b>${a} → <span class="v">${b}</span></b><br>${text}</div>`).join('')}</div>`;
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
			// the genes of the indication in colour, the others pale; in a family, the only gene looked at
			const known = path === 'family', t = T.test[path], panel = GENE_PANELS.find(p => p.id === S.panel), genes = known ? ['BRCA2'] : panel.genes;
			return [`<div class="genes" role="img" aria-label="${genes.join(', ')}">${GENES.map(g => `<span class="${genes.includes(g) ? 'on' : 'off'}">${g}</span>`).join('')}</div>` +
				(known || paper ? '' : `<div class="row" role="group" aria-label="${T.test.indication}"><span>${T.test.indication}</span>${choice('panel', S.panel, GENE_PANELS.map(p => [p.id, p.name[lang]]))}</div>`) +
				(known ? '' : `<p aria-live="polite">${panel.name[lang]}${lang === 'fr' ? ' : ' : ': '}<b>${T.test.count.replace('{n}', genes.length)}</b></p>`) + `<p class="note">${t.caption}</p>`, t.title,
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
	let shown = null;   // the address on screen
	function route() {
		shown = location.hash;
		const [p, s] = location.hash.slice(1).split('-'), known = Object.prototype.hasOwnProperty.call(PATHS, p) ? p : null;
		if (known !== path) S = first();
		path = known;
		screen = path ? (PATHS[path].includes(s) ? s : PATHS[path][0]) : 'start';
		show(true);
	}
	// drawn at once, without waiting for the browser's "hashchange": the next key pressed starts from the right screen
	function go(address) { location.hash = address; route(); }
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
		themeButton();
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
		$('ctTheme').addEventListener('click', nextTheme);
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
		window.addEventListener('hashchange', () => { if (location.hash !== shown) route(); });
		route();
	});
})();
