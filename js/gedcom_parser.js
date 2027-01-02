// GEDCOM files (genealogy software): read into the rows of the table, and the family written as GEDCOM.
// A GEDCOM line: "level [@xref@] TAG [value]", the value a text or a pointer "@I12@". A record starts at level 0.

  // One line -> {level, tag, value}: the value is the line's text after the tag (a pointer alone when it starts
  // with one), else the xref of the line (level 0: "0 @I1@ INDI" -> INDI = "@I1@").
  function gedcomLine(text) {
    const m = text.trimStart().match(/^(\d*)\s(?:(@[^@\s][^@]*@)\s)?(_?[0-9A-Za-zÀ-ÿ_]+)(?:\s(.*))?$/);
    if (!m) throw new Error("Unreadable GEDCOM line: " + text.slice(0, 40));
    let value = m[2];
    if (m[4] !== undefined) {
      const pointer = m[4].match(/^@[^@\s][^@]*@/);
      value = pointer ? pointer[0] : m[4];
    }
    return {level: m[1], tag: m[3], value: value};
  }

  // The text of a file -> one object per record: its tag at level 0 (INDI, FAM...) with its value; each tag of
  // level 1 with its value; a tag deeper down as "<level 1 tag>.<tag>" ("BIRT.DATE").
  function parse(input) {
    const records = [];
    let record = null, parent = '';
    input.split(/\r\n|\n\r|\r|\n/).filter((l) => l.trim()).forEach(function (text) {
      const line = gedcomLine(text);
      if (line.level == 0) {
        if (record) records.push(record);
        record = {};
        record[line.tag] = line.value;
        return;
      }
      record = record || {};
      if (line.level == 1) { parent = line.tag; record[line.tag] = line.value; }
      else record[parent + '.' + line.tag] = line.value;
    });
    records.push(record || {});
    return records;
  }

  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  function gedCom_to_GeneTree (input) {
    let JSONdata = parse(input);
    let obj =[];

    // "@I12@" -> "12"; an Id. without a number, or whose number is taken ("@P1A@" after "@I1@"), gets a new one
    let ids = {}, taken = {};
    const people = JSONdata.filter(function (r) { return r.hasOwnProperty("INDI"); });
    people.forEach(function (r) {
      let n = (String(r.INDI).match(/^@\D*(\d+)@$/) || [])[1];
      n = n === undefined ? n : String(+n);
      if (n !== undefined && n !== '0' && !taken[n]) { ids[r.INDI] = n; taken[n] = true; }
    });
    let next = Object.keys(taken).reduce(function (m, n) { return Math.max(m, +n); }, 0) + 1;
    people.forEach(function (r) { if (!ids[r.INDI]) ids[r.INDI] = String(next++); });
    // "ABT 1900", "12 JAN 1960" -> "1960"; "UNKNOWN", "" -> ""
    const year = function (v) { return (String(v || '').match(/\b\d{4}\b/) || [''])[0]; };

    // get parents
    let objParents = {}, unknown = [], role = {};
    for(const row of JSONdata) {
      if(!row.hasOwnProperty("FAM")) continue;
      let couple = objParents[row.FAM] = {FathID: ids[row.HUSB] || "0", MothID: ids[row.WIFE] || "0"};
      if (couple.FathID !== "0") role[couple.FathID] = 'M';
      if (couple.MothID !== "0") role[couple.MothID] = 'F';
      // one parent only, often so in genealogy: the other one added, unknown (GeneTree draws both parents or none)
      if ((couple.FathID === "0") === (couple.MothID === "0") || !people.some(function (r) { return r.FAMC === row.FAM; })) continue;
      let other = {Name: '', IndivID: String(next++), Sex: couple.FathID === "0" ? 'M' : 'F', FathID: "0", MothID: "0", Affected: "1", Deceased: "0"};
      couple[other.Sex === 'M' ? 'FathID' : 'MothID'] = other.IndivID;
      unknown.push(other);
    }

    //get individuals
    for (const row of people) {
      let ind = {}, born = year(row["BIRT.DATE"]), died = year(row["DEAT.DATE"]), parents = objParents[row.FAMC] || {FathID: "0", MothID: "0"};
      // "Jean /DUPONT/": two slashes mark the surname ("Oncle/tante" is left as it is)
      ind["Name"] = String(row.NAME || '').replace(/\/([^\/]*)\//, ' $1 ').replace(/\s+/g, ' ').trim();
      // "/DUPONT/ Marie", as GeneTree writes it: the surname and the first name, for the clinical history
      const own = /^\s*\/([^\/]+)\/\s*([^\/]*)$/.exec(row.NAME || '');
      if (own) { ind["last_name"] = own[1].trim(); ind["first_name"] = own[2].trim(); ind["civil_name"] = ind["Name"]; }
      ind["IndivID"] = ids[row.INDI]
      ind["Sex"] = /^[MF]$/.test(row.SEX) ? row.SEX : role[ind["IndivID"]] || 'U'      // not given: that of a husband, of a wife
      if (born) ind["Yob"] = born;
      let day = /^\s*(\d{1,2})\s+([A-Z]{3})\s+(\d{4})\s*$/i.exec(row["BIRT.DATE"] || ''), month = day ? MONTHS.indexOf(day[2].toUpperCase()) + 1 : 0;
      let full = month && readBirthDate(day[1] + '/' + month + '/' + day[3]);
      if (full) ind["dbirth"] = full.date;
      ind["FathID"] = parents.FathID
      ind["MothID"] = parents.MothID
      ind["Affected"]="1"
      // the tag DEAT, with a date or not; the age at death when both years are known
      ind["Deceased"] = row.hasOwnProperty("DEAT") && !/^n/i.test(String(row.DEAT || '')) ? "1" : "0"
      if (ind["Deceased"] === "1" && born && died && +died >= +born) ind["Age"] = String(died - born);
      // alive: the age of today, exact from a full date, about from a year alone ("ABT 1991": the year too is about). Not above
      // 100: a genealogy often leaves the death out
      if (ind["Deceased"] === "0" && born) {
        const now = full ? String(full.age) : ageFromYear(born) || (+born === new Date().getFullYear() ? '0' : '');
        if (now !== '' && +now <= 100) {
          ind["Age"] = now;
          if (!full && now !== '0') ind["age_approx"] = now;
          if (!full && /^\s*(?:ABT|EST|CAL)\b/i.test(row["BIRT.DATE"] || '')) ind["yob_from_age"] = born;
        }
      }
      if (/^adopted$/i.test(String(row["FAMC.PEDI"] || '').trim()) && typeof lang !== 'undefined') ind["Option"] = lang.adopted_in;
      obj.push(ind)
    }
    obj = obj.concat(unknown);
    // A GEDCOM file names no index case: take person 1 (GeneTree's index), else the first one,
    // and put it first like in GeneTree's own files. Without it the clinical history failed.
    if (obj.length) {
      let p = obj.findIndex(function (o) { return o.IndivID === "1"; });
      if (p < 0) p = 0;
      obj[p].proband = true;
      if (p > 0) obj.unshift(obj.splice(p, 1)[0]);
    }
    return obj;
  }

  // "/DUPONT/ Marie": the surname between slashes, when it is known and is in the name shown
  function gedcomName(p) {
    const shown = String(p.display_name || ''), last = String(p.last_name || '').trim();
    if (!last || shown !== String(p.civil_name || '') || shown.indexOf(last) !== 0 || /\//.test(shown)) return shown;
    return ('/' + last + '/' + shown.slice(last.length)).trim();
  }

  function ExportGEDCOM(JSONData) {
    var arrData = typeof JSONData != 'object' ? JSON.parse(JSONData) : JSONData,
        tree = '',   
        row = "0 HEAD\r\n1 GEDC\r\n2 VERS 5.5.5\r\n2 FORM LINEAGE-LINKED\r\n3 VERS 5.5.5\r\n1 CHAR UTF-8\r\n1 SOUR GeneTree"
        +"\r\n0 @U@ SUBM\r\n1 NAME gedcom.org",
        fileName = datedName('GEDCOM_') + '.ged';
        
    // Put the header
    tree += row;

    //Set warning
    let warning='';

    // populate parents obj
    let objFam = {};
    let famsOf = {};   // person -> the families where he or she is a parent (FAMS)
    let childrenOf = {};   // family -> its children (CHIL)
    let FAMid = 1
    let FAMtree = '';

    for (var i = 0; i < arrData.length; i++) {
      // for each ind => create row with parents
      let father = (arrData[i].hasOwnProperty('father') && !arrData[i].hasOwnProperty('noparents') ? arrData[i][ 'father' ] : '0'),
          mother = (arrData[i].hasOwnProperty('mother')&& !arrData[i].hasOwnProperty('noparents') ? arrData[i][ 'mother' ] : '0');

      if(father == '0' || mother == '0') {continue;}
      if(objFam.hasOwnProperty(father+"/"+mother)) {
        childrenOf[objFam[father+"/"+mother]].push(arrData[i]['name']);
        continue;
      }
      objFam[father+"/"+mother] = FAMid;
      childrenOf[FAMid] = [arrData[i]['name']];
      [father, mother].forEach(function (id) { (famsOf[id] = famsOf[id] || []).push(FAMid); });
      
      FAMid +=1;
    }

    // Each family: its parents and its children. A person points back to it with FAMC (child) and FAMS (parent).
    Object.keys(objFam).forEach(function (couple) {
      let id = objFam[couple], parents = couple.split('/');
      FAMtree += '\r\n' + `0 @F${id}@ FAM`
              + '\r\n' + `1 HUSB @I${parents[0]}@`
              + '\r\n' + `1 WIFE @I${parents[1]}@`
              + childrenOf[id].map(function (child) { return '\r\n' + `1 CHIL @I${child}@`; }).join('');
    });

    // Adding each ind
    for (var i = 0; i < arrData.length; i++) {
        
      let name= gedcomName(arrData[i]);
      let ind = arrData[i]['name'];
      let sex = arrData[i]['sex'];

      let father = (arrData[i].hasOwnProperty('father') && !arrData[i].hasOwnProperty('noparents') ? arrData[i][ 'father' ] : '0'),
          mother = (arrData[i].hasOwnProperty('mother')&& !arrData[i].hasOwnProperty('noparents') ? arrData[i][ 'mother' ] : '0');
       
      indRow=['0', `@I${ind}@`, "INDI"].join(' ');
      nameRow=['1', "NAME", name].join(' ');   // UTF-8 (CHAR): the accents are kept
      sexRow=['1', "SEX", sex].join(' ');
      row = [indRow, nameRow, sexRow].join('\r\n');

      //add yob
      let yob = arrData[i]['yob'];
      if(yob != undefined && yob != null && yob != '') {
        yobRow=['1', "BIRT"].join(' ');
        // the full date when it is known ("17 MAR 2020"); a year worked out from the age is about
        let full = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(arrData[i]['dbirth'] || ''));
        let about = !full && arrData[i]['yob_from_age'] !== undefined && String(arrData[i]['yob_from_age']) === String(yob);
        yobRow+= '\r\n' + (['2', "DATE", full ? [full[1], MONTHS[full[2] - 1], full[3]].join(' ') : (about ? 'ABT ' : '') + yob].join(' '));
        row = row + '\r\n' + yobRow
      }

      // deceased: the year of death is only known through the age ("ABT")
      if (String(arrData[i]['status']) === '1') {
        let age = parseInt(arrData[i]['age'], 10), born = (String(yob === undefined || yob === null ? '' : yob).match(/\b\d{4}\b/) || [])[0];
        row += '\r\n1 DEAT' + (born && age >= 0 ? '\r\n2 DATE ABT ' + (+born + age) : ' Y');
      }

      //if parents
      if(objFam.hasOwnProperty(father+"/"+mother)) {
        FAMCid = ['1', "FAMC", `@F${objFam[father+"/"+mother]}@`].join(' ');
        row += '\r\n' + FAMCid;
        if (arrData[i]['adopted_in']) row += '\r\n2 PEDI adopted';
      }

      //families where the person is a parent
      (famsOf[ind] || []).forEach(function (id) { row += '\r\n' + `1 FAMS @F${id}@`; });
      
      tree +=  '\r\n' + row;
    }
    tree += FAMtree // Add each families
    tree += "\r\n0 TRLR" //Tailer

    if(warning!='') {
        alert('Fichier GEDCOM non conforme : '+ warning);
        return;
    }

    // Downloading the new generated tree.
    // For IE >= 9
    if(window.navigator.msSaveOrOpenBlob) {
    var fileData = [tree];
    blobObject = new Blob(fileData);
    window.navigator.msSaveOrOpenBlob(blobObject, fileName);
    } else { 
    // For Chome/Firefox/Opera
    var uri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(tree);
    var link = document.createElement("a");    
    link.href = uri;
    link.style = "visibility:hidden";
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    }
}
