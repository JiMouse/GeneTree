//set global variables
var i;

// The status column of a PED file: 2 affected, 1 unaffected, 0 unknown (the table's own "Affected" is always 1). Affected:
// a disease of the table, a sign present or a confirmed disease of the phenotype. Unaffected: said in the record ("Pas de
// maladie connue", "Exploré, bilan normal", family.saidHealthy). Unknown: the others, and suspected diseases only
// ("Syndrome Kabuki (?)"): nothing entered does not mean healthy.
function pedStatus(row) {
    var filled = function (v) { return v !== undefined && v !== null && String(v).trim() !== ''; };
    var names = [1, 2, 3].map(function (i) { return row['Disease' + i]; }).filter(filled);
    Object.keys(row).forEach(function (k) { if (/_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age' && row[k] !== null && row[k] !== undefined) names.push(k.replace(/_diagnosis_age$/, '')); });
    var ph = row.phenotype || {}, hpo = ph.hpo || [], diseases = ph.diseases || [];
    var suspected = function (n) { return /\(\?\)\s*$/.test(n); };
    if (names.some(function (n) { return !suspected(n); }) || hpo.some(function (h) { return h.status === 'present'; }) ||
        diseases.some(function (d) { return d.status === 'confirmed'; })) return '2';
    return names.length || diseases.some(function (d) { return d.status === 'suspected'; }) || !family.saidHealthy(row) ? '0' : '1';
}

// The family of a row: its own FamID, else that of the others (a person added on the drawing has none before the table is typed in)
function familyIdOf(rows) {
    var first = rows.filter(function (r) { return r && r.FamID !== undefined && r.FamID !== null && String(r.FamID).trim() !== ''; })[0];
    return first ? String(first.FamID) : '1';
}

// The rows of a PED file: each has its family, and an adopted child has no parents there (a PED says the genetic ones, 0: not known)
function pedRows(rows) {
    var famid = familyIdOf(rows);
    return rows.map(function (r) {
        var o = Object.assign({}, r), adopted = optionKind(r.Option) === 'adopted_in';
        if (o.FamID === undefined || o.FamID === null || String(o.FamID).trim() === '') o.FamID = famid;
        ['FathID', 'MothID'].forEach(function (k) { if (adopted || o[k] === undefined || o[k] === null || o[k] === '') o[k] = '0'; });
        return o;
    });
}

function JSONToPEDConvertor(JSONData, toKeep) {
    var arrData = typeof JSONData != 'object' ? JSON.parse(JSONData) : JSONData,
        CSV = '',   
        row = "",
        fileName = datedName('GeneTree_ped_') + '.ped';
    
    // keep only the toKeep columns, in the order of toKeep (as lodash's _.pick did)
    var subsets = arrData.map(function(elm) {
        var o = {};
        toKeep.forEach(function(k) { o[k] = elm[k] === undefined || elm[k] === null ? '' : elm[k]; });      // a column is never skipped
        if (toKeep.indexOf('Affected') >= 0) o.Affected = pedStatus(elm);
        return o;
    });
    var arrData = subsets

    // Adding each rows of the table and convert in column 'Sex' M to 1 and F to 2
    for (var i = 0; i < arrData.length; i++) {
        var row = "";
        for (var index in arrData[i]) {
            if (index == 'Sex') {
                var sex = (arrData[i]['Sex'] == 'M' ? '1' : (arrData[i]['Sex'] == 'F' ? '2' : '0'));   // 0: unknown
                arrData[i]['Sex'] = sex;
            }; //replace sex
            row += arrData[i][index] + '\t';
        }
        row = row.slice(0, -1);
        CSV += row + '\r\n';
    }

    if (CSV == '') {
        alert("Invalid data");
        return;
    }        

    // Downloading the new generated csv.
    // For IE >= 9
    if(window.navigator.msSaveOrOpenBlob) {
        var fileData = [CSV];
        blobObject = new Blob(fileData);
        window.navigator.msSaveOrOpenBlob(blobObject, fileName);
    } else { 
    // For Chome/Firefox/Opera
        var uri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(CSV);
        var link = document.createElement("a");    
        link.href = uri;
        link.style = "visibility:hidden";
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }   
}

// "Conducteur/trice obligatoire" of the families saved before 2027: a carrier (Bennett 2022 has one kind). -> the row
function oneKindOfCarrier(row) {
    if (row && 'obligate' in row) {
        if (row.obligate === true || row.obligate === 'true' || row.obligate == 1) row.carrier = true;
        delete row.obligate;
    }
    return row;
}

function FormatToDrawing(JSONData, UpdateLevel=true) {
    var obj = typeof JSONData != 'object' ? JSON.parse(JSONData) : JSONData

    // Update key and format the rows for the drawing
    var new_key = ['famid','display_name','name','father','mother','sex', 'affected', 'status','yob','age'],
        old_key  = ['FamID','Name','IndivID','FathID','MothID','Sex', 'Affected', 'Deceased','Yob', 'Age'];

    for (var i = 0; i < obj.length; i++) {
        UpdateKeys(obj, i, old_key, new_key);
        UpdateFields(obj, i);
        oneKindOfCarrier(obj[i]);
        // the numbers of the people as text, whatever the file or the patient's questionnaire gave: compared with ===
        // from here on (8 is not '8': the children of a person numbered 8 had no line to their parents)
        ['name', 'father', 'mother'].forEach(function (k) { if (typeof obj[i][k] === 'number') obj[i][k] = String(obj[i][k]); });
    };
    obj = checkNoChildren(obj);

    checkLoop(obj);

    if (UpdateLevel) {
        UpdateLevels(obj);

        // adjust position of mother and father to avoid crossing branches
        //get index of mother and father of person 1, or of the index case when nobody has this number (a CanRisk file)
        let at = getRowByName(obj, 1);
        if(at === undefined) at = getIndexRow(obj);
        let person = obj[at === undefined ? 0 : at] || {},
            fatherID = person.father,
            motherID = person.mother,
            fatherIndex = getRowByName(obj, fatherID),
            motherIndex = getRowByName(obj, motherID);
        
        //move rows with the lower index
        if(Math.abs(fatherIndex-motherIndex)>1) {
            if(fatherIndex > motherIndex) {
                var movedRow=motherIndex,
                    finalRow=fatherIndex;
            }else{
                var movedRow=fatherIndex,
                    finalRow=motherIndex;
            }
            array_move(obj, movedRow, finalRow);
        }
    }
    return obj;
}

// "SansEnfant" (Option column): a couple with no children (Bennett). It is not a person: the row
// is a child of the couple, so that the couple exists in the file, drawn as a line under the couple
// ending with a bar, with no symbol. It is left out of the clinical history and of the exports.
function isNoChildrenOption(value) {
    var v = String(value == null ? '' : value).trim().toLowerCase();
    return v !== '' && (v === 'sansenfant' || v === 'sans enfant' || v === 'no children' || v === 'nochildren'
        || (typeof lang !== 'undefined' && lang.no_children && v === String(lang.no_children).toLowerCase())
        || isInfertilityOption(v));
}
// "Infertilité": the same row, for a couple with no children because of an infertility (Bennett 2022, figure 3: two bars)
function isInfertilityOption(value) { return /^(infertilité|infertilite|infertility)$/i.test(String(value == null ? '' : value).trim()); }

// someone among his or her own ancestors (a wrong Id. in the columns Père / Mère): told by name, not drawn
function checkLoop(obj) {
    var parents = {}, done = {};
    obj.forEach(function (p) { parents[p.name] = [p.father, p.mother].filter(Boolean); });
    function climb(name, below) {
        if (below[name]) throw new Error('own_ancestor:' + name);
        if (done[name] || !parents[name]) return;
        below[name] = true;
        parents[name].forEach(function (n) { climb(n, below); });
        delete below[name];
        done[name] = true;
    }
    obj.forEach(function (p) { climb(p.name, {}); });
}

// data of the drawing: a "SansEnfant" row must have both parents and no child of its own; when the
// couple has children after all, or two such rows, the bar is not drawn (or drawn once)
function checkNoChildren(obj) {
    if (!obj.some(function (p) { return p.no_children; })) return obj;
    obj.forEach(function (p) {
        if (!p.no_children) return;
        if (obj.some(function (c) { return c.father === p.name || c.mother === p.name; })) throw new Error('no_children_parent:' + p.name);
        if (!p.father || !p.mother) throw new Error('no_children_parents:' + p.name);
    });
    var seen = {};
    return obj.filter(function (p) {
        if (!p.no_children) return true;
        var couple = p.father + '|' + p.mother;
        if (seen[couple]) return false;
        seen[couple] = true;
        return !obj.some(function (c) { return !c.no_children && c.father === p.father && c.mother === p.mother; });
    });
}

// data of the drawing without the "SansEnfant" rows, nor the partners tied to the family only by
// one of them (a founder with no other child): for the clinical history and the exports
function withoutNoChildren(dataset) {
    if (!dataset || !dataset.some(function (p) { return p.no_children; })) return dataset;
    var rest = dataset.filter(function (p) { return !p.no_children; }),
        parents = {};
    rest.forEach(function (p) { if (p.father && !p.noparents) parents[p.father] = 1; if (p.mother && !p.noparents) parents[p.mother] = 1; });
    var drop = {};
    dataset.forEach(function (p) {
        if (!p.no_children) return;
        [p.father, p.mother].forEach(function (id) {
            var q = rest.find(function (r) { return r.name === id; });
            if (q && !parents[id] && !q.proband && (!q.father || q.noparents)) drop[id] = 1;
        });
    });
    return rest.filter(function (p) { return !drop[p.name]; });
}

// the same for the rows of the table (FathID / MothID / Option)
function withoutNoChildrenRows(rows) {
    if (!rows || !rows.some(function (r) { return isNoChildrenOption(r.Option); })) return rows;
    var rest = rows.filter(function (r) { return !isNoChildrenOption(r.Option); }),
        parents = {};
    rest.forEach(function (r) { parents[r.FathID] = 1; parents[r.MothID] = 1; });
    var drop = {};
    rows.forEach(function (r) {
        if (!isNoChildrenOption(r.Option)) return;
        [r.FathID, r.MothID].forEach(function (id) {
            var q = rest.find(function (x) { return String(x.IndivID) === String(id); });
            if (q && !parents[id] && !q.proband && String(q.FathID || '0') === '0') drop[id] = 1;
        });
    });
    return rest.filter(function (r) { return !drop[r.IndivID]; });
}

function UpdateKeys(o, i, old_key, new_key) {
    // JSON object
    for (let j = 0; j < new_key.length ; j++) {
        o[i][ new_key[j] ] = o[i][ old_key[j] ];
        delete o[i][ old_key[j] ];
    };
}

function UpdateFields(o, i) {
        // remove father/mother keys if empty, then add top_level : 'true'
        if (o[i][ 'father' ] == '0') delete o[i][ 'father' ];
        if (o[i][ 'mother' ] == '0') delete o[i][ 'mother' ];

        // remove affected if not affected
        if (o[i][ 'affected' ] == '1') {
            delete o[i][ 'affected' ];
        };

        // remove status if alive : not "status": 1,
        if (o[i][ 'status' ] != '1') {
            delete o[i][ 'status' ];
        };

        // remove proband if null
        if (o[i][ 'proband' ] == null) {
            delete o[i][ 'proband' ];
        };
        
        //Update fields if null (by manual editing of the table)
        UpdateNullKey(o,i);  

        //Update diseases
        UpdateDiseases(o,i)

        //Update options
        UpdateOptions(o,i)
}

function UpdateNullKey(o,i) {
    // To correct manually added rows
    var keys = Object.keys(o[i]);
    let famid;
    for (var j = 0; j < keys.length; j++) {
        if (o[i][keys[j]] == null) {
            if (keys[j] == 'famid') {
                famid=(o[0][ 'famid' ] == null?o[0][ 'famid' ]:o[1][ 'famid' ])
                o[i][ 'famid' ] = famid
            } else if (keys[j] == 'yob'|keys[j] == 'age') {
                o[i][keys[j]] = ''
            } else {
                delete o[i][keys[j]];
            }
        };
    };
    if(!o[i].hasOwnProperty('Option')) o[i]['Option'] = ''; //useful ?

}

// The generations of the family for the drawing (the format the drawing reads, after FormatToDrawing):
//  - level: how many generations of ancestors a person has above him/her, the two parents of a couple on the
//    same level (the higher one), counted twice over the family so that a level found late reaches the founders;
//  - a person without a mother (rank 1, see motherRank) is a founder (top_level) on the highest level; otherwise
//    a partner married in (noparents), who is given for the drawing the parents of his/her partner, or failing
//    that those of a couple of the generation above (the last one found);
//  - top_level is taken off the people who have a mother.
// The people are found by name with ==.
function UpdateLevels(obj) {
    var rowOf = function (name) { return getRowByName(obj, name); };

    // raise the level of the two parents of the person at row r to at least level + 1, and so on up the family
    function raiseParents(r, level) {
        level++;
        ['mother', 'father'].forEach(function (parent) {
            var up = rowOf(obj[r][parent]);
            if (!(up >= 0)) return;
            var mother = obj[rowOf(obj[r].mother)], father = obj[rowOf(obj[r].father)];
            if (!obj[up].level || obj[up].level < level) mother.level = father.level = level;
            if (mother.level < father.level) mother.level = father.level;
            else if (father.level < mother.level) father.level = mother.level;
            raiseParents(up, level);
        });
    }
    for (var pass = 0; pass < 2; pass++) {
        obj.forEach(function (p) {
            var r = rowOf(p.name);
            raiseParents(r, obj[r].level || 0);
        });
    }
    var highest = obj.reduce(function (m, p) { return p.level && p.level > m ? p.level : m; }, 0);

    // 1 for a person without a mother, 2 for a founder (top_level) and the children of a rank 1, and so on
    function motherRank(name) {
        var r = rowOf(name), rank = 1;
        while (r >= 0 && ('mother' in obj[r] || obj[r].top_level)) {
            r = rowOf(obj[r].mother);
            rank++;
        }
        return rank;
    }

    obj.forEach(function (p, i) {
        if (motherRank(p.name) !== 1) { delete p.top_level; return; }
        if (p.level && p.level === highest) { p.top_level = true; return; }
        p.noparents = true;
        var partner = obj[rowOf(getPartner(obj, i))];
        if (partner && partner.mother) { p.mother = partner.mother; p.father = partner.father; }
        if (p.mother) return;
        obj.forEach(function (q, j) {
            if (p.level != q.level - 1) return;
            var other = rowOf(getPartner(obj, j));
            if (!(other > -1)) return;
            p.mother = (q.sex === 'F' ? q.name : obj[other].name);
            p.father = (q.sex === 'M' ? q.name : obj[other].name);
        });
    });
    return obj;
}

function UpdateDiseases(o,i){
    // diseases already in the drawing's form: those that did not fit the three columns
    // (kept by FormatToTable) come after the diseases of the columns. Any other one is a
    // copy left by an earlier version (a disease removed from the table, or the same as a
    // column): the columns are what counts.
    var overflow = {}, inColumns = {}, full = true;
    for (var c = 0; c < colsDiseases.length; c++) {
        var v = o[i][colsDiseases[c]];
        if (v != "" && v != null) inColumns[v + "_diagnosis_age"] = true; else full = false;
    }
    Object.keys(o[i]).forEach(function (k) {
        if (!isDiagnosisKey(k)) return;
        if (o[i][k] == null) { delete o[i][k]; return; }   // emptied by an undo of the table
        if (full && !inColumns[k]) overflow[k] = o[i][k];
        delete o[i][k];
    });
    for (var j = 0; j < colsDiseases.length; j++) {
        let col = colsDiseases[j],
            age = colsAges[j],
            content = o[i][col];
        
        if (content != "" && content != null){
            var new_col = o[i][ col ],
                key = new_col+"_diagnosis_age",
                value = (o[i][ age ]==null ? "" : String(o[i][ age ]).trim());
            // the same disease twice (two melanomas at 56 and 62): one key, both ages "56, 62";
            // an unknown age is "?" so that the count is kept ("56, ?")
            if (o[i].hasOwnProperty(key)) {
                o[i][key] = splitDiagnosisAges(o[i][key]).concat([value]).map(function (a) { return a === '' ? '?' : a; }).join(', ');
            } else {
                o[i][key] = value;
            }
            delete o[i][ col ];
            delete o[i][ age ];
        }
        // delete column disease and age either way
        if(o[i].hasOwnProperty(col)) delete o[i][ col ];
        if(o[i].hasOwnProperty(age)) delete o[i][ age ];
    };
    Object.keys(overflow).forEach(function (k) {
        o[i][k] = (o[i].hasOwnProperty(k) ? o[i][k] + ', ' + overflow[k] : overflow[k]);
    });
}

// "cancer_sein_diagnosis_age", not "approx_diagnosis_age"
function isDiagnosisKey(k) {
    return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age';
}

// The Option column in French and in English -> the key of the drawing. A file can come from the page in the other
// language: an adoption or a miscarriage not recognized would be written in the exports as an ordinary relative.
var OPTION_WORDS = {
    miscarriage: ['FCS', 'miscarriage'], termination: ['IMG', 'termination'], stillbirth: ['MFIU', 'stillbirth'],
    ectopic: ['GEU', 'ectopic'], pregnancy: ['Grossesse', 'pregnancy'], mztwin: ['JumMZ', 'mztwin'], dztwin: ['JumDZ', 'dztwin'], utwin: ['Jum?', 'twin?'],
    adopted_in: ['Adopté', 'adopted'], no_children: ['SansEnfant', 'no children'], infertility: ['Infertilité', 'infertility']
};
function optionKind(value) {
    if (isInfertilityOption(value)) return 'infertility';
    if (isNoChildrenOption(value)) return 'no_children';
    var v = String(value == null ? '' : value).trim().toLowerCase();
    if (v === '') return '';
    return Object.keys(OPTION_WORDS).filter(function (k) {
        return OPTION_WORDS[k].some(function (w) { return w.toLowerCase() === v; }) || (typeof lang !== 'undefined' && String(lang[k]).toLowerCase() === v);
    })[0] || '';
}

function UpdateOptions(o,i) {
    if (isNoChildrenOption(o[i][ "Option" ])) {   // a couple with no children: no symbol, a bar under the couple
        if (isInfertilityOption(o[i][ "Option" ])) o[i][ "infertility" ] = true;
        o[i][ "no_children" ] = true;
        o[i][ "sex" ] = "U";
        delete o[i][ "Option" ];
        return;
    }
    var kind = optionKind(o[i][ "Option" ]);
    // a person of unknown sex: an ongoing pregnancy only when the table says so (Option "Grossesse")
    if (o[i][ "sex" ] === 'U' && 'Option' in o[i]) o[i][ "ongoing" ] = (kind === 'pregnancy');
    else if ('Option' in o[i]) delete o[i][ "ongoing" ];        // a boy or a girl: a pregnancy only with that option, below
    if (!kind) return;
    delete o[i][ "Option" ];
    if (/^(mz|dz|u)twin$/.test(kind)) o[i][kind] = "1";
    else if (kind === 'pregnancy') {        // the sex of the fetus kept, when it is known
        if (!/^[MF]$/.test(o[i][ "sex" ] || '')) o[i][ "sex" ] = "U";
        o[i][ "ongoing" ] = true;
    }
    else {
        o[i][kind] = true;
        // a stillbirth (MFIU), as Bennett draws it: the symbol of the sex (a diamond if unknown), struck through, "SB" under it
        if (kind === 'termination' || kind === 'stillbirth') o[i][ "status" ] = "1";
    }
}

// An ongoing pregnancy in the drawing's format: the key ongoing (false: someone whose sex is not known). A file written
// before it: someone of unknown sex named "Grossesse", or of whom only a term is known ("14 SA")
function isOngoingPregnancy(p) {
    if (p.sex != 'U' && p.ongoing !== true) return false;
    if (p.miscarriage || p.termination || p.stillbirth || p.ectopic || p.no_children) return false;
    if (p.ongoing !== undefined) return !!p.ongoing;
    if (/^(grossesse|pregnancy)\s*\d*$/i.test(String(p.display_name || '').trim())) return true;
    var none = function (v) { return v === undefined || v === null || String(v).trim() === ''; };
    return /^\s*\d{1,2}\s*(SA|wk|weeks?)\s*$/i.test(String(p.comment || '')) && none(p.age) && none(p.yob);
}

function getTablePatho(obj) {
    let patho = [];
    for (let i = 0; i < obj.length; i++) {
        for (let j = 0; j < colsDiseases.length; j++) {
            let val = obj[i][colsDiseases[j]];
            if(!patho.includes(val) && val != '' && val != null) patho.push(val);
        }
    }
    return patho;
}

function FormatToTable(JSONData) {
    var obj = typeof JSONData != 'object' ? JSON.parse(JSONData) : JSONData,
        toRep = [];

    for (var i = 0; i < obj.length; i++) {
        //Options
        const options = () => {
            var opt = '';
            if(obj[i].hasOwnProperty('miscarriage')) opt = lang.miscarriage;
            if(obj[i].hasOwnProperty('termination')) opt =  lang.termination;
            if(obj[i].hasOwnProperty('adopted_in')) opt =  lang.adopted_in;
            if(obj[i].hasOwnProperty('mztwin')) opt =  lang.mztwin;
            if(obj[i].hasOwnProperty('dztwin')) opt =  lang.dztwin;
            if(obj[i].hasOwnProperty('utwin')) opt =  lang.utwin;
            if(isOngoingPregnancy(obj[i])) opt = lang.pregnancy;
            if(obj[i].stillbirth) opt = lang.stillbirth;
            if(obj[i].ectopic) opt = lang.ectopic;   // ectopic pregnancy (GEU)
            if(obj[i].no_children) opt = obj[i].infertility ? lang.infertility : lang.no_children;
            return opt;
        }

        //diseases & age
        var patho = [],
            age = [],
            keys = Object.keys(obj[i]);
        
        for (var j = 0; j < keys.length; j++) {
            if (keys[j].indexOf("_diagnosis_age") !== -1) {
                var out = keys[j].substring(0, keys[j].length - 14);
                // "56, 62": the same disease twice, one line each
                splitDiagnosisAges(obj[i][keys[j]]).forEach(function (a) {
                    patho.push(out);
                    age.push(a);
                });
            }
        }

        //save all other fields in other object
        const toRemove = new Set(['famid','display_name','name','father','mother','sex', 'affected', 'status','yob','age'
                                    ,'proband','top_level','noparents','miscarriage','termination','adopted_in','mztwin','dztwin','utwin','ectopic'
                                    , 'Option', 'level', 'no_children', 'ongoing'].concat(obj[i].no_children ? ['infertility'] : []));
        let otherKeys = keys.filter( x => !toRemove.has(x) && !isDiagnosisKey(x) );
        let otherObj = {};
        // more diseases than the table's columns: the others stay in the drawing's form
        for (let c = colsDiseases.length; c < patho.length; c++) {
            let k = patho[c] + '_diagnosis_age', a = (age[c] === '' || age[c] == null ? '?' : age[c]);
            if (otherKeys.indexOf(k) < 0) otherKeys.push(k);
            otherObj[k] = (otherObj.hasOwnProperty(k) ? otherObj[k] + ', ' + a : String(age[c] == null ? '' : age[c]));
        }
        if (otherKeys != '') {
            for (var j = 0; j < otherKeys.length; j++) {
                if (!isDiagnosisKey(otherKeys[j]) && obj[i][otherKeys[j]] !== '') {
                    otherObj[otherKeys[j]]=obj[i][otherKeys[j]];
                }
            }
        }
        
        obj[i] = {
            "FamID": obj[i].famid,
            "Name": (obj[i].display_name == undefined) ? obj[i].name : obj[i].display_name,
            "IndivID": obj[i].name,
            "FathID": obj[i].hasOwnProperty('father') ? (obj[i].hasOwnProperty('noparents') ? '0' : obj[i].father) : '0',
            "MothID": obj[i].hasOwnProperty('mother') ? (obj[i].hasOwnProperty('noparents') ? '0' : obj[i].mother) : '0',
            "Sex": obj[i].sex,
            "Affected": obj[i].hasOwnProperty('affected') ? obj[i].affected : '1',
            "Deceased": obj[i].hasOwnProperty('status') ? obj[i].status : '0',
            "Age": obj[i].age,
            "Yob": obj[i].yob,
            "Option" : options(),
            "proband": obj[i].proband
        }

        //Add diseases
        for (let c = 0; c < colsDiseases.length; c++) {
            obj[i][colsDiseases[c]]=patho[c];
            obj[i][colsAges[c]]=age[c];
        }
        // the patient's questionnaire: a year of diagnosis without a year of birth, once in a key of its own (Year1), is
        // the age until the year of birth is known; with it, the age
        if (patho.length && otherObj.Year1 !== undefined) {
            if (isDiagnosisYear(otherObj.Year1) && (age[0] === '' || age[0] == null)) obj[i][colsAges[0]] = String(otherObj.Year1);
            delete otherObj.Year1;
        }
        colsAges.forEach(function (k) {
            if (!isDiagnosisYear(obj[i][k])) return;
            let read = diagnosisAge(obj[i][k], obj[i].Yob), year = yearsTyped(obj[i][k]), disease = obj[i][k.replace('Age', 'Disease')];
            if (read.error) return;
            obj[i][k] = read.value;
            if (year && disease && otherKeys.indexOf(disease + '_diagnosis_year') < 0) obj[i][disease + '_diagnosis_year'] = year;
        });

        //Add misc. fields
        if (otherKeys != '') {
            for (let j = 0; j < otherKeys.length; j++) {
                obj[i][otherKeys[j]]= otherObj[otherKeys[j]];
            }
        }

        //Add new IndivID if non numerical
        if(isNaN(obj[i].IndivID)) {
            toRep.push(obj[i].IndivID);
        };
    }

    // a person added on the drawing has no family number yet: that of the others
    const famid = familyIdOf(obj);
    obj.forEach(function (r) { if (r.FamID === undefined || r.FamID === null || r.FamID === '') r.FamID = famid; });

    //if non numeric replace in IndivID FathID MothID by newName(obj)
    if(toRep != "") {
        // the whole Id. only ("I1" is not a part of "I10"), a number or a text
        let next = Number(newName(obj)), newIDs = new Map();
        toRep.forEach(function (id) { if (!newIDs.has(String(id))) newIDs.set(String(id), String(next++)); });
        obj.forEach(function (r) {
            ['IndivID', 'FathID', 'MothID'].forEach(function (k) { if (newIDs.has(String(r[k]))) r[k] = newIDs.get(String(r[k])); });
        });
    }
    return obj;
}

// The BOADICEA file, version 4 (BOADICEA import pedigree file format 4.0): two header lines, then a row per person,
// columns separated by spaces or tabs: family, name, index (1), IndivID, father, mother, sex, MZ twin, deceased (1),
// age, year of birth, the ages of the 5 cancers of onco() (0 = none, AU = age unknown), Ashkenazi (1), a type and a
// result for each gene of BOADICEA_GENES (type S search or T direct test, result P or N; 0 0 = untested), then the 5
// receptors of a breast cancer (BOADICEA_RECEPTORS: P, N or 0).
var BOADICEA_GENES = ['brca1', 'brca2', 'palb2', 'atm', 'chek2'];
var BOADICEA_RECEPTORS = ['er', 'pr', 'her2', 'ck14', 'ck56'];

// The text of a BOADICEA file -> the rows of the table (the diseases in the columns of the table, at most as many
// as colsDiseases; the gene tests and receptors as keys of the row)
function Formatboadicea(text) {
    var rows = [];
    text.trim().split('\n').slice(2).forEach(function (line, k) {
        var at = k + 2, cells = line.trim().split(/\s+/).map(function (c) { return c.trim(); });
        if (cells.length < 2) return;
        var row = {FamID: cells[0], Name: cells[1], IndivID: cells[3], FathID: cells[4], MothID: cells[5], Sex: cells[6],
                   Affected: '1', Deceased: cells[8]};
        if (cells[2] == 1) row.proband = true;
        if (cells[7] !== '0' && typeof lang !== 'undefined') { row.Option = lang.mztwin; row.mztwin = cells[7]; }
        if (cells[9] !== '0') row.Age = cells[9];
        if (cells[10] !== '0') row.Yob = cells[10];

        var col = 11, diseases = [], ages = [];
        onco().forEach(function (dis) {
            if (cells[col] !== '0') { diseases.push(dis); ages.push(cells[col] !== 'AU' ? cells[col] : ''); }
            col++;
        });
        colsDiseases.forEach(function (c, n) { row[c] = diseases[n]; row[colsAges[n]] = ages[n]; });

        if (cells[col++] !== '0') row.ashkenazi = 1;
        BOADICEA_GENES.forEach(function (gene) {
            var type = cells[col], result = cells[col + 1];
            col += 2;
            if (type === '0') return;
            if ((type === 'S' || type === 'T') && (result === 'P' || result === 'N')) row[gene + '_gene_test'] = {type: type, result: result};
            else console.warn('UNRECOGNISED GENE TEST ON LINE ' + (at + 1) + ': ' + type + ' ' + result);
        });
        BOADICEA_RECEPTORS.forEach(function (r, n) {
            var v = cells[col + n];
            if (v === '0') return;
            if (v === 'N' || v === 'P') row[r + '_bc_pathology'] = v;
            else console.warn('UNRECOGNISED PATHOLOGY ON LINE ' + (at + 1) + ': ' + r + ' ' + v);
        });
        rows.push(row);
    });
    return rows;
}

// identifier (optional): added to the file name, e.g. GeneTree_data_Dupont_Anne_<time>.json
// FHIR R4 (js/fhir.js): what the table's diseases are called, their ICD-10 codes, and the table's disease of a
// condition read from a file (its name in either language, or its ICD-10 code)
function fhirEnv() {
    var plain = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); };
    var names = (typeof dicoD === 'function' ? dicoD() : {});
    var code = function (k) { return typeof icd10CodeOf === 'function' ? icd10CodeOf(k) : null; };
    return {
        diseaseName: function (k) { var n = names[k]; return n ? n.charAt(0).toUpperCase() + n.slice(1) : null; },
        icd: code,
        diseaseKey: function (text) {
            var t = plain(text);
            if (!t) return null;
            var keys = Object.keys(names);
            return keys.filter(function (k) { return plain(names[k]) === t || plain(k) === t; })[0] ||
                   keys.filter(function (k) { var c = code(k); return c && plain(c.code) === t; })[0] || null;
        }
    };
}

function ExportFHIR(rows, identifier) {
    var bundle = gtFhir.toBundle(family.expandGroups(rows), fhirEnv());
    var a = document.createElement("a");
    a.href = 'data:application/fhir+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(bundle, null, 1));
    a.style = "visibility:hidden";
    a.download = 'GeneTree_fhir_' + (identifier ? identifier + '_' : '') + getFormattedTime() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// The pedigree-mcp 1.x JSON (js/genotree-json.js): the diseases named as the page names them
function genoTreeEnv() {
    var env = fhirEnv();
    return {
        diseaseKey: function (text) {
            var k = env.diseaseKey(text);
            if (k) return k;
            return (window.gtNodes && gtNodes.knownDiseaseKey) ? gtNodes.knownDiseaseKey(text, window.opts) : null;
        },
        diseaseName: env.diseaseName,
        diseaseColour: function (key) {
            var d = (window.opts && opts.diseases || []).filter(function (x) { return x.type === key; })[0];
            return d && d.colour;
        },
        lang: (typeof load_lang !== 'undefined' && load_lang === 'eng') ? 'en' : 'fr',
        term: (lang && lang.stillbirth_term) || 'SA'
    };
}

function ExportGenoTree(rows, identifier) {
    var people = FormatToDrawing(JSON.parse(JSON.stringify(rows)), false);
    var data = gtGenoTree.toDataset(people, genoTreeEnv());
    var a = document.createElement("a");
    a.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 1));
    a.style = "visibility:hidden";
    a.download = 'pedigree-mcp_' + (identifier ? identifier + '_' : '') + getFormattedTime() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// The GeneTree file is the list of the table's rows. The colours of the diseases are added to its first row
// (DiseaseColours: {disease as in the table: colour, or the name of a pattern}): it is still a list of rows, which the
// older versions of the page open too; a file without them opens as before.
function withDiseaseColours(rows) {
    let out = JSON.parse(JSON.stringify(rows)), mine = {}, colours = {};
    getTablePatho(out).forEach(function(d) { mine[d] = true; });
    out.forEach(function(r) { Object.keys(r).forEach(function(k) { if (isDiagnosisKey(k)) mine[k.replace(/_diagnosis_age$/, '')] = true; }); });
    (window.opts && opts.diseases || []).forEach(function(d) { if (mine[d.type]) colours[d.type] = d.colour; });
    if (out.length && Object.keys(colours).length) out[0].DiseaseColours = colours;
    return out;
}
// ... taken off the rows of a file (null without any). Only what is a colour or a pattern: it is written in a style.
function takeDiseaseColours(rows) {
    let colours = null;
    rows.forEach(function(r) {
        let c = r && r.DiseaseColours;
        if (c === undefined) return;
        delete r.DiseaseColours;
        if (!c || typeof c !== 'object') return;
        Object.keys(c).forEach(function(k) {
            if (typeof c[k] !== 'string' || !(/^(#[0-9a-f]{3}|#[0-9a-f]{6}|[a-z]+)$/i.test(c[k]) || patterns().indexOf(c[k]) >= 0)) return;
            colours = colours || {};
            colours[k] = c[k];
        });
    });
    return colours;
}

function ExportJSON(obj, identifier) {
    var data = "text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(obj));
    var a = document.createElement("a");    
    a.href = 'data:' + data;

    a.style = "visibility:hidden";
    a.download = 'GeneTree_data_' + (identifier ? identifier + '_' : '') + getFormattedTime() + '.json';

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (typeof familySaved === 'function') familySaved();
    return a.download;
}

function GetChild(o,i) {
    var j
    for (var j = 0; j < o.length; j++) {
        if (o[j]['father']==o[i]['name'] | o[j]['mother']==o[i]['name']) {
            var result = [{'index':j,
                            'name':o[j]['name']
                        }]
            return result;
        };
    };
}

function getPartner(o,i) {
    if (typeof GetChild(o,i) === 'undefined') return 'undefined';
    
    let child = GetChild(o,i)[0].index,
        parent = (o[child]['father']==o[i]['name'] ? 'mother' : 'father' );
    
    return o[child][parent];
}

// Today's date for file names: 2026-12-09 (two-digit month and day, so files sort by date)
function getFormattedTime() {
    var today = new Date();
    var y = today.getFullYear();
    var m = today.getMonth() + 1; // JavaScript months are 0-based.
    var d = today.getDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
}

// "Conjoint(e) de Marc", "Conjoint(e) d'Élise"
function partnerNameOf(pattern, name) { return (/^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(name) ? pattern.replace('de {name}', "d'{name}") : pattern).replace('{name}', function () { return name; }); }

// "GeneTree_ped_DUPONT_Marie_2027-01-02": the name of a file, with that of the patient when it is known, as in the other files
function datedName(prefix) {
    var id = '';
    try { id = familyIdentifier(hot.getSourceData()); } catch (e) { /* no table, no name */ }
    return prefix + (id ? id + '_' : '') + getFormattedTime();
}

// the cancers used by CanRisk that a member of the drawing's data has
function canriskCancers(p) {
    let affected = [];
    $.each(cancers_canrisk, function(cancer, key) {
        if (key in p && String(p[key]).trim() !== '0') affected.push(cancer);
    });
    return affected;
}

// A disease typed, pasted or read in a file: the key of the cancer of the list when it is only its name ("Cancer du sein",
// "K sein" -> "cancer_sein"), in the language of the page; anything else as it is. Without it, the cancer was in the
// clinical history but not in the CanRisk file.
function diseaseCell(value) {
    if (typeof value !== 'string' || value.trim() === '') return value;
    var words = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_\s]+/g, ' ').replace(/[’]/g, "'").trim(); };
    var names = (typeof dicoD === 'function' ? dicoD() : {}), t = words(value), k;
    for (k in names) if (words(k) === t || words(names[k]) === t) return k;
    var id = window.cancerIdOf ? cancerIdOf(value) : null;
    return id && window.cancerKeyPairs[id] ? window.cancerKeyPairs[id][window.GT_LANG === 'eng' ? 1 : 0] : value;
}

// The diseases of the drawing's data that look like a cancer used by CanRisk but are not one of the list ("cancer sein
// droit"): the CanRisk file does not hold them. Returns their names.
function canriskCancersUnread(p) {
    if (!window.canriskCancerIn) return [];
    return Object.keys(p).filter(isDiagnosisKey).map(function (k) { return k.replace(/_diagnosis_age$/, ''); })
        .filter(function (d) { return !(d in cancers_canrisk) && canriskCancerIn(d); });
}

// BOADICEA / CanRisk check: every family member with a cancer used by CanRisk (breast,
// contralateral breast, ovary, prostate, pancreas; other cancers are not checked) needs
// a valid age: an age and a year of birth that agree with each other, and no age at
// diagnosis above the age. An unknown age at diagnosis (empty or "AU") is accepted.
// Returns one line per member at fault (empty if the file can be downloaded).
function canriskAgeErrors(dataset) {
    let errors = [],
        thisYear = new Date().getFullYear(),
        labels = (typeof dicoD === 'function') ? dicoD() : {},
        isInt = function(v) { return v !== undefined && v !== null && /^\d+$/.test(String(v).trim()); },
        fill = function(text, values) {
            for (let k in values) text = text.split('{' + k + '}').join(values[k]);
            return text;
        };

    $.each(dataset, function(_i, p) {
        if (!p || p.hidden || p.exclude) return;

        // cancers used by CanRisk for this member (age at diagnosis 0 = not affected)
        let affected = canriskCancers(p);
        if (!affected.length) return;

        let name = p.display_name || p.name,
            age = isInt(p.age) ? parseInt(p.age) : NaN,
            yob = isInt(p.yob) ? parseInt(p.yob) : NaN;

        if (!(age >= 1 && age <= 110) || !(yob >= 1800 && yob <= thisYear)) {
            errors.push(fill(boadicea.age_missing, {name: name}));
            return;
        }
        // same rule as CanRisk: alive, age + year of birth = this year (± 1); deceased, not after this year
        let dead = String(p.status) === '1',
            sum = age + yob;
        if (dead ? sum > thisYear : Math.abs(thisYear - sum) > 1 || sum > thisYear) {
            errors.push(fill(boadicea.age_yob, {name: name, age: age, yob: yob}));
            return;
        }
        affected.forEach(function(cancer) {
            let diag = String(firstDiagnosisAge(p[cancers_canrisk[cancer]])).trim();
            if (diag === '' || diag.toUpperCase() === 'AU') return;
            if (!isInt(diag) || parseInt(diag) < 1 || parseInt(diag) > age)
                errors.push(fill(boadicea.diag_age, {name: name, cancer: labels[cancer] || cancer, diag: diag, age: age}));
        });
    });
    return errors;
}

// Warning of the table and of the person editor: an age at diagnosis above the age of the
// person (age at death if deceased). "56, 62" (the same disease twice) is checked age by age;
// an unknown age ("", "?", "AU"), a year (above 150, turned into an age by the table) or an
// unknown age of the person give no warning. Returns the ages at fault (empty if none).
function diagnosisAboveAge(diagnosis, age) {
    let a = String(age === undefined || age === null ? '' : age).trim();
    if (!/^\d+$/.test(a)) return [];
    a = parseInt(a, 10);
    return String(diagnosis === undefined || diagnosis === null ? '' : diagnosis).split(',')
        .map(function(d) { return d.trim(); })
        .filter(function(d) { return /^\d+$/.test(d) && parseInt(d, 10) <= 150 && parseInt(d, 10) > a; });
}

// The age at diagnosis typed as a year: "2021" for someone born in 1980 is "41"; also in a list, "44, 2021".
// -> {value: the age(s), error: null | 'yob' (no year of birth) | 'birth' (before it) | 'future' | 'age' (above 110)};
// with an error, the value is left as typed. What is not a number ("?") is left as it is.
function diagnosisAge(value, yob) {
    let v = String(value === undefined || value === null ? '' : value), error = null;
    let year = /\b(1[89]|20)\d\d\b/.exec(String(yob === undefined || yob === null ? '' : yob)), born = year ? +year[0] : NaN;
    let ages = v.split(',').map(function(part) {
        let t = part.trim(), n = parseInt(t, 10);
        if (!/^\d+$/.test(t) || n <= 110) return part;
        if (n < 1850) error = error || 'age';
        else if (isNaN(born)) error = error || 'yob';
        else if (n > new Date().getFullYear()) error = error || 'future';
        else if (n < born) error = error || 'birth';
        else if (n - born > 110) error = error || 'age';
        else return part.replace(t, String(n - born));
        return part;
    });
    return {value: error ? v : ages.join(','), error: error};
}

// A full date of birth typed or pasted: 07/07/1978, 7-7-1978, 07.07.1978, 07071978 or 1978-07-07 (Excel).
// Returns {date: "07/07/1978", year: 1978, age: age today}, or null: a year alone, or not a date that exists.
function readBirthDate(value) {
    let v = String(value === undefined || value === null ? '' : value).trim(), d, m, y,
        p = /^(\d{1,2})\s*[\/.\- ]\s*(\d{1,2})\s*[\/.\- ]\s*(\d{4})$/.exec(v) || /^(\d{2})(\d{2})(\d{4})$/.exec(v);
    if (p) { d = +p[1]; m = +p[2]; y = +p[3]; }
    else if ((p = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v))) { d = +p[3]; m = +p[2]; y = +p[1]; }
    else return null;
    let today = new Date(), born = new Date(y, m - 1, d);
    if (y < 1800 || born.getFullYear() !== y || born.getMonth() !== m - 1 || born.getDate() !== d || born > today) return null;
    let age = today.getFullYear() - y;
    if (today.getMonth() < m - 1 || (today.getMonth() === m - 1 && today.getDate() < d)) age--;
    return {date: (d < 10 ? '0' : '') + d + '/' + (m < 10 ? '0' : '') + m + '/' + y, year: y, age: age};
}

// Column "Ddn" of the table. The year stays in Yob (CanRisk, BOADICEA, drawing); the full date, when
// known, in dbirth, as "Fiche détaillée" does. The cell shows the date.
function birthCellText(row) {
    let b = readBirthDate(row.dbirth);
    return b && (row.Yob === '' || row.Yob === null || row.Yob === undefined || String(row.Yob) === String(b.year)) ? b.date : row.Yob;
}
// what a value typed in the cell changes in the row: {Yob, dbirth, Age} (Age of a living person only)
function birthCellChanges(value, row) {
    let b = readBirthDate(value), alive = String(row.Deceased) !== '1', year = new Date().getFullYear(), out;
    if (b) {
        out = {Yob: b.year, dbirth: b.date};
        if (alive) out.Age = b.age;
        if (alive && row.age_approx) out.age_approx = null;      // "1970", then the full date: the age is exact
        return out;
    }
    out = {Yob: value};
    if (row.dbirth) {           // a year alone, or nothing, in place of the date
        out.dbirth = null;
        if (alive && /^\s*\d{4}\s*$/.test(String(value)) && +value <= year) { out.Age = year - value; out.age_approx = ageFromYear(value) || null; }
    }
    return out;
}
// neither a year of birth (four figures, not after this year) nor a date that exists ("31/02/1978"): the cell is marked, and the year is
// not used (age, clinical history). "0" is a year not known, in a file.
function isBadBirthCell(value) {
    let v = String(value === undefined || value === null ? '' : value).trim();
    return v !== '' && v !== '0' && !(/^[12]\d{3}$/.test(v) && +v <= new Date().getFullYear());
}
// An age typed "72 ans", "45a", "3 years": the number. Anything else as it is.
function ageCell(value) {
    let m = typeof value === 'string' && /^\s*(\d{1,3})\s*(?:ans?|a|years?|yrs?|yo|y)\.?\s*$/i.exec(value);
    return m ? m[1] : value;
}
// not an age (a year, a text): the cell is marked, and the age is not used
function isBadAge(value) {
    let v = String(value === undefined || value === null ? '' : value).trim();
    return v !== '' && !(/^\d{1,3}(?:[.,]\d+)?$/.test(v) && parseFloat(v) <= 120);
}
// A year of diagnosis that waits for the year of birth ("2001", from the patient's questionnaire)
function isDiagnosisYear(value) { return /^\s*(?:18[5-9]|19\d|20\d)\d\s*$/.test(String(value === undefined || value === null ? '' : value)); }
// "about 30": age_approx holds the age it was said of; another age typed since is not approximate
function isAboutAge(p) { return p.age_approx !== undefined && p.age_approx !== null && String(p.age_approx) !== '' && String(p.age_approx) === String(p.age); }

// The age worked out from a year of birth alone ("1970": 57 in 2027, or 56 before the birthday), for age_approx: undefined for what is
// not a year of birth, and for the year that begins (0, "< 1 an", is right)
function ageFromYear(yob) {
    let v = String(yob === undefined || yob === null ? '' : yob).trim(), age = new Date().getFullYear() - v;
    return /^[12]\d{3}$/.test(v) && age > 0 && age <= 120 ? String(age) : undefined;
}

// The age of a living child under two, in months: from the full date of birth. null for the others.
function ageInMonths(p) {
    let born = String(p.status) === '1' ? null : readBirthDate(p.dbirth), today = new Date();
    if (!born || (p.yob && String(p.yob) !== String(born.year))) return null;
    let d = born.date.split('/'), months = (today.getFullYear() - d[2]) * 12 + today.getMonth() + 1 - d[1] - (today.getDate() < +d[0] ? 1 : 0);
    return months >= 0 && months < 24 ? months : null;
}

// Person editor of the drawing: the age and the year of birth of a living person follow each
// other, as in the table (year of birth = this year - age). For a deceased person the age is the
// age at death: nothing is filled in. field is 'age' or 'yob', value the number typed.
// Returns the value of the other field, or null to leave it as it is (empty, not a whole number,
// out of range: a year being typed, "198", gives nothing).
function linkedAgeYob(field, value, dead, year) {
    let v = String(value === undefined || value === null ? '' : value).trim();
    if (dead || !/^\d+$/.test(v)) return null;
    v = parseInt(v, 10);
    if (field === 'age') return (v <= 120) ? String(year - v) : null;
    if (field === 'yob') return (v >= 1900 && v <= year) ? String(year - v) : null;
    return null;
}

// Which of the age and the year of birth was typed last for a person, the other one worked out from it: {Id: {field, age}}
var ageTyped = {};
function rememberAgeTyped(id, field, age, kept) { ageTyped[id] = {field: field, age: String(age == null ? '' : age)}; if (kept !== undefined) ageTyped[id].kept = String(kept); }
// The age and the year of birth, both typed: "14 ans", born in 2012, before the birthday. They agree, a year apart: neither is
// worked out from the other. field: the one typed now; other: the one typed before, in the other field
function typedTogether(id, field, value, other) {
    var t = ageTyped[id], sum = Number(value) + Number(other);
    if (!t || String(other == null ? '' : other) === '' || isNaN(sum)) return false;
    return ((t.field !== field && t.age === String(other)) || t.kept === String(other)) && new Date().getFullYear() - sum === 1;
}
// The year of birth worked out from the age that was typed: 2013, or 2012. Kept beside it (yob_from_age: "2013"), for the
// clinical history, which says then the age only. Nothing once the year is typed
function yobFromAge(id, person) {
    var t = ageTyped[id];
    if (!t) return person.yob_from_age;
    var worked = t.field === 'age' && t.kept === undefined && !person.dbirth && t.age === String(person.age) && Number(person.yob) + Number(person.age) === new Date().getFullYear();
    return worked ? String(person.yob) : undefined;
}

// "Décès" ticked or taken off (table, person editor, patient questionnaire). While someone lives, the age and the year
// of birth follow each other: this age is the one of today, not the age at death. Ticked, the one that was worked out is
// emptied (the age, unless it is the age that was typed: then the year of birth), to be given. Taken off, the age of
// today is worked out again. Values that do not agree (an age at death already typed) are left.
// -> what changes: {age: '' | '46', yob: ''}, {} for nothing
function deathChanges(dead, person, typed) {
    var born = readBirthDate(person.dbirth), age = parseInt(person.age, 10),
        m = /\b(1[89]|20)\d\d\b/.exec(String(person.yob == null ? '' : person.yob)),
        now = born ? born.age : m ? new Date().getFullYear() - m[0] : null;
    if (now === null) return {};
    if (!dead) return String(person.age) === String(now) ? {} : {age: String(now)};
    if (isNaN(age) || Math.abs(now - age) > (born ? 0 : 1)) return {};
    if (!born && typed && typed.field === 'age' && typed.age === String(age)) return {yob: ''};
    return {age: ''};
}

// Text of the message that blocks the download
function canriskAgeMessage(errors) {
    return boadicea.disease + '\n   - ' + errors.join('\n   - ');
}

// The people are those of the CanRisk file (canriskMembers, js/canrisk_file.js): BOADICEA refuses a whole file for a
// pregnancy or a person of unknown sex, and someone adopted into the family has no blood link with it.
function ExportBOADICEv4(JSONData) {
    var asked = withBirthDates(typeof JSONData != 'object' ? JSON.parse(JSONData) : JSONData);
    // the same questions as for the CanRisk file: a year of birth missing for someone deceased with a cancer
    askMissingYob(asked, canriskErrors, saveBOADICEv4, 'BOADICEA');
}
function saveBOADICEv4(family) {
    var
        arrData = withoutTypedNames(canriskMembers(window.family.expandGroups(family)).people),		// ("3" in a symbol: three people)
        twins = canriskTwins(arrData),
        CSV = '',   
        row = "BOADICEA import pedigree file format 4.0",
        mainHeader = ["FamID","Name","Target","IndivID","FathID","MothID","Sex","MZTwin","Dead","Age","Yob","1stBrCa","2ndBrCa","OvCa","ProCa","PanCa"].join('\t'),
        otherHeader = ["Ashkn","BRCA1t","BRCA1r","BRCA2t","BRCA2r","PALB2t","PALB2r","ATMt","ATMr","CHEK2t","CHEK2r","ER","PR","HER2","CK14","CK56"].join('\t'),
        fileName = datedName('Boadicea_') + '.txt';
        
    // Put the header
    header = mainHeader + ' \t' + otherHeader;
    row += '\r\n' + header;
    CSV += row + '\r\n';

    //Set warning
    let warning='';

    // Adding each rows of the table
    for (var i = 0; i < arrData.length; i++) {

        function KeyStatus(i,key,output) {
            return (arrData[i].hasOwnProperty(key) ? (arrData[i][ key ] != '0' ? output : '0') : '0');
        }

        // both parents or none, and both in the file (as in the CanRisk file)
        let inFile = function (id) { return arrData.some(function (p) { return p.name === id; }); },
            withParents = !arrData[i].hasOwnProperty('noparents') && !arrData[i].adopted_in && inFile(arrData[i].father) && inFile(arrData[i].mother),
            father = (withParents ? arrData[i][ 'father' ] : '0'),
            mother = (withParents ? arrData[i][ 'mother' ] : '0'),
            age = (arrData[i].age =="" || typeof(arrData[i].age)=="undefined" ? '0' : arrData[i].age),
            yob = (arrData[i].yob =="" || typeof(arrData[i].yob)=="undefined" ? '0' : arrData[i].yob),
            name= arrData[i]['display_name'],
            proband=KeyStatus(i,'proband','1');
        
        // shorter long name : get uppercase + last word if exists
        if(name != '') {
            name = name.replace(/œ/g, 'oe').replace(/Œ/g, 'Oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');		// "Sœur", "Père": "Soeur", "Pere"
            name=name.replace(/-/g," ")//split words
            name = name.replace(/[^a-zA-Z0-9 ]/g, "") //replace non alpha-numeric characters
            if (name.length >8) { //max length in boadicea
                name = name.match(/\b(\w)/g).join(''); // \b : “word boundary” \w : word characters, a-z, A-Z, 0-9, _
            } else { name = name.replace(/ /g, "_")};
        } else {
            name = arrData[i]['name']; 
        };

        //Boadicea diseases
        function BoadiceaDisease(i,nb) {
            let col = onco()[nb]+'_diagnosis_age',
                first = firstDiagnosisAge(arrData[i][col]);
            return KeyStatus(i,col,first !== '' && first != 0 ? first : 'AU');
        }

        let rowDiseases=[];
        for(let d =0; d < 5; d++){
            rowDiseases.push(BoadiceaDisease(i,d))
        }
        
        let rowInit = [
            arrData[i]['famid'],
            name,
            proband,
            arrData[i]['name'],
            father,
            mother,
            arrData[i]['sex'],
            twins[arrData[i].name] || '0',
            KeyStatus(i,'status','1'),
            age,
            yob];

        let row = rowInit.concat(rowDiseases);
        row.push(/^(1|true)$/.test(String(arrData[i].ashkenazi)) ? '1' : '0');
        
        // gene tests (type and result, 0 0 when untested) and the receptors of a breast cancer
        let p = arrData[i], gt = BOADICEA_GENES, rowTest = [];
        gt.forEach(function (g) {
            let t = gtTests.canrisk(gtTests.testOf(p, g + '_gene_test'));        // a VUS: not tested; a negative panel
            if (t) rowTest.push(t.type, t.result); else rowTest.push(0, 0);
        });
        let rowRecept = BOADICEA_RECEPTORS.map(function (r) { return (r + '_bc_pathology') in p ? p[r + '_bc_pathology'] : '0'; });

        row = row.concat(rowTest).concat(rowRecept).join('\t');
        CSV += row + '\r\n';
        
        //Check boadicea conformity
        if(proband==1 && yob==0) warning +='\n   - '+ boadicea.proband; //index need to have yob

        //if test : need to have result
        for(let r =0; r < rowTest.length; r+=2){
            if(rowTest[r]!=0 && rowTest[r+1]==0) warning +='\n   - '+ boadicea.test1 + ' ' + gt[r/2].toUpperCase() + ' ' + boadicea.test2;
            if(rowTest[r+1]!=0 && rowTest[r]==0) warning +='\n   - '+ boadicea.result1 + ' ' + gt[r/2].toUpperCase() + ' ' + boadicea.result2;
        }

    }

    //members with a cancer used by CanRisk (breast, ovary, prostate, pancreas): valid age needed
    let ageErrors = canriskErrors(family);
    if(ageErrors.length) warning += '\n' + canriskAgeMessage(ageErrors);

    if(warning!='') {
        alert(boadicea.title_boadicea + warning);
        return;
    }

    // Downloading the new generated csv.
    // For IE >= 9
    if(window.navigator.msSaveOrOpenBlob) {
    var fileData = [CSV];
    blobObject = new Blob(fileData);
    window.navigator.msSaveOrOpenBlob(blobObject, fileName);
    } else { 
    // For Chome/Firefox/Opera
    var uri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(CSV);
    var link = document.createElement("a");    
    link.href = uri;
    link.style = "visibility:hidden";
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    }
    tellAfterSaving(family, 'BOADICEA');
}

function getRow(obj, id) {
    for (var j = 0; j < obj.length; j++) {
        if (obj[j].IndivID == id) {
            return j;
        };
    };
}

function getIndexRow(obj) {
    for (var j = 0; j < obj.length; j++) {
        if (obj[j].proband == true) {
            return j;
        };
    };
}

function getName(i, tableData, rowData) { //JSONData, table format
    var obj = typeof tableData != 'object' ? JSON.parse(tableData) : tableData;

    // the index case, else person 1, else the first row; at(id): the row of a person, an empty one when there is none
    var indexRow = getIndexRow(obj);
    if(indexRow === undefined) indexRow = getRow(obj, 1);
    var at = function (id) { return obj[getRow(obj, id)] || {}; },
        index = obj[indexRow === undefined ? 0 : indexRow] || {},
        indexID = index.IndivID,
        father = index.FathID,
        mother = index.MothID;

    // if row in table
    if(typeof(rowData)=='undefined') {var rowData=obj[i]}

    function isBrother(index) {
        return(
            rowData.FathID != '0' 
            && rowData.MothID != '0'
            && rowData.MothID == at(index).MothID
            && rowData.FathID == at(index).FathID
            && rowData.Sex == 'M'
    );
    }
    
    function isSister(index) {
        return(
            rowData.FathID != '0' 
            && rowData.MothID != '0'
            && rowData.MothID == at(index).MothID
            && rowData.FathID == at(index).FathID
            && rowData.Sex == 'F'
    );
    }

    function isSibling(index) { // sex not known
        return(
            rowData.FathID != '0'
            && rowData.MothID != '0'
            && rowData.MothID == at(index).MothID
            && rowData.FathID == at(index).FathID
            && rowData.Sex == 'U'
    );
    }

    function isFather(index) {
        return(rowData.IndivID == at(index).FathID);
    }
    
    function isMother(index) {
        return(rowData.IndivID == at(index).MothID);
    }
    
    if(rowData.IndivID==indexID) result = lang.index;

    else if (isBrother(indexID)){result = lang.brother}
    else if (isSister(indexID)){result = lang.sister}
    else if (isSibling(indexID)){result = lang.sibling}

    else if(isFather(indexID)){result = lang.father}
    else if (isMother(indexID)){result = lang.mother}

    else if (isBrother(father)){result = lang.unclePat}
    else if (isSister(father)){result = lang.auntPat}
    else if (isBrother(mother)){result = lang.uncleMat}
    else if (isSister(mother)){result = lang.auntMat}
    
    else if(isFather(father)){result = lang.gpp} 
    else if(isMother(father)){result = lang.gmp}
    else if(isFather(mother)){result = lang.gpm}
    else if(isMother(mother)){result = lang.gmm}

    else result ="";

    // the first free number: "Sœur", "Sœur2", "Sœur3" ("Sœur2" again once it is deleted)
    return result == "" ? result : freeName(result, obj.map(function (r) { return r.Name; }));
}
function freeName(name, taken) {
    var n = 1;
    while (taken.indexOf(n == 1 ? name : name + n) >= 0) n++;
    return n == 1 ? name : name + n;
}

// The name GeneTree gives to someone added, in the table and on the drawing: what he/she is to the index case ("Sœur2",
// "Oncle pat"); a child of someone else "Fils2-Tante pat"; '' for the others (a partner, a sister of a niece).
// row: the person, in the table's format, his/her parents known; parent: the row he/she was added to as a child, if any
function addedName(rows, row, parent) {
    var name = getName(undefined, rows, row);
    if (name !== '' || !parent) return name;
    var word = row.Sex == 'M' ? lang.son : row.Sex == 'F' ? lang.daughter : lang.child, of = parent.Name ? '-' + parent.Name : '',
        siblings = rows.filter(function (r) { return r !== row && r.FathID == row.FathID && r.MothID == row.MothID; }).map(function (r) { return r.Name; }),
        n = 1;
    while (siblings.indexOf(word + (n == 1 ? '' : n) + of) >= 0) n++;
    return word + (n == 1 ? '' : n) + of;
}
// The partners added with a child, in the table and on the drawing: "Conjoint(e)" of the index case, "Conjoint(e) de Frère".
// known: the Ids. before
function namePartners(rows, known) {
    rows.forEach(function (r) {
        if (r.Name || known.indexOf(r.IndivID) >= 0 || (r.FathID && r.FathID != '0')) return;
        var child = rows.filter(function (c) { return c.FathID == r.IndivID || c.MothID == r.IndivID; })[0],
            other = child && rows[getRow(rows, child.FathID == r.IndivID ? child.MothID : child.FathID)];
        if (!other || !other.Name) return;
        var name = partnerNameOf(lang.ft_partnerOf, other.Name), taken = rows.map(function (q) { return q.Name; });
        r.Name = other.proband ? freeName(lang.ft_partner, taken) : taken.indexOf(name) >= 0 ? '' : name;
    });
    nameKin(rows, known);
}
// The parents and the brothers and sisters added to someone who is no relative of the index case, a partner: "Père-Conjoint(e)",
// "Sœur2-Conjoint(e)", as "Fils-Tante pat" (they had their Id. for a name)
function nameKin(rows, known) {
    rows.forEach(function (r) {
        if (r.Name || known.indexOf(r.IndivID) >= 0) return;
        var is = function (a, b) { return a && a != '0' && a == b; }, other = function (q) { return q !== r && q.Name && known.indexOf(q.IndivID) >= 0; },
            child = rows.filter(function (q) { return other(q) && (is(q.FathID, r.IndivID) || is(q.MothID, r.IndivID)); })[0],
            sibling = !child && rows.filter(function (q) { return other(q) && is(q.FathID, r.FathID) && is(q.MothID, r.MothID); })[0], of = child || sibling;
        if (!of) return;
        var word = child ? (r.Sex == 'F' ? lang.mother : lang.father) : r.Sex == 'M' ? lang.brother : r.Sex == 'F' ? lang.sister : lang.sibling,
            taken = rows.map(function (q) { return q.Name; }), n = 1;
        while (taken.indexOf(word + (n == 1 ? '' : n) + '-' + of.Name) >= 0) n++;
        r.Name = word + (n == 1 ? '' : n) + '-' + of.Name;
    });
}
// The people added on the drawing (js/node-menu.js) named as the table names them. known: the names (Ids.) before;
// from: the Id. of the person they were added to
function nameAdded(dataset, known, from) {
    var rows = dataset.map(function (p) {
        var parents = family.realParents(dataset, p) || ['0', '0'];
        return {IndivID: p.name, FathID: parents[0], MothID: parents[1], Sex: p.sex, Name: p.display_name || '', proband: p.proband};
    });
    dataset.forEach(function (p, i) {
        if (known.indexOf(p.name) >= 0 || p.display_name) return;
        var kind = ['miscarriage', 'termination', 'stillbirth', 'ectopic'].filter(function (k) { return p[k]; })[0] || (p.ongoing && 'pregnancy'),
            parent = rows[i].FathID == from || rows[i].MothID == from ? rows[getRow(rows, from)] : undefined;
        rows[i].Name = kind ? lang[kind] : addedName(rows, rows[i], parent);
    });
    namePartners(rows, known);
    dataset.forEach(function (p, i) { if (known.indexOf(p.name) < 0 && rows[i].Name) p.display_name = rows[i].Name; });
}

  function copyToClipboard(element) {
    var copy = $('#'+element).clone();
    if (element === 'story' && $('#story').hasClass('story-no-codes')) copy.find('.story-code').remove();   // the codes not shown are not copied
    var text = copy.find('br').prepend('\r\n').end().text();
    element = $('<textarea>').appendTo('body').val(text).select();
    document.execCommand('copy');
    element.remove();
  }

function newName(obj){
    let col=[];
    for (let i = 0; i < obj.length; i++) {
        if(!isNaN(obj[i].IndivID)) {col.push(obj[i].IndivID)};
    }
    if (col=="") return 1;
    let max = Math.max.apply(null, col)+1;
    return max.toString();
};

function createFamily(famObj, hotObj){
    if(typeof(hotObj) !== 'undefined') {
        let deepObj = JSON.stringify(hotObj.getSourceData());
        try {
            var obj=JSON.parse(deepObj),
                index = hotObj.getSelectedLast()[0]; //index' row
          } catch (error) {
            alert(lang.noIndSelected);
            return;
          }
    }else{
        var obj = JSON.parse(myDataSafe),
            index=0; //index' row
    };

    var father=getRow(obj, obj[index].FathID),
        mother=getRow(obj, obj[index].MothID),
        known=obj.map(function (r) { return r.IndivID; });

   function NewInd(fathID, mothID, sex, obj, ind,  replace=false,parent){
       let row = {
                "FamID":obj[0].FamID,
                "Name": "",
                "IndivID": newName(obj),
                "FathID": fathID,
                "MothID": mothID,
                "Sex": sex,
                "Affected": '1',
                "Deceased": '0'
            };
       if(replace == true && typeof(ind)!='undefined' && ind != '') (sex =='M' ? obj[ind].FathID = row.IndivID : obj[ind].MothID = row.IndivID);
       row.Name = addedName(obj, row, parent);
       return row;
    };

    function addNewInd(fathID, mothID, sex, obj, ind, replace=false, parent){
        let row = NewInd(fathID, mothID, sex, obj, ind, replace, parent)
        if (typeof(ind)!='undefined') {
            obj.splice(ind+1, 0, row);
        } else {
            obj.push(row);
        }
        // obj.splice(1, 0, row);
    }

    function hasParents(row){//obj[i]
        return (row.FathID != '0' || row.MothID != '0');
    }

    function newParents(obj,i){ //i=row index
        if(hasParents(obj[i])) return
        //create parent and replace index row content
        addNewInd(0, 0, 'F', obj, i, true);
        addNewInd(0, 0, 'M', obj, i, true);
    }

    function partner(obj,i) {
        // someone of the other sex first: a donor, for a child of one of two women
        let same;
        for (var j = 0; j < obj.length; j++) {
            let other = obj[i].IndivID==obj[j].FathID ? obj[j].MothID : obj[i].IndivID==obj[j].MothID ? obj[j].FathID : undefined;
            if (other === undefined) continue;
            let r = getRow(obj, other);
            if (!obj[r] || obj[r].Sex != obj[i].Sex) return other;
            if (same === undefined) same = other;
        };
        return same
    }

    function newChild(obj,i,sex, n=famObj[keys[j]],forceCreation){
        for (let step = 0; step < n; step++) {        
            let spouse = partner(obj,i),
                spouseSex = (obj[i].Sex=='M' ? 'F' : 'M' );
            // if partner doesn't exist : create it
            if (typeof(spouse) == 'undefined' || forceCreation==true) {
                spouse = newName(obj);
                addNewInd(0, 0, spouseSex,obj,i); 
            }
            
            //define father and mother
            let fathID = (obj[i].Sex=='M' ? obj[i].IndivID : spouse),
                mothID = (obj[i].Sex=='M' ? spouse : obj[i].IndivID);
            
            // two women, two men: a child they adopted (js/family.js, sameSex)
            let of = getRow(obj, spouse), tied = obj[of] && obj[of].Sex == obj[i].Sex && /^[MF]$/.test(obj[i].Sex) &&
                obj.find(r => (r.FathID == spouse && r.MothID == obj[i].IndivID) || (r.MothID == spouse && r.FathID == obj[i].IndivID));
            if (tied) { fathID = tied.FathID; mothID = tied.MothID; }

            //create child
            addNewInd(fathID, mothID, sex, obj, i, false, obj[i]);
            if (tied) obj[i + 1].Option = lang.adopted_in;
        };
    };

    function newSiblings(obj, i, sex, n=famObj[keys[j]]){
        for (let step = 0; step < n; step++) {
            newParents(obj,i);
            addNewInd(obj[i].FathID, obj[i].MothID, sex,obj,i);
        }
    }

   //create array of individual to be inserted
   var keys = Object.keys(famObj);

   for (var j = 0; j < keys.length; j++) {
       switch(keys[j]){
           case 'brother':
               newSiblings(obj, index, 'M', famObj[keys[j]]);
               break;
            case 'sister':
                newSiblings(obj, index, 'F', famObj[keys[j]]);
                break;
            case 'sibling': // sex not known
                newSiblings(obj, index, 'U', famObj[keys[j]]);
                break;
            case 'son':
                newChild(obj,index,'M', famObj[keys[j]]);
                break;
            case 'daughter':
                newChild(obj,index,'F', famObj[keys[j]]);
               break;
            case 'child': // sex not known
                newChild(obj,index,'U', famObj[keys[j]]);
               break;
            case 'uncleP':
                newParents(obj,index);
                father=getRow(obj, obj[index].FathID);
                newSiblings(obj, father, 'M', famObj[keys[j]]);
                break;
            case 'auntP':
                newParents(obj,index);
                father=getRow(obj, obj[index].FathID);
                newSiblings(obj, father, 'F', famObj[keys[j]]);
                break;
            case 'uncleM':
                newParents(obj,index);
                mother=getRow(obj, obj[index].MothID);
                newSiblings(obj, mother, 'M', famObj[keys[j]]);
                break;
            case 'auntM':
                newParents(obj,index);
                mother=getRow(obj, obj[index].MothID);
                newSiblings(obj, mother, 'F', famObj[keys[j]]);
                break;
            case 'parents':
                newParents(obj,index);
                break;
            case 'spouse':
                newChild(obj,index,'F', 1, true);
                break;
            case 'spouseNoChild':   // a new partner, the couple with no children (Bennett: a barred line)
                newChild(obj,index,'U', 1, true);
                obj[index+1].Name = lang.no_children_name;
                obj[index+1].Option = lang.no_children;
                break;
            default:
                break;
        }
    };

    namePartners(obj, known);

    //load new data: one step of the table's undo when someone is added to it
    if (typeof(hotObj) !== 'undefined') hot.replaceData(obj); else hot.loadData(obj);
  }

// The language files of a page: the <script> whose src holds oldFile is replaced by newFile (the others holding it,
// as tool.html lists both languages, are removed so that it runs once). A promise, resolved once the new file has run
// (or failed to load).
function swapScript(oldFile, newFile) {
    var found = Array.prototype.filter.call(document.getElementsByTagName('script'), function (el) {
        return (el.getAttribute('src') || '').indexOf(oldFile) >= 0;
    });
    if (!found.length) return Promise.resolve();
    found.slice(0, -1).forEach(function (el) { el.parentNode.removeChild(el); });
    var last = found[found.length - 1], fresh = document.createElement('script');
    var done = new Promise(function (resolve) { fresh.onload = resolve; fresh.onerror = resolve; });
    fresh.src = newFile;
    last.parentNode.replaceChild(fresh, last);
    return done;
}

function setSetterLanguage(newLang, src=''){
    let fullLang = (newLang=="fr" ? "Français" : "English");
    let shortLang = (newLang=="fr" ? "Fr" : "Eng");

    $( "#LangSetterImg" ).attr("src", src+"/GeneTree/data/images/"+newLang+".svg");
    $( "#LangSetterImg" ).prop("alt", fullLang);
    $( "#LangSetterText" ).text(shortLang);

    localStorage.setItem("language", newLang);
    document.documentElement.lang = (newLang=="fr" ? "fr" : "en");   // the voice of a screen reader; js/site-footer.js
}

function setLanguage(oldLang, newLang){ 
    setSetterLanguage(newLang);

    //Replace all occurences of "oldscript.js" with "newscript.js" //relative path
    let root='';
    // if(window.location.pathname == "/GeneTree/docs/user-interface.html") root='../'
    // pages in docs/ load the language files from one level up; the tool pages
    // (/GeneTree/, index.html) from their own folder
    if (/\/docs\//.test(window.location.pathname)) root='../'

    // the language files run only for the language in GT_LANG (see lang-loader.js)
    window.GT_LANG = newLang;

    return Promise.all([
        swapScript(root + "lang/lang." + oldLang + ".js", root + "lang/lang." + newLang + ".js"),
        swapScript(root + "lang/story." + oldLang + ".js", root + "lang/story." + newLang + ".js")
    ])
}

// The family in the new language (a change of language keeps it): the diseases known in both languages
// (window.cancerKeyPairs, js/text-family.js: cancer_sein <-> breast_cancer...) in the columns Disease1..3, the keys
// "<disease>_diagnosis_age" and the legend (colours kept, the new language's defaults added); the names GeneTree gave
// in the language left ("Père", "Consultant(e)"...: oldTexts) in the new one. Diseases typed freely stay as they are.
// -> {rows, diseases}
function phenotypeWords(rows, from, to) {
    var out = {}, a = from === 'eng' ? 'labelEn' : 'label', b = to === 'eng' ? 'labelEn' : 'label';
    if (a === b) return out;
    (rows || []).forEach(function (r) {
        var ph = r && r.phenotype && typeof r.phenotype === 'object' ? r.phenotype : {};
        (ph.hpo || []).concat(ph.diseases || []).forEach(function (x) { if (x && x[a] && x[b] && x[a] !== x[b]) out[x[a]] = x[b]; });
    });
    return out;
}
// "Strabisme (HPO), pas de Scoliose (HPO)" in the comment: "Strabismus (HPO), no Scoliosis (HPO)"
function signsInLanguage(comment, phenotype, from, to) {
    if (typeof comment !== 'string' || comment.indexOf('(HPO)') < 0) return comment;
    var words = phenotypeWords([{phenotype: phenotype}], from, to), no = {fr: 'pas de ', eng: 'no '};
    Object.keys(words).sort(function (x, y) { return y.length - x.length; }).forEach(function (w) {
        comment = comment.split(no[from] + w + ' (HPO)').join(no[to] + words[w] + ' (HPO)').split(w + ' (HPO)').join(words[w] + ' (HPO)');
    });
    return comment;
}
// The health problems listed by the questionnaire of the patient outside cancer genetics (lang.ui_general_list), [French, English]
var GENERAL_DISEASES = [["épilepsie", "epilepsy"], ["retard de développement", "developmental delay"], ["déficience intellectuelle", "intellectual disability"], ["autisme", "autism"],
    ["surdité", "hearing loss"], ["malvoyance", "vision loss"], ["malformation de naissance", "birth defect"], ["maladie du cœur", "heart disease"], ["maladie musculaire", "muscle disease"],
    ["maladie des reins", "kidney disease"], ["maladie neurologique", "neurological disease"], ["diabète", "diabetes"]];
// The names it gives to the relatives the patient has not named, [French, English], with a number or not ("Sœur 2"). Those of the
// first list are enough to tell that the file is one of the questionnaire, in that language: "Son" alone may be someone's first name
var QUESTIONNAIRE_SURE = [["Grand-père paternel", "Paternal grandfather"], ["Grand-mère paternelle", "Paternal grandmother"], ["Grand-père maternel", "Maternal grandfather"], ["Grand-mère maternelle", "Maternal grandmother"],
    ["Autre conjointe du père", "Other partner of the father"], ["Autre conjoint de la mère", "Other partner of the mother"]];
var QUESTIONNAIRE_NAMES = QUESTIONNAIRE_SURE.concat([["Père", "Father"], ["Mère", "Mother"], ["Enfant", "Child"], ["Fils", "Son"], ["Fille", "Daughter"], ["Frère/Sœur", "Sibling"], ["Frère", "Brother"], ["Sœur", "Sister"],
    ["Oncle/Tante paternel(le)", "Paternal uncle/aunt"], ["Oncle paternel", "Paternal uncle"], ["Tante paternelle", "Paternal aunt"], ["Oncle/Tante maternel(le)", "Maternal uncle/aunt"],
    ["Oncle maternel", "Maternal uncle"], ["Tante maternelle", "Maternal aunt"], ["Conjoint", "Partner"]]);
function familyInLanguage(rows, diseases, from, to, oldTexts) {
    var col = {fr: 0, eng: 1}, map = {};
    // the NeuroDev diagnoses too (js/neurodev.js): "Épilepsie" <-> "Epilepsy"
    var pairs = $.extend({}, window.cancerKeyPairs || {}, window.gtNeurodev ? gtNeurodev.keyPairs() : {});
    Object.keys(pairs).forEach(function (k) {
        var pair = pairs[k];
        if (col[from] !== undefined && col[to] !== undefined) map[pair[col[from]]] = pair[col[to]];
        if (from === 'eng' && to === 'fr' && pair[2]) map[pair[2]] = pair[0];      // its former English name
    });
    GENERAL_DISEASES.forEach(function (pair) { if (col[from] !== undefined && col[to] !== undefined) map[pair[col[from]]] = pair[col[to]]; });
    // the HPO signs and the Orphanet diseases, by the names of their record: "Strabisme" <-> "Strabismus", "Syndrome Kabuki (?)"
    var words = phenotypeWords(rows, from, to);
    Object.keys(words).forEach(function (w) { if (!map[w]) { map[w] = words[w]; map[w + ' (?)'] = words[w] + ' (?)'; } });
    var name = {};
    DEFAULT_NAME_KEYS.concat(['index']).forEach(function (k) {
        if (typeof oldTexts[k] === 'string' && typeof lang[k] === 'string' && oldTexts[k] !== lang[k]) name[oldTexts[k]] = lang[k];
    });
    Object.keys(OPTION_WORDS).forEach(function (k) {     // "Grossesse", "FCS": the name of a pregnancy
        if (col[from] !== undefined && col[to] !== undefined) name[OPTION_WORDS[k][col[from]]] = OPTION_WORDS[k][col[to]];
    });
    if (col[from] !== undefined && col[to] !== undefined && from !== to && (rows || []).some(function (r) { return QUESTIONNAIRE_SURE.some(function (x) { return r && r.Name === x[col[from]]; }); }))
        QUESTIONNAIRE_NAMES.forEach(function (x) { if (!name[x[col[from]]]) name[x[col[from]]] = x[col[to]]; });
    // "Sœur2", "Fils-Tante pat": the number and the parent's name kept with the words of the new language
    var given = function (n) {
        if (name[n]) return name[n];
        var child = /^(.+?)(\d*)-(.+)$/.exec(n), m = /^(.+?)(\d+)$/.exec(n);
        if (child && [oldTexts.son, oldTexts.daughter, oldTexts.child, oldTexts.father, oldTexts.mother, oldTexts.brother, oldTexts.sister, oldTexts.sibling].indexOf(child[1]) >= 0) return (name[child[1]] || child[1]) + child[2] + '-' + given(child[3]);
        if (m && name[m[1]]) return name[m[1]] + m[2];
        if (m && name[m[1].trim()]) return name[m[1].trim()] + ' ' + m[2];         // "Sœur 2"
        var of = (oldTexts.ft_partnerOf || '').split('{name}');      // "Conjoint(e) de Frère"
        if (of.length === 2 && lang.ft_partnerOf && n.indexOf(of[0]) === 0 && n.length > of[0].length) return partnerNameOf(lang.ft_partnerOf, given(n.slice(of[0].length)));
        if (of.length === 2 && lang.ft_partnerOf && /de $/.test(of[0]) && n.indexOf(of[0].replace(/de $/, "d'")) === 0) return partnerNameOf(lang.ft_partnerOf, given(n.slice(of[0].length - 1)));       // "Conjoint(e) d'Élise"
        return n;
    };
    var out = JSON.parse(JSON.stringify(rows || [])).map(function (r) {
        var q = {};
        Object.keys(r).forEach(function (k) {
            var m = k.match(/^(.*)(_diagnosis_(?:age|year|proof))$/);
            q[m && map[m[1]] ? map[m[1]] + m[2] : k] = r[k];
        });
        if (Array.isArray(q.tumours)) q.tumours.forEach(function (t) { if (t && map[t.disease]) t.disease = map[t.disease]; });
        colsDiseases.concat('death_cause').forEach(function (c) { if (map[q[c]]) q[c] = map[q[c]]; });
        if (typeof q.Name === 'string') q.Name = given(q.Name);
        if (q.comment && !(q.patient_note && q.comment === q.patient_note)) q.comment = commentInLanguage(signsInLanguage(q.comment, q.phenotype, from, to), to);
        // the term of a pregnancy: "22 SA" <-> "22 wk"
        if (q.comment && /^(?:miscarriage|termination|stillbirth|ectopic|pregnancy)$/.test(optionKind(q.Option)))
            q.comment = to === 'eng' ? q.comment.replace(/(\d) ?SA\b/g, '$1 wk') : q.comment.replace(/(\d) ?(?:wk|weeks?)\b/g, '$1 SA');
        var kind = optionKind(q.Option);
        if (kind && col[to] !== undefined) q.Option = OPTION_WORDS[kind][col[to]];
        return q;
    });
    var legend = (diseases || []).map(function (d) { return $.extend({}, d, {type: map[d.type] || d.type}); });
    (typeof DEFAULT_DISEASES !== 'undefined' ? DEFAULT_DISEASES : []).forEach(function (d) {
        if (!legend.some(function (x) { return x.type === d.type; })) legend.push($.extend({}, d));
    });
    return {rows: out, diseases: legend};
}

// The rows of a file in the language of the page. The cancers are found by their name in the exports: "cancer_sein" is
// not a breast cancer for the page in English, and CanRisk was given a family without cancer.
function rowsInPageLanguage(rows) {
    var to = window.GT_LANG === 'eng' ? 'eng' : 'fr';
    return familyInLanguage(rows, [], to === 'eng' ? 'fr' : 'eng', to, {}).rows.map(function (r) {
        ['Disease1', 'Disease2', 'Disease3'].forEach(function (c) { if (r[c]) r[c] = diseaseCell(r[c]); });
        return oneKindOfCarrier(r);
    });
}
function coloursInPageLanguage(colours, rows) {
    var words = phenotypeWords(rows, window.GT_LANG === 'eng' ? 'fr' : 'eng', window.GT_LANG === 'eng' ? 'eng' : 'fr');
    var to = window.GT_LANG === 'eng' ? 1 : 0, pairs = $.extend({}, GENERAL_DISEASES, window.cancerKeyPairs || {}, window.gtNeurodev ? gtNeurodev.keyPairs() : {}), out = {};
    Object.keys(colours).forEach(function (type) {
        var k = Object.keys(pairs).filter(function (x) { return pairs[x].indexOf(type) >= 0; })[0];
        out[k ? pairs[k][to] : words[type] || type] = colours[type];
    });
    return out;
}

// What the questionnaire of the patient writes in a comment, in the two languages (lang.ui_…, both files are not loaded
// together): the file of a patient who answered in English is read in French by the doctor. A comment typed stays as it is.
var COMMENT_MARKS = [['cancer : ne sait pas', 'cancer: does not know'], ['cancer : sans réponse', 'cancer: not answered'],
    ['maladie : ne sait pas', 'disease: does not know'], ['maladie : sans réponse', 'disease: not answered'],
    ['enfants : sans réponse', 'children: not answered'], ['autre parent : sans réponse', 'other parent: not answered'],
    ['frères et sœurs : ne sait pas', 'brothers and sisters: does not know'], ['parenté des parents : ne sait pas', 'parents related: does not know']];
var COMMENT_UNTYPED = [['cancer, type non précisé', 'cancer, type not given'], ['maladie, non précisée', 'disease, not given']];
var COMMENT_SAID = [['décès à ', 'died at '], ['âge : ', 'age: '], ['diagnostic à ', 'diagnosed at '], ['début à ', 'began at ']];
var COMMENT_FIELDS = [['âge ou année du diagnostic', 'age or year of diagnosis'], ['âge ou année du début', 'age or year it began'],
    ['âge au décès', 'age at death'], ['âge', 'age'], ['année de naissance', 'year of birth'], ['date de naissance', 'date of birth']];
var COMMENT_CHECK = ['à vérifier, tel que saisi :', 'to check, as typed:'];
var COMMENT_UNITS = [['environ', 'about'], ['moins d\'un', 'less than one'], ['mois', 'months'], ['mois', 'month'], ['semaines', 'weeks'], ['semaine', 'week'], ['jours', 'days'], ['jour', 'day'], ['ans', 'years'], ['an', 'year']];
function commentInLanguage(comment, to) {
    if (typeof comment !== 'string' || !comment) return comment;
    var b = to === 'eng' ? 1 : 0, a = 1 - b, at = comment.indexOf(COMMENT_CHECK[a]), check = '', text = comment;
    if (at >= 0) {
        check = comment.slice(at + COMMENT_CHECK[a].length); text = comment.slice(0, at);
        check = check.replace(/([^«»“”(),]+?) ?(?:« ([^»]*) »|“([^”]*)”)/g, function (all, label, fr, en) {
            var field = COMMENT_FIELDS.filter(function (f) { return f[a] === label.trim(); })[0];
            return !field ? all : ' ' + field[b] + ' ' + (b ? '“' + (fr === undefined ? en : fr) + '”' : '« ' + (en === undefined ? fr : en) + ' »');
        });
        check = COMMENT_CHECK[b] + check;
    }
    COMMENT_UNTYPED.forEach(function (m) { if (text.indexOf(m[a]) === 0 || text.indexOf(', ' + m[a]) >= 0) text = text.replace(m[a], m[b]); });
    text = text.split(', ').map(function (part) {
        var mark = COMMENT_MARKS.filter(function (m) { return m[a] === part.trim(); })[0];
        if (mark) return mark[b];
        for (var i = 0; i < COMMENT_SAID.length; i++) {
            var of = COMMENT_SAID[i], k = part.indexOf(of[a]), value = part.slice(k + of[a].length);
            if (k < 0 || (k > 0 && !/: ?$/.test(part.slice(0, k))) || !/^(?:(?:environ|about) )?\d{1,3} (?:mois|months?|semaines?|weeks?|jours?|days?|ans?|years?)$/.test(value)) continue;
            return part.slice(0, k) + of[b] + COMMENT_UNITS.reduce(function (v, u) { return v.replace(new RegExp('(^|[^a-zà-ÿ])' + u[a] + '(?![a-zà-ÿ])'), function (all, before) { return before + u[b]; }); }, value);
        }
        return part;
    }).join(', ');
    return text + check;
}

// "environ 45 ans", "8 mois", typed beside an age in the questionnaire, in the other language
function unitsInLanguage(text, to) {
    var b = to === 'eng' ? 1 : 0;
    return COMMENT_UNITS.reduce(function (v, u) { return v.replace(new RegExp('(^|[^a-zà-ÿ])' + u[1 - b] + '(?![a-zà-ÿ])'), function (all, before) { return before + u[b]; }); }, String(text));
}

// The date of birth of the forms: "jj/mm/aaaa" or "dd/mm/yyyy", said before anything is typed, and again after a change of language
function maskBirthDate() {
    var $field = $('#dbirth'), hint = (typeof lang !== 'undefined' && lang.ed_dbirth_hint) || 'dd/mm/yyyy';
    if (!$field.length || !$.fn.inputmask) return $field;
    var value = $field.val();
    if ($field.data('gtMask')) $field.inputmask('remove').val(value);
    $field.attr('placeholder', hint);          // (before: inputmask puts back the one it found when the mouse leaves the field)
    return $field.data('gtMask', true).inputmask({alias: "datetime", inputFormat: "dd/mm/yyyy", placeholder: hint, showMaskOnHover: false}).attr('placeholder', hint);
}

// After a change of language, what was built in the previous one: the titles of the buttons above the drawing, the
// floating menu (closed), the editor of a person (shown again) and the texts under the symbols ("40 ans" / "40 y")
function drawingInLanguage() {
    var o = window.opts;
    if (!o || !document.getElementById(o.targetDiv)) return;
    if (window.gtToolbar) gtToolbar.retitle(o);
    if (window.NodeMenu && NodeMenu.close) NodeMenu.close();
    if (window.ptree && window.gtHistory && gtHistory.current(o)) {
        o.dataset = gtHistory.current(o);
        $('#' + o.targetDiv).empty();
        ptree.build(o);
    }
    var name = $('#id_name').val();
    if (name && window.gtNodes) gtNodes.refreshEditor(o, name);
}

// the cross of a window, as screen readers and its tooltip say it: "Fermer" ("Close" by default in jQuery UI)
function closeInLanguage(windows) {
    if (typeof lang === 'undefined' || !lang.nm_close) return;
    $(windows).filter('.ui-dialog-content').each(function () {
        if ($(this).dialog('instance')) $(this).dialog('option', 'closeText', lang.nm_close).dialog('widget').find('.ui-dialog-titlebar-close').attr('title', lang.nm_close);
    });
}
$(document).on('dialogopen', function (e) { closeInLanguage(e.target); });

var languageSwitching = null;
function updateLangage(oldLang, newLang) { 
    // some pages attach the language buttons twice: one switch at a time
    if (languageSwitching === newLang) return;
    languageSwitching = newLang;
    var oldTexts = (typeof lang !== 'undefined' ? $.extend({}, lang) : {});
    var filesLoaded = setLanguage(oldLang, newLang);

    // Fill in the texts only once the new language files have loaded. (A fixed 100 ms wait
    // used to leave the previous language's texts under the new flag on a slow connection.)
    filesLoaded.then(function() {
        languageSwitching = null;
        populateText();
        if ($('#dbirth').data('gtMask')) maskBirthDate();
        $(document).trigger('gtLanguage');
        autoStory();  // the clinical history in the new language
        closeInLanguage('.ui-dialog-content');      // (the windows open, or made before)
        if (typeof window.updateA4Info === 'function') window.updateA4Info();  // text size on A4
        if (typeof window.onLanguageChanged === 'function') window.onLanguageChanged(newLang);

        //update hot settings
        let checkBox = document.getElementById("myCheckOnco"),
            checkBoxHPO = document.getElementById("myCheckHPO");

        if(checkBox == null || checkBoxHPO == null) { drawingInLanguage(); return; }
        if (checkBox.checked == true){
            document.getElementById('myCheckHPO').checked = false;
            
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
            
        } else if (checkBoxHPO.checked == true){
          document.getElementById('myCheckOnco').checked = false;
          hot.updateSettings({
              cells: function (row, col, prop) {
                  isDiseaseProp = function(val) {return prop == val};
                  if (colsDiseases.some(isDiseaseProp)) {
                      var cellProperties = {};
                    //   cellProperties.type = 'dropdown';
                      return cellProperties;
                    }
                    if(prop=="Option") {
                        var cellProperties = {};
                        cellProperties.source = optionList();
                        return cellProperties;
                    }
                  },
                  columns: cols,
                  colHeaders: cols_header
          });
        } else { 
            hot.updateSettings({
                cells: function (row, col, prop) {
                    isDiseaseProp = function(val) {return prop == val};
                    if (colsDiseases.some(isDiseaseProp)) {
                        var cellProperties = {};
                        cellProperties.renderer = autRenderer2;
                        return cellProperties;
                    }
                    if(prop=="Option") {
                        var cellProperties = {};
                        cellProperties.source = optionList();
                        return cellProperties;
                    }
                },
                columns: cols,
                colHeaders: cols_header
            });
        }

        // the family is kept: its diseases and the names GeneTree gave are written in the new language
        var family = familyInLanguage(hot.getSourceData(), opts.diseases, oldLang, newLang, oldTexts);
        opts.diseases = (checkBox.checked == true ? family.diseases : []);
        sessionStorage.setItem('diseases', JSON.stringify(opts.diseases));
        hot.loadData(family.rows);
        if (window.tableTreeSync) tableTreeSync.toTree();
        autoStory();
        drawingInLanguage();

    });   
}

// The story is HTML: what the user typed (comment, name, risk factors, the name of a disease) is written as text,
// "<", ">" and "&" escaped, in the genetic tests, the operations and the tumours too. The Ids (name, father, mother) stay
// as they are, to find the people.
function storyEscaped(obj) {
    var esc = function (v) { return typeof v === 'string' ? v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : v; };
    var deep = function (v) {
        if (Array.isArray(v)) return v.map(deep);
        if (!v || typeof v !== 'object') return esc(v);
        var o = {};
        Object.keys(v).forEach(function (k) { o[k] = deep(v[k]); });
        return o;
    };
    return obj.map(function (p) {
        var q = {};
        Object.keys(p).forEach(function (k) {
            var key = /_diagnosis_age$/.test(k) ? esc(k) : k;
            q[key] = (k === 'name' || k === 'father' || k === 'mother') ? p[k] : /_gene_test$|^(?:genetic_analyses|surgeries|tumours)$/.test(k) ? deep(p[k]) : esc(p[k]);
        });
        return q;
    });
}

// Clinical history text. It takes a few milliseconds (under 5 ms for 80 people), so it is
// rebuilt by itself after each change of the table (autoStory); the button rebuilds it at once.
var storyEdited = false;  // the user has typed in the text: kept until the button is clicked, or another family is opened
$(document).on('gtFamilyReplaced', function () { storyEdited = false; });
// The people told by the clinical history: without an age or a year of birth that is not one ("née en 2030 (-4 ans)",
// "72 ans ans"), which stay marked in the table; `months` for a child under two.
// A trans man is "il", a trans woman "elle" (js/family.js); not a relative who is a parent in the tree, whose `sex` says which side
// the others are on ("paternel", "maternel")
function storyPeople(obj) {
    var parents = {};
    obj.forEach(function (p) { parents[p.father] = parents[p.mother] = true; });
    return obj.map(function (p) {
        let q = Object.assign({}, p), age = ageCell(q.age === undefined || q.age === null ? '' : String(q.age)), months;
        if (q.age !== undefined && q.age !== null) q.age = isBadAge(age) ? '' : age;
        if (q.yob !== undefined && q.yob !== null) q.yob = isBadBirthCell(q.yob) || String(q.yob) === '0' ? '' : q.yob;
        // a year of birth worked out from the age: the age only. An age given as "about 30": said so
        if (workedYob(q) && String(q.age == null ? '' : q.age) !== '') { q.worked_yob = q.yob; q.yob = ''; }
        if (isAboutAge(p)) q.about = true;
        if ((months = ageInMonths(q)) !== null) q.months = months;
        if (/^T[MF]$/.test(q.gender_identity || '') && (q.proband || !parents[q.name])) q.sex = family.saidSex(q);
        return q;
    });
}
// A comment without what is left to ask the patient: the questions without an answer, what is to be checked as it was typed
var STORY_CHECK = /(?:^|,\s*)(?:à vérifier, tel que saisi|to check, as typed) ?: ([\s\S]*)$/i;
function withoutQuestions(text) {
    return String(text).replace(STORY_CHECK, '').split(/,\s+|,$/).filter(function (x) { return x.trim() !== '' && !STORY_ASK.test(x.trim()); }).join(', ').trim();
}
// The year of birth was worked out from the age that was typed ("44 ans": 1983, or 1982)
function workedYob(p) {
    var yob = p.yob !== undefined ? p.yob : p.Yob;
    return !p.dbirth && p.yob_from_age !== undefined && p.yob_from_age !== null && String(p.yob_from_age) === String(yob) && String(p.status !== undefined ? p.status : p.Deceased) !== '1';
}
// A question of the questionnaire left open ("cancer : sans réponse") is answered once a cancer, or the absence of one, is entered:
// the comment without it. p: a person of the drawing or a row of the table
function answeredComment(p) {
    var text = p.comment;
    if (typeof text !== 'string' || !/sans réponse|ne sait pas|not answered|does not know/i.test(text)) return text;
    var ill = colsDiseases.map(function (c) { return p[c]; }).concat(Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k); }).map(function (k) { return k.replace(/_diagnosis_age$/, ''); })).filter(Boolean);
    var hpo = (p.phenotype || {}).hpo, signs = Array.isArray(hpo) && hpo.some(function (h) { return h.status !== 'excluded'; });
    var disease = ill.length > 0 || signs || p.no_disease === true, cancer = p.no_disease === true || p.no_cancer === true ||
        ill.some(function (k) { return STORY_CANCER.test(String(k).replace(/_/g, ' ')) || /^(?:cancer_|polypes?|polyps)|_cancer/i.test(k); });
    if (!disease && !cancer) return text;
    return text.split(/,\s+/).filter(function (x) {
        return !(STORY_ASK.test(x.trim()) && ((cancer && /^cancer/i.test(x.trim())) || (disease && /^(?:maladie|disease)/i.test(x.trim()))));
    }).join(', ');
}
// What the comments hold that is not for the letter: the HPO signs kept there for the table ("Strabisme (HPO)", told by the
// sentence of the phenotype), the marks of the patient's questionnaire ("cancer : sans réponse", "à vérifier, tel que saisi : …")
// and the patient's own words. {text: the comment without them, ask: ["cancer : sans réponse"], note: the patient's words}
var STORY_ABOUT = /^(?:.+ ?: )?(?:diagnostic à environ|début à environ|diagnosed at about|began at about) (\d{1,3}) (?:ans?|years?)$/i;       // "diagnostic à environ 45 ans": told with the disease
var STORY_ASK = /^(?:cancer|maladie|disease|enfants|children|autre parent|other parent|frères et sœurs|brothers and sisters|parenté des parents|parents related) ?: (?:ne sait pas|sans réponse|does not know|not answered)$/i;
function storyComment(p) {
    var said = answeredComment(p), text = String(said === undefined || said === null ? '' : said).trim(), ask = [], note = String(p.patient_note || '').trim();
    if (!text) return {text: text, ask: ask, note: ''};
    if (note && text.indexOf(note) >= 0) text = text.replace(note, ''); else note = '';
    text = text.replace(STORY_CHECK, function (all) { ask.push(all.replace(/^,\s*/, '')); return ''; });
    ((p.letter || {}).hpo || []).forEach(function (h) {          // those the sentence tells; another stays, without the mark
        [h.label, h.labelEn].filter(Boolean).forEach(function (l) { ['pas de ' + l, 'no ' + l, l].forEach(function (w) { text = text.split(w + ' (HPO)').join(''); }); });
    });
    text = text.split(' (HPO)').join('');
    text = text.split(/,\s+|,$/).filter(function (x) { x = x.trim(); if (STORY_ASK.test(x)) { ask.push(x); return false; } return x !== ''; }).join(', ');
    return {text: text.trim(), ask: ask.reverse(), note: note};
}
// The people as the letter tells them: their comment without what is not for it, and with the work-up that was normal
function storyNotes(obj) {
    var donor = {};
    obj.forEach(function (p) { var d = storyMarks(p).donor; if (d) donor[p.name] = d; });
    return obj.map(function (p) {
        var q = Object.assign({}, p), c = storyComment(p), gift = donor[p.father] || donor[p.mother];
        if (storyCancerUnsure(p)) q.cancer_unsure = true;
        if (storyChildrenUnsure(p)) q.children_unsure = true;
        // "diagnostic à environ 45 ans": "un cancer du sein à environ 45 ans", and not in brackets beside it
        q.about_diagnosis = [];
        c.text = c.text.split(/,\s+/).filter(function (x) {
            var m = STORY_ABOUT.exec(x.trim());
            if (!m || !storyDiseases(p).some(function (k) { return splitDiagnosisAges(p[k]).indexOf(String(Number(m[1]))) >= 0; })) return true;
            q.about_diagnosis.push(Number(m[1]));
            return false;
        }).join(', ');
        // "âge : 8 mois", "décès à 3 jours" beside an age of 0: in the place of "moins d'un an", "avant 1 an"
        if (String(p.age == null ? '' : p.age).trim() === '0') c.text = c.text.split(/,\s+/).filter(function (x) {
            var m = (String(p.status) === '1' ? /^(?:décès à|died at) (.+)$/i : /^(?:âge|age) ?: (.+)$/i).exec(x.trim());
            if (!m || !/^(?:(?:environ|about) )?\d{1,3} (?:mois|months?|semaines?|weeks?|jours?|days?)$/i.test(m[1])) return true;
            q.about = m[1];
            return false;
        }).join(', ');
        if (p.comment !== undefined || p.normal_workup) q.comment = [c.text, storyWorkup(p)].filter(Boolean).join(', ');
        if (gift && !p.hasOwnProperty('noparents') && !p.adopted_in) q.gift = gift;       // born of a donation, of a surrogate
        return q;
    });
}
// the patient said "about" of this age at diagnosis
function storyAboutDiagnosis(p, age) { return (p.about_diagnosis || []).indexOf(Number(age)) >= 0; }
// "bilan normal", "bilan normal à 45 ans", "à 1 an", "avant 1 an" (also under the symbol, js/pedigree.js)
function workupAt(age) {
    return isNaN(age) ? lang.workup_normal : age < 1 ? lang.workup_normal_baby : lang.workup_normal_at.replace('{age} ans', age + (age < 2 ? ' an' : ' ans')).replace('{age}', age);
}
// "bilan normal à 45 ans (cardiologique)"
function storyWorkup(p) {
    if (p.normal_workup !== true) return '';
    var age = parseInt(p.normal_workup_age, 10), kind = String(p.normal_workup_type || '').trim();
    return workupAt(age) + (kind ? ' (' + kind + ')' : '');
}
// The absence of a disease, as it was entered: 'disease' (no known disease), 'cancer' (no cancer, in a cancer consultation), 'cancer_only'
// (no cancer, outside one), '' when nobody said it: the letter does not say it either
function storyHealthy(p, onco) { return p.no_disease === true ? 'disease' : p.no_cancer === true ? (onco ? 'cancer' : 'cancer_only') : ''; }
// What is left to ask the patient, beside the clinical history: [{text: "cancer : sans réponse", names: ["Père", "Lina"]}], the patient's words first
function storyToAsk(dataset) {
    var out = [], by = {};
    (dataset || []).forEach(function (p) {
        var c = storyComment(p), name = p.civil_name || p.display_name || p.Name || p.name;
        if (c.note) out.unshift({text: lang.story_patient_note, names: [c.note]});
        c.ask.forEach(function (t) { if (!by[t]) out.push(by[t] = {text: t, names: []}); by[t].names.push(name); });
    });
    return out;
}
function showToAsk() {
    var $box = $('#storyToAsk'), list = $box.length ? storyToAsk(gtHistory.current(opts)) : [];
    $box.toggle(list.length > 0).find('ul').empty().append(list.map(function (x) { return $('<li>').text(x.text + lang.ui_colon + x.names.join(', '))[0]; }));
}
// in the clinical history, a child is not "Madame" (before 18), and "n'a pas d'enfant" is not written (before 15)
function storyYounger(p, age) { return p.age !== '' && p.age !== undefined && p.age !== null && Number(p.age) < age; }
function storyMinor(p) { return storyYounger(p, 18); }
function storyChild(p) { return storyYounger(p, 15); }
// the patient's questionnaire: "Je ne sais pas", no answer, or "Oui" without the cancer, in the comment (js/user-interface.js). "ne
// présente pas de pathologie cancéreuse" would say the contrary
function storyCancerUnsure(p) { return p.cancer_unsure === true || /(?:cancer|maladie) ?: ne sait pas|(?:cancer|disease): does not know|(?:cancer|maladie) ?: sans réponse|(?:cancer|disease): not answered|cancer, type non précisé|cancer, type not given|maladie, non précisée|disease, not given/i.test(p.comment || ''); }
function storyChildrenUnsure(p) { return p.children_unsure === true || /enfants ?: sans réponse|children: not answered/i.test(p.comment || ''); }
// "(mort subite)" in the comment of someone deceased: "ne présentait pas de pathologie notable" is not written before it
function storySudden(p) { return p.hasOwnProperty('status') && /mort subite|sudden (?:cardiac |unexplained )?death/i.test(p.comment || ''); }
// the brothers and sisters of the same two parents, by rows
function storySiblings(obj, i) {
    var p = obj[i];
    if (!p.father || p.hasOwnProperty('noparents')) return [];
    return obj.map(function (q, k) { return k !== i && q.father === p.father && q.mother === p.mother && !q.hasOwnProperty('noparents') ? k : -1; }).filter(function (k) { return k >= 0; });
}
// a twin of the person among the brothers and sisters: 'mztwin', 'dztwin', 'utwin' or ''
function storyTwin(p, q) { return ['mztwin', 'dztwin', 'utwin'].filter(function (t) { return p[t] && String(p[t]) === String(q[t]); })[0] || ''; }
// the ongoing pregnancies ("Grossesse" in the Option column), those kept by the test: [{term: '12', sex: 'F'}], from "12 SA" in the comment
function storyOngoing(obj, test) {
    return obj.filter(function (p) { return p.ongoing === true && isStoryPregnancy(p) && !p.hasOwnProperty('noparents') && test(p); })
        .map(function (p) { let t = /\b(\d{1,2})\s*(?:SA|sem\w*|weeks?|wk)\b/i.exec(p.comment || ''); return {term: t ? t[1] : '', sex: p.sex}; });
}
// The ages at diagnosis known, sorted: {ages: ['44'], years: ['2001'] (no year of birth), words: ['vers 50', 'je ne sais pas']}
function storyDiagnosisAges(ages) {
    let out = {ages: [], years: [], words: []};
    ages.forEach(function (a) {
        a = String(ageCell(String(a === undefined || a === null ? '' : a))).trim();
        if (a === '') return;
        if (isDiagnosisYear(a)) out.years.push(a);
        else if (!isBadAge(a)) out.ages.push(a);
        else if (!/^\d+$/.test(a) && !/ne sa(?:is|it) pas|inconnu|unknown|don'?t know|^nsp$/i.test(a)) out.words.push(a);   // "150": not an age, marked in the table
    });
    return out;
}

// The family of the clinical history: without the "SansEnfant" rows, but with the partners of the index case, also those
// without a child. On the index case, what the other rows no longer say: `partners` (their Ids.) and `related`, the
// couples who are related, in the tree or by the box "Consanguins": {parents: kin, <Id. of a partner>: kin}
function storyFamily(dataset, F) {
    F = F || family;
    dataset = F.expandGroups(dataset, {many: 2, mark: true});       // "3" in a symbol: told together by lang/story.*.js
    var rest = withoutNoChildren(dataset), at = getIndexRow(dataset), index = dataset[at === undefined ? 0 : at];
    if (!index) return rest;
    var kin = function (a, b) {
        var p = F.get(dataset, a), q = F.get(dataset, b), says = function (x, o) { return x && x.consanguineous && x.consanguineous !== true && [].concat(x.consanguineous).map(String).indexOf(String(o)) >= 0; };
        if (!p || !q) return null;
        var r = F.relation(dataset, a, b);
        if (r) return {up: Math.min(r.up, r.down), down: Math.max(r.up, r.down), full: r.full, double: r.double, elder: r.up <= r.down ? p.sex : q.sex};
        return says(p, b) || says(q, a) ? {} : null;
    };
    var parents = F.realParents(dataset, index), partners = F.partnersOf(dataset, index.name), related = {}, k;
    if (parents && (k = kin(parents[0], parents[1]))) related.parents = k;
    partners.forEach(function (n) { if ((k = kin(index.name, n))) related[n] = k; });
    // related parents: the index case, a parent or a grandparent is also a child, a brother or a sister of someone told.
    // `direct` is written there instead of their details, which have a line of their own (lang/story.*.js)
    var direct = {}, note = function (n, k) { if (n !== undefined && !direct[n]) direct[n] = k; };
    note(index.name, 'index');
    (parents || []).forEach(function (n, i) { note(n, ['father', 'mother'][i]); });
    (parents || []).forEach(function (n, i) { (F.realParents(dataset, F.get(dataset, n)) || []).forEach(function (g, j) { note(g, [['gpp', 'gmp'], ['gpm', 'gmm']][i][j]); }); });
    // a couple with no children because of an infertility: the reason ('' unknown), on each of the two
    var infertile = {};
    dataset.forEach(function (p) { if (p.no_children && p.infertility) [p.father, p.mother].forEach(function (n) { infertile[n] = String(p.comment == null ? '' : p.comment).trim(); }); });
    rest = rest.map(function (p) {
        if (direct[p.name]) p = Object.assign({}, p, {direct: direct[p.name]});
        if (infertile[p.name] !== undefined) p = Object.assign({}, p, {infertile: infertile[p.name]});
        return p.name === index.name ? Object.assign({}, p, {partners: partners, related: related}) : p;
    });
    partners.forEach(function (n) { if (!F.get(rest, n)) rest.push(Object.assign({}, F.get(dataset, n), {noparents: true})); });
    return rest;
}
function storyOfTable() {
    return buildStoryText(storyEscaped(storyFamily(FormatToDrawing(JSON.parse(JSON.stringify(hot.getSourceData()))))));
}
var storyWritten = null;    // the text as GeneTree wrote it, before what the user typed in it
function loadStory(){
    storyWritten = storyOfTable();
    document.getElementById('story').innerHTML = storyWritten;
    storyEdited = false;
    $('#storyStale').hide();
    storyCodes();
    showToAsk();
}

// The box "Codes [HP:…]" beside the clinical history: shown when the text holds codes, the choice kept on this
// computer. The codes are hidden, not removed: a text corrected by the user is left as it is.
function storyCodes() {
    var box = document.getElementById('storyCodes');
    if (!box) return;
    $('#storyCodesBox').toggle($('#story .story-code').length > 0);
    $('#story').toggleClass('story-no-codes', !box.checked);
}
$(document).ready(function () {
    var box = document.getElementById('storyCodes');
    if (!box) return;
    try { box.checked = localStorage.getItem('storyCodes') === '1'; } catch (e) {}
    $(box).on('change', function () {
        try { localStorage.setItem('storyCodes', box.checked ? '1' : '0'); } catch (e) {}
        storyCodes();
    });
    storyCodes();
});

var autoStoryTimer = null;
function autoStory() {
    if (!document.getElementById('story')) return;
    clearTimeout(autoStoryTimer);
    autoStoryTimer = setTimeout(function () {
        try {
            // a text the user has corrected is left as it is: when the family is no longer the one it tells, it is said
            if (storyEdited) $('#storyStale').toggle(storyWritten !== null && storyOfTable() !== storyWritten);
            else loadStory();
            showToAsk();
        } catch (e) { console.warn('story', e); } // table being edited: keep the last text
    }, 250);
}

function checkOption(obj,k,key) {
    return obj[k][key] == true;
}

function textOption(opt,textOption1, textOption2,prefixe,suffixe) {
    if(opt>0) {
        return (typeof(prefixe)!='undefined' ? prefixe : '') + opt + ' ' + (opt>1 ? textOption1 : textOption2)
        + (typeof(suffixe)!='undefined' ? suffixe : '');
    } else {
        return '';
    }
}

function getRowByName(obj, id) {
    for (var j = 0; j < obj.length; j++) {
        if (obj[j].name == id) {
            return j;
        };
    };
}
  

// ---------- the relatives of the clinical history (lang/story.*.js) ----------
var STORY_CANCER = /cancer|carcinom|m[ée]lanom|lymphom|leuc[ée]mi|leuk[ae]*mi|sarcom|my[ée]lom|gliom|blastom|tum(eu|ou?)r/i;
function storyDiseases(p) {
    return Object.keys(p).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; });
}
// A disease told in the past ("a présenté un cancer du sein à 52 ans"): a cancer, polyps, an accident (a stroke, a
// thrombosis...). The others are told in the present ("présente une épilepsie")
var STORY_EVENT = /^(polypes?|ad[ée]nomes?|avc|ait|idm|accident|infarctus|embolie|phl[ée]bite|thrombose|fracture|rupture|dissection|h[ée]morragie|m[ée]ningite|enc[ée]phalite|pneumonie|pneumothorax|septic[ée]mie|convulsions?|tentative)(?![a-zà-ÿ])/i;
function storyPastDisease(name) { name = String(name).replace(/_/g, ' '); return STORY_CANCER.test(name) || STORY_EVENT.test(name); }
function storyPastKey(key) { key = key.replace(/_diagnosis_age$/, ''); return storyPastDisease(key) || storyPastDisease(cleanDiseaseText(key)); }

// The genetic tests of a person ("<gene>_gene_test"), told in the clinical history: {pos: ['BRCA1'], neg: ['BRCA2'],
// vus: ['PALB2'], wait: ['ATM'], more: {BRCA1: 'c.68_69del, classe 5'}, panel: 'N' or 'W', the cancer panel of Nancy}. Without a result, and not awaited: not told. A gene whose result is already in the comment ("BRCA1+") is not told twice.
function storyGenes(p, evenInComment) {
    var out = {pos: [], neg: [], vus: [], wait: [], more: {}}, comment = evenInComment ? '' : String(p.comment == null ? '' : p.comment).toUpperCase();
    gtTests.list(p).forEach(function (x) {
        var gene = x.gene, kind = {P: 'pos', N: 'neg', V: 'vus', W: 'wait'}[x.result], more = kind === 'neg' ? '' : gtTests.inStory(x.t);
        if (!kind) return;
        if (!more && new RegExp('(^|[^A-Z0-9])' + gene.toUpperCase().replace(/[^A-Z0-9]/g, '\\$&') + '\\s*[+−-]').test(comment)) return;
        out[kind].push(gene);
        if (more) out.more[gene] = more;
    });
    // negative or awaited, without the list of its genes; what it found is told with its gene
    gtTests.analyses(p).forEach(function (a) { if (a.method === 'panel_nancy' && /^[NW]$/.test(gtTests.result(a))) out.panel = gtTests.result(a); });
    return out;
}

// A relative seen because a variant is known in the family: the genes found positive in someone else, unless the index case
// is the one in whom the whole gene was read first. [] for the first of a family
function storySought(obj, i) {
    var genes = [], me = obj[i];
    // outside cancer genetics, someone who has a disease or a sign came for it: nobody said it is for the variant of the family
    if (!storyOnco(obj) && (storyDiseases(me).length || ((me.phenotype || {}).hpo || []).some(function (h) { return h.status === 'present'; }) ||
        ((me.phenotype || {}).diseases || []).some(function (d) { return d.status !== 'excluded'; }))) return genes;
    obj.forEach(function (p, n) {
        if (n === i) return;
        gtTests.list(p).forEach(function (x) { if (x.result === 'P' && genes.indexOf(x.gene) < 0) genes.push(x.gene); });
    });
    return genes.filter(function (g) { return !gtTests.list(obj[i]).some(function (x) { return x.gene === g && x.result === 'P' && x.type !== 'T'; }); });
}

// The years of a diagnosis, for these ages: those that were given ("<disease>_diagnosis_year": in the letter, in the table, in the
// record or by the patient) and agree with the ages, else null. Not worked out: born on 4 December 1985, diagnosed at 38, is 2023
// or 2024. Born in April 1981, diagnosed in March 2026, at 44: 2026, a year more than year of birth + age.
// worked_yob (storyPeople): the year of birth is only worked out from the age, so the age at diagnosis is told with "vers"
function storyDiagnosisYears(p, disease, ages) {
    var said = String(p[disease + '_diagnosis_year'] || '').split(',').map(Number), yob = given(p.yob) ? p.yob : p.worked_yob;
    return given(yob) && said.length === ages.length && said.every(function (y, i) { var least = Number(yob) + Number(ages[i]); return y === least || y === least + 1; }) ? said : null;
}
// "2012", "2016, 2022" typed as an age at diagnosis: the years, kept beside the ages worked out from them; undefined for ages
function yearsTyped(value) {
    var parts = String(value === undefined || value === null ? '' : value).split(',').map(function (x) { return x.trim(); });
    return parts.every(function (x) { return /^(?:1[89]|20)\d\d$/.test(x); }) ? parts.join(', ') : undefined;
}

// The year of birth has changed ("56 ans", then born on 15/12/1965): the ages at diagnosis follow the years that were given ("cancer du
// sein en 2016": 51, no longer 45). An age that still agrees with its year is left: 45 in 2016 is right for 1970 as for 1971.
// p: a row of the table (Disease1, Age1...) or a person of the drawing -> what changes: {Age1: '51'}, {} for nothing
function diagnosisAgesAgain(p) {
    var out = {}, yob = p.Yob !== undefined ? p.Yob : p.yob;
    if (!/^\s*[12]\d{3}\s*$/.test(String(yob)) || isBadBirthCell(yob)) return out;
    Object.keys(p).forEach(function (k) {
        var m = /^(.+)_diagnosis_year$/.exec(k);
        if (!m || !p[k]) return;
        // the same disease twice: in one cell ("45, 51"), or in two columns
        var cells = [1, 2, 3].filter(function (i) { return p['Disease' + i] === m[1]; }).map(function (i) { return 'Age' + i; }).concat(m[1] + '_diagnosis_age')
            .filter(function (c) { return p[c] !== undefined && p[c] !== null; }).map(function (c) { return {key: c, ages: String(p[c]).split(',').map(function (a) { return a.trim(); })}; });
        var years = String(p[k]).split(',').map(Number), n = 0;
        if (cells.reduce(function (s, c) { return s + c.ages.length; }, 0) !== years.length) return;
        cells.forEach(function (c) {
            var ages = c.ages.map(function (a) {
                var y = years[n++], age = y - Number(yob), apart = age - Number(a);
                return /^\d{1,3}$/.test(a) && apart !== 0 && apart !== 1 && age >= 0 && age <= 110 ? String(age) : a;
            }).join(', ');
            if (ages !== c.ages.join(', ')) out[c.key] = ages;
        });
    });
    return out;
}

// The mode of the diseases (the boxes Onco / HPO above the table): without a disease, "pas de pathologie cancéreuse"
// in the mode Onco (also on the pages without the boxes), "pas de pathologie notable" otherwise
// The family itself says it too: diseases, and no cancer among them ("maladie de Huntington"), is not a cancer consultation
function storyOnco(obj) {
    var box = document.getElementById('myCheckOnco');
    if (box && box.checked === false) return false;
    if (!box || !Array.isArray(obj)) return true;
    var ill = false, cancer = false;
    // the patient's questionnaire of a general genetics consultation (js/user-interface.js)
    if (obj.some(function (p) { return p.consultation === 'generale'; })) ill = true;
    obj.forEach(function (p) {
        storyDiseases(p).forEach(function (k) { ill = true; if (STORY_CANCER.test(k) || /^(?:cancer_|polypes?|polyps)/i.test(k)) cancer = true; });
        if (p.letter) ill = true;
        if (/cancer|carcinom|BRCA|PALB2|MLH1|MSH[26]|PMS2/i.test(p.comment || '') ||
            gtTests.analyses(p).some(function (a) { return a.method === 'panel_nancy'; }) ||
            gtTests.list(p).some(function (x) { return gtTests.CANCER_GENES.test(x.gene.toUpperCase()); })) cancer = true;
    });
    return cancer || !ill;
}
// The rows of a file seen outside cancer genetics: signs or rare diseases in the records, no cancer nor test of a cancer gene
function outsideCancer(rows) {
    var signs = rows.some(function (r) { var ph = r.phenotype; return ph && typeof ph === 'object' && ((ph.hpo || []).length || (ph.diseases || []).length); });
    return signs && !rows.some(function (r) {
        return colsDiseases.map(function (c) { return r[c]; }).concat(Object.keys(r).filter(function (k) { return /_diagnosis_age$/.test(k); })).some(function (k) { return k && STORY_CANCER.test(String(k).replace(/_/g, ' ')); }) ||
            gtTests.list(r).some(function (x) { return gtTests.CANCER_GENES.test(x.gene.toUpperCase()); });
    });
}
// The disease a deceased person died of: the one the free text says ("décédé d'un cancer du côlon": death_cause), else the
// only one found at the age of death (not before one year: too wide). Any other is not said to be the cause: nobody wrote it
function storyDeathCause(p) {
    if (!p.hasOwnProperty('status')) return [];
    var said = p.death_cause && p.death_cause + '_diagnosis_age';
    if (said && storyDiseases(p).indexOf(said) >= 0) return [said];
    if (p.age === undefined || p.age === null || String(p.age).trim() === '') return [];
    if (Number(p.age) === 0) return [];        // both before one year: a disease found at birth, a death at eleven months
    var found = storyDiseases(p).filter(function (k) {
        var ages = splitDiagnosisAges(p[k]);
        return ages.length === 1 && String(ages[0]).trim() === String(p.age).trim();
    });
    return found.length === 1 ? found : [];
}
function isStoryLoss(p) { return !!(p.miscarriage || p.termination || p.stillbirth || p.ectopic); }

// An ongoing pregnancy is left out of the lists of relatives; with a cancer, it is a relative
function isStoryPregnancy(p) {
    if (p.ongoing === false) return false;       // someone whose sex is not known (Option empty in the table)
    return (p.sex == 'U' || p.ongoing === true) && !isStoryLoss(p) && !storyDiseases(p).some(function (k) { return STORY_CANCER.test(k); });
}

// What the boxes of the person's sheet say (js/nodes.js), told in the clinical history: {adopted: 'in' / 'out', carrier: true,
// copy: 'het' / 'hom' / 'compound_het', donor: 'sperm' / 'egg' / 'embryo' / 'surrogate'}. A carrier
// whose comment says it already ("conductrice DMD", "porteuse F508del") is not told twice.
function storyMarks(p) {
    var out = {}, on = function (v) { return v === true || v === 1 || v === '1' || v === 'true'; };
    if (on(p.adopted_in)) out.adopted = 'in'; else if (on(p.adopted_out)) out.adopted = 'out';
    if (!/(^|[^a-zà-ÿ])(porteur|porteuse|conducteur|conductrice|carrier)/i.test(String(p.comment == null ? '' : p.comment).replace(/(?:non|not? an?|pas)[ -]+(?:porteu(?:r|se)|conduct(?:eur|rice)|carrier)/gi, ''))) {
        if (on(p.carrier) || on(p.obligate)) out.carrier = true;
        if (out.carrier && /^(het|hom|compound_het)$/.test(p.copy_number)) out.copy = p.copy_number;
    }
    if (/^(sperm|egg|embryo|surrogate)$/.test(p.donor_type)) out.donor = p.donor_type;
    return out;
}
// Among brothers and sisters or children: the twin of another one of the list ('mztwin', 'dztwin', 'utwin'), told of both
function storyTwinIn(obj, list, k) {
    return list.map(function (j) { return j === k ? '' : storyTwin(obj[k], obj[j]); }).filter(Boolean)[0] || '';
}
// What is written about the pregnancies that ended (kind: 'miscarriage', 'termination'…) kept by the test: the term, the reason,
// the disease of the fetus. ['23 SA, amyotrophie spinale', '9 SA']
function storyLossNotes(obj, kind, test) {
    return obj.filter(function (p) { return p[kind] == true && !p.hasOwnProperty('noparents') && test(p); }).map(function (p) {
        var note = String(p.comment == null ? '' : p.comment).trim().replace(/\.$/, '');
        storyDiseases(p).forEach(function (k) {
            var name = cleanDiseaseText(k.replace(/_diagnosis_age$/, ''));
            if (note.toLowerCase().indexOf(name.toLowerCase()) < 0) note += (note ? ', ' : '') + name;
        });
        return note;
    }).filter(Boolean);
}
// Something to tell of a relative who is not close: a disease, a sign, a positive test, a carrier, a sudden death
function storyNotable(p, hasSigns) {
    return !!(storyDiseases(p).length || hasSigns(p) || storyGenes(p, true).pos.length || storyGenes(p, true).vus.length || gtOnco.sentences(p).length || storyMarks(p).carrier || storySudden(p));
}
// The family by blood, by rows: parents(k), childrenOf(k), climb(k) (every ancestor of k, k included, by the shortest way:
// {row: [k, ..., row]}), closest(a, b) (of two climbs, the ways to the closest common ancestor: {up, down})
function storyBlood(obj) {
    var rowOf = {};
    obj.forEach(function (p, k) { rowOf[p.name] = k; });
    var parents = function (k) {
        if (obj[k].hasOwnProperty('noparents')) return [];
        return [rowOf[obj[k].father], rowOf[obj[k].mother]].filter(function (r) { return r !== undefined; });
    };
    var climb = function (k) {
        var ways = {}, next = [[k]];
        while (next.length) {
            var way = next.shift(), top = way[way.length - 1];
            if (ways[top]) continue;
            ways[top] = way;
            parents(top).forEach(function (r) { next.push(way.concat(r)); });
        }
        return ways;
    };
    return {rowOf: rowOf, parents: parents, climb: climb,
        childrenOf: function (k) { return obj.map(function (p, r) { return r; }).filter(function (r) { return parents(r).indexOf(k) >= 0; }); },
        closest: function (mine, theirs) {
            var best;
            Object.keys(theirs).forEach(function (a) {
                if (mine[a] && (!best || mine[a].length + theirs[a].length < best.up.length + best.down.length)) best = {up: mine[a], down: theirs[a]};
            });
            return best;
        }};
}
// The family of a partner of the index case, which no other line tells: half of the genes of their children. The relatives
// by blood of the partner with something to tell (a comment is enough for a parent, a brother, a sister or a child), but
// for those of the index case: [{row, up, down, side, half}], the closest first; half: 'pat' or 'mat', of a half-brother
// The children of two people, one of them a donor or a surrogate (donor_type): {M: 1, F: 0, U: 0, P: 1 (ongoing pregnancies)}
function storyArtChildren(obj, a, b) {
    var out = {M: 0, F: 0, U: 0, P: 0};
    obj.forEach(function (p) {
        if (p.hasOwnProperty('noparents') || isStoryLoss(p) || !((p.father === a.name && p.mother === b.name) || (p.father === b.name && p.mother === a.name))) return;
        out[isStoryPregnancy(p) ? 'P' : /^[MF]$/.test(p.sex) ? p.sex : 'U']++;
    });
    return out;
}
function partnerRelatives(obj, index, partner, hasSigns) {
    var blood = storyBlood(obj), own = blood.climb(index), theirs = blood.climb(partner), out = [];
    obj.forEach(function (p, k) {
        if (k === partner || k === index || isStoryLoss(p) || isStoryPregnancy(p)) return;
        var ways = blood.climb(k), best = blood.closest(theirs, ways);
        if (!best || blood.closest(own, ways)) return;
        var up = best.up.length - 1, down = best.down.length - 1, comment = String(p.comment == null ? '' : p.comment).trim();
        if (!storyNotable(p, hasSigns) && !(up + down < 3 && up < 2 && down < 2 && comment)) return;
        var same = up === 1 && down === 1 ? blood.parents(k).filter(function (r) { return blood.parents(partner).indexOf(r) >= 0; }) : [];
        out.push({row: k, up: up, down: down, side: up < 2 ? '' : obj[best.up[1]].name == obj[partner].father ? 'pat' : 'mat',
            half: same.length === 1 ? (obj[same[0]].name == obj[partner].father ? 'pat' : 'mat') : ''});
    });
    return out.sort(function (a, b) { return (a.up + a.down) - (b.up + b.down) || b.up - a.up || a.row - b.row; });
}

// The blood relatives with a disease (or a sign) that the lines of the index case, the parents and the grandparents do
// not tell: great-grandparents, grandchildren, great-nephews, children of cousins...
// [{row, up, down, side, line, chain}]: `up` generations from the index case to the common ancestor, `down` from there
// to the relative; side 'pat' / 'mat'; line: the row of the grandparent it goes through; chain: the rows from the child
// of the common ancestor down to the relative
function distantRelatives(obj, index, hasSigns) {
    var blood = storyBlood(obj), rowOf = blood.rowOf, parents = blood.parents, climb = blood.climb, childrenOf = blood.childrenOf;

    // told already: these people, their brothers and sisters, and the children of those
    var told = {}, core = [index].concat(parents(index));
    parents(index).forEach(function (p) { core = core.concat(parents(p)); });
    childrenOf(index).forEach(function (c) { told[c] = true; });
    core.forEach(function (k) {
        told[k] = true;
        parents(k).forEach(function (p) {
            childrenOf(p).forEach(function (s) {
                told[s] = true;
                if (s !== k) childrenOf(s).forEach(function (c) { told[c] = true; });
            });
        });
    });

    var mine = climb(index), father = rowOf[obj[index].father], out = [];
    obj.forEach(function (p, k) {
        if (told[k] || isStoryLoss(p) || isStoryPregnancy(p) || !storyNotable(p, hasSigns)) return;
        var best = blood.closest(mine, climb(k));
        if (!best) return;                                             // related by marriage only
        out.push({row: k, up: best.up.length - 1, down: best.down.length - 1,
            side: best.up.length < 2 ? '' : best.up[1] === father ? 'pat' : 'mat', line: best.up[2], chain: best.down.slice(0, -1).reverse()});
    });
    // the descendants, the great-nephews, the father's side, the mother's side; in each, the closest first
    var rank = function (r) { return r.up < 2 ? r.up : r.side === 'pat' ? 2 : 3; };
    return out.sort(function (a, b) { return rank(a) - rank(b) || (a.up + a.down) - (b.up + b.down) || a.down - b.down || a.row - b.row; });
}

// The colour of a disease that has none yet: well apart from those of the family (white and near-white left out), the pale
// ones last; only then one at random. The cancers of the list are always in the legend: their colours are taken
var DISEASE_PALETTE = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#9a6324', '#f032e6', '#469990', '#800000',
    '#000075', '#bfef45', '#ffe119', '#dcbeff', '#aaffc3', '#808000', '#fabed4'];
// how far apart two colours look (CIE 1976, L*a*b*): 32 between two greens, 119 between a green and a red. Infinity for the name of a pattern
function colourGap(a, b) {
    var lab = [a, b].map(function (h) {
        if (!/^#[0-9a-f]{6}$/i.test(h)) return null;
        var c = [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
        var f = [(0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.95047, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], (0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.08883]
            .map(function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; });
        return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
    });
    return lab[0] && lab[1] ? Math.sqrt(lab[0].reduce(function (s, v, i) { return s + (v - lab[1][i]) * (v - lab[1][i]); }, 0)) : Infinity;
}
function newDiseaseColour(diseases) {
    var used = (diseases || []).map(function (d) { return String(d.colour).toLowerCase(); });
    // not beside a colour close to it (the green of the epilepsy, js/neurodev.js, and the next green), when there is another one
    var cancers = onco_full(), near = (diseases || []).filter(function (d) { return cancers.indexOf(d.type) < 0; }).map(function (d) { return d.colour; });
    var free = DISEASE_PALETTE.filter(function (c) { return used.indexOf(c) < 0; });
    return free.filter(function (c) { return near.every(function (u) { return colourGap(c, u) >= 33; }); })[0] || free[0] || '#' + ('00000' + Math.floor(Math.random() * 16777215).toString(16)).slice(-6).toUpperCase();
}

function cleanDiseaseText(patho) {
    if(dicoD().hasOwnProperty(patho.toLowerCase())) {
        return dicoD()[patho].replace(/_/g , " ")
    } else {
        return lowerFirstLetter(patho);
    }
}

function lowerFirstLetter(string) {
    if (/^[A-Z]{2}/.test(string)) return string;      // an acronym: "TDAH", "ADHD"
    return string.charAt(0).toLowerCase() + string.slice(1);
}

function capitaliseFirstLetter(string) {
    return string.charAt(0).toUpperCase() + string.slice(1);
}
// The names GeneTree gives, in both languages (only the texts of the page's language are loaded): a family entered in French, opened on the
// English page, keeps "Grand-Mère pat", which is not a name to draw. "Index": the files saved up to 0.11.1; "Consultant": a CanRisk file
// read again (written without "(e)", js/canrisk_file.js). Checked against lang/lang.*.js by tests/tool-page/three_journeys.js
var DEFAULT_NAMES = ["Index", "Consultant(e)", "Consultant", "Consultand", "Frère", "Sœur", "Frère/sœur", "Enfant", "Fils", "Fille", "Demi-frère pat", "Demi-sœur pat", "Demi-frère/sœur pat",
    "Demi-frère mat", "Demi-sœur mat", "Demi-frère/sœur mat", "Oncle/tante pat", "Oncle/tante mat", "Neveu", "Nièce", "Neveu/nièce",
    "Petit-fils", "Petite-fille", "Petit-enfant", "Cousin", "Cousine", "Cousin(e)", "Conjoint(e)", "Autre conjointe du père",
    "Autre conjoint de la mère", "Demi-oncle pat", "Demi-tante pat", "Demi-oncle/tante pat", "Demi-oncle mat", "Demi-tante mat",
    "Demi-oncle/tante mat", "Grossesse", "FCS", "IMG", "MFIU", "GEU", "Père", "Mère", "Oncle pat", "Oncle mat", "Tante pat",
    "Tante mat", "Grand-Père pat", "Grand-Mère pat", "Grand-Père mat", "Grand-Mère mat", "Frère/Sœur", "Oncle/Tante paternel(le)",
    "Oncle paternel", "Tante paternelle", "Oncle/Tante maternel(le)", "Oncle maternel", "Tante maternelle", "Brother", "Sister",
    "Sibling", "Child", "Son", "Daughter", "Half-brother pat", "Half-sister pat", "Half-sibling pat", "Half-brother mat",
    "Half-sister mat", "Half-sibling mat", "Uncle/aunt pat", "Uncle/aunt mat", "Nephew", "Niece", "Nephew/niece", "Grandson",
    "Granddaughter", "Grandchild", "Partner", "Father's other partner", "Mother's other partner", "Paternal half-uncle",
    "Paternal half-aunt", "Paternal half-uncle/aunt", "Maternal half-uncle", "Maternal half-aunt", "Maternal half-uncle/aunt",
    "pregnancy", "miscarriage", "termination", "stillbirth", "ectopic", "Father", "Mother", "Uncle pat", "Uncle mat", "Aunt Pat",
    "Aunt mat", "GrandFather pat", "GrandMother pat", "GrandFather mat", "GrandMother mat", "Paternal uncle/aunt", "Paternal uncle",
    "Paternal aunt", "Maternal uncle/aunt", "Maternal uncle", "Maternal aunt"];
var DEFAULT_PARTNERS = ['Conjoint(e) de ', "Conjoint(e) d'", 'Partner of '];
// Is the Name of a row still the one GeneTree gave it ("Consultant(e)", "Père", "Oncle pat2",
// "Grand-père paternel", the person's Id....), not a name typed by the user?
// Checked against the labels of the current language and the names of the templates.
var DEFAULT_NAME_KEYS = ['index', 'brother', 'sister', 'sibling', 'child', 'son', 'daughter',
    'halfBrotherPat', 'halfSisterPat', 'halfSiblingPat', 'halfBrotherMat', 'halfSisterMat', 'halfSiblingMat',
    'parentSiblingPat', 'parentSiblingMat', 'nephew', 'niece', 'nephewNiece', 'grandson', 'granddaughter', 'grandchild',
    'cousinM', 'cousinF', 'cousinU', 'ft_partner', 'ft_otherPartnerP', 'ft_otherPartnerM',
    'halfUnclePat', 'halfAuntPat', 'halfUncleAuntPat', 'halfUncleMat', 'halfAuntMat', 'halfUncleAuntMat',
    'pregnancy', 'miscarriage', 'termination', 'stillbirth', 'ectopic',
    'father', 'mother', 'unclePat', 'uncleMat', 'auntPat', 'auntMat', 'gpp', 'gmp', 'gpm', 'gmm',
    'ui_name_father', 'ui_name_mother', 'ui_rel_children', 'ui_rel_children_M', 'ui_rel_children_F',
    'ui_rel_siblings', 'ui_rel_siblings_M', 'ui_rel_siblings_F',
    'ui_rel_fatherSiblings', 'ui_rel_fatherSiblings_M', 'ui_rel_fatherSiblings_F',
    'ui_rel_motherSiblings', 'ui_rel_motherSiblings_M', 'ui_rel_motherSiblings_F'];

function isDefaultName(name, row) {
    var norm = function (s) {
        return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
    };
    var n = norm(name);
    if (n === '') return true;
    if (row && (n === norm(row.IndivID) || n === norm(row.name))) return true;   // drawn without a name: its Id.
    var labels = ['Conjoint', 'Partner'].concat(DEFAULT_NAMES), L = (typeof lang !== 'undefined' ? lang : {});
    ['miscarriage', 'termination', 'stillbirth', 'ectopic', 'pregnancy'].forEach(function (k) { labels.push.apply(labels, OPTION_WORDS[k]); });
    DEFAULT_NAME_KEYS.forEach(function (k) { if (typeof L[k] === 'string') labels.push(L[k]); });
    ['myData', 'myDataExtended1', 'myDataExtended2'].forEach(function (v) {
        var rows = (typeof window !== 'undefined' ? window[v] : undefined);
        if (Array.isArray(rows)) rows.forEach(function (r) { if (r && r.Name) labels.push(r.Name); });
    });
    var bare = n.replace(/\s*\d+$/, '');                                         // "Oncle pat2", "Frère 3"
    if (labels.some(function (l) { var x = norm(l); return x !== '' && (x === n || x === bare); })) return true;
    // a child added from the family structure: "Fils2-Tante pat9", "Fille-Frère3", "Enfant-Consultant(e)"
    // (lang.son / daughter / child, a number when there are several, "-", the parent's name)
    var childWords = ['fils', 'fille', 'enfant', 'son', 'daughter', 'child', 'pere', 'mere', 'frere', 'sœur', 'soeur', 'father', 'mother', 'brother', 'sister'];
    ['son', 'daughter', 'child', 'father', 'mother', 'brother', 'sister', 'sibling'].forEach(function (k) { if (typeof L[k] === 'string') childWords.push(norm(L[k])); });
    var composite = n.match(/^(.+?)\s*\d*\s*-\s*(.+)$/);
    if (composite && childWords.indexOf(composite[1]) >= 0) return true;
    // "Conjoint(e) de Frère"
    if (DEFAULT_PARTNERS.some(function (x) { return n.length > norm(x).length && n.indexOf(norm(x) + (/'$/.test(x) ? '' : ' ')) === 0; })) return true;
    if (typeof L.ft_partnerOf === 'string') {
        var parts = norm(L.ft_partnerOf).split('{name}');
        if (parts.length === 2 && n.length > parts[0].length && (n.indexOf(parts[0]) === 0 || n.indexOf(parts[0].replace(/de $/, "d'")) === 0)) return true;
    }
    return false;
}

// "Nom" and "Prénom": two fields of the forms, two keys of the data (last_name, first_name), and both together
// in civil_name, "DUPONT Marie", the surname in capitals first: the only key of older files, and the one read by the
// drawing, the story and the exports.

// The two fields as they are kept: {last: 'DUPONT', first: 'Marie'}
function cleanCivilParts(last, first) {
    var clean = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };
    last = clean(last).toUpperCase();
    first = clean(first);
    // "marie", "JEAN-PIERRE": "Marie", "Jean-Pierre"; "Marie-Hélène de J." and the initials "JP" are left as typed
    if (first === first.toLowerCase() || (first === first.toUpperCase() && !/^[BCDFGHJ-NP-TV-XZ]{2,3}$/.test(first)))
        first = first.toLowerCase().replace(/(^|[\s'’-])(\S)/g, function (m, sep, c) { return sep + c.toUpperCase(); });
    return {last: last, first: first};
}

function joinCivilName(last, first) {
    var p = cleanCivilParts(last, first);
    // several first names and no surname: unbreakable spaces, not to be read as a surname and a first name
    return p.last ? p.last + (p.first ? ' ' + p.first : '') : p.first.replace(/ /g, '\u00a0');
}

// Keep "Nom" and "Prénom" in a person: the three keys, or none of them when both fields are empty
function setCivilName(person, last, first) {
    var p = cleanCivilParts(last, first), all = {last_name: p.last, first_name: p.first, civil_name: joinCivilName(last, first)};
    for (var k in all) {
        if (all[k]) person[k] = all[k];
        else delete person[k];
    }
}

// "Nom" and "Prénom" of a person: {last, first, sure}. Read as they were typed when the two keys are there and still
// say the same as civil_name; otherwise civil_name is split, and sure is false when that is only a guess.
function civilNameParts(person) {
    var name = person && person.civil_name, key = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); };
    if (key(name) && (person.last_name || person.first_name) && key(joinCivilName(person.last_name, person.first_name)) === key(name))
        return {last: String(person.last_name || ''), first: String(person.first_name || ''), sure: true};
    return splitCivilName(name);
}

// A name written in one piece. "DE LA TOUR Anne", "de LA TOUR Anne", "Anne DE LA TOUR": the words in capitals are the
// surname; without capitals ("Martin Paul"): the first word; a single word without capitals: a first name.
function splitCivilName(name) {
    var words = String(name == null ? '' : name).split(/[ \t\n]+/).filter(Boolean), n = 0, i;
    var capitals = function (w) { return w === w.toUpperCase() && w !== w.toLowerCase(); };
    var initials = function (w) { return !/[^\s.'’-]{2}/.test(w); };                        // "J.", "J-P"
    var particle = function (w) { return /^(de|du|des|d['’]|la|le|les|van|von|den|der|el|al|ben)$/i.test(w); };
    var result = function (last, first, sure) {
        return {last: last.join(' '), first: first.join(' ').replace(/\u00a0/g, ' '), sure: sure};
    };
    for (i = 0; i < words.length; i++) {
        if (capitals(words[i]) && (i === 0 || !initials(words[i]))) n = i + 1;
        else if (!particle(words[i])) break;
    }
    // "DUPONT MARIE": the first name may be among the capitals; "DUPONT née MARTIN Marie": capitals on both sides
    if (n > 0) return result(words.slice(0, n), words.slice(n), n === words.length ? n === 1 :
        !words.slice(n).some(function (w) { return capitals(w) && !initials(w); }));
    if (words.length < 2) return result([], words, true);
    // "Marie DUPONT", "Anne de LA TOUR"
    for (i = words.length; i > 1 && ((capitals(words[i - 1]) && !initials(words[i - 1])) || (i < words.length && particle(words[i - 1]))); ) i--;
    if (i < words.length && words.slice(i).some(function (w) { return /[^\s.'’-]{3}/.test(w) && !particle(w); }))
        return result(words.slice(i), words.slice(0, i), !words.slice(0, i).some(capitals));
    // "Martin Paul", "Le Goff Anne": a guess, the order and the number of surnames are not known
    while (n < words.length - 2 && particle(words[n])) n++;
    return result(words.slice(0, n + 1), words.slice(n + 1), false);
}

// Ages at diagnosis of one disease in the drawing's data: "62" or, for the same disease
// several times, "56, 62" ("?" = age not known). Returns ['56', '62'] (unknown -> '').
function splitDiagnosisAges(value) {
    if (value === undefined || value === null) return [''];
    var s = String(value);
    if (s.indexOf(',') < 0) return [s.trim() === '?' ? '' : s.trim()];
    return s.split(',').map(function (a) { a = a.trim(); return a === '?' ? '' : a; });
}

// The ages at diagnosis typed as a year ("2001"), once the year of birth is known: a copy of the person with the ages
function withDiagnosisAges(p) {
    var out = null;
    Object.keys(p).forEach(function (k) {
        if (!/_diagnosis_age$/.test(k) || !/\d{4}/.test(String(p[k]))) return;
        var read = diagnosisAge(p[k], p.yob);
        if (!read.error && read.value !== String(p[k])) (out = out || Object.assign({}, p))[k] = read.value;
    });
    return out || p;
}

// The earliest known age at diagnosis, for BOADICEA / CanRisk ('' if none is known).
function firstDiagnosisAge(value) {
    var ages = splitDiagnosisAges(value);
    if (ages.length === 1) return ages[0];
    var known = ages.filter(function (a) { return /^\d+$/.test(a); }).map(Number);
    return known.length ? String(Math.min.apply(null, known)) : '';
}
