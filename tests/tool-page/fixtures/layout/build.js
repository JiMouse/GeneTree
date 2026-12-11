// Builds the layout test families (tests/tool-page/fixtures/layout/NN-name.json) and their index (index.json).
// Run: node tests/tool-page/fixtures/layout/build.js
// Each family follows GeneTree_rules: all keys present, the index case is IndivID "1" (proband: true),
// parents come in pairs, a father is "M" and a mother "F", Yob for the index case and for every cancer.
// All names, dates and diseases are invented.
const fs = require('fs');
const path = require('path');
const YEAR = 2026;

class Fam {
  constructor(famid) { this.famid = String(famid); this.rows = []; }
  // add one person: o = {yob, dec, age (age at death), dis: [[disease, age], ...], opt}
  p(sex, name, o = {}) {
    const id = String(this.rows.length + 1);
    const dis = o.dis || [];
    if (dis.length > 3) throw new Error(name + ': more than 3 diseases');
    const age = o.dec ? (o.age != null ? String(o.age) : '') : (o.yob ? String(YEAR - o.yob) : (o.age != null ? String(o.age) : ''));
    const r = {
      FamID: this.famid, Name: name, IndivID: id, FathID: '0', MothID: '0', Sex: sex,
      Affected: '1', Deceased: o.dec ? '1' : '0', Age: age, Yob: o.yob ? String(o.yob) : '',
      Option: o.opt || '',
      Disease1: dis[0] ? dis[0][0] : '', Age1: dis[0] && dis[0][1] != null ? String(dis[0][1]) : '',
      Disease2: dis[1] ? dis[1][0] : '', Age2: dis[1] && dis[1][1] != null ? String(dis[1][1]) : '',
      Disease3: dis[2] ? dis[2][0] : '', Age3: dis[2] && dis[2][1] != null ? String(dis[2][1]) : '',
      comment: ''
    };
    if (id === '1') r.proband = true;
    this.rows.push(r);
    return id;
  }
  M(name, yob, o = {}) { return this.p('M', name, Object.assign({ yob }, o)); }
  F(name, yob, o = {}) { return this.p('F', name, Object.assign({ yob }, o)); }
  U(name, yob, o = {}) { return this.p('U', name, Object.assign({ yob }, o)); }
  // set the parents of an existing person
  par(id, f, m) { const r = this.rows[+id - 1]; r.FathID = f; r.MothID = m; return id; }
  // children of a couple: specs = [['F', 'Anne', 1980, {...}], ...]
  kids(f, m, specs) { return specs.map(([sex, name, yob, o]) => this.par(this.p(sex, name, Object.assign({ yob }, o || {})), f, m)); }
}

const families = [];
function fam(file, title, tests, target, build) {
  const f = new Fam(families.length + 1);
  build(f);
  families.push({ file, title, tests, target, rows: f.rows });
}
const K = (d, a) => [d, a];

// 01 — witness: index, parents, 4 grandparents, siblings
fam('01-base-nucleaire', 'Famille nucléaire et grands-parents', 'Témoin : le cas le plus simple, doit rester parfait.', 0, f => {
  const ix = f.F('Index', 1982);
  const gpp = f.M('GP pat', 1925, { dec: 1, age: 80 }), gmp = f.F('GM pat', 1928, { dec: 1, age: 85 });
  const gpm = f.M('GP mat', 1930, { dec: 1, age: 72 }), gmm = f.F('GM mat', 1933, { dis: [K('cancer_sein', 61)] });
  const pe = f.M('Père', 1952), me = f.F('Mère', 1955);
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  f.kids(pe, me, [['M', 'Paul', 1979], ['F', 'Claire', 1985]]);
});

// 02 — uncles and aunts on both sides, married, with cousins
fam('02-oncles-tantes-maries', 'Oncles et tantes mariés des deux côtés', 'Conjoints rapportés des collatéraux, cousins des deux côtés, largeur moyenne.', 0, f => {
  const ix = f.F('Index', 1975, { dis: [K('cancer_sein', 44)] });
  const gpp = f.M('GP pat', 1920, { dec: 1, age: 77 }), gmp = f.F('GM pat', 1922, { dec: 1, age: 90 });
  const gpm = f.M('GP mat', 1921, { dec: 1, age: 66, dis: [K('cancer_poumon', 64)] }), gmm = f.F('GM mat', 1924, { dec: 1, age: 58, dis: [K('cancer_ovaire', 56)] });
  const pe = f.M('Père', 1947), me = f.F('Mère', 1950);
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  // paternal side: Père is the 2nd of 4
  const [op1] = f.kids(gpp, gmp, [['M', 'Jean', 1944]]);
  const [op2, tp1] = f.kids(gpp, gmp, [['M', 'Luc', 1950], ['F', 'Odile', 1953, { dis: [K('cancer_sein', 50)] }]]);
  const w1 = f.F('Épouse Jean', 1946), w2 = f.F('Épouse Luc', 1952), h1 = f.M('Époux Odile', 1950);
  f.kids(op1, w1, [['M', 'Cousin1', 1970], ['F', 'Cousine2', 1973]]);
  f.kids(op2, w2, [['F', 'Cousine3', 1978], ['F', 'Cousine4', 1980], ['M', 'Cousin5', 1983]]);
  f.kids(h1, tp1, [['M', 'Cousin6', 1976], ['F', 'Cousine7', 1979, { dis: [K('cancer_sein', 41)] }]]);
  // maternal side: Mère is the youngest of 4
  const [tm1, tm2, om1] = f.kids(gpm, gmm, [['F', 'Agnès', 1945], ['F', 'Hélène', 1947, { dis: [K('cancer_ovaire', 60)] }], ['M', 'Marc', 1949]]);
  const h2 = f.M('Époux Agnès', 1943), h3 = f.M('Époux Hélène', 1945), w3 = f.F('Épouse Marc', 1951);
  f.kids(h2, tm1, [['F', 'Cousine8', 1968]]);
  f.kids(h3, tm2, [['M', 'Cousin9', 1971], ['M', 'Cousin10', 1974]]);
  f.kids(om1, w3, [['F', 'Cousine11', 1977], ['M', 'Cousin12', 1981]]);
  // index's siblings and children
  f.kids(pe, me, [['M', 'Frère', 1972], ['F', 'Sœur', 1979]]);
  const sp = f.M('Conjoint', 1973);
  f.kids(sp, ix, [['F', 'Fille', 2003], ['M', 'Fils', 2006]]);
});

// 03 — father remarried: paternal half-siblings
fam('03-pere-remarie', 'Père remarié : demi-fratrie paternelle', 'Un homme avec deux épouses : Mère d\'un côté, 2e épouse de l\'autre, demi-frères à leur place.', 0, f => {
  const ix = f.F('Index', 1980, { dis: [K('cancer_sein', 42)] });
  const gpp = f.M('GP pat', 1925, { dec: 1, age: 81 }), gmp = f.F('GM pat', 1927);
  const gpm = f.M('GP mat', 1926, { dec: 1, age: 70 }), gmm = f.F('GM mat', 1929, { dec: 1, age: 88 });
  const pe = f.M('Père', 1950), me = f.F('Mère', 1953, { dec: 1, age: 49, dis: [K('cancer_ovaire', 47)] });
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  f.kids(pe, me, [['F', 'Sœur', 1983]]);
  const w2 = f.F('2e épouse', 1960);
  f.kids(pe, w2, [['M', 'Demi-frère1', 2004], ['F', 'Demi-sœur2', 2007]]);
  f.kids(gpp, gmp, [['M', 'Oncle pat', 1955]]);
  f.kids(gpm, gmm, [['F', 'Tante mat', 1956, { dis: [K('cancer_sein', 52)] }]]);
});

// 04 — both parents remarried: W1 – Père – Mère – H2
fam('04-deux-parents-remaries', 'Père et mère remariés chacun de leur côté', 'Ex-conjoints aux extrémités : 1re épouse – Père – Mère – 2e mari, chaque demi-fratrie sous son couple.', 0, f => {
  const ix = f.M('Index', 1978, { dis: [K('cancer_prostate', 46)] });
  const gpp = f.M('GP pat', 1920, { dec: 1, age: 75, dis: [K('cancer_prostate', 70)] }), gmp = f.F('GM pat', 1923, { dec: 1, age: 92 });
  const gpm = f.M('GP mat', 1924, { dec: 1, age: 60 }), gmm = f.F('GM mat', 1926, { dec: 1, age: 79, dis: [K('cancer_sein', 62)] });
  const pe = f.M('Père', 1948), me = f.F('Mère', 1952);
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  const w1 = f.F('1re épouse', 1949);
  f.kids(pe, w1, [['F', 'Demi-sœur pat1', 1970], ['M', 'Demi-frère pat2', 1973]]);
  f.kids(pe, me, [['F', 'Sœur', 1981]]);
  const h2 = f.M('2e mari', 1950);
  f.kids(h2, me, [['M', 'Demi-frère mat1', 1988], ['F', 'Demi-sœur mat2', 1990, { dis: [K('cancer_sein', 33)] }]]);
  f.kids(gpp, gmp, [['F', 'Tante pat', 1951]]);
  f.kids(gpm, gmm, [['M', 'Oncle mat', 1955]]);
});

// 05 — the mother has three successive partners
fam('05-trois-unions', 'Une femme avec trois partenaires successifs', 'Trois couples autour d\'une même personne, des enfants avec chacun : un trait de couple passe forcément au-dessus d\'un autre partenaire.', 1, f => {
  const ix = f.F('Index', 1985, { dis: [K('cancer_sein', 38)] });
  const gpm = f.M('GP mat', 1930, { dec: 1, age: 70 }), gmm = f.F('GM mat', 1932, { dec: 1, age: 66, dis: [K('cancer_ovaire', 64)] });
  const me = f.F('Mère', 1955);
  f.par(me, gpm, gmm);
  const p1 = f.M('Partenaire1', 1953);
  f.kids(p1, me, [['M', 'Demi-frère1', 1975], ['F', 'Demi-sœur2', 1977]]);
  const pe = f.M('Père', 1954);
  f.par(ix, pe, me);
  f.kids(pe, me, [['M', 'Frère', 1987]]);
  const p3 = f.M('Partenaire3', 1950);
  f.kids(p3, me, [['F', 'Demi-sœur3', 1995]]);
  f.kids(gpm, gmm, [['F', 'Tante mat', 1958, { dis: [K('cancer_sein', 49)] }]]);
  const gpp = f.M('GP pat', 1928, { dec: 1, age: 80 }), gmp = f.F('GM pat', 1930, { dec: 1, age: 85 });
  f.par(pe, gpp, gmp);
});

// 06 — chain of unions A–B, B–C, C–D, D–E
fam('06-chaine-unions', 'Chaîne de remariages sur cinq personnes', 'A–B, B–C, C–D, D–E : chaque personne relie deux couples, ordre linéaire obligatoire.', 0, f => {
  const ix = f.F('Index', 1990);
  const a = f.M('A', 1945), b = f.F('B', 1948), c = f.M('C', 1955), d = f.F('D', 1958, { dis: [K('cancer_sein', 50)] }), e = f.M('E', 1950);
  f.kids(a, b, [['M', 'Enfant AB1', 1968], ['F', 'Enfant AB2', 1970]]);
  f.kids(c, b, [['F', 'Enfant BC', 1980]]);
  f.par(ix, c, d);
  f.kids(c, d, [['M', 'Frère', 1993]]);
  f.kids(e, d, [['M', 'Enfant DE', 2000]]);
  const gpc = f.M('GP pat', 1925, { dec: 1, age: 80 }), gmc = f.F('GM pat', 1928, { dec: 1, age: 77 });
  f.par(c, gpc, gmc);
  const gpd = f.M('GP mat', 1930, { dec: 1, age: 60 }), gmd = f.F('GM mat', 1932, { dec: 1, age: 70, dis: [K('cancer_ovaire', 68)] });
  f.par(d, gpd, gmd);
});

// 07 — the parents are first cousins
fam('07-cousins-germains', 'Parents cousins germains', 'Une boucle de consanguinité : double trait, ascendance commune. Bennett autorise de dupliquer un individu.', 1, f => {
  const ix = f.M('Index', 2010, { dis: [K('rétinite pigmentaire', 8)] });
  const g1 = f.M('AGP', 1900, { dec: 1, age: 75 }), g2 = f.F('AGM', 1903, { dec: 1, age: 80 });
  const [gpp, gmm] = f.kids(g1, g2, [['M', 'GP pat', 1930], ['F', 'GM mat', 1933]]);
  f.kids(g1, g2, [['M', 'Grand-oncle', 1936]]);
  const gmp = f.F('GM pat', 1932), gpm = f.M('GP mat', 1931, { dec: 1, age: 70 });
  const [pe] = f.kids(gpp, gmp, [['M', 'Père', 1975]]);
  f.kids(gpp, gmp, [['F', 'Tante pat', 1978]]);
  const [me] = f.kids(gpm, gmm, [['F', 'Mère', 1980]]);
  f.kids(gpm, gmm, [['M', 'Oncle mat', 1977]]);
  f.par(ix, pe, me);
  f.kids(pe, me, [['F', 'Sœur', 2006], ['M', 'Frère', 2013, { dis: [K('rétinite pigmentaire', 6)] }], ['F', 'Sœur2', 2016]]);
});

// 08 — two brothers marry two sisters
fam('08-doubles-cousins', 'Deux frères épousent deux sœurs', 'Deux couples entre les mêmes fratries : doubles cousins germains (une boucle : un croisement inévitable).', 1, f => {
  const ix = f.F('Index', 1978, { dis: [K('cancer_colon', 45)] });
  const gpp = f.M('GP pat', 1920, { dec: 1, age: 70, dis: [K('cancer_colon', 66)] }), gmp = f.F('GM pat', 1923, { dec: 1, age: 82 });
  const gpm = f.M('GP mat', 1922, { dec: 1, age: 77 }), gmm = f.F('GM mat', 1925, { dec: 1, age: 80, dis: [K('cancer_utérus', 55)] });
  const [pe, op] = f.kids(gpp, gmp, [['M', 'Père', 1948], ['M', 'Oncle pat', 1951]]);
  f.kids(gpp, gmp, [['F', 'Tante pat', 1954]]);
  const [me, tm] = f.kids(gpm, gmm, [['F', 'Mère', 1950], ['F', 'Tante mat', 1952, { dis: [K('cancer_colon', 58)] }]]);
  f.kids(gpm, gmm, [['M', 'Oncle mat', 1956]]);
  f.par(ix, pe, me);
  f.kids(pe, me, [['M', 'Frère', 1975]]);
  f.kids(op, tm, [['M', 'Double cousin1', 1977], ['F', 'Double cousine2', 1980, { dis: [K('cancer_colon', 40)] }]]);
});

// 09 — endogamy: two loops
fam('09-endogamie-2-boucles', 'Endogamie : deux boucles de consanguinité', 'Cousins germains à la génération III puis cousins issus de germains à la génération IV.', 2, f => {
  const ix = f.F('Index', 2015, { dis: [K('surdité', 1)] });
  const a = f.M('Ancêtre', 1900, { dec: 1, age: 70 }), b = f.F('Ancêtre F', 1904, { dec: 1, age: 78 });
  const [c, d, e] = f.kids(a, b, [['M', 'C', 1925], ['F', 'D', 1928], ['M', 'E', 1931]]);
  const wc = f.F('Épouse C', 1927), hd = f.M('Époux D', 1926), we = f.F('Épouse E', 1933);
  const [ff] = f.kids(c, wc, [['M', 'F', 1950]]);
  const [g] = f.kids(hd, d, [['F', 'G', 1953]]);
  const [h, i] = f.kids(e, we, [['F', 'H', 1955], ['M', 'I', 1958]]);
  const [j] = f.kids(ff, g, [['M', 'J', 1980]]);
  f.kids(ff, g, [['F', 'K', 1983, { dis: [K('surdité', 2)] }]]);
  const hh = f.M('Époux H', 1954);
  const [l] = f.kids(hh, h, [['F', 'L', 1985]]);
  const wi = f.F('Épouse I', 1960);
  f.kids(i, wi, [['M', 'Fils I', 1986]]);
  f.par(ix, j, l);
  f.kids(j, l, [['M', 'Frère', 2012, { dis: [K('surdité', 1)] }], ['M', 'Frère2', 2018]]);
});

// 10 — sibling exchange between the two sides
fam('10-familles-croisees', 'Échange entre deux fratries', 'Père × Mère et Tante paternelle × Oncle maternel : deux couples entre les deux familles.', 1, f => {
  const ix = f.F('Index', 1985, { dis: [K('cancer_sein', 37)] });
  const gpp = f.M('GP pat', 1925, { dec: 1, age: 82 }), gmp = f.F('GM pat', 1928, { dec: 1, age: 60, dis: [K('cancer_sein', 55)] });
  const gpm = f.M('GP mat', 1926, { dec: 1, age: 75 }), gmm = f.F('GM mat', 1930, { dec: 1, age: 85 });
  const [op, pe, tp] = f.kids(gpp, gmp, [['M', 'Oncle pat', 1950], ['M', 'Père', 1953], ['F', 'Tante pat', 1956, { dis: [K('cancer_sein', 48)] }]]);
  const [me, om, tm] = f.kids(gpm, gmm, [['F', 'Mère', 1955], ['M', 'Oncle mat', 1957], ['F', 'Tante mat', 1960]]);
  f.par(ix, pe, me);
  f.kids(pe, me, [['M', 'Frère', 1982], ['F', 'Sœur', 1988]]);
  f.kids(om, tp, [['F', 'Cousine croisée1', 1980, { dis: [K('cancer_sein', 41)] }], ['M', 'Cousin croisé2', 1983]]);
  const wop = f.F('Épouse oncle pat', 1952), htm = f.M('Époux tante mat', 1958);
  f.kids(op, wop, [['M', 'Cousin pat', 1978]]);
  f.kids(htm, tm, [['F', 'Cousine mat', 1990]]);
});

// 11 — the index's in-laws drawn with their own ancestry
fam('11-belle-famille', 'Belle-famille dessinée', 'Le conjoint du cas index avec ses parents, sa fratrie et leurs enfants ; enfants et petits-enfants du couple.', 0, f => {
  const ix = f.M('Index', 1960, { dis: [K('cancer_pancréas', 62)] });
  const gpp = f.M('Père', 1930, { dec: 1, age: 70 }), gmp = f.F('Mère', 1933, { dec: 1, age: 80, dis: [K('cancer_sein', 60)] });
  f.par(ix, gpp, gmp);
  f.kids(gpp, gmp, [['F', 'Sœur', 1957], ['M', 'Frère', 1964]]);
  const bp = f.M('Beau-père', 1932, { dec: 1, age: 78 }), bm = f.F('Belle-mère', 1935, { dec: 1, age: 72, dis: [K('cancer_ovaire', 70)] });
  const [ep] = f.kids(bp, bm, [['F', 'Épouse', 1962, { dis: [K('cancer_sein', 50)] }]]);
  const [bs, bf] = f.kids(bp, bm, [['F', 'Belle-sœur', 1959], ['M', 'Beau-frère', 1965]]);
  const hbs = f.M('Époux belle-sœur', 1958), wbf = f.F('Épouse beau-frère', 1967);
  f.kids(hbs, bs, [['M', 'Neveu ép1', 1985], ['F', 'Nièce ép2', 1988]]);
  f.kids(bf, wbf, [['F', 'Nièce ép3', 1995]]);
  const [k1, k2, k3] = f.kids(ix, ep, [['F', 'Fille1', 1986, { dis: [K('cancer_sein', 36)] }], ['M', 'Fils2', 1989], ['F', 'Fille3', 1993]]);
  const h1 = f.M('Gendre', 1984), w2 = f.F('Belle-fille', 1990);
  f.kids(h1, k1, [['M', 'Petit-fils1', 2012], ['F', 'Petite-fille2', 2015]]);
  f.kids(k2, w2, [['F', 'Petite-fille3', 2020]]);
});

// 12 — founders entering at every generation
fam('12-fondateurs-decales', 'Fondateurs à toutes les générations', 'Conjoints sans parents en générations II, III, IV et V : chacun sur la ligne de sa génération.', 0, f => {
  const ix = f.F('Index', 1978, { dis: [K('cancer_sein', 45)] });
  const a = f.M('AGP', 1898, { dec: 1, age: 70 }), b = f.F('AGM', 1900, { dec: 1, age: 82 });
  const [gpp, go] = f.kids(a, b, [['M', 'GP pat', 1925], ['M', 'Grand-oncle', 1928]]);
  const gmp = f.F('GM pat', 1927, { dec: 1, age: 68, dis: [K('cancer_ovaire', 66)] }); // founder, gen II
  const wgo = f.F('Épouse grand-oncle', 1930);                                         // founder, gen II
  const [pe] = f.kids(gpp, gmp, [['M', 'Père', 1950]]);
  const [c1] = f.kids(go, wgo, [['F', 'Cousine du père', 1955, { dis: [K('cancer_sein', 47)] }]]);
  const me = f.F('Mère', 1952);                                                         // founder, gen III
  const hc1 = f.M('Époux cousine', 1953);                                               // founder, gen III
  f.par(ix, pe, me);
  const [fr] = f.kids(pe, me, [['M', 'Frère', 1975]]);
  f.kids(hc1, c1, [['F', 'Petite-cousine', 1980], ['M', 'Petit-cousin', 1983]]);
  const sp = f.M('Conjoint', 1976), wfr = f.F('Belle-sœur', 1977);                     // founders, gen IV
  const [d1] = f.kids(sp, ix, [['F', 'Fille', 2000]]);
  f.kids(fr, wfr, [['M', 'Neveu', 2004], ['F', 'Nièce', 2007]]);
  const hd1 = f.M('Gendre', 1998);                                                      // founder, gen V
  f.kids(hd1, d1, [['M', 'Petit-fils', 2023]]);
});

// 13 — twins
fam('13-jumeaux', 'Jumeaux MZ et DZ', 'Jumeaux au milieu d\'une fratrie, jumeaux mariés avec enfants, une paire par fratrie.', 0, f => {
  const ix = f.F('Index', 1985, { opt: 'JumDZ', dis: [K('cancer_sein', 38)] });
  const gpp = f.M('GP pat', 1925, { dec: 1, age: 80 }), gmp = f.F('GM pat', 1927, { dec: 1, age: 85 });
  const gpm = f.M('GP mat', 1928, { dec: 1, age: 77 }), gmm = f.F('GM mat', 1930, { dec: 1, age: 64, dis: [K('cancer_ovaire', 62)] });
  const [pe] = f.kids(gpp, gmp, [['M', 'Père', 1955]]);
  const [op] = f.kids(gpp, gmp, [['M', 'Oncle pat', 1958]]);
  const [tm0] = f.kids(gpm, gmm, [['F', 'Tante aînée', 1952]]);
  const [me, tw] = f.kids(gpm, gmm, [['F', 'Mère', 1957, { opt: 'JumMZ', dis: [K('cancer_sein', 50)] }], ['F', 'Tante jumelle', 1957, { opt: 'JumMZ', dis: [K('cancer_sein', 54)] }]]);
  f.kids(gpm, gmm, [['M', 'Oncle cadet', 1962]]);
  f.par(ix, pe, me);
  f.kids(pe, me, [['M', 'Frère aîné', 1981]]);
  f.kids(pe, me, [['M', 'Frère jumeau', 1985, { opt: 'JumDZ' }]]);
  f.kids(pe, me, [['F', 'Sœur cadette', 1990]]);
  const htw = f.M('Époux tante jumelle', 1955);
  f.kids(htw, tw, [['F', 'Cousine1', 1982], ['M', 'Cousin2', 1984]]);
  const wop = f.F('Épouse oncle pat', 1960);
  f.kids(op, wop, [['F', 'Cousine DZ1', 1990, { opt: 'JumDZ' }], ['M', 'Cousin DZ2', 1990, { opt: 'JumDZ' }], ['F', 'Cousine3', 1994]]);
  const htm0 = f.M('Époux tante aînée', 1950);
  f.kids(htm0, tm0, [['M', 'Cousin MZ1', 1978, { opt: 'JumMZ' }], ['M', 'Cousin MZ2', 1978, { opt: 'JumMZ' }]]);
  const sp = f.M('Conjoint', 1983);
  f.kids(sp, ix, [['F', 'Fille', 2012], ['F', 'Fille2', 2015]]);
});

// 14 — special options
fam('14-options-speciales', 'Options : adopté, FCS, IMG, grossesse, sexe inconnu', 'Symboles particuliers (triangle, losange, traits pointillés) au milieu des fratries.', 0, f => {
  const ix = f.F('Index', 1988, { dis: [K('cancer_sein', 35)] });
  const gpp = f.M('GP pat', 1930, { dec: 1, age: 72 }), gmp = f.F('GM pat', 1932, { dec: 1, age: 50, dis: [K('cancer_sein', 48)] });
  const gpm = f.M('GP mat', 1933, { dec: 1, age: 80 }), gmm = f.F('GM mat', 1935, { dec: 1, age: 90 });
  const pe = f.M('Père', 1958), me = f.F('Mère', 1960);
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  f.kids(pe, me, [['U', 'FCS', null, { opt: 'FCS' }], ['M', 'Frère adopté', 1986, { opt: 'Adopté' }]]);
  f.kids(pe, me, [['U', 'IMG', null, { opt: 'IMG' }], ['F', 'Sœur', 1992]]);
  f.kids(gpp, gmp, [['U', 'Enfant', null, { dec: 1, age: 0 }], ['F', 'Tante pat', 1962, { dis: [K('cancer_sein', 40)] }], ['M', 'Oncle pat', 1964, { dec: 1, age: 20 }]]);
  f.kids(gpm, gmm, [['U', 'Fratrie mat', null], ['F', 'Tante mat', 1965]]);
  const sp = f.M('Conjoint', 1986);
  f.kids(sp, ix, [['M', 'Fils', 2014], ['U', 'FCS', null, { opt: 'FCS' }], ['U', 'Grossesse', null, { opt: 'Grossesse' }]]);
});

// 15 — very wide sibship
fam('15-fratrie-large', 'Fratrie de 12, tous mariés avec enfants', 'Largeur : 12 couples côte à côte et une trentaine de cousins.', 0, f => {
  const ix = f.M('Index', 1975, { dis: [K('cancer_colon', 47)] });
  const gpp = f.M('GP pat', 1915, { dec: 1, age: 70, dis: [K('cancer_colon', 60)] }), gmp = f.F('GM pat', 1918, { dec: 1, age: 88 });
  const me = f.F('Mère', 1948);
  const names = ['Jean', 'Marie', 'Pierre', 'Anne', 'Louis', 'Père', 'Jeanne', 'Paul', 'Rose', 'Henri', 'Lucie', 'Joseph'];
  const sexes = ['M', 'F', 'M', 'F', 'M', 'M', 'F', 'M', 'F', 'M', 'F', 'M'];
  names.forEach((n, k) => {
    const dis = (k === 2 || k === 8) ? [K('cancer_colon', 50 + k)] : (k === 3 ? [K('cancer_utérus', 52)] : []);
    const id = f.par(f.p(sexes[k], n, { yob: 1938 + 2 * k, dis }), gpp, gmp);
    if (n === 'Père') {
      f.par(ix, id, me);
      f.kids(id, me, [['F', 'Sœur', 1972], ['M', 'Frère', 1979]]);
      return;
    }
    const sp = f.p(sexes[k] === 'M' ? 'F' : 'M', 'Conj. ' + n, { yob: 1938 + 2 * k });
    const [fa, mo] = sexes[k] === 'M' ? [id, sp] : [sp, id];
    const nk = 2 + (k % 3);
    f.kids(fa, mo, Array.from({ length: nk }, (_, j) => [j % 2 ? 'F' : 'M', 'Cousin ' + (k + 1) + '.' + (j + 1), 1962 + 2 * k + j]));
  });
});

// 16 — seven generations
fam('16-sept-generations', 'Sept générations', 'Profondeur : des arrière-arrière-grands-parents aux petits-enfants du cas index, un collatéral par génération.', 0, f => {
  const ix = f.F('Index', 1960, { dis: [K('cancer_sein', 48)] });
  const g1a = f.M('AAGP', 1850, { dec: 1, age: 70 }), g1b = f.F('AAGM', 1854, { dec: 1, age: 75 });
  const [g2a] = f.kids(g1a, g1b, [['M', 'AGP', 1878, { dec: 1, age: 80 }]]);
  const [c2] = f.kids(g1a, g1b, [['F', 'Grand-tante AGP', 1882, { dec: 1, age: 60 }]]);
  const g2b = f.F('AGM', 1880, { dec: 1, age: 55, dis: [K('cancer_sein', 50)] });
  const hc2 = f.M('Époux GT', 1879, { dec: 1, age: 70 });
  f.kids(hc2, c2, [['M', 'Cousin AGP', 1905, { dec: 1, age: 70 }]]);
  const [g3a] = f.kids(g2a, g2b, [['M', 'GP pat', 1905, { dec: 1, age: 77 }]]);
  const [c3] = f.kids(g2a, g2b, [['F', 'Grand-tante', 1908, { dec: 1, age: 45, dis: [K('cancer_ovaire', 44)] }]]);
  const g3b = f.F('GM pat', 1907, { dec: 1, age: 90 });
  const hc3 = f.M('Époux grand-tante', 1906, { dec: 1, age: 60 });
  f.kids(hc3, c3, [['F', 'Cousine du père', 1935, { dis: [K('cancer_sein', 52)] }]]);
  const [pe] = f.kids(g3a, g3b, [['M', 'Père', 1932, { dec: 1, age: 80 }]]);
  const [c4] = f.kids(g3a, g3b, [['F', 'Tante', 1935]]);
  const me = f.F('Mère', 1934, { dec: 1, age: 85 });
  const hc4 = f.M('Époux tante', 1933);
  f.kids(hc4, c4, [['M', 'Cousin', 1962]]);
  f.par(ix, pe, me);
  const [c5] = f.kids(pe, me, [['M', 'Frère', 1963]]);
  const wc5 = f.F('Belle-sœur', 1965);
  f.kids(c5, wc5, [['F', 'Nièce', 1992]]);
  const sp = f.M('Conjoint', 1958);
  const [k1, k2] = f.kids(sp, ix, [['F', 'Fille', 1985, { dis: [K('cancer_sein', 39)] }], ['M', 'Fils', 1988]]);
  const hk1 = f.M('Gendre', 1983), wk2 = f.F('Belle-fille', 1990);
  const [gk1] = f.kids(hk1, k1, [['F', 'Petite-fille', 2010]]);
  f.kids(k2, wk2, [['M', 'Petit-fils', 2016]]);
  void gk1;
});

// 17 — oncogenetics family with long labels
fam('17-onco-libelles-longs', 'Famille sein-ovaire avec libellés longs', 'Chevauchement des libellés : jusqu\'à 3 maladies par personne, textes libres longs, fratries serrées.', 0, f => {
  const ix = f.F('Index', 1972, { dis: [K('cancer_sein', 38), K('cancer_sein2', 49), K('cancer_ovaire', 52)] });
  const gpp = f.M('GP pat', 1915, { dec: 1, age: 71, dis: [K('cancer_prostate', 68), K('adénocarcinome pancréatique métastatique', 70)] });
  const gmp = f.F('GM pat', 1918, { dec: 1, age: 58, dis: [K('cancer_sein', 45), K('cancer_ovaire', 57)] });
  const gpm = f.M('GP mat', 1912, { dec: 1, age: 80, dis: [K('leucémie lymphoïde chronique', 75)] });
  const gmm = f.F('GM mat', 1916, { dec: 1, age: 93 });
  const pe = f.M('Père', 1944, { dis: [K('cancer_prostate', 66), K('mélanome', 70)] });
  const me = f.F('Mère', 1947, { dis: [K('hypothyroïdie auto-immune', 40)] });
  f.par(pe, gpp, gmp); f.par(me, gpm, gmm); f.par(ix, pe, me);
  const [t1, t2, o1] = f.kids(gpp, gmp, [['F', 'Tante pat1', 1940, { dec: 1, age: 46, dis: [K('cancer_ovaire', 44), K('cancer_sein', 39)] }],
    ['F', 'Tante pat2', 1942, { dis: [K('cancer_sein', 41), K('cancer_sein2', 55), K('carcinome canalaire in situ', 62)] }],
    ['M', 'Oncle pat', 1948, { dis: [K('cancer_sein', 60), K('cancer_prostate', 61)] }]]);
  const h1 = f.M('Époux tante1', 1938), h2 = f.M('Époux tante2', 1940), w1 = f.F('Épouse oncle', 1950);
  f.kids(h1, t1, [['F', 'Cousine1', 1962, { dis: [K('cancer_sein', 35), K('cancer_ovaire', 48)] }], ['F', 'Cousine2', 1965]]);
  f.kids(h2, t2, [['M', 'Cousin3', 1966, { dis: [K('cancer_pancréas', 55)] }], ['F', 'Cousine4', 1968, { dis: [K('cancer_sein', 42), K('cancer_sein2', 47)] }], ['F', 'Cousine5', 1971]]);
  f.kids(o1, w1, [['F', 'Cousine6', 1975, { dis: [K('cancer_sein', 33)] }], ['F', 'Cousine7', 1978], ['M', 'Cousin8', 1981]]);
  const [tm1, om1] = f.kids(gpm, gmm, [['F', 'Tante mat', 1945, { dis: [K('cancer_colon', 65), K('polypes', 60)] }], ['M', 'Oncle mat', 1950, { dis: [K('cancer_estomac', 58), K('cancer_colon', 62)] }]]);
  const h3 = f.M('Époux tante mat', 1943), w3 = f.F('Épouse oncle mat', 1952, { dis: [K('cancer_sein', 70)] });
  f.kids(h3, tm1, [['M', 'Cousin9', 1970], ['F', 'Cousine10', 1974, { dis: [K('cancer_utérus', 50)] }]]);
  f.kids(om1, w3, [['F', 'Cousine11', 1980]]);
  const [s1, s2] = f.kids(pe, me, [['F', 'Sœur1', 1968, { dis: [K('cancer_sein', 44), K('cancer_ovaire', 54)] }], ['F', 'Sœur2', 1970, { dis: [K('cancer_sein', 46)] }]]);
  f.kids(pe, me, [['M', 'Frère', 1975, { dis: [K('cancer_prostate', 50)] }]]);
  const hs1 = f.M('Beau-frère1', 1966), hs2 = f.M('Beau-frère2', 1968);
  f.kids(hs1, s1, [['F', 'Nièce1', 1992, { dis: [K('cancer_sein', 30)] }], ['F', 'Nièce2', 1995]]);
  f.kids(hs2, s2, [['M', 'Neveu3', 1996]]);
  const sp = f.M('Conjoint', 1970);
  f.kids(sp, ix, [['F', 'Fille1', 1998], ['F', 'Fille2', 2001], ['M', 'Fils', 2004]]);
});

// 18 — the index has two partners; her sister marries the brother of the first one
fam('18-index-deux-unions', 'Cas index avec deux unions et belle-famille croisée', 'Deux partenaires du cas index ; sa sœur épouse le frère du 1er partenaire, dont les parents sont dessinés.', 1, f => {
  const ix = f.F('Index', 1975, { dis: [K('cancer_sein', 45)] });
  const pe = f.M('Père', 1945, { dis: [K('cancer_prostate', 70)] }), me = f.F('Mère', 1948, { dec: 1, age: 60, dis: [K('cancer_ovaire', 58)] });
  f.par(ix, pe, me);
  const [so] = f.kids(pe, me, [['F', 'Sœur', 1978]]);
  f.kids(pe, me, [['M', 'Frère', 1972]]);
  const bp = f.M('Père P1', 1944), bm = f.F('Mère P1', 1947);
  const [p1, b1] = f.kids(bp, bm, [['M', 'Partenaire1', 1973], ['M', 'Frère P1', 1976]]);
  f.kids(p1, ix, [['M', 'Fils1', 1996], ['F', 'Fille2', 1999]]);
  const p2 = f.M('Partenaire2', 1970);
  f.kids(p2, ix, [['F', 'Fille3', 2008]]);
  f.kids(b1, so, [['M', 'Neveu double', 2002], ['F', 'Nièce double', 2005]]);
  const gpm = f.M('GP mat', 1920, { dec: 1, age: 70 }), gmm = f.F('GM mat', 1922, { dec: 1, age: 55, dis: [K('cancer_sein', 50)] });
  f.par(me, gpm, gmm);
  f.kids(gpm, gmm, [['F', 'Tante mat', 1950, { dis: [K('cancer_ovaire', 61)] }]]);
});

// 19 — Lynch family, maternal side heavy, paternal side empty
fam('19-lynch-asymetrique', 'Famille Lynch très asymétrique', 'Côté maternel chargé (6 frères et sœurs mariés avec enfants), côté paternel vide : équilibre gauche/droite.', 0, f => {
  const ix = f.M('Index', 1970, { dis: [K('cancer_colon', 42)] });
  const pe = f.M('Père', 1940, { dec: 1, age: 75 });
  const gpm = f.M('GP mat', 1910, { dec: 1, age: 55, dis: [K('cancer_colon', 50)] }), gmm = f.F('GM mat', 1913, { dec: 1, age: 82 });
  const me = f.F('Mère', 1942, { dis: [K('cancer_utérus', 48), K('cancer_colon', 60)] });
  f.par(me, gpm, gmm); f.par(ix, pe, me);
  f.kids(pe, me, [['F', 'Sœur', 1966, { dis: [K('cancer_utérus', 45)] }], ['M', 'Frère', 1974]]);
  const sib = [['M', 'Oncle1', 1934, [K('cancer_colon', 45)]], ['F', 'Tante2', 1936, [K('cancer_utérus', 50), K('cancer_ovaire', 52)]], ['M', 'Oncle3', 1938, []],
    ['F', 'Tante4', 1944, [K('cancer_estomac', 61)]], ['M', 'Oncle5', 1946, [K('cancer_rein', 58)]], ['F', 'Tante6', 1949, []]];
  sib.forEach(([s, n, y, dis], k) => {
    const id = f.par(f.p(s, n, { yob: y, dis }), gpm, gmm);
    const sp = f.p(s === 'M' ? 'F' : 'M', 'Conj. ' + n, { yob: y + 1 });
    const [fa, mo] = s === 'M' ? [id, sp] : [sp, id];
    f.kids(fa, mo, Array.from({ length: 2 + (k % 2) }, (_, j) => [j % 2 ? 'F' : 'M', 'Cousin ' + (k + 1) + '.' + (j + 1), y + 25 + 2 * j,
      { dis: (k + j) % 3 === 0 ? [K('cancer_colon', 40 + j)] : [] }]));
  });
});

// 20 — everything at once
fam('20-monstre', 'Tout à la fois (environ 50 personnes)', 'Parents cousins germains, remariages des deux parents, jumeaux, belle-famille, cinq générations.', 3, f => {
  const ix = f.F('Index', 1975, { opt: 'JumMZ', dis: [K('cancer_sein', 40), K('cancer_ovaire', 49)] });
  const a = f.M('AGP', 1890, { dec: 1, age: 75 }), b = f.F('AGM', 1893, { dec: 1, age: 70, dis: [K('cancer_sein', 60)] });
  const [gpp, gmm, go] = f.kids(a, b, [['M', 'GP pat', 1918], ['F', 'GM mat', 1921, { dis: [K('cancer_ovaire', 66)] }], ['M', 'Grand-oncle', 1924]]);
  const gmp = f.F('GM pat', 1920, { dec: 1, age: 81 }), gpm = f.M('GP mat', 1919, { dec: 1, age: 60 });
  const wgo = f.F('Épouse grand-oncle', 1926);
  const [pe, tp] = f.kids(gpp, gmp, [['M', 'Père', 1945], ['F', 'Tante pat', 1948, { dis: [K('cancer_sein', 44)] }]]);
  const [me, om] = f.kids(gpm, gmm, [['F', 'Mère', 1947, { dis: [K('cancer_sein', 51)] }], ['M', 'Oncle mat', 1950]]);
  const [cgo1] = f.kids(go, wgo, [['F', 'Cousine du père', 1950, { dis: [K('cancer_ovaire', 58)] }], ['M', 'Cousin du père', 1953]]);
  // Père's first wife, Mère's second husband
  const w1 = f.F('1re épouse', 1946);
  f.kids(pe, w1, [['M', 'Demi-frère pat', 1968]]);
  f.par(ix, pe, me);
  f.kids(pe, me, [['F', 'Sœur jumelle', 1975, { opt: 'JumMZ', dis: [K('cancer_sein', 45)] }], ['M', 'Frère', 1979]]);
  const h2 = f.M('2e mari', 1944);
  const [dsm] = f.kids(h2, me, [['F', 'Demi-sœur mat', 1988]]);
  // collaterals
  const htp = f.M('Époux tante pat', 1946), wom = f.F('Épouse oncle mat', 1952);
  f.kids(htp, tp, [['F', 'Cousine DZ1', 1972, { opt: 'JumDZ', dis: [K('cancer_sein', 39)] }], ['M', 'Cousin DZ2', 1972, { opt: 'JumDZ' }]]);
  f.kids(om, wom, [['M', 'Cousin mat1', 1976], ['F', 'Cousine mat2', 1980]]);
  const hc = f.M('Époux cousine du père', 1949);
  f.kids(hc, cgo1, [['F', 'Petite-cousine', 1975, { dis: [K('cancer_sein', 41)] }]]);
  // the index's husband and his family
  const bp = f.M('Beau-père', 1944, { dec: 1, age: 70, dis: [K('cancer_colon', 66)] }), bm = f.F('Belle-mère', 1947);
  const [sp] = f.kids(bp, bm, [['M', 'Conjoint', 1973]]);
  const [bs] = f.kids(bp, bm, [['F', 'Belle-sœur', 1976]]);
  const hbs = f.M('Époux belle-sœur', 1974);
  f.kids(hbs, bs, [['M', 'Neveu ép1', 2002], ['F', 'Nièce ép2', 2005]]);
  const [k1, k2] = f.kids(sp, ix, [['F', 'Fille1', 1998], ['M', 'Fils2', 2001]]);
  f.kids(sp, ix, [['F', 'Fille3', 2006]]);
  // the twin sister's family
  const tw = f.rows.find(r => r.Name === 'Sœur jumelle').IndivID;
  const htw = f.M('Époux sœur jumelle', 1972);
  f.kids(htw, tw, [['F', 'Nièce1', 2000, { dis: [K('cancer_sein', 24)] }], ['M', 'Neveu2', 2003]]);
  const frere = f.rows.find(r => r.Name === 'Frère').IndivID;
  const wfr = f.F('Belle-sœur2', 1981);
  f.kids(frere, wfr, [['M', 'Neveu3', 2010], ['F', 'Nièce4', 2012]]);
  const hdsm = f.M('Époux demi-sœur', 1986);
  f.kids(hdsm, dsm, [['M', 'Neveu5', 2015]]);
  // grandchildren
  const hk1 = f.M('Gendre', 1996);
  f.kids(hk1, k1, [['F', 'Petite-fille', 2022]]);
  void k2;
});

// 21 — couples with no children (Option "SansEnfant": a bar under the couple, Bennett)
fam('21-sans-enfant', 'Couples sans enfant (SansEnfant)', 'Option SansEnfant : cas index, frère, tante, 2e épouse du père et 1re union d\'un oncle sans enfant ; un trait barré sous chaque couple, pas de symbole.', 0, f => {
  const none = (fa, mo) => f.kids(fa, mo, [['U', 'Sans enfant', null, { opt: 'SansEnfant' }]]);
  const ix = f.F('Index', 1980, { dis: [K('cancer_sein', 43)] });
  const gpp = f.M('GP pat', 1925, { dec: 1, age: 79 }), gmp = f.F('GM pat', 1928, { dec: 1, age: 84 });
  const gpm = f.M('GP mat', 1927, { dec: 1, age: 70 }), gmm = f.F('GM mat', 1930, { dec: 1, age: 62, dis: [K('cancer_ovaire', 60)] });
  const [tp] = f.kids(gpp, gmp, [['F', 'Tante pat', 1949]]);
  const [pe] = f.kids(gpp, gmp, [['M', 'Père', 1951]]);
  const [op] = f.kids(gpp, gmp, [['M', 'Oncle pat', 1955]]);
  const [me] = f.kids(gpm, gmm, [['F', 'Mère', 1953, { dis: [K('cancer_sein', 58)] }]]);
  const [om] = f.kids(gpm, gmm, [['M', 'Oncle mat', 1957]]);
  f.par(ix, pe, me);
  const [fr] = f.kids(pe, me, [['M', 'Frère', 1977]]);
  const [so] = f.kids(pe, me, [['F', 'Sœur', 1984]]);
  const sp = f.M('Conjoint', 1978);
  none(sp, ix);                                    // the index case and her husband
  const w2 = f.F('2e épouse', 1958);
  none(pe, w2);                                    // the father's second marriage
  const wfr = f.F('Belle-sœur', 1979);
  none(fr, wfr);
  const hso = f.M('Beau-frère', 1982);
  f.kids(hso, so, [['F', 'Nièce', 2010], ['M', 'Neveu', 2013]]);
  const htp = f.M('Époux tante pat', 1947);
  none(htp, tp);
  const wop = f.F('Épouse oncle pat', 1957);
  f.kids(op, wop, [['M', 'Cousin pat', 1985]]);
  const w1om = f.F('1re compagne', 1958), w2om = f.F('2e compagne', 1962);
  none(om, w1om);                                  // first union without children, second with
  f.kids(om, w2om, [['F', 'Cousine mat', 1992]]);
});

// ---------- checks (GeneTree_rules) and output ----------
const KEYS = ['FamID', 'Name', 'IndivID', 'FathID', 'MothID', 'Sex', 'Affected', 'Deceased', 'Age', 'Yob', 'Option',
  'Disease1', 'Age1', 'Disease2', 'Age2', 'Disease3', 'Age3', 'comment'];
const CANCER = /^(cancer_|mélanome$)/;
function check(fm) {
  const rows = fm.rows, byId = new Map(rows.map(r => [r.IndivID, r])), err = [];
  if (byId.size !== rows.length) err.push('IndivID not unique');
  if (rows.filter(r => r.proband).length !== 1 || !byId.get('1').proband) err.push('proband must be "1" only');
  for (const r of rows) {
    for (const k of KEYS) if (!(k in r)) err.push(r.Name + ': missing ' + k);
    if (r.FamID !== rows[0].FamID) err.push('several FamID');
    if ((r.FathID === '0') !== (r.MothID === '0')) err.push(r.Name + ': parents not in pair');
    if (r.FathID !== '0' && byId.get(r.FathID).Sex !== 'M') err.push(r.Name + ': father not M');
    if (r.MothID !== '0' && byId.get(r.MothID).Sex !== 'F') err.push(r.Name + ': mother not F');
    if (r.FathID !== '0' && (!byId.has(r.FathID) || !byId.has(r.MothID))) err.push(r.Name + ': unknown parent');
    const cancer = [r.Disease1, r.Disease2, r.Disease3].some(d => CANCER.test(d));
    if ((r.proband || cancer) && !r.Yob) err.push(r.Name + ': Yob missing');
    if (!['', 'FCS', 'IMG', 'Grossesse', 'JumMZ', 'JumDZ', 'Adopté', 'SansEnfant'].includes(r.Option)) err.push(r.Name + ': bad Option');
    if (r.Option === 'SansEnfant') {   // the bar under a couple with no children: not a person
      if (r.FathID === '0' || r.Sex !== 'U') err.push(r.Name + ': SansEnfant needs both parents and Sex U');
      if (rows.some(c => c.FathID === r.IndivID || c.MothID === r.IndivID)) err.push(r.Name + ': SansEnfant with children');
      if (rows.some(c => c !== r && c.FathID === r.FathID && c.MothID === r.MothID)) err.push(r.Name + ': SansEnfant beside children of the couple');
    }
  }
  // no cycle
  const seen = new Map();
  const visit = id => { if (id === '0') return; if (seen.get(id) === 1) throw new Error('cycle at ' + id); if (seen.get(id) === 2) return;
    seen.set(id, 1); const r = byId.get(id); visit(r.FathID); visit(r.MothID); seen.set(id, 2); };
  rows.forEach(r => visit(r.IndivID));
  // every non-founder couple is drawn: a founder must have a partner (otherwise isolated)
  const inCouple = new Set(rows.flatMap(r => r.FathID === '0' ? [] : [r.FathID, r.MothID]));
  for (const r of rows) if (r.FathID === '0' && !inCouple.has(r.IndivID)) err.push(r.Name + ': founder with no child (isolated)');
  if (err.length) throw new Error(fm.file + ':\n  ' + err.join('\n  '));
}

const dir = __dirname;
const index = [];
for (const fm of families) {
  check(fm);
  fs.writeFileSync(path.join(dir, fm.file + '.json'), JSON.stringify(fm.rows, null, 1) + '\n');
  index.push({ file: fm.file + '.json', title: fm.title, tests: fm.tests, target_crossings: fm.target, people: fm.rows.length });
}
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(index, null, 1) + '\n');
console.log(index.map(i => i.file + ' ' + i.people).join('\n'));
console.log('total', index.reduce((s, i) => s + i.people, 0));
