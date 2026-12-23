// Runs only for the chosen language: tool.html loads both languages (deferred), and the
// pages in docs/ load one file, with no GT_LANG set.
if (typeof GT_LANG === 'undefined' || GT_LANG === 'eng') {
var lang = {
    //menu bar (every page) and tool.html
    home:"Home",
    nav_tool:"Clinician interface",
    guide:"Guide",
    user_friendly:"Patient interface",
    greeting : "Hello",
    title:"GeneTree",
    subtitle:"An integrated tool to build a family tree, downloadable as a BOADICEA file, and the clinical history of a family.",

    introduction_txt:'Note: the year of the disease can be entered in the "Age" columns of the diseases if the date of birth is entered. The "Yob" column takes a year (1978) or a full date, day first (31/07/1978)',

    title_table:"Table",

    wheelZoomHint:"Ctrl + wheel to zoom",
    LangSetterText:"Eng",
    LangSetterTextFr:"Fr",
    LangSetterTextEng:"Eng",
    NewFam:"New family",
    loadFile : " Upload a file (or drop it anywhere on the page)",
    dragAndDrop:"Drag and drop a file here!",
    drop:"Drop a file here!",
    savePedigree:"Save",
    // what the page shows (js/view-settings.js)
    viewMenuText:"View",
    viewSections:"Parts of the page",
    viewFreeText:"Free text",
    viewTable:"Table",
    viewPedigree:"Pedigree",
    viewStory:"Clinical history",
    viewModeTitle:"Mode",
    viewDrawModeText:"Drawing mode",
    viewDrawModeHint:"The pedigree alone, as tall as the window; the editor of the person clicked opens on the right. The free text and the clinical history open in a window from the buttons above the pedigree. The exports stay under the pedigree.",
    chk_title:"Checks",
    chk_hint:"A click on a line opens the person. Nothing is changed.",
    chk_dup:"Two people are called “{name}”: the same person entered twice? (“Merge with…” joins them)",
    chk_child_older:"{child} (born in {cy}) is not younger than his/her parent {parent} (born in {py}).",
    chk_parent_young:"{child} was born when his/her parent {parent} was {age}.",
    chk_mother_old:"{child} was born when his/her mother {parent} was {age}.",
    chk_after_death:"{child} (born in {cy}) was born after the death of his/her parent {parent} (in {dy}).",
    chk_too_old:"{name} would be {age} years old.",
    chk_dx_age:"{name}: {disease} at {dx}, above his/her age ({age}).",
    viewDrawingTitle:"Drawing",
    viewGenNumbers:"Generation numbers (I, II, III)",
    viewBirthOrder:"Sort siblings by birth order",
    viewDrawTwice:"Draw a person twice to avoid a crossing",
    viewLegend:"Legend on the drawing",
    popFreeTextText:"Free text",
    popStoryText:"Clinical history",
    viewHideNames:"Hide all the names",
    viewTabsTitle:"Tabs of the detailed form",
    viewTabCanrisk:"CanRisk",
    viewTabNeurodev:"NeuroDev",
    loadFileShort:"Open",
    barLanguageText:"Français",
    viewPatterns:"Patterns instead of colours (black and white print)",
    colour_of:"Colour:",
    colour_change:"Change the colour",
    colour_other:"Another colour…",
    colour_patterns_on:"The patterns are shown (View menu): the colour chosen will be seen once they are turned off.",
    viewSpacing:"Spacing",
    legend_title:"Legend",
    // folder storage (js/folder-storage.js)
    folderMenuText:"Folder",
    folder_choose:"Choose a folder",
    folder_change:"Change folder",
    folder_reconnect:"Allow access to the folder",
    folder_save:"Save to the folder",
    folder_none:"No folder chosen.",
    folder_current:"Folder: ",
    folder_permission:"access to allow",
    folder_readonly:"read-only",
    folder_empty:"No tree saved in this folder.",
    folder_saved:"Saved: ",
    folder_overwrite:"The file \u201c{f}\u201d already exists in the folder. Replace it?",
    folder_error:"The folder cannot be accessed: ",
    folder_filter:"Search a name",
    folder_readonly_open:"Open a folder (read-only)",
    folder_hint:"Choose or create a subfolder, for example Documents\\GeneTree: the browser refuses the Documents, Downloads and Desktop folders themselves. Trees are read from and saved straight to this folder (on this computer or the hospital network); nothing is sent.",
    folder_readonly_note:"This browser cannot save to a folder (Chrome and Edge can): save with \u201cSave\u201d, then put the file in the folder.",
    nuclear_1:"Nuclear",
    extended1_1:"st",
    extended1_2:" degree",
    extended2_1:"nd",
    extended2_2:" degree",
    AddFam:"Create a family",
    AddFamStructure:"Standard structure",
    addRelativeLabel:"Add to the selected row",
    diseaseModeLabel:"Diseases",
    bro:"brothers",
    sis:"sisters",
    sons:"sons",
    daugh:"daughters",
    patBranch:"Paternal branch",
    unc:"uncles",
    aunt:"aunts",
    freeTextTitle:"Family history in free text",
    freeTextBetaText:"beta version, still in test, last update:",
    freeTextIntro:"Paste, type or dictate the family history (a letter, notes): it is read on this computer, nothing is sent. \"Analyse\" shows what will be added to the table; nothing changes before \"Add to the pedigree\".",
    freeTextClear:"Clear",
    freeTextAnalyse:"Analyse",
    freeTextApply:"Add to the pedigree",
    sibU:"siblings",
    childU:"children",
    freeTextNone:"Nothing recognised. Example: \"she has 2 sisters, one of whom died of breast cancer at 45; her father has a paternal half-brother\".",
    freeTextPreview:"Check before adding (nothing has changed yet):",
    freeTextDone:"Added to the pedigree.",
    freeTextNew:"new",
    freeTextSee:"See these words in the text",
    freeTextSeeHint:"Click an item to see where it comes from in the text.",
    ft_reason_side:"paternal or maternal side?",
    ft_reason_sex:"sex to be given",
    ft_reason_sibship:"more brothers and sisters named than counted: is the index case one of them?",
    ft_reason_hpo:"HPO sign: whose, or present? To enter in the HPO phenotype window",
    ft_reason_suspected:"suspected diagnosis, not entered",
    ft_fetusM:"male fetus",
    ft_fetusF:"female fetus",
    ft_hpo:"{label} (HPO)",
    ft_hpoNot:"no {label} (HPO)",
    freeTextLoadingHpo:"Loading the HPO catalogue…",
    freeTextDateOrder:"To check (read as day/month/year): ",
    freeTextUnhandled:"Not added (enter them in the table): ",
    freeTextDictateText:"Dictate",
    dictStop:"Stop",
    dictEngineAuto:"Auto",
    dictEngineWhisper:"Whisper",
    dictListening:"Listening… speak, then \"Stop\"",
    dictLocal:"(Chrome recognition, on this computer)",
    dictWhisper:"(Whisper, on this computer)",
    dictInstalling:"Installing English in Chrome (once only)…",
    dictLoading:"Loading the speech model: {p} % (about 105 MB, the first time only)…",
    dictTranscribing:"Transcribing on this computer…",
    dictDone:"Dictated text added: read it, then \"Analyse\".",
    dictNothing:"Nothing heard.",
    dictNoMic:"Microphone not available: allow the microphone for this site (or ask the IT department).",
    dictUnsupported:"Dictation is not possible in this browser: use a recent Chrome or Edge.",
    dictError:"Dictation error: ",
    matBranch:"Maternal branch",
    unc2:"uncles",
    aunt2:"aunts",
    submitCustomFam:"Create a new pedigree",
    submitAddBranch:"Add to individual",
    resetText:"Reset",
    add_parents:"parents",
    add_brother:"brother",
    add_sister:"sister",
    add_son:"son",
    add_daughter:"daughter",
    add_spouse:"spouse",
    add_miscarriage:"miscarriage",
    add_spouse_nochild:"spouse, no children",
    title_pedigree:"Pedigree",
    syncProblemTitle:"The table cannot be drawn:",
    legend:"Diseases and colours…",
    print:"Print",
    a4_toggle:"A4 format",
    a4_labels:"Labels",
    a4_mode_name:"Names",
    a4_mode_number:"Numbers (II-3)",
    a4_mode_none:"None",
    a4_legend:"Legend at the foot of the page (people with a cancer or a comment)",
    comments_toggle:"Comments",
    a4_hide_default:"Hide default names",
    a4_info:"Text on A4: {pt} pt",
    a4_warn:"under 7 pt: try the numbers",
    a4_loading_text:"A4 layout…",
    a4_decimal:".",
    exportText:"Export",
    copyToClip:"Copy",
    icdCodes:"ICD-10 codes",
    icd_title:"ICD-10 codes of the diseases of the tree",
    icd_index:"Index case", icd_relatives:"Other people of the tree",
    icd_age:"{n} y", icd_none:"No disease with a code in the table.",
    icd_uncoded:"No code suggested:",
    icd_note:"Coding aid, to be checked: WHO ICD-10. The table does not give the exact site. Click a code to copy it. Nothing is saved or added to the clinical text.",
    icd_noDots:"Codes without the dot (C189)",
    icd_loading:"Looking for the other diseases in Orphanet…", icd_failed:"Orphanet's list could not be loaded: no code for the rare diseases.",
    icd_noteRare:"Rare diseases: Orphanet's mapping (INSERM, CC BY 4.0) to the WHO ICD-10.",
    icd_copyOne:"Copy this code", icd_copyAll:"Copy the list", icd_copied:"Copied", icd_close:"Close",
    title_story:"Clinical history",
    storyBtn: "Rebuild text",
    storyCodesLabel:"[HP] and [ORPHA] codes",
    title_reference:"References",
    miscarriage:'miscarriage',
    termination:'termination',
    stillbirth:'stillbirth',            // stillbirth (Bennett: symbol of the sex, struck through, "SB")
    stillbirth_label:'SB',              // under the symbol, with the term: "SB 26 wk"
    ectopic:'ectopic',            // ectopic pregnancy (Bennett: a triangle, "ECT" under it)
    ectopic_label:'ECT',
    gene_panel_neg:'Panel \u2212, {n} genes',
    stillbirth_term:'wk',
    hpo_sign:'HPO sign',                // under the symbol: "+ 1 HPO sign", "+ 11 HPO signs" (the comment's signs)
    hpo_signs:'HPO signs',
    adopted_in:'adopted',
    mztwin:"mztwin",
    dztwin:"dztwin",
    pregnancy:"pregnancy",
    no_children:"no children",
    no_children_name:"No children",
    Acknowledgment: "Tool initiated in the clinical genetics service of the CHRU of Nancy.",
    contact:" Contact me",
    pos:"Positive",
    neg:"Negative",
    full:"Full",
    untested:"Untested",
    targeted:"Targeted",
    alert_noAge:"year of birth not given",
    probandLabel:"proband",
    about:"About",
    saveJson:" Save",
    saveJson2:" Save",
    savePicture: " Picture",
    saveSVG: "SVG picture",

    //about
    about_text0: "There are several proposals for generating family trees, both paid and free. "+ 
    "However, to date, no free solution has been able to generate a family tree that can be quickly edited and exported, along with the corresponding text"+"\n",
    about_text1: "This application is an integrated tool to simplify the administrative activity of doctors and genetic counsellors "+
    "in the context of their genetic consultation.\n"+
    "This tool has a specific mode for oncogenetic consultation and a mode using HPO phenotypes. ",
    about_text2: "The family can be loaded (JSON or BOADICEA files) or created from a standard or custom structure, "+
    "and then filled in via a table or GUI, both of which are interconnected. \n",
    about_text3: "The pedigree can be exported in several file formats (TSV, JSON, PED, BOADICEA, CanRisk, GEDCOM) and modified "+
    " by a vector editor (PDF, SVG format) or can be printed directly. \n",
    about_text4: "Finally, this application allows the automatic generation of text from the content of the table corresponding "+
    "to the personal and family history of the patient.  To my knowledge, this is the only solution allowing "+ 
    "to write an important part of the consultation report in one click\n",
    about_text5: "The online interface, optimised for the Google Chrome browser, makes it easy to use without the need for prior installation. "+
    "This tool has been especially designed for oncogenetic consultations in order to avoid triple entry "+ 
    "(text - family tree - Boadicea or CanRisk score).\n" +
    "A patient interface also lets patients enter their family history before the consultation, on a computer or a phone. " +
    "No data is sent to a server: everything is processed in the browser.\n",
    about_text6: "GeneTree is developed and maintained by Dr Jean-Marie Ravel with the participation of members of the clinical genetics team "+
    " of the Nancy University Hospital (France).",

    //guide
    guide_video:"A video presentation of this application is available ",
    guide_video_href:"here",
    guide_introTitle:"General presentation",
    guide_intro0:"The application is articulated around three components: the table, the tree and the clinical history. " +
    "The family can be loaded from an existing file or created and modified with the table and the graphic interface. " +
    "Data is saved in local cache and is deleted when the browser tab is closed. " + "\n" +
    "Furthermore, no data is sent to the server which guarantees data confidentiality. ",
    guide_intro2:"A first navigation bar (Figure 1) allows you to load an existing family (by selecting a file or dragging it, 1)," + 
    " to save the current family locally (2) or to reset the family (3)",
    guide_fig1:"Figure 1: General function of the application",
    guide_intro3:"There are also two optional modes of use to restrict pathologies (7):",
    guide_introOnco:"the 'onco' mode is intended for oncogenetic consultations. It allows the list of pathologies to be pre-filled with frequent cancers.",
    guide_introHPO:"The 'HPO' mode limits the list of conditions to symptoms and diseases in the HPO and ORPHAdata databases.",
    guide_intro4:"The table (8) works like a spreadsheet: type straight into a cell (Enter, Tab, arrow keys), copy and paste cells with Excel, "+
    "undo (Ctrl+Z) and redo (Ctrl+Y). A click on a 'Gender' or 'Option' cell opens its list; a click on a disease cell opens the list of cancers or HPO terms." + "\n" +
    "To move a row, drag it by the handle (⋮⋮) to the left of its number: this can be useful when "+
    "the generated pedigree has crossed branches. To delete a row, click the cross (×) that appears when the pointer is over its number. " +
    "The index case and his or her ancestors cannot be deleted; for a person with children, the list of people deleted with them is shown before confirmation.",
    guide_famTitle:"Creating a family",
    guide_famTitle1:"Loading a file",
    guide_fam0:"A family already created can be loaded using the dedicated button (1). " +
    "Many files are supported: files created by the application (.json), CanRisk and Boadicea files (v2 and v4) as well as .ped files. "+
    "GEDCOM files are partially supported (import of the family structure with the names of the members)",
    guide_famTitle2:"Creating a new family",
    guide_fam1:"The basic structure of a family is composed of three members: the index case and its parents. " +
    "It is possible to create a more elaborate family in a few clicks by clicking on the 'New Family' drop-down menu (4):",
    guide_fam2:"either from a standard structure (9)",
    guide_fam3:"the index case and its parents",
    guide_fam4:"the index case, his parents and grandparents",
    guide_fam5:"the index case, his parents, grandparents and great-grandparents",
    guide_fam6:"or from a personalised structure (10) with the appropriate number of members (brothers, sisters, uncles and aunts of each branch). "+
    "The family is created by clicking on the 'Create a new tree' button (11). ",
    guide_fam7:"Note: it is also possible, at any time, to select an individual on the "+
    "table and add members to it via this menu by clicking on the 'Add to individual' button (12).",
    guide_famFig2:"Figure 2: Table drop-down menu",
    guide_modTitle:"Modification of a family at table level",
    guide_modTitle1:"Adding an individual",
    guide_mod0: "Once an individual is selected, it is possible to click on the buttons to add a relative (6): brother, sister, son, daughter, parents, new spouse, miscarriage.",
    guide_modTitle2:"Personalisation of an individual",
    guide_mod1: "Several parameters can be filled in for each individual: gender, death, age, year of birth, disease with age of onset etc. "+ 
    "The year of a disease or of death can be filled in the 'Age' columns of diseases or death if the date of birth is also filled in. "+
    "The corresponding age will be automatically calculated." + "\n" +
    "A 'comment' field also exists and its content is added to the generated text.",
    guide_mod2:"An additional menu exists to fill in other information and in particular the data needed to calculate the CanRisk. " +
    "It is opened by clicking on 'Add information to an individual' (5). By default, the index case is selected",
    guide_intTitle: "Getting to grips with the graphic interface of the family tree",
    guide_int0:"The pedigree follows the table: each change of the table redraws the pedigree, and each change made on the pedigree updates the table. " +
    "It is possible to undo or redo the last action, to reset the tree, to put the tree in full screen, and also to centre the tree (14)",
    guide_int1:"Once the tree is started, a click on an individual opens his/her menu (figure 3): add a partner, a brother, a sister, a son, a daughter, a twin, a pregnancy (ongoing, miscarriage, stillbirth, termination), link to an existing partner or delete the individual. " +
    "His/her record opens at the same time on the right of the tree (a double-click opens it alone): name, date of birth, age, sex, status, diseases and ages at diagnosis, adoption, comment. Each change is saved at once, and can be undone. " +
    "An individual is moved by dragging him/her; Ctrl+click selects several, who move together. The \"Rearrange\" button (grid icon, above the tree) puts everyone back in place.",
    guide_int2:"The colours of the pathologies are configurable thanks to the button on the right (15). "+ 
    "A specific button allows to transform the colours into patterns",
    guide_intFig3:"Figure 3: the menu of an individual",
    guide_intDx:"To add a disease to an individual, type it in the field \"Add a disease…\" of his/her record, below the sex and the status (or click the \"+\" icon of the title bar of his/her menu, which puts the cursor there), with the age at diagnosis if known, then press Enter. " +
    "The suggestions offer the cancers of the list, the diseases already in the family, the NeuroDev diagnoses, and the HPO signs and Orphanet diseases from the first letters typed; any other text is accepted as it is (\"Alzheimer's disease\"). " +
    "The disease is added to the legend with its colour, to the table and to the text, and is undone in one step. An HPO sign or an Orphanet disease is also recorded in the individual's phenotype, as the \"HPO phenotype\" window does. " +
    "The same disease with another age is a second diagnosis (\"56, 62\"). The cross on the right of a disease removes it. A disease added this way leaves the legend when no one has it any more (after \"Undo\" for example) and comes back with its colour.",
    guide_int3:"There are four additional buttons above the GUI:",
    guide_int4:"cancel the last action",
    guide_int5:"redo the last cancelled action",
    guide_int6:"reset the tree",
    guide_int7:"'centre the tree', to centre the tree and scale it to the frame (useful before exporting)",
    guide_int8:"fullscreen",
    guide_expTitle:"Export of different files",
    guide_exp0:"Many files are exportable, either at the table level or at the graphical interface level. "+
    "The table and the pedigree are kept in step automatically: both exports are of the same family. "+
    "If the table cannot be drawn (a row being filled in, for instance), the previous pedigree is kept and the reason is shown above it.",
    guide_exp1:"It is possible to export the table in :",
    guide_exp2:"And also via the drop-down menu",
    guide_exp3:"simple spreadsheet (.tsv)",
    guide_exp4:"GEDCOM (partial export with structure and names)",
    guide_exp5:"It is possible to export the graphical interface in :",
    guide_exp6:"picture (.jpeg)",
    guide_exp7:"vector image (.svg)",
    guide_exp8:"Print (.pdf)",
    guide_texTitle:"Text generation",
    guide_tex0:"The text is generated from the table (not the graphical pedigree) using the 'generate text' button. "+
    "The text can then be edited, selected and copied.",

    // addInfo
    addInfo: "Add informations to individual",
    id: "Identifier",
    save:"Save",
    probandSwith_dialog:"Do you want to use this individual as proband?",
    probandSwith_title:"Proband modification",
    probandSwith_cancel:"cancel",

    canRiskInfo: "CanRisk Info. ",
    civil_last_txt: "Last name",
    civil_first_txt: "First name",
    civil_check_txt: "Last and first names separated automatically: please check.",
    civil_confirm_txt: "This is correct",
    ed_tree_name: "Name shown on the pedigree",
    dbirth_txt: "Date of birth",
    sex_txt:"Sex",
    man_txt:"Man",
    woman_txt:"Woman",
    comment_txt: "Comment",
    anapath:"Anatomopathology",
    tests:"Genetic tests",
    menarche_txt:"Menarche",
    parity_txt: "Parity",
    first_birth_txt: " Age at first birth",
    oc_use_label_txt: "Contraception",
    mht_use_txt: "hormone replacement therapy",
    bmi_txt:"BMI",
    alcohol_txt:"Alcohol",
    menopause_txt:"Menopause",
    mdensity_txt: "BI-RADS score",
    hgt_txt:"Height (cm)",
    wgt_txt:"Weight (kg)",
    tl_txt:"Tubal ligation",
    endo_txt:"Endometriosis",
    ovary2_txt:"Ovariectomy",
    mast2_txt:"Mastectomy",
    er_bc_pathology_txt:"œstrogène receptors",
    pr_bc_pathology_txt:"progesterone receptors",
    ck14_bc_pathology_txt:"Cytokeratine 14",
    ck56_bc_pathology_txt:"Cytokeratine 5/6",
    select_all_gene_tests_txt:"Set for all genes",
    test_type:"Test type",
    result: "Resultat",
    reset_txt:"Reset",

    // Alcohol
    alcohol_cons: "On average how many drinks do you have and how often?",
    wine_txt: "Wine glass",
    pint_txt:"Pint",
    beer_txt:"Beer bottle",
    shots_txt:"Spirits, liqueur",

    //oc_use
    oc_use_txt:"Did you take contraction pilld ?",
    oc_use_yes_txt: "How many time ?",
    OC_yrs_radio1_txt: " less than a year",
    OC_yrs_radio2_txt: " 1-4 years",
    OC_yrs_radio7_txt: " 5-9 years",
    OC_yrs_radio12_txt: " 10-14 years",
    OC_yrs_radio15_txt: " 15 years or more",
    oc_use_5_txt: "Have you taken the pill in the last two years?",

    //mdensity
    mdensity: {
        a: "almost entirely fat",
        b: "scattered fibroglandular densities",
        c: "heterogeneously dense",
        d: "extremely dense"
    },

    // mht_use
    mht_use_q_txt:"For about how many years in total have you used HRT? Please write 0 if you used HRT for less than a year in total.",
    mht_use_yes:"Yes",
    mht_use_no:"No",
    years: "Years",
    age_unit: "y",            // after the age under a symbol: "40 y"
    mht_use_5_txt: "Have you taken HRT in the last 5 years ? ",
    mht_use_type_txt: "What kind of HRT ?",
    mht_use_5_missing:"Please answer this question: it sets the code given to CanRisk.",
    mht_use_F:"former (over 5 years ago)", mht_use_E:"current, oestrogen only", mht_use_C:"current, combined or other", mht_use_check:"(please check)",
    mht_use_radio1_txt:" Known oestrogen-only HRT",
    mht_use_radio2_txt:" Known combined HRT",
    mht_use_radio3_txt:" Another type of HRT",
    mht_use_radio4_txt:" Unknown type of HRT",

    //io.js
    pedigree:"pedigree",

    //main.js
    index:"Index",
    brother:"Brother",
    sister:"Sister",
    sibling:"Sibling",
    child:"Child",
    halfBrotherPat:"Half-brother pat",
    halfSisterPat:"Half-sister pat",
    halfSiblingPat:"Half-sibling pat",
    halfBrotherMat:"Half-brother mat",
    halfSisterMat:"Half-sister mat",
    halfSiblingMat:"Half-sibling mat",
    parentSiblingPat:"Uncle/aunt pat",
    parentSiblingMat:"Uncle/aunt mat",
    nephew:"Nephew",
    niece:"Niece",
    nephewNiece:"Nephew/niece",
    grandson:"Grandson",
    granddaughter:"Granddaughter",
    grandchild:"Grandchild",
    cousinM:"Cousin",
    cousinF:"Cousin",
    cousinU:"Cousin",
    ft_partner:"Partner",
    ft_partnerOf:"Partner of {name}",
    ft_otherPartnerP:"Father's other partner",
    ft_otherPartnerM:"Mother's other partner",
    ft_deceased:"deceased",
    ft_age:"{n} y",
    ft_born:"born {date}",
    ft_bornIn:"born in {year}",
    ft_inYear:"in {year}",
    ft_sexM:"male",
    ft_sexF:"female",
    ft_sonOf:"Son of {name}",
    ft_daughterOf:"Daughter of {name}",
    ft_childOf:"Child of {name}",
    ft_otherPartnerOf:"Other partner of {name}",
    ft_fatherOf:"Father of {name}",
    ft_motherOf:"Mother of {name}",
    ft_brotherOf:"Brother of {name}",
    ft_sisterOf:"Sister of {name}",
    ft_siblingOf:"Sibling of {name}",
    ft_halfBrotherOf:"Half-brother of {name}",
    ft_halfSisterOf:"Half-sister of {name}",
    ft_halfSiblingOf:"Half-sibling of {name}",
    ggpaPat:"Paternal great-grandfather",
    ggmaPat:"Paternal great-grandmother",
    ggpaMat:"Maternal great-grandfather",
    ggmaMat:"Maternal great-grandmother",
    greatUnclePat:"Paternal great-uncle",
    greatAuntPat:"Paternal great-aunt",
    greatUncleAuntPat:"Paternal great-uncle/aunt",
    greatUncleMat:"Maternal great-uncle",
    greatAuntMat:"Maternal great-aunt",
    greatUncleAuntMat:"Maternal great-uncle/aunt",
    halfUnclePat:"Paternal half-uncle",
    halfAuntPat:"Paternal half-aunt",
    halfUncleAuntPat:"Paternal half-uncle/aunt",
    halfUncleMat:"Maternal half-uncle",
    halfAuntMat:"Maternal half-aunt",
    halfUncleAuntMat:"Maternal half-uncle/aunt",
    ft_mztwin:"identical twin",
    ft_dztwin:"fraternal twin",
    ft_adopted:"adopted",
    father:"Father",
    mother:"Mother",
    unclePat:"Uncle pat",
    uncleMat:"Uncle mat",
    auntPat:"Aunt Pat",
    auntMat:"Aunt mat",
    gpp:"GrandFather pat",
    gmp:"GrandMother pat",
    gpm:"GrandFather mat",
    gmm:"GrandMother mat",
    noIndSelected:"No individual selected",
    son:"Son",
    daughter:"Daughter",

    //table.js
    pathoTitle:"Configuration of pathologies",
    reset_dialogs:'Confirm reset',
    yes:"Yes",
    no:"No",
    addDisease:"Add a disease",
    diseases:"Disease",
    color:"Colour",

    //updatePartnersAndChildren_dialog
    updatePartnersAndChildren_title:'Update of children and partners',
    updatePartnersAndChildren_dialog:'Would you like to update children and partners?',
    removePartnersAndChildren_title:'Update of children and partners',
    sexChange_dialog:"The sex of {name} has been changed. Partners and children concerned will be updated: {list}.\n\n'Cancel' restores the previous sex.",
    removeMany_dialog:"Delete these {n} people: {list}?{more}\n\n'Cancel' deletes nobody.",
    removeMany_more:"\nAlso deleted: {list}.",
    removeBranch_dialog:"{name} has children. Also deleted: {list}.\n\n'Cancel' deletes nobody.",
    removeIndexLine_alert:"{name} cannot be deleted: the index case and his/her ancestors (parents, grandparents…) are needed to draw the pedigree.\n\nYou can leave this row without information.",

    //toolbar.js
    confirmReset:"Resetting will result in loss of data.",
    continue:"Continue",
    cancel:"Cancel",
    save_btn:"Save",

    //widgets.js
    addMale:"Add man",
    addFemale:"Add woman",
    addUnknown:"Add unknown",
    addDZTwin:"Add dizygotic twins",
    addMZTwin:"Add monozygotic twins",
    addChild:"Add child",
    addSiblings:"Add sibling",
    addSpouse:"Add spouse",
    addParents:"Add parents",
    // add_miscarriage:"Add miscarriage",
    delete:"Delete",
    removeDisease:"Remove the disease",
    parameters:"Settings",
    addConsang:"extend to create a consanguineous spouse",
    // node-menu.js (floating menu of a person)
    nm_edit:"Edit details…",
    nm_add:"Add a relative",
    nm_parents:"Add parents",
    nm_partner:"Add a partner",
    nm_brother:"Brother",
    nm_sister:"Sister",
    nm_son:"Son",
    nm_daughter:"Daughter",
    nm_twin:"Add a twin",
    nm_twin_dz_m:"DZ twin brother",
    nm_twin_dz_f:"DZ twin sister",
    nm_twin_mz_m:"MZ twin brother",
    nm_twin_mz_f:"MZ twin sister",
    nm_fetus:"Add a pregnancy",
    nm_end:"End of the pregnancy",
    nm_end_boy:"Born (boy)",
    nm_end_girl:"Born (girl)",
    nm_fetus_ongoing:"Ongoing",
    nm_fetus_fcs:"Miscarriage",
    nm_fetus_mfiu:"Stillbirth",
    nm_fetus_img:"Termination",
    nm_fetus_geu:"Ectopic",
    nm_weeks:"Term (weeks), optional",
    nm_fetus_add:"Add",
    nm_link:"Link to an existing partner",
    nm_link_hint:"Click the partner on the drawing (Esc to cancel)",
    nm_link_bad:"Choose a person of the other sex, neither an ancestor nor a descendant (Esc to cancel)",
    // merging two people (js/node-menu.js, js/family.js: family.merge)
    nm_merge:"Merge with…",
    nm_merge_hint:"Click the person to merge with {name} (Esc to cancel)",
    merge_title:"Merge two people",
    merge_intro:"One person entered twice: the details are put together in one person. Undo (Ctrl+Z) undoes the merge.",
    merge_keep:"Kept",
    merge_remove:"Merged",
    merge_index:"The index case is always the person kept.",
    merge_conflicts:"Different details: which one to keep?",
    merge_children:"Their children go to the person kept:",
    merge_confirm:"Merge",
    merge_err_same:"Choose another person.",
    merge_err_sex:"A man and a woman cannot be merged (Esc to cancel)",
    merge_err_lineage:"One is an ancestor of the other: choose another person (Esc to cancel)",
    merge_err_couple:"These two people have a child together: choose another person (Esc to cancel)",
    merge_err_parents:"Each has parents, not the same: merge the parents first (Esc to cancel)",
    merge_age:"Age", merge_yob:"Year of birth", merge_status:"Deceased", merge_dx:"age at diagnosis",
    nm_delete:"Delete this person",
    nm_delete_locked:"The index case and his/her ancestors cannot be deleted",
    nm_close:"Close",
    ed_identity:"Identity", ed_age_death:"Age or year of death", ed_dbirth_hint:"dd/mm/yyyy",
    ed_death_needs_yob:"Year of death: give the year or date of birth too, the age at death is worked out from it.",
    ed_sex_parent:"This person has children: the sex must be male or female.",
    ed_death_year_bad:"The year of death does not agree with the year of birth.",
    // a file that cannot be loaded (js/main_front.js)
    file_unreadable:"The file {file} could not be read. The family shown has not been changed.",
    // CanRisk: year of birth of deceased members (js/canrisk_file.js)
    canrisk_yob_title:"CanRisk: missing years of birth",
    canrisk_yob_text:"CanRisk refuses a file where a person with a cancer has no year of birth, even deceased, and asks for an estimate. These years are estimated from the family (28 years per generation): please check them. They are written in the CanRisk file only, not in the pedigree.",
    canrisk_yob_death:"died at {age}",
    canrisk_yob_ok:"Export with these years",
    canrisk_yob_bad:"Year of birth missing, or not consistent with the age at death:",
    ed_sex:"Sex",
    ed_status:"Status",
    ed_pregnancy:"Pregnancy and adoption",
    neurodevTab:"NeuroDev",
    // consultand and carriers (Bennett): js/nodes.js, js/pedigree.js
    ed_marks:"Consultand and carrier",
    // gender identity, ART role, copy number (as in GenoTree): js/nodes.js, js/pedigree.js
    ed_copy_number:"Copy number", ed_gender_identity:"Gender identity", ed_donor_type:"ART / donor role",
    ed_none:"—", ed_het:"Heterozygous (Het)", ed_hom:"Homozygous (Hom)", ed_compound_het:"Compound heterozygous (CH)",
    ed_TM:"Trans male (TM)", ed_TF:"Trans female (TF)", ed_NB:"Non-binary (NB)", ed_GNC:"Gender non-conforming (GNC)",
    ed_egg:"Egg donor (E)", ed_sperm:"Sperm donor (S)", ed_embryo:"Embryo donor (Em)", ed_surrogate:"Surrogate / gestational carrier (GC)",
    ed_consultand:"Consultand",
    ed_carrier:"Carrier",
    ed_obligate:"Obligate carrier",
    ed_couples:"Couple",
    ed_twins:"Twins",
    ed_twin_none:"No",
    ed_twin_mztwin:"Monozygotic",
    ed_twin_dztwin:"Dizygotic",
    ed_twin_no_sex:"Monozygotic twins have the same sex.",
    ed_twin_no_yob:"Their years of birth differ: correct them first.",
    ed_twin_no_full:"Too many twins in the family.",
    ed_divorced:"Divorced / separated",
    ed_consanguineous:"Consanguineous",
    ed_consang_auto:"Related in the tree: drawn consanguineous",
    ed_gene_tests:"Genetic tests",
    ed_gene_new:"Gene (e.g. FMR1)…",
    ed_gene_add:"Add the gene",
    ed_gene_panel:"Negative panel (breast / ovary)",
    ed_gene_type:"Test",
    ed_gene_type_unknown:"Test ?",
    ed_gene_type_S:"Targeted (S)",
    ed_gene_type_T:"Whole gene (T)",
    ed_gene_result:"Result",
    ed_gene_result_unknown:"Result ?",
    ed_gene_result_P:"Positive",
    ed_gene_result_N:"Negative",
    ed_measures:"Measurements",
    ed_hgt:"Height (cm)",
    ed_wgt:"Weight (kg)",
    ed_hc:"Head (cm)",
    ed_measured_on:"Measured on",
    ed_ds:"SD",
    ed_bmi:"BMI",
    ed_ds_approx:"Approximate SD: enter the full date of birth",
    ed_ds_sex:"SD: the sex is needed",
    ed_ds_age:"SD: the date of birth is needed",
    ed_other:"Other details",
    ed_diseases:"Diseases (age at diagnosis)",
    ed_dx_new:"Add a disease…",
    ed_dx_hint:"A cancer of the list, an HPO sign, an Orphanet disease or free text; Enter to add",
    ed_dx_age:"Age",
    ed_dx_add:"Add the disease",
    ed_dx_remove:"Remove",
    ed_dx_age_bad:"The age at diagnosis is a number from 0 to 110, or a year.",
    ed_dx_needs_yob:"Year of diagnosis: give the year or date of birth too, the age is worked out from it.",
    nm_disease:"Add a disease",
    name:"Name",
    age:"Age",
    yob:"Year of birth",
    man:"Man",
    woman:"Woman",
    unknown:"Unknown",
    alive:"alive",
    dead:"deceased",
    diagnosticAge:"Age at diagnosis",

    //user-interface.html
    ui_introduction_txt: "The aim of this page is to provide a simplified interface to prepare for a consultation by" 
    + ' the collection of your family and personal history (family tree) in relation to oncological pathologies.' 
    + " It is not a substitute for an oncogenetic consultation but can help you prepare for it."
    + " You can save the tree as images or the raw data in the last section of this page."
    + ' In each section you can fill in the ages or dates of birth and symmetrically the years or dates of diagnosis'
    + ' of the relevant diseases',
    ui_history: 'Your personal story',
    ui_name:'Last name First name',
    ui_dbirth:'Date of birth',
    ui_man:'Man',
    ui_woman:'Woman',
    ui_comment:'Comment :',
    ui_cancer:'Have you ever had cancer?',
    ui_cancer_type:'Fill type and diagnostic year or age',
    ui_breast_cancer:' Breast cancer',
    ui_breast_cancer2:'Controlateral breast cancer',
    ui_ov_cancer: " Ovarian cancer",
    ui_prostate_cancer: " Prostate cancer",
    ui_pan_cancer: " Pancreatic cancer",
    ui_colon_cancer: " Colon cancer",
    ui_cancer_poumon: "Lung cancer",
    ui_uterus_cancer: " Uterus cancer",
    ui_rein_cancer: " Kidney cancer",
    ui_foie_cancer: " Liver cancer",
    ui_melanome: " Melanoma",
    ui_cancer_orl: " Head cancer",
    ui_polypes: " Polyposis",
    ui_other_specify: "Other, please specify:",
    ui_other_example: "e.g. lymphoma",
    ui_other: " Other",
    ui_children: "Your children",
    ui_children_q: "Do you have children?",
    ui_children_cb:"How many children do you have?",
    ui_children_qd:"When were your children born?",
    ui_siblings: "Your siblings.",
    ui_siblings_q:"Do you have any brothers or sisters?",
    ui_siblings_cb: "How many brothers and sisters do you have?",
    ui_siblings_qd: "When were your brothers and sisters born?",
    ui_parents: "Your parents",
    ui_parents_q: "Your parents.",
    ui_patFam:"Your paternal family",
    ui_gpp:"Your paternal grandparents.",
    ui_sib:"Does your father have any brothers or sisters?",
    ui_sib_cb:"How many brothers and sisters does your father have?",
    ui_sib_cb_pm: "When were your father's brothers and sisters born?",
    ui_gpm:"Your maternal family",
    ui_gpm_q:"Your maternal grandparents.",
    ui_m_sib: "Does your mother have any brothers or sisters?",
    ui_m_sib_cb: "How many brothers and sisters does your mother have?",
    ui_m_sib_cb_qd:"When were your mother's brothers and sisters born?",
    ui_click:"The tree is drawn as you answer. Once the questionnaire is complete, download the file and send it to your doctor.",
    ui_show_pedigree:"See the tree",
    ui_dl: "Download the file to send to your doctor",
    ui_dl_png: "Download the pedigree (image)",
    ui_comment_title:"Comment",
    ui_comment_q:"Any other information useful to your doctor:",
    ui_confirm_remove:"The last cards, already filled in, will be removed. Continue?",
    ui_another_cancer:"Have you had another cancer?",
    ui_f_name:"Name", ui_f_sex:"Sex", ui_f_deceased:"Deceased", ui_f_age:"Age", ui_f_age_death:"Age at death",
    ui_f_yob:"Year of birth", ui_f_loc:"Cancer site", ui_f_loc2:"Site of the other cancer",
    ui_f_dx:"Age or year of diagnosis", ui_f_comment:"Comment",
    ui_q_cancer_children_M:"Has this child had cancer?", ui_q_cancer_children_F:"Has this child had cancer?", ui_q_cancer_children_U:"Has this child had cancer?",
    ui_q_cancer_siblings_M:"Has this brother had cancer?", ui_q_cancer_siblings_F:"Has this sister had cancer?", ui_q_cancer_siblings_U:"Has this brother or sister had cancer?",
    ui_q_cancer_parents_M:"Has your father had cancer?", ui_q_cancer_parents_F:"Has your mother had cancer?",
    ui_q_cancer_gpp_M:"Has your paternal grandfather had cancer?", ui_q_cancer_gpp_F:"Has your paternal grandmother had cancer?",
    ui_q_cancer_gpm_M:"Has your maternal grandfather had cancer?", ui_q_cancer_gpm_F:"Has your maternal grandmother had cancer?",
    ui_q_cancer_fatherSiblings_M:"Has this uncle had cancer?", ui_q_cancer_fatherSiblings_F:"Has this aunt had cancer?", ui_q_cancer_fatherSiblings_U:"Has this uncle or aunt had cancer?",
    ui_q_cancer_motherSiblings_M:"Has this uncle had cancer?", ui_q_cancer_motherSiblings_F:"Has this aunt had cancer?", ui_q_cancer_motherSiblings_U:"Has this uncle or aunt had cancer?",
    ui_q_another_M:"Has he had another cancer?", ui_q_another_F:"Has she had another cancer?", ui_q_another_U:"Has he or she had another cancer?",
    ui_v_year:"The year must be between 1900 and %Y.",
    ui_v_age:"The age must be between 0 and 120.",
    ui_v_number:"Please enter a number (age or year).",
    ui_v_dbirth:"Invalid date: dd/mm/yyyy, year between 1900 and %Y.",
    ui_v_ddn:"Year (1978) or full, existing date, day first (31/07/1978).",
    ui_v_dx_birth:"The diagnosis cannot be before birth.",
    ui_v_dx_future:"The diagnosis cannot be in the future.",
    ui_v_dx_age:"The age at diagnosis is above the person's age.",
    ui_v_child:"A child is normally born at least 12 years after you.",
    ui_v_parent:"A parent is normally born at least 12 years before you.",
    ui_v_grandparent:"A grandparent is normally born at least 12 years before your parent.",
    ui_finalisation:"Your family tree",
    ui_name_father:"Father", ui_name_mother:"Mother",
    ui_cancer_list:"Cancer site",
    ui_rel_children:"Child", ui_rel_children_M:"Son", ui_rel_children_F:"Daughter",
    ui_rel_siblings:"Sibling", ui_rel_siblings_M:"Brother", ui_rel_siblings_F:"Sister",
    ui_rel_fatherSiblings:"Paternal uncle/aunt", ui_rel_fatherSiblings_M:"Paternal uncle", ui_rel_fatherSiblings_F:"Paternal aunt",
    ui_rel_motherSiblings:"Maternal uncle/aunt", ui_rel_motherSiblings_M:"Maternal uncle", ui_rel_motherSiblings_F:"Maternal aunt",
    alert_pedigree:"The pedigree cannot be drawn from the current table. The previous drawing is kept.\n\nDetail:",
    alert_pregnancy_parent:"{name} is marked as 'pregnancy' in the Option column but has children in the table.\n\n'pregnancy' stands for an ongoing pregnancy (unborn child): remove this option for {name}.\n\nThe previous drawing is kept.",
    alert_missing_parent:"The row of {name} gives a {parent} (Id. {id}) who is not in the table.\n\nAdd this person or correct the Father / Mother columns of {name}.\n\nThe previous drawing is kept.",
    alert_no_children_parent:"{name} is marked as 'no children' in the Option column but has children in the table.\n\n'no children' is not a person: it is the barred line showing that a couple has no children. Remove this option, or delete the row of {name}.\n\nThe previous drawing is kept.",
    alert_no_children_parents:"{name} ('no children') must have a father and a mother: the couple with no children.\n\nFill in the Father / Mother columns of {name}.\n\nThe previous drawing is kept.",
    alert_father:"father", alert_mother:"mother",
    index_first_row:"The index case must be in the first row.",
    alert_no_index:"The row of the index case (the person consulting) is no longer in the table: the pedigree cannot be drawn.\n\nLoad the family again from a saved file, or recreate the index case row (as the first row).\n\nThe previous drawing is kept.",
};

var title = {
    barHome:"Home: the other tools",
    barGuide:"Guide",
    barLanguage:"Change the language",
    a4_toggle:"Compact drawing, spaced to fill an A4 page in landscape",
    a4_legend:"Prints under the pedigree the names and diseases of the people with a disease or a comment only, and the comments hidden from the drawing (Comments button)",
    comments_toggle:"Show or hide the comments under the symbols of the pedigree",
    a4_options:"Print options",
    a4_info:"Size of the text once the pedigree is printed on an A4 page in landscape (7 pt: the usual size of figures)",
    loadFile:"Accepted files: GeneTree (JSON), Boadicea, CanRisk, PedigreeJS (JSON), GEDCOM",
    submitLoad:"Accepted files : GeneTree (JSON), Boadicea, CanRisk, PedigreeJS (JSON), GEDCOM",
    loadFormPedigreeText:"Load from Family Tree",
    reload:"Loading from local backup",
    reset:"Reset",
    add_parents:"Add parents",
    add_brother:"Add a brother",
    add_sister:"Add a sister",
    add_son:"Add a son",
    add_daughter:"Add a daughter",
    add_spouse:"Adding a new spouse with a child",
    add_spouse_nochild:"Add a spouse with no children (Bennett: a barred line under the couple)",
    add_miscarriage:"Add a miscarriage",
    reset_dialog:"Confirmation of disease reset",
    clearFam:"Clear the fields",
    sibU:"Siblings whose sex is not given",
    addInfo:"Edit the selected person (details, CanRisk, tests)",
    addRelativeLabel:"Adds the person to the selected row of the table",
    diseaseModeLabel:"Onco: diseases and ages at diagnosis for CanRisk; HPO: phenotype terms",
    NewFam:"Start from a standard structure or build a family from numbers",
    childU:"Children whose sex is not given",
    freeTextAnalyse:"Reads the text on this computer (nothing is sent) and shows what will be added",
    freeTextDictate:"Dictate the family history: the voice is transcribed on this computer, nothing is sent",
    freeTextDictateEngine:"Auto: Chrome's on-device recognition if it is installed, otherwise Whisper (downloaded once from GeneTree). Whisper: always Whisper, often more accurate.",
    undo:"Undo",
    redo:"Redo",
    exportJson:"Raw data",
    exportBOADICEA:"BOADICEA v4.0 format",
    exportText:"Other formats",
    export_file:"Download the table",
    savePed:"Plink File",
    exportPedigreejs:"Pedigreejs compatible file",
    BoadiceaLink:"Link to BOADICEA v4.0",
    loadStory:'Updating text',
    pattern:"Patterns",
    colours:"Colours",
    help: "Pathologies are represented on the graph by colours or patterns. The colours can be filled in with a HEX code or in English. The possible patterns are: ",
    // first_birth_title: "âge lors de la naissance du premier-né",

    //toolbar.js
    center:"Center the pedigree",
    rearrange:"Rearrange: put the people moved back in their places",
    fullScreen:"Full screen"
};

var placeholder = {
    freeText:"E.g.: She has 2 sisters, one of whom died of breast cancer at 45. Her mother had ovarian cancer at 52 and died at 60. Her father has a paternal half-brother.",
    menarche: "(age)",
    menopause:"(age)"
}

var boadicea = {
    proband:"The age of the index case is not provided.",
    disease:"All family members with a cancer used by CanRisk (breast, ovary, prostate, pancreas) must have a valid age:",
    age_missing:"{name}: age or year of birth missing or invalid",
    age_yob:"{name}: the age ({age}) and the year of birth ({yob}) do not agree",
    diag_age:"{name}: age at diagnosis of {cancer} ({diag}) invalid or above the age ({age})",
    title_boadicea:"BOADICEA file not compliant:",
    title_canrisk:"CanRisk file not compliant:",
    test1:"",
    test2:"test is filled in but the result is not defined.",
    result1:"The result of the ",
    result2:"test is filled in but the type of test is not defined ('S' for mutation search or 'T' for direct gene test)."
}

function dicoD () {
    return {
        "breast_cancer":"breast cancer",
        "breast_cancer2" :"bilateral breast cancer",
        "ovarian_cancer":"ovarian cancer",
        "pancreatic_cancer":"pancreatic cancer",
        "prostate_cancer":"prostate cancer",
        "colon_cancer":"colon cancer",
        "lung_cancer":"lung cancer",
        "stomach_cancer":"stomach cancer",
        "uterus_cancer":"uterine cancer",
        "uterine_cancer":"uterine cancer",
        "kidney_cancer":"kidney cancer",
        "liver_cancer":"liver cancer",
        "head_cancer":"head and neck cancer",
        "head_neck_cancer":"head and neck cancer",
        "melanoma":"melanoma",
        "polypes":"polyps"
    };
}

//Defaut datasets
var myData = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Father","IndivID": "2","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mother","IndivID": "3","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""}
],
    myDataSafe = JSON.stringify(myData);

var myDataExtended1 = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Father","IndivID": "2","FathID": "4","MothID": "5","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mother","IndivID": "3","FathID": "6","MothID": "7","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandFather pat","IndivID": "4","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandMother pat","IndivID": "5","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandFather mat","IndivID": "6","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandMother mat","IndivID": "7","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""}
],
    myDataExtended1Safe = JSON.stringify(myDataExtended1);

var myDataExtended2 = [
    {"FamID": "1","Name": "Index","IndivID": "1","FathID": "2","MothID": "3","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":"","proband": true},
    {"FamID": "1","Name": "Père","IndivID": "2","FathID": "4","MothID": "5","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "Mère","IndivID": "3","FathID": "6","MothID": "7","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandFather pat","IndivID": "4","FathID": "8","MothID": "9","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandMother pat","IndivID": "5","FathID": "10","MothID": "11","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandFather mat","IndivID": "6","FathID": "12","MothID": "13","Sex": "M","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
    {"FamID": "1","Name": "GrandMother mat","IndivID": "7","FathID": "14","MothID": "15","Sex": "F","Affected":"1","Deceased":"0","Age":"","Yob":"","Option":"","Disease1":"","Age1":"","Disease2":"","Age2":"","Disease3":"","Age3":""},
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
    {'type': 'breast_cancer', 'colour': '#FFC0CB'},
    {'type': 'breast_cancer2', 'colour': '#F00C93'},
    {'type': 'ovarian_cancer', 'colour': '#008080'},
    {'type': 'pancreatic_cancer', 'colour': '#800080'},
    {'type': 'prostate_cancer', 'colour': '#8DB8D5'},
    {'type': 'colon_cancer', 'colour': '#3E5FB5'},
    {'type': 'lung_cancer', 'colour': '#808080'},
    {'type': 'stomach_cancer', 'colour': '#C9D6FF'},
    {'type': 'uterus_cancer', 'colour': '#FFE5B4'},
    {'type': 'kidney_cancer', 'colour': '#FFA500'},
    {'type': 'liver_cancer', 'colour': '#01D758'},
    {'type': 'head_cancer', 'colour': '#808080'},
    {'type': 'melanoma', 'colour': '#808080'},
    {'type': 'polypes', 'colour': 'crosshatch'}
];

var dataset = [
    {"famid":"1","display_name":"Index","name":"1","father":"2","mother":"3","sex":"F", "proband":true},
    {"famid":"1","display_name":"Father","name":"2","sex":"M","top_level":"true"},
    {"famid":"1","display_name":"Mother","name":"3","sex":"F","top_level":"true"}
];

var switches_fr = ["Adopted (in)", "Adopted (out)", "Miscarriage", "Stillbirth", "Termination", "Ectopic"];

var optionList = function(){
    return ['miscarriage', 'termination', 'stillbirth', 'ectopic', 'pregnancy','mztwin', 'dztwin', 'Adopted', 'no children'];
}

var cols_header = ['Name', 'Id.', 'Father', 'Mother', 'Gender', 'Deceased', 'Age', 'Yob', 'Option', 'Disease1', 'Age1', 'Disease2', 'Age2', 'Disease3', 'Age3','Comment.'];
var cols_headerOnco = [];
cols_headerOnco=cols_header.concat(cols_headerOnco);

var onco = function(){//to not be modified: boadicea/canRisk export
    return ['breast_cancer', 'breast_cancer2','ovarian_cancer','prostate_cancer','pancreatic_cancer'];
}
var diseases = onco()

var onco_full = function(){
    return [
        'breast_cancer', 'breast_cancer2','ovarian_cancer','prostate_cancer','pancreatic_cancer',
        'colon_cancer', 'lung_cancer', 'stomach_cancer', 'uterus_cancer', 'kidney_cancer', 'liver_cancer',
        'melanoma','head_cancer','polypes'
    ]
}
var diseases_full = onco_full();

var cancers_canrisk = {
    'breast_cancer': 'breast_cancer_diagnosis_age',
    'breast_cancer2': 'breast_cancer2_diagnosis_age',
    'ovarian_cancer': 'ovarian_cancer_diagnosis_age',
    'prostate_cancer': 'prostate_cancer_diagnosis_age',
    'pancreatic_cancer': 'pancreatic_cancer_diagnosis_age'
};

var patterns = function(){//all id selected by user
    return ['circles', 'diagonal', 'dots', 'horizontal', 'vertical', 'crosshatch', 'diagonal2'];
}  

//Story
//Create JSON dictionnary
var dico = {
    'pronom':{
        'M':'He',
        'F':'She',
        'U':'This person'
    },
    'pronom2':{
        'M':'His',
        'F':'Her',
        'U':'Their'
    },
    'pronom3':{
        'M':'he',
        'F':'she',
        'U':'this person'
    },
    'civil':{
        'M':'Mister',
        'F':'Miss',
        'U':'The person'
    },
    'naissance':{
        'M':'born',
        'F':'born',
        'U':'born'
    },
    'décés':{
        'M':'deceased',
        'F':'deceased',
        'U':'deceased'
    },
    'etre':{
        'vie':'is',
        'décés':'was'
    },
    'issu':{
        'M':'from',
        'F':'from',
        'U':'from'
    },
    'enfant':{
      'M':'a son',
      'F':'a daughter',
        'U':'a child'
    },
    'fratrie':{
      'M':'a brother',
      'F':'a sister',
        'U':'a sibling'
    },
    'presenter':{
      'vie':'have',
      'décés':'had'
    },
    'accord':{
        'M':'',
        'F':'e',
        'U':''
    }
  };
  
  //user-interface.html

var myDataGpp = [
    {"FamID": "1","Name": "Paternal grandfather","IndivID": "4","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0"},
    {"FamID": "1","Name": "Paternal grandmother","IndivID": "5","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0"},
]
var myDataGpm = [
    {"FamID": "1","Name": "Maternal grandfather","IndivID": "6","FathID": "0","MothID": "0","Sex": "M","Affected":"1","Deceased":"0"},
    {"FamID": "1","Name": "Maternal grandmother","IndivID": "7","FathID": "0","MothID": "0","Sex": "F","Affected":"1","Deceased":"0"}
]
}
