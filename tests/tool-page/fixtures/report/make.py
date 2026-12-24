"""Makes the Word templates: the example of the site (data/modele-compte-rendu.docx) and those of tests/tool-page/report.js.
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

# the example, to adapt
d = docx.Document()
d.styles['Normal'].font.name = 'Calibri'; d.styles['Normal'].font.size = Pt(11)
d.sections[0].header.paragraphs[0].text = 'Compte rendu de consultation - {{nom}} {{prenom}}'
d.add_paragraph('Le {{date}}').alignment = WD_ALIGN_PARAGRAPH.RIGHT
d.add_paragraph('Cher confrère, chère consœur,')
d.add_paragraph("{{civilite}} {{prenom}} {{nom}}, né{{e}} {{naissance}}, a été vu{{e}} en consultation de génétique. {{variation_familiale}}")
d.add_paragraph('Antécédents personnels : {{type_cancer}}')
d.add_heading('Histoire familiale', 2)
d.add_paragraph('{{commentaire}}')
d.add_heading('Conclusion', 2)
d.add_paragraph('{{Il}} sera revu{{e}} pour le rendu du résultat.')
d.save(os.path.join(HERE, '..', '..', '..', '..', 'data', 'modele-compte-rendu.docx'))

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
# the same as a Word template (.dotx)
with zipfile.ZipFile('modele.docx') as a, zipfile.ZipFile('modele.dotx', 'w', zipfile.ZIP_DEFLATED) as b:
    for n in a.namelist():
        x = a.read(n)
        b.writestr(n, x.replace(b'document.main+xml', b'template.main+xml') if n == '[Content_Types].xml' else x)
d = docx.Document(); d.add_paragraph('Madame #nom, vue ce jour.'); d.save('sans-balise.docx')
