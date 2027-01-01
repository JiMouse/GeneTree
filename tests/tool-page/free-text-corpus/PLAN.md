# Plan de test : histoire familiale en texte libre (bêta)

`js/text-family.js`, section « Histoire familiale en texte libre » de `tool.html` et bouton *Texte libre β* de GenoTree.

## 1. Ce qui existait avant ce plan

- `../free_text.js` : 109 textes courts vérifiés sans navigateur, plus 10 tests dans l'outil. C'est une suite de **non-régression** : chaque test a été ajouté au moment où un courrier réel posait problème, et il doit rester vert.
- 5 fixtures tirées de courriers réels anonymisés : `courrier-oncogenetique(-interligne).txt`, `courrier-fratrie.txt`, `histoire-familiale-telegraphique.txt`, `histoire-parents-fratries.txt`.
- Il n'y avait **pas de plan** : pas de liste des styles de texte à couvrir, pas de mesure globale, et pas de règle pour décider quand sortir de la bêta.

## 2. Trois niveaux de test

| Niveau | Où | Rôle | Quand le lancer |
|---|---|---|---|
| **Corpus scoré** | ce dossier, `node run.js` | Mesurer la lecture sur des textes inventés réalistes et repérer quoi corriger ensuite | À chaque modification du parseur |
| **Non-régression** | `../free_text.js` | Garantir que ce qui marche continue de marcher (résultat exact) | Avant chaque PR |
| **Dans l'outil** | `../free_text.js` (partie navigateur) et la liste du §6 | Vérifier l'interface : aperçu, ajout, annulation, dessin, GenoTree | Avant chaque fusion |

Un texte du corpus qui passe à **OK** est recopié dans `free_text.js` (`same(...)` avec la sortie exacte) : il devient un test de non-régression.

## 3. Le corpus

Chaque cas comprend deux fichiers :
- `NN-nom.txt` : le texte, tel qu'on le collerait ;
- `NN-nom.expected.txt` : ce qu'un clinicien attend, une ligne par personne, au format de l'aperçu de l'outil.

Le format des attendus est décrit en tête de `run.js` : `+` pour un nouvel apparenté, `~` pour une personne modifiée, `a|b` quand les deux valeurs sont acceptées, `?` pour une ligne facultative, `! … [raison]` pour un passage que l'outil doit signaler, `= Personne: …` (sous la personne) pour les chirurgies, la tumeur et les polypes enregistrés. Le score compte les personnes trouvées, les détails justes, les personnes en trop et les passages signalés.

```bash
cd tests/tool-page/free-text-corpus
node run.js            # tout le corpus, écrit results.md
node run.js 19         # un texte : ce qui manque, ce qui est inexact, la sortie complète
node run.js --show 03  # la sortie brute, pour écrire un nouvel attendu
```

**Tous les textes sont inventés.** Ils reprennent les styles des courriers réels soumis jusqu'ici, sans aucun nom, date ni enchaînement de cas réel.

### Matrice de couverture

Styles d'écriture, d'après les demandes déjà faites :

| Style | Origine | Cas |
|---|---|---|
| Note abrégée sur une ligne (« K du pancréas chez son père à 50 ans, chez sa GMP… ») | demande de sept. 2026 | 01 |
| Abréviations : ATCD, K, ca, CCR, DCD, « 45a », RAS | pratique courante | 02 |
| Courrier rédigé collé depuis un PDF : identité, lignes coupées, césure « can-⏎cer » | courrier oncogénétique | 03, 19 |
| Télégraphique, une ligne par apparenté (GPP/GMP/GPM/GMM, « Fratrie de N : ») | histoire télégraphique | 04 |
| Fratrie comptée avec le cas index | courrier fratrie | 05 |
| Listes à puces (-, •, *) | — | 12 |
| Sans accents, en majuscules | copie depuis le DPI | 15 |
| Anglais | page anglaise | 14 |
| Courrier copié d'un PDF sans aucun retour à la ligne, titres accolés au mot d'avant | courriers oncogénétiques | 82 à 84, 86, 87, 89, 90 |

Phénomènes à lire :

| Phénomène | Cas |
|---|---|
| Âge au diagnostic et âge actuel / âge au décès | 01, 02, 03, 19 |
| Années (naissance, diagnostic, décès), âges recalculés | 04, 20 |
| Demi-fratries, autres unions, demi-oncle | 06 |
| Jumeaux MZ / DZ | 07 |
| Maladies non cancéreuses, chirurgies, commentaires | 04, 08 |
| Résultats génétiques (+ / −, « en cours ») | 09 |
| Négations, âge ou type inconnu, « vers » | 10 |
| Ambiguïtés à signaler, sans rien inventer (côté, lien) | 11, 18 |
| Syndrome de Lynch d'un seul côté | 13 |
| Descendance : enfants, petits-enfants, neveux | 16 |
| Grands-oncles, grandes-tantes, cousins | 01, 17 |
| Consanguinité, adoption, fausses couches | 18 |
| Histoire longue des deux côtés | 19 |

Couverts par les textes 66 à 75 : PDF à deux colonnes avec césures, dictée vocale sans ponctuation, tableau écrasé sur une ligne, mail d'interne abrégé, style littéraire, questionnaire rempli par le patient, ligatures, franglais, fiche obstétricale (FCS, MFIU, grossesse en cours, enfant du conjoint), extraction de DPI à champs.

Couverts par les textes 31 à 40 : unions du cas index, « Monsieur » en milieu de texte, fautes de frappe, grande famille (temps de réponse), maladies rares, années seules, anglais abrégé, tableau copié du DPI, incertitude. À ajouter ensuite : un texte de 50 apparentés ou plus, des fautes de frappe plus variées, des abréviations de DPI (« ATCDf », « Mme X G2P2 »), des familles recomposées côté parents, un cas index décédé (courrier pour un apparenté), des courriers en anglais rédigés.

## 4. Boucle d'itération

0. **Mesurer avant de corriger** : écrire 10 nouveaux textes et leurs attendus dans `nouveaux/` **sans les passer dans le parseur**, puis lancer `node run.js --nouveaux`. Le score obtenu (`nouveaux/mesure.md`) est la qualité réelle, sur des textes que le parseur n'a jamais vus. Il est noté au §8 avant toute correction. Les textes de `nouveaux/` ne sont pas exigés par `free_text.js`.
1. `node run.js` : noter le score global (bas de `results.md`).
2. Choisir un cas **FAIL** et le détailler avec `node run.js NN`.
3. Corriger `js/text-family.js`.
4. Relancer `node run.js`. Le score ne doit baisser sur aucun autre texte.
5. Lancer `node ../free_text.js <url>`, qui doit rester entièrement vert.
6. Déplacer dans le dossier du corpus les textes de `nouveaux/` qui passent à OK : `free_text.js` exige alors qu'ils restent justes. Ajouter un `same(texte, sortie)` pour chaque nouvelle règle.
7. Changer la date `UPDATED` de `text-family.js`, affichée à côté du label bêta.
8. Une PR par famille de règles, avec dans sa description le score avant et après.

### Ajouter un texte à partir d'un courrier réel

Un courrier réel ne va **jamais** dans le dépôt, qui est public. On en écrit une version inventée qui reproduit ce qui pose problème :
- remplacer tous les noms et prénoms, y compris les noms de naissance ;
- décaler les dates et les années de quelques années, et changer les jours et les mois ;
- modifier les âges de quelques années et changer certaines maladies pour une autre du même type ;
- garder la structure : ponctuation, abréviations, lignes coupées, parenthèses ;
- vérifier avant le commit : `git diff --cached | grep -i "<nom réel>"` ne doit rien renvoyer.

## 5. Critères de sortie de bêta

- Corpus : **au moins 95 % des détails** justes, **aucune personne en trop**, et tous les passages ambigus signalés.
- Au moins 30 textes dans le corpus, chaque ligne des deux matrices couverte au moins deux fois.
- `free_text.js` entièrement vert, y compris la partie navigateur.
- La liste du §6 faite à la main sur Chrome et Firefox, dans GeneTree et GenoTree.
- 10 courriers réels de consultation passés dans l'outil (en local) sans correction majeure du tableau.

## 6. Vérifications dans l'outil

| # | Action | Attendu |
|---|---|---|
| U1 | Coller un texte, *Analyser* | Aperçu affiché, tableau et arbre inchangés |
| U2 | *Ajouter à l'arbre* | Lignes ajoutées, arbre redessiné, texte du compte rendu mis à jour |
| U3 | Ctrl+Z après l'ajout | Tout l'ajout est annulé d'un coup |
| U4 | Modifier le texte après *Analyser* | L'aperçu disparaît |
| U5 | « Elle a une sœur. Sa mère a eu un cancer du sein à 48 ans. » ajouté deux fois | Deux sœurs ; la mère a un seul cancer du sein (D4). Aujourd'hui, elle en a deux |
| U6 | Texte sans rien de reconnu | Message d'aide avec un exemple |
| U7 | Page anglaise | Libellés en anglais et texte anglais lu |
| U8 | GenoTree sans cas index désigné | Message demandant de désigner le cas index |
| U9 | GenoTree, nom long (« Grand-tante mat2 ») | Nom abrégé, nom complet en commentaire |
| U10 | Onglet réseau ouvert pendant l'analyse | Aucune requête (le texte reste sur l'ordinateur) |
| U11 | Texte de 50 apparentés | Aperçu en moins d'une seconde |
| U12 | Famille déjà saisie, puis texte qui ajoute un oncle | L'oncle existant est réutilisé, pas créé en double |
| U13 | Cliquer sur un âge, une maladie, un nom ou un passage non ajouté de l'aperçu | Les mots d'où il vient sont sélectionnés dans le texte, visibles même dans un long courrier |

## 7. Décisions (prises le 12/12/2026)

Les attendus du corpus suivent ces règles.

- **D1. « Décédé d'un cancer du côlon à 52 ans », et aussi « décédé à 52 ans d'un cancer du côlon »** : 52 ans est à la fois l'âge au décès et l'âge au diagnostic, quel que soit l'ordre des mots. CanRisk dispose ainsi d'un âge au diagnostic.
- **D2. Grand-oncle ou grand-tante sans branche** (« une grand-tante maternelle ») : signalé dans « non ajoutés », jamais placé d'office du côté de la GMM ou du GPM.
- **D3. Consanguinité** (« parents cousins germains ») : signalée seulement, sans créer de boucle.
- **D4. Texte ajouté deux fois** : une personne nommée par son lien unique (mère, père, grands-parents, cas index) est **mise à jour** : ses champs sont complétés, et une maladie déjà présente avec le même âge n'est pas ajoutée une deuxième fois. Un apparenté que le texte compte (« une sœur », « 2 oncles paternels ») est **ajouté** : ajouter deux fois « Elle a une sœur » donne deux sœurs. Ce cas ne peut pas être écrit dans le corpus, qui part toujours de la famille par défaut : il se vérifie dans `free_text.js` (test « the same text applied twice ») et par U5.
- **D6. Antécédent incertain** (« aurait eu », « peut-être », « ? à confirmer ») : saisi comme un antécédent certain, sans mention de l'incertitude.
- **D7. Notation obstétricale** (« G2P2 ») : celle du cas index ; P (parité) donne le nombre d'enfants (G2P2 : 2 enfants).
- **D8. Fausse couche** : une ligne FCS dans l'arbre, comme le bouton « fausse couche » de l'outil (enfant de la personne concernée, nom « FCS », sexe inconnu, option FCS), et non un commentaire.
- **D9. Fourchette d'âges** (« vers 50-55 ans », « entre 50 et 55 ans ») : la borne basse (50 ans).
- **D10. Interruption médicale de grossesse (IMG)** : une ligne IMG dans l'arbre, comme D8 pour une fausse couche (enfant des parents concernés, option IMG de l'outil, sexe du fœtus quand il est dit).
- **D11. Mort fœtale in utero (MFIU)** : une ligne avec la nouvelle option MFIU de l'outil (GeneTree et GenoTree), dessinée selon Bennett : le symbole du sexe (losange si inconnu), barré, « SB » et le terme dessous ; le terme en commentaire. L'option a été ajoutée à l'outil avant de corriger la lecture du texte.
- **D12. Grossesse en cours** (« enceinte 14 SA », « 1 grossesse en cours à 18 SA ») : une ligne Grossesse, le terme en commentaire.
- **D13. Enfant du conjoint d'une union antérieure** (« Conjoint : … A eu une fille d'une première union ») : créé, enfant du conjoint et d'un autre conjoint ajouté au conjoint.
- **D14. Histoire racontée depuis une autre personne que le consultant** (« Histoire familiale de Mme X : Père…, Mère…, Enfants de Mme X : …, Mme Y… », puis « Père de Mme Y », « GPP de Mme Y ») : le cas index est la personne nommée en tête (Mme X). Le père de sa fille Y est son conjoint : lui, sa fratrie et ses parents sont signalés, jamais donnés au père ni aux grands-parents du cas index. Décidé le 14/12/2026.
- **D15. Analyse génétique sans résultat** (« analyse des gènes BRCA1 et BRCA2 en 2016 ») : en commentaire (« analyse BRCA1/BRCA2 (2016) »), aucun résultat saisi. Décidé le 14/12/2026.
- **D16. Plus de deux cancers du sein** (cas index : 38 ans à gauche, 53 ans à droite, 60 ans à gauche ; « cancer du sein à 64 et 71 ans, a priori du même côté ») : les deux premiers en cancer sein et cancer sein2, comme aujourd'hui quel que soit le côté ; le troisième en commentaire (« cancer sein (60 ans) »). Décidé le 14/12/2026.
- **D17. « Décédé à 68 ans, cancer de l'intestin »** (la maladie juste après l'âge au décès, sans âge à elle) : 68 ans au diagnostic, comme D1, pour un cancer ou un événement brutal (infarctus, AVC) ; pas pour « décédé à 79 ans, maladie d'Alzheimer ». « Cancer de l'intestin » est un cancer du côlon. Vaut aussi pour la forme abrégée « DCD 60a, K poumon » (texte 75, dont l'attendu a changé). Décidé le 14/12/2026.
- **D18. Cancer sans organe écrit, développé sur un adénome** (« adénocarcinome moyennement différencié … développé sur un adénome tubulovilleux ») : cancer du côlon ; « perte d'expression de MLH1 et PMS2 » (IHC des protéines MMR) en commentaire (« perte MLH1/PMS2 »). Décidé le 14/12/2026.
- **D19. Mort subite du nourrisson** : décédé(e), « mort subite du nourrisson » en commentaire, le sexe donné par le texte. Décidé le 14/12/2026.
- **D20. « La mère (le père) de sa cousine »** : la tante (l'oncle) du côté dit pour la cousine, et la cousine est son enfant. Sans côté dit, les deux sont signalés « côté paternel ou maternel ? » (comme D2), jamais placés d'office. Confirmé le 16/12/2026.
- **D21. Cancer de la prostate (de l'ovaire) du cas index** sans sexe écrit : le cas index est un homme (une femme), même si la famille par défaut dit l'inverse. À confirmer par l'utilisateur.
- **D17, précision du 17/12/2026** : vaut aussi sans virgule ni tiret (« DCD 50a K ovaire », « décédé à 74 ans cancer du pancréas »), forme courante quand la ponctuation est perdue. Confirmé le 17/12/2026.
- **D22. « Cancer ORL en cours de bilan débuté en avril 2021 »** : l'année du bilan est prise comme année du diagnostic. Confirmé le 17/12/2026.
- **D23. « Diagnostic d'un cancer du sein peu de temps avant son décès vers 72 ans »** : 72 ans au diagnostic, comme D1. Confirmé le 17/12/2026.
- **D24. Mutation trouvée dans la tumeur** (« mutation de BRCA1 au niveau tumoral ») : en commentaire « BRCA1+ (tumeur) », jamais « BRCA1+ », qui se lirait comme un résultat constitutionnel. Confirmé le 17/12/2026.
- **D25. Date de la chirurgie** (« Chirurgie le 18/01/2021 », « Intervention le 14/10/2021 », « opérée en mars 2020 ») : date de diagnostic du cancer du cas index quand aucune autre n'est écrite. Cas index seulement. Pas si deux de ses cancers sont sans âge, ni pour une intervention sans rapport (hernie, chirurgie bariatrique, geste prophylactique, organe différent) ou seulement prévue. S'il y a plusieurs dates, la première. Décidé le 17/12/2026.
- **D26. Variant de signification incertaine** (« variant BRCA2 de signification incertaine », « VUS », « VSI », « classe 3 ») : « BRCA2 VUS » en commentaire, jamais « BRCA2+ ». Décidé le 22/12/2026.
- **D27. Dates américaines** (texte anglais : « born », « DOB ») : « 03/14/1975 » ne peut se lire que 14 mars, il est lu ainsi. « 03/04/1975 » est lu jour/mois, comme avant, et affiché « à vérifier ». Rien ne change pour « née le ». Décidé le 22/12/2026.
- **D28. Variant bénin** (« mutation BRCA1 non pathogène », « variant bénin », classes 1 et 2) : « BRCA1 variation bénigne » en commentaire (« BRCA1 benign variant » en anglais), ni « + » ni « - ». Décidé le 22/12/2026.
- **D29. Lettre prénatale d'un couple** (« The couple is referred… The mother is 31, the father is 33 ») : le cas index est la femme enceinte, « the father » son conjoint, « maternal sister » sa sœur ; la famille du conjoint est signalée. « Maternal grandfather » d'une patiente enceinte dont le texte décrit les deux côtés du fœtus : signalé (de la patiente ou du fœtus ?). Décidé le 22/12/2026.
- **D30. « Just / newly / recently diagnosed »** : l'âge actuel est l'âge au diagnostic (« His brother (60) was just diagnosed with prostate cancer » : 60 ans). Décidé le 22/12/2026.
- **D31. Diagnostic suspecté chez le cas index** (« Li-Fraumeni suspected », « Suspect Rett/Angelman », « ?diabetes », NIPT à haut risque) : signalé, non saisi. D6 reste la règle pour un apparenté. Décidé le 22/12/2026.
- **D32. Anomalie du fœtus** (« anatomy scan shows bilateral renal agenesis ») : pathologie de la ligne Grossesse, jamais du cas index ; le sexe du fœtus en commentaire. Décidé le 22/12/2026.
- **D33. Motif d'une IMG** (« IMG à 22 SA pour trisomie 21 et cardiopathie », « IMG (trisomie 18) », « TOP at 19w for severe skeletal dysplasia ») : en commentaire de la ligne IMG, tel qu'il est écrit, après le terme (« 22 SA, trisomie 21 et cardiopathie »), comme pour une MFIU, en français comme en anglais ; ses signes HPO ne vont pas à la femme. Décidé le 22/12/2026.
- **D9, précision** : « in his 50s » : 50 ans ; « mid 40s » : 45 ; « late 40s » : 47. Confirmé le 22/12/2026.
- **D34. Liste après « chez »** (« diabète chez la mère et la sœur », « cancer du sein chez la mère, une sœur et une tante ») : la maladie est à chacun. Une virgule seule ne suffit pas : la liste doit finir par « et ». Confirmé le 23/12/2026.
- **D35. Maladie hors des listes de l'outil, écrite avant « chez »** (« neuropathie sensitive chez le père ») : saisie telle qu'elle est écrite, sauf si les mots parlent d'autre chose (« vit chez sa mère », « bilan normal chez le père »). Confirmé le 23/12/2026.
- **D36. « Deux parents 61 et 58 »** : le père, puis la mère, comme pour « parents (65 et 67 ans) ». Confirmé le 23/12/2026.
- **D37. Âge du cas index dans un compte rendu** : celui qui est écrit avec son nom (« Mme G., 44 ans ») ; un autre âge écrit plus loin ne le remplace pas. Confirmé le 23/12/2026.
- **D38. « Similar diseases », « similar symptoms »** (« her mother, brother and sister suffered from similar diseases ») : saisi tel qu'il est écrit, sans en déduire la maladie du cas index. Confirmé le 23/12/2026.
- **D39. Nombre de répétitions** (« HTT gene analysis… 45 CAG repeats », « 45 répétitions CAG ») : en commentaire, avec le gène nommé avant (« HTT 45 CAG »). Aucune maladie n'en est déduite. Confirmé le 23/12/2026.
- **D40. Couple raconté par ses enfants** (« Clara and Simon's first child, Peter, died… Their second son, Martin, was diagnosed with… ») : l'enfant malade est le cas index, le couple ses parents. Confirmé le 23/12/2026.
- **D41. Deux conjoints présentés ensemble, chacun avec sa famille** (« Peter's brother… Laura's uncle… Peter and Laura met… ») : le premier nommé est le cas index ; la famille de l'autre est signalée. D29 reste la règle quand une grossesse est racontée. Confirmé le 23/12/2026.
- **D42. Personne de la famille sans lien écrit** (« One individual presented with… This individual died at 44 ») : signalée, jamais donnée au cas index. Confirmé le 23/12/2026.
- **D43. Anomalies d'un enfant mort-né** (« stillbirth at 28 weeks with multiple congenital anomalies ») : en commentaire de la ligne MFIU, comme D33 pour une IMG. Confirmé le 23/12/2026.
- **D44. Frère ou sœur de qui ?** (« sa grand-mère a eu un cancer du sein et sa sœur un cancer de l'ovaire », « son père a eu un cancer du côlon et ses deux frères aussi ») : la phrase ne dit pas si c'est la sœur du cas index ou de la personne citée juste avant. Signalé, personne d'ajouté. Pas après un frère ou une sœur du cas index, ni dans « sa mère et sa sœur ont eu… ». Décidé le 27/12/2026.
- **D45. Porteur sans gène** (« sa tante est porteuse », « n'est pas porteur du variant familial ») : le gène nommé dans le texte, s'il n'y en a qu'un ; sinon les mots vont en commentaire et le passage est signalé. Confirmé le 28/12/2026.
- **D46. Récepteurs d'une tumeur du sein** (« triple négatif », « RH+ HER2- », « RO 90 % », « ER-positive ») : dans les champs des récepteurs (CanRisk), montrés dans l'aperçu. HER2 2+ n'est pas saisi. « RH+ » sans cancer du sein est un groupe sanguin. Confirmé le 28/12/2026.
- **D47. Enfant unique** (« fille unique », « ni frère ni sœur ») : la case de la fiche, écrite dans l'histoire clinique. « Elle n'a pas de sœur » n'ajoute personne. Confirmé le 28/12/2026.
- **D48. CCI, CLI, CCIS** (« CCI sein D 41 ans », « CLI », « CCIS ») : carcinome canalaire ou lobulaire infiltrant, canalaire in situ : saisis comme un cancer du sein. In situ, abrégé ou en toutes lettres (« DCIS » aussi) : comme le cancer, avec « carcinome canalaire in situ » en commentaire. Le CCI d'une chimiothérapie (« pose d'un CCI ») n'est pas un cancer. Confirmé le 28/12/2026.
- **D49. « x2 »** (« Tante mat x2 dont une… ») : deux personnes, comme « 2 tantes mat ». Confirmé le 28/12/2026.
- **D50. Abréviations non reprises** : « TM », « TP », « OM », « OP » (tante, oncle), « K ut », « K thyr », « K oes », « K ov », jamais rencontrées. Décidé le 28/12/2026.
- **D51. Maladie recherchée** (« test présymptomatique de la maladie de Huntington », « conseil génétique pour une myopathie de Duchenne ») : jamais saisie chez le cas index. « Suspicion de syndrome de Marfan » avant tout apparenté : signalée, comme D31 en anglais. Confirmé le 28/12/2026.
- **D52. « Son père est atteint »**, sans dire de quoi : la maladie recherchée (D51), sinon la seule maladie nommée jusque-là dans le texte ; s'il y en a plusieurs ou aucune, signalé. Confirmé le 28/12/2026.
- **D53. Premiers mots du courrier** (« Garçon de 5 ans adressé pour », « Nourrisson de 4 mois », « H 52 ans », « Léo est né le… ») : le cas index, avec son sexe et son âge. « Fille de 12 ans : asthme » reste un apparenté. Les fausses couches et IMG dites d'un enfant de moins de 12 ans sont celles de sa mère. Confirmé le 28/12/2026.
- **D54. Père du fœtus, conjoint** (« le père du fœtus a 40 ans », « Mme X…, et M. Y, né le… », « son conjoint, 32 ans, a une épilepsie ») : âge et maladies au conjoint du cas index s'il est dans l'arbre, sinon signalé comme avant. Confirmé le 28/12/2026.
- **D55. Décès avant 2 ans** (« décédé à 7 mois ») : 0 an (ou 1 an) dans la colonne Âge, « décès à 7 mois » en commentaire. Confirmé le 28/12/2026.
- **D56. Statut de conductrice, prémutation** (« conductrice (délétion du gène DMD) », « prémutation FMR1 (85 CGG) ») : en commentaire, pas une maladie. « Dialysée depuis l'âge de 52 ans, greffée à 56 ans » : en commentaire aussi, jamais l'âge actuel. Confirmé le 28/12/2026.
- **D57. Organe seul, suivi de l'âge** (« Mère : sein 45 ans », « GMM : pancréas 70 ans, DCD 71 ans ») : le cancer de cet organe. Rein, foie, thyroïde et vessie, dont d'autres maladies sont fréquentes, sont écrits tels quels, avec l'âge. Pas après une intervention ou un examen (« ovariectomie, ovaire 45 ans »). Confirmé le 28/12/2026.
- **D58. « L'une…, l'autre… »** (aussi « une autre », « la première…, la seconde… ») : une personne chacune, même dans la phrase suivante. « L'une et l'autre » : les deux. Confirmé le 28/12/2026.
- **D59. « Un oncle maternel a deux filles »** : les siennes, comme après « Son oncle maternel ». « Il » ou « Elle » dans la phrase suivante : l'apparenté si le cas index est de l'autre sexe, sinon le cas index, comme avant. Confirmé le 28/12/2026.
- **D60. « Porteuse du variant BRCA2 identifié chez sa mère »** : la patiente et sa mère. « N'est pas porteuse du variant… identifié chez sa mère » : négative, et la mère positive. « Sa fille est porteuse du variant… identifié chez sa mère » : la fille, et le passage est signalé, car la mère peut être la patiente. 28/12/2026, à confirmer.
- **D61. « Neveu (fils de la sœur décédée) : cancer… »** : la parenthèse parle de la sœur, la suite du neveu. Sans parenthèse, l'accord décide (« le fils de sa sœur décédée », « … décédé ») ; du même sexe, « son frère décédé a 20 ans » : le frère est décédé, « son frère décédé à 20 ans » : le neveu, comme avant. 28/12/2026, à confirmer.
- **D62. « Sa mère a 80 ans, HTA »** : 80 ans est l'âge actuel. « À 50 ans, cancer du sein » : l'âge au diagnostic, comme avant. Dans un texte écrit sans aucun accent, « a 50 ans » reste lu comme « à ». 28/12/2026, à confirmer.
- **D63. « Garçon de 6 ans, TSA. Mère, 36 ans… »** : sans verbe, le premier mot est le cas index si le père ou la mère est nommé ensuite et qu'aucun autre enfant ne l'est avant. « Fille de 12 ans, asthme. Fils de 10 ans » reste une liste d'enfants. 28/12/2026, à confirmer.
- **D64. Famille du conjoint** (« Le frère de son conjoint… » ; dans le courrier d'un couple, « Le frère de Monsieur… », et « Sa sœur… », « Il a une sœur… » juste après une phrase sur Monsieur) : le passage entier est signalé, rien au cas index. 28/12/2026, à confirmer.
- **D65. Apparenté seul en tête de phrase, sans article** (« Tante maternelle, 40 ans, diabète, un fils de 10 ans ») : les enfants sont les siens. Père, mère, grands-parents : signalé, car le cas index ou son parent peut être compté. « Une sœur, 40 ans, un fils » : le fils du cas index, comme avant. 28/12/2026, à confirmer.
- **D66. Adjectifs** (« épileptique », « diabétique de type 2 », « hypertendu », « sourd ») : écrits avec le nom de la maladie, pour une seule couleur dans la légende et une phrase juste dans l'histoire clinique. 28/12/2026, à confirmer.
- **D67. « Décédé subitement à 41 ans »** : décédé, « mort subite » en commentaire. Défibrillateur, pacemaker, « décédé in utero à 28 SA », « issu d'un don de sperme », « née par FIV », « porteuse d'une délétion de SMN1 » : en commentaire aussi. 28/12/2026, à confirmer.
- **D68. Grossesse gémellaire monochoriale** : le jumeau est monozygote. 28/12/2026, à confirmer.
- **D69. « Son frère aussi », « sa tante, 60 ans, également », « de même »** : la même maladie que la personne citée juste avant, si elle en a une seule. Si elle est décédée ou en a plusieurs, signalé. « Sa sœur va bien, son frère aussi » : rien. 28/12/2026, à confirmer.
- **D70. « Le même tableau », « les mêmes troubles », « un tableau similaire »** : toutes les maladies de la personne citée juste avant, sans l'âge. Si rien n'a été dit avant, les mots sont écrits tels quels, comme avant. 28/12/2026, à confirmer.
- **D71. « Est atteinte (cataracte à 40 ans, myotonie) »** : la maladie de la famille (D52) et ces signes, chacun avec son âge ; « (diagnostic à 52 ans) » : l'âge au diagnostic. Jamais l'âge actuel. 28/12/2026, à confirmer.
- **D72. Une maladie seule dans une phrase, juste après les premiers mots** (« Petite fille de 3 ans. Syndrome de Williams. ») : au cas index, avant tout apparenté. « Exclu », « possible », « recherche de » : signalé. 28/12/2026, à confirmer.
- **D73. Décès néonatal** (« en période néonatale », « à la naissance », « à J12 ») : 0 an, et les mots en commentaire, comme D55. 28/12/2026, à confirmer.
- **D74. Mutation et type nommés** : « porteuse de la mutation F508del » est gardé en entier, sans demander le gène ; « amyotrophie spinale de type 1 », « dystrophie myotonique de type 2 » gardent leur type. 28/12/2026, à confirmer.
- **D75. Chirurgies** (mastectomie, annexectomie, ovariectomie, salpingectomie, hystérectomie, colectomie, « ablation des deux ovaires », « BSO ») : dans l'onglet Chirurgies, avec le côté, l'âge ou la date, le but s'il est écrit ; plus dans le commentaire. Les autres (appendicectomie, tumorectomie, cholécystectomie…) restent en commentaire. 29/12/2026, à confirmer.
- **D76. Chirurgie refusée, prévue, proposée, envisagée** : pas une chirurgie faite. En commentaire, avec ce mot (« a refusé une hystérectomie »). « N'a pas eu de mastectomie » : rien. 29/12/2026, à confirmer.
- **D77. MMR, MSI, BRAF V600E, méthylation de MLH1** : sur le cancer cité juste avant dans la phrase, sinon sur le seul cancer de la personne. Plusieurs cancers et rien ne dit lequel : en commentaire. « pMMR », « IHC MMR normale », « pas de perte d'expression des protéines MMR » : les quatre conservées. « MSI-L », « BRAF muté » sans V600E : rien. 29/12/2026, à confirmer.
- **D78. Phrase sans sujet** (« L'IHC montre une perte de PMS2. », « Annexectomie en 2020. ») : la personne de la phrase d'avant, sur la même ligne ; le cas index aussi à la ligne suivante. Sinon : signalé pour une tumeur. 29/12/2026, à confirmer.
- **D79. Recherche demandée, en cours, non faite, non interprétable** : aucun résultat, rien n'est écrit. 29/12/2026, à confirmer.
- **D80. Polypes comptés** (« une trentaine de polypes adénomateux », « >100 colonic adenomas ») : la maladie « polypes », et ces mots tels quels dans le champ Polypes. Un seul polype : la maladie seule. Polypes du nez, de l'utérus, de la vésicule : pas de nombre. 29/12/2026, à confirmer.
- **D81. « dMMR », « MMR déficient », sans protéine nommée** : en commentaire, « dMMR », avec le cancer si la personne en a plusieurs. Si une protéine perdue est connue : elle seule. 29/12/2026, confirmé.
- **D82. Récidive, rechute, métastases avec un âge ou une date** (« récidive à 55 ans », « métastases osseuses en 2015 », « recurrence at 55 ») : en commentaire, tel quel. Jamais l'âge actuel, ni l'âge d'une maladie ; l'âge au diagnostic reste celui du premier cancer. « Sans récidive à 5 ans » : rien. Si c'est le seul âge dit (« une récidive à 55 ans d'un cancer du sein ») : l'âge du cancer, comme avant. 29/12/2026, à confirmer.
- **D83. « Sa fille de 36 ans…, son fils de 33 ans… »** : « son fils », dans la même phrase, est l'enfant de la personne citée juste avant, sauf si leurs âges le rendent impossible (moins de 12 ans d'écart) : c'est alors celui du cas index. Sans âge, rien ne change. 29/12/2026, à confirmer.
- **D84. Une phrase qui commence par le décès, sans dire de qui** (« Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans. ») : la personne de la phrase d'avant, sur la même ligne ; s'il y en a plusieurs, la seule du même sexe. Signalé, jamais deviné : autre sexe (« Son frère va bien. Décédée à 45 ans. »), cas index, « Décédés », âge actuel ou âge au décès différent déjà dit, ligne suivante. 29/12/2026, à confirmer.
- **D85. Un enfant dont le texte ne dit pas le parent est signalé, jamais donné au cas index** : un enfant en trop est plus long à corriger qu'un enfant à ajouter. Sur la ligne d'un autre apparenté (« Père né en 1950. Remarié, 2 enfants. »), seul après une phrase sur lui (« Sa sœur a un cancer du sein. 2 enfants. »), ou après un prénom inconnu (« Zoé a 2 filles »). « Marie a 2 filles », si Marie a été nommée avant : les siennes. De même, un enfant ou un frère né moins de 12 ans après son parent supposé n'est pas ajouté. « Un frère de 40 ans, une sœur de 38 ans, 2 enfants » : ceux du cas index, comme avant. Décidé le 30/12/2026 ; le détail est à confirmer.
- **D86. « Enfants : … » en tête de ligne nomme tous les enfants du cas index** : un enfant cité ailleurs est l'un d'eux (« Sa fille Léa était présente. … Enfants : 1 fils né en 2001 et 1 fille née en 2004 » : Léa, née en 2004). S'il peut être deux d'entre eux, ou aucun, il est signalé. « Fratrie de 3 : … » du cas index : les frères et sœurs cités avant sont ceux de la liste. Confirmé le 30/12/2026.
- **D87. Ligne du conjoint** (« Père des enfants né en 1958. Fratrie de 3 : … Père décédé… Mère… ») : comme D64, la suite de la ligne est sa famille, signalée. Une demi-fratrie sur la ligne du père ou de la mère, après leur fratrie, est la leur. Confirmé le 30/12/2026.
- **D88. Ce qui suit la parenthèse des enfants** (« 1 sœur née en 1938 (2 enfants), cancer du sein à 60 ans ») est dit de la sœur ; « (2 filles, cancer du sein à 50 ans) » aussi. Confirmé le 30/12/2026.
- **D89. Motif de la consultation** (« dans le contexte d'un cancer du sein ») puis le même cancer daté : un seul cancer. « Indemne de cancer » : aucun. Confirmé le 30/12/2026.
- **D90. Dizaine** (« dans la soixantaine », « 60aine ») : 60 ans, comme D9, en français aussi ; « fin de la quarantaine » : 47, « milieu » : 45. L'attendu du texte 54 change. Confirmé le 30/12/2026.
- **D91. « Goitre opéré à 45 ans »** : 45 ans pour le goitre, comme D25 pour un cancer. Confirmé le 30/12/2026.
- **D92. Maladie écrite avant l'apparenté, sans « chez »** (« K œsophage père », « K sein mère 50 ans, K côlon père », « cancer du sein (mère à 50 ans) ») : elle est à lui, si rien d'autre qu'un âge ou un décès ne le suit jusqu'à la virgule. « K sein, mère K ovaire » et « K œsophage, père », avec une virgule entre les deux : comme avant, la première maladie est signalée. Jamais pour des enfants (« 1 frère, infarctus (2 fils) » : le frère). 30/12/2026, à confirmer.
- **D93. Un âge (une année) après plusieurs organes** (« cancer du sein et des ovaires à 48 ans », « cancer du sein, du côlon et de l'ovaire en 1995 ») : celui de tous. Un organe qui a son propre âge le garde (« cancer du sein à 47 ans et de l'ovaire à 61 ans »). Sans « et » (« cancer du sein, de l'ovaire à 45 ans »), ou avec « un cancer » répété : comme avant, le dernier seulement. Confirmé le 30/12/2026.
- **D94. Histoire personnelle, une ligne par date** (« 1997 (12 ans) … », « 2024 octobre (44 ans) : … », « 04/2025 : … »), sans point à la fin des lignes : chaque ligne a sa date, jamais celle de la ligne d'avant. Le mois est lu avant ou après l'année. Seulement sous « Histoire (antécédents) personnelle », jusqu'au premier apparenté. Un cancer daté de l'année en cours n'a jamais un âge supérieur à l'âge actuel. 30/12/2026, à confirmer.
- **D95. « Suspicion de X », « X non confirmé(e), infirmé(e), écarté(e), suspecté(e) » chez le cas index** : signalé, non saisi, comme D31, pour toute maladie. D6 reste la règle pour un apparenté. 30/12/2026, à confirmer.
- **D96. Récepteurs dans une ligne de l'histoire personnelle** (« 2025 (52 ans) : cancer du sein triple négatif ») : saisis si le cas index a un seul cancer du sein ; s'il en a plusieurs, non saisis. 30/12/2026, à confirmer.
- **D97. « Cas index », « propositus » dit d'un apparenté** (« Sa sœur, cas index, a eu… », « Mère (cas index) : … », « Le cas index est sa tante », « chez le cas index, sa sœur ») : ce qui suit est à lui, et « le cas index » reste cette personne dans la suite du texte. Si la personne vue est nommée autrement (« Patiente de 40 ans », « Mme X ») et que le texte ne dit pas qui est le cas index : signalé, jamais donné à la personne vue. Sans rien de tel, le cas index reste la personne vue. 31/12/2026, correction demandée par l'utilisateur.
- **D98. « Souhaite savoir s'il est porteur de… », « si elle a hérité de… »** : une question, pas un résultat ; rien n'est saisi. 31/12/2026, à confirmer.
- **D99. « Elle », « il » juste après un apparenté sans place dans l'arbre** (cousin(e), nièce, grand-oncle, conjoint et sa famille : « Sa cousine a eu un cancer du sein à 38 ans. Elle est décédée à 45 ans. ») : signalé avec lui, jamais donné à la personne vue. Restent à la personne vue : « elle consulte », « elle souhaite », « elle a une sœur » ; et, après « Elle a une cousine… » ou à la ligne, tout sauf un décès. 31/12/2026, à confirmer.
- **D100. « Vue pour des antécédents familiaux de cancer du sein », « seen for a family history of… »** : dit de la famille, jamais donné à la personne vue. Signalé, sauf si le même cancer est dit plus loin d'un apparenté, ou s'il est nié. « … chez sa mère à 50 ans » : à la mère, comme avant. « Antécédents personnels et familiaux de… » : aussi à la personne vue. 31/12/2026, à confirmer.
- **D101. Jumeaux dont la zygotie n'est pas dite** (« un frère jumeau », « deux sœurs jumelles », « twin sons ») : « Jum? » (zygotie inconnue, « ? » sur l'arbre, Bennett 2022) et non plus « JumDZ » ; un garçon et une fille restent dizygotes. 31/12/2026, à confirmer.
- **D102. Sexe du fœtus, enfant attendu** (« enceinte d'une fille », « fœtus de sexe masculin », « attend un garçon », « C'est une fille » juste après, « pregnant with a girl ») : dit de la grossesse, jamais d'un enfant déjà né. Une ligne Grossesse par jumeau attendu. « fœtus masculin, agénésie rénale » (une virgule, sans « avec ») : signe HPO signalé, donné à personne. « Probablement un garçon » : signalé, sexe non saisi. « Était enceinte d'une fille » : signalé, rien de créé (née ou perdue ?). « Grossesse en cours » en début de phrase : celle de la personne vue, ou de celle que dirait « elle ». 31/12/2026, à confirmer.
- **D103. Personnes comptées puis décrites une à une** (« trois enfants : Paul, 35 ans, Julie, 32 ans, et Marc, 28 ans », « 3 sœurs : 60 ans, RAS ; 57 ans, mélanome à 40 ans ; 52 ans ») : ce qui suit chaque âge est à cette personne. Seulement si autant de personnes sont décrites que comptées, toutes avec un prénom ou toutes sans, avant qu'un autre apparenté soit nommé ; sinon, lecture d'avant. 01/01/2027, à confirmer.
- **D104. Prénom déjà donné** (« Elle a deux filles : Anne… et Lise… Sa fille Lise a une épilepsie. ») : la personne qui porte ce prénom. Un autre prénom que ceux déjà donnés : une personne de plus. 01/01/2027, à confirmer.
- **D105. « en bonne santé », « RAS », « sans antécédent », « healthy »** : case « Pas de maladie connue » de la fiche ; « indemne de tout cancer », « pas de cancer » : « Pas de cancer ». Dit à part sous l'aperçu, ni personne ni détail de plus. Pas pour une personne qui a une maladie. 01/01/2027, à confirmer.
- **D5. Facteurs de risque** (« fumeur », « (tabac) ») : pas encore décidé ; aucun attendu ne les compte.

## 8. Passages

### 12/12/2026, master `93b2ed5` (avant corrections, D1 à D3 appliquées aux attendus)

5 textes justes sur 20. Personnes : 127/130 (98 %). Détails : 95/127 (75 %). Une personne en trop. Les 6 passages ambigus attendus sont tous signalés.

### 12/12/2026, après la PR « corrections du corpus » (`text-family.js` du 2026-12-12)

- **Textes 01 à 20**, ceux qui ont servi à corriger : 20/20 justes.
- **Textes 21 à 30**, écrits avant d'être passés dans le parseur, pour mesurer sans biais : 6/10 justes du premier coup, 96 % des détails. Les 4 échecs relevaient de règles générales, corrigées ensuite : âges sans « à », « CCR » pris pour un nom, âge au décès calculé à partir des années, âge isolé en style télégraphique, « elle » après un point-virgule.
- **Total** : 30/30 justes, 178/178 personnes, 173/173 détails, aucune personne en trop, 7/7 passages signalés.

Règles ajoutées :
1. **D1** : « décédé d'un X à N ans » et « décédé à N ans d'un X » donnent N à la maladie et au décès. C'est le cas aussi quand l'âge vient des années (« né en 1948, décédé en 2010 d'un cancer »).
2. **D4** : un texte ajouté deux fois ne donne pas de maladie en double à une personne déjà présente, y compris pour un cancer du sein (avant, il devenait un « cancer sein2 »). L'aperçu ne répète plus un décès ou un âge déjà présents dans le tableau.
3. **« chez »** : chaque apparenté garde l'âge qui le suit, et « … et chez sa GMP à 81 ans » reprend la même maladie.
4. **Groupes** : « deux filles de 30 et 27 ans » et « 2 oncles à 48 et 55 ans » donnent un âge, ou une maladie, à chacun.
5. **Années** : « née en 1950, cancer du sein en 1998 » donne 48 ans, et « décédée en 2015 » donne 65 ans.
6. **Abréviations** : CCR, « ca ovaire », « 45a ». Les sigles (CCR, AVC, HTA, RAS…) ne sont plus pris pour des noms.
7. **Mise en page** : un mot coupé en fin de ligne (« can-⏎cer ») est recollé.
8. **Autres maladies sans verbe** : hypothyroïdie, hypertension, endométriose, fibrome.
9. **Chirurgie** : « hystérectomie à 45 ans pour fibrome » donne le fibrome en maladie et « hystérectomie (45 ans) » en commentaire.
10. **Adoption** : « adopté(e) » remplit la colonne Option.
11. **Qui** :
    - « Née en 1979. » en tête de texte est le cas index ;
    - « Father: healthy, 70 » donne un âge ;
    - « ; elle a deux filles » désigne l'apparenté de la proposition précédente ;
    - « Il a une sœur … et un frère » dit du père donne deux enfants du grand-père (une tante et un oncle).

### 12/12/2026, textes 31 à 40, mesure avant correction (master `9cf80be`)

Textes écrits avant d'être passés dans le parseur, dans `nouveaux/` : 5 justes sur 10. Personnes : 54/61 (89 %). Détails : 44/54 (81 %). Trois personnes en trop. Une grande famille (76 lignes) est lue en 3 ms.

| Texte | Résultat | Écart |
|---|---|---|
| 31 unions du cas index | OK | — |
| 32 « Monsieur » en milieu de texte | OK | — |
| 33 fautes de frappe | FAIL | « cancr » non corrigé ; « une soeure de 40 ans » donne un nom « soeure de » au cas index au lieu d'une sœur |
| 34 anglais abrégé (MGM, PGF, « ca », « d. 75 ») | FAIL | les sigles anglais des grands-parents ne sont pas lus : 4 personnes manquent ; « 1 sister, 41, well » perd l'âge |
| 35 maladies rares | OK | — |
| 36 années seules | OK | — |
| 37 grande famille, télégraphique (24 apparentés) | OK | — |
| 38 « ; ses deux fils » | FAIL | les fils de l'oncle deviennent les fils de la patiente (2 en trop, 2 cousins manquent) |
| 39 tableau copié du DPI (tabulations) | FAIL | l'âge seul dans la colonne d'après n'est pas lu comme âge au diagnostic |
| 40 négation, incertitude | FAIL | « mastectomie prophylactique » devient « mastectomie » |

Plus grave pour CanRisk : 38, puis 39 et 34. L'incertitude de « ? à confirmer » (40) est volontairement ignorée : l'antécédent est saisi comme certain (D6).

### 12/12/2026, après la PR « corrections des textes 31 à 40 »

Les textes 31 à 40 ont rejoint le corpus. Corpus : 40/40 justes, 239/239 personnes, 227/227 détails, aucune personne en trop, 7/7 passages signalés. Règles ajoutées, par gravité pour CanRisk :
1. **« ; ses deux fils », « , ses deux fils »** : les enfants de l'apparenté dont parle la proposition précédente (cas 38). « Il a deux fils. » dans une nouvelle phrase reste attribué au cas index, faute de pouvoir trancher.
2. **Tableau copié du DPI** : un nombre seul en fin de ligne, juste après la maladie, est l'âge au diagnostic (cas 39).
3. **Anglais abrégé** : MGM, MGF, PGM, PGF ; « breast ca » ; « d. 75 » et « DCD 70 » (âge au décès sans « à ») ; « 41, well » (cas 34).
4. **Fautes de frappe** : « cancr », « soeure » (cas 33).
5. **Chirurgie** : les qualificatifs sont gardés (« mastectomie prophylactique », « annexectomie bilatérale prophylactique ») (cas 40).

### 12/12/2026, textes 41 à 50, mesure avant correction (master `74030ec`)

Textes écrits avant d'être passés dans le parseur, dans `nouveaux/` : 1 juste sur 10. Personnes : 89/98 (91 %). Détails : 53/62 (85 %). Trois personnes en trop. La très grande famille (texte 46, 80 lignes) est lue en 3 ms, avec toutes ses personnes.

Par gravité pour CanRisk (« signalé » : le passage est listé dans « non ajoutés », l'utilisateur le voit) :

| Texte | Écart | Signalé |
|---|---|---|
| 50 « la grand-mère… et sa fille, la tante de la patiente, un cancer… Cette tante a un fils » | **Le cancer de la tante est donné au cas index**, et trois personnes sont en trop (une fille et une deuxième tante) | non |
| 44 courrier anglais | « has prostate cancer diagnosed at 62 » : le cas index perd son âge au diagnostic ; « one daughter aged 30 » perd l'âge | non |
| 46 très grande famille | « 2 fils nés en 2005 et 2008 » : les deux fils reçoivent 2005 | non |
| 47 « à l'âge de », « à environ 65 ans » | « décédé à environ 65 ans d'un cancer » : le cancer n'a pas d'âge (D1 non appliquée avec « environ ») | non |
| 42 notes ATCDf | « oncle pat. : leucémie 30a » : la leucémie est perdue ; « G2P2 » (2 enfants, D7) n'est pas lu | oui (leucémie) |
| 41, 49 familles recomposées | « Sa mère s'est remariée et a eu une fille », « Sa mère a deux filles avec son nouveau conjoint » : demi-sœurs maternelles non créées | oui |
| 45 fautes | « tantte », « sien » (pour sein), « poumonn » | oui |
| 48 grossesses | « une fausse couche » du cas index ne crée pas de ligne FCS (D8). **Corrigé depuis** (D8 appliquée, PR « D7, D8 ») | non |
| 43 sœur décédée, consultante | OK | — |

### 12/12/2026, après la PR « corrections des textes 41 à 50 »

Les textes 41 à 50 ont rejoint le corpus : 50/50 justes, 338/338 personnes, 287/287 détails, aucune personne en trop. Non-régression : sur 176 textes (corpus, 5 courriers réels anonymisés, textes des tests), seuls les 8 textes visés donnent une autre sortie que master.

Règles ajoutées, par gravité pour CanRisk :
1. **« la tante de la patiente »** n'est plus lu comme le cas index : le cancer de la tante n'est plus donné à la patiente (cas 50). « sa fille, la tante de la patiente » est une seule personne. « Cette tante », « ce frère » désignent l'apparenté déjà nommé. Sans « côté maternel », la tante prend le côté de la grand-mère nommée avant dans la phrase.
2. **Âges** : « diagnosed at 62 », « aged 30 » (44) ; « 3 enfants : 2 fils nés en 2005 et 2008 » donne une année à chacun (46) ; « à environ 65 ans » (47).
3. **ATCDf** : le point de « pat. » ou « mat. » ne coupe plus la phrase ; « G2P2 » donne 2 enfants au cas index (D7), avec ceux déjà nommés, sans doublon à l'ajout répété (42).
4. **Familles recomposées** : « Sa mère s'est remariée et a eu une fille », « deux filles avec son nouveau conjoint » donnent des demi-sœurs maternelles (41, 49).
5. **Fautes de frappe** : « tantte », « cancer du sien », « poumonn » (45).

Limite connue, à mettre dans les textes 51 à 60 : un prédicat partagé par une énumération (« Sa mère, sa tante maternelle et sa cousine ont eu un cancer du sein ») ne donne la maladie à personne. Le passage est signalé, comme sur master.

### 12/12/2026, textes 51 à 60, mesure avant correction (master `6d03c73`)

Textes écrits avant d'être passés dans le parseur, dans `nouveaux/` : 4 justes sur 10. Personnes : 37/44 (84 %). Détails : 15/27 (56 %). Quatre personnes en trop. L'attendu du texte 58 a été corrigé après la mesure : il exigeait les mots « maternal first » dans le passage signalé, alors que le parseur signale bien le cousin (« cousin had breast cancer at 33 »).

Par gravité pour CanRisk :

| Texte | Écart | Signalé |
|---|---|---|
| 52 « Le fils de sa sœur… Sa nièce, fille de son frère… » | **Le cancer du testicule est donné à la sœur et la leucémie au frère** ; un fils et une fille sont créés chez la patiente | non (la nièce seule) |
| 56 « décédés tous les deux d'un cancer, lui du poumon à 70 ans, elle du pancréas à 75 ans » | **Le cas index reçoit 75 ans** ; la grand-mère reçoit 70 ans ; les cancers n'ont pas d'organe | non |
| 51 « Sa mère, sa tante maternelle et sa grand-mère maternelle ont eu un cancer du sein » | Seule la grand-mère a le cancer : **la mère et la tante le perdent** | non |
| 54 âges en lettres, fourchette | « à quarante-cinq ans » est perdu ; « vers 50-55 ans » donne un âge actuel de 55 ans | non |
| 53 « Son cousin germain paternel, fils d'un oncle » | Un fils est créé chez la patiente ; le cousin et son cancer ne sont pas placés | oui (le cousin) |
| 60 notes « Côté paternel : - GP : …, - GM : … » | « GP » et « GM » (sans p/m) ne sont pas lus : la mort et le cancer du grand-père, la mort de la grand-mère sont perdus | oui (grand-père seul) |
| 55, 57, 58, 59 | OK | — |

### 12/12/2026, après la PR « corrections des textes 51 à 60 »

Les textes 51 à 60 ont rejoint le corpus : 60/60 justes. Non-régression : sur 199 textes (corpus, 5 courriers réels anonymisés, textes des tests), seuls les 6 textes visés donnent une autre sortie que master.

Erreurs silencieuses corrigées d'abord :
1. **« le fils de sa sœur », « fille de son frère », « fils d'un oncle »** : l'enfant de l'apparenté nommé ensuite, décrit par la suite de la phrase. Le cancer du neveu n'est plus donné à la sœur, ni la leucémie de la nièce au frère (52). « Sa nièce, fille de son frère » n'est plus listée comme non placée. « Son cousin germain paternel, fils d'un oncle » donne l'oncle du côté dit du cousin (53).
2. **« lui …, elle … »** après un couple : chacun le sien, et non le cas index (56). Une ellipse (« lui du poumon à 70 ans », « lui d'un infarctus à 80 ans ») précise l'organe ou la cause, avec D1.
3. **Énumération puis verbe au pluriel** (« Sa mère, sa tante maternelle et sa grand-mère maternelle ont eu un cancer du sein ») : la maladie à chacune (51). Avec plusieurs âges (« à 45 et 50 ans »), un âge à chacune dans l'ordre.

Puis :
4. **Âges en lettres** (« à quarante-cinq ans »), **fourchettes** (« vers 50-55 ans », « entre 60 et 65 ans » : la borne basse, D9) (54).
5. **« GP : », « GM : »** sous « Côté paternel » (60).

### 13/12/2026, textes 61 à 65 : 5 histoires proposées par l'utilisateur

Cinq textes plus proches de vrais courriers, dans `nouveaux/` : compte rendu d'oncogénétique structuré avec numéros de l'arbre (« (III.2) »), mail de confrère abrégé, note d'infirmière (jumeaux, IMG, fausse couche, consanguinité), courrier de neurogénétique, cas limites (adoption, don de gamètes, belle-sœur).

Corrigé d'abord, dans la PR qui les ajoute (aucune autre sortie ne change, sur 213 textes) :
- **Identité avec une initiale** : « Madame Sophie M., née le 14/03/1984 », « Monsieur K., 47 ans », « M. Lucas D. ». Le point de l'initiale ne coupe plus la phrase, l'initiale est lue comme nom (« M. Sophie »), et « M. » (Monsieur) est reconnu. « Madame X. Son père… » reste sans nom.
- **Le nom n'est plus relu comme une description** : « Monsieur K., 47 ans » donnait au cas index un cancer « K » à 47 ans (aussi sur master).
- **Numéros de l'arbre** (« (II.2) », « (I.1) ») : ignorés ; leur point coupait la phrase.
- **« La mère de celle-ci », « le père de ce dernier »** : le parent de l'apparenté qu'on vient de nommer (sans cette règle, la correction précédente donnait le cancer de la grand-mère à la mère). Signalé quand ce n'est pas plaçable.
- **D1 pour les deux cancers d'un cancer du sein bilatéral.**

Mesure après ces corrections : 0 juste sur 5. Personnes : 54/62 (87 %). Détails : 55/79 (70 %). Huit personnes en trop. Le texte 64 est presque juste (deux libellés).

Par gravité pour CanRisk (aucun de ces écarts n'est signalé) :

| Texte | Écart |
|---|---|
| 62 | **L'âge du cas index (28 ans) va à la tante** ; la tante est créée deux fois ; « 2 frères de la mère (54 et 50 ans) » deviennent des frères du cas index, et la mère reçoit 50 ans ; « premier mariage avec 2 enfants » crée 2 enfants en trop ; la grand-mère perd ses 86 ans |
| 65 | **La mère de Claire reçoit l'âge de la mère de Julien** (59 ans au lieu de 60) ; l'âge du frère (35 ans) va au neveu, qui perd sa mucoviscidose ; l'âge de Claire (31 ans) est perdu |
| 61 | « une sœur aînée … qui a elle-même deux filles » : les nièces deviennent les filles du cas index ; « décédés à un âge avancé (85 et 89 ans) » : âge au décès perdu, « âge avancé » pris pour une maladie ; « hypertendu » non lu |
| 63 | IMG et fausse couche non créées ; « développement normal » pris pour une maladie ; une sœur en trop ; le motif (« retard psychomoteur et épilepsie chez le propositus, Léo, 5 ans ») et les prénoms non repris |
| 64 | « débutée » reste dans le libellé ; « dysarthrie discrète » non lue |

Une IMG crée une ligne IMG (D10, décidé le 13/12/2026) ; pas encore appliqué par le parseur.

### 13/12/2026, après la PR « corrections des textes 61 à 65 »

Les textes 61 à 65 ont rejoint le corpus : 65/65 justes, 444/444 personnes, 393/393 détails, aucune personne en trop, 11/11 passages signalés. Non-régression : sur 226 textes, seuls les 5 textes visés et le texte 18 donnent une autre sortie que master (le 18 : toute la phrase sur la consanguinité est signalée, et non plus le seul mot « cousins »).

Erreurs silencieuses corrigées d'abord :
1. **L'âge du cas index avant « chez »** (« M. Lucas D., 28 ans, … chez sa tante », « Madame Claire B. (31 ans) … chez son neveu ») n'est plus donné à l'apparenté (62, 65).
2. **La famille du conjoint** (« le conjoint de Claire, Julien… ; il a été élevé par sa mère biologique », « Son mari a un frère ») est signalée, au lieu de donner l'âge de sa mère à la mère de la patiente ou ses frères à la patiente (65 ; « Son mari a un frère » était faux aussi sur master).
3. **« 2 frères de la mère (54 et 50 ans) »** : des oncles maternels, avec un âge chacun ; la mère garde le sien (62).
4. **« La tante paternelle »**, déjà nommée, n'est plus créée deux fois ; « porteuse de la mutation » n'est pas une maladie (62).
5. **« un premier mariage avec 2 enfants (un demi-frère … et une demi-sœur …) »** : deux demi-frère et sœur paternels, sans « 2 enfants » en trop (62).
6. **« une sœur aînée … qui a elle-même deux filles »** : des nièces, pas des filles du cas index ; « elle-même » ne désigne plus la patiente (61).
7. **« son neveu (fils de son frère aîné de 35 ans) »** : l'âge reste au frère, la mucoviscidose va au neveu. Après « le fils de sa sœur », la suite décrit l'enfant seulement si un verbe suit (règle de la PR 51-60 précisée).

Puis :
8. **D10** : une IMG crée une ligne IMG (sexe du fœtus quand il est dit) ; « le couple » désigne les parents ; leurs lignes FCS et IMG ne sont créées qu'une fois (63).
9. **D3** : une phrase sur la consanguinité est signalée en entier ; les apparentés qu'elle cite ne sont plus créés (63).
10. **« décédés à un âge avancé (85 et 89 ans) »** : un âge au décès chacun ; « âge avancé » n'est plus une maladie (61).
11. **« propositus »** (un garçon) et « proposita » ; le prénom après un apparenté, même après l'âge (« un petit frère de 2 ans, Mathis ») ; « développement normal » n'est pas une maladie (63).
12. **« GM 86 ans »** après une virgule (62) ; **« débutée vers 40 ans »** (64) ; **hypertendu, retard psychomoteur, dysarthrie** (61, 63, 64).

### 13/12/2026, textes 66 à 75, mesure avant correction (master `8d25a50`)

Dix cas proposés par l'utilisateur, qui imitent des rédacteurs variés et les artefacts de copier-coller : PDF à deux colonnes avec césures, dictée vocale sans ponctuation, tableau PDF écrasé sur une ligne, mail d'interne en abréviations, compte rendu au style littéraire, questionnaire rempli par le patient, PDF avec ligatures et puces cassées, franglais, fiche obstétricale, extraction de DPI avec balises. Attendus écrits avant de passer les textes dans le parseur ; les lignes vraiment ambiguës sont facultatives (66 : « 1 frère de 30 ans » sous « Côté maternel », oncle ou frère ; 72 : répartition des cousins).

Mesure : **0 juste sur 10**. Personnes : 77/105 (73 %). Détails : 55/148 (37 %). **Onze personnes en trop.**

Erreurs silencieuses (mauvaise personne ou mauvaise valeur), les plus graves pour CanRisk d'abord :

| Texte | Écart |
|---|---|
| 69 | « sa mère DCD 45a K sein, sa GM mat DCD 50a K ovaire » : **la mère reçoit le cancer de l'ovaire et le décès à 50 ans de la grand-mère**, qui n'est pas créée ; « 23a », « 19a », « 54a » perdus |
| 74 | **Le cas index reçoit 67 ans** (« Les parents de Mme D. (65 et 67 ans) ») ; la fille du conjoint (« d'une première union ») devient une fille du cas index ; le garçon de la sœur devient un fils du cas index |
| 73 | **La mère reçoit l'autisme du demi-frère** ; le proband n'est pas reconnu et devient un fils de 4 ans ; une 4e FCS en trop |
| 71 | **Le cas index reçoit l'âge de son neveu** (« son petit garçon Léo (6 ans) ») ; « tata Sandrine » devient une sœur |
| 72 | « Deux tantes maternelles … ayant chacune deux enfants (3 garçons et 1 fille) » : trois fils en trop chez le cas index |
| 68 | Tableau écrasé : le cas index devient un homme (colonne « F »… « M » mal lue), les âges des colonnes sont perdus, le 2e cancer du sein bilatéral reçoit 45 ans au lieu de 52 |
| 66 | « 2 enfants en bas âge (garçon 4 ans, fille 1 an) » : un enfant et une fille de 4 ans ; une sœur en trop ; les polypes de l'oncle aussi donnés au cas index |
| 67 | Le 2e frère reçoit 32 ans (celui du 1er) |

Pertes sans erreur de personne :

| Texte | Écart |
|---|---|
| 70 | Rien n'est lu : prénom seul du cas index (« la jeune Éléonore »), périphrases (« sa génitrice », « l'aïeule », « l'aïeul », « le père de l'enfant »), âges en lettres sans dizaine (« sept ans », « trente-huit printemps ») |
| 75 | DPI à champs (« Pere: … \| Age: 64 \| Pathologie: … », « Fratrie_1: Sexe: F \| Age: 38 », « Branche_Mat: Oncle_1 (…) ») : presque tout perdu ; « Neoplasie: Non » lu comme une maladie |
| 66, 67 | Libellés avec mots parasites (« donc », « déjà », « non docu- mentée ») ; « 1 an » non lu |
| 72 | Ligatures « ﬁ » et puces «  » : lues, mais « (mutation GJB2 homozygote) » n'est pas reporté |

À décider avant de corriger : la **mort fœtale in utero** (MFIU, pas d'option dans l'outil), la **grossesse en cours** (« enceinte 14 SA », « 1 grossesse en cours à 18 SA » : ligne Grossesse ?), l'**enfant du conjoint d'une première union** (signalé, ou placé comme enfant du conjoint seul ?).

### 13/12/2026, après la PR « corrections des textes 66 à 75 »

Les textes 66 à 75 ont rejoint le corpus : **75/75 justes**, 553/553 personnes, 547/547 détails, aucune personne en trop, 13/13 passages signalés. Sur les dix textes : 10/10 justes, 109/109 personnes, 154/154 détails (avant : 0/10, 73 % et 37 %, onze personnes en trop). Non-régression : sur 252 textes (corpus, fixtures, textes des tests), seuls les 10 textes visés donnent une autre sortie que master. Le même texte appliqué deux fois n'ajoute rien à une personne existante (D4).

Attendus changés après la mesure, en le disant : 69 et 74 suivent D11 à D13 (« +Grossesse: 14 SA », « +MFIU: 26 SA », « +Fille de Conjoint(e): 15 ans ») ; 74, les enfants gardent aussi l'âge entre parenthèses (« né(e) en 2018, 8 ans »).

Erreurs silencieuses corrigées d'abord :
1. **« sa GM mat DCD 50a »** : la grand-mère maternelle, et non plus la mère (69) ; « 23a », « 54a » lus comme des âges.
2. **« Le conjoint de Mme A. (28a) », « La sœur de Mme D. (34 ans) », « Les parents de Mme D. (65 et 67 ans) »** : ces âges ne vont plus au cas index (69, 74).
3. **La fille du conjoint d'une première union** (D13) : enfant du conjoint et d'un autre conjoint du conjoint (74). **« a eu deux fausses couches et un garçon »** : le garçon est le fils de la sœur (74). **« G5P2 (2 enfants vivants, 2 FCS, 1 grossesse en cours) »** : les FCS sont celles du cas index, pas des enfants ; « * 2019 : FCS à 9 SA » dans les antécédents obstétricaux est l'une d'elles.
4. **« (d'un précédent union de la mère) qui a un autisme »** : l'autisme va au demi-frère, pas à la mère ; **« Le proband est un garçon de 4 ans »** : le cas index, un garçon, et non un fils ; « recurrent miscarriages (3 FCS) » : trois FCS, pas quatre (73).
5. **« son petit garçon Léo »** après la sœur : son fils ; **« un frère jumeau (tonton Patrick) …, et une petite sœur (tata Sandrine) »** : une tante, sœur du père (71).
6. **« Deux tantes maternelles …, ayant chacune deux enfants (3 garçons et 1 fille) »** : deux cousins par tante, plus de fils en trop (72).
7. **Tableau écrasé sur une ligne** : « F 39 », « M 60 Décédé » (colonnes Sexe et Âge), « (45 et 52 ans) » un âge par cancer du sein, « canal. inf. » ne coupe plus la phrase (68).
8. **« (garçon 4 ans, fille 1 an) »**, « 1 an » ; « une sœur,⏎Marie (62 ans) » (ligne coupée après une virgule) ; « polypose adénomateuse atténuée » gardée telle quelle (66). **« un de 32 ans … et un autre de 25 ans »** : un âge chacun (67).

Puis les pertes :
9. **D11 et D12** : « mort fœtale in utero (MFIU) à 26 SA (fœtus féminin) » donne une ligne MFIU (sexe, terme en commentaire) ; « enceinte 14 SA », « 1 grossesse en cours à 18 SA » une ligne Grossesse ; « mort fœtale » n'est pas un décès. GenoTree reçoit ces lignes avec ses propres champs (FCS, IMG, MFIU avec le terme, Grossesse et mère enceinte, adoption).
10. **Style littéraire** (70) : « la jeune Éléonore », « l'enfant », « sa génitrice », « l'aïeule », « l'aïeul », « l'aîné de la fratrie, un garçon de dix ans », âges en lettres (« sept ans », « trente-huit printemps »), neurofibromatose, neurofibromes, nodules de Lisch.
11. **Extraction de DPI** (75) : champs « Age: 64 », « Age_deces: 51 », « Cause_deces: … », « Sexe: F », « Pathologie: … », « Fratrie_1 », « 1G (8a) », « Branche_Mat: », « GM_Mat » ; « Neoplasie: Non/Oui » n'est pas une maladie.
12. **Texte du patient** (71) : « Moi c'est Kévin », « j'ai », « des problèmes de reins (polykystose) », « pour la même chose », « depuis 2 ans » (pas un âge), « mort dans un accident de moto à 25 ans », « mon papy paternel est mort des reins vers 60 ans ».
13. **Dictée** (67) : « madame Chloé Viguier » (prénom puis nom : « Viguier Chloé »), « donc », « déjà », « décédé subitement à 41 ans d'une dissection aortique », « opérée de l'aorte » ; **franglais** (73) : « avec severe intellectual disability et hypotonia », « non-consanguins » n'est plus signalé ; **PDF** (72) : ligatures « ﬁ », « Mlle », surdité, GJB2 ; « docu-⏎mentée » recollé dans le libellé (66).

Limite connue : « un cancer du sein à 50 ans avec une récidive à 60 ans » donne encore 60 ans d'âge actuel (comme sur master) ; la récidive n'est plus une maladie.

### 14/12/2026, texte 76 : histoire d'une mère et branche du conjoint

Texte proposé par l'utilisateur à partir d'un courrier réel, réécrit (noms, dates et âges changés, structure gardée) : l'histoire est celle d'une femme (« Histoire familiale de Mme Odette F. »), avec ses parents, ses sœurs nommées par leur prénom, ses enfants (« Enfants de Mme Odette F. : Brigitte née en 1964 …, 1 fille née en 1968 … et Mme Claire V. née le … »), puis la branche du père de sa fille Claire (« Père de Mme Claire V. », « GPP de Mme Claire V. »). Décisions D14 et D15.

Mesure avant correction (master `4098b65`) : FAIL. Personnes 14/22, détails 9/27, **12 personnes en trop**, 0 passage signalé sur 4.

| Écart | Gravité CanRisk | Signalé |
|---|---|---|
| « Père de Mme Claire V. né en 1938 … Fratrie de 3 : 1 frère … et 1 frère … », « GPP/GMP de Mme Claire V. décédé à plus de 80/90 ans » : **le père du cas index reçoit 1938, ses frères deviennent deux oncles paternels avec 5 cousins, les grands-parents paternels reçoivent les âges au décès de ceux de Claire** | erreur silencieuse | non |
| « Mme Claire V. née le 03/06/1976 » : **le cas index reçoit la date de naissance de sa fille** ; le fils de Claire devient un fils du cas index | erreur silencieuse | non |
| « Fratrie de 3 : Josette décédée à 61 ans d'un cancer du sein … et Yvonne G. née 12/05/1937, cancer du sein bilatéral » : **deux « Frère/sœur » qui portent chacun les cancers des deux sœurs** | erreur silencieuse | non |
| « Enfants de Mme Odette F. : Brigitte née en 1964, cancer du sein à 51 ans … (3 enfants) » : deux « Enfant » vides, le cancer de Brigitte perdu | perte | oui (orphelin) |
| « GPP et GMP décédés » : le grand-père paternel sans décès ; « décédé de fait de guerre » pris pour une maladie ; « dont Laure R. » sans prénom ; analyse BRCA sans résultat perdue | perte | non |

### 14/12/2026, après la PR « texte 76 »

Le texte 76 a rejoint le corpus : 76/76 justes. Non-régression : sur 297 textes (corpus, 5 courriers réels anonymisés, textes des tests), en français et en anglais, seul le texte 76 donne une autre sortie que master. Appliqué deux fois (D4), le texte ne change rien au cas index, à ses parents ni à ses grands-parents.

Erreurs silencieuses corrigées d'abord :
1. **Une autre personne nommée par un titre** (« Mme Claire V. », alors que le cas index est « Mme Odette F. ») n'est plus le cas index. « Père de Mme Claire V. », « GPP de Mme Claire V. » (et « Enfants de Mme Claire V. : ») sont signalés avec le reste de leur ligne (« Cancer du côlon à 62 ans. Fratrie de 3 : … ») ; « sous tutelle de Mme Claire V. » ne crée personne ; « …, et Mme Claire V. née le … » dans une liste est l'une des personnes listées, avec son nom et sa date.
2. **« Enfants de Mme X : »** (ou « Enfants : ») annonce les enfants du cas index : « Brigitte née en 1964 » est une fille, et « (3 enfants) » ses enfants.
3. **Prénoms dans une fratrie** : « Josette décédée à 61 ans … et Yvonne GARNIER née 12/05/1937 » donne deux sœurs, chacune ses cancers (nom en capitales : « GARNIER Yvonne »). Un prénom doit avoir sa majuscule : « , est décédé » et « Elle est décédée » ne sont pas des prénoms ; « une fille, Lucienne décédée » reste le nom de cette fille.

Puis :
4. **« GPP et GMP décédés »** : les deux ; **« Son père et sa mère décédés à 80 et 85 ans »** : un âge chacun (sans ce partage, les deux recevaient 80 ans).
5. **D15** : « analyse des gènes BRCA1 et BRCA2 en 2016 » en commentaire.
6. **« 2 filles dont Laure qui … »** : le prénom de l'une d'elles ; « décédé de fait de guerre » n'est pas une maladie.

### 14/12/2026, textes 77 et 78 : deux courriers réels réécrits

Deux courriers de consultation fournis par l'utilisateur, réécrits avant d'entrer dans le dépôt (noms, prénoms, dates et âges changés, structure gardée : listes à tirets, fautes de frappe, parenthèses) : 77, un courrier d'oncogénétique sein (trois cancers du sein du cas index, fratrie de 6 avec un demi-frère, fratries de la mère et du père en listes à tirets) ; 78, une téléconsultation pour un cancer colorectal avec perte MLH1/PMS2 (fratries en une ligne, années et parenthèses par personne). Décisions D16 à D19.

Mesure avant correction (master `53b1a3e`) : 0/2 justes. Personnes 42/64 (66 %), détails 38/82 (46 %), **35 personnes en trop**, aucun passage attendu à signaler.

| Écart | Gravité CanRisk | Signalé |
|---|---|---|
| 77 « Fratrie de 10 : » seule sur la ligne après « Mère décédée… », puis une ligne à tiret par frère ou sœur : **dix frères et sœurs du cas index en trop**, les tantes et oncles maternels perdus (leurs cancers du sein et de la prostate signalés comme orphelins) | erreur silencieuse | en partie (orphelins) |
| 77 « Fratrie de 8 : » du père, puis les tirets : **huit frères et sœurs du cas index en trop** (« deux filles nées en 1941 et 1929 » : deux filles du cas index) et sept oncles/tantes vides | erreur silencieuse | non |
| 77 « trois frères des deux mêmes parents nés en 1958… » : **le père et la mère reçoivent 1958**, les frères sans année | erreur silencieuse | non |
| 78 « 3 sœurs nées en … 1944 (2 enfants dont son fils décédé par autolyse) et 1953 (3 filles dont une … cancer du col) » : **un fils du cas index en trop**, la tante reçoit le décès et le cancer de ses enfants | erreur silencieuse | non |
| 78 « 2 frères nés en 1971 (… (origine inflammatoire ?) …, 2 fils) et 1976 (…, 2 filles) » : **deux frères nés en 1971 avec un cancer du côlon** (le polype lu comme cancer), leurs enfants devenus ceux du cas index | erreur silencieuse | non |
| 77 « recherche de prédisposition génétique au cancer du sein » : un cancer du sein sans âge au cas index | erreur silencieuse | non |
| 77 « 38 ans : cancer du sein gauche », « 53 ans : … », « 60 ans : … » sous « Histoire personnelle » ; 78 « 2025 (55 ans) adénocarcinome … » : cancers du cas index perdus | perte | oui (orphelins) |
| 77 « Gérard décédé à 68 ans, cancer de l'intestin », 78 « décédé à 64 ans, infarctus » : âge au diagnostic perdu ; « cause non connue », « âge inconnu » pris pour des maladies ; « mort subite du nourrisson » perdue ; « née ne 1939 » | perte | non |

### 14/12/2026, après la PR « textes 77 et 78 »

Les textes 77 et 78 ont rejoint le corpus : **78/78 justes**, 639/639 personnes, 657/657 détails, aucune personne en trop. Sur les deux textes : 2/2, 64/64 personnes, 83/83 détails (avant : 0/2, 66 % et 46 %, 35 personnes en trop). Non-régression : sur 297 textes (corpus, fixtures, textes des tests), en français et en anglais, seuls les textes 77 et 78 et les 11 nouveaux tests changent, et trois autres par les décisions de ce jour : le texte 75 et le test « Age_deces » (D17 : « DCD 60a, K poumon » donne 60 ans au diagnostic, attendus mis à jour), `fixtures/histoire-parents-fratries.txt` (D16 : le troisième cancer du sein de la mère passe en commentaire au lieu d'une seconde colonne cancer sein2). Appliqués deux fois (D4), les textes ne changent rien aux personnes déjà présentes. Corrections, des erreurs silencieuses aux pertes :

1. **Une fratrie annoncée seule sur sa ligne** (« Fratrie de 10 : ») juste après la ligne d'un parent ou d'un grand-parent, sans ligne vide entre les deux, est la sienne ; les **lignes à tiret** qui suivent (« -  Monique née en 1939 », « -  Deux frères et deux sœurs décédés de … ») en sont les membres. Pas quand la ligne d'avant avait déjà sa propre fratrie (texte 46).
2. **« trois frères des deux mêmes parents nés en … »** : les mêmes frères, une année chacun, sans toucher aux parents ; **un demi-frère** nommé dans une fratrie prend une des places comptées ; **« … et deux filles nées en … »** après des frères de la fratrie : des sœurs.
3. **« 2 enfants dont son fils décédé … »** : l'un des deux ; la parenthèse d'une sœur ne lui donne que ce qui précède ses enfants ; **une parenthèse dans une parenthèse** (« (origine inflammatoire ?) ») et un « ? » devant « ) » ne coupent plus la phrase ; **un polype n'est jamais un cancer du côlon**.
4. **« recherche de prédisposition génétique au cancer du sein »** (prédisposition, risque, dépistage, prévention) : pas une maladie.
5. **« Histoire personnelle : »** puis des lignes sans apparenté (« 38 ans : cancer du sein gauche », « 2025 (55 ans) adénocarcinome … ») : au cas index, à l'âge qui ouvre la ligne, jusqu'à « Histoire familiale » ; **D16** (troisième cancer du sein en commentaire) ; **D18** et « (15 %) » qui n'est pas un âge.
6. **D17**, « cause non connue » et « âge inconnu » qui ne sont pas des maladies, **D19**, « autolyse » en commentaire, « née ne 1939 » (faute de frappe).

Limite : « Elle était accompagnée de son conjoint, M. … » est signalé (« de son conjoint »), sans conséquence sur l'arbre.

### 16/12/2026, texte 79 : en-tête de formulaire

Demande de l'utilisateur, réécrite (nom, prénom inventés) : « Nom : … Prénom : … DDN : … Sexe masculin carcinome rénal à cellules claires de grade III … » sur une ligne. Avant : aucune identité lue, la maladie signalée (orpheline).

1. **En-tête de formulaire** (une ligne ou un champ par ligne : nom, nom de naissance, nom usuel, prénom, DDN / date de naissance / né(e) le, sexe, âge, IPP) : Nom Prénom, date de naissance, âge et sexe du cas index. Le nom usuel passe avant le nom de naissance. Pas si un apparenté est nommé avant, ni si « Lien : … » suit ; une date qui n'existe pas (31/02) est signalée.
2. **La maladie écrite juste après, sans sujet**, est celle du cas index, jusqu'au premier apparenté ou à « Antécédents familiaux ». Avec un grade, un stade ou une taille, ses mots sont gardés en commentaire (le tableau n'a que « cancer rein »).
3. « à cellules claires », « à petites cellules » font partie du nom de la maladie : l'âge qui suit est lu.

Non-régression : 319 textes (corpus, fixtures, textes des tests), en français et en anglais : aucune sortie ne change.

### 16/12/2026, textes 80 et 81 : notes de consultation

Note fournie par l'utilisateur, réécrite (âges changés) : 80, telle quelle, la cousine sans branche ; 81, la même avec « cousine germaine maternelle ». Avant : le cas index restait une femme avec un cancer de la prostate, ses deux enfants n'étaient ni ajoutés ni signalés (erreurs silencieuses) ; la cousine et sa mère signalées sans dire pourquoi, même avec la branche.

1. **« ses enfants de 29 et 33 ans »** : autant d'enfants que d'âges, s'ils n'ont pas déjà été nommés.
2. **Sexe du cas index** d'après un cancer de la prostate ou de l'ovaire (D21).
3. **« Cousine …, la mère de sa cousine … »** (D20).
4. **« 3 fois néo du sein »**, « 2 fois un cancer » : autant de cancers (le troisième en commentaire, D16). « à 47 ans néo sein », « Sa mère, à 50 ans, cancer du sein » : l'âge au diagnostic, et non l'âge actuel.
5. **« néo sein BRCA1 »** : « BRCA1 » en commentaire, sans « + » puisque le résultat n'est pas écrit ; « BRC1 » est lu BRCA1.

Corpus : 81/81 justes. Non-régression : 310 textes, en français et en anglais ; hors 80 et 81, un seul change, « He has prostate cancer… » (cas index homme, D21).

### 17/12/2026, textes 82 à 91 : courriers copiés d'un PDF ou d'un Word

Sept courriers fournis par l'utilisateur, réécrits (noms, dates et âges changés, structure gardée) : 82, 83, 84, 86 et 87, copiés d'un PDF, sans aucun retour à la ligne ; 85 et 88, copiés d'un Word, avec leurs lignes. Trois textes inventés dans le même style (89 à 91), pour vérifier que les règles ne sont pas ajustées aux seuls courriers fournis.

Mesure avant correction (master `7afaa24`) : **0/10 justes**. Personnes 137/168 (82 %), détails 169/265 (64 %), **40 personnes en trop**. Deux attendus du texte 91 corrigés après la mesure (la tentative de suicide en commentaire ; les arrière-grands-parents facultatifs).

| Texte | Écart | Gravité CanRisk | Signalé |
|---|---|---|---|
| 84, 85, 90, 91 | « Père des enfants né en 1986 » : **le père du cas index reçoit l'année de naissance (et le cancer) du conjoint** ; 89, de même pour « Mère des enfants » | erreur silencieuse | non |
| 86, 89 | « Fratrie de 4 » après la dernière grand-mère : **les frères et sœurs du cas index deviennent des grands-oncles et grands-tantes** | erreur silencieuse | non |
| 87 | la fratrie de la mère, après « à 75 ans. » : **l'oncle et les cinq tantes maternels (dont un cancer du sein) deviennent les frères et sœurs du cas index** | erreur silencieuse | non |
| 87, 88 | « mutation de BRCA2 au niveau tumoral » : écrite « BRCA2+ », comme un résultat constitutionnel | erreur silencieuse | non |
| 82, 83 | « une fille Mme le Dr X, trois enfants trois filles nées en 1997, et deux jumelles en 2002 » : les petites-filles deviennent cinq filles du cas index ; la fille citée deux fois est en double | erreur silencieuse | non |
| 86, 90 | tirets en guise de parenthèses (« nées en 1956 –cancer du col- - une fille- et 1963 – deux fils ») : cancers et enfants donnés à d'autres | erreur silencieuse | non |
| 86 | « diagnostic d'un cancer du sein peu de temps avant son décès » : **cancer du sein de la grand-mère perdu** ; « cancer bilatéral … en 2007 et gauche en 2021 » sans âges, et un troisième cancer en trop ; « diabète pour l'une … pour l'autre » aux deux tantes | erreur silencieuse | non |
| 82, 83, 89 à 91 | « diagnostiqué le 03/06/2022 », « depuis 1999 » : âge au diagnostic perdu | perte | non |
| 84, 85, 91 | « née KELLERER en 1964 » : année de naissance perdue, donc aussi les âges au diagnostic | perte | non |
| 86 à 88, 90 | cas index sans « Mme » (« votre patiente, Martine DELAUNOIS, née le … ») : nom perdu, âge de la consultation gardé au lieu de l'âge actuel | perte | non |

### 17/12/2026, après la PR « courriers copiés d'un PDF »

Les textes 82 à 91 ont rejoint le corpus : **91/91 justes**, 824/824 personnes, 945/945 détails, aucune personne en trop. Les sept courriers réels, passés en local, sont lus sans personne en trop ni mal placée.

Non-régression : 339 textes (corpus 01 à 81, fixtures, textes des tests), en français et en anglais ; deux textes seulement donnent une autre sortie que master : 69 et le test « Sa GM mat DCD 50a K ovaire », où le cancer reçoit l'âge au décès (D17, précision ; l'attendu du 69 acceptait déjà les deux). Appliqué deux fois (D4), aucun des 91 textes ne change le cas index, ses parents ni ses grands-parents ; sur master, l'âge du cas index était remplacé par celui de la consultation (« (35 ans) »).

Règles ajoutées :
1. **Retours à la ligne perdus** : quand une ligne contient au moins trois « Père », « Mère », « GPP »… écrits sans ponctuation devant, elle est recoupée avant chaque titre (« Histoire familiale », « GPM », « Enfants »…), même accolé au mot d'avant (« deux filsEnfants »). « Fratrie » n'est recoupé qu'après le dernier grand-parent : c'est alors celle du cas index.
2. **« Père des enfants », « Mère des enfants »** : le conjoint ; signalé s'il n'y a pas d'enfant dans l'arbre.
3. **Tirets en guise de parenthèses** après une année de naissance, le dernier pouvant rester ouvert ; ce qui est dit d'un enfant entre parenthèses s'arrête à la parenthèse.
4. **Fratrie qui continue après un point-virgule** ; « Fratrie de4 » ; « née en 1925 une décédée à 88 ans, et la 3ème décédée … » ; « d'un diabète pour l'une, sans raison connue pour l'autre ».
5. **D24**, mutation dans la tumeur ; type histologique (« carcinome canalaire infiltrant ») qui n'est pas un cancer de plus, et qui est un cancer du sein quand aucun organe n'est écrit.
6. **Dates** : « diagnostiqué le 03/06/2022 » (âge exact avec la date de naissance), « en avril 2021 », « depuis 1999 », « cancer bilatéral … en 2007 et gauche en 2021 », « née KELLERER en 1964 », « née vers 1940 », « suicide en 2011 » (année du décès) ; D22, D23.
7. **Noms** : « votre patiente, Martine DELAUNOIS, née le … », « Mme le Dr … », « CORDIER ep VASSELIN Jeanne Lucie » (nom de naissance), deux prénoms ; une même fille nommée deux fois n'est créée qu'une fois.
8. **Maladies** : Crohn, emphysème, déficience intellectuelle, « pathologie cardiaque / respiratoire », cause du décès sans virgule ; instabilité des microsatellites, transplantation et tentative de suicide en commentaire ; « vieillesse », « blessure de guerre » et « a fait l'objet de » ne sont pas des maladies.

Limites : la date d'une intervention n'est pas prise comme date du diagnostic (corrigé depuis, D25). L'âge aux premières règles et à la première naissance n'est pas repris dans les champs CanRisk.

### 17/12/2026, textes 92 à 95 : date de la chirurgie (D25)

Quatre textes inventés, écrits avant de modifier le parseur. Mesure (master `582a2f4`) : 1/4 justes ; personnes 9/9, détails 20/23. Les cancers du cas index des textes 84, 85, 87 et 88 étaient aussi sans âge (leurs attendus suivent maintenant D25). Un attendu du texte 93 corrigé après la mesure (le fibrome est une maladie, règle existante).

Après correction : **95/95 justes**. « Mastectomie le 04/03/2022. » juste après la phrase du cas index va aussi en commentaire, comme sous « Histoire personnelle ». La date n'est lue que tant que le texte parle du cas index : après un apparenté, « Chirurgie le … » n'est pas repris.

Non-régression : 368 textes, en français et en anglais ; seuls 84, 85, 87 et 88 changent. Appliqués deux fois (D4), les 95 textes ne changent rien au cas index, à ses parents ni à ses grands-parents.

Limite : après une chimiothérapie néoadjuvante, la chirurgie suit le diagnostic de quelques mois ; l'âge peut alors être trop élevé d'un an.

### 22/12/2026, textes 96 à 105 : anglais, mesurés avant correction

Le corpus n'avait que cinq textes anglais (14, 25, 34, 44, 58) et un franglais (73). Dix textes inventés dans `nouveaux/`, attendus écrits avant la mesure (un seul assoupli ensuite : le motif de l'IMG du texte 104 n'est pas lu en français non plus). À relire par un généticien anglophone.

Mesure : **0/10 justes** ; personnes 58/68, détails 39/67, 5 lignes en trop, signalés 1/1.

| Gravité CanRisk | Textes | Lecture | Signalé |
|---|---|---|---|
| Résultat génétique inversé | 101 | « negative for the familial BRCA1 variant » : BRCA1+. **Aussi en français** (« négatif pour le variant familial BRCA1 »). De même, « BRCA2 variant of uncertain significance » et « variant BRCA2 de signification incertaine » : BRCA2+ | non |
| Mauvaise personne | 99 | « Her mother was one of four siblings… The brother died of lung cancer » : donné au frère du cas index. **Aussi en français** pour le frère | non |
| Maladie en trop | 101, 102, 104 | « denies any cancer history » : « cancer history » ; « a full brother » : « full » ; « a healthy 4-year-old daughter » : maladie du cas index | non |
| Décès ou âge perdu | 96, 97, 98, 100, 103, 104 | « passed away at 53 », « dx 47 », « ages 15 and 12 », « alive at 68 », « is now 84 », « a daughter, 45, » | non |
| Personne perdue | 96, 97, 98, 104 | « alive and well at 72 », « Sis - 44 », « Bro - 41 », « this 39 year old lady », la fille de 4 ans | non |
| Personne perdue | 102, 105 | « two paternal half-brothers », « maternal great-uncle », « This 6-year-old boy has epilepsy » | oui |

À décider : les dates américaines. « born on 03/14/1975 » est ignoré sans être signalé ; « 03/04/1975 » est ambigu (3 avril ou 4 mars).

### 22/12/2026, correction des textes 96 à 105

Les textes 96 à 105 ont rejoint le corpus : **105/105 justes**, 899/899 personnes, 1034/1034 détails, aucune personne en trop. Deux attendus corrigés : 103 (« Mrs Brown » seul : nom ou prénom, non saisi, comme « Madame Martin ») et 105 (grand-oncle sans branche : signalé, D2).

Règles ajoutées :
1. **Tests génétiques** : négation avant le gène (« négatif pour », « n'est pas porteuse du », « has not inherited ») ou après (« non retrouvé », « was not detected », « absente ») ; « testée négative pour BRCA1 et BRCA2 », « pas de mutation BRCA1 ni BRCA2 » : chaque gène ; D26, D28.
2. **Fratrie d'un parent** : « une des sœurs », « le frère », « one of the sisters » après la fratrie de la mère ou du père : la tante ou l'oncle, plus le frère ou la sœur du cas index.
3. **Dates** : D27 ; « DOB ».
4. **Anglais** : « passed away », « dx 47 », « @ 45 », « when she was 38 », « ages 15 and 12 », « Her mother, 72, », « alive and well at 72 », « now 84 », « a healthy 4-year-old daughter », « a full brother », « two paternal half-brothers », « 2 maternal aunts », « her mother's mother », « Sis », « Bro », « This 6-year-old boy », « 12 weeks pregnant », « Ms. » (le point ne coupe plus la phrase), « had it at 60 ».
5. **Négations** : « does not have breast cancer », « denies any cancer history », « no family history of cancer ».

Non-régression : 1082 textes et extraits (corpus, fixtures, corpus HPO, textes des tests), en français et en anglais. Hors 96 à 105, seuls changent les quatre où une date anglaise ambiguë est maintenant signalée (14, 44 et deux extraits). Appliqués deux fois (D4) : aucun changement nouveau.

Limites (textes anglais écrits après les règles) : « in his 60s » (âge non lu), « dec 50 », « my nan » sans côté, « Her mother does not carry the variant » (le gène n'est pas répété, rien n'est saisi).

### 22/12/2026, textes 106 à 150 : 45 vignettes anglaises, mesurées avant correction

Vignettes fournies par l'utilisateur (oncogénétique, prénatal, neurodéveloppement, neurologie ; compte rendu, note, appel, copie de PDF), inventées. Attendus écrits avant de lancer le parseur. Mesure (master `d0bb3f2`) : **0/45 justes** ; personnes 212/301 (70 %), détails 156/408 (38 %), **44 personnes en trop**, signalés 2/20.

| Gravité CanRisk | Textes (exemples) | Lecture | Signalé |
|---|---|---|---|
| Mauvaise personne | 116, 118, 121, 124, 126 | « Father's two brothers both had prostate cancer » : deux frères du cas index ; famille du conjoint donnée au cas index ; « the mother », « the father » d'un couple : ses parents | non |
| Personne ou maladie en trop | 106, 113, 119, 133, 141, 150 | « hereditary breast and ovarian cancer assessment » : un cancer de l'ovaire ; « Paternal sister (aunt) » : une sœur ; « 2 kids: girl 18, boy 15 » : quatre enfants | non |
| Résultat génétique perdu | 109 | « c.5266dupC BRCA1 positive », « BRCA1 pos » | non |
| Cancer perdu | 107, 114 à 117 | BC, OC, CRC, RCC, DCIS | non |
| Âge perdu | presque tous | « (47, healthy) », « Dad 31 », « (22, 19) », « dec. 61 », « in his 50s » | non |
| Cas index perdu | 107, 110, 111, 115, 125, 150 | « Pt Sarah M. (38yo F) », « 35yo F presenting with… » | en partie |

Attendus corrigés après la mesure : 118 (année de naissance du fils en plus), 121 et 124 (sexe du fœtus en commentaire ; jumeaux non notés, la colonne Option ne prenant qu'une valeur), 127 (la grossesse est placée avec le nouveau conjoint, au lieu d'être signalée), 143 (« myotonia » accepté), et 97 (« mastectomy » en commentaire, comme en français).

### 22/12/2026, après correction

**170/170 justes** (textes 01 à 170), 1359/1359 personnes, 1656/1656 détails, aucune personne en trop, 47/47 signalés.

Mesure sans biais : deux lots de dix textes de contrôle inventés, écrits avant d'être passés dans la version corrigée. Du premier coup : 151 à 160, 8/10 justes (détails 97/99 ; master 43/99) ; 161 à 170, 6/10 justes (détails 100/111 ; master 46/111) ; aucune personne en trop. Écarts corrigés ensuite, et textes ajoutés au corpus. Un seul détail d'attendu assoupli (168, l'âge de l'accident dans le commentaire).

Règles ajoutées :
1. **`englishNotes`** : un texte reconnu comme anglais est réécrit avant la lecture (positions du texte d'origine gardées, pour les libellés et les passages signalés). Un texte français n'y passe jamais.
2. **Âges** : juste après un apparenté (« (71, alive) », « Dad 31 »), en liste (« (22, 19) », « 47 and 41 »), avec le sexe (« 38F, 35M, 32F ») ; décennies (D9) ; « first at 45, second at 52 » ; « 38yo M. Father… » : « M. » est le sexe, pas « Monsieur ».
3. **Qui** : le cas index sans mot « patient » ; famille du conjoint signalée en entier ; « His mother » quand le cas index est une femme : signalé ; « Father's two brothers » ; enfants nommés entre parenthèses ; demi-fratrie « with a previous partner ».
4. **Grossesses** : D29, D32 ; « G1: 8w SAB », « SA1 (2019): 7w », « First pregnancy (2021) resulted in… », nouveau conjoint.
5. **Maladies** : sigles de cancers en majuscules, vocabulaire de neurologie, de neurodéveloppement et de prénatal sans verbe ; « testing for », « risk », « assessment » ne sont pas des maladies ; D30, D31.
6. **Dans les deux langues** : « Elle est décédée à 60 ans de son cancer du sein » après « un cancer du sein à 50 ans » : un seul cancer (avant, un second cancer du sein) ; « sa tante a eu… ; son fils a eu… » : le fils de la tante (avant, celui du cas index) ; « c.5266dupC » et « t(13;14) » ne coupent plus la phrase.
7. **Signes HPO** : ceux du fœtus et d'un apparenté non placé ne vont plus au cas index ; « mild cleft palate » et « Cleft palate » : une seule fois.

Non-régression : sur tous les textes du dépôt et leurs phrases prises une à une, les textes français ne changent que pour les deux corrections du point 6. Appliqués deux fois (D4), aucun des 170 textes ne change une personne déjà présente.

Limites : la famille du conjoint n'est pas dessinée ; les jumeaux d'une grossesse en cours ne sont pas notés ; « symptomatic », « tested positive » sans gène ne sont pas saisis ; l'ascendance ashkénaze n'est pas reprise dans CanRisk ; l'âge d'un nourrisson en mois n'est pas saisi.

### 22/12/2026, motif d'une IMG (D33)

Attendus des textes 63, 104 et 123 modifiés avant la correction (le terme et le motif en commentaire). « One TOP at 20w for fetal hydrops. Now 12w » : le motif va à l'IMG, et non à la grossesse en cours. `run.js` : une virgule entre parenthèses ne sépare plus deux détails dans un attendu. L'âge de la femme à l'IMG (« une IMG à 30 ans ») n'est pas repris : il n'est plus pris pour son âge actuel.

### 22/12/2026, textes 171 à 255 : l'anglais hors note abrégée

Question : la validation de l'anglais est-elle suffisante ? Mesurée avec des textes jamais vus (lettres britanniques, dictée sans ponctuation, récit de patient, tableau collé, fautes de frappe, années abrégées, demi-fratries racontées). Attendus écrits avant chaque passage. Chaque lot a été passé une fois, noté, puis corrigé, avant d'écrire ou d'ouvrir le suivant.

| Lot (premier passage) | Master `2c89ad1` : justes, personnes, détails | Version du moment : justes, personnes, détails | Personnes en trop | Textes avec un cancer mal placé |
|---|---|---|---|---|
| 171 à 190 | 4/20, 74 %, 58 % | – | 15 | 3 |
| 191 à 210 | 1/20, 74 %, 53 % | 5/20, 92 %, 85 % | 6 | 0 |
| 211 à 225 | 0/15, 71 %, 50 % | 2/15, 81 %, 70 % | 7 | 3 |
| 226 à 240 | 1/15, 67 %, 55 % | 4/15, 74 %, 79 % | 6 | 4 |
| 241 à 255 | 0/15, 84 %, 54 % | **4/15, 91 %, 79 %** | 3 | 1 (et un « cancer » sans organe inventé, 255) |

**La dernière ligne est l'estimation à retenir pour un texte anglais nouveau**, et non le score du corpus. L'anglais ne remplit pas les critères de sortie de bêta (§5 : 95 % des détails, aucune personne en trop).

Après correction : 254/254 justes, 1958/1958 personnes, 2439/2439 détails, 58/58 signalés. Le texte 254 (« as were his late mother and his maternal grandfather », enfants nommés dans une liste) reste dans `nouveaux/`, non corrigé. Attendu assoupli après la mesure : 213 (« was diagnosed at 57 », « had it at 49 », sans dire de quoi : signalé, non déduit).

Règles ajoutées, toutes pour un texte anglais :
1. **À qui renvoient « his » et « her »** : quand le possessif ne peut pas être celui du cas index, il est celui du dernier parent nommé (« Her father… four of his sisters » : tantes paternelles) ; après le mari, ou sans parent possible, le passage est signalé. « Father and his brother », « her mothers sister », « her aunt's son ».
2. **Grands-oncles et grandes-tantes** : « MGM's sister », « PGF's mother », « MGF's brother and sister ».
3. **Prénoms** : « to see Joanna Reeves, who is 39 », puis « Joanna's mother » ; « her sister Lily », puis « Lily has two sons » ; un prénom courant donne le sexe.
4. **Récit du patient** : « my mum », « my gran on my mum's side », « I'm 48 ».
5. **Dictée** sans ponctuation, nombres en lettres, « in her early forties » ; **tableau** collé avec ses titres ; **fautes** à une lettre près ; « b. 1957 ».
6. **Listes niées** : « No family history of X, Y or Z » ne donne aucune maladie.
7. **Fratries** : « one of five », « the youngest of six », « one of whom », « remarried and has two more children ».
8. « … two sons and had a miscarriage » : la fausse couche est celle de la mère (avant, celle des enfants ; aussi dans le texte 114).

Reste à faire avant de sortir de la bêta en anglais : relecture des attendus par un généticien anglophone, et 10 courriers réels passés en local (§5).

### 23/12/2026, textes 256 à 266 : comptes rendus d'hôpital français

Mesure sur un jeu que ni l'utilisateur ni l'auteur des règles n'ont écrit : [PARHAF](https://huggingface.co/datasets/HealthDataHub/PARHAF) (Health Data Hub, patients fictifs, comptes rendus rédigés par des internes, CC BY 4.0). 651 passages d'histoire familiale en ont été extraits. Chaque tirage prend au hasard une moitié d'histoires d'au moins trois mentions d'apparentés et une moitié de plus courtes ; les attendus sont écrits avant le premier passage. Les textes de PARHAF ne sont pas dans le dépôt ; 256 à 266 sont inventés dans le même style.

| Tirage | Master `57eb7d0` : justes, détails | Version du moment, premier passage | Ensuite |
|---|---|---|---|
| 1 (30 histoires, a servi à écrire les règles) | 10/30, 74 % | – | 26/30, 95 % |
| 2 (30, jamais lues) | 16/30, 67 % | 19/30, 78 % | 25/30, 95 % |
| 3 (24, jamais lues) | 14/24, 76 % | **21/24, 91 %** | 22/24, 97 % |

**Le chiffre à retenir est celui du premier passage du tirage 3.** Il vaut pour des histoires courtes de services hospitaliers, pas pour un courrier de génétique. Six textes du tirage 3 ont été écartés avant la mesure, car déjà vus. Dans le tirage 1, trois attendus ont été corrigés après la mesure (grands-parents créés avec une tante ou un oncle).

Âge du cas index, compte rendu entier collé : sur 296 comptes rendus qui n'ont pas servi à écrire les règles et où l'outil donne un âge, 0 faux ; avec master, 18 faux sur 297.

Règles ajoutées (français) :
1. **À la bonne personne** : « Père décédé d'un cancer du côlon à 81 ans, diabète chez la mère » : le cancer reste au père (avant, il allait à la mère) ; de même pour le cas index (« Patiente ayant eu un cancer du sein à 40 ans, cancer de l'ovaire chez sa mère ») ; « la mère de sa mère » est la grand-mère ; les enfants d'un cousin ne sont pas ceux du cas index.
2. **« il y a 8 ans »** : « il » n'est personne. Avant, 8 ans devenait l'âge du patient, ou son âge au décès avec « (mort du frère) ».
3. **D34, D35** ; « maladie de Raynaud », « syndrome de Marfan » (nom à majuscule) ; adjectifs (« asthmatique », « diabétique de type 2 ») ; rhumatologie, allergies, thromboses.
4. **« Décès d'un oncle paternel d'une insuffisance respiratoire »**, « mort du frère ».
5. **« BRCA 1 »** avec une espace ; « fils de suture » ; le même cancer au même âge dit deux fois : un seul.

Reste : l'âge en mois, les mutations hors des gènes de l'outil (« facteur V de Leiden »), « cancer colon 55 ans oncle » (l'apparenté écrit après), « une tante et le grand-père maternels », deux mentions du même frère (« le frère… le frère aîné »).

### 23/12/2026, textes 267 à 296 : cas publiés (anglais des articles)

Départ : dix extraits fournis par l'utilisateur avec leur arbre attendu en JSON (un article de PMC, cinq extraits de cas ou de supports publiés, quatre textes de synthèse). Dans le dépôt, 267 à 272 en sont des versions réécrites (noms et âges changés, structure gardée) ; 273 à 276 sont les textes de synthèse, tels quels. Les dix textes d'origine, passés en local, donnent les mêmes scores. Puis deux lots de contrôle inventés dans ce style, attendus écrits avant le premier passage ; le second a été écrit avant de corriger le premier, et ouvert après.

| Lot (premier passage) | Master `58d73a7` : justes, personnes, détails, en trop | Version du moment |
|---|---|---|
| 267 à 276 (ont servi à écrire les règles) | 1/10, 38/52, 32/59, 7 | – |
| 277 à 286 (contrôle 1) | 2/10, 45/54, 45/67, 3 | 4/10, 51/54, 53/67, 1 |
| 287 à 296 (contrôle 2) | 2/10, 43/57 (75 %), 38/66 (58 %), 5 | **4/10, 53/57 (93 %), 53/66 (80 %), 1** |

**La dernière ligne est l'estimation à retenir pour un cas publié nouveau.** Après correction : 295/295 justes. Attendus corrigés après la mesure, pour un libellé seulement : 270 (« cousin » et non « first cousin »), 286 (« (55) » et non « (55 ans) »).

Erreurs silencieuses corrigées (gravité CanRisk) :
1. **Mauvaise personne** : « Her mother and her sister had breast cancer » donnait le cancer à une tante maternelle, et non à la sœur (de même « His father and his brother ») ; la maladie des apparentés comptés par degré allait au cas index ; une sœur nommée deux fois comptait pour deux ; « Clara's mother had two sisters » donnait des tantes au lieu de grands-tantes ; « One individual… died at 44 » et les anomalies d'un enfant mort-né allaient au cas index.
2. **Âge faux** : « died 14 months later » donnait 14 ans au décès ; « a 33-year-old woman and her 35-year-old husband », 35 ans à la patiente ; « at ages 34 and 38, respectively », le second âge pris pour l'âge actuel.
3. **Perdu** : numéros « (III-2, III-3) » ; « His two sisters and mother have… » ; « Neither of the proband's two children » ; « diagnosed at 40 » dans une famille dont la maladie est dite au début ; « terminated at 21 weeks for… » ; « two stillbirths at 30 and 32 weeks » ; « hemophilia A » lu « hemophilia ».

Non-régression : 2050 textes et phrases du dépôt comparés à master ; aucun texte français ne change. Deux textes anglais entiers changent (231 : prénoms des parents ; 246 : « similar symptoms » saisi, D38), et 10 phrases isolées (surtout le prénom du cas index, en plus). D4 : aucun des 326 textes appliqués deux fois ne change une personne déjà présente.

Reste : le mode de transmission n'est ni déduit ni saisi ; l'âge en jours ou en mois au décès n'est pas saisi ; un cousin sans branche est signalé (D2) ; le texte 254 reste dans `nouveaux/`.

### 23/12/2026, d'où vient chaque information

`planFamilyText` donne, pour chaque détail de l'aperçu, les mots où il a été lu (`lines[].sources`), et pour chaque personne les endroits où elle est nommée (`lines[].at`). Dans l'outil, un clic les sélectionne dans le texte. La lecture ne change pas : 3 871 lectures (textes du dépôt et leurs phrases, avec et sans signes HPO) identiques à master.

Rien à écrire pour une nouvelle règle de `attributes()` : ce qui change au moment où une règle met ses mots dans `used` vient de ces mots (`track`). `settleSources` corrige ensuite un endroit qui ne contient pas l'âge ou l'année donnés (tableaux dont les colonnes sont lues dans un autre ordre, âge en lettres, décennie). Vérifié par `../free_text_places.js`.

Mesure (corpus et fixtures) : 2 811 détails, 2 sans endroit, hors « homme » et « femme » (déduits). Limites : la date d'une intervention prise comme date du diagnostic (D25) n'est pas toujours montrée avec le cancer ; « Sœur » et « Sœur2 » d'une même fratrie comptée montrent les mêmes mots.

### 27/12/2026, consultations simulées dans l'outil

Un courrier inventé (297) et une vingtaine de tournures, passés par un navigateur comme le ferait un médecin. Master `12f3b29` se trompait sans le signaler :

1. **Mauvaise personne** : « un frère de 48 ans, père d'un garçon » donnait un fils au cas index ; « son oncle maternel, père de 3 filles, a eu un cancer du côlon à 50 ans », trois filles du cas index atteintes, et rien à l'oncle ; « le grand-père paternel et deux de ses frères », deux frères du cas index ; « Mère de deux enfants, elle consulte pour un cancer », le cancer à la mère.
2. **Âge ou décès faux** : « K sein D 47 ans, K sein G 60 ans », décédée à 47 ans ; « à 47 puis 60 ans », « droit à 50 ans puis gauche à 62 ans », le second âge pris pour l'âge actuel.
3. **Perdu** : « il y a 10 ans » ; « mort-né » d'un frère nommé (D11 : option MFIU sur sa ligne) ; jumeaux monozygotes écrits dizygotes quand le sexe du cas index vient de la famille par défaut.

Règles : l'enfant après « père de », « mère de » est à l'apparenté cité juste avant, et la suite de la phrase parle de cet apparenté ; « père de 5 enfants » dit du père ou d'un grand-parent est signalé, car le cas index ou son parent peut être compté. Vrais jumeaux de sexes différents : signalé. « et deux de ses frères » n'est lu ainsi qu'après un parent, un grand-parent, un oncle ou une tante.

L'année du diagnostic écrite dans le courrier est gardée (`<maladie>_diagnosis_year`) pour l'histoire clinique.

Mesure : 296/296 textes justes. Non-régression : 5 049 textes et phrases du dépôt, en français et en anglais, comparés à master ; deux seulement changent, tous deux sur un jumeau monozygote. D4 : les 23 textes nouveaux appliqués deux fois ne changent personne.

### 27/12/2026, suite : D44 à D47 (texte 298)

Master `29fe67d` se trompait sans le signaler, en plus des trois points laissés au passage précédent :

1. **Résultat génétique inversé** : « non porteuse du variant familial de BRCA2 » donnait BRCA2+.
2. **Personnes en trop** : « elle n'a pas de sœur », « ni frère ni sœur » ajoutaient une sœur, un frère.
3. **Âge faux** : « sa mère et sa sœur ont eu un cancer du sein à 45 et 38 ans » donnait 45 ans aux deux (juste quand les âges montaient, et en anglais).

Mesure : 297/297 textes justes ; 16 attendus complétés (récepteurs, enfant unique), aucun détail retiré. Non-régression : 5 155 textes et phrases comparés à master ; les seuls changements viennent de ces règles, relus un à un. D4 : 24 textes appliqués deux fois ne changent personne.

Reste : « Fils unique, 30 ans. » et « Aucun frère ni sœur. », sans sujet, ne sont pas repris.

### 27/12/2026, deuxième série de consultations simulées

Un courrier inventé (299) et dix tournures. Master `29fe67d` se trompait sans le signaler :

1. « Elle a 3 filles, dont l'aînée a eu un cancer » : les trois filles atteintes. De même « dont le plus jeune », « dont le cadet ».
2. « Sa tante maternelle a eu un cancer du sein à 47 ans et sa fille un cancer de l'ovaire à 41 ans » : le cancer de l'ovaire à la fille du cas index. De même « sa sœur a eu… et son fils… », « la fille de cette tante ».

Règles : le rang (« l'aînée », « la plus jeune », « le second ») désigne une personne du groupe, d'après les âges donnés juste avant, sinon dans l'ordre ; « et la plus jeune » n'est lu qu'après « dont l'aînée ». « et sa fille », « et son fils » après ce qui est dit d'un seul apparenté (sœur, frère, oncle, tante) est son enfant ; après deux apparentés cités (« son frère…, sa sœur… et sa fille… »), ou sans rien entre les deux (« sa sœur et sa fille vont bien »), c'est l'enfant du cas index, comme avant ; après la mère ou le père aussi.

« décédé d'un X » est gardé (`death_cause`) pour l'histoire clinique, qui n'écrit plus de cause de décès que personne n'a donnée.

Mesure : 297/297 textes justes. Non-régression : 17 542 lectures (textes, phrases et chaînes des tests, en français et en anglais) comparées à master ; un seul texte change (67, « deux fils de 20 et 22 ans dont l'aîné est suivi en cardiologie »), sans différence dans l'aperçu.

### 28/12/2026 : D48 à D50 (texte 300)

Master `ef87780` se trompait sans le signaler :

1. **Cancer perdu** : « Mère CCI sein 55 ans » donnait une maladie « CCI » et 55 ans comme âge actuel ; « Mère : CLI sein G 55 ans » seulement l'âge. De même « CCIS ».
2. **Âge au diagnostic pris pour l'âge actuel** : « carcinome canalaire in situ 48 ans », « cancer du sein (CCI) à 50 ans ».
3. **Personne perdue** : « Tante mat x2 » n'ajoutait qu'une tante, et « sœur x2 » qu'une sœur.

Mesure : 299/299 textes justes ; un attendu complété (115, « DCIS » en commentaire). Non-régression : 18 070 lectures comparées à master ; les textes qui changent parlent tous d'un carcinome canalaire, et seul le 115 change dans l'aperçu.

Reste : un âge sans « ans » suivi d'une virgule est perdu (« Mère K sein 45, sœur K sein 40 » : l'âge de la mère).

### 28/12/2026 : consultations hors oncogénétique (textes 301 à 320, D51 à D56)

Vingt courriers inventés de génétique générale : Huntington, X fragile, Duchenne, cardiomyopathie, translocation, clarté nucale, Steinert, surdité, Marfan, NF1, retard de développement, amyotrophie spinale, hémophilie, polykystose, trisomie 21, épilepsie, Ehlers-Danlos, CADASIL, mucoviscidose. Les onze premiers (301 à 311) ont été mesurés avant correction sur master `80de3c7` : 0/11 juste, 67/98 détails. Erreurs qui n'étaient pas signalées :

1. **Mauvaise personne** : la maladie d'un test présymptomatique donnée au consultant ; « Garçon de 5 ans adressé pour » lu comme un fils du cas index ; « le père du fœtus » lu comme le père de la patiente ; « Deux sœurs, l'une atteinte, l'autre… » : les deux atteintes ; les fausses couches de la mère d'un nouveau-né données au nouveau-né.
2. **Âge faux** : « 85 CGG » lu 85 ans, « t(11;22) » lu 11 ans, « début des symptômes à 45 ans » et « dialysée depuis l'âge de 52 ans » pris pour l'âge actuel, « 2 filles 22 et 19 ans » : 22 ans aux deux.
3. **Maladie perdue ou inventée** : « atteinte depuis l'âge de 50 ans » donnait une maladie « depuis l » ; « myopathie de Duchenne » devenait « myopathie » ; « son père est atteint », « conductrice », « dystrophie myotonique de Steinert », « perdu un enfant » n'étaient pas lus.
4. **Cas index** : âge et sexe perdus (« Femme de 35 ans suivie pour… », « Adolescente de 15 ans », « il » après un prénom seul).

Mesure : 319/319 textes justes. Non-régression : master et la branche comparés sur les textes, les phrases et les chaînes des tests d'avant ; les quelques lectures qui changent sont relues une à une (variant sans porteur désormais signalé, âge du conjoint repris, nom complet d'une surdité).

Reste : un courrier au sujet de deux enfants à la fois (« Deux frères de 10 et 7 ans, suivis pour… ») les ajoute comme frères d'un cas index vide.

### 28/12/2026 : D57 à D59 (texte 321)

Master `80de3c7` se trompait sans le signaler :

1. **Cancer donné à toute la fratrie** : « deux sœurs : l'une a eu un cancer du sein à 44 ans, l'autre va bien » donnait deux sœurs atteintes (juste après une virgule, faux après « : »).
2. **Mauvaise personne** : « Un oncle maternel a deux filles » donnait deux filles au cas index (« Son oncle… » était juste).
3. **Cancer perdu** : « Mère : sein 45 ans » ne donnait que 45 ans, âge actuel.

Mesure : 320/320 textes justes, après fusion des textes 301 à 320. Non-régression, avant cette fusion : 8 254 lectures (textes, lignes, phrases et chaînes des tests, en français et en anglais) comparées à master ; quatre changent, sur deux bouts de phrase (« prostate à 71 ans. » seul est maintenant signalé).

Reste : voir la fin de la partie suivante.

### 28/12/2026 : D60 à D62 (texte 322)

Master `ca9a84f` se trompait sans le signaler :

1. **Résultat génétique à la mauvaise personne** : « porteuse du variant BRCA2 identifié chez sa mère » ne donnait rien à la patiente ; « n'est pas porteuse du variant BRCA2 identifié chez sa mère » donnait la mère **négative**.
2. **Maladie à la mauvaise personne** : « Neveu (fils de la sœur) : cancer du pancréas à 39 ans » donnait le cancer à la sœur ; « (fils de la sœur décédée) » donnait le neveu décédé ; « Nièce, fille du frère » donnait une fille au cas index. « Nephew (son of her sister) » de même.
3. **Âge faux** : « Sa mère a 80 ans, HTA » donnait une HTA à 80 ans et pas d'âge actuel ; de même pour un cancer.

Mesure : 321/321 textes justes. Non-régression : 8 774 lectures d'avant (textes, lignes, phrases et chaînes des tests, en français et en anglais) comparées à master, aucune ne change.

Reste : « Les enfants de sa sœur décédée ont 20 et 22 ans » (âge donné à la sœur, enfants non ajoutés) et « Les deux fils de son frère » (donnés au cas index) ; « HTA à 60 ans, 80 ans » lu comme deux HTA ; « la même mutation que sa mère », « héritée de sa mère » (rien chez la mère, non signalé) ; « Porteuse BRCA2. » seul après la phrase d'un apparenté (perdu) ; fausse couche racontée dans la fratrie d'un enfant ; ascendance ashkénaze.

### 28/12/2026 : D63 à D68 (textes 323 à 340)

Douze courriers inventés de génétique générale, passés dans l'outil comme le ferait un médecin (323 à 334), puis un lot de contrôle dont l'attendu a été écrit avant le premier passage (335 à 340). Master `9fc4b87` se trompait sans le signaler :

1. **Mauvaise personne** : « Garçon de 6 ans, TSA… Mère, 36 ans » lu comme un fils du cas index ; « Tante maternelle, 40 ans, …, un fils de 10 ans » et « Sœur, 40 ans, cancer du sein à 38 ans, un fils », le fils au cas index ; « La mère, 27 ans, G3P2 », deux enfants au nouveau-né ; « Monsieur est porteur… Sa sœur est atteinte de mucoviscidose », la sœur à Madame ; « Le frère de Monsieur a un fils atteint », un fils atteint au couple ; « Le père de sa conjointe a une hypertension », l'hypertension à la conjointe ; un signe HPO d'un enfant non placé, au cas index.
2. **Cas index perdu** : « Enfant Yanis, né le… », « La petite Lina MOREL », « Nouveau-né garçon, J5 », « Enfant issu d'un don de sperme, 4 ans » : ni sexe ni âge, et « Madame » dans l'histoire clinique.
3. **Une maladie pour un nom** : « Femme de 26 ans, MELAS » s'appelait MELAS ; de même TSA.
4. **Maladie en trop** : défibrillateur, ECG normal, délétion d'une conductrice.

Mesure du lot de contrôle, premier passage : 2/6 textes justes, aucune personne fausse, 1 détail perdu (« sourd lui aussi »), 2 en trop (« délétion de SMN1 », « ECG normal »). Un attendu corrigé pour un libellé (337, « Cousin(e) »). Master sur ces six textes : 0/6, avec une erreur de personne ou un cas index perdu dans chacun. Après correction : 339/339 textes justes.

Attendus complétés (aucun détail retiré) : 302, 308, 309, 311 ; libellé seul : 61, 314.

Non-régression : 5 300 lectures d'avant (textes, lignes, phrases et chaînes des tests) comparées à master ; 45 changent, relues une à une : 21 de libellé (D66) ou d'ordre, 11 gagnent un détail ou le rendent à la bonne personne, 13 signalent un passage qui ne l'était pas ou le citent en entier.

Reste : la famille du conjoint n'a pas de place dans l'arbre ; « Son premier enfant, issu d'une première union » est signalé, non ajouté ; « Ses parents sont cousins germains » est signalé (D3), la case « Consanguins » reste à cocher ; « Il a une sœur » d'un homme qui n'est pas le cas index, hors du courrier d'un couple.

### 28/12/2026 : D69 à D74 (textes 341 à 348)

Huit courriers inventés de génétique générale, l'attendu écrit avant le premier passage. Master `ccbc1df` : 1/8 juste (348), aucune personne fausse, mais 12 détails sur 50 perdus ou faux. Sans le signaler :

1. **Âge faux** : « Sa mère est atteinte (cataracte à 40 ans, myotonie) » donnait une mère de 40 ans à un patient de 41 ans.
2. **Atteint perdu** : « son frère jumeau aussi », « sa tante, 60 ans, également » ; « un tableau similaire » chez une sœur décédée.
3. **Type et mutation perdus** : « amyotrophie spinale de type 1 », « dystrophie myotonique de type 1 », « mutation F508del ».
4. **Décès néonatal** sans âge ; « Enfant Maël, 9 mois, adopté » : fille.

Signalé, maintenant saisi : une maladie seule dans une phrase (D72).

Deux attendus corrigés après la mesure, sans rapport avec les règles : le sexe féminin d'un cas index n'est pas affiché (346, 347). Attendus complétés : 48 (« à la naissance »), 317 (les deux maladies de la sœur, D70). Libellé : une maladie en tête de phrase s'écrit sans majuscule, pour une seule couleur dans la légende.

Non-régression : 3 043 lectures (textes, lignes, phrases et chaînes des tests) comparées à master ; 10 changent, relues une à une : 7 de majuscule, 3 gagnent un détail.

Reste : « Il a deux enfants de deux unions différentes » donne un seul conjoint ; « Sa mère est décédée d'un cancer, sa sœur aussi » est signalé (D69).

### 29/12/2026 : D75 à D80 (textes 349 à 364)

Dix textes inventés (349 à 358) sur les chirurgies, le MMR / MSI et les polypes, l'attendu écrit avant le premier passage, puis six de contrôle (359 à 364), passés une fois les règles écrites. Une ligne `= Personne: …` de l'attendu donne ce qui est enregistré dans la partie Oncogénétique, dit comme dans l'histoire clinique.

Master `46ba112` : 0/10 texte juste, 76 détails sur 130, aucune personne fausse. Sans le signaler :

1. **Chirurgie non faite écrite comme faite** : « a refusé la mastectomie prophylactique », « souhaite une mastectomie », « declined a prophylactic mastectomy ».
2. **Résultat de la tumeur lu comme constitutionnel** : « IHC : MLH1 +, PMS2 +, MSH2 -, MSH6 - » donnait MLH1+, PMS2+, MSH2-, MSH6-.
3. **Perdu** : MSI ou MSS, protéines conservées, BRAF, méthylation, nombre de polypes, chirurgie datée dans une phrase sans sujet, « bilateral », « left », « BSO ».
4. **Maladie en trop** : « tumeur MSS », « perte de MSH6 », « tumour was MSI-high ».

Contrôle, premier passage : aucune personne fausse, aucun résultat faux ; un âge au diagnostic perdu avant « : perte de… » (364), « non porteuse » sans gène parce que l'IHC en nommait d'autres (364), « une dizaine d'adénomes » écrite comme une maladie (359), un nombre d'adénomes perdu (362) : corrigés. 4/6 justes après correction. Reste 360 et 361, dans `nouveaux/` : « Pte 52 ans, BRCA2+. K sein D 44 ans : … » et « Monsieur X, 50 ans. Cancer du rectum à 49 ans. », signalés comme avant.

Attendus corrigés après la mesure : libellés de l'aperçu (350, 351, 356, 358 : les mots de l'onglet, en français même pour un texte anglais), grands-parents créés pour une tante (349, 354, 355, 364), « BRAF muté » sans V600E (358), âge d'une prostatectomie (363). Attendus complétés, aucun détail retiré : 113, 253, 297 (la mastectomie de la sœur n'était pas lue), et les lignes `=` de 78, 82, 83.

Corpus : 361/361. Non-régression : 6 264 lectures (textes, lignes, phrases et chaînes des tests) comparées à master ; hors des nouveaux textes, 16 changent, relues une à une : 13 gagnent un détail, 3 ne changent que l'ordre. Des phrases d'essai ont aussi servi à corriger les négations (« La mutation BRAF V600E n'a pas été retrouvée », « Il n'a pas été retrouvé de perte d'expression »), gardées dans `free_text.js`. Chaque texte appliqué deux fois n'ajoute ni chirurgie, ni tumeur, ni polype (D4).

Reste : le but « traitement » n'est écrit que si la raison suit la chirurgie ; « cancer du côlon, hémicolectomie à 51 ans » ne donne pas d'âge au cancer.

### 29/12/2026 : D81, et une régression de D77

Un résultat écrit entre le cancer et son âge (« cancer du côlon MSI à 50 ans », « avec perte de MSH6 à 50 ans », « (MSI) ») faisait perdre le cancer, et l'âge au diagnostic devenait l'âge actuel. Aucun texte du corpus ne le montrait : les résultats y suivent toujours l'âge. Ces mots sont maintenant lus, puis effacés pour les autres règles.

Vérifié en ajoutant un résultat avant l'âge partout où un texte du corpus ou des tests s'y prête (1 259 ajouts) : 1 030 changeaient le reste de la lecture dans `33961aa`, 526 avant D77 (`46ba112`), 8 maintenant (parenthèses dans des parenthèses, deux virgules de suite). Ce test est dans `free_text.js`.

Non-régression : 6 326 lectures comparées à `33961aa`, seules changent les phrases des nouveaux tests.

### 29/12/2026 : D82, D83 et chirurgies au participe (textes 365 et 366), avant la 0.7.0

Trois erreurs non signalées, déjà présentes en 0.6.0, trouvées avec douze courriers inventés :

1. **Âge actuel faux** : « cancer du sein à 48 ans, récidive à 55 ans » donnait 55 ans à la personne, et cet âge partait dans le fichier CanRisk. De même « métastases à 55 ans », « sans récidive à 5 ans » (une mère de 5 ans).
2. **Chirurgie perdue, son âge pris pour l'âge actuel** : « mastectomisée à 45 ans ». « Mastectomisée », « hystérectomisée », « ovariectomisée »… vont dans les chirurgies ; « thyroïdectomisée à 45 ans » en commentaire.
3. **Personne mal placée** : « Sa fille de 36 ans est BRCA2 négative, son fils de 33 ans… » donnait un petit-fils de 33 ans (D83).

Vérifié en ajoutant « , récidive à N ans » après chaque cancer du corpus suivi de son âge (127 ajouts) : 85 changeaient le reste de la lecture avant, 3 maintenant (une liste de personnes ou d'âges après un seul cancer : « chez son père à 52 ans et chez sa GMP à 81 ans »). Ce test est dans `free_text.js`.

Non-régression : 9 844 lectures (textes, lignes, phrases et chaînes des tests) comparées à `3aba0ac` : aucune ne change.

Reste : « Sa fille va bien, son fils est épileptique », sans âges, donne un petit-fils ; « Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans. » perd le décès sans le signaler (corrigé, D84) ; « d'un accident » est écrit comme une maladie.

### 29/12/2026 : D84, le décès dans une phrase à part (textes 367 et 368)

« Sa mère a eu un cancer du sein à 48 ans. Décédée à 57 ans. » : le décès était perdu sans être signalé (signalé seulement avec une cause). Il l'était aussi après un point-virgule, dans « Est décédée… » (« Est » pris pour un prénom), « Died at 57. ». De plus :

1. « DC à 57 ans », « DC en 2015 » n'étaient jamais lus, même dans la phrase.
2. « Décédée à 57 ans de ce cancer », « des suites de son cancer » ajoutait un second cancer, sans organe : c'est celui déjà dit.

Vérifié en ajoutant « Décédé(e) à 97 ans. » après chaque phrase du corpus (731 ajouts) : jamais donné à deux personnes ; 4 ne sont ni placés ni signalés (après « Mr. », « Ms. », et deux phrases anglaises sur la famille). Non-régression : aucun texte du corpus ne change.

Reste : « Âgée de 70 ans. », « Née en 1950. », dans une phrase à part, sont perdus sans être signalés ; « Porteuse d'une mutation BRCA1. », « Cancer de l'ovaire à 60 ans. » sont signalés, non saisis. « Her brother and sister are well. » n'ajoute personne.

### 30/12/2026 : ce que l'aperçu demande de vérifier (`js/free-text-check.js`)

Aucune règle de lecture ne change. L'aperçu montre deux choses de plus :

1. **Mots du texte non repris** : âge, date, parenté (sauf père et mère), maladie, décès ou gène que ni l'aperçu ni les passages « non ajoutés » ne citent. Écartés : ce qui est nié, une durée, un âge juste après la date de naissance, une date sans « né », « décédé » ou « diagnostiqué », « risque de ».
2. **Enfants du cas index, à confirmer** : la phrase où chacun a été lu, et une case à cocher avant l'ajout. Pas pour une grossesse ou une perte, ni pour un enfant déjà dans le tableau.

Mesure sur les 365 textes : 68 passages « non repris », 305 textes (84 %) sans aucun ; confirmation demandée dans 121 textes (33 %).

Ce que cela aurait montré : 70 textes (297 et suivants) relus avec la version du parseur d'avant leur correction, comparés à la lecture d'aujourd'hui. 142 écarts n'étaient pas signalés, une fois retirés 32 écarts de libellé ou de précision (tri à la main).

| | Écarts |
|---|---|
| Montrés par « Mots du texte non repris » | 45 |
| Perdus, toujours sans signalement (MMR, récepteurs, « aussi », « atteint »…) | 37 |
| Lus, mais mal : personne ou valeur fausse | 60 |

Dans 30 de ces 60 écarts, la personne est fausse, dont 22 fois un enfant donné à tort au cas index : c'est ce que vise la confirmation. Ces textes sont inventés, souvent pour viser un défaut : ces parts ne sont pas celles de vrais courriers.

Reste : 317 (épilepsie débutée à 8 mois) et 328 (cataracte de la mère, opérée à 25 ans) sont comptés justes alors que ces mots sont perdus ; ils sont maintenant montrés, les attendus sont à compléter avec la règle.

### 30/12/2026 : courriers de consultation (textes 369 à 377, D85 à D91)

Quatre courriers fournis par l'utilisateur, relus à la main puis réécrits (369 à 372), et cinq textes inventés sur les mêmes défauts. Écrits avant toute correction ; les attendus ont ensuite été corrigés pour des libellés de l'aperçu, des grands-parents créés et un âge, et les maladies de 369 à 372 changées.

Avant, sur les quatre courriers : 96 personnes sur 109 retrouvées, 15 en trop, et 12 enfants donnés au cas index au lieu de 5. Les causes :

1. **Enfants d'un autre donnés au cas index** : « Fratrie de : Jean né en… (4 enfants dont…) », sans nombre ; un prénom repris dans la phrase suivante (« Bertrand a… et a 2 fils. ») ; la même fille citée deux fois ; des enfants nommés dans une parenthèse jamais fermée.
2. **Famille du conjoint donnée aux parents du cas index** : âge au décès, leucémie, cancer du sein ou du poumon.
3. **Cancer inventé** : « Indemne de tout cancer » ; le motif de la consultation compté comme un second cancer du sein.
4. **Maladie des parents donnée aux enfants** : tout ce qui suit « (2 enfants) ». Trouvé en essayant des variantes, pas dans les courriers.
5. Mots pris pour des maladies (« présente à la consultation », « identifiée chez sa mère »), âges décalés (goitre) ou perdus (« 60aine »), « nées en 1971 et 1973 » donnant deux fois la même année.

Les neuf textes passent dans le corpus. Non-régression : 4 416 lectures (textes, lignes, phrases et chaînes des tests) comparées à `c8e0042` : 7 changent, relues une à une. Cinq gagnent un détail ; deux sont des morceaux de phrases sorties de leur texte, où un enfant né avant son parent supposé est maintenant signalé.

Reste : « malformation biliaire depuis la naissance », « problèmes intestinaux », « problème prostate » ne sont pas lus (le premier seulement est montré dans les mots non repris) ; un cancer du rectum est écrit « cancer colon », faute de mieux dans la liste ; la famille du conjoint est à saisir à la main.

### 30/12/2026 : lignes datées de l'histoire personnelle (textes 378 à 380, D93 à D96)

Un courrier fourni par l'utilisateur, réécrit (378), et deux textes inventés sur les mêmes défauts, écrits avant toute correction. Avant : 0 texte juste sur 3, personnes 28/28, détails 39/49, signalés 1/2. Après écriture, un attendu a été corrigé : « mélanome de l'épaule » est écrit « mélanome », règle existante.

| Gravité | Défaut | Signalé |
|---|---|---|
| Cancer en trop | Le motif de la consultation et le même cancer daté comptés deux fois (sein et controlatéral), quand la ligne d'avant n'a pas de point final | non |
| Âge faux | Un cancer prenait l'âge de la ligne précédente (« 1997 (12 ans) … ») | non |
| Âge perdu | « 2024 octobre (44 ans) : … », « Mars 2009 (39 ans) : … » ; premier de deux cancers avec un seul âge | en partie |
| Maladie en trop | « Suspicion de … non confirmée » | non |
| Détail perdu | « carcinome de la joue et du cuir chevelu » : le second endroit ; récepteurs dits seulement dans l'histoire personnelle | non |

Cause des deux premiers : une ligne qui commence par un chiffre était collée à la précédente, comme une ligne coupée d'un PDF.

Non-régression : 8 477 textes (corpus et fixtures, entiers, par ligne, par phrase, et sans leurs points de fin de ligne, chaînes des tests) comparés à `0ede432` : 4 changent, relus un à un, tous en mieux.

Reste : l'âge d'un signe HPO (« nystagmus à 6 ans ») n'est pas repris ; « (pas d'enfant) » d'une sœur non plus.

### 31/12/2026 : le cas index est un apparenté (textes 381 à 385, D97 et D98)

Cinq textes inventés (tests ciblés). Avant : 0 texte juste sur 5, détails 26/33, signalés 0/3, sans aucune alerte.

| Gravité | Défaut | Signalé |
|---|---|---|
| Cancer donné à la mauvaise personne | « Sa sœur, cas index, a eu un cancer du sein à 38 ans », « Mère (cas index) : … » : donné à la personne vue | non |
| Résultat génétique faux | « variation identifiée chez le cas index, sa tante » ; « souhaite savoir s'il est porteur de la variation MSH2 » : la personne vue notée porteuse | non |
| Décès faux | « Le cas index a eu… Il est décédé à 44 ans. » | non |

Non-régression : 3 983 lectures (corpus et fixtures, entiers, par ligne, par phrase, chaînes des tests) comparées à `676dbcd` : 13 changent, toutes dans les cinq nouveaux textes.

Reste : après un apparenté non placé, « Sa cousine a eu un cancer du sein à 38 ans. Elle est décédée à 45 ans. » donnait encore le décès à la personne vue : voir ci-dessous.

### 31/12/2026 : « elle », « il » après un apparenté non placé (textes 386 à 388, D99)

Trois textes inventés (tests ciblés). Avant : 0 texte juste sur 3, personnes 10/10, détails 8/11, signalés 6/12, sans aucune alerte sur les six phrases perdues.

| Gravité | Défaut | Signalé |
|---|---|---|
| Décès faux | « Sa cousine a eu… Elle est décédée à 45 ans. », « Le père de son conjoint… Il est décédé à 58 ans. », « Her cousin… She died at 41. » : la personne vue notée décédée | non |
| Résultat génétique faux | « Une cousine maternelle… Elle est porteuse d'une variation BRCA2. » : la personne vue notée porteuse | non |
| Maladie donnée à la mauvaise personne | « Sa cousine… Elle a eu un cancer de l'ovaire à 50 ans. » | non |

Non-régression : 4 000 lectures (corpus et fixtures, entiers, par ligne, par phrase, chaînes des tests) comparées à `491c753` : aucune ne change.

Reste : « vue pour des antécédents familiaux de cancer du sein » donnait encore ce cancer à la personne vue : voir ci-dessous.

### 31/12/2026 : « vue pour des antécédents familiaux de… » (textes 389 et 390, D100)

Trouvé en écrivant le texte 388. Deux textes inventés (tests ciblés). Avant : 0 texte juste sur 2, personnes 10/10, détails 8/8 mais trois cancers en trop, signalés 1/2.

| Gravité | Défaut | Signalé |
|---|---|---|
| Cancer en trop | « vue pour des antécédents familiaux de cancer du sein », « adressée pour histoire familiale de cancer du sein et de l'ovaire », « seen for a family history of colon cancer » : ces cancers donnés à la personne vue | non |
| Cancer en trop | « sans antécédent familial de cancer » : un cancer donné à la personne vue | non |
| Maladie en trop | « a personal and family history of… » : une maladie « personal » | non |

Non-régression : 4 047 lectures (corpus et fixtures, entiers, par ligne, par phrase, chaînes des tests) comparées à la version précédente : 4 changent, relues une à une. Deux changent seulement d'ordre dans les passages signalés, une perd une maladie en trop (« family history of sudden death »), une signale un passage de plus.

Reste : « vue pour un cancer du sein familial » reste donné à la personne vue (peut être le sien) ; « antécédents familiaux de cancer du sein (mère à 50 ans, tante à 45 ans) » est signalé en entier, à saisir à la main.

### 31/12/2026 : l'enfant attendu et le sexe du fœtus (textes 391 à 396, D102)

Six textes inventés, attendus écrits avant la lecture. Avant : 0 texte juste sur 6, personnes 27/32, détails 33/45, 7 personnes en trop, signalés 0/1.

| Gravité | Défaut | Signalé |
|---|---|---|
| Personne en trop | « enceinte d'une fille », « attend des jumeaux », « pregnant with a girl » : un enfant déjà né en plus de la grossesse ; « sa sœur est enceinte d'un garçon » : un fils de la personne vue | non |
| Maladie donnée à la mauvaise personne | « fœtus masculin avec agénésie rénale » : à la personne vue | non |
| Perdu | « fœtus féminin », « sexe masculin » ; le terme écrit après l'enfant (« d'un garçon, à 24 SA ») ; « Grossesse en cours » en début de phrase | non |

Premier passage après la règle : 3 textes justes sur 6. Corrigés ensuite : l'anomalie dite dans la phrase de l'échographie (392), « is expecting twins » (396). Le texte 394 a été simplifié : « conductrice DMD » et « Frère DCD (Duchenne) », abrégés, ne sont pas lus et n'ont pas de rapport avec la grossesse.

Non-régression : 4 075 lectures (corpus et fixtures, entiers, par ligne, par phrase, chaînes des tests) comparées à la 0.9.0 : aucune ne change.

Reste : « enceinte de 6 mois » n'a pas de terme ; « Enceinte de 16 SA. Une fille. » donne une fille née (peut être son enfant) ; « grossesse gémellaire » ne donne qu'une grossesse ; l'anomalie du fœtus d'une apparentée est signalée ; le sexe après une IMG n'est lu qu'entre parenthèses.

### 01/01/2027 : personnes comptées puis décrites, prénom déjà donné (textes 397 à 404, D103 et D104), avant la 0.11.0

Trouvé avec huit courriers inventés, au contrôle d'avant la version. Attendus écrits après les premiers essais, vérifiés à la main. Avant : 0 texte juste sur 8.

| Gravité | Défaut | Signalé |
|---|---|---|
| Cancer donné à la mauvaise personne | « deux sœurs : Anne, 50 ans, cancer du sein à 45 ans, et Lise, 47 ans » : le cancer aux deux sœurs | en partie (« mots non repris ») |
| Maladie, résultat génétique donnés à la mauvaise personne | « Sa fille Lise a une épilepsie », Lise nommée avant : à sa sœur Anne ; « Her sister Mary had breast cancer » : à Jane | non |
| Âges faux | « trois enfants : Paul, 35 ans, Julie, 32 ans, et Marc, 28 ans » : 35 ans pour les trois ; « 3 frères : 50 ans, 48 ans, décédé à 20 ans » : trois décès à 20 ans | en partie |
| Personne perdue | « un enfant de 35 ans, un enfant de 32 ans » : le premier | en partie |

Non-régression : 4 670 lectures (corpus et fixtures, entiers, par ligne, par phrase, chaînes des tests) comparées à la 0.10.0 : 23 changent, 19 dans les nouveaux textes ; les 4 autres changent seulement de place dans le texte surligné.

Reste : une liste à puces sous « Trois enfants : » est signalée, pas répartie ; « (2001), (2003) » après les prénoms n'est pas lu ; en anglais, sans prénom ni « years old » (« 2 sisters, 45, healthy, and 42, breast cancer at 40 »), l'âge et le cancer sont encore donnés aux deux.
