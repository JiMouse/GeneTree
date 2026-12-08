// Creates the family table, from the session copy if there is one.
var container = document.getElementById('dataTable');

//check if sessionStorage
var hotData = JSON.parse(sessionStorage.getItem('hotData'));
if (hotData !== undefined && hotData !== null) {
	load_hotData = hotData;
} else {
	load_hotData = myData;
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
	afterChange: function (change, source) {
		// save all data to local storge if the edit happens
		sessionStorage.setItem('hotData', JSON.stringify(this.getSourceData()));
	}
});
