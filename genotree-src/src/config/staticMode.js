/**
 * GenoTree in GeneTree is a static site (GitHub Pages): there is no backend.
 *
 * The code inherited from GenoTree's server version (accounts, pedigree
 * library, clinical centres, sending the questionnaire to a centre, access
 * gate) is kept but hidden while STATIC is true. Setting it to false shows
 * those features again; they only work with GenoTree's FastAPI backend.
 */

export const STATIC = true;

// Tools offered in the static build, and the page that opens each one.
export const STATIC_PAGES = {
  clinician: 'medecin.html',
  patient:   'questionnaire.html',
  biometric: 'biometrie.html',
};

// Address of a file in public/ (HPO lists…), valid under any base path.
export const publicUrl = (path) =>
  `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;
