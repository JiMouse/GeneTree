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

Le format des attendus est décrit en tête de `run.js` : `+` pour un nouvel apparenté, `~` pour une personne modifiée, `a|b` quand les deux valeurs sont acceptées, `?` pour une ligne facultative, `! … [raison]` pour un passage que l'outil doit signaler. Le score compte les personnes trouvées, les détails justes, les personnes en trop et les passages signalés.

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

À ajouter ensuite : un parent décédé jeune avec son âge en année seule, plusieurs unions du cas index, un cas index masculin avec « Monsieur » en milieu de texte, des fautes de frappe (« cancr », « soeure »), un texte très long (50 apparentés) pour le temps de réponse, des maladies rares (mode HPO), et l'anglais télégraphique (« PGF », « MGM »).

## 4. Boucle d'itération

1. `node run.js` : noter le score global (bas de `results.md`).
2. Choisir un cas **FAIL** et le détailler avec `node run.js NN`.
3. Corriger `js/text-family.js`.
4. Relancer `node run.js`. Le score ne doit baisser sur aucun autre texte.
5. Lancer `node ../free_text.js <url>`, qui doit rester entièrement vert.
6. Recopier le cas passé à OK dans `free_text.js` (`same(texte, sortie)`).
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

## 7. Décisions (prises le 12/12/2026)

Les attendus du corpus suivent ces règles.

- **D1. « Décédé d'un cancer du côlon à 52 ans », et aussi « décédé à 52 ans d'un cancer du côlon »** : 52 ans est à la fois l'âge au décès et l'âge au diagnostic, quel que soit l'ordre des mots. CanRisk dispose ainsi d'un âge au diagnostic.
- **D2. Grand-oncle ou grand-tante sans branche** (« une grand-tante maternelle ») : signalé dans « non ajoutés », jamais placé d'office du côté de la GMM ou du GPM.
- **D3. Consanguinité** (« parents cousins germains ») : signalée seulement, sans créer de boucle.
- **D4. Texte ajouté deux fois** : une personne nommée par son lien unique (mère, père, grands-parents, cas index) est **mise à jour** : ses champs sont complétés, et une maladie déjà présente avec le même âge n'est pas ajoutée une deuxième fois. Un apparenté que le texte compte (« une sœur », « 2 oncles paternels ») est **ajouté** : ajouter deux fois « Elle a une sœur » donne deux sœurs. Ce cas ne peut pas être écrit dans le corpus, qui part toujours de la famille par défaut : il se vérifie dans `free_text.js` (test « the same text applied twice ») et par U5.
- **D5. Facteurs de risque** (« fumeur », « (tabac) ») : pas encore décidé ; aucun attendu ne les compte.

## 8. Premier passage (12/12/2026, master `a34e7db`, décisions D1 à D3 appliquées)

5 textes justes sur 20. Personnes : 127/130 (98 %). Détails : 95/127 (75 %). Une personne en trop. Les 6 passages ambigus attendus sont tous signalés. Le détail est dans `results.md`.

Défauts trouvés, par priorité (impact CanRisk d'abord) :

1. **D1 pas encore appliquée.** « Décédé d'un X à N ans » et « décédé à N ans d'un X » ne mettent N qu'à un seul des deux âges. C'est la plus grande part des écarts : cas 04, 05, 08, 12, 13, 14, 15, 16, 17, 19.
2. **Âge au diagnostic pris pour un âge actuel** quand l'âge suit « chez X » ou une liste : « K gastrique chez 2 oncles paternels à 48 et 55 ans » donne « 81 ans » aux deux oncles (l'âge de la GMP de la phrase d'avant). Cas 01.
3. **Années de diagnostic non converties en âge** quand l'année de naissance est connue : « née en 1950, cancer du sein en 1998 » devrait donner 48 ans. Cas 20.
4. **Abréviations** : « ca ovaire », « CCR » et « 45a » ne sont pas lus. Cas 02.
5. **Frère du père pris pour un frère de la patiente** : dans « Il a une sœur … et un frère » après « le père », « il » désigne le père. Cas 19.
6. **« K du pancréas chez son père à 52 ans et chez sa GMP à 81 ans »** : le cancer n'est donné qu'au premier apparenté. Cas 01.
7. **« Deux filles de 30 et 27 ans »** : les deux filles reçoivent 27 ans. Cas 03.
8. **Césure de PDF** (« can-⏎cer ») : la maladie n'est pas reconnue. Cas 03.
9. **Maladie non cancéreuse sans verbe** : « Mère née en 1953, hypothyroïdie » perd l'hypothyroïdie, alors que « thyroïdectomie » est gardée. Cas 04.
10. **Chirurgie avec âge et cause** : « hystérectomie à 45 ans pour fibrome » donne « hystérectomie, à 45 ans » sans fibrome. Cas 08.
11. **Adoption** non reportée dans la colonne Option. Cas 18.
12. **Anglais** : « Her father is 79 » est ignoré. Cas 14.
13. **Date de naissance seule du cas index** (« Née en 1979. ») non reprise. Cas 01.

La grand-tante maternelle sans branche du cas 01 est déjà signalée comme le veut D2.
