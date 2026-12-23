// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'eng') {
function getPatho(obj, i,text_neg, text_pos) {
    let keys = Object.keys(obj[i]).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }),
        tag = '_diagnosis_age',
        result = '';
    
    let comment = (String(obj[i].comment == null ? '' : obj[i].comment).trim() ? ' ('+obj[i].comment+')' : '')   // an empty comment: no "()"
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

  // ---------- phenotype (HPO, Orphanet): js/phenotype-letter.js ----------
  // Each person with a record gets `letter`; what the record holds is taken out of the diseases, so that a sign
  // is told once, in its own sentence, and not as a cancer ("suivie pour un scoliose")
  function withPhenotypes(obj) {
    let E = typeof GeneTreePhenotype === 'undefined' ? null : GeneTreePhenotype;   // not loaded on the pages of docs/
    if (!E || !E.letterRecord) return obj;
    return obj.map(function (p) {
      if (!p.phenotype) return p;
      let o = Object.assign({}, p), tag = '_diagnosis_age',
          keys = Object.keys(o).filter(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }),
          L = E.letterRecord(p.phenotype, keys.map(function (k) { return {name: k.slice(0, -tag.length), age: o[k]}; }));
      keys.forEach(function (k) { if (L.covers(k.slice(0, -tag.length))) delete o[k]; });
      if (L.record) o.letter = L.record;
      return o;
    });
  }
  function hasSigns(p) { return !!p.letter && GeneTreePhenotype.letterHasPresent(p.letter); }
  function phenoText(p, options) {
    if (!p.letter) return '';
    return GeneTreePhenotype.letterText(p.letter, Object.assign({
      lang: 'en',
      escape: function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
      code: function (id) { return '<span class="story-code"> [' + id + ']</span>'; }   // shown or hidden by the box "Codes"
    }, options));
  }
  function spaced(a, b) { return b ? a + ' ' + b : a; }
  // in a list of brothers, sisters or children: " présentant…"
  function phenoInline(p) {
    if (!p.letter) return '';
    return phenoText(p, {inline: true, past: p.hasOwnProperty('status'), after: Object.keys(p).some(function (k) { return /_diagnosis_age$/.test(k) && k !== 'approx_diagnosis_age'; }), comma: GeneTreePhenotype.letterComma});
  }
  // the pregnancies are only counted in the letter: those with signs are told after the count
  function fetusText(obj, father, mother, self) {
    return obj.filter(function (p) {
      if (!p.letter || p.name == self || p.hasOwnProperty('noparents')) return false;
      let parent = father === undefined ? (p.father == mother || p.mother == mother) : (p.father == father || p.mother == mother);
      return parent && (p.miscarriage || p.termination || p.stillbirth || p.ectopic || p.sex == 'U');
    }).map(function (p) {
      let kind = p.termination ? lang.termination : p.stillbirth ? lang.stillbirth : p.ectopic ? lang.ectopic : p.miscarriage ? lang.miscarriage : lang.pregnancy;
      return phenoText(p, {subject: 'A fetus (' + kind + ')', past: !!(p.termination || p.stillbirth || p.miscarriage || p.ectopic)}) + '.';
    }).join(' ');
  }

  function buildStoryText(obj) {
    obj = withPhenotypes(obj);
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
    
    text = textIndex(obj, 0);
    // neurodevelopment of the index case (js/neurodev.js)
    if (typeof gtNeurodev !== 'undefined' && obj[indexID].neurodev) text += ' ' + gtNeurodev.narrative(obj[indexID].neurodev, 'en');
    text += '<br>';
    if (father !== undefined) text += '<br>' + dico.pronom2[sex] +" father" + textline(obj, father);
    if (mother !== undefined) text += '<br>' + dico.pronom2[sex] +" mother" + textline(obj, mother);
  
    if(typeof(gpp) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" paternal grandfather" + textline(obj, gpp);
    if(typeof(gmp) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" paternal grandmother" + textline(obj, gmp);
    if(typeof(gpm) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" maternal grandfather" + textline(obj, gpm);
    if(typeof(gmm) !== 'undefined') text += '<br>' + dico.pronom2[sex] +" maternal grandmother" + textline(obj, gmm);
    
    if (obj.some(function (p) { return p.letter; })) text = text.split('<br>').map(GeneTreePhenotype.finishList).join('<br>');
    // Final polishing
    text = text.replace(/ \) \(/g, ''); //remove ") ("
    text = text.replace(/  /g, ' '); //replace double space by simple space
    text = text.replace(/\) \(/g, ', '); //replace ) (  by ", "
    text = text.replace(/one child : /g, ''); //remove "one child : " 
    return text;
  }
  
  // What the index case's own fields say, as in French (story.fr.js): the receptors of the tumour, the risk factors
  // of CanRisk, the positive genetic tests. " Sentence. Sentence."
  function indexDetails(p) {
    let who = dico.pronom[p.sex], poss = ({M: 'His', F: 'Her'})[p.sex] || 'Their', out = [], known = function (k) { return p[k] !== undefined && p[k] !== null && p[k] !== ''; };
    let receptors = [['er', 'oestrogen receptor'], ['pr', 'progesterone receptor'], ['her2', 'HER2'], ['ck14', 'CK14'], ['ck56', 'CK5/6']]
      .filter(function (r) { return /^[PN]$/.test(p[r[0] + '_bc_pathology']); })
      .map(function (r) { return r[1] + (p[r[0] + '_bc_pathology'] === 'P' ? ' positive' : ' negative'); });
    if (receptors.length) out.push('Breast tumour: ' + receptors.join(', '));
    if (known('menarche')) out.push(who + ' was ' + p.menarche + ' at menarche');
    if (known('first_birth')) out.push(who + ' was ' + p.first_birth + ' at the birth of the first child');
    if (p.oc_use === 'N') out.push(who + ' has never taken the combined contraceptive pill');
    else if (known('oc_use')) {
      let use = String(p.oc_use).replace('<', '').split(':');
      let years = lang['OC_yrs_radio' + use[1] + '_txt'] || (use[1] ? use[1] + (use[1] > 1 ? ' years' : ' year') : '');
      out.push(who + ' has taken the combined contraceptive pill' + (use[0] === 'C' ? ' (within the last two years)' : '') + (years ? ' for ' + years.trim() : ''));
    }
    if (p.mht_use === 'N') out.push(who + ' has not taken hormone replacement therapy');
    else if (known('mht_use')) out.push(who + ' has taken hormone replacement therapy' + (p.mht_use === 'F' ? ' (stopped more than five years ago)'
      : p.mht_use_type ? (p.mht_use === 'E' ? ', oestrogen only' : '') + ' (within the last five years)' : '') + (known('mht_use_yrs') ? ', for ' + p.mht_use_yrs + ' years in total' : ''));
    if (known('bmi')) out.push(poss + ' BMI is ' + p.bmi + ' kg/m²');
    if (known('hgt')) out.push(poss + ' height is ' + p.hgt + ' cm');
    if (known('wgt')) out.push(poss + ' weight is ' + p.wgt + ' kg');
    if (known('hc')) out.push(poss + ' head circumference is ' + p.hc + ' cm');
    if (known('alcohol')) out.push(poss + ' mean daily alcohol intake is ' + (isNaN(p.alcohol) ? p.alcohol : Math.round(p.alcohol * 10) / 10) + ' g');
    if (p.menopause === 'N') out.push(who + ' is not menopausal');
    else if (known('menopause')) out.push(who + ' was ' + p.menopause + ' at menopause');
    if (known('mdensity')) out.push(poss + ' BI-RADS score (breast density) is "' + p.mdensity + '" (' + lang.mdensity[p.mdensity] + ')');
    if (known('tl')) out.push(who + (p.tl === 'N' ? ' has not had' : ' has had') + ' a tubal ligation');
    if (known('endo')) out.push(who + (p.endo === 'N' ? ' does not have' : ' has') + ' endometriosis');
    let tests = ['brca1', 'brca2', 'palb2', 'atm', 'chek2', 'bard1', 'rad51d', 'rad51c', 'brip1', 'hoxb13']
      .filter(function (g) { return p[g + '_gene_test'] && p[g + '_gene_test'].result === 'P'; }).map(function (g) { return g.toUpperCase() + '+'; });
    if (tests.length) out.push('Genetic test: ' + tests.join(', '));
    return out.map(function (t) { return ' ' + t + '.'; }).join('');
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
      if (hasSigns(obj[i])) text_neg = '';   // told by the sentence of the phenotype
      result.index += getPatho(obj, i,text_neg, text_pos)+'.';
      let inContext = result.index.indexOf(text_pos) > 0;
      result.index += indexDetails(obj[i]);
      if (obj[i].letter) result.index += ' ' + phenoText(obj[i], {subject: dico.pronom[sex], past: status == 'décés', also: inContext}) + '.';
  
      //enfant & conjoint
      let text_child_neg = " " + dico.pronom[sex] + " has no children.";
      result.child = spaced(getChildList(obj,i,text_child_neg), fetusText(obj, undefined, obj[i].name));
  
      //fratrie
      let text_frat_neg = " " + dico.pronom[sex] + ' ' + dico.etre[status] + " an only child.";
      result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));
  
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
    // "Her father does not have…", "Her grandfather did not have…"
    let text_neg = (result.civil!='' ? '. ' + dico.pronom[sex]:'')  + (status === 'vie' ? ' does not have' : ' did not have') + ' any cancer pathology',
        text_pos = (diedOf(obj[i]) ? " of a "   // "Her mother died at the age of 60 of a breast cancer"
          : (result.civil!='' ? '. ' + dico.pronom[sex]:'')  + ' ' + dico.presenter[status] + " follow-up for a "); //" et" + 
    let other = getPatho(obj, i, '', '#').indexOf('#') >= 0, signs = hasSigns(obj[i]);
    if (signs && !other) text_neg = '';
    result.patho = getPatho(obj, i,text_neg, text_pos)+'.';
    // "Son père présente…", "Son père est né en 1950. Il présente…"
    if (obj[i].letter) {
      let alone = signs && !other && result.civil == '';
      let words = phenoText(obj[i], {subject: alone ? '' : dico.pronom[sex], past: status == 'décés', also: other}) + '.';
      result.patho = alone ? result.patho.slice(0, -1) + words : result.patho + ' ' + words;
    }
  
    //fratrie
    let text_frat_neg = " " + dico.pronom[sex] + ' ' + dico.etre[status] + " an only child.";
    result.fratrie = spaced(getFratList(obj,i,text_frat_neg), obj[i].hasOwnProperty('noparents') || !obj[i].father ? '' : fetusText(obj, obj[i].father, obj[i].mother, obj[i].name));
  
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
  var geu1=0, geu2=0; //ectopic pregnancy (GEU)
    //grossesse : obj[k].sex == "U"
  
    for (var k = 0; k < obj.length; k++) {
      if ((obj[k].sex == "U" && !obj[k].stillbirth && !obj[k].miscarriage && !obj[k].termination && !obj[k].ectopic) || obj[k].hasOwnProperty('noparents')) continue
      if (obj[k]['father'] == obj[i]['name'] || obj[k]['mother'] == obj[i]['name']) {
        if (typeof fath === 'undefined') {
          fath = obj[k]['father']
          moth = obj[k]['mother']
          if (checkOption(obj,k,'miscarriage')) {fcs1+=1
          } else if (checkOption(obj,k,'termination')) {img1+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
          }else{child1.push(k)}
        } else if(fath != obj[k]['father'] || moth != obj[k]['mother']) { //si 2ième union
          if (checkOption(obj,k,'miscarriage')) {fcs2+=1
          }else if (checkOption(obj,k,'termination')) {img2+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu2+=1
        } else if (checkOption(obj,k,'ectopic')) {geu2+=1
          }else{child1.push(k)}
        } else {   // the same union: a pregnancy loss is not a child (miscarriage, termination, stillbirth)
          if (checkOption(obj,k,'miscarriage')) {fcs1+=1
          } else if (checkOption(obj,k,'termination')) {img1+=1
          } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
          } else child1.push(k)
        }
      };
    };
  
    //if no child and/or no miscariage
    if(child1 =='' && fcs1 == 0 && img1 == 0 && mfiu1 == 0 && geu1 == 0) return text_child_neg
  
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
        result += getPatho(obj, k,text_neg, text_pos) + phenoInline(obj[k]);
      }
      return result
    }
    
    // text
    if(child2!="") {
      child = (child1.length>0 ? child1.length:'none') + (child1.length>1 ? ' children' : ' child') + " of a first union : ";
      child += childText(child1);
      child += storyLosses(child, [[fcs1,'miscarriages','miscarriage'],[img1,'terminations','termination'],[mfiu1,'stillbirths','stillbirth'],[geu1,'ectopic pregnancies','ectopic pregnancy']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
      child += ' ; ' + (child2.length>0 ? child2.length:'none') + (child2.length>1 ? ' children' : ' child') + " of a second union : ";
      child += childText(child2);
      //child += '.'; //suffixe
      child += storyLosses(child, [[fcs2,'miscarriages','miscarriage'],[img2,'terminations','termination'],[mfiu2,'stillbirths','stillbirth'],[geu2,'ectopic pregnancies','ectopic pregnancy']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
    } else {
      child = (child1.length>0 ? child1.length:'none') + (child1.length>1 ? ' children' : ' child') + ' : ';
      child += childText(child1);
      //child += '.';
      child += storyLosses(child, [[fcs1,'miscarriages','miscarriage'],[img1,'terminations','termination'],[mfiu1,'stillbirths','stillbirth'],[geu1,'ectopic pregnancies','ectopic pregnancy']]);   // "un fils (10 ans), 2 fausses-couches, 1 MFIU"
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
  var geu1=0, geu2=0, geu3=0, geu; // ectopic pregnancies (GEU)
        
    //si pas de parents définis
    if (typeof(fath) === 'undefined' || obj[i].hasOwnProperty('noparents')) return ''
    
    //select siblings
    for (var k = 0; k < obj.length; k++) {
      if (obj[k].sex == "U" && !obj[k].stillbirth && !obj[k].miscarriage && !obj[k].termination && !obj[k].ectopic) continue   // a pregnancy loss of unknown sex is told
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] == moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
        }else{fratpm.push(k)}
      }
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] == fath && obj[k]['mother'] != moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
        }else{fratp.push(k)}
      }
      if (!obj[k].hasOwnProperty('noparents') && obj[k]['father'] != fath && obj[k]['mother'] == moth && k != i) {
        if (checkOption(obj,k,'miscarriage')) {fcs1+=1
        }else if (checkOption(obj,k,'termination')) {img1+=1
        } else if (checkOption(obj,k,'stillbirth')) {mfiu1+=1
        } else if (checkOption(obj,k,'ectopic')) {geu1+=1
        }else{fratm.push(k)}
      }
    };
  
    fcs = Number(fcs1)+Number(fcs2)+Number(fcs3)
    img = Number(img1)+Number(img2)+Number(img3)
    mfiu = Number(mfiu1)+Number(mfiu2)+Number(mfiu3)
  geu = Number(geu1)+Number(geu2)+Number(geu3)
  
    //if no siblings and no miscarriage
    if(fratpm == '' && fratp == '' && fratm == '' && fcs == 0 && img == 0 && mfiu == 0 && geu == 0) return text_frat_neg
    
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
        result += getPatho(obj, k,text_neg, text_pos) + phenoInline(obj[k]);
  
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

    frat += ' ' + textOption(geu1,'ectopic pregnancies','ectopic pregnancy', dico.pronom2[sex]+' parents had ','.');
  
    if(fratp != ''){
      frat += ' ' + dico.pronom[sex] + " a ";
      frat += fratText(fratp, ' from '+dico.pronom2[sex]+" father");
      frat += '.';
      frat += ' ' + textOption(fcs2,'miscarriages','miscarriage',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(img2,'terminations','termination',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(mfiu2,'stillbirths','stillbirth',dico.pronom2[sex]+' parents had ','.');

      frat += ' ' + textOption(geu2,'ectopic pregnancies','ectopic pregnancy',dico.pronom2[sex]+' parents had ','.');
    }
  
    if(fratm != ''){
      frat += ' ' + dico.pronom[sex] + " a ";
      frat += fratText(fratm, ' from '+dico.pronom2[sex]+" mother");
      frat += '.';
      frat += ' ' + textOption(fcs3,'miscarriages','miscarriage',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(img3,'terminations','termination',dico.pronom2[sex]+' parents had ','.');
      frat += ' ' + textOption(mfiu3,'stillbirths','stillbirth',dico.pronom2[sex]+' parents had ','.');

      frat += ' ' + textOption(geu3,'ectopic pregnancies','ectopic pregnancy',dico.pronom2[sex]+' parents had ','.');
    }
    
    return frat;
    
  }
}
