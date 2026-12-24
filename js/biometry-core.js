// Growth assessment (biometrie.html): the reference curves and the calculations.
// Height and head circumference to 5 years: WHO. Weight, BMI, head circumference after 5 years: the values of GenoTree.
// Before birth: js/biometry-prenatal.js.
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

	// ─── HEIGHT AND HEAD CIRCUMFERENCE (WHO) ────────────────────────────────────
	// Height: Child Growth Standards 2006 to 5 years (lying down before 2 years, standing after), then the 2007
	// reference to 19 years. Head circumference: Child Growth Standards 2007, to 5 years.
	// [age in years, mean, SD]. Written by scripts/build-growth-who.mjs from the files of WHO: do not edit by hand.

	function rows(list) { return list.map(function (r) { return {age: r[0], mean: r[1], sd: r[2]}; }); }

	// <WHO>
	var WHO_HEIGHT_M = rows([
		[0, 49.88, 1.893], [0.0192, 51.12, 1.903], [0.0383, 52.35, 1.912], [0.0575, 53.39, 1.927], [0.0767, 54.39, 1.942],
		[0.0958, 55.34, 1.956], [0.115, 56.24, 1.969], [0.1342, 57.09, 1.981], [0.1533, 57.89, 1.993],
		[0.1725, 58.65, 2.004], [0.1916, 59.39, 2.014], [0.2108, 60.09, 2.024], [0.23, 60.76, 2.034],
		[0.2491, 61.4, 2.044], [0.2875, 62.6, 2.062], [0.3258, 63.68, 2.078], [0.3641, 64.67, 2.093],
		[0.4025, 65.58, 2.107], [0.4408, 66.43, 2.12], [0.4791, 67.21, 2.133], [0.501, 67.64, 2.141],
		[0.5832, 69.16, 2.171], [0.668, 70.62, 2.206], [0.7502, 71.97, 2.243], [0.8323, 73.27, 2.284],
		[0.9172, 74.55, 2.33], [0.9993, 75.74, 2.376], [1.0842, 76.93, 2.426], [1.1663, 78.05, 2.477],
		[1.2512, 79.16, 2.531], [1.3333, 80.21, 2.584], [1.4155, 81.23, 2.639], [1.5003, 82.26, 2.697],
		[1.5825, 83.23, 2.755], [1.6674, 84.21, 2.814], [1.7495, 85.13, 2.873], [1.8344, 86.06, 2.935],
		[1.9165, 86.94, 2.995], [1.9986, 87.8, 3.055], [2.0014, 87.13, 3.057], [2.0835, 87.97, 3.116],
		[2.1656, 88.8, 3.175], [2.2505, 89.62, 3.235], [2.3326, 90.41, 3.293], [2.4175, 91.19, 3.35],
		[2.4997, 91.93, 3.405], [2.5845, 92.67, 3.46], [2.6667, 93.38, 3.512], [2.7488, 94.06, 3.562],
		[2.8337, 94.76, 3.612], [2.9158, 95.42, 3.66], [3.0007, 96.09, 3.707], [3.0828, 96.73, 3.752],
		[3.1677, 97.38, 3.798], [3.2498, 98.01, 3.841], [3.3347, 98.64, 3.884], [3.4168, 99.25, 3.924],
		[3.499, 99.84, 3.964], [3.5838, 100.45, 4.004], [3.666, 101.03, 4.043], [3.7509, 101.62, 4.082],
		[3.833, 102.19, 4.119], [3.9179, 102.77, 4.157], [4, 103.33, 4.194], [4.0821, 103.88, 4.231],
		[4.167, 104.45, 4.268], [4.2491, 105, 4.305], [4.334, 105.56, 4.342], [4.4162, 106.11, 4.378],
		[4.501, 106.67, 4.415], [4.5832, 107.22, 4.452], [4.668, 107.78, 4.489], [4.7502, 108.32, 4.525],
		[4.8323, 108.86, 4.561], [4.9172, 109.42, 4.598], [4.9993, 109.96, 4.634], [5.0833, 110.26, 4.591],
		[5.25, 111.33, 4.654], [5.5, 112.91, 4.746], [5.75, 114.45, 4.837], [6, 115.95, 4.927], [6.25, 117.42, 5.016],
		[6.5, 118.87, 5.105], [6.75, 120.31, 5.195], [7, 121.73, 5.286], [7.25, 123.14, 5.376], [7.5, 124.54, 5.467],
		[7.75, 125.91, 5.558], [8, 127.27, 5.648], [8.25, 128.6, 5.738], [8.5, 129.93, 5.83], [8.75, 131.25, 5.921],
		[9, 132.57, 6.012], [9.25, 133.88, 6.103], [9.5, 135.18, 6.194], [9.75, 136.48, 6.284], [10, 137.78, 6.374],
		[10.25, 139.08, 6.463], [10.5, 140.39, 6.552], [10.75, 141.74, 6.642], [11, 143.11, 6.731], [11.25, 144.53, 6.82],
		[11.5, 145.99, 6.908], [11.75, 147.5, 6.998], [12, 149.08, 7.086], [12.25, 150.73, 7.173], [12.5, 152.44, 7.261],
		[12.75, 154.22, 7.346], [13, 156.04, 7.428], [13.25, 157.88, 7.505], [13.5, 159.7, 7.576], [13.75, 161.47, 7.638],
		[14, 163.18, 7.692], [14.25, 164.8, 7.736], [14.5, 166.31, 7.768], [14.75, 167.69, 7.791], [15, 168.96, 7.804],
		[15.25, 170.11, 7.806], [15.5, 171.15, 7.803], [15.75, 172.07, 7.79], [16, 172.9, 7.772], [16.25, 173.61, 7.747],
		[16.5, 174.23, 7.716], [16.75, 174.74, 7.682], [17, 175.16, 7.644], [17.25, 175.5, 7.603], [17.5, 175.77, 7.56],
		[17.75, 175.98, 7.516], [18, 176.14, 7.47], [18.25, 176.28, 7.427], [18.5, 176.39, 7.382], [18.75, 176.47, 7.339],
		[19, 176.54, 7.298]
	]);
	var WHO_HEIGHT_F = rows([
		[0, 49.15, 1.863], [0.0192, 50.33, 1.883], [0.0383, 51.51, 1.903], [0.0575, 52.47, 1.925], [0.0767, 53.38, 1.947],
		[0.0958, 54.25, 1.967], [0.115, 55.06, 1.987], [0.1342, 55.84, 2.006], [0.1533, 56.58, 2.024],
		[0.1725, 57.28, 2.041], [0.1916, 57.94, 2.058], [0.2108, 58.58, 2.074], [0.23, 59.19, 2.089],
		[0.2491, 59.78, 2.104], [0.2875, 60.88, 2.133], [0.3258, 61.9, 2.159], [0.3641, 62.84, 2.184],
		[0.4025, 63.72, 2.209], [0.4408, 64.54, 2.231], [0.4791, 65.32, 2.254], [0.501, 65.75, 2.267],
		[0.5832, 67.28, 2.315], [0.668, 68.77, 2.366], [0.7502, 70.15, 2.416], [0.8323, 71.47, 2.467],
		[0.9172, 72.78, 2.521], [0.9993, 74, 2.575], [1.0842, 75.23, 2.63], [1.1663, 76.38, 2.684], [1.2512, 77.53, 2.74],
		[1.3333, 78.61, 2.794], [1.4155, 79.66, 2.848], [1.5003, 80.71, 2.904], [1.5825, 81.71, 2.958],
		[1.6674, 82.71, 3.013], [1.7495, 83.66, 3.066], [1.8344, 84.62, 3.121], [1.9165, 85.52, 3.174],
		[1.9986, 86.4, 3.225], [2.0014, 85.73, 3.227], [2.0835, 86.59, 3.278], [2.1656, 87.44, 3.33],
		[2.2505, 88.29, 3.381], [2.3326, 89.09, 3.431], [2.4175, 89.91, 3.481], [2.4997, 90.68, 3.53],
		[2.5845, 91.45, 3.579], [2.6667, 92.19, 3.626], [2.7488, 92.91, 3.672], [2.8337, 93.65, 3.719],
		[2.9158, 94.35, 3.763], [3.0007, 95.06, 3.809], [3.0828, 95.74, 3.852], [3.1677, 96.43, 3.897],
		[3.2498, 97.09, 3.939], [3.3347, 97.76, 3.983], [3.4168, 98.4, 4.024], [3.499, 99.04, 4.065],
		[3.5838, 99.68, 4.107], [3.666, 100.3, 4.147], [3.7509, 100.93, 4.189], [3.833, 101.53, 4.228],
		[3.9179, 102.14, 4.269], [4, 102.73, 4.308], [4.0821, 103.31, 4.345], [4.167, 103.9, 4.385],
		[4.2491, 104.47, 4.422], [4.334, 105.05, 4.462], [4.4162, 105.61, 4.498], [4.501, 106.18, 4.536],
		[4.5832, 106.73, 4.573], [4.668, 107.29, 4.611], [4.7502, 107.82, 4.647], [4.8323, 108.35, 4.683],
		[4.9172, 108.9, 4.721], [4.9993, 109.42, 4.755], [5.0833, 109.6, 4.773], [5.25, 110.65, 4.839],
		[5.5, 112.18, 4.935], [5.75, 113.67, 5.028], [6, 115.12, 5.12], [6.25, 116.56, 5.209], [6.5, 117.98, 5.296],
		[6.75, 119.39, 5.382], [7, 120.81, 5.467], [7.25, 122.23, 5.552], [7.5, 123.66, 5.634], [7.75, 125.1, 5.716],
		[8, 126.56, 5.798], [8.25, 128.02, 5.877], [8.5, 129.5, 5.957], [8.75, 130.99, 6.035], [9, 132.49, 6.111],
		[9.25, 134.01, 6.185], [9.5, 135.54, 6.258], [9.75, 137.08, 6.328], [10, 138.64, 6.397], [10.25, 140.2, 6.462],
		[10.5, 141.79, 6.527], [10.75, 143.39, 6.587], [11, 144.99, 6.646], [11.25, 146.6, 6.701], [11.5, 148.18, 6.753],
		[11.75, 149.73, 6.799], [12, 151.23, 6.84], [12.25, 152.66, 6.874], [12.5, 154, 6.904], [12.75, 155.24, 6.925],
		[13, 156.37, 6.941], [13.25, 157.39, 6.949], [13.5, 158.3, 6.953], [13.75, 159.1, 6.951], [14, 159.79, 6.943],
		[14.25, 160.39, 6.932], [14.5, 160.89, 6.917], [14.75, 161.32, 6.9], [15, 161.67, 6.879], [15.25, 161.96, 6.859],
		[15.5, 162.19, 6.835], [15.75, 162.37, 6.812], [16, 162.52, 6.787], [16.25, 162.63, 6.762], [16.5, 162.72, 6.738],
		[16.75, 162.79, 6.715], [17, 162.85, 6.692], [17.25, 162.91, 6.67], [17.5, 162.96, 6.649], [17.75, 163.01, 6.628],
		[18, 163.06, 6.609], [18.25, 163.1, 6.591], [18.5, 163.13, 6.574], [18.75, 163.15, 6.557], [19, 163.15, 6.541]
	]);

	var WHO_HC_M = rows([
		[0, 34.46, 1.27], [0.0192, 35.16, 1.221], [0.0383, 35.86, 1.168], [0.0575, 36.52, 1.168], [0.0767, 37.09, 1.168],
		[0.0958, 37.6, 1.168], [0.115, 38.06, 1.169], [0.1342, 38.48, 1.17], [0.1533, 38.87, 1.172],
		[0.1725, 39.24, 1.173], [0.1916, 39.58, 1.175], [0.2108, 39.9, 1.177], [0.23, 40.21, 1.179], [0.2491, 40.5, 1.182],
		[0.2875, 41.04, 1.187], [0.3258, 41.54, 1.193], [0.3641, 41.99, 1.199], [0.4025, 42.41, 1.205],
		[0.4408, 42.8, 1.211], [0.4791, 43.15, 1.217], [0.501, 43.34, 1.221], [0.5832, 43.98, 1.233],
		[0.668, 44.54, 1.245], [0.7502, 45, 1.256], [0.8323, 45.4, 1.267], [0.9172, 45.76, 1.276], [0.9993, 46.06, 1.285],
		[1.0842, 46.34, 1.292], [1.1663, 46.58, 1.3], [1.2512, 46.81, 1.307], [1.3333, 47.01, 1.314],
		[1.4155, 47.19, 1.32], [1.5003, 47.37, 1.326], [1.5825, 47.53, 1.332], [1.6674, 47.69, 1.338],
		[1.7495, 47.84, 1.344], [1.8344, 47.98, 1.35], [1.9165, 48.12, 1.356], [1.9986, 48.25, 1.361],
		[2.0014, 48.25, 1.361], [2.0835, 48.38, 1.367], [2.1656, 48.5, 1.372], [2.2505, 48.62, 1.378],
		[2.3326, 48.73, 1.383], [2.4175, 48.83, 1.388], [2.4997, 48.93, 1.393], [2.5845, 49.03, 1.398],
		[2.6667, 49.13, 1.403], [2.7488, 49.21, 1.407], [2.8337, 49.3, 1.411], [2.9158, 49.38, 1.416],
		[3.0007, 49.46, 1.42], [3.0828, 49.54, 1.424], [3.1677, 49.61, 1.428], [3.2498, 49.68, 1.432],
		[3.3347, 49.75, 1.436], [3.4168, 49.81, 1.439], [3.499, 49.87, 1.443], [3.5838, 49.94, 1.446],
		[3.666, 49.99, 1.449], [3.7509, 50.05, 1.453], [3.833, 50.11, 1.456], [3.9179, 50.16, 1.459], [4, 50.21, 1.462],
		[4.0821, 50.26, 1.465], [4.167, 50.31, 1.468], [4.2491, 50.36, 1.471], [4.334, 50.4, 1.474],
		[4.4162, 50.45, 1.477], [4.501, 50.49, 1.479], [4.5832, 50.54, 1.482], [4.668, 50.58, 1.484],
		[4.7502, 50.62, 1.487], [4.8323, 50.66, 1.489], [4.9172, 50.7, 1.492], [4.9993, 50.74, 1.494]
	]);
	var WHO_HC_F = rows([
		[0, 33.88, 1.184], [0.0192, 34.55, 1.166], [0.0383, 35.23, 1.145], [0.0575, 35.84, 1.158], [0.0767, 36.38, 1.169],
		[0.0958, 36.85, 1.18], [0.115, 37.27, 1.189], [0.1342, 37.66, 1.198], [0.1533, 38.02, 1.206],
		[0.1725, 38.35, 1.214], [0.1916, 38.67, 1.221], [0.2108, 38.97, 1.228], [0.23, 39.25, 1.235],
		[0.2491, 39.52, 1.241], [0.2875, 40.03, 1.253], [0.3258, 40.49, 1.264], [0.3641, 40.92, 1.274],
		[0.4025, 41.32, 1.283], [0.4408, 41.69, 1.291], [0.4791, 42.03, 1.299], [0.501, 42.21, 1.303],
		[0.5832, 42.83, 1.317], [0.668, 43.38, 1.329], [0.7502, 43.83, 1.338], [0.8323, 44.23, 1.346],
		[0.9172, 44.59, 1.353], [0.9993, 44.89, 1.359], [1.0842, 45.18, 1.364], [1.1663, 45.43, 1.368],
		[1.2512, 45.66, 1.372], [1.3333, 45.87, 1.375], [1.4155, 46.06, 1.378], [1.5003, 46.24, 1.381],
		[1.5825, 46.41, 1.384], [1.6674, 46.58, 1.387], [1.7495, 46.74, 1.389], [1.8344, 46.89, 1.391],
		[1.9165, 47.04, 1.393], [1.9986, 47.18, 1.396], [2.0014, 47.18, 1.395], [2.0835, 47.32, 1.397],
		[2.1656, 47.45, 1.399], [2.2505, 47.58, 1.401], [2.3326, 47.7, 1.403], [2.4175, 47.82, 1.405],
		[2.4997, 47.93, 1.406], [2.5845, 48.04, 1.407], [2.6667, 48.14, 1.409], [2.7488, 48.24, 1.41],
		[2.8337, 48.33, 1.411], [2.9158, 48.42, 1.412], [3.0007, 48.51, 1.413], [3.0828, 48.59, 1.414],
		[3.1677, 48.67, 1.414], [3.2498, 48.75, 1.415], [3.3347, 48.82, 1.416], [3.4168, 48.89, 1.416],
		[3.499, 48.96, 1.417], [3.5838, 49.03, 1.417], [3.666, 49.09, 1.418], [3.7509, 49.16, 1.419],
		[3.833, 49.22, 1.419], [3.9179, 49.28, 1.419], [4, 49.33, 1.42], [4.0821, 49.39, 1.42], [4.167, 49.44, 1.42],
		[4.2491, 49.49, 1.42], [4.334, 49.55, 1.421], [4.4162, 49.6, 1.421], [4.501, 49.65, 1.421], [4.5832, 49.69, 1.422],
		[4.668, 49.74, 1.422], [4.7502, 49.79, 1.422], [4.8323, 49.83, 1.422], [4.9172, 49.88, 1.423],
		[4.9993, 49.92, 1.423]
	]);
	// </WHO>

	// ─── WEIGHT (values of GenoTree, given there as French standards: source to be checked) ─────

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

	// ─── HEAD CIRCUMFERENCE AFTER 5 YEARS (WHO stops there: values of GenoTree, given as Nellhaus, source to be checked) ─────

	var HC_REFS_M = WHO_HC_M.concat([
	  { age: 6,    mean: 51.7, sd: 1.5 },
	  { age: 7,    mean: 52.1, sd: 1.5 },
	  { age: 8,    mean: 52.5, sd: 1.5 },
	  { age: 9,    mean: 52.8, sd: 1.5 },
	  { age: 10,   mean: 53.0, sd: 1.5 },
	  { age: 12,   mean: 53.6, sd: 1.5 },
	  { age: 14,   mean: 54.2, sd: 1.6 },
	  { age: 16,   mean: 54.8, sd: 1.6 },
	  { age: 18,   mean: 55.2, sd: 1.6 },
	]);

	var HC_REFS_F = WHO_HC_F.concat([
	  { age: 6,    mean: 50.6, sd: 1.4 },
	  { age: 7,    mean: 51.0, sd: 1.4 },
	  { age: 8,    mean: 51.3, sd: 1.4 },
	  { age: 9,    mean: 51.6, sd: 1.4 },
	  { age: 10,   mean: 51.9, sd: 1.4 },
	  { age: 12,   mean: 52.5, sd: 1.4 },
	  { age: 14,   mean: 53.2, sd: 1.4 },
	  { age: 16,   mean: 53.6, sd: 1.5 },
	  { age: 18,   mean: 53.8, sd: 1.5 },
	]);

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
	  height: { M: WHO_HEIGHT_M, F: WHO_HEIGHT_F },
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
