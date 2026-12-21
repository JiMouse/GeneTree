// Growth assessment (biometrie.html): the French reference curves and the calculations.
// Moved from GenoTree (genotree-src/src/config/biometricReferences.js), the values unchanged.
//
//   GTBio.REFS.height|weight|bmi|hc .M|.F   [{age, mean, sd}…] (years, cm / kg / kg/m²)
//   GTBio.computeSD(table, age, value)       standard deviation score, the reference interpolated linearly
//   GTBio.calcAge(dob, date)                 {years, months, decimal} from two dates "yyyy-mm-dd"
//   GTBio.calcTMP, calcBMI, calcBSA, calcVelocity, calcSegments, footLengthToShoeSize
//   GTBio.compute(form)                      every result of the page, from its fields (strings)
//   GTBio.clinicalText(form, results, lang)  the paragraph of the consultation letter ('fr' | 'en')
//
// Runs in the page (window.GTBio) and in Node (module.exports), for tests/tool-page/biometry.js.
(function (root, factory) {
	if (typeof module === 'object' && module.exports) module.exports = factory();
	else root.GTBio = factory();
})(this, function () {
	'use strict';

	// ─── HEIGHT (Sempé 1979) ────────────────────────────────────────────────────

	var HEIGHT_REFS_M = [
	  { age: 0,    mean: 50.0,  sd: 1.9 },
	  { age: 0.25, mean: 59.9,  sd: 2.2 },
	  { age: 0.5,  mean: 65.3,  sd: 2.4 },
	  { age: 0.75, mean: 69.7,  sd: 2.5 },
	  { age: 1,    mean: 75.7,  sd: 2.6 },
	  { age: 1.5,  mean: 82.3,  sd: 3.0 },
	  { age: 2,    mean: 87.8,  sd: 3.3 },
	  { age: 2.5,  mean: 92.8,  sd: 3.4 },
	  { age: 3,    mean: 96.1,  sd: 3.7 },
	  { age: 3.5,  mean: 99.5,  sd: 3.8 },
	  { age: 4,    mean: 102.9, sd: 4.0 },
	  { age: 4.5,  mean: 106.5, sd: 4.1 },
	  { age: 5,    mean: 109.9, sd: 4.3 },
	  { age: 5.5,  mean: 113.2, sd: 4.5 },
	  { age: 6,    mean: 116.6, sd: 4.6 },
	  { age: 6.5,  mean: 119.7, sd: 4.7 },
	  { age: 7,    mean: 123.0, sd: 4.9 },
	  { age: 7.5,  mean: 126.2, sd: 5.0 },
	  { age: 8,    mean: 129.0, sd: 5.2 },
	  { age: 8.5,  mean: 131.8, sd: 5.3 },
	  { age: 9,    mean: 134.5, sd: 5.5 },
	  { age: 9.5,  mean: 137.3, sd: 5.6 },
	  { age: 10,   mean: 140.1, sd: 5.7 },
	  { age: 10.5, mean: 142.8, sd: 5.9 },
	  { age: 11,   mean: 145.6, sd: 6.2 },
	  { age: 11.5, mean: 148.5, sd: 6.5 },
	  { age: 12,   mean: 151.5, sd: 6.9 },
	  { age: 12.5, mean: 154.6, sd: 7.2 },
	  { age: 13,   mean: 158.0, sd: 7.4 },
	  { age: 13.5, mean: 161.7, sd: 7.4 },
	  { age: 14,   mean: 164.9, sd: 7.0 },
	  { age: 14.5, mean: 167.4, sd: 6.5 },
	  { age: 15,   mean: 169.3, sd: 6.0 },
	  { age: 15.5, mean: 170.6, sd: 5.8 },
	  { age: 16,   mean: 171.5, sd: 5.6 },
	  { age: 16.5, mean: 172.2, sd: 5.5 },
	  { age: 17,   mean: 172.7, sd: 5.5 },
	  { age: 18,   mean: 173.5, sd: 5.8 },
	];

	var HEIGHT_REFS_F = [
	  { age: 0,    mean: 49.1,  sd: 1.9 },
	  { age: 0.25, mean: 58.4,  sd: 2.1 },
	  { age: 0.5,  mean: 63.7,  sd: 2.3 },
	  { age: 0.75, mean: 68.1,  sd: 2.4 },
	  { age: 1,    mean: 74.3,  sd: 2.6 },
	  { age: 1.5,  mean: 80.8,  sd: 3.0 },
	  { age: 2,    mean: 86.2,  sd: 3.2 },
	  { age: 2.5,  mean: 91.1,  sd: 3.3 },
	  { age: 3,    mean: 94.8,  sd: 3.5 },
	  { age: 3.5,  mean: 98.3,  sd: 3.6 },
	  { age: 4,    mean: 101.8, sd: 3.8 },
	  { age: 4.5,  mean: 105.2, sd: 3.9 },
	  { age: 5,    mean: 108.6, sd: 4.1 },
	  { age: 5.5,  mean: 112.0, sd: 4.2 },
	  { age: 6,    mean: 115.4, sd: 4.4 },
	  { age: 6.5,  mean: 118.8, sd: 4.5 },
	  { age: 7,    mean: 122.2, sd: 4.7 },
	  { age: 7.5,  mean: 125.3, sd: 4.8 },
	  { age: 8,    mean: 128.3, sd: 5.0 },
	  { age: 8.5,  mean: 131.2, sd: 5.2 },
	  { age: 9,    mean: 134.1, sd: 5.4 },
	  { age: 9.5,  mean: 137.2, sd: 5.6 },
	  { age: 10,   mean: 140.3, sd: 5.9 },
	  { age: 10.5, mean: 143.4, sd: 6.2 },
	  { age: 11,   mean: 147.0, sd: 6.4 },
	  { age: 11.5, mean: 150.5, sd: 6.3 },
	  { age: 12,   mean: 153.5, sd: 6.0 },
	  { age: 12.5, mean: 155.8, sd: 5.9 },
	  { age: 13,   mean: 157.5, sd: 5.8 },
	  { age: 13.5, mean: 158.5, sd: 5.8 },
	  { age: 14,   mean: 159.3, sd: 5.8 },
	  { age: 14.5, mean: 160.0, sd: 5.8 },
	  { age: 15,   mean: 160.5, sd: 5.9 },
	  { age: 16,   mean: 161.0, sd: 5.9 },
	  { age: 17,   mean: 161.5, sd: 5.9 },
	  { age: 18,   mean: 162.0, sd: 6.0 },
	];

	// ─── WEIGHT (French standards) ──────────────────────────────────────────────

	var WEIGHT_REFS_M = [
	  { age: 0,    mean: 3.3,  sd: 0.5 },
	  { age: 0.25, mean: 6.2,  sd: 0.7 },
	  { age: 0.5,  mean: 7.8,  sd: 0.9 },
	  { age: 0.75, mean: 8.9,  sd: 1.0 },
	  { age: 1,    mean: 10.2, sd: 1.1 },
	  { age: 1.5,  mean: 11.5, sd: 1.3 },
	  { age: 2,    mean: 12.6, sd: 1.4 },
	  { age: 2.5,  mean: 13.6, sd: 1.5 },
	  { age: 3,    mean: 14.5, sd: 1.7 },
	  { age: 3.5,  mean: 15.4, sd: 1.9 },
	  { age: 4,    mean: 16.3, sd: 2.0 },
	  { age: 4.5,  mean: 17.3, sd: 2.2 },
	  { age: 5,    mean: 18.3, sd: 2.4 },
	  { age: 5.5,  mean: 19.4, sd: 2.7 },
	  { age: 6,    mean: 20.7, sd: 3.0 },
	  { age: 6.5,  mean: 22.0, sd: 3.3 },
	  { age: 7,    mean: 23.4, sd: 3.7 },
	  { age: 7.5,  mean: 24.7, sd: 4.1 },
	  { age: 8,    mean: 26.1, sd: 4.5 },
	  { age: 8.5,  mean: 27.7, sd: 5.0 },
	  { age: 9,    mean: 29.5, sd: 5.5 },
	  { age: 9.5,  mean: 31.5, sd: 6.1 },
	  { age: 10,   mean: 33.5, sd: 6.7 },
	  { age: 10.5, mean: 35.5, sd: 7.2 },
	  { age: 11,   mean: 37.8, sd: 7.9 },
	  { age: 11.5, mean: 40.3, sd: 8.6 },
	  { age: 12,   mean: 43.0, sd: 9.2 },
	  { age: 12.5, mean: 46.0, sd: 9.7 },
	  { age: 13,   mean: 49.3, sd: 10.1 },
	  { age: 13.5, mean: 52.7, sd: 10.3 },
	  { age: 14,   mean: 56.0, sd: 10.3 },
	  { age: 14.5, mean: 58.8, sd: 10.2 },
	  { age: 15,   mean: 61.3, sd: 10.1 },
	  { age: 15.5, mean: 63.2, sd: 10.0 },
	  { age: 16,   mean: 64.9, sd: 9.8 },
	  { age: 16.5, mean: 66.3, sd: 9.7 },
	  { age: 17,   mean: 67.6, sd: 9.7 },
	  { age: 18,   mean: 69.5, sd: 10.0 },
	];

	var WEIGHT_REFS_F = [
	  { age: 0,    mean: 3.2,  sd: 0.5 },
	  { age: 0.25, mean: 5.8,  sd: 0.7 },
	  { age: 0.5,  mean: 7.2,  sd: 0.8 },
	  { age: 0.75, mean: 8.3,  sd: 0.9 },
	  { age: 1,    mean: 9.5,  sd: 1.0 },
	  { age: 1.5,  mean: 11.0, sd: 1.2 },
	  { age: 2,    mean: 12.0, sd: 1.3 },
	  { age: 2.5,  mean: 12.9, sd: 1.5 },
	  { age: 3,    mean: 13.9, sd: 1.6 },
	  { age: 3.5,  mean: 14.8, sd: 1.8 },
	  { age: 4,    mean: 15.8, sd: 2.0 },
	  { age: 4.5,  mean: 16.8, sd: 2.2 },
	  { age: 5,    mean: 17.9, sd: 2.5 },
	  { age: 5.5,  mean: 19.1, sd: 2.8 },
	  { age: 6,    mean: 20.5, sd: 3.2 },
	  { age: 6.5,  mean: 21.8, sd: 3.6 },
	  { age: 7,    mean: 23.3, sd: 4.0 },
	  { age: 7.5,  mean: 24.9, sd: 4.5 },
	  { age: 8,    mean: 26.8, sd: 5.0 },
	  { age: 8.5,  mean: 28.7, sd: 5.5 },
	  { age: 9,    mean: 30.8, sd: 6.1 },
	  { age: 9.5,  mean: 33.0, sd: 6.7 },
	  { age: 10,   mean: 35.3, sd: 7.3 },
	  { age: 10.5, mean: 37.7, sd: 7.8 },
	  { age: 11,   mean: 40.4, sd: 8.4 },
	  { age: 11.5, mean: 43.2, sd: 8.8 },
	  { age: 12,   mean: 46.1, sd: 9.2 },
	  { age: 12.5, mean: 48.6, sd: 9.3 },
	  { age: 13,   mean: 50.6, sd: 9.2 },
	  { age: 13.5, mean: 52.1, sd: 9.1 },
	  { age: 14,   mean: 53.5, sd: 9.1 },
	  { age: 14.5, mean: 54.6, sd: 9.0 },
	  { age: 15,   mean: 55.5, sd: 9.0 },
	  { age: 16,   mean: 57.0, sd: 9.2 },
	  { age: 17,   mean: 58.0, sd: 9.4 },
	  { age: 18,   mean: 58.5, sd: 9.5 },
	];

	// ─── HEAD CIRCUMFERENCE (Sempé / Nellhaus) ─────────────────────────────────

	var HC_REFS_M = [
	  { age: 0,    mean: 34.5, sd: 1.5 },
	  { age: 0.25, mean: 39.0, sd: 1.4 },
	  { age: 0.5,  mean: 41.5, sd: 1.4 },
	  { age: 0.75, mean: 43.0, sd: 1.4 },
	  { age: 1,    mean: 46.0, sd: 1.5 },
	  { age: 1.5,  mean: 47.5, sd: 1.5 },
	  { age: 2,    mean: 48.5, sd: 1.5 },
	  { age: 2.5,  mean: 49.2, sd: 1.5 },
	  { age: 3,    mean: 49.7, sd: 1.5 },
	  { age: 3.5,  mean: 50.2, sd: 1.5 },
	  { age: 4,    mean: 50.6, sd: 1.5 },
	  { age: 4.5,  mean: 50.9, sd: 1.5 },
	  { age: 5,    mean: 51.2, sd: 1.5 },
	  { age: 6,    mean: 51.7, sd: 1.5 },
	  { age: 7,    mean: 52.1, sd: 1.5 },
	  { age: 8,    mean: 52.5, sd: 1.5 },
	  { age: 9,    mean: 52.8, sd: 1.5 },
	  { age: 10,   mean: 53.0, sd: 1.5 },
	  { age: 12,   mean: 53.6, sd: 1.5 },
	  { age: 14,   mean: 54.2, sd: 1.6 },
	  { age: 16,   mean: 54.8, sd: 1.6 },
	  { age: 18,   mean: 55.2, sd: 1.6 },
	];

	var HC_REFS_F = [
	  { age: 0,    mean: 33.9, sd: 1.5 },
	  { age: 0.25, mean: 38.3, sd: 1.4 },
	  { age: 0.5,  mean: 40.5, sd: 1.4 },
	  { age: 0.75, mean: 42.2, sd: 1.4 },
	  { age: 1,    mean: 45.0, sd: 1.5 },
	  { age: 1.5,  mean: 46.5, sd: 1.5 },
	  { age: 2,    mean: 47.3, sd: 1.4 },
	  { age: 2.5,  mean: 47.9, sd: 1.4 },
	  { age: 3,    mean: 48.5, sd: 1.4 },
	  { age: 3.5,  mean: 49.0, sd: 1.4 },
	  { age: 4,    mean: 49.4, sd: 1.4 },
	  { age: 4.5,  mean: 49.8, sd: 1.4 },
	  { age: 5,    mean: 50.1, sd: 1.4 },
	  { age: 6,    mean: 50.6, sd: 1.4 },
	  { age: 7,    mean: 51.0, sd: 1.4 },
	  { age: 8,    mean: 51.3, sd: 1.4 },
	  { age: 9,    mean: 51.6, sd: 1.4 },
	  { age: 10,   mean: 51.9, sd: 1.4 },
	  { age: 12,   mean: 52.5, sd: 1.4 },
	  { age: 14,   mean: 53.2, sd: 1.4 },
	  { age: 16,   mean: 53.6, sd: 1.5 },
	  { age: 18,   mean: 53.8, sd: 1.5 },
	];

	// ─── BMI (Rolland-Cachera) ──────────────────────────────────────────────────

	var BMI_REFS_M = [
	  { age: 0.00, mean: 13.430, sd: 1.075, maigreur: null, surpoids: null, obesite: null },
	  { age: 0.25, mean: 17.317, sd: 1.287, maigreur: null, surpoids: null, obesite: null },
	  { age: 0.50, mean: 17.878, sd: 1.521, maigreur: null, surpoids: null, obesite: null },
	  { age: 1.00, mean: 17.918, sd: 1.464, maigreur: null, surpoids: null, obesite: null },
	  { age: 1.50, mean: 17.363, sd: 1.514, maigreur: null, surpoids: null, obesite: null },
	  { age: 2.00, mean: 16.649, sd: 1.628, maigreur: 14.486, surpoids: 18.41, obesite: 20.09 },
	  { age: 2.50, mean: 16.287, sd: 1.647, maigreur: 14.211, surpoids: 18.30, obesite: 19.80 },
	  { age: 3.00, mean: 15.991, sd: 1.602, maigreur: 14.004, surpoids: 17.89, obesite: 19.57 },
	  { age: 3.50, mean: 15.718, sd: 1.634, maigreur: 13.857, surpoids: 17.69, obesite: 19.39 },
	  { age: 4.00, mean: 15.880, sd: 1.333, maigreur: 13.738, surpoids: 17.55, obesite: 19.29 },
	  { age: 4.50, mean: 15.743, sd: 1.351, maigreur: 13.620, surpoids: 17.47, obesite: 19.26 },
	  { age: 5.00, mean: 15.644, sd: 1.093, maigreur: 13.528, surpoids: 17.42, obesite: 19.30 },
	  { age: 5.50, mean: 15.311, sd: 1.622, maigreur: 13.447, surpoids: 17.45, obesite: 19.47 },
	  { age: 6.00, mean: 15.130, sd: 1.852, maigreur: 13.387, surpoids: 17.55, obesite: 19.78 },
	  { age: 6.50, mean: 15.163, sd: 1.938, maigreur: 13.364, surpoids: 17.71, obesite: 20.23 },
	  { age: 7.00, mean: 15.623, sd: 1.586, maigreur: 13.367, surpoids: 17.92, obesite: 20.63 },
	  { age: 7.50, mean: 15.810, sd: 1.633, maigreur: 13.395, surpoids: 18.16, obesite: 21.09 },
	  { age: 8.00, mean: 15.564, sd: 2.072, maigreur: 13.456, surpoids: 18.44, obesite: 21.60 },
	  { age: 8.50, mean: 15.667, sd: 2.333, maigreur: 13.529, surpoids: 18.76, obesite: 22.17 },
	  { age: 9.00, mean: 15.947, sd: 2.213, maigreur: 13.608, surpoids: 19.10, obesite: 22.77 },
	  { age: 9.50, mean: 16.190, sd: 2.213, maigreur: 13.698, surpoids: 19.46, obesite: 23.39 },
	  { age: 10.00, mean: 16.581, sd: 1.857, maigreur: 13.791, surpoids: 19.84, obesite: 24.00 },
	  { age: 10.50, mean: 16.812, sd: 1.844, maigreur: 13.894, surpoids: 20.20, obesite: 24.57 },
	  { age: 11.00, mean: 17.390, sd: 2.008, maigreur: 14.023, surpoids: 20.55, obesite: 25.10 },
	  { age: 11.50, mean: 17.649, sd: 1.992, maigreur: 14.162, surpoids: 20.89, obesite: 25.58 },
	  { age: 12.00, mean: 18.937, sd: 2.625, maigreur: 14.343, surpoids: 21.22, obesite: 26.02 },
	  { age: 12.50, mean: 18.206, sd: 1.908, maigreur: 14.547, surpoids: 21.56, obesite: 26.43 },
	  { age: 13.00, mean: 18.494, sd: 1.859, maigreur: 14.785, surpoids: 21.91, obesite: 26.84 },
	  { age: 13.50, mean: 18.759, sd: 1.825, maigreur: 15.041, surpoids: 22.27, obesite: 27.25 },
	  { age: 14.00, mean: 19.025, sd: 1.773, maigreur: 15.311, surpoids: 22.62, obesite: 27.63 },
	  { age: 14.50, mean: 19.276, sd: 1.724, maigreur: 15.587, surpoids: 22.96, obesite: 27.98 },
	  { age: 15.00, mean: 19.512, sd: 1.684, maigreur: 15.846, surpoids: 23.29, obesite: 28.30 },
	  { age: 15.50, mean: 19.737, sd: 1.645, maigreur: 16.103, surpoids: 23.60, obesite: 28.60 },
	  { age: 16.00, mean: 19.952, sd: 1.608, maigreur: 16.342, surpoids: 23.90, obesite: 28.88 },
	  { age: 17.00, mean: 20.655, sd: 2.976, maigreur: 16.770, surpoids: 24.46, obesite: 29.41 },
	  { age: 18.00, mean: 21.299, sd: 2.825, maigreur: 17.125, surpoids: 25.00, obesite: 30.00 },
	  { age: 20.00, mean: 22.314, sd: 2.660, maigreur: 17.125, surpoids: 25.00, obesite: 30.00 },
	];

	var BMI_REFS_F = [
	  { age: 0.00, mean: 12.376, sd: 1.773, maigreur: null, surpoids: null, obesite: null },
	  { age: 0.25, mean: 16.515, sd: 1.471, maigreur: null, surpoids: null, obesite: null },
	  { age: 0.50, mean: 17.596, sd: 1.374, maigreur: null, surpoids: null, obesite: null },
	  { age: 1.00, mean: 17.601, sd: 1.340, maigreur: null, surpoids: null, obesite: null },
	  { age: 1.50, mean: 17.082, sd: 1.416, maigreur: null, surpoids: null, obesite: null },
	  { age: 2.00, mean: 16.637, sd: 1.475, maigreur: 14.175, surpoids: 18.02, obesite: 19.81 },
	  { age: 2.50, mean: 16.323, sd: 1.538, maigreur: 13.916, surpoids: 17.76, obesite: 19.55 },
	  { age: 3.00, mean: 16.108, sd: 1.582, maigreur: 13.706, surpoids: 17.56, obesite: 19.36 },
	  { age: 3.50, mean: 15.980, sd: 1.634, maigreur: 13.524, surpoids: 17.40, obesite: 19.23 },
	  { age: 4.00, mean: 15.847, sd: 1.695, maigreur: 13.363, surpoids: 17.28, obesite: 19.15 },
	  { age: 4.50, mean: 15.727, sd: 1.773, maigreur: 13.239, surpoids: 17.19, obesite: 19.12 },
	  { age: 5.00, mean: 15.646, sd: 1.845, maigreur: 13.134, surpoids: 17.15, obesite: 19.17 },
	  { age: 5.50, mean: 15.618, sd: 1.931, maigreur: 13.062, surpoids: 17.20, obesite: 19.34 },
	  { age: 6.00, mean: 15.645, sd: 2.016, maigreur: 13.028, surpoids: 17.34, obesite: 19.65 },
	  { age: 6.50, mean: 15.750, sd: 2.083, maigreur: 13.022, surpoids: 17.53, obesite: 20.08 },
	  { age: 7.00, mean: 15.901, sd: 2.146, maigreur: 13.031, surpoids: 17.75, obesite: 20.51 },
	  { age: 7.50, mean: 16.070, sd: 2.183, maigreur: 13.070, surpoids: 18.03, obesite: 21.01 },
	  { age: 8.00, mean: 16.295, sd: 2.232, maigreur: 13.115, surpoids: 18.35, obesite: 21.57 },
	  { age: 8.50, mean: 16.509, sd: 2.252, maigreur: 13.180, surpoids: 18.69, obesite: 22.18 },
	  { age: 9.00, mean: 16.757, sd: 2.252, maigreur: 13.261, surpoids: 19.07, obesite: 22.81 },
	  { age: 9.50, mean: 17.027, sd: 2.252, maigreur: 13.361, surpoids: 19.45, obesite: 23.46 },
	  { age: 10.00, mean: 17.299, sd: 2.232, maigreur: 13.479, surpoids: 19.86, obesite: 24.11 },
	  { age: 10.50, mean: 17.600, sd: 2.222, maigreur: 13.630, surpoids: 20.29, obesite: 24.77 },
	  { age: 11.00, mean: 17.895, sd: 2.193, maigreur: 13.806, surpoids: 20.74, obesite: 25.42 },
	  { age: 11.50, mean: 18.190, sd: 2.155, maigreur: 14.005, surpoids: 21.20, obesite: 26.05 },
	  { age: 12.00, mean: 18.487, sd: 2.101, maigreur: 14.235, surpoids: 21.68, obesite: 26.67 },
	  { age: 12.50, mean: 18.770, sd: 2.049, maigreur: 14.490, surpoids: 22.14, obesite: 27.24 },
	  { age: 13.00, mean: 19.056, sd: 2.008, maigreur: 14.766, surpoids: 22.58, obesite: 27.76 },
	  { age: 13.50, mean: 19.311, sd: 1.969, maigreur: 15.045, surpoids: 22.98, obesite: 28.20 },
	  { age: 14.00, mean: 19.554, sd: 1.938, maigreur: 15.319, surpoids: 23.34, obesite: 28.57 },
	  { age: 14.50, mean: 19.772, sd: 1.901, maigreur: 15.589, surpoids: 23.66, obesite: 28.87 },
	  { age: 15.00, mean: 19.963, sd: 1.852, maigreur: 15.823, surpoids: 23.94, obesite: 29.11 },
	  { age: 16.00, mean: 20.307, sd: 1.805, maigreur: 16.231, surpoids: 24.37, obesite: 29.43 },
	  { age: 17.00, mean: 20.599, sd: 1.761, maigreur: 16.508, surpoids: 24.70, obesite: 29.69 },
	  { age: 18.00, mean: 20.825, sd: 1.718, maigreur: 16.688, surpoids: 25.00, obesite: 30.00 },
	  { age: 20.00, mean: 21.167, sd: 1.667, maigreur: 16.688, surpoids: 25.00, obesite: 30.00 },
	];

	// ─── AGGREGATED REFERENCE DATA ──────────────────────────────────────────────

	var BIOMETRIC_REFS = {
	  height: { M: HEIGHT_REFS_M, F: HEIGHT_REFS_F },
	  weight: { M: WEIGHT_REFS_M, F: WEIGHT_REFS_F },
	  bmi:    { M: BMI_REFS_M,    F: BMI_REFS_F },
	  hc:     { M: HC_REFS_M,     F: HC_REFS_F },
	};
	var REFS = BIOMETRIC_REFS;

	// ─── CALCULATION HELPERS ────────────────────────────────────────────────────

	function interpolate(table, ageYears) {
		if (!table || table.length === 0 || ageYears == null) return null;
		if (ageYears <= table[0].age) return {mean: table[0].mean, sd: table[0].sd};
		var last = table[table.length - 1];
		if (ageYears >= last.age) return {mean: last.mean, sd: last.sd};
		for (var i = 0; i < table.length - 1; i++) {
			if (ageYears >= table[i].age && ageYears <= table[i + 1].age) {
				var t = (ageYears - table[i].age) / (table[i + 1].age - table[i].age);
				return {
					mean: table[i].mean + t * (table[i + 1].mean - table[i].mean),
					sd: table[i].sd + t * (table[i + 1].sd - table[i].sd)
				};
			}
		}
		return null;
	}

	function computeSD(table, ageYears, measured) {
		var ref = interpolate(table, ageYears);
		if (!ref || measured == null || ref.mean == null || !ref.sd) return null;
		return (measured - ref.mean) / ref.sd;
	}

	// "+1.2 DS" / "-0.4 SD": one decimal, the sign always written
	function formatSD(val, unit) {
		if (val === null || val === undefined || isNaN(val)) return '';
		var r = Math.round(val * 10) / 10;
		return (r >= 0 ? '+' : '') + r + ' ' + (unit || 'SD');
	}

	// target height (mid-parental): mean of the parents ± 6.5 cm, ± 10 cm around it
	function calcTMP(fatherHeight, motherHeight, sex) {
		if (!fatherHeight || !motherHeight) return null;
		var tmp = (parseFloat(fatherHeight) + parseFloat(motherHeight)) / 2 + (sex === 'M' ? 6.5 : -6.5);
		return {tmp: tmp, range: [tmp - 10, tmp + 10]};
	}

	// body surface area, DuBois
	function calcBSA(heightCm, weightKg) {
		if (!heightCm || !weightKg) return null;
		return 0.007184 * Math.pow(heightCm, 0.725) * Math.pow(weightKg, 0.425);
	}

	function calcBMI(weightKg, heightCm) {
		if (!weightKg || !heightCm) return null;
		var h = heightCm / 100;
		return weightKg / (h * h);
	}

	// cm per year between two visits at least a month apart
	function calcVelocity(height1, height2, date1, date2) {
		if (!height1 || !height2 || !date1 || !date2) return null;
		var months = (new Date(date2) - new Date(date1)) / (1000 * 60 * 60 * 24 * 30.44);
		if (!(months >= 1)) return null;
		return ((height2 - height1) / months) * 12;
	}

	function calcSegments(height, sittingHeight) {
		if (!height || !sittingHeight) return null;
		return {lowerSegment: height - sittingHeight, ratio: sittingHeight / height};
	}

	function footLengthToShoeSize(footCm) {
		if (!footCm) return null;
		return Math.round(footCm * 1.5 + 2);
	}

	function calcAge(dob, dateConsult) {
		if (!dob || !dateConsult) return null;
		var d1 = new Date(dob), d2 = new Date(dateConsult);
		if (isNaN(d1) || isNaN(d2)) return null;
		var diffMs = d2 - d1;
		if (diffMs < 0) return null;
		var totalMonths = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
		return {years: Math.floor(totalMonths / 12), months: totalMonths % 12, decimal: diffMs / (1000 * 60 * 60 * 24 * 365.25)};
	}

	function num(v) { var n = parseFloat(v); return n || null; }

	// every result of the page, from its fields (the values typed, as strings)
	function compute(form) {
		var age = calcAge(form.dob, form.dateConsult);
		var ageDecimal = age ? age.decimal : null;
		var h = num(form.height), w = num(form.weight), hc = num(form.hc);
		var sex = form.sex === 'F' ? 'F' : 'M';
		var sd = function (kind, v) { return ageDecimal != null && v ? computeSD(REFS[kind][sex], ageDecimal, v) : null; };
		var bmi = calcBMI(w, h);
		var tmp = calcTMP(num(form.fatherHeight), num(form.motherHeight), sex);
		var ws = num(form.wingspan);
		var prevH = num(form.prevHeight);
		var prevAge = form.prevDate && form.dob ? calcAge(form.dob, form.prevDate) : null;
		return {
			ageDecimal: ageDecimal, ageYears: age ? age.years : null, ageMonths: age ? age.months : null,
			heightSD: sd('height', h), weightSD: sd('weight', w), hcSD: sd('hc', hc), bmiSD: sd('bmi', bmi),
			bmi: bmi, bsa: calcBSA(h, w),
			tmp: tmp ? tmp.tmp : null, tmpRange: tmp ? tmp.range : null,
			segments: calcSegments(h, num(form.sittingHeight)),
			wingspanRatio: ws && h ? (ws / h).toFixed(2) : null,
			shoeSize: footLengthToShoeSize(num(form.footLength)),
			velocity: calcVelocity(prevH, h, form.prevDate, form.dateConsult), velocitySD: null,
			boneAgeDelta: form.boneAgeGP && ageDecimal ? (parseFloat(form.boneAgeGP) - ageDecimal).toFixed(1) : null,
			prevAge: prevAge ? prevAge.decimal : null, prevH: prevH
		};
	}

	// the paragraph of the consultation letter, one sentence per line
	function clinicalText(form, results, lang) {
		var isFr = lang === 'fr', lines = [];
		if (results.ageDecimal == null) return '';
		var sdStr = function (val) {
			if (val === null || val === undefined || isNaN(val)) return '';
			var r = Math.round(val * 10) / 10;
			return (r >= 0 ? '+' : '') + r + (isFr ? ' ds' : ' SD');
		};
		var bmi = results.bmi != null ? results.bmi.toFixed(1) : undefined;
		if (results.heightSD !== null && form.height && form.weight) {
			lines.push(isFr
				? "Ce jour, à l'âge de " + results.ageYears + ' ans ' + results.ageMonths + ' mois, ' +
				  'la taille est de ' + form.height + ' cm (' + sdStr(results.heightSD) + '), ' +
				  'le poids est de ' + form.weight + ' kg (' + sdStr(results.weightSD) + '), ' +
				  'soit un IMC de ' + bmi + ' kg/m² (' + sdStr(results.bmiSD) + ').'
				: 'Today, at age ' + results.ageYears + ' years ' + results.ageMonths + ' months, ' +
				  'height is ' + form.height + ' cm (' + sdStr(results.heightSD) + '), ' +
				  'weight is ' + form.weight + ' kg (' + sdStr(results.weightSD) + '), ' +
				  'BMI is ' + bmi + ' kg/m² (' + sdStr(results.bmiSD) + ').');
		}
		if (form.hc && results.hcSD !== null)
			lines.push(isFr ? 'Le périmètre crânien est mesuré à ' + form.hc + ' cm (' + sdStr(results.hcSD) + ').'
			                : 'Head circumference is ' + form.hc + ' cm (' + sdStr(results.hcSD) + ').');
		if (form.sittingHeight && form.height) {
			var ratio = (form.sittingHeight / form.height).toFixed(2), seg = (form.height - form.sittingHeight).toFixed(1);
			lines.push(isFr ? 'La taille assis est de ' + form.sittingHeight + ' cm (ratio TA/T = ' + ratio + ', segment inférieur = ' + seg + ' cm).'
			                : 'Sitting height is ' + form.sittingHeight + ' cm (sitting/standing ratio = ' + ratio + ', lower segment = ' + seg + ' cm).');
		}
		if (form.wingspan && form.height) {
			var wr = (form.wingspan / form.height).toFixed(2);
			lines.push(isFr ? "L'envergure est de " + form.wingspan + ' cm (ratio envergure/taille = ' + wr + ').'
			                : 'Wingspan is ' + form.wingspan + ' cm (wingspan/height ratio = ' + wr + ').');
		}
		if (results.tmp)
			lines.push(isFr ? 'La taille cible génétique (taille médio-parentale) est de ' + Math.round(results.tmp) + ' ± 10 cm.'
			                : 'Genetic target height (mid-parental height) is ' + Math.round(results.tmp) + ' ± 10 cm.');
		if (results.velocity != null) {
			var velSD = results.velocitySD != null ? ' (' + sdStr(results.velocitySD) + ')' : '';
			lines.push(isFr ? 'La vélocité de croissance annualisée est de ' + results.velocity.toFixed(1) + ' cm/an' + velSD + '.'
			                : 'Annualised growth velocity is ' + results.velocity.toFixed(1) + ' cm/year' + velSD + '.');
		}
		if (form.boneAgeGP && results.ageDecimal) {
			var delta = (parseFloat(form.boneAgeGP) - results.ageDecimal).toFixed(1), sign = delta >= 0 ? '+' : '';
			lines.push(isFr ? "L'âge osseux (Greulich-Pyle) est de " + form.boneAgeGP + ' ans (décalage : ' + sign + delta + ' ans).'
			                : 'Bone age (Greulich-Pyle) is ' + form.boneAgeGP + ' years (difference: ' + sign + delta + ' years).');
		}
		if (form.systolic && form.diastolic)
			lines.push(isFr ? 'La tension artérielle est de ' + form.systolic + '/' + form.diastolic + ' mmHg.'
			                : 'Blood pressure is ' + form.systolic + '/' + form.diastolic + ' mmHg.');
		return lines.join('\n');
	}

	return {
		REFS: BIOMETRIC_REFS, interpolate: interpolate, computeSD: computeSD, formatSD: formatSD,
		calcTMP: calcTMP, calcBSA: calcBSA, calcBMI: calcBMI, calcVelocity: calcVelocity,
		calcSegments: calcSegments, footLengthToShoeSize: footLengthToShoeSize, calcAge: calcAge,
		compute: compute, clinicalText: clinicalText
	};
});
