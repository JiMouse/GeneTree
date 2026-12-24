// Fetal biometry (biometrie.html, tab "Prénatal"): the WHO fetal growth charts and the calculations.
//
// Reference: Kiserud T, Piaggio G, Carroli G, et al. The World Health Organization Fetal Growth Charts. PLoS Med
// 2017;14(1):e1002220, https://doi.org/10.1371/journal.pmed.1002220 (CC BY 4.0), tables 6 to 11, 14 and 15. Recommended
// in France before birth by the CNGOF and the SFN (2022, https://doi.org/10.1016/j.gofs.2022.06.008).
//
// These charts are percentiles (quantile regression), with no mean nor SD: no SD score is given here, and beyond the
// last percentile of a table the answer is "below" or "above" it, never a number made up.
//
//   GTPrenatal.CHARTS.bpd|hc|ac|fl|hl|efw|efwM|efwF  {p: percentiles, rows: one per week from 14 to 40} (mm, g)
//   GTPrenatal.gestation(weeks, days)     weeks as a decimal, or null
//   GTPrenatal.quantiles(chart, ga)       the values of the chart at that term, between two weeks too
//   GTPrenatal.percentile(chart, ga, v)   {p} | {below: 2.5} | {above: 97.5} | null (outside 14-40 weeks)
//   GTPrenatal.efw(hc, ac, fl)            estimated weight in g (Hadlock 3, the formula of the WHO charts), from mm
//   GTPrenatal.compute(form)              every result of the tab, from its fields (strings)
//   GTPrenatal.clinicalText(form, results, lang)   the paragraph of the letter ('fr' | 'en')
//
// Runs in the page (window.GTPrenatal) and in Node (module.exports), for tests/tool-page/biometry_prenatal.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.GTPrenatal = factory();
})(this, function () {
	'use strict';

	var FIRST = 14, LAST = 40;		// weeks since the last period: 14 weeks 0 day, 40 weeks 0 day
	var P9 = [2.5, 5, 10, 25, 50, 75, 90, 95, 97.5], P7 = [5, 10, 25, 50, 75, 90, 95];
	var CHARTS = {
		bpd: {p: P9, rows: [		// Table 6, outer-inner
			[23, 24, 24, 26, 27, 28, 29, 30, 31], [26, 27, 27, 29, 30, 31, 32, 33, 34],
			[29, 30, 30, 32, 33, 35, 36, 37, 38], [32, 33, 33, 35, 36, 38, 39, 40, 41],
			[35, 36, 37, 38, 40, 41, 43, 44, 45], [38, 39, 40, 42, 43, 45, 46, 47, 48],
			[41, 42, 43, 45, 47, 48, 50, 51, 52], [44, 45, 46, 48, 50, 52, 53, 54, 55],
			[47, 48, 50, 51, 53, 55, 57, 58, 59], [50, 52, 53, 55, 57, 59, 60, 61, 62],
			[53, 55, 56, 58, 60, 62, 64, 65, 66], [56, 58, 59, 61, 63, 65, 67, 68, 69],
			[59, 60, 62, 64, 66, 68, 70, 71, 72], [62, 63, 65, 67, 69, 71, 73, 74, 75],
			[64, 66, 67, 69, 72, 74, 76, 77, 78], [67, 68, 70, 72, 74, 76, 78, 80, 81],
			[69, 71, 72, 74, 77, 79, 81, 82, 83], [71, 73, 74, 76, 79, 81, 83, 85, 86],
			[73, 75, 76, 79, 81, 83, 86, 87, 88], [75, 77, 78, 81, 83, 86, 88, 89, 90],
			[77, 79, 80, 83, 85, 88, 90, 91, 92], [79, 80, 82, 84, 87, 89, 92, 93, 94],
			[80, 82, 84, 86, 89, 91, 93, 95, 96], [82, 84, 85, 88, 90, 93, 95, 96, 97],
			[84, 85, 87, 90, 92, 95, 97, 98, 99], [85, 87, 89, 92, 94, 96, 99, 100, 101],
			[87, 88, 90, 93, 96, 98, 100, 101, 102]
		]},
		hc: {p: P9, rows: [		// Table 7
			[86, 88, 91, 95, 100, 104, 107, 110, 112], [97, 99, 102, 106, 111, 115, 119, 122, 124],
			[108, 111, 114, 118, 123, 128, 132, 134, 137], [120, 123, 126, 130, 135, 140, 144, 147, 149],
			[132, 135, 138, 143, 148, 153, 157, 160, 162], [145, 147, 150, 155, 161, 166, 170, 173, 175],
			[157, 159, 163, 168, 173, 179, 183, 186, 188], [169, 172, 175, 180, 186, 191, 196, 199, 201],
			[181, 184, 187, 193, 198, 204, 209, 212, 214], [193, 196, 199, 205, 210, 216, 221, 224, 227],
			[204, 207, 211, 216, 222, 228, 233, 236, 239], [215, 218, 222, 227, 233, 239, 245, 248, 251],
			[225, 228, 232, 238, 244, 250, 256, 259, 262], [234, 238, 242, 248, 254, 261, 267, 270, 273],
			[243, 247, 251, 257, 264, 270, 277, 280, 283], [251, 256, 260, 266, 273, 280, 286, 290, 293],
			[259, 264, 268, 274, 281, 288, 295, 299, 302], [266, 271, 275, 282, 289, 296, 303, 307, 311],
			[273, 278, 282, 289, 296, 304, 311, 315, 318], [279, 284, 289, 295, 303, 311, 318, 322, 326],
			[285, 290, 295, 302, 309, 317, 324, 328, 332], [291, 296, 300, 307, 315, 323, 330, 335, 338],
			[296, 301, 306, 313, 321, 329, 336, 340, 344], [302, 306, 311, 318, 326, 334, 341, 345, 349],
			[307, 311, 315, 324, 332, 339, 347, 350, 354], [313, 316, 320, 329, 337, 344, 352, 355, 359],
			[319, 321, 325, 334, 342, 350, 357, 360, 363]
		]},
		ac: {p: P9, rows: [		// Table 8
			[69, 71, 73, 77, 81, 86, 89, 92, 95], [79, 81, 83, 87, 92, 96, 100, 103, 106],
			[89, 91, 93, 98, 103, 108, 112, 115, 118], [99, 102, 104, 109, 114, 119, 124, 127, 130],
			[110, 113, 116, 121, 126, 131, 136, 139, 142], [121, 124, 127, 132, 138, 143, 148, 152, 155],
			[132, 136, 139, 144, 150, 155, 161, 164, 167], [143, 147, 150, 156, 162, 168, 173, 177, 180],
			[154, 159, 162, 167, 173, 180, 186, 189, 193], [165, 170, 173, 179, 185, 192, 198, 202, 205],
			[176, 181, 184, 190, 197, 203, 210, 214, 217], [186, 191, 195, 201, 208, 215, 222, 226, 229],
			[196, 201, 205, 212, 219, 226, 233, 238, 241], [206, 211, 215, 222, 230, 237, 245, 249, 253],
			[215, 220, 225, 232, 240, 248, 256, 260, 264], [224, 229, 234, 242, 250, 258, 266, 271, 276],
			[233, 238, 243, 251, 260, 269, 277, 282, 287], [241, 246, 252, 260, 269, 279, 287, 292, 298],
			[249, 254, 260, 269, 279, 288, 298, 303, 308], [257, 262, 269, 278, 288, 298, 308, 313, 319],
			[265, 270, 277, 287, 298, 308, 318, 324, 330], [273, 279, 286, 297, 307, 318, 329, 335, 342],
			[282, 287, 294, 306, 317, 329, 340, 346, 353], [290, 296, 304, 316, 328, 340, 352, 358, 365],
			[299, 306, 313, 326, 338, 351, 364, 371, 378], [309, 316, 324, 337, 350, 363, 377, 384, 392],
			[319, 327, 335, 349, 363, 377, 391, 399, 406]
		]},
		fl: {p: P9, rows: [		// Table 9
			[10, 10, 11, 12, 13, 14, 15, 16, 17], [12, 13, 14, 15, 16, 17, 18, 19, 20],
			[15, 16, 17, 18, 19, 20, 22, 22, 23], [19, 19, 20, 21, 22, 24, 25, 26, 26],
			[22, 22, 23, 24, 26, 27, 28, 29, 30], [25, 26, 26, 28, 29, 30, 31, 32, 33],
			[28, 29, 30, 31, 32, 33, 35, 35, 36], [31, 32, 33, 34, 35, 36, 38, 38, 39],
			[34, 35, 35, 37, 38, 39, 40, 41, 42], [36, 37, 38, 39, 41, 42, 43, 44, 45],
			[39, 40, 41, 42, 43, 45, 46, 47, 47], [41, 42, 43, 44, 46, 47, 48, 49, 50],
			[43, 44, 45, 46, 48, 49, 51, 51, 52], [46, 46, 47, 49, 50, 52, 53, 54, 55],
			[48, 48, 49, 51, 52, 54, 55, 56, 57], [50, 50, 51, 53, 54, 56, 57, 58, 59],
			[51, 52, 53, 55, 56, 58, 60, 60, 61], [53, 54, 55, 57, 59, 60, 62, 63, 64],
			[55, 56, 57, 59, 61, 62, 64, 65, 66], [57, 58, 60, 61, 63, 65, 66, 67, 68],
			[59, 60, 61, 63, 65, 67, 68, 69, 70], [61, 62, 63, 65, 67, 69, 70, 71, 73],
			[63, 64, 65, 67, 69, 70, 72, 73, 75], [65, 66, 67, 68, 70, 72, 74, 75, 76],
			[66, 67, 68, 70, 72, 74, 75, 77, 78], [67, 68, 69, 70, 73, 75, 76, 78, 79],
			[68, 68, 69, 70, 73, 75, 77, 78, 79]
		]},
		hl: {p: P9, rows: [		// Table 10
			[10, 11, 11, 12, 14, 15, 16, 16, 17], [13, 13, 14, 15, 16, 18, 19, 19, 20],
			[16, 16, 17, 18, 19, 21, 22, 22, 23], [19, 19, 20, 21, 23, 24, 25, 25, 26],
			[22, 22, 23, 24, 26, 27, 28, 28, 29], [25, 25, 26, 27, 28, 30, 31, 31, 32],
			[27, 28, 29, 30, 31, 32, 33, 34, 35], [30, 31, 31, 33, 34, 35, 36, 37, 38],
			[32, 33, 34, 35, 36, 37, 39, 39, 40], [34, 35, 36, 37, 38, 40, 41, 42, 42],
			[36, 37, 38, 39, 41, 42, 43, 44, 45], [38, 39, 40, 41, 42, 44, 45, 46, 47],
			[40, 41, 42, 43, 44, 46, 47, 48, 49], [42, 43, 43, 45, 46, 47, 49, 50, 51],
			[43, 44, 45, 46, 48, 49, 51, 52, 52], [45, 46, 47, 48, 49, 51, 52, 53, 54],
			[46, 47, 48, 50, 51, 53, 54, 55, 56], [48, 49, 50, 51, 53, 54, 56, 57, 58],
			[49, 50, 51, 53, 54, 56, 57, 59, 59], [51, 52, 53, 54, 56, 58, 59, 60, 61],
			[53, 53, 54, 56, 58, 59, 61, 62, 63], [54, 55, 56, 57, 59, 61, 62, 63, 64],
			[55, 56, 57, 59, 61, 62, 64, 65, 66], [56, 57, 58, 60, 62, 64, 65, 66, 67],
			[57, 58, 59, 61, 63, 65, 66, 67, 68], [58, 59, 60, 62, 64, 65, 67, 68, 69],
			[57, 58, 60, 62, 64, 66, 68, 69, 69]
		]},
		efw: {p: P9, rows: [		// Table 11, either sex
			[70, 73, 78, 83, 90, 98, 104, 109, 113], [89, 93, 99, 106, 114, 124, 132, 138, 144],
			[113, 117, 124, 133, 144, 155, 166, 174, 181], [141, 146, 155, 166, 179, 193, 207, 217, 225],
			[174, 181, 192, 206, 222, 239, 255, 268, 278], [214, 223, 235, 252, 272, 292, 313, 328, 340],
			[260, 271, 286, 307, 330, 355, 380, 399, 413], [314, 327, 345, 370, 398, 428, 458, 481, 497],
			[375, 392, 412, 443, 476, 512, 548, 575, 595], [445, 465, 489, 525, 565, 608, 650, 682, 705],
			[523, 548, 576, 618, 665, 715, 765, 803, 830], [611, 641, 673, 723, 778, 836, 894, 938, 970],
			[707, 743, 780, 838, 902, 971, 1038, 1087, 1125], [813, 855, 898, 964, 1039, 1118, 1196, 1251, 1295],
			[929, 977, 1026, 1102, 1189, 1279, 1368, 1429, 1481], [1053, 1108, 1165, 1251, 1350, 1453, 1554, 1622, 1682],
			[1185, 1247, 1313, 1410, 1523, 1640, 1753, 1828, 1897],
			[1326, 1394, 1470, 1579, 1707, 1838, 1964, 2046, 2126],
			[1473, 1548, 1635, 1757, 1901, 2047, 2187, 2276, 2367],
			[1626, 1708, 1807, 1942, 2103, 2266, 2419, 2516, 2619],
			[1785, 1872, 1985, 2134, 2312, 2492, 2659, 2764, 2880],
			[1948, 2038, 2167, 2330, 2527, 2723, 2904, 3018, 3148],
			[2113, 2205, 2352, 2531, 2745, 2959, 3153, 3277, 3422],
			[2280, 2372, 2537, 2733, 2966, 3195, 3403, 3538, 3697],
			[2446, 2536, 2723, 2935, 3186, 3432, 3652, 3799, 3973],
			[2612, 2696, 2905, 3135, 3403, 3664, 3897, 4058, 4247],
			[2775, 2849, 3084, 3333, 3617, 3892, 4135, 4312, 4515]
		]},
		efwM: {p: P7, rows: [		// Table 15, boys
			[75, 79, 84, 92, 99, 105, 109], [96, 100, 107, 116, 126, 134, 139], [121, 127, 136, 146, 158, 169, 175],
			[152, 158, 170, 183, 197, 210, 219], [188, 196, 210, 226, 243, 260, 271], [232, 241, 258, 277, 298, 320, 333],
			[282, 293, 314, 337, 362, 389, 405], [341, 354, 380, 407, 436, 469, 489], [408, 424, 454, 487, 522, 561, 586],
			[484, 503, 539, 578, 619, 666, 695], [570, 592, 635, 681, 730, 785, 818], [666, 692, 742, 795, 853, 917, 956],
			[772, 803, 860, 923, 990, 1063, 1109], [888, 924, 989, 1063, 1141, 1224, 1276],
			[1014, 1055, 1129, 1215, 1305, 1399, 1458], [1149, 1197, 1281, 1379, 1482, 1587, 1654],
			[1293, 1349, 1442, 1555, 1672, 1788, 1863], [1445, 1509, 1613, 1741, 1874, 2000, 2085],
			[1605, 1677, 1793, 1937, 2085, 2224, 2319], [1770, 1852, 1980, 2140, 2306, 2456, 2562],
			[1941, 2032, 2174, 2350, 2534, 2694, 2814], [2114, 2217, 2372, 2565, 2767, 2938, 3072],
			[2290, 2404, 2574, 2783, 3002, 3185, 3334], [2466, 2591, 2777, 3001, 3238, 3432, 3598],
			[2641, 2778, 2981, 3218, 3472, 3676, 3863], [2813, 2962, 3183, 3432, 3701, 3916, 4125],
			[2981, 3142, 3382, 3639, 3923, 4149, 4383]
		]},
		efwF: {p: P7, rows: [		// Table 14, girls
			[73, 77, 82, 89, 96, 102, 107], [92, 97, 104, 113, 121, 129, 135], [116, 122, 131, 141, 152, 162, 170],
			[145, 152, 164, 176, 189, 202, 211], [180, 188, 202, 217, 233, 248, 261], [221, 231, 248, 266, 285, 304, 319],
			[269, 281, 302, 322, 346, 369, 387], [324, 339, 364, 388, 417, 444, 466], [388, 405, 435, 464, 499, 530, 557],
			[461, 481, 516, 551, 592, 629, 660], [542, 567, 608, 649, 697, 740, 776], [634, 663, 710, 758, 815, 865, 907],
			[735, 769, 823, 880, 946, 1003, 1051], [846, 886, 948, 1014, 1090, 1156, 1210],
			[967, 1013, 1083, 1160, 1247, 1323, 1383], [1096, 1150, 1230, 1319, 1418, 1505, 1570],
			[1234, 1296, 1386, 1489, 1601, 1699, 1770], [1379, 1451, 1553, 1670, 1796, 1907, 1984],
			[1530, 1614, 1728, 1861, 2002, 2127, 2209], [1687, 1783, 1911, 2060, 2217, 2358, 2445],
			[1847, 1957, 2101, 2268, 2440, 2598, 2690], [2008, 2135, 2296, 2481, 2669, 2846, 2943],
			[2169, 2314, 2494, 2698, 2902, 3099, 3201], [2329, 2493, 2695, 2917, 3138, 3357, 3462],
			[2484, 2670, 2896, 3136, 3373, 3616, 3725], [2633, 2843, 3096, 3354, 3605, 3875, 3988],
			[2775, 3010, 3294, 3567, 3832, 4131, 4247]
		]}
	};
	var MEASURES = ['bpd', 'hc', 'ac', 'fl', 'hl'];

	// ─── CALCULATIONS ───────────────────────────────────────────────────────────

	function gestation(weeks, days) {
		var w = parseFloat(weeks), d = days === '' || days === undefined || days === null ? 0 : parseFloat(days);
		if (!(w > 0) || w % 1 || !(d >= 0 && d <= 6) || d % 1) return null;
		return w + d / 7;
	}

	function quantiles(chart, ga) {
		var c = CHARTS[chart];
		if (!c || !(ga >= FIRST && ga <= LAST)) return null;
		var i = Math.min(Math.floor(ga) - FIRST, LAST - FIRST - 1), t = ga - FIRST - i;
		return c.rows[i].map(function (v, k) { return v + t * (c.rows[i + 1][k] - v); });
	}

	// normal distribution: the percentile (0-100) of z, and z of a percentile
	function cdf(z) {
		var t = 1 / (1 + 0.2316419 * Math.abs(z));
		var q = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) *
			t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
		return 100 * (z > 0 ? 1 - q : q);
	}
	var Z = {2.5: -1.95996, 5: -1.64485, 10: -1.28155, 25: -0.67449, 50: 0, 75: 0.67449, 90: 1.28155, 95: 1.64485, 97.5: 1.95996};

	// Between two percentiles of the table, along the normal curve. The tables are rounded to the mm: several percentiles
	// may have the same value (the femur at 14 weeks), the middle of them is taken.
	function percentile(chart, ga, value) {
		var q = quantiles(chart, ga), p = q && CHARTS[chart].p, n = q && q.length, EPS = 1e-9;
		if (!q || !(value > 0)) return null;
		if (value < q[0] - EPS) return {below: p[0]};
		if (value > q[n - 1] + EPS) return {above: p[n - 1]};
		var same = p.filter(function (x, i) { return Math.abs(q[i] - value) <= EPS; });
		if (same.length) return {p: cdf((Z[same[0]] + Z[same[same.length - 1]]) / 2)};
		for (var i = 0; i < n - 1; i++)
			if (value < q[i + 1]) return {p: cdf(Z[p[i]] + (value - q[i]) / (q[i + 1] - q[i]) * (Z[p[i + 1]] - Z[p[i]]))};
		return null;
	}

	// Hadlock 1985, formula with HC, AC and FL (cm in the formula, mm here)
	function efw(hc, ac, fl) {
		if (!(hc > 0 && ac > 0 && fl > 0)) return null;
		hc /= 10; ac /= 10; fl /= 10;
		return Math.pow(10, 1.326 - 0.00326 * ac * fl + 0.0107 * hc + 0.0438 * ac + 0.158 * fl);
	}

	function num(v) { var n = parseFloat(v); return n > 0 ? n : null; }

	// a value typed in cm instead of mm (HC 20.1) must not be read as a very small one
	function wrongUnit(chart, ga, value) {
		var q = quantiles(chart, ga);
		return !!q && value !== null && (value < q[0] / 3 || value > q[q.length - 1] * 3);
	}

	// form: {sex: 'M' | 'F' | '', weeks, days, bpd, hc, ac, fl, hl (mm), efw (g, of the report: else calculated)}
	function compute(form) {
		var ga = gestation(form.weeks, form.days), out = {ga: ga, reason: null, measures: {}, efw: null};
		if (ga === null) out.reason = 'term';
		else if (ga < FIRST || ga > LAST) out.reason = 'range';
		var any = false;
		MEASURES.forEach(function (k) {
			var v = num(form[k]), unit = wrongUnit(k, ga, v);
			any = any || unit;
			out.measures[k] = v === null ? null : {value: v, unit: unit, rank: unit ? null : percentile(k, ga, v)};
		});
		var given = num(form.efw), m = out.measures;
		var weight = given || (any ? null : efw(num(form.hc), num(form.ac), num(form.fl)));
		if (weight) {
			var chart = form.sex === 'M' ? 'efwM' : form.sex === 'F' ? 'efwF' : 'efw', bad = wrongUnit(chart, ga, weight);
			out.efw = {value: weight, given: !!given, chart: chart, unit: bad, rank: bad ? null : percentile(chart, ga, weight)};
		}
		out.any = !!out.efw || MEASURES.some(function (k) { return m[k]; });
		return out;
	}

	// ─── TEXTS ──────────────────────────────────────────────────────────────────

	function ordinal(n, lang) {
		if (lang === 'fr') return n + (n === 1 ? 'er' : 'e');
		var t = n % 100;
		return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
	}
	// "12e percentile", "< 2,5e percentile"
	function formatRank(r, lang) {
		if (!r) return '';
		var limit = r.below || r.above;
		if (limit) return (r.below ? '< ' : '> ') + (lang === 'fr' ? String(limit).replace('.', ',') + 'e' : limit % 1 ? limit + 'th' : ordinal(limit, lang)) + ' percentile';
		return ordinal(Math.round(r.p), lang) + ' percentile';
	}
	// 'bad' beyond the table, 'mid' under the 10th or over the 90th percentile
	function level(r) {
		return !r ? '' : r.below || r.above ? 'bad' : Math.round(r.p) < 10 || Math.round(r.p) > 90 ? 'mid' : '';
	}

	var WORDS = {
		fr: {bpd: 'diamètre bipariétal', hc: 'périmètre crânien', ac: 'périmètre abdominal', fl: 'longueur fémorale', hl: 'longueur humérale'},
		en: {bpd: 'biparietal diameter', hc: 'head circumference', ac: 'abdominal circumference', fl: 'femur length', hl: 'humerus length'}
	};
	function clinicalText(form, r, lang) {
		var fr = lang === 'fr', L = fr ? 'fr' : 'en';
		if (!r.any || r.reason) return '';
		var dec = function (v) { return fr ? String(v).replace('.', ',') : String(v); };
		var days = parseFloat(form.days) || 0, w = parseFloat(form.weeks), lines = [];
		var term = fr ? w + ' SA' + (days ? ' + ' + days + (days > 1 ? ' jours' : ' jour') : '') : w + ' weeks' + (days ? ' + ' + days + (days > 1 ? ' days' : ' day') : '');
		var list = MEASURES.filter(function (k) { return r.measures[k] && r.measures[k].rank; }).map(function (k) {
			return WORDS[L][k] + ' ' + dec(r.measures[k].value) + ' mm (' + formatRank(r.measures[k].rank, L) + ')';
		});
		if (list.length) lines.push(fr ? 'À ' + term + ', les biométries fœtales sont : ' + list.join(', ') + '.'
		                               : 'At ' + term + ', fetal biometry is: ' + list.join(', ') + '.');
		if (r.efw && r.efw.rank) {
			var g = Math.round(r.efw.value), rank = formatRank(r.efw.rank, L);
			var which = fr ? {efwM: ', courbe des garçons', efwF: ', courbe des filles', efw: ''}[r.efw.chart]
			               : {efwM: ', chart for boys', efwF: ', chart for girls', efw: ''}[r.efw.chart];
			var how = r.efw.given ? '' : fr ? ' (formule de Hadlock)' : ' (Hadlock formula)';
			lines.push(fr ? (list.length ? "L'estimation" : 'À ' + term + ", l'estimation") + ' du poids fœtal' + how + ' est de ' + g + ' g (' + rank + which + ').'
			              : (list.length ? 'Estimated' : 'At ' + term + ', estimated') + ' fetal weight' + how + ' is ' + g + ' g (' + rank + which + ').');
		}
		if (lines.length) lines.push(fr ? 'Percentiles : courbes de croissance fœtale de l\'OMS (2017).' : 'Percentiles: WHO fetal growth charts (2017).');
		return lines.join('\n');
	}

	return {
		CHARTS: CHARTS, MEASURES: MEASURES, FIRST: FIRST, LAST: LAST, gestation: gestation, quantiles: quantiles,
		percentile: percentile, efw: efw, compute: compute, formatRank: formatRank, level: level, clinicalText: clinicalText
	};
});
