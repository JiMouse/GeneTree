# Le moteur de dessin de GeneTree

## Les modules

| Module | Rôle |
|---|---|
| `js/main.js` | `FormatToDrawing` : les lignes du tableau deviennent les données du dessin ; `UpdateLevels` : les générations, les fondateurs et les conjoints venus d'ailleurs |
| `js/layout.js` | La place de chacun : générations, ordre dans chaque génération, peu de croisements, copies de Bennett |
| `js/relationship-geometry.js` | Les traits (couples, rails, enfants, jumeaux, « sans enfant »), calculés à partir des positions des personnes |
| `js/pedigree.js` | `ptree.build` : symboles, textes, format A4, légende |
| `js/family.js` | Ajouter ou supprimer des personnes, sur la liste seule (ni jQuery ni d3) |
| `js/nodes.js`, `js/node-menu.js`, `js/person-form.js` | Clic, menu flottant et fiche d'une personne |
| `js/history.js`, `js/toolbar.js`, `js/zoom.js` | Annuler et rétablir, boutons, déplacement et zoom du dessin |
| `js/export.js`, `js/canrisk_file.js` | Image, SVG, impression ; fichier CanRisk |

## Les données

- Une entrée par personne : `name` (l'Id.), `display_name`, `sex`, `father`, `mother`, `status`, `age`, `yob`, `top_level`, `noparents`, `mztwin`, `dztwin`, `utwin` (zygotie inconnue), `proband`, et `<maladie>_diagnosis_age`.
- Un conjoint venu d'ailleurs (`noparents`) reçoit les parents de son partenaire, pour être placé seulement : ils ne comptent jamais comme les siens (`family.realParents`).
- Les personnes ajoutées par le dessin n'ont que leurs vrais parents.
- Le dessin a un nœud par personne et un nœud caché par couple avec enfants (`flat_nodes`), sans arbre.

## Ce qui ne peut pas être dessiné

- Un enfant a ses deux parents dans le tableau, ou aucun ; chaque Id. est unique ; le père est un homme et la mère une femme (sauf couple de même sexe). Sinon, `pedigreeErrorMessage` (`js/main_front.js`) donne la raison et le dessin précédent est gardé.
- Un couple ne relie pas deux générations qui se suivent déjà, par exemple une personne et le nouveau conjoint de son père. `pedigree_layout.drawable` (`js/layout.js`) le vérifie avant « Lier à un conjoint existant » et « Fusionner avec… » (`undrawable`, `js/node-menu.js`).

## Déplacer

- On glisse une personne, ou plusieurs choisies par Ctrl+clic ; les traits suivent pendant le glissement.
- Le décalage est la clé `Position` de la ligne, `"dx,dy"` en tailles de symbole depuis la place calculée. Il est gardé dans le tableau (colonne cachée) et le fichier, à l'écran comme en format A4.
- Un glissement est une étape d'Annuler. « Réorganiser » remet tout le monde à sa place.

## Supprimer

La règle est celle du tableau (`js/hotTable.js`) : le consultant et ses ascendants sont refusés. Avec la personne partent ses descendants et les conjoints sans parents qui n'ont plus d'enfant, après « Continuer ».

## Choix de dessin (20/12/2026)

| | Retenu |
|---|---|
| Trait de couple qui passe sur un symbole placé entre les conjoints | contourne le symbole par le haut, un peu relevé pour ne jamais se poser sur le trait d'un autre couple |
| Enfant adopté dans la famille | trait en pointillés |
| Divorce | deux barres au milieu du trait |
| Deux rails à la même hauteur qui se chevauchent | seules les familles qui se chevauchent sont décalées |
| Enfant unique presque sous le couple | trait droit, sans décrochement |
| Jumeaux | V partant du rail ; barre des jumeaux monozygotes aux 2/3 du V |
| Couple sans enfant (« SansEnfant ») | trait court sous le couple, barre de la largeur d'un symbole ; deux barres pour une infertilité (`infertility`), la raison dessous (`comment`) |

## Tests

`tests/tool-page/` : `layout.js` (galerie), `layout_engine.js`, `move.js`, `family_edit.js`, `history.js`, `person_form.js`, `merge.js`.
