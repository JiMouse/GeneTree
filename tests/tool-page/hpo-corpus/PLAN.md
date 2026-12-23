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
- Formulations très descriptives (« un gros vaisseau unique à cheval », « il bat des mains ») : souvent non proposées. À ajouter au dictionnaire.
- Textes et dictionnaire de la même main : de vrais courriers donneront sans doute moins.
