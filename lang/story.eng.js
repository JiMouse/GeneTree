// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'eng') {
function getPatho(obj, i,text_neg, text_pos) {
    let keys = Object.keys(obj[i]).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }),
        tag = '_diagnosis_age',
        result = '';
    
    let comment = (obj[i].hasOwnProperty('comment') ? ' ('+obj[i].comment+')' : '')
    if (!keys.length) return text_neg + comment
  
    for (var j = 0; j < keys.length; j++) {  
        let out = keys[j].substring(0, keys[j].length - tag.length),
            ages = splitDiagnosisAges(obj[i][keys[j]]),            // the same disease twice: "56, 62"
            known = ages.filter(function (a) { return a !== '' && a != null; }),
            n = ages.length;
        result = (result != '' ? result + (n > 1 ? " and " : " and a ") : (n > 1 ? text_pos.replace(/ a $/, ' ') : text_pos));
        if (n > 1) result += n + ' ';
        result += cleanDiseaseText(out) + (n > 1 ? 's' : '');
        if(known.length) {
          result += " diagnosed";
          result += " at the age of " + known.join(' and ') + " year old";
        }
    }; return result + comment
  }
  
  // A deceased relative with a disease: "who died of a breast cancer" (not "(deceased)
  // follow-up for a breast cancer"). A deceased relative without a disease keeps "(deceased)".
  function diedOf(o) {
    return o.hasOwnProperty('status') && Object.keys(o).some(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; });
  }
  function deathText(obj, k, civil) {
    return (civil.trim() != '' ? ',' : '') + ' who died'
      + (obj[k].age != '' && obj[k].age != null ? ' at the age of ' + obj[k].age : '');
  }

  function buildStoryText(obj) {
    let indexID = getRowPedigreeJS(obj,1);
    if (indexID === undefined) indexID = 0;
    if (!obj[indexID]) return '';
    // An index case without parents (a GEDCOM file) is tied to stand-in parents (noparents): none written
    let noParents = obj[indexID].hasOwnProperty('noparents'),
        text,
        father = noParents ? undefined : getRowPedigreeJS(obj, obj[indexID].father),
        mother = noParents ? undefined : getRowPedigreeJS(obj, obj[indexID].mother),
        sex = obj[indexID].sex;
  
    if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gpp = getRowPedigreeJS(obj, obj[father].father);
    if(father !== undefined && !obj[father].hasOwnProperty('noparents')) var gmp = getRowPedigreeJS(obj, obj[father].mother);
    if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gpm = getRowPedigreeJS(obj, obj[mother].father);
    if(mother !== undefined && !obj[mother].hasOwnProperty('noparents')) var gmm = getRowPedigreeJS(obj, obj[mother].mother);
    
    text = textIndex(obj, 0) + '<br>';
    if (father !== undefined) text += '<br>' + dico.pronom2[sex] +" father" + textline(obj, father);
    if (mother !== undefined) text += '<br>' + dico.pronom2[sex] +" mother" + textline(obj, mother);
  
    if(typeof(gpp) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" paternal grandfather" + textline(obj, gpp);
    if(typeof(gmp) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" paternal grandmother" + textline(obj, gmp);
    if(typeof(gpm) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" maternal grandfather" + textline(obj, gpm);
    if(typeof(gmm) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" maternal grandmother" + textline(obj, gmm);
    
    // Final polishing
    text = text.replace(/ \) \(/g, ''); //remove ") ("
    text = text.replace(/  /g, ' '); //replace double space by simple space
    text = text.replace(/\) \(/g, ', '); //replace ) (  by ", "
    text = text.replace(/one child : /g, ''); //remove "one child : " 
    return text;
  }
  
  function textIndex(obj, i){
      let result = {'index':'', 'child':'', 'fratrie':''},
          sex = obj[i].sex,
          status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
      
      //civil
      result.index = textCivil(obj,i);
      result.index += "comes for a genetic consultation to evaluate a possible familial predisposition";
      
      // motif de consultation
      let text_neg = '. On the day of the consultation, ' + dico.pronom3[sex] + ' does not present any cancerous pathology',
          text_pos = " in the context of a ";
      result.index += getPatho(obj, i,text_neg, text_pos)+'.';
  
      //enfant & conjoint
      let text_child_neg = " " + dico.pronom[sex] + " has no children.";
      result.child = getChildList(obj,i,text_child_neg);
  
      //fratrie
      let text_frat_neg = " " + dico.pronom[sex] + ' ' + dico.etre[status] + " an only child.";
      result.fratrie = getFratList(obj,i,text_frat_neg);
  
      //final
      return result.index + '<br>' + result.fratrie + '<br>' + result.child
  }
  
  function textline(obj, i){
    let result = {'civil':'', 'patho':'', 'child':'', 'fratrie':''},
        sex = obj[i].sex,
        status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
  
    //civil
    if (status == 'décés') {
      // "His paternal grandmother, born in 1930, died at the age of 49." / "His father died."
      let born = (obj[i].yob != '' && obj[i].yob != null ? ', ' + dico.naissance[sex] + ' in ' + obj[i].yob + ',' : '');
      result.civil = born + ' died' + (obj[i].age != '' && obj[i].age != null ? ' at the age of ' + obj[i].age : '');
    } else {
      result.civil = textCivil(obj,i)
      if(result.civil!='') {result.civil = ' ' + dico.etre[status] + ' ' + result.civil}
    }
  
    //patho
    let text_neg = (result.civil!='' ? '. ' + dico.pronom[sex]:'')  + ' do not '+ dico.presenter[status] + ' any cancer pathology',
        text_pos = (diedOf(obj[i]) ? " of a "   // "Her mother died at the age of 60 of a breast cancer"
          : (result.civil!='' ? '. ' + dico.pronom[sex]:'')  + ' ' + dico.presenter[status] + " follow-up for a "); //" et" + 
    result.patho = getPatho(obj, i,text_neg, text_pos)+'.';
  
    //fratrie
    let text_frat_neg = " " + dico.pronom[sex] + ' ' + dico.etre[status] + " an only child.";
    result.fratrie = getFratList(obj,i,text_frat_neg);
  
    //final
    return result.civil + result.patho  + ' ' + result.fratrie
  }
  
  // noDeath: leave out "(deceased at 45 year old)", written after it by deathText
  function textCivil(obj,i,noDeath){
    let sex = obj[i].sex,
        status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
  
    let out = (obj[i].proband == true ? dico.civil[sex] + ' ' 
              + (obj[i].yob != '' ? dico.etre[status] + ' ':'')
              : '');
    out += (obj[i].yob != '' && obj[i].yob != null  ? ' ' + dico.naissance[sex] + ' in ' + obj[i].yob : '');
    if (noDeath && status == 'décés') {}
    else if (obj[i].age != '' && obj[i].age != null) out += ' (' + (status == 'décés' ? dico.décés[sex] + " at " : "") + obj[i].age +' year old)';
    else if (status == 'décés') out += ' (' + dico.décés[sex] + ')';
    if(obj[i].proband == true && obj[i].yob != '') out += ' and '
    
    return out
  }
  

// The pregnancy losses after the children of a union: ", 2 miscarriages, 1 stillbirth" (nothing before them after "… :")
function storyLosses(before, parts) {
  var out = '';
  for (var p = 0; p < parts.length; p++) {
    var n = parts[p][0];
    if (n > 0) out += (/:\s*$/.test(before + out) ? '' : ', ') + n + ' ' + (n > 1 ? parts[p][1] : parts[p][2]);
  }
  return out;
}

  function getChildList(obj,i,text_child_neg, suffixe='.') {
    let child,
        child1 = [],
        child2 = [],
        fath,
        moth,
        sex = obj[i].sex;
    var fcs1=0, fcs2=0; //miscarriage
    var img1=0, img2=0; //termination
    var mfiu1=0, mfiu2=0; //stillbirth (MFIU)
    //grossesse : obj[k].sex == "U"
  
    for (var k = 0; k < obj.length; k++) {
      if ((obj[k].sex == "U" && !obj[k].stillbirth && !obj[k].miscarriage && !obj[k].termination) || obj[k].hasOwnProperty('noparents')) continue
      if (obj[k]['father'] == obj[i]['name'] || obj[k]['mother'] == obj[i]['name']) {
        if (typeof fath === 'undefined') {
          fath = obj[k]['father']
          moth = obj[k]['mother']
          if (checkOption(obj,k,'miscarriage')) {fcs1+=1
          } else if (checkOption(obj,k,'termination')) {img1+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
          }else{child1.push(k)}
        } else if(fath != obj[k]['father'] || moth != obj[k]['mother']) { //si 2ième union
          if (checkOption(obj,k,'miscarriage')) {fcs2+=1
          }else if (checkOption(obj,k,'termination')) {img2+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu2+=1
          }else{child1.push(k)}
        } else {   // the same union: a pregnancy loss is not a child (miscarriage, termination, stillbirth)
          if (checkOption(obj,k,'miscarriage')) {fcs1+=1
          } else if (checkOption(obj,k,'termination')) {img1+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
          } else child1.push(k)
        }
      };
    };
  
    //if no child and/or no miscariage
    if(child1 =='' && fcs1 == 0 && img1 == 0 && mfiu1 == 0) return text_child_neg
  
    function childText(child) {
      let result = [];
      for (var c = 0; c < child.length; c++) {
        let k = child[c]
        result = (result == '' ? result : result + ', ') + dico.enfant[obj[k].sex]
        let died = diedOf(obj[k]), civil = textCivil(obj, k, died);
        result += civil + (died ? deathText(obj, k, civil) : '');
  
        //patho
        let text_neg = '',
            text_pos = (died ? " of a " : " follow-up for a ");
        result += getPatho(obj, k,text_neg, text_pos);
      }
      return result
    }
    
    // text
    if(child2!="") {
      child = (child1.length>0 ? child1.length:'none') + (child1.length>1 ? ' children' : ' child') + " of a first union : ";
      child += childText(child1);
      child += storyLosses(child, [[fcs1,'miscarriages','miscarriage'],[img1,'terminations','termination'],[mfiu1,'stillbirths','stillbirth']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
      child += ' ; ' + (child2.length>0 ? child2.length:'none') + (child2.length>1 ? ' children' : ' child') + " of a second union : ";
      child += childText(child2);
      //child += '.'; //suffixe
      child += storyLosses(child, [[fcs2,'miscarriages','miscarriage'],[img2,'terminations','termination'],[mfiu2,'stillbirths','stillbirth']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
    } else {
      child = (child1.length>0 ? child1.length:'none') + (child1.length>1 ? ' children' : ' child') + ' : ';
      child += childText(child1);
      //child += '.';
      child += storyLosses(child, [[fcs1,'miscarriages','miscarriage'],[img1,'terminations','termination'],[mfiu1,'stillbirths','stillbirth']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
    }
    if(obj[i].proband == true) child = dico.pronom[sex]+ " a " + child
  
    // conjoint pour le cas index
    if (obj[i].proband == true && child != ".") {
      // conjoint 1 & 2
    }
    return child+suffixe;
  }
  
  function getFratList(obj,i,text_frat_neg) { 
    let frat, //fratrie
        fratpm = [],
        fratm = [],
        fratp = [],
        fath = obj[i]['father'],
        moth = obj[i]['mother'],
        sex = obj[i].sex,
        status = (obj[i].hasOwnProperty('status') ? 'décés' : 'vie');
  
    var fcs1=0,fcs2=0,fcs3=0;
    var img1=0, img2=0,img3=0;
    var mfiu1=0, mfiu2=0, mfiu3=0, mfiu; // stillbirths (MFIU)
        
    //si pas de parents définis
    if (typeof(fath) === 'undefined' || obj[i].hasOwnProperty('noparents')) return ''
    
    //select siblings
    for (var k = 0; k < obj.length; k++) {
      if (obj[k].sex == "U" && !obj[k].stillbirth && !obj[k].miscarriage && !obj[k].termination) continue   // a pregnancy loss of unknown sex is told
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] == moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        }else{fratpm.push(k)}
      }
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] != moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        }else{fratp.push(k)}
      }
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] != fath && obj[k]['mother'] == moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        }else{fratm.push(k)}
      }
    };
  
    fcs = Number(fcs1)+Number(fcs2)+Number(fcs3)
    img = Number(img1)+Number(img2)+Number(img3)
    mfiu = Number(mfiu1)+Number(mfiu2)+Number(mfiu3)
  
    //if no siblings and no miscarriage
    if(fratpm == '' && fratp == '' && fratm == '' && fcs == 0 && img == 0 && mfiu == 0) return text_frat_neg
    
    function fratText(frat, suf) {
      let result = [];
      for (var f = 0; f < frat.length; f++) {
        let k = frat[f]
        result = (result == '' ? result : result + ', ') + dico.fratrie[obj[k].sex]
        if(typeof(suf) !== 'undefined') result += suf
        let died = diedOf(obj[k]), civil = textCivil(obj, k, died);
        result += civil + (died ? deathText(obj, k, civil) : '');
  
        //patho
        let text_neg = '',
            text_pos = (died ? " of a " : " follow-up for a ");
        result += getPatho(obj, k,text_neg, text_pos);
  
        //child
        let text_child_neg = "";
        if(getChildList(obj,k,text_child_neg) != "") result += ' (' + getChildList(obj,k,text_child_neg,'') +')'; //str.substring(0, str.length() - 1);
  
      }
      return result
    }
    
    //text
    frat = dico.pronom[sex] + ' ' + dico.etre[status]  + " a sibling of " + (fratpm.length+1) + ' children' + ' : ';
    frat += fratText(fratpm);
    frat += '.';
    if(fratpm == '') frat = text_frat_neg
    frat += ' ' + textOption(fcs1,'miscarriages','miscarriage', dico.pronom2[sex]+' parents had ','.');
    frat += ' ' + textOption(img1,'terminations','termination', dico.pronom2[sex]+' parents had ','.');
    frat += ' ' + textOption(mfiu1,'stillbirths','stillbirth', dico.pronom2[sex]+' parents had ','.');
  
    if(fratp != ''){
      frat += ' ' + dico.pronom[sex] + " a ";
      frat += fratText(fratp, ' from '+dico.pronom2[sex]+" father");
      frat += '.';
      frat += ' ' + textOption(fcs2,'miscarriages','miscarriage',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(img2,'terminations','termination',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(mfiu2,'stillbirths','stillbirth',dico.pronom2[sex]+' parents had ','.');
    }
  
    if(fratm != ''){
      frat += ' ' + dico.pronom[sex] + " a ";
      frat += fratText(fratm, ' from '+dico.pronom2[sex]+" mother");
      frat += '.';
      frat += ' ' + textOption(fcs3,'miscarriages','miscarriage',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(img3,'terminations','termination',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(mfiu3,'stillbirths','stillbirth',dico.pronom2[sex]+' parents had ','.');
    }
    
    return frat;
    
  }
}
