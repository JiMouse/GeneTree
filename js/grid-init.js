// Creates the family table, from the session copy if there is one.
var container = document.getElementById('dataTable');

//check if sessionStorage
var hotData = JSON.parse(sessionStorage.getItem('hotData'));
if (hotData !== undefined && hotData !== null) {
	load_hotData = hotData;
} else {
	// a copy: the names typed would otherwise be written in the template too, and hidden from the drawing as names GeneTree gave
	load_hotData = JSON.parse(JSON.stringify(myData));
}

var hot = new DataGrid(container, {
	data: load_hotData,
	rowHeaders: true,//false
	colHeaders: cols_headerOnco,
	columns: colsOnco,
	// colWidths: [60,60,60,60,60,65,60,60,65,60,80,60,80,60,80,100],
	filters: true,
	dropdownMenu: true,
	className: 'htCenter htMiddle helvetica',
	contextMenu: true,
	outsideClickDeselects: false,
	persistentState: true,
	preventOverflow: 'vertical',
	undo: true,
	width: '100%',
	height: '400px', //auto 400px 100%
	manualRowMove: true,
	rowHeights: 24,
	rowHeaderWidth: 20,
	licenseKey: 'non-commercial-and-evaluation',
	// the Name cells of the index case's father (blue) and mother (pink), easy to find in the table
	cellClass: function (row, prop, rows) {
		// an age at diagnosis above the age of the person (age at death if deceased)
		if (/^Age\d+$/.test(prop))
			return rows[row] && (diagnosisAboveAge(rows[row][prop], rows[row].Age).length || isDiagnosisYear(rows[row][prop])) ? 'gt-dx-over-age' : '';
		if (prop === 'Age') return rows[row] && isBadAge(rows[row].Age) ? 'gt-dx-over-age' : '';
		if (prop === 'Yob') return rows[row] && isBadBirthCell(rows[row].Yob) ? 'gt-dx-over-age' : '';
		if (prop === 'comment') return 'gt-comment';
		if (prop !== 'Name') return '';
		let index = rows.find(function (r) { return r && (r.proband === true || r.proband === 'true'); }) || rows[0];
		let me = rows[row];
		if (!index || !me || me === index || me.IndivID === undefined || me.IndivID === null || String(me.IndivID) === '0') return '';
		if (String(me.IndivID) === String(index.FathID)) return 'gt-index-father';
		if (String(me.IndivID) === String(index.MothID)) return 'gt-index-mother';
		return '';
	},
	cellTitle: function (row, prop, rows) {
		if (prop === 'comment') return rows[row] && String(rows[row].comment || '').length > 40 ? String(rows[row].comment) : '';		// cut in the cell
		if (/^Age\d+$/.test(prop) && rows[row] && diagnosisAboveAge(rows[row][prop], rows[row].Age).length)
			return lang.ui_v_dx_age;
		if (/^Age\d+$/.test(prop) && rows[row] && isDiagnosisYear(rows[row][prop])) return lang.ed_dx_needs_yob;
		if (prop === 'Age' && rows[row] && isBadAge(rows[row].Age)) return lang.ui_v_age;
		if (prop === 'Yob' && rows[row] && isBadBirthCell(rows[row].Yob)) return /^\s*-?\d+\s*$/.test(String(rows[row].Yob)) ? lang.ui_v_yob : lang.ui_v_ddn;
		return '';
	},
	afterChange: function (change, source) {
		// save all data to local storge if the edit happens
		sessionStorage.setItem('hotData', JSON.stringify(this.getSourceData()));
	}
});
