// What the video of the guide shows, step by step, and its captions. Change it when the interface changes, then run film.js.
// The family is invented. A caption holds on one line (compose.py refuses a longer one).
//
//   chapter(title)        title above the captions, until the next one
//   say(caption)          stays until the next one, and at least the time to read it
//   to / click(selector)  moves the pointer there, and clicks;  type(text, n): n letters at a time
//   scroll(selector, top) the page, until this element is at `top` px;  panel: the same inside the record of a person
//   zoom(selectors, max)  on these elements;  look(selector, width): on their left part;  out(): the whole page again
//   shot()                a new picture of the page, after a change made without click() or type()
//   hold(seconds)
const path = require('path');
const TEMPLATE = path.join(__dirname, '..', '..', 'data', 'report-templates', 'fr-cancer.docx');

module.exports = async ({ p, shot, chapter, say, hold, to, click, type, scroll, zoom, look, out, area, person, wait, showReport, WORK }) => {
  // the docked record scrolls inside
  const panel = async (sel, top = 60) => {
    const N = 14, q = await p.evaluate(([s, top]) => { const e = document.querySelector(s); let c = e.parentElement; while (c && !(c.scrollHeight > c.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(c).overflowY))) c = c.parentElement; window.__c = c; if (!c) return null; const from = c.scrollTop, want = from + e.getBoundingClientRect().top - c.getBoundingClientRect().top - top; return [from, Math.max(0, Math.min(want, c.scrollHeight - c.clientHeight))]; }, [sel, top]);
    if (!q) { throw new Error('does not scroll: ' + sel); }
    for (let i = 1; i <= N; i++) { const k = i / N, e = k * k * (3 - 2 * k); await p.evaluate(y => { __c.scrollTop = y; }, q[0] + (q[1] - q[0]) * e); await shot(); hold(1 / 30); }
  };
  const on = async (name) => { const at = await person(name); if (!at) throw new Error('not on the drawing: ' + name); return at; };

  chapter('Ouvrir l\'outil');
  await to([720, 420]); await shot();
  say('GeneTree s\'ouvre dans le navigateur. Rien à installer, aucune donnée envoyée.'); hold(1.2);
  await zoom('#freeTextBlock', 1.35, 10); await to('#freeText', .3, .3);

  chapter('1. Créer la famille');
  say('Écrivez l\'histoire familiale, dictez-la, ou chargez un courrier (PDF, Word).'); await to('#freeTextFile'); hold(.9); await to('#freeTextDictate'); hold(.9);
  await click('#freeText', 200, .3, .3);
  await type('Madame Anne MARTIN, née le 12/03/1984. Elle a 2 sœurs, dont une de 45 ans qui a eu un cancer du sein à 41 ans. Sa mère, 70 ans, a eu un cancer de l\'ovaire à 52 ans. Son père, 72 ans, est en bonne santé.', 4); hold(.8);
  say('« Analyser » lit le texte sur votre ordinateur.'); await click('#freeTextAnalyse', 3500);
  say('Vérifiez ce qui a été compris : rien n\'est encore modifié.'); await look('#freeText', 900, -20); hold(.8);
  await to('#freeTextBlock li >> nth=1', .3, .5); hold(1.2); await to('#freeTextBlock li >> nth=3', .3, .5); hold(1.2);
  say('Puis « Ajouter à l\'arbre ».'); await click('#freeTextApply', 1300); hold(.6); out(); hold(.6);

  chapter('2. Compléter dans le tableau');
  await scroll('#pheno_edit_btn', 30);
  say('Une ligne par personne. Le tableau s\'utilise comme un tableur.'); await look('#dataTable', 980, -130); hold(1.2);
  say('Ici, l\'âge de la seconde sœur manquait.');
  const row = await p.evaluate(() => hot.getSourceData().findIndex(r => r.Name === 'Sœur2')), col = await p.evaluate(() => [...document.querySelectorAll('#dataTable th')].map(t => t.innerText.trim()).indexOf('Âge') - 1);
  const cell = await p.evaluate(([r, c]) => { const b = hot.getCell(r, c).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, [row, col]);
  await click(cell, 300); await p.keyboard.type('3'); await wait(150); await shot(); hold(.2); await p.keyboard.type('9'); await wait(150); await shot(); hold(.3); await p.keyboard.press('Enter'); await wait(900); await shot(); hold(.8);
  out(); hold(.4);

  chapter('3. Compléter sur l\'arbre');
  await scroll('#pedigrees', 34);
  say('L\'arbre suit le tableau, et le tableau suit l\'arbre.'); await to([720, 560]); area(320, 90, 860); hold(1.3); out(); hold(.2);
  say('Un clic sur une personne ouvre son menu et sa fiche.'); await click(await on('Mère'), 900); hold(1.2);
  say('Dans la fiche, collez le résultat du laboratoire : gène, variation et classe sont lus.');
  await panel('#id_gene_new', 200); await wait(200); await shot();
  await zoom(['#node_properties'], 1.7, 16);
  await click('#id_gene_new', 200); await type('NM_007294.4(BRCA1):c.68_69del classe 5', 3); hold(.4);
  await p.keyboard.press('Enter'); await wait(900); await shot(); hold(1.6); out(); hold(.4);
  say('« BRCA1+ » s\'écrit sous la personne.'); { const m = await on('Mère'); await to([m[0] + 60, m[1] + 20]); area(m[0] - 330, m[1] - 120, 660); } hold(1.6); out(); hold(.2);
  say('Pour ajouter un apparenté : un clic sur la personne, puis « Fille », « Frère »…'); await click(await on('*'), 900); hold(.8);
  await click('#node_menu button:has-text("Fille")', 1200); hold(.3); await click('#node_menu button:has(.fa-times)', 500); hold(.8);
  say('L\'arbre se réorganise tout seul. Chaque changement peut être défait.'); await to('#pedigrees .fa-undo'); hold(1.8);

  chapter('4. Relire l\'histoire clinique');
  await p.keyboard.press('Escape'); await wait(600); await shot();
  await scroll('#storyBlock', 10); await zoom('#story', 1.3, 30);
  say('L\'histoire clinique est écrite à partir de l\'arbre. Relisez-la, corrigez-la, copiez-la.'); await look('#storyBlock', 1040, 0); await to('#story', .45, .8); hold(3.2);
  out(); hold(.3);

  chapter('5. Créer le compte rendu');
  say('Votre lettre type Word devient un modèle : GeneTree remplace les balises par les données.');
  await scroll('#reportBlock', 10);
  const c = p.waitForEvent('filechooser'); await click('#reportAdd', 100); await (await c).setFiles(TEMPLATE); await wait(1300); await shot(); hold(1.2);
  await zoom('#reportBlock', 1.35, 6);
  say('Remplissez les champs restants, puis créez le fichier Word.');
  await click('#reportFields textarea >> nth=0', 200); await type('Dr Claire PETIT', 2); hold(.3);
  await click('#reportFields textarea >> nth=1', 200); await type('Histoire familiale de cancer', 3); hold(.5);
  const d = p.waitForEvent('download'); await click('#reportCreate', 900); await (await d).saveAs(path.join(WORK, 'report.docx')); await shot(); hold(1); say('Relisez et terminez le compte rendu dans Word. Ce qui manque est surligné en jaune.'); showReport(); out(); hold(.2);

  chapter('6. Exporter et enregistrer');
  await scroll('#pedigrees', 34);
  say('Sous l\'arbre : fichiers CanRisk, FHIR, GEDCOM…, image et impression A4.');
  await to('#save_canrisk'); hold(.9); await click('#exportCopy', 500); hold(1.6); await p.keyboard.press('Escape'); await p.mouse.click(5, 400); await wait(300); await shot(); await to('#png_download'); hold(.6); await to('#print'); hold(.8);
  say('Enregistrez la famille : elle est effacée quand l\'onglet est fermé.');
  const e = p.waitForEvent('download'); await click('#pedigreeButtons .exportJson', 800); await (await e).saveAs(path.join(WORK, 'family.json')); hold(2.4);
};
