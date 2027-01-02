/**
 * js/phenotype-letter.js
 *
 * The phenotype of a person (js/phenotype-core.js) in words, for the consultation letter:
 *   "présente un syndrome de Marfan suspecté, associé à une arachnodactylie et une scoliose, sans épilepsie"
 * Used by lang/story.fr.js, lang/story.eng.js.
 *
 *   GeneTreePhenotype.letterRecord(phenotype, conditions)  what the letter may say, and which conditions it covers
 *   GeneTreePhenotype.letterText(record, options)          the words
 */
(function (root) {
  'use strict';
  var Engine = root.GeneTreePhenotype;
  if (!Engine) return;
  var norm = Engine.normalizeText;

  // ---------- French: article and agreement from the first word of a label ----------

  var set = function (s) { return new Set(s.split(' ')); };
  // ending in s or x, yet singular (those in -us, -is, -osis… are found by their ending)
  var SINGULAR = set('taux os corps abces hypospadias epispadias hallux epicanthus facies apex cortex thorax radius pancreas reflux palais ' +
    'coccyx helix antihelix herpes bras poids pouls toux croix voix nez pneumothorax hydrothorax hemothorax chylothorax acces exces deces progres larynx pharynx hydrops temps dos index hydramnios oligoamnios opisthotonos');
  var FEMININE = set('fente perte fistule cataracte valve peau dent main langue face oreille toux voix croix epistaxis fievre fibre forme ' +
    'levre hanche jambe marche demarche taille petite grande haute basse mauvaise longue breve baisse onde plaque tache artere veine vertebre cote ' +
    'aorte machoire mandibule clavicule rotule omoplate chute crampe colique glande masse bosse arche urticaire phalange crete rate pupille paupiere ' +
    'bouche gencive ligne base macule papule pustule vesicule lacune incisive molaire gorge nuque epaule aile pointe suture cicatrice varice ' +
    'alternance fin faim soif mort nuit hydrocele varicocele spermatocele omphalocele encephalocele meningocele myelomeningocele ureterocele cystocele rectocele ' +
    'urine plainte vessie plante paume voute fosse jonction queue respiration reponse courbe trace trachee zone rigole poitrine selle conduite ' +
    'image cloison inclinaison liaison coxa cornea patella ulna fibula scapula cutis libido arete syncope anasarque encoche branche fatigue membrane mole graisse tete ' +
    'uvule tige depense chambre acne parole lame epiglotte thelarche adrenarche pubarche menarche fenetre surcharge thyroide verrue tuberculide hemivertebre grimace ' +
    'plethore miliaire griffe podagre goutte bulle hormone valvule toile malleole matrice pulpe boucle parathyroide sciatique escarre choroide perleche ranule ' +
    'cuticule capsule cuspide trompe gangrene citerne lepre peste coqueluche pellagre typhoide dengue grippe morve barre pemphigoide hauteur lenteur apparence ' +
    'region cellule meche vacuole amygdale progeria cheloide cesarienne presyncope moelle moele composante reserve menopause attaque');
  var MASCULINE = set('syndrome kyste trouble signe ventricule colobome reflexe diabete goitre oedeme angle pouce ongle uterus testicule score ' +
    'spectre souffle rythme nombre phenotype complexe ulcere nodule diverticule lobe lobule ictere delire asthme sarcome neoplasme melanome ' +
    'coeur facteur foie crane visage membre muscle nerf tendon trefle schwannome volume diametre groupe developpement ecart manque ' +
    'lymphoedeme erytheme exantheme enantheme emphyseme empyeme abdomen organe carpe tarse metacarpe metatarse follicule tubercule ' +
    'appendice murmure squelette perinee style type pole polype anevrysme phenomene pedoncule acide espace raphe intervalle liquide acouphene vertige rash ovaire uretere ' +
    'hydruretere hippocampe pedicule chronotype masque erysipele globe pseudokyste desequilibre sequestre hemopericarde chylopericarde uretre episode age ' +
    'trigone diaphragme hemisphere cartilage granulome comportement elargissement tdah');
  var PREFIX = /^(?:pseudo|angio|méga|auto|acro|céto|bêta|alpha|delta|gamma|hypo|hyper|micro|macro|néo|non|sous|méningo|gastro|anti|hémi|bi|poly|pré)-/;
  var NOT_A_NOUN = /^(?:pseudo|angio|mega|auto|acro|ceto|beta|alpha|hypo|hyper|micro|neo|non|sous|\d.*|.*ieme|premiere?|second|autres?|multiples?|naevii?|pili|anterior|posterior|decreased|increased|abnormal|irregular|elevated|impaired|reduced)$/;
  var ADJECTIVE_PLURAL = { petits: 'm', grands: 'm', petites: 'f', grandes: 'f' };

  /** { art: 'un' | 'une' | 'des', fem, plural } for a French label, or null when the first word does not tell */
  function frenchNoun(label) {
    var whole = (/^[A-Za-zÀ-ÿŒœÆæ]+(?:-[A-Za-zÀ-ÿŒœÆæ]+)*/.exec(String(label)) || [''])[0].toLowerCase();
    var first = PREFIX.test(whole) ? whole.split('-').pop() : whole.split('-')[0];   // "pseudo-obstruction"
    var w = norm(first);
    if ((w.length < 3 && w !== 'os') || NOT_A_NOUN.test(w)) return null;
    if (ADJECTIVE_PLURAL[w]) return { art: 'des', fem: ADJECTIVE_PLURAL[w] === 'f', plural: true };
    var singular = SINGULAR.has(w) || /(us|is|axis)$/.test(w);
    if (/[sx]$/.test(w) && !singular) {
      var one = genderOf(first.replace(/aux$/, 'al').replace(/[sx]$/, ''));
      return { art: 'des', fem: one === 'f', plural: true };
    }
    var g = genderOf(first);
    return g ? { art: g === 'f' ? 'une' : 'un', fem: g === 'f', plural: false } : null;
  }
  function genderOf(word) {
    var w = norm(word);
    if (FEMININE.has(w)) return 'f';
    if (MASCULINE.has(w)) return 'm';
    if (/(teur|gramme|[aô]s?me|cône)$/.test(word)) return 'm';
    if (/(ie|ose|cèle|[tsx]ion|té|ure|ance|ence|anse|ite|ise|ude|ade|ette|elle|esse|ée|ine|yse|èse|ase|euse|aise|eur|ille|onne|phyte?lle)$/.test(word)) return 'f';
    if (/(isme|ome|ème|ment|age|oire|al|el|[^e]il|[aiou]|[bcdfgklmnpqrt])$/.test(word)) return 'm';
    if (/(us|is)$/.test(w) || SINGULAR.has(w)) return 'm';
    return null;
  }

  // "Syndrome de Marfan" -> "syndrome de Marfan"; "EEG…", "X fragile" as they are; Orphanet's remark left out
  function lower(label) {
    var s = String(label || '').trim().replace(/^NON RARE (?:EN|IN) EUROPE\s*:\s*/i, '');
    return /^[A-ZÀ-ÝŒÆ][a-zà-ÿœæ]/.test(s) && !PROPER.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
  }
  var PROPER = /^(?:Al|Alpers|Baker|Becker|Behçet|Blaschko|Brushfield|Budd|Charcot|Chiari|Coombs|Cooley|Cheyne|Cushing|Dandy|Down|Duchenne|Ebstein|Ehlers|Ewing|Fallot|Gilles|Heinz|Hirschsprung|Horner|Howell|Kaposi|Kayser|Legg|Leydig|Lisch|Marfan|Meckel|Merkel|Mongolie|Müller|Noonan|Osler|Paget|Peters|Philadelphie|Purkinje|Raynaud|Romberg|Rosenthal|Sjögren|Turner|Wilms|Wolff|Wormian)\b/;

  // "de scoliose", "d'épilepsie", "d'hypotonie", "de hernie"
  function de(label) {
    if (/^«/.test(label)) return 'de ';
    var w = norm(label);
    return (/^[aeiouy]/.test(w) && !/^(yo|ya)/.test(w)) || /^h(?!erni|anche|aut|oquet|uit)/.test(w) ? "d'" : 'de ';
  }

  function join(list, comma, last) {
    return list.length < 2 ? list.join('') : list.slice(0, -1).join(comma + ' ') + ' ' + last + ' ' + list[list.length - 1];
  }

  // ---------- What the letter may say ----------

  /**
   * conditions: [{ name, age }] of the table or under the symbol.
   * -> { record: { diseases, hpo } | null, covers(name) }: `covers` tells that a condition is already
   * in the record, so that it is not told twice, nor as a cancer ("suivie pour un scoliose").
   * A sign that is only the general word of a disease of the person ("Myopathie" beside "myopathie de Duchenne"), or a
   * sudden death already said in the comment, is left out of the letter (the record of the person keeps it).
   */
  function letterRecord(phenotype, conditions, comment) {
    var raw = phenotype && typeof phenotype === 'object' ? phenotype : {};
    var known = {};
    (raw.diseases || []).concat(raw.hpo || []).forEach(function (x) { if (x && x.id) known[x.id] = x; });
    var names = new Set();
    Object.keys(known).forEach(function (id) {
      [known[id].label, known[id].labelEn].forEach(function (l) { if (l) names.add(norm(l)); });
    });
    var covers = function (name) { return names.has(norm(String(name || '').replace(/\s*\(\?\)\s*$/, ''))); };
    if (!names.size) return { record: null, covers: covers };
    var now = Engine.ensurePhenotype(raw, conditions || []);   // ages of the table
    // shown on the pedigree, then erased from the table or the drawing: no longer told
    var kept = function (kind) {
      return function (x) {
        var was = known[x.id];
        if (!was || (kind === 'hpo' && x.status !== 'present' && x.status !== 'excluded')) return false;
        var wasShown = x.status !== 'excluded' && (kind === 'hpo' ? was.pin === true : was.pin !== false);
        return !(wasShown && x.pin === false);
      };
    };
    var words = function (s) { return ' ' + norm(String(s || '')).replace(/anevrisme/g, 'anevrysme').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; };
    var saidAlready = function (h) {
      if (h.status !== 'present') return false;
      if (h.told && (conditions || []).some(function (c) { return norm(String(c.name || '').replace(/_/g, ' ')) === norm(h.told); })) return true;   // the disease it was read in (js/text-family.js)
      if (/^HP:000(?:1699|1645)$/.test(h.id) && /mort subite|sudden/i.test(comment || '')) return true;
      return [h.label, h.labelEn].some(function (l) {
        return l && (conditions || []).some(function (c) { var name = words(c.name); return name !== words(l) && name.indexOf(words(l)) >= 0; });
      });
    };
    var record = { diseases: now.diseases.filter(kept('orpha')), hpo: now.hpo.filter(kept('hpo')).filter(function (h) { return !saidAlready(h); }) };
    return { record: record.diseases.length || record.hpo.length ? record : null, covers: covers };
  }

  function hasPresent(record) {
    return !!record && (record.diseases.some(function (d) { return d.status !== 'excluded'; }) ||
      record.hpo.some(function (h) { return h.status === 'present'; }));
  }

  // ---------- The words ----------

  /**
   * options: lang 'fr' | 'en'; code(id) -> text put after each label ('' by default); escape(label);
   *   subject   "Elle", or '' when the sentence already has one ("Son père" + " présente…")
   *   past      a deceased person ("présentait")
   *   also      another disease was told just before ("présente également")
   *   inline    in a list of relatives: "un frère (10 ans)" + " présentant une scoliose"
   *   after     inline, after another disease: " et présentant…"
   *   comma     the comma used (a mark, for a list whose items are separated by commas)
   * No final full stop; the words start with the subject, or a space when there is none.
   */
  function letterText(record, options) {
    if (!record) return '';
    var o = options || {}, fr = o.lang !== 'en' && o.lang !== 'eng', c = o.comma || ',';
    var esc = o.escape || function (s) { return s; }, code = o.code || function () { return ''; };
    var words = fr ? french : english;
    var name = function (x) { return words.name(x, esc) + code(x.id); };

    var dis = record.diseases.filter(function (d) { return d.status !== 'excluded'; });
    var ruledOut = record.diseases.filter(function (d) { return d.status === 'excluded'; }).map(name);
    var signs = record.hpo.filter(function (h) { return h.status === 'present'; });
    var absent = record.hpo.filter(function (h) { return h.status === 'excluded'; }).map(name);
    return words.build({ dis: dis, signs: signs, absent: absent, ruledOut: ruledOut, name: name, o: o, c: c, esc: esc, code: code });
  }

  var age = function (x) { return x.age !== undefined && x.age !== null && x.age !== '' && /^\d/.test(String(x.age)) ? String(x.age) : ''; };

  var french = {
    name: function (x, esc) { return isEnglish(x) ? '« ' + esc(x.label || x.labelEn) + ' »' : esc(lower(x.label)); },
    // "une scoliose diagnostiquée à 12 ans", "un syndrome de Marfan suspecté"
    item: function (x, k) {
      var n = isEnglish(x) ? null : frenchNoun(lower(x.label));
      var agree = function (p) { return p + (n && n.fem ? 'e' : '') + (n && n.plural ? 's' : ''); };
      var out = n ? n.art + ' ' + k.name(x) : '« ' + k.esc(x.label || x.labelEn) + ' »' + k.code(x.id);   // no article rather than a wrong one
      if (x.status === 'suspected') out += ' ' + agree('suspecté');
      if (age(x)) out += ' ' + agree('diagnostiqué') + ' à ' + age(x) + (Number(age(x)) < 2 ? ' an' : ' ans');
      return out;
    },
    build: function (k) {
      var o = k.o, dis = k.dis.map(function (x) { return french.item(x, k); }), signs = k.signs.map(function (x) { return french.item(x, k); });
      var what = join(dis, k.c, 'et');
      if (dis.length && signs.length) {
        var nouns = k.dis.map(function (d) { return frenchNoun(lower(d.label)) || { fem: false, plural: false }; });
        var fem = nouns.every(function (n) { return n.fem; }), many = nouns.length > 1 || nouns[0].plural;
        what += k.c + ' associé' + (fem ? 'e' : '') + (many ? 's' : '') + ' à ' + join(signs, k.c, 'et');
      } else if (signs.length) what = join(signs, k.c, 'et');
      var without = k.absent.length ? 'sans ' + join(k.absent, k.c, 'ni') : '';
      var out;
      if (o.inline) {
        if (what) out = (o.after ? ' et ' : ' ') + (o.past ? 'qui présentait ' : 'présentant ') + what + (without ? k.c + ' ' + without : '');
        else out = without ? ' ' + without : '';
        if (k.ruledOut.length) out += (out ? k.c : '') + (k.ruledOut.length > 1 ? ' diagnostics ' : ' diagnostic ') +
          join(k.ruledOut.map(function (a) { return de(a) + a; }), k.c, 'et') + (k.ruledOut.length > 1 ? ' écartés' : ' écarté');
        return out;
      }
      var head = o.subject || '';
      if (what) out = head + (o.past ? ' présentait ' : ' présente ') + (o.also ? 'également ' : '') + what + (without ? k.c + ' ' + without : '');
      else if (k.absent.length === 1) out = head + (o.past ? ' ne présentait pas ' : ' ne présente pas ') + de(k.absent[0]) + k.absent[0];
      else if (k.absent.length) out = head + (o.past ? ' ne présentait ' : ' ne présente ') + k.absent.map(function (a) { return 'ni ' + a; }).join(k.c + ' ');
      else out = '';
      if (k.ruledOut.length) {
        var r = k.ruledOut.map(function (a) { return de(a) + a; });
        out += (out ? '. ' : head ? '' : '. ') + (r.length > 1 ? 'Les diagnostics ' + join(r, k.c, 'et') + ' ont été écartés' : 'Le diagnostic ' + r[0] + ' a été écarté');
      }
      return out;
    },
  };
  // A term HPO has no French label for is recorded with the English one in both fields. One word ("Nystagmus",
  // "Purpura") and the Latin names are the same in both languages
  function isEnglish(x) {
    if (!x.label) return true;
    return x.label === x.labelEn && /\s/.test(x.label) && !/^(pectus|genu|cutis|coxa|hallux|pes|spina|situs|livedo|lupus|pili|lichen|cubitus|truncus|cornea|hypospadias|epispadias|epicanthus|acanthosis|metatarsus|cranium|pyoderma|sinus|angioma|fundus|xeroderma|incontinentia|nevus|epidermolysis|aplasia|erythema|elastosis|torsade|mal|peau)\b/i.test(x.label);
  }

  var english = {
    // an eponym keeps its capital: "Rett syndrome"
    name: function (x, esc) { var l = x.labelEn || x.label; return esc(/^\S+ (syndrome|disease|anomaly|tumou?r|sign|spots?|nodules?)\b/i.test(l) && /^ORPHA/.test(x.id) ? l : lower(l)); },
    item: function (x, k) { return (x.status === 'suspected' ? 'suspected ' : '') + k.name(x) + (age(x) ? ' (diagnosed at ' + age(x) + ')' : ''); },
    build: function (k) {
      var o = k.o, dis = k.dis.map(function (x) { return english.item(x, k); }), signs = k.signs.map(function (x) { return english.item(x, k); });
      var what = join(dis, k.c, 'and');
      if (signs.length) what += (dis.length ? k.c + ' associated with ' : '') + join(signs, k.c, 'and');
      var without = k.absent.length ? 'without ' + join(k.absent, k.c, 'or') : '', out;
      var ruled = join(k.ruledOut, k.c, 'and');
      if (o.inline) {
        out = what ? (o.after ? ' and ' : ' ') + (o.past ? 'who had ' : 'with ') + what + (without ? k.c + ' ' + without : '') : without ? ' ' + without : '';
        return out + (ruled ? (out ? k.c : '') + ' ' + ruled + ' ruled out' : '');
      }
      var head = o.subject || '', they = /^They$/.test(head);
      if (what) out = head + (o.also ? ' also' : '') + (o.past ? ' had ' : they ? ' have ' : ' has ') + what + (without ? k.c + ' ' + without : '');
      else out = k.absent.length ? head + (o.past ? ' did not have ' : they ? ' do not have ' : ' does not have ') + join(k.absent, k.c, 'or') : '';
      return out + (ruled ? (out || !head ? '. ' : '') + ruled.charAt(0).toUpperCase() + ruled.slice(1) + (k.ruledOut.length > 1 ? ' have' : ' has') + ' been ruled out' : '');
    },
  };

  // Items that hold commas are told apart by semicolons: "une sœur présentant A, B et C ; un frère (10 ans)".
  // (`semicolon` given in English: "; "). `mark` is the comma given to letterText for a list
  var MARK = '\u0001';
  function finishList(text, semicolon) {
    if (text.indexOf(MARK) < 0) return text;
    return text
      .replace(/, (?=(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|an?|another|one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: autres?| other)?(?:\(e\))? (?:demi-|half-)?(?:frères?|sœurs?|soeurs?|fils|filles?|enfants?|fœtus|fausses?|IMG|MFIU|brothers?|sisters?|siblings?|sons?|daughters?|child|children|fetus|miscarriages?|terminations?|stillbirths?|ectopic)\b)/g, semicolon || ' ; ')
      .split(MARK).join(',');
  }

  Engine.frenchNoun = frenchNoun;
  Engine.letterRecord = letterRecord;
  Engine.letterHasPresent = hasPresent;
  Engine.letterText = letterText;
  Engine.letterComma = MARK;
  Engine.finishList = finishList;
})(typeof globalThis !== 'undefined' ? globalThis : window);
