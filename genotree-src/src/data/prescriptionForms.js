/**
 * Catalogue des bons de prescription d'analyses génétiques.
 *
 * Pour ajouter un bon :
 *   `accesses` : tableau d'accès — un même bon peut avoir à la fois un lien et un PDF.
 *   - `{ type: 'link', url: 'https://...' }` → URL externe (s'ouvre dans un nouvel onglet)
 *   - `{ type: 'pdf',  url: '/prescription-forms/fichier.pdf' }` → PDF servi depuis /public
 *                       (placez le fichier dans public/prescription-forms/)
 *
 * `updated` : date de dernière mise à jour au format 'YYYY-MM-DD'
 * `genes`   : tableau de symboles HGNC OU étiquette de panel
 *             (ex. ['BRCA1','BRCA2'] ou ['Panel exome solo'])
 * `tags`    : mots-clés libres pour faciliter la recherche
 *             (ex. ['exome','trio','pédiatrie'])
 */

const FORMS = [
  {
    id: 'nancy-exome-clinique',
    title: 'Fiche de renseignements cliniques — Exome clinique',
    center: 'CHRU Nancy',
    specialty: 'Génétique constitutionnelle',
    disease: 'Anomalies du développement / DI / Maladies rares',
    genes: ['Panel exome clinique'],
    tags: ['exome', 'trio', 'clinique', 'fiche', 'renseignements', 'pédiatrie', 'DI', 'Nancy'],
    accesses: [
      { type: 'link', url: 'https://chu-nancy.manuelprelevement.fr/DocumentNew.aspx?idDoc=26674&' },
      { type: 'pdf',  url: '/prescription-forms/FORM-05594_GENE-Fiche de renseignements cliniques pour lexome clinique-Laboratoire de génétique v1.pdf' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  {
    id: 'igr-panel-oncogenetique',
    title: 'Fiche panel oncogénétique IGR',
    center: 'Institut Gustave Roussy',
    specialty: 'Oncogénétique',
    disease: '',
    genes: [],
    tags: ['panel', 'oncogénétique', 'IGR', 'Gustave Roussy'],
    accesses: [
      { type: 'link', url: 'https://gustaveroussy.manuelprelevement.fr/DocumentNew.aspx?idDoc=9299' },
      { type: 'pdf',  url: '/prescription-forms/Fiche prescription génétique_Janv2023.pdf' },
    ],
    updated: '2023-01-01',
    notes: '',
  },

  {
    id: 'curie-ugc-panel-cible',
    title: 'Prescription UGC — Panel test ciblé',
    center: 'Institut Curie',
    specialty: 'Oncogénétique',
    disease: '',
    genes: [],
    tags: ['panel', 'ciblé', 'UGC', 'Curie', 'oncogénétique'],
    accesses: [
      { type: 'link', url: 'https://i-curie.manuelprelevement.fr/DocumentNew.aspx?idDoc=1519' },
      { type: 'pdf',  url: '/prescription-forms/Prescription UGC Panel V3_test ciblé_IC-007292-014.pdf' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  {
    id: 'fimarad-nf2-smarcb1-lztr1',
    title: 'Feuille de prescription — NF2 / SMARCB1 / LZTR1',
    center: 'FIMARAD',
    specialty: 'Génétique constitutionnelle',
    disease: 'Neurofibromatose type 2 / Schwannomatose',
    genes: ['NF2', 'SMARCB1', 'LZTR1'],
    tags: ['NF2', 'schwannomatose', 'neurofibromatose', 'SMARCB1', 'LZTR1', 'FIMARAD'],
    accesses: [
      { type: 'link', url: 'https://fimarad.org/wp-content/uploads/2022/02/NF_DE-Feuille-de-prescription-NF2-SMARCB1-LZTR1_v04.pdf' },
      { type: 'pdf',  url: '/prescription-forms/NF_DE-Feuille-de-prescription-NF2-SMARCB1-LZTR1_v04.pdf' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  {
    id: 'nancy-prescription-genetique-constitutionnelle',
    title: 'Fiche de prescription d\'analyses de génétique constitutionnelle',
    center: 'CHRU Nancy',
    specialty: 'Génétique constitutionnelle',
    disease: '',
    genes: [],
    tags: ['prescription', 'génétique', 'constitutionnelle', 'Nancy'],
    accesses: [
      { type: 'link', url: 'https://chu-nancy.manuelprelevement.fr/DocumentNew.aspx?idDoc=31086&' },
      { type: 'pdf',  url: '/prescription-forms/DP-01066_GENE-Fiche de prescription danalyses de génétique constitutionnelle v4.pdf' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  {
    id: 'nancy-prescription-oncogenetique',
    title: 'Fiche de prescription d\'analyses de génétique constitutionnelle — Oncogénétique',
    center: 'CHRU Nancy',
    specialty: 'Oncogénétique',
    disease: '',
    genes: [],
    tags: ['prescription', 'génétique', 'constitutionnelle', 'oncogénétique', 'onco', 'Nancy'],
    accesses: [
      { type: 'link', url: 'https://chu-nancy.manuelprelevement.fr/DocumentNew.aspx?idDoc=31172&' },
      { type: 'pdf',  url: '/prescription-forms/DP-01071_GENE-Fiche de prescription danalyses de génétique constitutionnelle_ONCOGENETIQUE v3.pdf' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  {
    id: 'nancy-consentement-genetique',
    title: 'Consentement génétique',
    center: 'CHRU Nancy',
    specialty: 'Génétique constitutionnelle',
    disease: '',
    genes: [],
    tags: ['consentement', 'génétique', 'Nancy'],
    accesses: [
      { type: 'link', url: 'https://chu-nancy.manuelprelevement.fr/DocumentNew.aspx?idDoc=14287&' },
      { type: 'doc',  url: '/prescription-forms/FORM-03319_Consentement génétique v3.docx' },
    ],
    updated: '2026-05-09',
    notes: '',
  },

  // ─── Exemple : lien + PDF local ─────────────────────────────────────
  // Placez le PDF dans public/prescription-forms/ avant build.
  // {
  //   id: 'lyon-onco-brca',
  //   title: 'Panel BRCA — Oncogénétique',
  //   center: 'CHU Lyon',
  //   specialty: 'Oncogénétique',
  //   disease: 'Cancer sein/ovaire héréditaire',
  //   genes: ['BRCA1', 'BRCA2', 'PALB2'],
  //   tags: ['onco', 'sein', 'ovaire'],
  //   accesses: [
  //     { type: 'link', url: 'https://chu-lyon.fr/prescription-brca' },
  //     { type: 'pdf',  url: '/prescription-forms/lyon-brca-2025.pdf' },
  //   ],
  //   updated: '2025-01-15',
  //   notes: 'Demande consentement signé joint',
  // },
];

export default FORMS;
