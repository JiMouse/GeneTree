# Un seul moteur de dessin pour GeneTree (tool.html) et GenoTree

But : pouvoir déplacer les individus dans GeneTree comme dans GenoTree, et retirer pedigreejs (`js/pedigree.js`, `js/pedcache.js`, `pedigree_util`, l'arbre `d3.tree()` à racine cachée).

## Où on en est

| | GeneTree (tool.html) | GenoTree | Commun |
|---|---|---|---|
| Positions automatiques (générations, ordre, peu de croisements, doublons de Bennett) | `js/layout.js` | `js/layout.js` (via `layoutEngine.js`) | oui, depuis décembre |
| Traits (couples, rails, enfants, jumeaux, « sans enfant ») | pedigreejs (`ptree.build`, liens de `d3.hierarchy`) | `relationship-geometry.js` | **non** |
| Positions déplacées à la main | impossibles | décalages `{dx, dy}` par personne (`_positions`) | non |
| Symboles, textes sous les symboles, A4, impression, légende | `js/pedigree.js` | React (`PedigreeCanvas.jsx`) | non (et ce n'est pas nécessaire) |

Les symboles et les textes peuvent rester propres à chaque outil. Pour déplacer un individu, il faut que **les traits soient calculés à partir des positions des personnes**, et non à partir de l'arbre de pedigreejs.

## Étapes

1. **Traits communs.**
   - a. `js/relationship-geometry.js` : la géométrie des traits de GenoTree devient un module partagé, comme `js/layout.js`. GenoTree l'importe sans changement (tests `test:layout`, 42/42 familles). **Fait.**
   - b. GeneTree dessine ses traits avec ce module, à partir des positions de ses personnes (`draw_lines` dans `js/pedigree.js`). **Fait.** Galerie `tests/tool-page/layout.js` : 42/42 sans régression ; 26 des 42 dessins identiques au pixel près, les autres changent par les choix ci-dessous.
   - c. GeneTree place ses personnes directement avec `js/layout.js`, sans `d3.tree()` ni racine cachée. Les éléments du dessin gardent la même forme (`d.data`, `d.x`, `d.y`), pour que le menu flottant, l'éditeur, les boutons et les tests continuent de fonctionner.
2. **Déplacer.** Glisser un individu (ou une sélection) dans GeneTree, avec les mêmes décalages `{dx, dy}` que GenoTree. Ils sont enregistrés dans le fichier GeneTree et transmis par « Ouvrir dans GenoTree ». « Réorganiser » les efface.
3. **Le reste de pedigreejs.** `pedcache` (annuler/rétablir), `io` (lecture/écriture), `widgets` (ajouts de parents, frères et sœurs, conjoints) : ils travaillent sur la liste des personnes, sans l'arbre `d3.hierarchy`.
4. **Retirer** `pedigree_util` et le code de pedigreejs devenu inutile.

## Différences entre les traits des deux outils

Tranché le 20/12/2026, appliqué dans le module commun (donc aux deux outils) :

| | Avant dans GeneTree | Avant dans GenoTree | Retenu |
|---|---|---|---|
| Trait de couple qui passe sur un symbole placé entre les conjoints | contourne le symbole par le haut | trait droit | contourner (et tout le trait un peu relevé, pour ne jamais se poser sur le trait d'un autre couple) |
| Enfant adopté (adopté dans la famille) | trait vers l'enfant en pointillés | trait plein | pointillés |
| Divorce | deux barres aux 2/3 du trait | deux barres au milieu | au milieu |
| Deux rails à la même hauteur qui se chevauchent | toutes les familles de la génération décalées | seules les familles qui se chevauchent | GenoTree |
| Enfant unique presque sous le couple | trait droit, sans petit décrochement | décrochement | trait droit |

Encore à trancher :

| | GeneTree avant 1b | Module commun aujourd'hui |
|---|---|---|
| Jumeaux | les deux traits partent du rail, en V | un petit trait vertical sous le rail, puis le V |
| Couple sans enfant (« SansEnfant ») | trait court sous le couple, barre de la largeur d'un symbole | trait jusqu'à la génération suivante, petite barre |
