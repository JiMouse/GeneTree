# Lecture des signes HPO dans un texte libre : plan de test

Objet : reconnaître les signes classiques (« syndrome pyramidal », « syndrome cérébelleux »…) dans un texte clinique. Moteur : `js/phenotype-core.js`. Dictionnaire : `data/hpo-expressions.txt`. Disciplines : neurologie, neurodéveloppement et DI, épilepsie, malformatif, prénatal.

## 1. Ajouter une expression
1. Ouvrir `data/hpo-expressions.txt`, trouver le signe (ou créer la ligne), ajouter l'expression après un « ; ».
2. `node tests/tool-page/phenotype_engine.mjs` : le code existe, le libellé est celui de HPO, aucune expression n'est donnée deux fois, chacune rend son signe.
3. `node tests/tool-page/hpo-corpus/run.mjs` : rien d'autre ne change.

## 2. Ajouter un texte
`NN-nom.txt` et `NN-nom.attendu.txt`. **Le dépôt est public : textes inventés uniquement.** L'attendu est écrit avant de lancer le moteur, une ligne par signe, par libellé anglais :

| Écriture | Sens |
|---|---|
| `+ Ataxia` | présent |
| `- Seizure` | exclu |
| `? Coarctation of aorta` | à vérifier par le clinicien |
| `r Seizure` | chez un apparenté |
| `A \| B` | l'un ou l'autre |
| `~ + A` | facultatif |
| `p + A` | faute de frappe : proposée « à vérifier » (§8), ou lue |

`node run.mjs -v 07` : détail d'un texte.

## 3. Méthode et résultats
Mesurer, corriger par des expressions ou des règles générales, puis mesurer sur des textes nouveaux. Signes justes :

| Textes | Ancien moteur | Premier passage du nouveau | Après correction |
|---|---|---|---|
| 01 à 12 (dictionnaire écrit en même temps) | 82/163 | sans valeur de mesure | 163/163 |
| 13 à 23 (nouveaux) | 62/139 | 101/139 (73 %) | 140/140 |
| 24 à 29 (nouveaux) | 43/73 | 58/73 (79 %) | 73/73 |

**Le chiffre à retenir pour un courrier jamais vu est celui du premier passage : environ trois signes sur quatre.** 100 % signifie seulement que le corpus protège des régressions. Les textes sont inventés par la même main que le dictionnaire : de vrais courriers donneront sans doute moins.

Attendus corrigés après mesure : 05 (DI du cousin facultative), 06 et 07 (signe HPO plus précis), 23 (cancer du sein de la mère oublié), 25 (sélectivité alimentaire : Feeding difficulties accepté), 28 (cavum septal absent : le code précis existe), libellés absents de HPO remplacés.

## 4. Règles du moteur
- Qualificatif intercalé : « retard **important** de langage ».
- Mots partagés : « syndrome pyramidal et cérébelleux », « communications interauriculaire et interventriculaire », « oreilles bas implantées, décollées ».
- Signe général et signe précis : « cardiopathie à type de CIA » donne la CIA ; « syndrome pyramidal avec Babinski » donne les deux.
- Négation propre au signe : « corps calleux non vu, hypotonie » n'exclut pas l'hypotonie.
- Mesures : voir §5.

## 5. Choix à valider par le clinicien
- C1 : « syndrome cérébelleux » → Ataxia (HP:0001251).
- C2 : « syndrome pyramidal » → Abnormal pyramidal sign (HP:0007256) ; « syndrome extrapyramidal » → Abnormality of extrapyramidal motor function (HP:0002071).
- C3 : « anasarque » → Hydrops fetalis, même hors contexte prénatal.
- C4 : « dyspraxie », « TDC » → Clumsiness.
- C5 : « fente » seule → Orofacial cleft ; « spasmes » seuls → Infantile spasms.
- C6 : QI seul → niveau de DI proposé « à vérifier » : 70-84 limite, 50-69 légère, 35-49 modérée, 20-34 sévère, < 20 profonde.
- C7 : marche > 18 mois, tenue assise > 9 mois, premiers mots ≥ 24 mois, phrases > 36 mois → retard.
- C8 : clarté nucale ≥ 3,5 mm ; carrefours ≥ 10 mm → ventriculomégalie.
- C9 : biométries ou estimation de poids < 3e percentile → Fetal growth restriction.
- C10 : poids de naissance ≤ -2 DS → Small for gestational age.
- C13 (validé le 23/12/2026) : « Allergies : aucune » → rien n'est enregistré, ni présent ni exclu ; « pas d'allergie » de même.
- C14 (validé) : « pas d'organomégalie » → Hepatosplenomegaly exclue.
- C15 (validé) : « probable » → présent (« maladie d'Alzheimer probable ») ; « possible » et « suspicion » restent à vérifier.
- C16 (validé) : compte rendu d'une femme enceinte → présentation du siège et césarienne ne sont pas ses signes ; « né par césarienne » reste lu.

## 6. Limites connues
- « Crises » seul n'est pas lu (crise de migraine, de colère…), sauf « dans un contexte fébrile ».
- Dysphasie, prééclampsie, diabète maternel, pharmacorésistance : pas de code HPO adapté dans le catalogue, non lus.
- Fautes de frappe : non lues par les règles, proposées « à vérifier » (§8).
- Anglais : « DD » et « LD » seuls, « 20/12 » (20 mois) ne sont pas lus.

## 7. Textes anglais (22/12/2026)
| Textes | Avant correction | Après correction |
|---|---|---|
| 30 à 39 | 55/80, 3 statuts faux, 2 en trop | 79/79 |
| 40 à 43, écrits après les règles | 30/34 au premier passage (88 %), 2 statuts faux | 34/34 |

**Le chiffre à retenir pour un courrier anglais jamais vu est celui du premier passage des textes 40 à 43**, sur quatre textes seulement. À relire par un généticien anglophone.

Attendus revus après mesure : 32, 33, 35, 36, 38, 39 (libellé HPO ou lecture juste), 36 (Proximal muscle weakness facultatif : le signe de Gowers, plus précis, le remplace, règle du signe général), 40 et 42 (Glue ear, Hand tremor : lectures justes).

Règles ajoutées :
- **Négation** : « never », « was not found », « Scoliosis - », « no A, B or C » (tout est exclu, en anglais seulement) ; « absent corpus callosum » n'exclut plus le signe d'avant ; « DI sévère, non verbal » n'exclut plus la DI.
- **Doute** : « cannot be excluded », « ne peut être exclue », « ?diabetes », « query », « likely ».
- **Apparentés** : « grandmother », « half-brother », « mum », « dad », « sibling ».
- **Mesures** : OFC, height, weight, birth weight (SD et centiles) ; « walked at 24 months », « sat at », « first words at » ; nuchal translucency, CK, IQ : mêmes seuils que C6 à C10. Le point décimal (« 4.2 mm », « -2.5 DS ») est lu, en français aussi.
- **C11, à valider : ASD** : communication interauriculaire si la phrase parle du cœur, sinon autisme ; « à vérifier » quand rien dans le texte ne parle de neurodéveloppement.
- **C12, à valider : ID** : déficience intellectuelle, « à vérifier » sans contexte ; jamais « Patient ID » ni « ID: 48213 ».

Expressions anglaises : à la fin de `data/hpo-expressions.txt`, sections « English », seulement ce que les termes et synonymes de HPO ne donnent pas.

## 8. Propositions « à vérifier » (23/12/2026)
`js/hpo-suggest.js`, sous les signes détectés de la fenêtre *Phénotype HPO*. **Rien n'est ajouté sans un choix du clinicien**, et le texte libre familial ne s'en sert pas. Les règles du §4 ne changent pas.
- **Fautes de frappe** : un mot inconnu à une lettre près d'un mot de HPO (deux au-delà de neuf lettres) est corrigé, puis le texte est relu par les règles.
- **Autres formulations** : un modèle entraîné sur les libellés de HPO et sur `data/hpo-expressions.txt` donne les signes les plus proches ; un filtre dit si le passage est un signe.

### Mesure
Textes 44 à 61, inventés, dans `nouveaux/`, attendus écrits avant tout passage. Style volontairement descriptif (« fuit le regard », « grinds her teeth ») : les règles y lisent 55 signes sur 148, moins que sur les lots précédents.

| Lot | Signes manqués par les règles | Premier passage : justes (premier choix) | parmi les trois choix | fausses |
|---|---|---|---|---|
| 44 à 55 | 64 | 21 | 0 | 4 |
| 56 à 61 | 27 | 9 | 1 | 6 |

**Le chiffre à retenir est celui du premier passage : un tiers des signes manqués est proposé (30 sur 91), et trois propositions sur quatre sont justes (31 sur 41).** Le signe est compté juste même si son statut ne l'est pas (2 cas). La version a été corrigée entre les deux lots. Version finale sur les deux lots, déjà vus : 23 justes, 2 parmi les trois choix, 3 fausses. Sur les textes 01 à 43, où les règles lisent tout : 7 propositions, dont 6 fausses. Un attendu précisé avant la mesure : 59 (libellés absents de HPO remplacés).

Corrections générales après la mesure : passage suivi de « normal » ou d'un chiffre (lu par les règles), mots de liaison au bord, mots courants proches d'un mot de HPO (« propose », « father »), cancers (lus par l'histoire familiale), seuil du filtre relevé à 0,6.

### Entraîner à nouveau
Une expression ajoutée au dictionnaire sert tout de suite. Refaire l'entraînement après quelques centaines d'ajouts : commandes en tête de `scripts/train-hpo-suggest.py` et de `scripts/train-hpo-suggest-filter.mjs`. Une fausse proposition vue à l'usage : ajouter une phrase inventée du même type à `scripts/hpo-suggest-not-signs.txt`. Le filtre n'utilise jamais les textes de `nouveaux/`.

### Limites
- Une négation autour d'un signe déjà négatif (« does not make eye contact ») se lit mal : l'étiquette « Négation dans la phrase » le rappelle.
- Formulations très descriptives : souvent non proposées. Voir §9 avant d'allonger le dictionnaire.
- Textes et dictionnaire de la même main : de vrais courriers donneront sans doute moins.

## 9. Textes 44 à 61 corrigés, et ce que la correction apporte vraiment (23/12/2026)
Les textes 44 à 61 ont rejoint le corpus : **638/638**. Environ 350 expressions de tous les jours ajoutées (« fuit le regard », « loose joints »).

Deux lots de contrôle, inventés, dans `nouveaux/` : 62 à 73 écrits avant ces ajouts, 74 à 83 écrits avant la règle ci-dessous. Signes lus par les règles, premier passage :

| Lot | Master | + 350 expressions | + adjectif après le verbe | Version finale (textes vus) |
|---|---|---|---|---|
| 62 à 73 | 40/102 | 40/102 | 45/102 (lot qui a inspiré la règle) | 49/102 |
| 74 à 83 | 25/84 | 26/84 | **36/84** | 38/84 |

**Allonger le dictionnaire à partir de quelques textes ne fait presque rien gagner sur un texte nouveau (+1 sur 186) ; une règle générale, oui (+10 sur 84).** Les expressions reconnues comme présentes dans le lot 62 à 73 n'ont pas été ajoutées exprès : le gain réel peut être un peu plus grand. Elles servent aussi à entraîner le modèle.

Lectures fausses (statut faux ou signe en trop) sur ces deux lots : 12 avec master, 5 maintenant, toutes un signe voisin du bon (Gliome pour gliome du nerf optique). Propositions sur ces deux lots : 31 justes et 6 fausses avec master ; 19 justes et 1 fausse maintenant, une partie étant désormais lue par les règles. Signes lus ou proposés justes : 96, puis 106 sur 186.

Règles ajoutées :
1. **L'adjectif après le verbe** : « her chest is narrow », « la bouche est grande » se lisent comme « narrow chest », « grande bouche ».
2. **Négation** : « no hernia, normal palate, flat feet » n'exclut ni ne met en doute les pieds plats ; « ne transpire pas et fait des fièvres » n'exclut plus la fièvre.
3. **Apparentés** : « maman », « papa ».
4. **Contexte** : crise dans un contexte fébrile ; kystes quand le rein est nommé avant ; rhabdomyomes quand le texte parle du cœur ; poids de naissance « (below the 3rd centile) », « 1600 g (< 3e percentile) ».
5. **Pièges** : le prénom Amelia, « fits with », le type A d'une maladie quand le texte ne le dit pas, la cavité du septum pellucidum (visible : normale ; non visible : absente), « petit doigt », « chutes banales ».

Modèle entraîné à nouveau avec ces expressions et les textes 44 à 61 ; seuil du filtre à 0,65.

Attendus corrigés : 57 (« Audition normale » : la surdité est celle de la mère), 59 (apnées et hyperventilation, deux signes), 13 (« raideur des jambes » de la mère : spasticité acceptée), 76 (« menton petit » : Short chin accepté), 81 (Hand clenching facultatif). Fautes de frappe des textes 45, 48, 51, 53, 57 et 60 notées `p`.

## 10. Comptes rendus d'hospitalisation : mesure sur PARHAF (23/12/2026)
[PARHAF](https://huggingface.co/datasets/HealthDataHub/PARHAF) (Health Data Hub, CC BY 4.0) : 6 185 comptes rendus français de patients fictifs, écrits par des médecins. **Premier jeu que ni l'auteur des règles ni celui du dictionnaire n'ont écrit.** Les textes ne sont pas dans le dépôt.

Deux lots de 30 comptes rendus tirés au sort (12 de neurologie, 10 de pédiatrie, 8 d'obstétrique). Attendus écrits avant tout passage, par une lecture non relue par un clinicien. Lot B : tiré avant la correction, ouvert seulement une fois le code figé.

| Lot | Version précédente | Version figée avant ouverture du lot | Version finale (textes vus) |
|---|---|---|---|
| A | 176/313 (56 %) | sans objet : lot qui a servi à corriger | 288/313 |
| B | 149/250 (60 %) | **214/250 (86 %)** | 227/250 |

**Le chiffre à retenir est 86 %, pour des comptes rendus de ces trois spécialités.** Signes ajoutés à tort dans le lot B : 46, puis 15. Des courriers de génétique, plus descriptifs, donneront sans doute moins (§9).

Un attendu a été reconnu faux après mesure et laissé dans les chiffres : « hyperleucocytose » est Increased total leukocyte count, non Hyperleukocytosis (4 cas du lot A).

Erreurs les plus fréquentes, comptées sur les 6 185 documents :

| Écrit | Lu | Avant | Après |
|---|---|---|---|
| « Allergies : aucune » (1 221 documents) | Allergie présente | 749 | 2 |
| « diminué », « augmenté » seuls | Oligoamnios, hydramnios | 197, 193 | 0 |
| « cataracte bilatérale » | Cataracte congénitale | 86 | 0 |
| « TSA » (troncs supra-aortiques) | Autisme | 65 | 2 |
| « gouttes » d'un traitement | Goutte | 63 | 0 |
| « RPM » (rupture des membranes, réflexe photomoteur) | Retard global | 28 | 0 |

Règles ajoutées :
1. **Rubriques** : « Allergies », « Allergies : 0 / NC / aucune », « HTA : 0 ».
2. **Consignes et hypothèses** : « Doliprane si fièvre », « reconsulter en cas de vomissements ».
3. **Mots à deux sens** selon le contexte : TSA, RPM, SGA, PCA, DI, gouttes, contracture, doigt large, hépatite d'une sérologie.
4. **Celui qui raconte** : « la famille rapporte des troubles du sommeil » : le signe est celui du patient.
5. **« non » suivi d'un adjectif** : « crises non fébriles » n'exclut plus les crises.
6. **Terme de naissance** : « né à 35 SA » → Premature birth (avant 37 SA).
7. **Vocabulaire** : une centaine de mots choisis par leur fréquence dans PARHAF, lot B exclu ; puis une dizaine vus dans le lot B, après la mesure (sibilants, ictus amnésique, HRP…).

Propositions « à vérifier » : 805 mots courants ne sont plus « corrigés » (`scripts/hpo-suggest-everyday.txt` ; « Conclusion » devenait « Confusion » dans un compte rendu sur deux). **Elles restent mauvaises sur ces textes : une vingtaine de justes et plus de 100 fausses sur les 60 comptes rendus.** Le filtre avait appris sur des textes inventés, sans phrases d'hôpital : voir §11.

## 11. Propositions dans les comptes rendus : filtre entraîné sur PARHAF (23/12/2026)
**Mesure à l'aveugle** : lot C, 30 comptes rendus tirés avant le travail (mêmes spécialités), ouverts une fois le code figé. Les propositions des deux versions ont été mêlées, puis jugées sans savoir de quelle version elles venaient. Juste = le premier choix est juste.

| | Propositions | Justes | Fausses |
|---|---|---|---|
| Version précédente | 85 | 21 | 64 |
| Version figée | 23 | **13** | **10** |

Des 17 justes que la nouvelle version ne propose plus, 9 sont « pas de déficit sensitivo-moteur » (lu par les règles depuis) et 5 autres sont lues directement par les règles. Jugement non relu par un clinicien.

Lots A et B, déjà vus : 116 fausses avant, 16 maintenant. Textes inventés 62 à 83 (style courrier de génétique) : 20 justes et 1 fausse avant, 19 justes et 3 fausses maintenant. Seuil du filtre : 0,6.

Trois causes, trois corrections :
1. **Le deuxième choix prenait la place du premier** : « crise », déjà lue Seizure, donnait Panic attack puis Myocardial infarction. Quand le signe le plus proche est déjà lu, rien n'est proposé.
2. **Des mots qui ne sont pas un signe** : « régression », « mi- », « céphalique », « urgences ». `scripts/hpo-suggest-passages.txt` donne 1 591 passages courts jugés un à un (« + » le signe est juste, « - » il ne l'est pas). Le filtre s'entraîne dessus ; les plus courts des « - » ne sont jamais proposés (`not` dans `data/hpo-suggest.json`).
3. **Des termes courants absents du dictionnaire** : insuffisance mitrale, ostéonécrose, perte d'appétit, nodule pulmonaire… environ 170 expressions, lues maintenant par les règles. Modèle entraîné de nouveau avec elles.

Une fausse proposition vue à l'usage : ajouter le passage avec « - » (sans accent ni petit mot), puis relancer `scripts/train-hpo-suggest-filter.mjs`.

Limite : environ 3 secondes par compte rendu, dans le Worker (la page ne se fige pas), comme avant.
