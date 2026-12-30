"""Makes the Word templates: the examples of the site (data/report-templates/) and those of tests/tool-page/report.js.
     pip install python-docx ; python3 make.py
"""
import os, zipfile
import docx
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)

# the examples of the site, to adapt: cancer genetics and another consultation, in French and in English
def example(name, header, lines):
    d = docx.Document()
    d.styles['Normal'].font.name = 'Calibri'; d.styles['Normal'].font.size = Pt(11)
    d.sections[0].header.paragraphs[0].text = header
    for i, l in enumerate(lines):
        if l.startswith('# '): d.add_heading(l[2:], 2)
        else:
            p = d.add_paragraph(l)
            if i == 0: p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    out = os.path.join(HERE, '..', '..', '..', '..', 'data', 'report-templates'); os.makedirs(out, exist_ok=True)
    d.save(os.path.join(out, name))

FR_HEAD, EN_HEAD = 'Compte rendu de consultation - {{nom}} {{prenom}}', 'Consultation report - {{last_name}}, {{first_name}}'
FR_SEEN = '{{civilite}} {{prenom}} {{nom}}, {{sexe: né | née}} {{naissance}}, a été {{sexe: vu | vue}} en consultation de génétique. '
EN_SEEN = '{{title}} {{first_name}} {{last_name}}, born {{born}}, was seen in the genetics clinic. '
example('fr-cancer.docx', FR_HEAD, ['Le {{date}}', 'À l\'attention de {{médecin destinataire}}', FR_SEEN + 'Motif : {{motif de consultation}}.',
    'Antécédents personnels : {{type_cancer | aucun cancer noté dans l\'arbre}}.', '# Histoire familiale', '{{commentaire}}', '# Conclusion', '{{conclusion}}'])
example('fr-general.docx', FR_HEAD, ['Le {{date}}', 'À l\'attention de {{médecin destinataire}}', FR_SEEN + 'Motif : {{motif de consultation}}.', '{{variation_familiale | }}',
    'Antécédents personnels : {{pathologies | aucun noté dans l\'arbre}}.', '# Histoire familiale', '{{commentaire}}', '# Conclusion', '{{conclusion}}'])
example('en-cancer.docx', EN_HEAD, ['{{date}}', 'To: {{referring doctor}}', EN_SEEN + 'Reason: {{reason for referral}}.',
    '{{sex: His | Her | Their}} personal history: {{cancers | no cancer recorded in the pedigree}}.', '# Family history', '{{clinical_history}}', '# Conclusion', '{{conclusion}}'])
example('en-general.docx', EN_HEAD, ['{{date}}', 'To: {{referring doctor}}', EN_SEEN + 'Reason: {{reason for referral}}.', '{{familial_variant | }}',
    '{{sex: His | Her | Their}} personal history: {{conditions | none recorded in the pedigree}}.', '# Family history', '{{clinical_history}}', '# Conclusion', '{{conclusion}}'])

# what Word does to a tag: cut into runs, its look, a table, a text box, a header and a footer, an image; unknown tag
d = docx.Document()
Image.new('RGB', (20, 20), (200, 30, 30)).save('/tmp/logo.png')
s = d.sections[0]
s.header.paragraphs[0].add_run('Dossier de {{nom}} '); s.header.paragraphs[0].add_run().add_picture('/tmp/logo.png')
s.footer.paragraphs[0].text = 'Le {{ date }}'
p = d.add_paragraph('Patient : ')
for part in ('{', '{civi', 'lité}} {{pré', 'nom}} {{NOM}}'):
    r = p.add_run(part); r.bold = True; r.font.size = Pt(14); r.font.color.rgb = RGBColor(200, 0, 0)
p.add_run(', né{{e}} {{naissance}}. {{Elle}} vient seul{{e}} ; {{il}} va bien.')
p = d.add_paragraph('{{histoire familiale}}', style='List Paragraph'); p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
d.add_paragraph('En bref : {{commentaire}} Fin.')
t = d.add_table(2, 2); t.style = 'Table Grid'
for c, v in zip([c for r in t.rows for c in r.cells], ('Gène', '{{gene}}', 'Variation', '{{variation}}')): c.text = v
d.add_paragraph('{{variation_familiale}} [{{porteur}}] {{inconnue}} {{type_cancer}}')
box = '<w:txbxContent %s><w:p><w:r><w:t>Encadré {{age}}</w:t></w:r></w:p></w:txbxContent>' % nsdecls('w')
d.add_paragraph('Boîte')._p.append(parse_xml('<w:r %s xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:AlternateContent><mc:Choice Requires="wps">%s</mc:Choice><mc:Fallback>%s</mc:Fallback></mc:AlternateContent></w:r>' % (nsdecls('w'), box, box)))
d.save('modele.docx')
# the ways to write a tag
d = docx.Document()
d.add_paragraph('{{Title}} {{Last name}}|{{surname}} {{sexe : né | née}} {{sex: he|she|they}} vu{{sex: | e}}. {{sex}}')
d.add_paragraph('A {{type_cancer | aucun cancer connu}} B {{type_cancer}} C {{médecin traitant}} D {{Médecin Traitant | non précisé}} E {{numéro de dossier}} F {{date de naissance}}')
d.save('balises.docx')
# the same as a Word template (.dotx)
with zipfile.ZipFile('modele.docx') as a, zipfile.ZipFile('modele.dotx', 'w', zipfile.ZIP_DEFLATED) as b:
    for n in a.namelist():
        x = a.read(n)
        b.writestr(n, x.replace(b'document.main+xml', b'template.main+xml') if n == '[Content_Types].xml' else x)
d = docx.Document(); d.add_paragraph('Madame #nom, vue ce jour.'); d.save('sans-balise.docx')
# passages kept or left out: alone on their lines (one inside another, a table, a list), in a sentence, by the sex, by a gene
d = docx.Document()
for l in ['Début {{gene}}', '{{si Lynch | MLH1, MSH2}}', 'LYNCH {{coloscopie}}', '{{si femme}}', 'ENDOMÈTRE', '{{fin}}', '{{si Déjà opérée}}', 'OPÉRÉE {{date opération}}', '{{sinon}}', 'NON OPÉRÉE', '{{fin}}', '{{fin}}',
          '{{si Sein et ovaire | femme, BRCA1, BRCA2}}', 'SEIN']: d.add_paragraph(l)
d.add_table(1, 1).rows[0].cells[0].text = 'TABLEAU'
for l in ['{{fin}}', '{{si Un VSI | VSI}}', 'VSI : {{variations_incertaines}}', '{{fin}}', '{{si Plusieurs VSI | plusieurs VSI}}', 'DES VSI : {{variations_incertaines}}', '{{fin}}',
          'Elle {{si Mélanome | mélanome}}surveille sa peau{{sinon}}va bien{{fin}}, {{si homme}}lui{{fin}}{{si femme}}elle{{fin}}.', 'Contexte {{d\'un cancer | d\'une histoire familiale}}.', 'P : {{présentation}}', '{{famille}}']: d.add_paragraph(l)
d.save('passages.docx')
# a passage whose other words say the opposite: unticked, it still writes something
d = docx.Document()
d.add_paragraph('Vu ce jour. {{civilite}} {{nom}} souhaite connaître {{si Résultats limités}}uniquement les variations du gène {{gène demandé}}{{sinon}}toutes les variations retrouvées{{fin}}.')
for l in ['{{si Lynch | MLH1, MSH2}}', 'Coloscopie {{rythme | tous les 2 ans}}.', '{{si Déjà opérée}}', 'Opérée.', '{{sinon}}', 'Non opérée.', '{{fin}}', '{{fin}}', 'Fin {{si Lynch}}Lynch{{fin}}.']: d.add_paragraph(l)
d.save('choix.docx')
# yes / no choices with the default written in the template
d = docx.Document()
d.add_paragraph('{{civilite}} {{nom}} souhaite connaître {{si Choix patient : découverte incidentale | oui}}toutes les variations{{sinon}}uniquement celles en lien avec son tableau{{fin}}.')
d.add_paragraph('Recherche : {{si Accord recherche | non}}oui{{sinon}}non{{fin}}. {{if Sample kept | YES}}Kept{{else}}Destroyed{{end}}.')
d.save('oui-non.docx')
# boxes of Word (content controls) ticked by a passage, and one left to the reader
d = docx.Document()
for sign, words in (('{{si Majeur | oui}}☒{{sinon}}☐{{fin}}', ' majeur'), ('{{si Majeur | oui}}☐{{sinon}}☒{{fin}}', ' mineur'), ('☐', ' à cocher {{nom}}')):
    p = d.add_paragraph()
    p._p.append(parse_xml('<w:sdt %s xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"><w:sdtPr><w14:checkbox><w14:checked w14:val="0"/><w14:checkedState w14:val="2612" w14:font="MS Gothic"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:t>%s</w:t></w:r></w:sdtContent></w:sdt>' % (nsdecls('w'), sign)))
    p.add_run(words)
d.save('cases-word.docx')
d = docx.Document(); d.add_paragraph('{{nom}}'); d.add_paragraph('{{si Lynch}}'); d.add_paragraph('A'); d.save('passage-ouvert.docx')
