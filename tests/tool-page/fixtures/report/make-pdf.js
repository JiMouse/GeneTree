// Makes the PDF forms: the examples of the site (data/report-templates/) and those of tests/tool-page/report_pdf.js.
//   node make-pdf.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..', '..', '..');
const { PDFDocument, StandardFonts, rgb } = require(path.join(root, 'package/vendor/pdf-lib/pdf-lib.min.js'));
const DATE = new Date('2026-12-30T00:00:00Z');

async function form(file, title, draw) {
  const doc = await PDFDocument.create({ updateMetadata: false }), page = doc.addPage([595, 842]), f = doc.getForm();
  doc.setTitle(title); doc.setCreationDate(DATE); doc.setModificationDate(DATE);
  const plain = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), black = rgb(0, 0, 0), grey = rgb(.55, .55, .55);
  const at = { page, f, doc,
    say: (s, x, y, size = 9, font = plain) => page.drawText(s, { x, y, size, font }),
    head: (s, x, y) => page.drawText(s, { x, y, size: 10, font: bold }),
    line: (x1, x2, y) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: .5, color: grey }),
    box: (x, y, width, height) => page.drawRectangle({ x, y, width, height, borderWidth: .7, borderColor: black }),
    field: (name, x, y, width, height = 14, many = false, size = 9) => {
      const t = f.createTextField(name);
      if (many) t.enableMultiline();
      t.addToPage(page, { x, y, width, height, borderWidth: 0, backgroundColor: undefined, font: plain });
      t.setFontSize(size);
      return t;
    },
    tick: (name, words, x, y) => {
      f.createCheckBox(name).addToPage(page, { x, y: y - 1.5, width: 9, height: 9, borderWidth: .7, borderColor: black });
      page.drawText(words, { x: x + 14, y, size: 9, font: plain });
    },
    // "label ______", the field over the line
    ask: (label, name, x, y, to) => { const w = plain.widthOfTextAtSize(label, 9) + 4; at.say(label, x, y); at.line(x + w, to, y - 2); return at.field(name, x + w, y - 3.5, to - x - w); } };
  await draw(at);
  fs.writeFileSync(file, await doc.save({ useObjectStreams: false }));
}

// An invented form, to adapt: no hospital uses it
const example = (w) => async (p) => {
  p.say(w.title, 40, 795, 15); p.say(w.example, 40, 780, 8);
  p.box(40, 672, 515, 98); p.line(297, 297.1, 672);
  p.head(w.patient, 48, 755); p.head(w.prescriber, 305, 755);
  p.ask(w.last, w.t.last, 48, 737, 285); p.ask(w.first, w.t.first, 48, 719, 285); p.ask(w.born, w.t.born, 48, 701, 285);
  p.say(w.sex, 48, 683); p.tick(w.t.f, w.f, 90, 683); p.tick(w.t.m, w.m, 130, 683);
  p.ask(w.name, w.t.name, 305, 737, 545); p.ask(w.licence, w.t.licence, 305, 719, 545); p.ask(w.unit, w.t.unit, 305, 701, 545); p.ask(w.date, w.t.date, 305, 683, 420);
  p.head(w.sample, 48, 650); p.tick(w.blood, w.blood, 48, 633); p.tick(w.saliva, w.saliva, 180, 633); p.tick(w.dna, w.dna, 312, 633);
  p.head(w.history, 48, 606); p.box(40, 540, 515, 60); p.field(w.t.history, 43, 543, 509, 54, true);
  p.head(w.test, 48, 518);
  p.tick(w.t.index, w.index, 48, 501);
  w.panels.forEach(([name, tag], i) => p.tick(tag, name, 66 + (i % 3) * 160, 484 - Math.floor(i / 3) * 16));
  p.tick(w.t.relative, w.relative, 48, 444);
  p.ask(w.gene, w.t.gene, 66, 427, 220); p.ask(w.variant, w.t.variant, 235, 427, 545); p.ask(w.carrier, w.t.carrier, 66, 409, 380);
  p.head(w.urgent, 48, 384); p.tick(w.urgentYes, w.yes, 110, 384); p.ask(w.before, w.t.before, 180, 384, 420);
  p.head(w.sign, 305, 350); p.box(305, 285, 250, 58);
};
const FR = { title: 'Prescription d\'une analyse génétique', example: 'Formulaire d\'exemple de GeneTree, à adapter. Il n\'appartient à aucun laboratoire.', patient: 'Patient', prescriber: 'Prescripteur',
  last: 'Nom :', first: 'Prénom :', born: 'Date de naissance :', sex: 'Sexe :', f: 'F', m: 'M', name: 'Nom :', licence: 'RPPS :', unit: 'Service :', date: 'Date :', sample: 'Prélèvement',
  blood: 'Sang EDTA', saliva: 'Salive', dna: 'ADN extrait', history: 'Histoire personnelle', test: 'Analyse demandée', index: 'Cas index : panel', relative: 'Apparenté : variation familiale connue',
  gene: 'Gène :', variant: 'Variation :', carrier: 'Identifiée chez :', urgent: 'Urgent', urgentYes: 'Urgent', yes: 'Oui', before: 'Réponse souhaitée le :', sign: 'Signature du prescripteur',
  panels: [['Sein', 'si Sein | sein + sans variation familiale'], ['Ovaire', 'si Ovaire | ovaire + sans variation familiale'], ['Côlon, rectum', 'si Côlon, rectum | colon + sans variation familiale, rectum + sans variation familiale, colorectal + sans variation familiale'], ['Prostate', 'si Prostate | prostate + sans variation familiale'], ['Pancréas', 'si Pancréas | pancreas + sans variation familiale'], ['Autre', 'Autre panel']],
  t: { last: 'nom', first: 'prénom', born: 'date_naissance', f: 'si femme', m: 'si homme', name: 'prescripteur', licence: 'prescripteur RPPS', unit: 'prescripteur service', date: 'date_courte', history: 'pathologies | aucune pathologie notée',
    index: 'si Cas index | sans variation familiale', relative: 'si Apparenté | variation familiale', gene: 'gène familial | ', variant: 'variation connue | ', carrier: 'porteur | ', before: 'réponse souhaitée le | ' } };
const EN = { title: 'Request for a genetic test', example: 'Example form of GeneTree, to adapt. It belongs to no laboratory.', patient: 'Patient', prescriber: 'Prescriber',
  last: 'Last name:', first: 'First name:', born: 'Date of birth:', sex: 'Sex:', f: 'F', m: 'M', name: 'Name:', licence: 'Licence:', unit: 'Department:', date: 'Date:', sample: 'Sample',
  blood: 'EDTA blood', saliva: 'Saliva', dna: 'Extracted DNA', history: 'Personal history', test: 'Test requested', index: 'Index case: panel', relative: 'Relative: known familial variant',
  gene: 'Gene:', variant: 'Variant:', carrier: 'Found in:', urgent: 'Urgent', urgentYes: 'Urgent', yes: 'Yes', before: 'Answer needed by:', sign: 'Signature of the prescriber',
  panels: [['Breast', 'if Breast | breast + no familial variant'], ['Ovary', 'if Ovary | ovar + no familial variant'], ['Colon, rectum', 'if Colon, rectum | colon + no familial variant, rectum + no familial variant, colorectal + no familial variant'], ['Prostate', 'if Prostate | prostat + no familial variant'], ['Pancreas', 'if Pancreas | pancrea + no familial variant'], ['Other', 'Other panel']],
  t: { last: 'last_name', first: 'first_name', born: 'date_of_birth', f: 'if woman', m: 'if man', name: 'prescriber', licence: 'prescriber licence', unit: 'prescriber department', date: 'short_date', history: 'conditions | no condition recorded',
    index: 'if Index case | no familial variant', relative: 'if Relative | familial variant', gene: 'familial_gene | ', variant: 'known_variant | ', carrier: 'carrier | ', before: 'answer needed by | ' } };

(async () => {
  const out = (name) => path.join(root, 'data', 'report-templates', name), here = (name) => path.join(__dirname, name);
  await form(out('fr-prescription.pdf'), FR.title, example(FR));
  await form(out('en-prescription.pdf'), EN.title, example(EN));
  // braces, "#2", one field in two places, a list, words already in a field, a full field, a short one, one that must stay
  await form(here('champs.pdf'), 'Champs', async (p) => {
    p.field('{{nom}}', 40, 780, 200); p.field('nom#2', 300, 780, 200);
    const twice = p.field('prénom', 40, 750, 200); twice.addToPage(p.page, { x: 300, y: 750, width: 200, height: 14, borderWidth: 0, backgroundColor: undefined });
    const sex = p.f.createDropdown('sexe: Masculin | Féminin'); sex.addOptions(['', 'Féminin', 'Masculin']); sex.addToPage(p.page, { x: 40, y: 720, width: 100, height: 16 });
    p.field('hôpital', 40, 690, 200).setText('Hôpital inventé');
    p.field('histoire_clinique', 40, 640, 60, 20, true);
    p.field('pathologies', 40, 600, 75);
    p.field('remarque', 40, 540, 300, 50, true, 0);
    p.field('code', 40, 510, 60).setMaxLength(4);
    p.f.createCheckBox('si BRCA | BRCA1, BRCA2').addToPage(p.page, { x: 40, y: 480, width: 10, height: 10 });
    p.field('_heure', 200, 510, 60).setText('8 h'); p.f.createCheckBox('_Autre').addToPage(p.page, { x: 120, y: 480, width: 10, height: 10 });
    p.f.createCheckBox('Consentement joint').addToPage(p.page, { x: 80, y: 480, width: 10, height: 10 });
    const radio = p.f.createRadioGroup('transport'); radio.addOptionToPage('A', p.page, { x: 40, y: 450, width: 10, height: 10 }); radio.select('A');
  });
  await form(here('sans-champ.pdf'), 'Sans champ', async (p) => { p.say('Nom :', 40, 780); });
  const locked = await PDFDocument.load(fs.readFileSync(here('champs.pdf')));
  locked.encrypt({ userPassword: 'essai', ownerPassword: 'essai' });
  fs.writeFileSync(here('protege.pdf'), await locked.save({ useObjectStreams: false }));
})();
