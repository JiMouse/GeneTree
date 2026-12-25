"""Makes the letters of tests/tool-page/text_file.js (invented identities). To run again only to change them:
     pip install python-docx reportlab pypdf cryptography pillow msoffcrypto-tool ; LibreOffice for the PDF ; python3 make.py
"""
import copy, os, subprocess
import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls
from docx.shared import Pt
from pypdf import PdfReader, PdfWriter
from PIL import Image, ImageDraw

os.chdir(os.path.dirname(os.path.abspath(__file__)))

FAMILY = [
    "Madame DUPONT Marie, née le 21/11/1960, est vue en consultation d'oncogénétique. Elle a présenté un cancer du sein à l'âge de 52 ans, traité par chirurgie, puis par radiothérapie et par hormonothérapie pendant cinq ans.",
    "Sur le plan familial, sa mère a eu un cancer de l'ovaire à 61 ans et elle est décédée à 63 ans. Sa grand-mère maternelle a eu un cancer du sein à 48 ans. Elle a deux sœurs : l'une a eu un cancer du sein à 45 ans, l'autre, âgée de 58 ans, est en bonne santé.",
    "Son père, âgé de 88 ans, a eu un cancer de la prostate à 75 ans. Son frère a eu un cancer du côlon à 50 ans. Elle a un fils de 30 ans.",
]
FILLER = ("Nous avons repris avec la patiente le but de la consultation, le déroulement de l'analyse et le délai du résultat. "
          "Une information écrite lui a été remise, et le consentement a été signé ce jour. ")


def field(paragraph, code):
    for kind, text in (('begin', None), (None, code), ('end', None)):
        r = paragraph.add_run()
        if kind:
            e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), kind)
        else:
            e = OxmlElement('w:instrText'); e.text = text
        r._r.append(e)


def letter(justified=False):
    d = docx.Document()
    d.styles['Normal'].font.name = 'Liberation Serif'
    d.styles['Normal'].font.size = Pt(12)
    s = d.sections[0]
    s.header.paragraphs[0].text = 'CHU de Testville - Service de génétique'
    foot = s.footer.paragraphs[0]
    foot.add_run('12 rue des Essais, 00000 Testville - Page '); field(foot, 'PAGE'); foot.add_run('/'); field(foot, 'NUMPAGES')
    for t in ["Le 3 novembre 2026", "Objet : consultation d'oncogénétique", "Chère consœur, cher confrère,"] + [FILLER * 3] * 4 + FAMILY[:1] + [' '.join(FAMILY[1:])] + [FILLER * 3] * 2 + ["Bien confraternellement."]:
        p = d.add_paragraph(t.strip())
        if justified:
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    return d


# 1. a letter of two pages, Word and PDF; the family is across the two pages
d = letter(); d.save('courrier.docx')
subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', 'courrier.docx'], check=True, stdout=subprocess.DEVNULL)

# 2. what Word keeps beside the words: tracked changes, hidden text, empty field, text box, table, list
d = docx.Document()
p = d.add_paragraph('Sa mère a eu un cancer du ')
p._p.append(parse_xml('<w:del %s w:id="1" w:author="x"><w:r><w:delText>côlon</w:delText></w:r></w:del>' % nsdecls('w')))
p._p.append(parse_xml('<w:ins %s w:id="2" w:author="x"><w:r><w:t>sein à 45 ans.</w:t></w:r></w:ins>' % nsdecls('w')))
p = d.add_paragraph('Elle a un frère de 50 ans.')
r = p.add_run(' TEXTE MASQUÉ'); r.font.hidden = True
p._p.append(parse_xml('<w:sdt %s><w:sdtPr><w:showingPlcHdr/></w:sdtPr><w:sdtContent><w:r><w:t>Cliquez ici</w:t></w:r></w:sdtContent></w:sdt>' % nsdecls('w')))
for t in ('Père : 80 ans', 'Tante paternelle : mélanome à 40 ans'):
    d.add_paragraph(t, style='List Bullet')._p.get_or_add_pPr().append(parse_xml('<w:numPr %s><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' % nsdecls('w')))
t = d.add_table(2, 3)
for row, cells in zip(t.rows, (('Lien', 'Maladie', 'Âge'), ('Sœur', 'cancer du rein', '39 ans'))):
    for c, v in zip(row.cells, cells):
        c.text = v
box = '<w:txbxContent %s><w:p><w:r><w:t>Une fille de 20 ans.</w:t></w:r></w:p></w:txbxContent>' % nsdecls('w')
p = d.add_paragraph('Encadré')
p._p.append(parse_xml('<w:r %s xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:AlternateContent><mc:Choice Requires="wps">%s</mc:Choice><mc:Fallback>%s</mc:Fallback></mc:AlternateContent></w:r>' % (nsdecls('w'), box, box)))
d.save('word-particularites.docx')

# 2b. a table with empty cells and words on several lines, Word and PDF
d = docx.Document(); d.add_paragraph('Antécédents familiaux de la patiente :')
rows = (('Lien', 'Maladie', 'Âge au diagnostic', 'Âge actuel', 'Décès'), ('Mère', 'cancer du sein', '45', '', '52'), ('Père', '', '', '80', ''),
        ('Tante maternelle', "cancer de l'ovaire", '61', '70', ''), ('Frère', '', '', '50', ''))
t = d.add_table(len(rows), 5); t.style = 'Table Grid'
for row, cells in zip(t.rows, rows):
    for c, v in zip(row.cells, cells):
        c.text = v
d.add_paragraph('Elle a deux filles.'); d.save('tableau.docx')
subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', 'tableau.docx'], check=True, stdout=subprocess.DEVNULL)

# 3. a scanned page: an image, no text
im = Image.new('L', (620, 877), 255); ImageDraw.Draw(im).text((60, 80), 'Courrier scanne', fill=0); im.save('scan.pdf')

# 4. the letter with its second page scanned; the letter with a password
r = PdfReader('courrier.pdf'); w = PdfWriter(); w.add_page(r.pages[0]); w.add_page(PdfReader('scan.pdf').pages[0]); w.write('page-scannee.pdf')
w = PdfWriter(); w.append(r); w.encrypt('secret'); w.write('mot-de-passe.pdf')

# 5. .txt of the Windows Notepad ("ANSI") and UTF-16
open('ansi.txt', 'wb').write("Sa sœur a été opérée d'un cancer du côlon à 45 ans.\r\n".encode('cp1252'))
open('utf16.txt', 'wb').write("Sa sœur a été opérée d'un cancer du côlon à 45 ans.\r\n".encode('utf-16'))
# 7. the same letters in the format of Word 97 to 2003; the first one as .docx with a password
subprocess.run(['soffice', '--headless', '--convert-to', 'doc:MS Word 97', 'courrier.docx', 'word-particularites.docx', 'tableau.docx'], check=True, stdout=subprocess.DEVNULL)
import msoffcrypto
from msoffcrypto.format.ooxml import OOXMLFile
with open('courrier.docx', 'rb') as a, open('protege.docx', 'wb') as b:
    OOXMLFile(a).encrypt('secret', b)
# 6. an old Word file (its first bytes)
open('ancien.doc', 'wb').write(bytes.fromhex('D0CF11E0A1B11AE1') + bytes(600))
