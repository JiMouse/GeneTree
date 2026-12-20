/**
 * The comment as drawn on the pedigree (the same rule as GeneTree's js/pedigree.js, comment_on_drawing): its HPO
 * signs ("Scoliose (HPO)", written by the free text or the HPO window) counted, not listed: "suivie + 11 signes HPO".
 * The table and the record keep the whole comment.
 */
export function commentOnDrawing(ind, lang = 'fr') {
  if (!ind || !ind.comment) return '';
  let c = String(ind.comment), n = 0;
  // the signs of the record first: their names may hold a comma ("Petit nez court, triangulaire")
  const hpo = ind.phenotype && Array.isArray(ind.phenotype.hpo) ? ind.phenotype.hpo : [];
  for (const h of hpo) {
    for (const name of [h.label, h.labelEn].filter(Boolean)) {
      const said = name + ' (HPO)', at = c.indexOf(said);
      if (at >= 0) { c = c.slice(0, at) + c.slice(at + said.length); n++; break; }
    }
  }
  const rest = c.split(/\s*,\s*/).filter(x => {
    if (!x.trim()) return false;
    if (/\(HPO\)\s*$/.test(x)) { n++; return false; }
    return true;
  }).join(', ').trim();
  if (!n) return rest;
  const word = lang === 'fr' ? (n > 1 ? 'signes HPO' : 'signe HPO') : (n > 1 ? 'HPO signs' : 'HPO sign');
  return (rest ? rest + ' ' : '') + '+ ' + n + ' ' + word;
}
