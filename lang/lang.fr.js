// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'fr') {
var lang = {
    //menu bar (every page) and tool.html
    home:"Accueil",
    nav_tool:"Interface médecin",
    guide:"Guide",
    user_friendly:"Interface patient",
    greeting : "Bonjour",
    title:"GeneTree",
    subtitle:"Un outil intégré pour construire un arbre généalogique, téléchargeable en fichier BOADICEA, et l'histoire clinique d'une famille.",
    
    introduction_txt:"Note : l'année de la pathologie ou du décès peut être renseignée dans les colonnes « Âge » des pathologies ou du décès si l'année de naissance est également renseignée."+
    " L'âge correspondant sera automatiquement calculé. La colonne « Ddn » accepte une année (1978) ou une date complète (07/07/1978).",

    title_table:"Tableau",

    wheelZoomHint:"Ctrl + molette pour zoomer",
    LangSetterText:"Fr",
    LangSetterTextFr:"Fr",
    LangSetterTextEng:"Eng",
    NewFam:"Nouvelle famille",
    loadFile : " Charger un fichier (ou le glisser-déposer sur la page)",
    dragAndDrop:" Glisser-déposer un fichier ici !",
    drop:"Déposer le fichier !",
    savePedigree:" Enregistrer",
    // what the page shows (js/view-settings.js)
    viewMenuText:"Affichage",
    viewSections:"Parties de la page",
    viewFreeText:"Texte libre",
    viewTable:"Tableau",
    viewPedigree:"Arbre",
    viewStory:"Histoire clinique",
    viewModeTitle:"Mode",
    viewDrawModeText:"Mode dessin",
    viewDrawModeHint:"L'arbre seul, sur toute la hauteur de la fenêtre ; la fiche de la personne cliquée s'ouvre à droite. Le texte libre et l'histoire clinique s'ouvrent en fenêtre par les boutons au-dessus de l'arbre. Les exports restent sous l'arbre.",
    chk_title:"Contrôles",
    chk_hint:"Un clic sur une ligne ouvre la personne. Rien n'est modifié.",
    chk_dup:"Deux personnes s'appellent « {name} » : la même personne saisie deux fois ? (« Fusionner avec… » les réunit)",
    chk_child_older:"{child} (naissance en {cy}) n'est pas plus jeune que son parent {parent} (naissance en {py}).",
    chk_parent_young:"{child} est né(e) quand son parent {parent} avait {age} ans.",
    chk_mother_old:"{child} est né(e) quand sa mère {parent} avait {age} ans.",
    chk_after_death:"{child} (naissance en {cy}) est né(e) après le décès de son parent {parent} (en {dy}).",
    chk_too_old:"{name} aurait {age} ans.",
    chk_dx_age:"{name} : {disease} à {dx} ans, au-delà de son âge ({age} ans).",
    viewDrawingTitle:"Dessin",
    viewGenNumbers:"Numéros de génération (I, II, III)",
    viewBirthOrder:"Trier la fratrie par ordre de naissance",
    viewDrawTwice:"Dessiner une personne deux fois pour éviter un croisement",
    viewLegend:"Légende sur le dessin",
    popFreeTextText:"Texte libre",
    popStoryText:"Histoire clinique",
    viewHideNames:"Masquer tous les noms",
    viewTabsTitle:"Onglets de la fiche détaillée",
    viewTabCanrisk:"CanRisk",
    viewTabNeurodev:"NeuroDev",
    loadFileShort:"Charger",
    barLanguageText:"English",
    viewPatterns:"Motifs au lieu des couleurs (impression noir et blanc)",
    colour_of:"Couleur :",
    colour_change:"Changer la couleur",
    colour_other:"Autre couleur…",
    colour_patterns_on:"Les motifs sont affichés (menu Affichage) : la couleur choisie se verra une fois les motifs désactivés.",
    viewSpacing:"Espacement",
    legend_title:"Légende",
    // folder storage (js/folder-storage.js)
    folderMenuText:"Dossier",
    folder_choose:"Choisir un dossier",
    folder_change:"Changer de dossier",
    folder_reconnect:"Autoriser l'accès au dossier",
    folder_save:"Enregistrer dans le dossier",
    folder_none:"Aucun dossier choisi.",
    folder_current:"Dossier : ",
    folder_permission:"accès à autoriser",
    folder_readonly:"lecture seule",
    folder_empty:"Aucun arbre enregistré dans ce dossier.",
    folder_saved:"Enregistré : ",
    folder_overwrite:"Le fichier « {f} » existe déjà dans le dossier. Le remplacer ?",
    folder_error:"Le dossier n'est pas accessible : ",
    folder_filter:"Rechercher un nom",
    folder_readonly_open:"Ouvrir un dossier (lecture seule)",
    folder_hint:"Choisissez ou créez un sous-dossier, par exemple Documents\\GeneTree : le navigateur refuse les dossiers Documents, Téléchargements et Bureau eux-mêmes. Les arbres sont lus et enregistrés directement dans ce dossier (sur cet ordinateur ou sur le réseau de l'hôpital) ; rien n'est envoyé.",
    folder_readonly_note:"Ce navigateur ne permet pas d'enregistrer dans un dossier (Chrome et Edge le permettent) : enregistrez avec « Enregistrer », puis rangez le fichier dans le dossier.",
    nuclear_1:"Noyau",
    extended1_1:"er",
    extended1_2:" degré",
    extended2_1:"nd",
    extended2_2:" degré",
    AddFam:"Créer une famille",
    AddFamStructure:"Structure standard",
    addRelativeLabel:"Ajouter à la ligne sélectionnée",
    diseaseModeLabel:"Pathologies",
    bro:"frères",
    sis:"sœurs",
    sons:"fils",
    daugh:"filles",
    patBranch:"Branche paternelle",
    unc:"oncles",
    aunt:"tantes",
    freeTextTitle:"Histoire familiale en texte libre",
    freeTextBetaText:"version bêta, encore en test, dernière mise à jour :",
    freeTextIntro:"Collez, tapez ou dictez l'histoire familiale (un courrier, des notes) : elle est lue sur cet ordinateur, rien n'est envoyé. « Analyser » montre ce qui sera ajouté au tableau ; rien n'est modifié avant « Ajouter à l'arbre ».",
    freeTextClear:"Effacer",
    freeTextAnalyse:"Analyser",
    freeTextApply:"Ajouter à l'arbre",
    sibU:"fratrie",
    childU:"enfants",
    freeTextNone:"Rien de reconnu. Exemple : « elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans, son père a un demi-frère paternel ».",
    freeTextPreview:"Vérifiez avant d'ajouter (rien n'est encore modifié) :",
    freeTextDone:"Ajouté à l'arbre.",
    freeTextNew:"nouveau",
    freeTextSee:"Voir ces mots dans le texte",
    freeTextSeeHint:"Cliquez sur un élément pour voir d'où il vient dans le texte.",
    ft_reason_side:"côté paternel ou maternel ?",
    ft_reason_sex:"sexe à préciser",
    ft_reason_sibship:"plus de frères et sœurs cités que comptés : la personne index est-elle l\'une d\'elles ?",
    ft_reason_hpo:"signe HPO : de qui, ou présent ? À saisir dans la fenêtre Phénotype HPO",
    ft_reason_suspected:"diagnostic suspecté, pas saisi",
    ft_fetusM:"fœtus masculin",
    ft_fetusF:"fœtus féminin",
    ft_hpo:"{label} (HPO)",
    ft_hpoNot:"pas de {label} (HPO)",
    freeTextLoadingHpo:"Chargement du catalogue HPO…",
    freeTextDateOrder:"À vérifier (lu jour/mois/année) : ",
    freeTextUnhandled:"Non ajoutés (à saisir dans le tableau) : ",
    freeTextDictateText:"Dicter",
    dictStop:"Arrêter",
    dictEngineAuto:"Auto",
    dictEngineWhisper:"Whisper",
    dictListening:"Écoute… parlez, puis « Arrêter »",
    dictLocal:"(reconnaissance de Chrome, sur cet ordinateur)",
    dictWhisper:"(Whisper, sur cet ordinateur)",
    dictInstalling:"Installation du français dans Chrome (une seule fois)…",
    dictLoading:"Chargement du modèle de reconnaissance vocale : {p} % (environ 105 Mo, la première fois seulement)…",
    dictTranscribing:"Transcription sur cet ordinateur…",
    dictDone:"Texte dicté ajouté : relisez-le, puis « Analyser ».",
    dictNothing:"Rien entendu.",
    dictNoMic:"Micro inaccessible : autorisez le micro pour ce site (ou demandez-le au service informatique).",
    dictUnsupported:"Dictée impossible dans ce navigateur : utilisez une version récente de Chrome ou d'Edge.",
    dictError:"Erreur de dictée : ",
    matBranch:"Branche maternelle",
    unc2:"oncles",
    aunt2:"tantes",
    submitCustomFam:"Créer un nouvel arbre",
    submitAddBranch:"Ajouter à l'individu",
    resetText:"Réinitialiser",
    add_parents:"parents",
    add_brother:"frère",
    add_sister:"sœur",
    add_son:"fils",
    add_daughter:"fille",
    add_spouse:"conjoint",
    add_miscarriage:"fausse-couche",
    add_spouse_nochild:"conjoint sans enfant",
    title_pedigree:"Arbre généalogique",
    syncProblemTitle:"Le tableau ne peut pas être dessiné :",
    legend:"Maladies et couleurs…",
    print:"Imprimer",
    a4_toggle:"Format A4",
    a4_labels:"Étiquettes",
    a4_mode_name:"Noms",
    a4_mode_number:"Numéros (II-3)",
    a4_mode_none:"Aucune",
    a4_legend:"Légende en bas de page (individus avec un cancer ou un commentaire)",
    comments_toggle:"Commentaires",
    a4_hide_default:"Masquer les noms par défaut",
    a4_info:"Texte sur A4 : {pt} pt",
    a4_warn:"moins de 7 pt : essayer les numéros",
    a4_loading_text:"Mise en page A4…",
    a4_decimal:",",
    exportText:"Exporter",
    copyToClip:"Copier",
    icdCodes:"Codes CIM-10",
    icd_title:"Codes CIM-10 des maladies de l'arbre",
    icd_index:"Cas index", icd_relatives:"Autres personnes de l'arbre",
    icd_age:"{n} ans", icd_none:"Aucune maladie avec un code dans le tableau.",
    icd_uncoded:"Sans code proposé :",
    icd_note:"Aide au codage, à vérifier : CIM-10 FR (ATIH). Le tableau ne précise pas le siège exact. Cliquer sur un code pour le copier. Rien n'est enregistré ni ajouté au texte clinique.",
    icd_noDots:"Codes sans point (C189)",
    icd_loading:"Recherche des autres maladies dans Orphanet…", icd_failed:"La liste d'Orphanet n'a pas pu être chargée : maladies rares sans code.",
    icd_noteRare:"Maladies rares : correspondances d'Orphanet (INSERM, CC BY 4.0), en codes CIM-10 de l'OMS, sans les extensions de l'ATIH.",
    icd_copyOne:"Copier ce code", icd_copyAll:"Copier la liste", icd_copied:"Copié", icd_close:"Fermer",
    title_story:"Histoire clinique",
    storyBtn: "Régénérer le texte",
    storyCodesLabel:"Codes [HP] et [ORPHA]",
    title_reference:"Références",
    miscarriage:'FCS',
    termination:'IMG',
    stillbirth:'MFIU',            // mort fœtale in utero (Bennett: symbol of the sex, struck through, "SB")
    stillbirth_label:'MFIU',      // under the symbol, with the term: "MFIU 26 SA"
    ectopic:'GEU',                // grossesse extra-utérine (Bennett: a triangle, "ECT" under it)
    ectopic_label:'GEU',
    gene_panel_neg:'Panel \u2212, {n} gènes',
    stillbirth_term:'SA',
    hpo_sign:'signe HPO',         // under the symbol: "+ 1 signe HPO", "+ 11 signes HPO" (the comment's signs)
    hpo_signs:'signes HPO',
    adopted_in:'Adopté',
    mztwin:"JumMZ",
    dztwin:"JumDZ",
    pregnancy:"Grossesse",
    no_children:"SansEnfant",
    no_children_name:"Sans enfant",
    Acknowledgment: "Outil initié au sein du service de génétique clinique du CHRU de Nancy.",
    contact:" Me contacter",
    pos:"Positif",
    neg:"Négatif",
    full:"Complet",
    untested:"Non testé",
    targeted:"Ciblé",
    alert_noAge:"date de naissance non renseignée",
    probandLabel:"propositus",
    about:"À propos",
    saveJson:" Sauvegarder",
    saveJson2:" Sauvegarder",
    savePicture: " Image",
    saveSVG: "Image vectorielle",

    //about
    about_text0:"Plusieurs propositions permettant la génération d’arbre généalogique existent, aussi bien payantes que gratuites. "+ 
    "Néanmoins, à ce jour, aucune solution gratuite ne permettait la génération d’un arbre généalogique modifiable "+ 
    "et exportable rapidement ainsi que le texte correspondant."+"\n",
    about_text1:"Cette application est un outil intégré pour simplifier l’activité administratives des médecins et conseillers "+ 
    "en génétiques dans le cadre de leur consultation de génétique.\n"+
    "Cet outil dispose d'un mode spécifique pour la consultation d'oncogénétique et d’un mode utilisant les phénotypes HPO. ",
    about_text2:"La famille peut être chargée (fichiers JSON ou BOADICEA) ou créée à partir d'une structure standard ou personnalisée, "+ 
    "puis complétée via un tableau ou une interface graphique, tous deux interconnectés. \n",
    about_text3: "L'arbre est exportable dans plusieurs formats de fichiers (TSV, JSON, PED, BOADICEA, CanRisk, GEDCOM) et modifiable "+ 
    "par un éditeur vectoriel (format PDF, SVG) ou peut être imprimé directement. \n",
    about_text4:"Enfin, cette application permet la génération automatique de texte à partir du contenu du tableau correspondant "+ 
    "à l’histoire personnelle et familiale du patient.  Il s’agit, à ma connaissance, de la seule solution permettant "+ 
    "ainsi de rédiger en un clic une partie importante du compte-rendu de consultation.\n",
    about_text5:"L’interface en ligne optimisée pour le navigateur Google Chrome permet une utilisation simple sans nécessiter d’installation préalable. "+
    "Cet outil a été particulièrement pensé pour les consultations d'oncogénétique afin d'éviter la triple saisie "+ 
    "(texte – arbre généalogique - score de risque Boadicea ou CanRisk).\n" +
    "Une interface patient permet en outre au patient de saisir son histoire familiale avant la consultation, sur ordinateur ou sur téléphone. " +
    "Aucune donnée n'est envoyée à un serveur : tout le traitement se fait dans le navigateur.\n",
    about_text6:"GeneTree est développé et maintenu par le Dr Jean-Marie Ravel avec la participation des membres de l'équipe de génétique clinique "+
    "du CHRU de Nancy (France).",

    //guide
    guide_video:"Une vidéo de présentation est disponible ",
    guide_video_href:"ici",
    guide_introTitle:"Présentation générale",
    guide_intro0:"L'application est articulée autour de trois volets : le tableau, l'arbre et l'histoire clinique. " +
    "La famille peut être chargée à partir d'un fichier existant ou créée et modifiée avec le tableau et l'interface graphique. " +
    "Les données sont sauvegardées en cache local et sont supprimées lorsque l'onglet du navigateur est fermé." + "\n" +
    "Par ailleurs, aucune donnée n'est envoyée au serveur ce qui garantie la confidentialité des données.",
    guide_intro2:"Une première barre de navigation (Figure 1) permet de charger une famille existante (en sélectionnant un fichier ou en le faisant glisser, 1), " +
    "d'enregistrer la famille en cours localement (2) ou de réinitialiser la famille (3).",
    guide_fig1:"Figure 1. Fonctionnement général de l'application",
    guide_intro3:"Il existe également deux modes d'utilisation optionnels permettant de restreindre les pathologies (7) :",
    guide_introOnco:"le mode 'onco' est destiné aux consultations d'oncogénétique. Il permet de pré-remplir la liste des pathologies avec les cancers fréquents",
    guide_introHPO:"le mode 'HPO' limite la liste des pathologies aux symptômes et maladies des bases HPO et ORPHAdata.",
    guide_intro4:"Le tableau (8) s'utilise comme un tableur : saisie directe au clavier (Entrée, Tab, flèches), copier-coller de cellules avec Excel, "+
    "annulation (Ctrl+Z) et rétablissement (Ctrl+Y). Un clic sur une cellule « Sexe » ou « Option » ouvre sa liste ; un clic sur une cellule de pathologie ouvre la liste des cancers ou des termes HPO." + "\n" +
    "Pour déplacer une ligne, faites-la glisser par la poignée (⋮⋮) située à gauche de son numéro : cela peut être utile lorsque "+
    "l'arbre généré a des branches croisées. Pour supprimer une ligne, cliquez sur la croix (×) qui apparaît au survol de son numéro. " +
    "Le cas index et ses ascendants ne peuvent pas être supprimés ; pour une personne ayant des enfants, la liste des personnes supprimées avec elle est affichée avant confirmation.",
    guide_famTitle:"Création d'une famille",
    guide_famTitle1:"Chargement d'un fichier",
    guide_fam0:"Une famille déjà créée peut être chargée grâce au bouton dédié (1). " +
    "De nombreux fichiers sont pris en charge : les fichiers créés par l'application (.json), les fichier CanRisk et Boadicea (v2 et v4) ainsi que les fichiers .ped. " +
    "Les fichiers GEDCOM sont pris en charge partiellement (import de la structure de la famille avec les noms des membres)",
    guide_famTitle2:"Création d'une nouvelle famille",
    guide_fam1:"La structure de base d'une famille est composée de trois membres : le cas index et ses parents. " +
    "Il est possible de créer une famille plus élaborée en quelques clics en cliquant sur le menu déroulant 'Nouvelle Famille' (4) :",
    guide_fam2:"soit à partir d'une structure standard (9)",
    guide_fam3:"le cas index et ses parents",
    guide_fam4:"le cas index, ses parents, et ses grands-parents",
    guide_fam5:"le cas index, ses parents, ses grands-parents, et les arrières-grands-parents",
    guide_fam6:"soit à partir d'une structure personalisée (10) avec le nombre de membres adéquats (frères, soeurs, oncles et tantes de chaque branches). "+
    "La famille est créée en cliquant sur le bouton 'Créer un nouvel arbre' (11). ",
    guide_fam7:"Note : il est également possible, à tout moment, de sélectionner un individu sur le tableau " +
    "et de lui ajouter des membres via ce menu en cliquant sur le bouton 'Ajouter à l'individu' (12).",
    guide_famFig2:"Figure 2. Menu déroulant du tableau",
    guide_modTitle:"Modification d'une famille au niveau du tableau",
    guide_modTitle1:"Ajout d'un individu",
    guide_mod0: "Une fois un individu sélectionné, il est possible de cliquer sur les boutons afin d'ajouter un apparenté (6) : frère, soeur, fils, fille, parents, nouveau conjoint, fausse-couche.",
    guide_modTitle2:"Personnalisation d'un individu",
    guide_mod1:"Plusieurs paramètres peuvent être remplis pour chaque individu : genre, décès, âge, année de naissance, pathologie avec âge de début etc. " +
    "L'année d'une pathologie ou du décès peut être renseignée dans les colonnes « Âge » des pathologies ou du décès si l'année de naissance est également précisée. " +
    "L'âge correspondant sera automatiquement calculé." + "\n" +
    "Un champs 'commentaire' est également existant et son contenu ajouté dans le texte généré.",
    guide_mod2:"Un menu supplémentaire existe pour remplir d'autres informations et en particulier les données nécessaires au calcul du CanRisk. " +
    "Il est ouvert en cliquant sur 'Ajouter des informations à un individu' (5). Par défaut, le cas index est sélectionné.",
    guide_intTitle:"Prise en main de l'interface graphique de l'arbre généalogique",
    guide_int0:"L'arbre suit le tableau : chaque modification du tableau redessine l'arbre, et chaque modification faite sur l'arbre met à jour le tableau. " +
    "Il est possible de de défaire ou refaire la dernière action, de réinitialiser l'arbre, mettre l'arbre en plein écran, et également de centrer l'arbre (14). ",
    guide_int1:"Une fois l'arbre commencé, un clic sur un individu ouvre son menu (figure 3) : ajouter un conjoint, un frère, une sœur, un fils, une fille, un jumeau, une grossesse (en cours, fausse-couche, mort-né, IMG), lier à un conjoint existant ou supprimer l'individu. " +
    "Sa fiche s'ouvre en même temps à droite de l'arbre (un double-clic l'ouvre seule) : nom, date de naissance, âge, sexe, statut, pathologies et âges au diagnostic, adoption, commentaire. Chaque modification est enregistrée aussitôt, et peut être annulée. " +
    "Un individu se déplace en le faisant glisser ; Ctrl+clic en sélectionne plusieurs, qui se déplacent ensemble. Le bouton « Réorganiser » (icône grille, au-dessus de l'arbre) remet chacun à sa place.",
    guide_int2:"Les couleurs des pathologies sont paramétrables grâce au bouton à droite (15). Chaque pathologie corresponds à une couleur (en HEX ou en toute lettre) ou à un motif."+"\n"+
    "Un bouton spécifique permets de transformer les couleurs en motifs.",
    guide_intFig3:"Figure 3. Menu d'un individu",
    guide_intDx:"Pour ajouter une pathologie à un individu, tapez-la dans le champ « Ajouter une pathologie… » de sa fiche, sous le sexe et le statut (ou cliquez sur l'icône « + » de la barre de titre de son menu, qui y place le curseur), avec si besoin l'âge au diagnostic, puis Entrée. " +
    "Les suggestions proposent les cancers de la liste, les pathologies déjà présentes dans la famille, les diagnostics NeuroDev, et les signes HPO et maladies Orphanet dès les premières lettres tapées ; tout autre texte est accepté tel quel (« maladie d'Alzheimer »). " +
    "La pathologie est ajoutée à la légende avec sa couleur, au tableau et au texte, et s'annule en une fois. Un signe HPO ou une maladie Orphanet est aussi enregistré dans le phénotype de l'individu, comme le fait la fenêtre « Phénotype HPO ». " +
    "La même pathologie avec un autre âge est un second diagnostic (« 56, 62 »). La croix à droite d'une pathologie la retire. Une pathologie ajoutée ainsi quitte la légende quand plus personne ne l'a (après « Annuler » par exemple) et y revient avec sa couleur.",
    guide_int3:"Il existe cinq boutons suplémentaires au dessus de l'interface graphique :",
    guide_int4:"annuler la dernière action",
    guide_int5:"refaire la dernière action annulée",
    guide_int6:"réinitialiser l'arbre",
    guide_int7:"'centrer l'arbre', afin de centrer l'arbre et le mettre à l'échelle du cadre (utile avant de l'exporter)",
    guide_int8:"plein écran",
    guide_expTitle:"Export des différents fichiers",
    guide_exp0:"De nombreux fichiers sont exportables, soit au niveau du tableau, soit au niveau de l'interface graphique. "+
    "Le tableau et l'arbre sont synchronisés automatiquement : les deux exports portent sur la même famille. "+
    "Si le tableau ne peut pas être dessiné (par exemple une ligne en cours de saisie), l'arbre précédent est conservé et la raison est affichée au-dessus de l'arbre.",
    guide_exp1:"Il est possible d'exporter le tableau aux formats :",
    guide_exp2:"Et également via le menu déroulant",
    guide_exp3:"tableur simple (.tsv)",
    guide_exp4:"GEDCOM (export partiel avec la structure et les noms)",
    guide_exp5:"Il est possible d'exporter l'interface graphique aux formats :",
    guide_exp6:"image (.jpeg)",
    guide_exp7:"image vectorielle (.svg)",
    guide_exp8:"Imprimer (.pdf)",
    guide_texTitle:"Génération du texte",
    guide_tex0:"Le texte est généré à partir du tableau (et non de l'arbre) grâce au bouton 'générer le texte'. "+
    "Le texte est ensuite modifiable, sélectionable et copiable.",

    // addInfo
    addInfo: "Ajouter des informations à un individu",
    id: "Identifiant",
    save:"Enregistrer",
    probandSwith_dialog:"Souhaitez-vous utiliser cet individu comme cas index ?",
    probandSwith_title:"Changement du propositus",
    probandSwith_cancel:"Non",

    canRiskInfo: "Info. CanRisk",
    civil_last_txt: "Nom",
    civil_first_txt: "Prénom",
    civil_check_txt: "Nom et prénom séparés automatiquement : à vérifier.",
    civil_confirm_txt: "C'est correct",
    ed_tree_name: "Nom affiché sur l'arbre",
    dbirth_txt: "Date de naissance",
    sex_txt:"Sexe",
    man_txt:"Homme",
    woman_txt:"Femme",
    comment_txt: "Commentaire",
    anapath:"Anatomopathologie",
    tests:"Tests génétiques",
    menarche_txt:"Ménarche",
    parity_txt: "Parité",
    first_birth_txt: " Âge lors du premier né",
    oc_use_label_txt: "Contraception",
    mht_use_txt: "T. hormonale substitutif",
    bmi_txt:"IMC",
    alcohol_txt:"Alcool",
    menopause_txt:"Ménopause",
    mdensity_txt: "Score BI-RADS",
    hgt_txt:"Taille (cm)",
    wgt_txt:"Poids (kg)",
    tl_txt:"Ligature des trompes",
    endo_txt:"Endométriose",
    ovary2_txt:"Ovariectomie",
    mast2_txt:"Mastectomie",
    er_bc_pathology_txt:"Récepteur d’œstrogènes",
    pr_bc_pathology_txt:"Récepteurs à la progestérone",
    ck14_bc_pathology_txt:"Cytokératine 14",
    ck56_bc_pathology_txt:"Cytokératine 5/6",
    select_all_gene_tests_txt:"Définir pour tous les gènes",
    test_type:"Type de test",
    result: "Résultat",
    reset_txt:"Réinitialiser",


    // Alcohol
    alcohol_cons: "Qu'elle est votre consommation quotidienne moyenne (en nombre de verre standardisé) ?",
    wine_txt: "Verre de vin",
    pint_txt:"Pinte",
    beer_txt:"Bouteille de bière",
    shots_txt:"Liqueur, spiritueux",

    //oc_use
    oc_use_txt:"Avez-vous pris un jour une pillule contraceptive ?",
    oc_use_yes_txt: "Combien de temps au total ?",
    OC_yrs_radio1_txt: " moins d'un an",
    OC_yrs_radio2_txt: " 1-4 ans",
    OC_yrs_radio7_txt: " 5-9 ans",
    OC_yrs_radio12_txt: " 10-14 ans",
    OC_yrs_radio15_txt: " 15 ans ou plus",
    oc_use_5_txt: "Avez-vous pris la pillule au cours des deux dernières années ?",

    //mdensity
    mdensity: {
        a: "presque entièrement gras",
        b: "densités fibroglandulaires dispersées",
        c: "densité hétérogène",
        d: "extrêmement dense",
    },

    // mht_use
    mht_use_q_txt:"Depuis environ combien d’années au total avez-vous recours à un THS ? Indiquez 0 si vous avez eu recours à un THS pendant moins d’un an au total.",
    mht_use_yes:"Yes",
    mht_use_no:"No",
    years: "Années",
    age_unit: "ans",          // after the age under a symbol: "40 ans"
    mht_use_5_txt: "Avez-vous eu recours à un THS au cours des 5 dernières années ?",
    mht_use_type_txt: "A quel type de THS avez-vous eu recours ?",
    mht_use_5_missing:"Répondez à cette question : elle détermine le code transmis à CanRisk.",
    mht_use_F:"ancien (plus de 5 ans)", mht_use_E:"actuel, œstrogènes seuls", mht_use_C:"actuel, combiné ou autre", mht_use_check:"(à vérifier)",
    mht_use_radio1_txt:" Monothérapie à base d’œstrogènes connue",
    mht_use_radio2_txt:" THS combinée connue",
    mht_use_radio3_txt:" Autre type de THS",
    mht_use_radio4_txt:" Type de THS inconnu",

    //io.js
    pedigree:"arbre",

    //main.js
    index:"Index",
    brother:"Frère",
    sister:"Sœur",
    sibling:"Frère/sœur",
    child:"Enfant",
    halfBrotherPat:"Demi-frère pat",
    halfSisterPat:"Demi-sœur pat",
    halfSiblingPat:"Demi-frère/sœur pat",
    halfBrotherMat:"Demi-frère mat",
    halfSisterMat:"Demi-sœur mat",
    halfSiblingMat:"Demi-frère/sœur mat",
    parentSiblingPat:"Oncle/tante pat",
    parentSiblingMat:"Oncle/tante mat",
    nephew:"Neveu",
    niece:"Nièce",
    nephewNiece:"Neveu/nièce",
    grandson:"Petit-fils",
    granddaughter:"Petite-fille",
    grandchild:"Petit-enfant",
    cousinM:"Cousin",
    cousinF:"Cousine",
    cousinU:"Cousin(e)",
    ft_partner:"Conjoint(e)",
    ft_partnerOf:"Conjoint(e) de {name}",
    ft_otherPartnerP:"Autre conjointe du père",
    ft_otherPartnerM:"Autre conjoint de la mère",
    ft_deceased:"décédé(e)",
    ft_age:"{n} ans",
    ft_born:"né(e) le {date}",
    ft_bornIn:"né(e) en {year}",
    ft_inYear:"en {year}",
    ft_sexM:"homme",
    ft_sexF:"femme",
    ft_sonOf:"Fils de {name}",
    ft_daughterOf:"Fille de {name}",
    ft_childOf:"Enfant de {name}",
    ft_otherPartnerOf:"Autre conjoint(e) de {name}",
    ft_fatherOf:"Père de {name}",
    ft_motherOf:"Mère de {name}",
    ft_brotherOf:"Frère de {name}",
    ft_sisterOf:"Sœur de {name}",
    ft_siblingOf:"Frère/sœur de {name}",
    ft_halfBrotherOf:"Demi-frère de {name}",
    ft_halfSisterOf:"Demi-sœur de {name}",
    ft_halfSiblingOf:"Demi-frère/sœur de {name}",
    ggpaPat:"Arrière-grand-père pat",
    ggmaPat:"Arrière-grand-mère pat",
    ggpaMat:"Arrière-grand-père mat",
    ggmaMat:"Arrière-grand-mère mat",
    greatUnclePat:"Grand-oncle pat",
    greatAuntPat:"Grand-tante pat",
    greatUncleAuntPat:"Grand-oncle/tante pat",
    greatUncleMat:"Grand-oncle mat",
    greatAuntMat:"Grand-tante mat",
    greatUncleAuntMat:"Grand-oncle/tante mat",
    halfUnclePat:"Demi-oncle pat",
    halfAuntPat:"Demi-tante pat",
    halfUncleAuntPat:"Demi-oncle/tante pat",
    halfUncleMat:"Demi-oncle mat",
    halfAuntMat:"Demi-tante mat",
    halfUncleAuntMat:"Demi-oncle/tante mat",
    ft_mztwin:"jumeau/jumelle monozygote",
    ft_dztwin:"jumeau/jumelle dizygote",
    ft_adopted:"adopté(e)",
    father:"Père",
    mother:"Mère",
    unclePat:"Oncle pat",
    uncleMat:"Oncle mat",
    auntPat:"Tante pat",
    auntMat:"Tante mat",
    gpp:"Grand-Père pat",
    gmp:"Grand-Mère pat",
    gpm:"Grand-Père mat",
    gmm:"Grand-Mère mat",
    noIndSelected:"Aucun individu sélectionné",
    son:"Fils",
    daughter:"Fille",

    //table.js
    pathoTitle:"Configuration des pathologies",
    reset_dialogs:'Confirmez la réinitialisation',
    yes:"Oui",
    no:"Non",
    addDisease:"Ajouter une maladie",
    diseases:"Maladie",
    color:"Couleur",

    //updatePartnersAndChildren_dialog
    updatePartnersAndChildren_title:'Mise à jour des conjoints et enfants',
    updatePartnersAndChildren_dialog:"Le genre d'un individu vient d'être modifié. Le genre des conjoints et enfants concernés va être mis à jour.",
    removePartnersAndChildren_title:'Mise à jour des conjoints et enfants',
    removePartnersAndChildren_dialog:"Un individu qui a des enfants vient d'être supprimé. Les conjoints et enfants concernés vont être supprimés.",
    sexChange_dialog:"Le genre de {name} a été modifié. Mise à jour des conjoints et des enfants concernés : {list}.\n\n« Annuler » rétablit le genre précédent.",
    removeMany_dialog:"Supprimer ces {n} personnes : {list} ?{more}\n\n« Annuler » ne supprime personne.",
    removeMany_more:"\nSeront aussi supprimés : {list}.",
    removeBranch_dialog:"{name} a des enfants. Seront aussi supprimés : {list}.\n\n« Annuler » ne supprime personne.",
    removeIndexLine_alert:"{name} ne peut pas être supprimé(e) : le cas index et ses ascendants (parents, grands-parents…) sont nécessaires pour dessiner l'arbre.\n\nVous pouvez laisser cette ligne sans informations.",

    //toolbar.js
    confirmReset:"Si vous continuez, les données seront supprimées.",
    continue:"Continuer",
    cancel:"Annuler",
    save_btn:"Sauvegarder",

    //widgets.js
    addMale:"Ajouter homme",
    addFemale:"Ajouter femme",
    addUnknown:"Ajouter inconnu",
    addDZTwin:"Ajouter des jumeaux dizygotiques",
    addMZTwin:"Ajouter des jumeaux monozygotiques",
    addChild:"Ajouter enfant",
    addSiblings:"Ajouter frère/sœur",
    addSpouse:"Ajouter conjoint",
    addParents:"Ajouter parents",
    // add_miscarriage:"Ajouter Fausses couches",
    delete:"Supprimer",
    removeDisease:"Supprimer la maladie",
    parameters:"Paramètres",
    addConsang:"étendre pour créer un conjoint consanguin",
    // node-menu.js (floating menu of a person)
    nm_edit:"Modifier la fiche…",
    nm_add:"Ajouter un membre",
    nm_parents:"Ajouter les parents",
    nm_partner:"Ajouter un conjoint",
    nm_brother:"Frère",
    nm_sister:"Sœur",
    nm_son:"Fils",
    nm_daughter:"Fille",
    nm_twin:"Ajouter un jumeau",
    nm_twin_dz_m:"Faux jumeau",
    nm_twin_dz_f:"Fausse jumelle",
    nm_twin_mz_m:"Vrai jumeau",
    nm_twin_mz_f:"Vraie jumelle",
    nm_fetus:"Ajouter une grossesse",
    nm_end:"Fin de grossesse",
    nm_end_boy:"Né (garçon)",
    nm_end_girl:"Née (fille)",
    nm_fetus_ongoing:"En cours",
    nm_fetus_fcs:"FCS",
    nm_fetus_mfiu:"MFIU",
    nm_fetus_img:"IMG",
    nm_fetus_geu:"GEU",
    nm_weeks:"Terme (SA), facultatif",
    nm_fetus_add:"Ajouter",
    nm_link:"Lier à un conjoint existant",
    nm_link_hint:"Cliquez sur le conjoint dans l'arbre (Échap pour annuler)",
    nm_link_bad:"Choisissez une personne de l'autre sexe, ni ascendant ni descendant (Échap pour annuler)",
    // merging two people (js/node-menu.js, js/family.js: family.merge)
    nm_merge:"Fusionner avec…",
    nm_merge_hint:"Cliquez sur la personne à fusionner avec {name} (Échap pour annuler)",
    merge_title:"Fusionner deux personnes",
    merge_intro:"Une même personne saisie deux fois : ses informations sont réunies en une seule personne. Annuler (Ctrl+Z) défait la fusion.",
    merge_keep:"Gardée",
    merge_remove:"Fusionnée",
    merge_index:"Le cas index est toujours la personne gardée.",
    merge_conflicts:"Informations différentes : laquelle garder ?",
    merge_children:"Ses enfants passent à la personne gardée :",
    merge_confirm:"Fusionner",
    merge_err_same:"Choisissez une autre personne.",
    merge_err_sex:"Un homme et une femme ne peuvent pas être fusionnés (Échap pour annuler)",
    merge_err_lineage:"L'un est l'ascendant de l'autre : choisissez une autre personne (Échap pour annuler)",
    merge_err_couple:"Ces deux personnes ont un enfant ensemble : choisissez une autre personne (Échap pour annuler)",
    merge_err_parents:"Chacune a des parents, différents : fusionnez d'abord les parents (Échap pour annuler)",
    merge_age:"Âge", merge_yob:"Année de naissance", merge_status:"Décédé(e)", merge_dx:"âge au diagnostic",
    nm_delete:"Supprimer l'individu",
    nm_delete_locked:"Le cas index et ses ascendants ne peuvent pas être supprimés",
    nm_close:"Fermer",
    ed_identity:"Identité", ed_age_death:"Âge ou année de décès", ed_dbirth_hint:"jj/mm/aaaa",
    ed_death_needs_yob:"Année de décès : renseignez aussi l'année ou la date de naissance, l'âge au décès en sera calculé.",
    ed_sex_parent:"Cette personne a des enfants : son sexe doit être homme ou femme.",
    ed_death_year_bad:"L'année de décès ne concorde pas avec l'année de naissance.",
    // a file that cannot be loaded (js/main_front.js)
    file_unreadable:"Fichier illisible : {file}. La famille affichée n'a pas été modifiée.",
    // CanRisk: year of birth of deceased members (js/canrisk_file.js)
    canrisk_yob_title:"CanRisk : années de naissance manquantes",
    canrisk_yob_text:"CanRisk refuse un fichier où une personne atteinte d'un cancer n'a pas d'année de naissance, même décédée, et demande alors une estimation. Années estimées d'après la famille (28 ans par génération), à vérifier. Elles ne sont écrites que dans le fichier CanRisk, pas dans l'arbre.",
    canrisk_yob_death:"décès à {age} ans",
    canrisk_yob_ok:"Exporter avec ces années",
    canrisk_yob_bad:"Année de naissance manquante ou incompatible avec l'âge au décès :",
    ed_sex:"Sexe",
    ed_status:"Statut",
    ed_pregnancy:"Grossesse et adoption",
    neurodevTab:"NeuroDev",
    // consultant(e) and carriers (Bennett): js/nodes.js, js/pedigree.js
    ed_marks:"Consultant et porteur",
    // gender identity, ART role, copy number (as in GenoTree): js/nodes.js, js/pedigree.js
    ed_copy_number:"Nombre de copies", ed_gender_identity:"Identité de genre", ed_donor_type:"AMP / rôle de donneur",
    ed_none:"—", ed_het:"Hétérozygote (Het)", ed_hom:"Homozygote (Hom)", ed_compound_het:"Hétérozygote composite (CH)",
    ed_TM:"Homme trans (TM)", ed_TF:"Femme trans (TF)", ed_NB:"Non-binaire (NB)", ed_GNC:"Genre non conforme (GNC)",
    ed_egg:"Don d'ovocytes (E)", ed_sperm:"Don de sperme (S)", ed_embryo:"Don d'embryon (Em)", ed_surrogate:"Gestation pour autrui (GC)",
    ed_consultand:"Consultant(e)",
    ed_carrier:"Porteur(se)",
    ed_obligate:"Porteur(se) obligatoire",
    ed_couples:"Couple",
    ed_twins:"Jumeaux",
    ed_twin_none:"Non",
    ed_twin_mztwin:"Monozygotes",
    ed_twin_dztwin:"Dizygotes",
    ed_twin_no_sex:"Des jumeaux monozygotes sont de même sexe.",
    ed_twin_no_yob:"Leurs années de naissance sont différentes : corrigez-les d'abord.",
    ed_twin_no_full:"Trop de jumeaux dans la famille.",
    ed_divorced:"Divorcés / séparés",
    ed_consanguineous:"Consanguins",
    ed_consang_auto:"Apparentés dans l'arbre : dessinés consanguins",
    ed_gene_tests:"Tests génétiques",
    ed_gene_new:"Gène (ex. FMR1)…",
    ed_gene_add:"Ajouter le gène",
    ed_gene_panel:"Panel négatif (sein / ovaire)",
    ed_gene_type:"Test",
    ed_gene_type_unknown:"Test ?",
    ed_gene_type_S:"Ciblé (S)",
    ed_gene_type_T:"Complet (T)",
    ed_gene_result:"Résultat",
    ed_gene_result_unknown:"Résultat ?",
    ed_gene_result_P:"Positif",
    ed_gene_result_N:"Négatif",
    ed_measures:"Mensurations",
    ed_hgt:"Taille (cm)",
    ed_wgt:"Poids (kg)",
    ed_hc:"PC (cm)",
    ed_measured_on:"Mesuré le",
    ed_ds:"DS",
    ed_bmi:"IMC",
    ed_ds_approx:"DS approchées : saisir la date de naissance complète",
    ed_ds_sex:"DS : sexe à préciser",
    ed_ds_age:"DS : date de naissance à saisir",
    ed_other:"Autres informations",
    ed_diseases:"Pathologies (âge au diagnostic)",
    ed_dx_new:"Ajouter une pathologie…",
    ed_dx_hint:"Un cancer de la liste, un signe HPO, une maladie Orphanet ou du texte libre ; Entrée pour ajouter",
    ed_dx_age:"Âge",
    ed_dx_add:"Ajouter la pathologie",
    ed_dx_remove:"Retirer",
    ed_dx_age_bad:"L'âge au diagnostic est un nombre de 0 à 110, ou une année.",
    ed_dx_needs_yob:"Année de diagnostic : renseignez aussi l'année ou la date de naissance, l'âge en sera calculé.",
    nm_disease:"Ajouter une pathologie",
    name:"Nom",
    age:"Âge",
    yob:"Année de naissance",
    man:"Homme",
    woman:"Femme",
    unknown:"Inconnu",
    alive:"en vie",
    dead:"décédé",
    diagnosticAge:"Âge au diagnostic",

    //user-interface.html
    ui_introduction_txt: 'Cette page a pour but de proposer une interface simplifiée permettant de préparer sa consultation en faisant' 
    + ' le recueil de son histoire familiale et personnelle (arbre généalogique) en lien avec des pathologies oncologiques.' 
    + " Il ne se substitut pas à une consultation d'oncogénétique mais peut vous permettre de la préparer."
    + " Vous pouvez sauvegarder l'arbre sous forme d'images ou les données bruts dans la dernière section de cette page."
    + ' A chaque section, vous pouvez remplir les âges ou les dates de naissance et symétriquement les années ou dates de diagnostics'
    + ' des pathologies concernées.',
    ui_history: 'Votre histoire personnelle',
    ui_name:'Nom Prénom',
    ui_dbirth:'Date de naissance',
    ui_man:'Homme',
    ui_woman:'Femme',
    ui_comment:'Commentaire :',
    ui_cancer:'Avez-vous eu un cancer ?',
    ui_cancer_type:'Renseigner type et date ou âge du diagnostic',
    ui_breast_cancer:' Cancer du sein',
    ui_breast_cancer2:'Cancer du sein controlatéral',
    ui_ov_cancer: " Cancer de l'ovaire",
    ui_prostate_cancer: " Cancer de la prostate",
    ui_colon_cancer: " Cancer du colon",
    ui_cancer_poumon:" Cancer du poumon",
    ui_pan_cancer: " Cancer du pancréas",
    ui_uterus_cancer: " Cancer de l'utérus",
    ui_rein_cancer: " Cancer du rein",
    ui_foie_cancer: " Cancer du foie",
    ui_melanome: " Mélanome",
    ui_cancer_orl: " Cancer ORL",
    ui_polypes: " Polypes",
    ui_other_specify: "Autre, précisez :",
    ui_other_example: "ex. : lymphome",
    ui_other: " Autre",
    ui_children: "Vos enfants",
    ui_children_q: "Avez-vous des enfants ?",
    ui_children_cb:"Combien d'enfants avez-vous?",
    ui_children_qd:"Quand sont nés vos enfants ?",
    ui_siblings: "Vos frères et sœurs",
    ui_siblings_q:"Avez-vous des frères et sœurs ?",
    ui_siblings_cb: "Combien de frères et sœurs avez-vous?",
    ui_siblings_qd: "Quand sont nés vos frères et sœurs ?",
    ui_parents: "Vos parents",
    ui_parents_q: "Vos parents.",
    ui_patFam:"Votre famille paternelle",
    ui_gpp:"Vos grands-parents paternels.",
    ui_sib:"Est-ce que votre père a des frères et sœurs ?",
    ui_sib_cb:"Combien de frères et sœurs a votre père ?",
    ui_sib_cb_pm: "Quand sont nés les frères et sœurs de votre père ?",
    ui_gpm:"Votre famille maternelle",
    ui_gpm_q:"Vos grands-parents maternels.",
    ui_m_sib: "Est-ce que votre mère a des frères et sœurs ?",
    ui_m_sib_cb: "Combien de frères et sœurs a votre mère ?",
    ui_m_sib_cb_qd:"Quand sont nés les frères et sœurs de votre mère ?",
    ui_click:"L'arbre se construit au fur et à mesure de vos réponses. Une fois le questionnaire rempli, téléchargez le fichier et envoyez-le à votre médecin.",
    ui_show_pedigree:"Voir l'arbre",
    ui_dl: "Télécharger le fichier à envoyer à votre médecin",
    ui_dl_png: "Télécharger l'arbre généalogique (image)",
    ui_comment_title:"Commentaire",
    ui_comment_q:"Toute autre information utile pour votre médecin :",
    ui_confirm_remove:"Les dernières fiches déjà remplies seront supprimées. Continuer ?",
    ui_another_cancer:"Avez-vous eu un autre cancer ?",
    ui_f_name:"Nom", ui_f_sex:"Sexe", ui_f_deceased:"Décédé(e)", ui_f_age:"Âge", ui_f_age_death:"Âge au décès",
    ui_f_yob:"Année de naissance", ui_f_loc:"Localisation du cancer", ui_f_loc2:"Localisation de l'autre cancer",
    ui_f_dx:"Âge ou année du diagnostic", ui_f_comment:"Commentaire",
    ui_q_cancer_children_M:"Cet enfant a-t-il eu un cancer ?", ui_q_cancer_children_F:"Cet enfant a-t-il eu un cancer ?", ui_q_cancer_children_U:"Cet enfant a-t-il eu un cancer ?",
    ui_q_cancer_siblings_M:"Ce frère a-t-il eu un cancer ?", ui_q_cancer_siblings_F:"Cette sœur a-t-elle eu un cancer ?", ui_q_cancer_siblings_U:"Ce frère ou cette sœur a-t-il (elle) eu un cancer ?",
    ui_q_cancer_parents_M:"Votre père a-t-il eu un cancer ?", ui_q_cancer_parents_F:"Votre mère a-t-elle eu un cancer ?",
    ui_q_cancer_gpp_M:"Votre grand-père paternel a-t-il eu un cancer ?", ui_q_cancer_gpp_F:"Votre grand-mère paternelle a-t-elle eu un cancer ?",
    ui_q_cancer_gpm_M:"Votre grand-père maternel a-t-il eu un cancer ?", ui_q_cancer_gpm_F:"Votre grand-mère maternelle a-t-elle eu un cancer ?",
    ui_q_cancer_fatherSiblings_M:"Cet oncle a-t-il eu un cancer ?", ui_q_cancer_fatherSiblings_F:"Cette tante a-t-elle eu un cancer ?", ui_q_cancer_fatherSiblings_U:"Cet oncle ou cette tante a-t-il (elle) eu un cancer ?",
    ui_q_cancer_motherSiblings_M:"Cet oncle a-t-il eu un cancer ?", ui_q_cancer_motherSiblings_F:"Cette tante a-t-elle eu un cancer ?", ui_q_cancer_motherSiblings_U:"Cet oncle ou cette tante a-t-il (elle) eu un cancer ?",
    ui_q_another_M:"A-t-il eu un autre cancer ?", ui_q_another_F:"A-t-elle eu un autre cancer ?", ui_q_another_U:"A-t-il (elle) eu un autre cancer ?",
    ui_v_year:"L'année doit être comprise entre 1900 et %Y.",
    ui_v_age:"L'âge doit être compris entre 0 et 120 ans.",
    ui_v_number:"Indiquez un nombre (âge ou année).",
    ui_v_dbirth:"Date invalide : jj/mm/aaaa, année entre 1900 et %Y.",
    ui_v_ddn:"Année (1978) ou date complète existante (07/07/1978).",
    ui_v_dx_birth:"Le diagnostic ne peut pas précéder la naissance.",
    ui_v_dx_future:"Le diagnostic ne peut pas être dans le futur.",
    ui_v_dx_age:"L'âge au diagnostic dépasse l'âge de la personne.",
    ui_v_child:"Un enfant naît normalement au moins 12 ans après vous.",
    ui_v_parent:"Un parent naît normalement au moins 12 ans avant vous.",
    ui_v_grandparent:"Un grand-parent naît normalement au moins 12 ans avant votre parent.",
    ui_finalisation:"Votre arbre généalogique",
    ui_name_father:"Père", ui_name_mother:"Mère",
    ui_cancer_list:"Localisation du cancer",
    ui_rel_children:"Enfant", ui_rel_children_M:"Fils", ui_rel_children_F:"Fille",
    ui_rel_siblings:"Frère/Sœur", ui_rel_siblings_M:"Frère", ui_rel_siblings_F:"Sœur",
    ui_rel_fatherSiblings:"Oncle/Tante paternel(le)", ui_rel_fatherSiblings_M:"Oncle paternel", ui_rel_fatherSiblings_F:"Tante paternelle",
    ui_rel_motherSiblings:"Oncle/Tante maternel(le)", ui_rel_motherSiblings_M:"Oncle maternel", ui_rel_motherSiblings_F:"Tante maternelle",
    alert_pedigree:"L'arbre ne peut pas être dessiné avec le tableau actuel. Le dessin précédent est conservé.\n\nDétail :",
    alert_pregnancy_parent:"{name} est marqué(e) « Grossesse » dans la colonne Option, mais a des enfants dans le tableau.\n\n« Grossesse » désigne une grossesse en cours (enfant à naître) : retirez cette option pour {name}.\n\nLe dessin précédent est conservé.",
    alert_missing_parent:"La ligne de {name} indique un(e) {parent} (Id. {id}) qui n'est pas dans le tableau.\n\nAjoutez cette personne ou corrigez les colonnes Père / Mère de {name}.\n\nLe dessin précédent est conservé.",
    alert_no_children_parent:"{name} est marqué(e) « SansEnfant » dans la colonne Option, mais a des enfants dans le tableau.\n\n« SansEnfant » n'est pas une personne : c'est le trait barré qui montre qu'un couple n'a pas d'enfant. Retirez cette option, ou supprimez la ligne de {name}.\n\nLe dessin précédent est conservé.",
    alert_no_children_parents:"{name} (« SansEnfant ») doit avoir un père et une mère : c'est le couple sans enfant.\n\nRenseignez les colonnes Père / Mère de {name}.\n\nLe dessin précédent est conservé.",
    alert_father:"père", alert_mother:"mère",
    index_first_row:"Le cas index doit être dans la première ligne.",
    alert_no_index:"La ligne du cas index (la personne qui consulte) n'est plus dans le tableau : l'arbre ne peut pas être dessiné.\n\nRechargez la famille depuis un fichier enregistré, ou recréez la ligne du cas index (en première ligne).\n\nLe dessin précédent est conservé.",
};

var title = {
    barHome:"Accueil : les autres outils",
    barGuide:"Guide",
    barLanguage:"Changer de langue",
    a4_toggle:"Dessin compact, espacé pour remplir une page A4 en paysage",
    a4_legend:"Imprime sous l'arbre le nom et les maladies des seuls individus ayant une maladie ou un commentaire, et les commentaires masqués sur le dessin (bouton Commentaires)",
    comments_toggle:"Afficher ou masquer les commentaires sous les symboles de l'arbre",
    a4_options:"Options d'impression",
    a4_info:"Taille du texte une fois l'arbre imprimé sur une page A4 en paysage (7 pt : taille habituelle des figures)",
    loadFile:"Formats acceptés : GeneTree (JSON), Boadicea, CanRisk, PedigreeJS (JSON), GEDCOM",
    submitLoad: "Formats acceptés : GeneTree (JSON), Boadicea, CanRisk, PedigreeJS (JSON), GEDCOM",
    loadFormPedigreeText:"Charger depuis l'arbre généalogique",
    reload:"Charger depuis la sauvegarde locale",
    reset:"Réinitialiser",
    add_parents:"Ajouter des parents",
    add_brother:"Ajouter un frère",
    add_sister:"Ajouter une sœur",
    add_son:"Ajouter un fils",
    add_daughter:"Ajouter une fille",
    add_spouse:"Ajouter un nouveau conjoint avec un enfant",
    add_miscarriage:"Ajouter une fausse-couche",
    add_spouse_nochild:"Ajouter un conjoint sans enfant (Bennett : trait barré sous le couple)",
    reset_dialog:"Confirmation de la réinitialisation des maladies",
    clearFam:"Vider les champs",
    addInfo:"Modifier la personne sélectionnée (informations, CanRisk, tests)",
    addRelativeLabel:"Ajoute la personne à la ligne sélectionnée du tableau",
    diseaseModeLabel:"Onco : maladies et âges au diagnostic pour CanRisk ; HPO : termes de phénotype",
    NewFam:"Partir d\u2019une structure standard ou créer une famille en nombres",
    sibU:"Frères et sœurs dont le sexe n'est pas précisé",
    childU:"Enfants dont le sexe n'est pas précisé",
    freeTextAnalyse:"Lit le texte sur cet ordinateur (rien n'est envoyé) et montre ce qui sera ajouté",
    freeTextDictate:"Dicter l'histoire familiale : la voix est transcrite sur cet ordinateur, rien n'est envoyé",
    freeTextDictateEngine:"Auto : la reconnaissance de Chrome sur l'ordinateur si elle est installée, sinon Whisper (téléchargé une fois depuis GeneTree). Whisper : toujours Whisper, souvent plus précis.",
    undo:"Défaire",
    redo:"Refaire",
    exportJson:"Données brutes",
    exportBOADICEA:"Format BOADICEA v4.0",
    exportText:"Autres formats",
    export_file:"Télécharger le tableau",
    savePed:"Fichier Plink",
    exportPedigreejs:"Fichier compatible avec Pedigreejs",
    BoadiceaLink:"Lien vers BOADICEA v4.0",
    loadStory:"Màj texte",
    pattern:"Motifs",
    colours:"Couleurs",
    help: "Les pathologies sont représentées sur le graphique par des couleurs ou des motifs. Les couleurs peuvent être renseignées par un code HEX ou en toute lettre anglais. Les motifs possibles sont : ",
    // first_birth_title: "âge lors de la naissance du premier-né",

    //toolbar.js
    center:"Centrer l'arbre",
    rearrange:"Réorganiser : remettre à leur place les personnes déplacées",
    fullScreen:"Plein écran"
};

var placeholder = {
    freeText:"Ex. : Elle a 2 sœurs dont une décédée d'un cancer du sein à 45 ans. Sa mère : K ovaire à 52 ans, DCD à 60 ans. Son père a un demi-frère paternel et 2 sœurs.",
    menarche: "(âge)",
    menopause:"(âge)"
}

var boadicea = {
    proband:"L'âge du cas index n'est pas renseigné.",
    disease:"Tous les membres atteints d'un cancer pris en compte par CanRisk (sein, ovaire, prostate, pancréas) doivent avoir un âge valide :",
    age_missing:"{name} : âge ou année de naissance manquant ou invalide",
    age_yob:"{name} : l'âge ({age} ans) et l'année de naissance ({yob}) ne concordent pas",
    diag_age:"{name} : âge au diagnostic du {cancer} ({diag}) invalide ou supérieur à l'âge ({age} ans)",
    title_boadicea:"Fichier BOADICEA non conforme :",
    title_canrisk:"Fichier CanRisk non conforme :",
    test1:"Le test",
    test2:"est renseigné mais le résultat n'est pas rempli.",
    result1:"Le résultat du test",
    result2:"est renseigné mais le type de test n'est pas défini ('S' pour une recherche de mutation ponctuelle ou 'T' pour une analyse du gène complet)."
}

function dicoD () {
    return {
        "cancer_sein":"cancer du sein",
        "cancer_sein2" :"cancer du sein controlatéral",
        "cancer_ovaire":"cancer de l'ovaire",
        "cancer_pancréas":"cancer du pancréas",
        "cancer_prostate":"cancer de la prostate",
        "cancer_colon":"cancer du côlon",
        "cancer_poumon":"cancer du poumon",
        "cancer_estomac":"cancer de l'estomac",
        "cancer_utérus":"cancer de l'utérus",
        "cancer_rein":"cancer du rein",
        "cancer_foie":"cancer du foie",
        "cancer_orl":"cancer ORL",
        "mélanome":"mélanome",
        "polypes":"polypes"
    };
}

//Defaut datasets
var myData = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Père","IndivID": "2","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mère","IndivID": "3","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""}
],
    myDataSafe = JSON.stringify(myData);

var myDataExtended1 = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Père","IndivID": "2","FathID": "4","MothID": "5","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mère","IndivID": "3","FathID": "6","MothID": "7","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Père pat","IndivID": "4","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Mère pat","IndivID": "5","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Père mat","IndivID": "6","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Mère mat","IndivID": "7","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""}
],
    myDataExtended1Safe = JSON.stringify(myDataExtended1);

var myDataExtended2 = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Père","IndivID": "2","FathID": "4","MothID": "5","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mère","IndivID": "3","FathID": "6","MothID": "7","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Père pat","IndivID": "4","FathID": "8","MothID": "9","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Mère pat","IndivID": "5","FathID": "10","MothID": "11","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Père mat","IndivID": "6","FathID": "12","MothID": "13","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Grand-Mère mat","IndivID": "7","FathID": "14","MothID": "15","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "8","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "9","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "10","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "11","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "12","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "13","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "14","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "","IndivID": "15","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""}
],
    myDataExtended2Safe = JSON.stringify(myDataExtended2);

var DEFAULT_DISEASES = [
    {'type': 'cancer_sein', 'colour': '#FFC0CB'},
    {'type': 'cancer_sein2', 'colour': '#F00C93'},
    {'type': 'cancer_ovaire', 'colour': '#008080'},
    {'type': 'cancer_pancréas', 'colour': '#800080'},
    {'type': 'cancer_prostate', 'colour': '#8DB8D5'},
    {'type': 'cancer_colon', 'colour': '#3E5FB5'},
    {'type': 'cancer_estomac', 'colour': '#C9D6FF'},
    {'type': 'cancer_poumon', 'colour': '#808080'},
    {'type': 'cancer_utérus', 'colour': '#FFE5B4'},
    {'type': 'cancer_rein', 'colour': '#FFA500'},
    {'type': 'cancer_foie', 'colour': '#01D758'},
    {'type': 'mélanome', 'colour': '#808080'},
    {'type': 'cancer_orl', 'colour': '#808080'},
    {'type': 'polypes', 'colour': 'croisé'}
];

var dataset = [
    {"famid":"1","display_name":"Index","name":"1","father":"2","mother":"3","sex":"F", "proband":true},
    {"famid":"1","display_name":"Père","name":"2","sex":"M","top_level":"true"},
    {"famid":"1","display_name":"Mère","name":"3","sex":"F","top_level":"true"}
];

var switches_fr = ["Adopté (dans)", "Adopté (hors)", "Fausse-couche", "Mort-né", "IMG", "GEU"];

var optionList = function(){
    return ['FCS', 'IMG', 'MFIU', 'GEU', 'Grossesse','JumMZ', 'JumDZ', 'Adopté', 'SansEnfant'];
}

var cols_header = ['Nom', 'Id.', 'Père', 'Mère', 'Sexe', 'Décès', 'Âge', 'Ddn', 'Option', 'Maladie1', 'Âge1', 'Maladie2', 'Âge2', 'Maladie3', 'Âge3','Comment.'];
var cols_headerOnco = [];
cols_headerOnco=cols_header.concat(cols_headerOnco)

var onco = function(){//to not be modified: boadicea/canRisk export
    return ['cancer_sein', 'cancer_sein2','cancer_ovaire','cancer_prostate','cancer_pancréas'];
}
var diseases = onco();

var onco_full = function(){
    return [
        'cancer_sein', 'cancer_sein2','cancer_ovaire','cancer_prostate','cancer_pancréas',
        'cancer_colon', 'cancer_estomac', 'cancer_poumon', 'cancer_utérus', 'cancer_rein', 'cancer_foie',
        'mélanome','cancer_orl','polypes'
    ]
}
var diseases_full = onco_full();

var cancers_canrisk = {
    'cancer_sein': 'cancer_sein_diagnosis_age',
    'cancer_sein2': 'cancer_sein2_diagnosis_age',
    'cancer_ovaire': 'cancer_ovaire_diagnosis_age',
    'cancer_prostate': 'cancer_prostate_diagnosis_age',
    'cancer_pancréas': 'cancer_pancréas_diagnosis_age'
};

var patterns = function(){//all id selected by user
    return ['cercles', 'diagonale', 'points', 'horizontal', 'vertical', 'croisé', 'diagonale2'];
}  

//Story
//Create JSON dictionnary
var dico = {
    'pronom':{
        'M':'Il',
        'F':'Elle',
        'U':'Il/Elle'
    },
    'pronom2':{
        'M':'Son',
        'F':'Sa',
        'U':'Son/Sa'
    },
    'pronom3':{
        'M':'il',
        'F':'elle',
        'U':'il/elle'
    },
    'civil':{
        'M':'Monsieur',
        'F':'Madame',
        'U':'La personne'
    },
    'naissance':{
        'M':'né',
        'F':'née',
        'U':'né(e)'
    },
    'décés':{
        'M':'décédé',
        'F':'décédée',
        'U':'décédé(e)'
    },
    'etre':{
        'vie':'est',
        'décés':'était'
    },
    'issu':{
        'M':'issu',
        'F':'issue',
        'U':'issu(e)'
    },
    'enfant':{
      'M':'un fils',
      'F':'une fille',
        'U':'un enfant'
    },
    'fratrie':{
      'M':'un frère',
      'F':'une sœur',
        'U':'un frère ou une sœur'
    },
    'presenter':{
      'vie':'présente',
      'décés':'présentait'
    },
    'accord':{
        'M':'',
        'F':'e',
        'U':'(e)'
    }
  };

  //user-interface.html

  var myDataGpp = [
    {"FamID": "1","Name": "Grand-père paternel","IndivID": "4","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0"},
    {"FamID": "1","Name": "Grand-mère paternelle","IndivID": "5","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0"},
    ]
    var myDataGpm = [
        {"FamID": "1","Name": "Grand-père maternel","IndivID": "6","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0"},
        {"FamID": "1","Name": "Grand-mère maternelle","IndivID": "7","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0"}
        ]
}
