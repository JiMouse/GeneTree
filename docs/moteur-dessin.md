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
   - b. GeneTree dessine ses traits avec ce module, à partir des positions de ses personnes. La galerie `tests/tool-page/layout.js` (42 familles, écran et A4) et `bugs.js` servent à vérifier.
   - c. GeneTree place ses personnes directement avec `js/layout.js`, sans `d3.tree()` ni racine cachée. Les éléments du dessin gardent la même forme (`d.data`, `d.x`, `d.y`), pour que le menu flottant, l'éditeur, les boutons et les tests continuent de fonctionner.
2. **Déplacer.** Glisser un individu (ou une sélection) dans GeneTree, avec les mêmes décalages `{dx, dy}` que GenoTree. Ils sont enregistrés dans le fichier GeneTree et transmis par « Ouvrir dans GenoTree ». « Réorganiser » les efface.
3. **Le reste de pedigreejs.** `pedcache` (annuler/rétablir), `io` (lecture/écriture), `widgets` (ajouts de parents, frères et sœurs, conjoints) : ils travaillent sur la liste des personnes, sans l'arbre `d3.hierarchy`.
4. **Retirer** `pedigree_util` et le code de pedigreejs devenu inutile.

## Différences entre les traits des deux outils (à trancher avant 1b)

| | GeneTree aujourd'hui | GenoTree (module commun) | Proposition |
|---|---|---|---|
| Trait de couple qui passe sur un symbole placé entre les conjoints | contourne le symbole par le haut | trait droit | contourner, à ajouter au module |
| Enfant adopté (adopté dans la famille) | trait vers l'enfant en pointillés | trait plein | pointillés, à ajouter au module |
| Conjoints consanguins à deux hauteurs différentes | double trait oblique | double trait | à vérifier sur un arbre test |
| Divorce | deux barres aux 2/3 du trait | deux barres au milieu | au milieu (Bennett ne fixe pas la place) |
| Deux rails à la même hauteur qui se chevauchent | toutes les familles concernées décalées | seules les familles qui se chevauchent sont décalées | GenoTree (moins de décalages) |
| Trait pointillé entre une personne et sa copie (Bennett) | oui | oui | identique |
