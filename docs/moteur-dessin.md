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
   - c. GeneTree place ses personnes avec `js/layout.js` seul : `d3.tree()` et `adjust_coords` ne servent plus (ils restent pour l'option `layout: 'tree'`, retirés à l'étape 4). L'arbre `d3.hierarchy` de pedigreejs reste construit, parce que les fonctions d'édition (ajouter des parents, un conjoint, supprimer) le parcourent encore : il disparaîtra à l'étape 3. Les éléments du dessin gardent la même forme (`d.data`, `d.x`, `d.y`). **Fait** : les 42 dessins identiques au pixel près à l'étape 1b.
2. **Déplacer.** **Fait.** On glisse un individu sur le dessin, ou plusieurs choisis par Ctrl+clic ; les traits suivent pendant le glissement. Le décalage est la clé `Position` de la ligne, `"dx,dy"` en tailles de symbole depuis la place calculée : il est gardé dans le tableau (colonne cachée) et le fichier, appliqué à l'écran comme en Format A4, et lu par GenoTree comme ses décalages (`_positions`, 36 px par symbole), dans les deux sens. Un glissement = une étape d'Annuler. Le bouton « Réorganiser » (icône grille, à côté de Centrer) n'apparaît que si quelqu'un a été déplacé et remet tout le monde à sa place. Un clic sans mouvement ouvre toujours le menu ; un glissement sur le fond déplace tout le dessin. Tests : `tests/tool-page/move.js`, `genotree_link.js` test 5.
3. **Éditer sans l'arbre.** **Fait.** Le dessin ne construit plus l'arbre `d3.hierarchy` de pedigreejs (`buildTree`, racine cachée) : un nœud par personne et un nœud caché par couple avec enfants (`flat_nodes`). Les fonctions d'édition sont dans `js/family.js` (sans jQuery ni d3, testé sans navigateur) : ajouter les parents, un conjoint (et un fils, comme avant et comme GenoTree), un frère ou une sœur, des enfants, des jumeaux. Les parents qu'attribuait pedigreejs à un conjoint (`noparents`) ne comptent pas comme ses parents ; les personnes ajoutées n'ont que leurs vrais parents. **Supprimer** depuis le dessin suit maintenant la règle du tableau (`js/hotTable.js`) : le cas index et ses ascendants refusés ; avec la personne, ses descendants et les conjoints sans parents qui n'ont plus d'enfant, après « Continuer » (la même fenêtre que le tableau). `pedcache` (annuler/rétablir) et `io` travaillaient déjà sur la liste. Tests : `tests/tool-page/family_edit.js` (7 sans navigateur, 3 dans l'outil).
4. **Retirer** le code de pedigreejs devenu inutile. **Fait** (PR à part, facile à annuler). `js/pedigree.js` passe de 2 379 à 1 443 lignes : plus d'arbre (`buildTree`, `d3.hierarchy`, `d3.tree()`, `adjust_coords`, `ptree.roots`, l'option `layout: 'tree'`), plus d'ancienne édition (`addchild`, `addsibling`, `addparents`, `addpartner`, `delete_node_dataset`), ni les fonctions qui ne servaient qu'à elles (frères et sœurs, jumeaux, ancêtres, chevauchements, niveaux des rails remplacés par `relationship-geometry.js`). Les 44 dessins de la galerie sont identiques à l'octet près à l'étape 3.

5. **Remplacer ce qui reste de pedigreejs.** Mesuré le 20/12/2026 contre pedigreejs (août 2020 ; version actuelle pour les fichiers déplacés depuis), en lignes de code identiques : `pedigree_form.js` 95 %, `undo_redo_refresh.js` 87 %, `pedcache.js` 86 % (ce fichier n'était même plus chargé : `undo_redo_refresh.js` en contenait une seconde copie), `io.js` 69 %, `widgets.js` 49 %, `pedigree.js` 46 %, `canrisk_file.js` 44 %, `zoom.js` 24 %. Par morceaux, une PR chacun :
   - a. **Historique et boutons.** **Fait.** `js/history.js` (`gtHistory` : annuler, rétablir, la vue du dessin) et `js/toolbar.js` (`gtToolbar`), écrits pour GeneTree, remplacent `pedcache` et `pbuttons` ; `js/pedcache.js` et `js/undo_redo_refresh.js` retirés. Différences : une modification après « Annuler » efface ce que « Rétablir » aurait rendu (avant, d'anciens états revenaient) ; au-delà de 25 états, les plus anciens partent (avant, un tampon circulaire) ; le plein écran par l'API standard ; la clé `keep_proband_on_reset` et les familles par défaut « extended » (sans bouton pour les choisir) retirées. Comme avant, « Réinitialiser » vide le sessionStorage de l'onglet. Tests : `tests/tool-page/history.js`.
   - b. **Fiche et zoom.** **Fait.** `js/person-form.js` (`personForm`) enregistre l'éditeur d'une personne (`js/widgets.js`) ; `js/zoom.js` réécrit (`gtZoom` : `init`, `fit`, `zoomBy`, `fitsInView`, `setTransform`, `userMoved`) ; `js/pedigree_form.js` retiré, avec le formulaire de CanRisk qu'il gérait et que GeneTree n'a pas (tests génétiques, fréquences de mutations, « Ashkénaze », âge approché, changement d'index). La synchronisation des jumeaux passe dans `js/family.js` (`syncTwins`). Différences : enregistrer une personne ne retire plus l'origine ashkénaze de toute la famille (lue d'un fichier CanRisk, elle était effacée à chaque enregistrement) ni l'âge approché (`approx_diagnosis_age`) ; le sélecteur « tous les tests génétiques » ne réagit plus deux fois. Tests : `tests/tool-page/person_form.js`.
   - c. **Personnes du dessin et exports.** **Fait.** `js/nodes.js` (`gtNodes` : clic, double-clic, Ctrl+clic, éditeur d'une personne) remplace `js/widgets.js` ; `js/export.js` (`gtExport` : image JPEG, fichier SVG, impression A4, enregistrement d'un fichier) remplace `js/io.js` et `utils`. Retirés car jamais visibles : les icônes au survol, leur fenêtre de choix du sexe et le trait à tirer entre deux personnes (le menu flottant les a remplacés ; les pages sans menu ne dessinent pas ou n'éditent pas). Retirés car jamais appelés : la lecture BOADICEA v2/v4 et PED de pedigreejs (GeneTree a les siennes, `js/main.js`, `js/main_front.js`), `io.save`, les PRS, l'ancienne copie SVG. L'image passe toujours par le canvas : le chemin Internet Explorer / Edge ancien (canvg) est retiré. La lecture d'un fichier CanRisk n'appelle plus `process_ped` de pedigreejs : ce qu'il ajoutait (parents prêtés, `top_level`, `level`) était aussitôt ignoré par `FormatToTable`. Les 44 SVG de la galerie : seuls disparaissent les `<rect/>` vides que pedigreejs ajoutait aux nœuds cachés.
   - d. Les symboles et les textes du dessin (`pedigree.js`), puis CanRisk (`canrisk_file.js`).
   - e. Le passage du tableau au dessin (`FormatToPedigreeJS` et les niveaux dans `js/main.js`, adaptés de `io.js` de pedigreejs).

Ce qui restait de pedigreejs après l'étape 4, et servait encore : `ptree.build` (symboles, textes, A4, impression, légende), `pedcache` (annuler/rétablir), `io` (images, fichiers), `widgets` et `pedigree_form` (boutons et fiche), et dans `pedigree_util` quelques fonctions de lecture de la liste (`getIdxByName`, `getNodeByName`, `getProbandIndex`, `getDepth`...). Ils travaillent sur la liste des personnes, sans arbre : les remplacer n'apporterait rien au dessin.

## Différences entre les traits des deux outils

Tranché le 20/12/2026, appliqué dans le module commun (donc aux deux outils) :

| | Avant dans GeneTree | Avant dans GenoTree | Retenu |
|---|---|---|---|
| Trait de couple qui passe sur un symbole placé entre les conjoints | contourne le symbole par le haut | trait droit | contourner (et tout le trait un peu relevé, pour ne jamais se poser sur le trait d'un autre couple) |
| Enfant adopté (adopté dans la famille) | trait vers l'enfant en pointillés | trait plein | pointillés |
| Divorce | deux barres aux 2/3 du trait | deux barres au milieu | au milieu |
| Deux rails à la même hauteur qui se chevauchent | toutes les familles de la génération décalées | seules les familles qui se chevauchent | GenoTree |
| Enfant unique presque sous le couple | trait droit, sans petit décrochement | décrochement | trait droit |

| Jumeaux | V partant du rail | petit trait vertical, puis V | V partant du rail ; la barre des jumeaux monozygotes aux 2/3 du V (au-dessous d'un rail voisin décalé) |
| Couple sans enfant (« SansEnfant ») | trait court sous le couple, barre de la largeur d'un symbole | trait jusqu'à la génération suivante | trait court de GeneTree |

Conséquence dans GenoTree (`test-layout-baseline.json`) : famille 05, plus de trait superposé ni de trait à travers un symbole (contournement) ; famille 20 sans copies, 8 croisements au lieu de 7 (le V des jumeaux part d'un rail placé au-dessus d'un autre rail décalé et le croise ; le trait vertical d'avant s'arrêtait juste sur ce rail).
