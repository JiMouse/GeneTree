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

## 6. Limites connues
- « Crises » seul n'est pas lu (crise de migraine, de colère…).
- Dysphasie, prééclampsie, diabète maternel, pharmacorésistance : pas de code HPO adapté dans le catalogue, non lus.
- Fautes de frappe et textes anglais : seulement les termes de HPO.

## 7. Textes anglais 30 à 39, mesurés avant correction (22/12/2026)
Dix textes inventés dans `nouveaux/` (`node run.mjs --nouveaux -v`), lus comme sur la page anglaise (nom `NN-en-…`). Ils ne sont pas lancés par GitHub tant qu'ils ne sont pas corrigés ; les textes 01 à 29 le sont désormais (376/376). Attendus écrits avant la mesure ; six revus après elle (32, 35, 39 : lecture du moteur juste ; 33, 36, 38 : libellé HPO). À relire par un généticien anglophone.

Mesure : **55/80 signes justes**, 3 statuts faux, 22 manquants, 2 en trop.

| Gravité | Lecture |
|---|---|
| Statut faux | « has never had seizures » : présent ; « bilateral ventriculomegaly, absent corpus callosum » : ventriculomégalie exclue ; « cannot be excluded » : présent |
| En trop | « tonic-clonic seizures » : Clonic seizure ; « epilepsy clinic » : Seizure |
| Manquant | étapes du développement et mesures (« walked at 24 months », « OFC -3 SD », clarté nucale) ; abréviations (VSD, PDA, SNHL, ID, ASD, Sz) ; expressions courantes (« enlarged calves », « walks on his toes », « dilated aortic root », « high-arched feet », « extra digit ») |

Cause principale : `data/hpo-expressions.txt` est écrit pour le français.
