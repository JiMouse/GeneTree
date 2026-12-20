/**
 * The geometry of the lines between people: GeneTree's js/relationship-geometry.js, shared with tool.html.
 * Imported for its effect (it sets globalThis.pedigree_geometry), re-exported here for GenoTree.
 */
import '../../../js/relationship-geometry.js';

const G = globalThis.pedigree_geometry;
export const NODE_SIZE = G.NODE_SIZE;
export const nameMaxChars = G.nameMaxChars;
export const wrapName = G.wrapName;
export const labelLayout = G.labelLayout;
export const geneTestLabels = G.geneTestLabels;
export const buildRelationships = G.buildRelationships;
export const relationshipGeometry = G.relationshipGeometry;
export const ghostLinks = G.ghostLinks;
