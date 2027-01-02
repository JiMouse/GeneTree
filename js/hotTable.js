document.addEventListener("DOMContentLoaded", function() {

    var updatePartnersAndChildren_dialog;
    var updateHotDialog_title;

    var setter = false;

    // ---- family helpers ----
    function isZero(id) { return id === undefined || id === null || id === '' || String(id) === '0'; }
    function rowOf(rows, id) {
        if (isZero(id)) return -1;
        for (let j = 0; j < rows.length; j++) if (String(rows[j].IndivID) === String(id)) return j;
        return -1;
    }
    function childrenOf(rows, id) {
        let out = [];
        if (isZero(id)) return out;
        rows.forEach(function (r, j) { if (String(r.FathID) === String(id) || String(r.MothID) === String(id)) out.push(j); });
        return out;
    }
    // rows of the index case (proband, else the first row) and of all his/her ancestors
    function indexLine(rows) {
        let keep = {}, start = rows.findIndex(function (r) { return r.proband === true || r.proband === 'true'; });
        let stack = [start < 0 ? 0 : start];
        while (stack.length) {
            let j = stack.pop();
            if (j < 0 || j >= rows.length || keep[j]) continue;
            keep[j] = true;
            stack.push(rowOf(rows, rows[j].FathID), rowOf(rows, rows[j].MothID));
        }
        return keep;
    }
    function personLabel(r) { return (r.Name && String(r.Name).trim() !== '' ? r.Name : 'Id. ' + r.IndivID); }
    function fill(text, values) {
        Object.keys(values).forEach(function (k) { text = String(text).split('{' + k + '}').join(values[k]); });
        return text;
    }
    // The sex of a person just changed in these rows: his/her partners get the other sex, and the children's
    // Father / Mother are swapped. Returns the names of the people changed.
    // Also used by "Fiche détaillée" (js/indexWidgets.js).
    function changeSexInRows(rows, row) {
        let me = rows[row], sex = me.Sex, touched = [];
        if (sex !== 'M' && sex !== 'F') return touched;
        let kids = childrenOf(rows, me.IndivID);
        kids.forEach(function (k) {
            let otherId = String(rows[k].FathID) === String(me.IndivID) ? rows[k].MothID : rows[k].FathID,
                p = rowOf(rows, otherId);
            if (p >= 0 && rows[p].Sex === sex) {
                rows[p].Sex = (sex === 'M' ? 'F' : 'M');
                if (touched.indexOf(personLabel(rows[p])) < 0) touched.push(personLabel(rows[p]));
            }
        });
        kids.forEach(function (k) {
            let f = rowOf(rows, rows[k].FathID), m = rowOf(rows, rows[k].MothID);
            if (f >= 0 && m >= 0 && rows[f].Sex === rows[m].Sex) return;        // two women, two men
            if ((f >= 0 && rows[f].Sex === 'F') || (m >= 0 && rows[m].Sex === 'M')) {
                let t = rows[k].FathID; rows[k].FathID = rows[k].MothID; rows[k].MothID = t;
                touched.push(personLabel(rows[k]));
            }
        });
        return touched;
    }
    function confirmSexChange(rows, row, touched, onContinue, onCancel) {
        confirmTableUpdate(lang.updatePartnersAndChildren_title,
            fill(lang.sexChange_dialog, {name: personLabel(rows[row]), list: touched.join(', ')}), onContinue, onCancel);
    }
    window.changeSexInRows = changeSexInRows;
    window.confirmSexChange = confirmSexChange;
    // rows created by pasting from Excel get what rows created by the tool have
    function fillPastedRows(changes) {
        let rows = hot.getSourceData(), famID = (rows[0] && !isZero(rows[0].FamID)) ? rows[0].FamID : '1', batch = [], seen = {};
        changes.forEach(function (c) {
            let r = c[0];
            if (seen[r] || !rows[r]) return;
            seen[r] = true;
            let x = rows[r];
            if ((x.FamID === null || x.FamID === undefined || x.FamID === '') && (!isZero(x.IndivID) || (x.Name && x.Name !== ''))) {
                batch.push([r, 'FamID', famID]);
                if (x.Affected === null || x.Affected === undefined || x.Affected === '') batch.push([r, 'Affected', '1']);
                if (x.Deceased === null || x.Deceased === undefined || x.Deceased === '') batch.push([r, 'Deceased', '0']);
            }
        });
        if (batch.length) hot.setDataAtRowProp(batch, 'GeneTree.defaults');
    }

    hot.addHook('afterChange',  //update age and yob if alive
        function(changes, source) {
            if (changes != null && source === 'CopyPaste.paste') fillPastedRows(changes);
            if(changes != null) {
                col = changes[0][1];
                var deceasedIndex = 5;
                row = changes[0][0];
                dead = this.getSourceDataAtCell(row, deceasedIndex);
                if((source == 'edit') && (changes.length == 1)) {
                    if ((col == 'Age' || col == 'Yob') && (dead != 1)) {
                        newValue = changes[0][3];
                        if(newValue=="" || newValue==null) {return;}
                        // not an age, not a year of birth ("2015" in Âge, "2030" in Ddn): the cell is marked, nothing is worked out from it
                        if (col == 'Age' ? isBadAge(newValue) : isBadBirthCell(newValue)) {return;}
                        var typedId = this.getDataAtRowProp(row, 'IndivID'), otherValue = this.getDataAtRowProp(row, col == 'Age' ? 'Yob' : 'Age');
                        // "45" beside 1981, the birthday to come: both kept
                        if (!setter && !this.getDataAtRowProp(row, 'dbirth') && typedTogether(typedId, col == 'Age' ? 'age' : 'yob', newValue, otherValue)) {
                            rememberAgeTyped(typedId, col == 'Age' ? 'age' : 'yob', newValue, otherValue);
                            this.setDataAtRowProp(row, 'yob_from_age', undefined, 'GeneTree.age');
                            if (col == 'Age') this.setDataAtRowProp(row, 'age_approx', undefined, 'GeneTree.age');
                            return;
                        }
                        if (!setter) {
                            rememberAgeTyped(typedId, col == 'Age' ? 'age' : 'yob', newValue);
                            this.setDataAtRowProp(row, 'yob_from_age', col == 'Age' && !this.getDataAtRowProp(row, 'dbirth') ? String(new Date().getFullYear() - newValue) : undefined, 'GeneTree.age');
                            // "1970" alone: 57 this year, or 56 before the birthday. An age typed, or a full date, is exact
                            this.setDataAtRowProp(row, 'age_approx', col == 'Yob' && !this.getDataAtRowProp(row, 'dbirth') ? ageFromYear(newValue) : undefined, 'GeneTree.age');
                        }
                        // full date of birth known: its age today changes nothing; another age replaces the
                        // date by a year (dbirth emptied with it: js/main.js, birthCellChanges)
                        let dbirth = this.getDataAtRowProp(row, 'dbirth');
                        if (col == 'Age' && dbirth) {
                            let b = readBirthDate(dbirth);
                            if (!b || String(b.age) !== String(newValue)) this.setDataAtRowProp(row, 'Yob', new Date().getFullYear() - newValue);
                            return;
                        }
                        var today = new Date();
                        var y = today.getFullYear();
                        if (!setter) {
                                setter = true;
                            if(col == 'Age'){
                                let value = y-newValue
                                this.setDataAtRowProp(row, 'Yob', value)

                            }else {
                                let value = y-newValue
                                this.setDataAtRowProp(row, 'Age', value)
                            }
                        } else {
                            setter = false;
                        }
                    }
                    if (col == 'Deceased') {
                        let me = this.getSourceData()[row], change = deathChanges(dead == 1, {age: me.Age, yob: me.Yob, dbirth: me.dbirth}, ageTyped[me.IndivID]);
                        if ('age' in change) this.setDataAtRowProp(row, 'Age', change.age, 'GeneTree.death');
                        if ('yob' in change) this.setDataAtRowProp(row, 'Yob', change.yob, 'GeneTree.death');
                        if (change.age && !me.dbirth) this.setDataAtRowProp(row, 'age_approx', change.age, 'GeneTree.death');
                    }
                    if (col == "Age1" || col == "Age2" || col == "Age3" || ((col == 'Age') && (dead == 1))) {
                        // calculate age from year for disease or if dead
                        //add Setter
                        let c=(col == "Age1" ? 10 : (col == "Age2" ? 12 : 14))
                        newValue = changes[0][3];
                        let y = this.getDataAtRowProp(row, 'Yob');
                        // the year typed is kept for the clinical history; an age typed gives none
                        let ill = col == 'Age' ? '' : this.getDataAtRowProp(row, col.replace('Age', 'Disease')), yearKey = ill + '_diagnosis_year';
                        // (the age written below in the place of the year comes back here: the year stays)
                        if (ill && !(yearsTyped(changes[0][2]) && diagnosisAge(changes[0][2], y).value === String(newValue))) {
                            let given = diagnosisAge(newValue, y).error ? undefined : yearsTyped(newValue);
                            if (given !== this.getSourceData()[row][yearKey]) this.setDataAtRowProp(row, yearKey, given, 'GeneTree.age');
                        }
                        if (parseInt(newValue) > 150) {
                            let value = (col == 'Age' ? (parseInt(y) ? String(newValue-y) : newValue) : diagnosisAge(newValue, y).value);
                            if(!(parseInt(value) > 150)) {
                                this.setDataAtRowProp(row, col, value);
                                hot.setCellMeta(row, c, 'className', 'htCenter htMiddle helvetica white');
                                hot.render()
                            } else {
                                // alert(lang.alert_noAge);
                                hot.setCellMeta(row, c, 'className', 'htCenter htMiddle helvetica red');
                                hot.render()
                            }
                        } else {
                            hot.setCellMeta(row, c, 'className', 'htCenter htMiddle helvetica white');
                            hot.render()
                        }                    
                    }
                    if (col == "Sex") { // partners get the other sex; children: Father = the man, Mother = the woman
                        let rows = JSON.parse(JSON.stringify(hot.getSourceData())), oldSex = changes[0][2];
                        if (rows[row].Sex === oldSex) return;
                        let touched = changeSexInRows(rows, row);
                        if (!touched.length) return;
                        confirmSexChange(rows, row, touched,
                            function () { hot.loadData(rows); },
                            function () { hot.setDataAtRowProp(row, 'Sex', oldSex, 'GeneTree.cancel'); });
                    }
                }
            }
        }
    );
    // a year of diagnosis that waited for the year of birth ("2001"): its age, once the year of birth is there; and its age again when the
    // year of birth is another one (diagnosisAgesAgain, js/main.js)
    hot.addHook('afterChange', function (changes, source) {
        if (!changes || /^UndoRedo/.test(source)) return;
        let batch = [], rows = this.getSourceData();
        changes.forEach(function (c) {
            if (c[1] !== 'Yob' || !rows[c[0]] || isBadBirthCell(rows[c[0]].Yob)) return;
            colsAges.forEach(function (k) {
                if (!isDiagnosisYear(rows[c[0]][k])) return;
                let read = diagnosisAge(rows[c[0]][k], rows[c[0]].Yob);
                if (read.error || read.value === String(rows[c[0]][k])) return;
                let ill = rows[c[0]][k.replace('Age', 'Disease')], year = yearsTyped(rows[c[0]][k]);
                batch.push([c[0], k, read.value]);
                if (ill && year) batch.push([c[0], ill + '_diagnosis_year', year]);
            });
            if (String(c[2]) === String(c[3])) return;
            let again = diagnosisAgesAgain(rows[c[0]]);
            Object.keys(again).forEach(function (k) { batch.push([c[0], k, again[k]]); });
        });
        if (batch.length) hot.setDataAtRowProp(batch, 'GeneTree.defaults');
    });
    // a question the patient left open ("cancer : sans réponse"), answered in the table: taken off the comment
    hot.addHook('afterChange', function (changes, source) {
        if (!changes || /^UndoRedo/.test(source)) return;
        let rows = this.getSourceData(), batch = [], seen = {};
        changes.forEach(function (c) {
            let r = rows[c[0]];
            if (seen[c[0]] || !r || !/^(?:Disease\d|phenotype|no_disease|no_cancer)$/.test(c[1])) return;
            seen[c[0]] = true;
            let left = answeredComment(r);
            if (left !== r.comment) batch.push([c[0], 'comment', left]);
        });
        if (batch.length) hot.setDataAtRowProp(batch, 'GeneTree.defaults');
    });
    hot.addHook('beforeRemoveRow', // a person with children: their descendants (and partners left alone) go too, after confirmation
        function(index, amount, physicalRows, source) {
            let rows = JSON.parse(JSON.stringify(hot.getSourceData())),
                line = indexLine(rows),
                selected = (physicalRows && physicalRows.length ? physicalRows : [index]).slice();

            // the index case and his/her ancestors cannot be deleted: the pedigree could no longer be drawn
            let blocked = selected.filter(function (j) { return line[j]; });
            if (blocked.length) {
                alert(fill(lang.removeIndexLine_alert, {name: blocked.map(function (j) { return personLabel(rows[j]); }).join(', ')}));
                return false;
            }

            // descendants of the deleted person(s)
            let remove = {};
            selected.forEach(function (j) { remove[j] = true; });
            let queue = selected.slice();
            while (queue.length) {
                let j = queue.shift();
                childrenOf(rows, rows[j].IndivID).forEach(function (k) {
                    if (!remove[k] && !line[k]) { remove[k] = true; queue.push(k); }
                });
            }
            // partners with no parents in the table, all of whose children are deleted
            let more = true;
            while (more) {
                more = false;
                rows.forEach(function (r, p) {
                    if (remove[p] || line[p]) return;
                    let kids = childrenOf(rows, r.IndivID);
                    if (kids.length && isZero(r.FathID) && isZero(r.MothID) && kids.every(function (k) { return remove[k]; })) {
                        remove[p] = true; more = true;
                    }
                });
            }
            let extra = Object.keys(remove).map(Number).filter(function (j) { return selected.indexOf(j) < 0; });
            if (!extra.length) return; // nobody else concerned: deleted as usual

            // nothing is deleted until "Continue"
            let kept = rows.filter(function (r, j) { return !remove[j]; });
            confirmTableUpdate(lang.removePartnersAndChildren_title,
                fill(lang.removeBranch_dialog, {
                    name: selected.map(function (j) { return personLabel(rows[j]); }).join(', '),
                    list: extra.map(function (j) { return personLabel(rows[j]); }).join(', ')}),
                function () { hot.replaceData(kept); },
                function () {});
            return false;
        }
    )

    // keep the copy of the table saved in the session up to date after deleting or adding rows
    function saveSession() { sessionStorage.setItem('hotData', JSON.stringify(hot.getSourceData())); }
    hot.addHook('afterRemoveRow', saveSession);
    hot.addHook('afterCreateRow', saveSession);

    // the clinical history follows the table, without clicking "Régénérer le texte"
    // (not while the user is editing the text: see storyEdited, main.js)
    ['afterChange', 'afterRemoveRow', 'afterCreateRow', 'afterRowMove'].forEach(function (h) { hot.addHook(h, autoStory); });
    // Ctrl+Z, Ctrl+Y just after a button that adds someone: the focus is still on the button
    $('.gt-tb-add').on('keydown', 'button', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || !/^[zy]$/i.test(e.key)) return;
        e.preventDefault();
        if (/^y$/i.test(e.key) || e.shiftKey) hot.redo(); else hot.undo();
    });
    $(document).on('input', '#story', function () { storyEdited = true; });
    autoStory();

    // dialog: Continue / Cancel (also used to delete a person from the drawing, js/pedigree.js)
    window.gtConfirm = function (title, message, onContinue, onCancel) { confirmTableUpdate(title, message, onContinue, onCancel || function () {}); };
    function confirmTableUpdate(title, message, onContinue, onCancel) {
        let d = $('<div class="msgDialog" style="white-space: pre-line"></div>').text(message);
        d.dialog($.extend({}, updatePartnersAndChildren_dialog_param, {
            autoOpen: true, title: title,
            buttons: [
                {text: lang.continue, click: function () { $(this).dialog('close'); onContinue(); }},
                {text: lang.cancel, click: function () { $(this).dialog('close'); onCancel(); }}
            ],
            close: function () { $(this).dialog('destroy').remove(); }
        }));
        $(".ui-dialog-buttonset .ui-button").addClass('custom-btn');
    }

    //create reset_dialog
    var updatePartnersAndChildren_dialog_param;
    updatePartnersAndChildren_dialog_param = {
        autoOpen: false,
        title: updateHotDialog_title,
        resizable: false,
        height: "auto",
        width: 420,
        modal: true,
        classes: {
            "ui-dialog": "custom-background",
            "ui-dialog-titlebar": "custom-theme",
            "ui-dialog-title": "custom-theme text-center",
            // "ui-dialog-titlebar-close":"custom-btn",
            "ui-dialog-content": "custom-background",
            "ui-dialog-buttonpane": "custom-background"
        },
        buttons: [{
            text: lang.continue,
            click: function () {
                hot.loadData(obj);
                // loadFromHot();
                $(this).dialog( "close" );
            },
        }, {
            text: lang.cancel,
            click: function () {
                $(this).dialog( "close" );
                return;
            },
        }],
    }
    $(".ui-dialog-buttonset .ui-button").addClass('custom-btn');

    //add hook before row manual moving to let index in the first row
    hot.addHook('beforeRowMove',  //update dataset
        function(movedRows, finalIndex, dropIndex, movePossible, orderChanged, source) {
            if(dropIndex !== undefined && finalIndex=='0'){									
                alert(lang.index_first_row)
                return false;
            }
        }
    );

    //add hook after row manual moving
    hot.addHook('afterRowMove',  //update dataset
        function(movedRows, finalIndex, dropIndex, movePossible, orderChanged, source) {
            if(dropIndex !== undefined){									
                // load data
                let myDeepClone = JSON.stringify(hot.getSourceData());
                arr = JSON.parse(myDeepClone)
                
                for (let j = 0; j < movedRows.length; j++) {
                    array_move(arr, movedRows[j], finalIndex+j);
                }

                //load data back
                hot.replaceData(arr);
            }
        }
    );

    //Debug to add rendering on load
    hot.updateSettings({
        cells: function (row, col, prop) {
            isDiseaseProp = function(val) {return prop == val};
            if (colsDiseases.some(isDiseaseProp)) {
                var cellProperties = {};
                cellProperties.renderer = autRenderer;
                return cellProperties;
            }
            if(prop=="Option") {
                var cellProperties = {};
                cellProperties.source = optionList();
                return cellProperties;
            }
        },
        columns: colsOnco,
        colHeaders: cols_headerOnco
    });

});

function array_move(arr, fromIndex, toIndex) {
    var element = arr[fromIndex];
    arr.splice(fromIndex, 1);
    arr.splice(toIndex, 0, element);
}

$(document).ready(function(){
        //add popup div to select cancer type
    // define variable
    var selectedRow;
    var selectedColumn;
    var dialogCancerList;
    var hotSelectedTable;

    // the name of a disease in the list: "maladie d'Alzheimer", and nothing of a file read as HTML
    function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

    // define cancerList dialog form
    dialogCancerList = $( "#cancerList" ).dialog({
        autoOpen: false,        
        closeOnEscape: true,
        classes: {
            "ui-dialog": "custom-background",
            "ui-dialog-titlebar": "custom-theme",
            "ui-dialog-title": "custom-theme text-center",
            "ui-dialog-content": "custom-background",
            "ui-dialog-buttonpane": "custom-background"
        },
        width: ($(window).width() > 400 ? 250 : $(window).width()- 30),
        maxHeight: 700
    })

    $(".ui-dialog-buttonset .ui-button").addClass('custom-btn');
    
    // on radio click
    $(document).on("click","input[name='cancerListradio']", function(){     
        let cancerType = $('input[name="cancerListradio"]:checked').val();        
        updateDiseasecol(hotSelectedTable, selectedRow, selectedColumn, cancerType);
        dialogCancerList.dialog( "close" );
    });

    //on 'OK' click, add other value
    $(document).on("click","#validOtherCancer", function() {
        cancerType = $('#other_cancer').val().trim();
        if (cancerType === '') { dialogCancerList.dialog( "close" ); return; }   // nothing typed: the cell unchanged
        updateDiseasecol(hotSelectedTable, selectedRow, selectedColumn, siteTyped(cancerType));
        dialogCancerList.dialog( "close" );
    });
    // "Localisation du cancer": "sein" alone is the cancer of the list
    function siteTyped(text) {
        let onco = document.getElementById('myCheckOnco');
        return onco && onco.checked && window.cancerIdOf && cancerIdOf('cancer ' + text) ? 'cancer ' + text : text;
    }

    // The list opens as soon as a disease cell is selected: what is typed then is the disease, as in any other cell. The
    // focus is in "Autre" (with a mouse; on a touch screen its keyboard would hide the list). It was on the first cancer:
    // the first letters were lost, and the space bar chose "Cancer du sein".
    // Enter and Tab: what is typed is written (nothing typed: the cell unchanged), then the cell below / beside.
    // Arrows: from one cancer to the next, without choosing; Space or Enter chooses.
    function leaveList(typed, dRow, dCol) {
        dialogCancerList.dialog("close");
        if (typed) hotSelectedTable.setDataAtRowProp(selectedRow, selectedColumn, siteTyped(typed));
        let columns = hotSelectedTable.settings.columns.map(function (c) { return c.data; });
        let row = Math.max(0, Math.min(hotSelectedTable.countRows() - 1, selectedRow + dRow));
        hotSelectedTable.selectCell(row, columns[Math.max(0, columns.indexOf(selectedColumn) + dCol)]);
        if (!dialogCancerList.dialog("isOpen")) hotSelectedTable._focus();
    }
    dialogCancerList.on("keydown", function (e) {
        let field = document.getElementById('other_cancer'), inField = e.target === field;
        let radios = dialogCancerList.find('input[name="cancerListradio"]').get(), at = radios.indexOf(e.target);
        // copy, cut, undo, redo: those of the table while nothing is typed
        if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[cxzy]$/i.test(e.key) && !field.value) {
            dialogCancerList.dialog("close");
            hotSelectedTable._focus();
            hotSelectedTable._gridKey(e.originalEvent);
        } else if (e.key === 'Enter' && (inField || at >= 0)) {
            e.preventDefault();
            if (at >= 0) radios[at].click();
            else if (field.value.trim()) leaveList(field.value.trim(), 0, 1);
            else leaveList('', 1, 0);
        } else if (e.key === 'Tab' && inField) {
            e.preventDefault(); e.stopPropagation();
            leaveList(field.value.trim(), 0, e.shiftKey ? -1 : 1);
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (inField || at >= 0) && radios.length) {
            e.preventDefault();
            let step = e.key === 'ArrowDown' ? 1 : -1;
            radios[at < 0 ? (step > 0 ? 0 : radios.length - 1) : (at + step + radios.length) % radios.length].focus();
        } else if (inField && !field.value && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
            leaveList('', 0, e.key === 'ArrowLeft' ? -1 : 1);
        } else if (inField && !field.value && e.key === 'Delete') {
            $('#removeDisease').click();
        } else if (at >= 0 && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            field.focus();      // a letter typed on the list goes in "Autre"
        }
    });

    // cells pasted from Excel: in the table, from the selected cell
    dialogCancerList.on("paste", function (e) {
        let field = document.getElementById('other_cancer'), clip = e.originalEvent.clipboardData;
        if (!clip || (e.target === field && field.value) || !clip.getData('text/plain')) return;
        hotSelectedTable._paste(e.originalEvent);
        dialogCancerList.dialog("close");       // the cells pasted, selected, open it again
        hotSelectedTable._focus();
    });

    //remove the disease of the selected cell, with its age at diagnosis (one undo step)
    $(document).on("click","#removeDisease", function(e) {
        e.preventDefault();
        let age = selectedColumn.replace('Disease', 'Age');
        hotSelectedTable.setDataAtRowProp([[selectedRow, selectedColumn, ''], [selectedRow, age, '']], 'edit');
        $('input[name="cancerListradio"]:checked').prop('checked', false);
        hotSelectedTable.selectCell(selectedRow, selectedColumn); // reopens the list: close it after
        dialogCancerList.dialog( "close" );
    });

    function updateDiseasecol(hotSelectedTable, row, column, cancerType) {
        if(cancerType != undefined) {
            hotSelectedTable.setDataAtRowProp(row, column, cancerType);
            $('input[name="cancerListradio"]:checked').prop('checked', false);
            hotSelectedTable.selectCell(row, column);
        }
    }
    hot.addHook('afterSelectionEndByProp',
        function(row, column, preventScrolling) {
            let checkBoxHPO = document.getElementById("myCheckHPO");
            let checkBoxOnco = document.getElementById("myCheckOnco");
            let dialogCancerListTitle;
            selectedRow = row;
            selectedColumn = column
            if(selectedColumn == "Disease1" || selectedColumn == "Disease2" || selectedColumn == "Disease3") {
                hotSelectedTable =  this;
                let current = this.getDataAtRowProp(row, column);
                let removeButton = (current != '' && current != null)
                    ? "<div class='text-center' style='margin-bottom: 8px'>"
                    +     "<button type='button' id='removeDisease' class='btn btn-default btn-sm'>"
                    +         "<span class='fa fa-trash'></span> " + lang.removeDisease
                    +     "</button>"
                    + "</div>"
                    : '';
                if (checkBoxHPO.checked == true) { // HPO mode: the phenotype window
                    preventScrolling.value = true;
                    GeneTreePhenotypeUI.openForRow(row);
                    return;
                }
                var html_cancerListDialog =
                "<form>"
                +    "<fieldset>"

                $.each(diseases, function(k) {
                    let disease_name = capitaliseFirstLetter(cleanDiseaseText(diseases[k]));

                    html_cancerListDialog += 
                            "<div class='form-check'>"
                    +            "<label class='form-check-label font-normal'>"
                    +                "<input type='radio' class='form-check-input' name='cancerListradio'"
                    +                    "value='" + esc(diseases[k]) + "'" + "> " + esc(disease_name)
                    +            "</label>"
                    +        "</div>"
                });

                html_cancerListDialog += "<br>"
                + "<div class='row'>"
                +       "<div class='form-check col-md-8'>"
                +            "<label class='form-check-label font-normal'>"
                +               "<input type='text' id='other_cancer' autocomplete='off' class='form-control'"
                +						"aria-invalid='false' placeholder='" + esc(lang.disease_list_other) + "'>"
                +            "</label>"
                +        "</div>"
                +        "<div col-md-4>"
                +           "<label class='btn btn-primary'>"
                +               "<input id='validOtherCancer' type='button' style='display: none;'/>OK"
                +           "</label>"
                +       "</div>"
                + "</div>"
                +  "</fieldset>"
                + "</form>"
                dialogCancerListTitle = lang.disease_list_cancer;
                dialogWidth = '260';
                if(checkBoxOnco.checked != true) dialogCancerListTitle = lang.disease_list_title;
                dialogCancerList.dialog( "option", "title", dialogCancerListTitle);
                dialogCancerList.dialog( "option", "width", dialogWidth);
                dialogCancerList.dialog("option", "close", function() {
                    dialogCancerList.dialog('close');
                }
                );
        
                dialogCancerList.html(removeButton + html_cancerListDialog);
                dialogCancerList.dialog('open');
                if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) $('#other_cancer').trigger('focus');
            }
            preventScrolling.value = true;
        }
    );
})
