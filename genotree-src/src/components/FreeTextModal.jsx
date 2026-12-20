/**
 * FreeTextModal.jsx
 * Family history typed or pasted as free text, read in the browser by GeneTree's
 * js/text-family.js (src/utils/freeTextFamily.js): "Analyse" shows what will be added,
 * "Add to the pedigree" applies it (one step of the undo history). Beta.
 */

import React, { useState, useRef, useEffect } from 'react';
import { X, ScrollText } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { planFreeText, freeTextUpdated } from '../utils/freeTextFamily.js';
import { PhenotypeEngine, loadPhenotypeCatalog } from '../utils/phenotypeEngine.js';

const REASONS = { side: 'freeText.reasonSide', sex: 'freeText.reasonSex', sibship: 'freeText.reasonSibship', hpo: 'freeText.reasonHpo' };

// The HPO signs of the text too (GeneTree's js/phenotype-core.js). Until its catalogue is there (fetched once, the first
// time the text is touched) the text is read without them, and the preview is shown again with them once it is;
// without it (offline, an error), the reading of before. "Ajouter à l'arbre" adds what the preview showed.
const engineNow = () => (PhenotypeEngine.isLoaded() ? PhenotypeEngine : null);
let loading = null;
const loadEngine = () => {
  if (PhenotypeEngine.isLoaded()) return Promise.resolve();
  if (!loading) loading = loadPhenotypeCatalog().catch((e) => { console.warn('HPO catalogue not loaded: free text read without the signs', e); });
  return loading;
};

export const FreeTextModal = ({ data, onApply, onClose }) => {
  const { t, lang } = useLanguage();
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);   // { lines, unhandled, data, error, done }

  const updated = freeTextUpdated();
  const shownDate = lang === 'fr' && /^\d{4}-\d\d-\d\d$/.test(updated) ? updated.split('-').reverse().join('/') : updated;

  const textRef = useRef(text);
  useEffect(() => { textRef.current = text; }, [text]);
  const analyse = () => {
    const E = engineNow();
    setResult({ ...planFreeText(data, text, lang, E), loading: !E });
    if (E) return;
    const asked = text;
    loadEngine().then(() => {
      if (textRef.current !== asked) return;   // the text changed since: its preview is gone
      setResult(prev => (prev && prev.loading && !prev.done ? planFreeText(data, asked, lang, engineNow()) : prev));
    });
  };
  const apply = () => {
    const r = planFreeText(data, text, lang, engineNow());   // from the pedigree as it is now
    if (r.data) onApply(r.data);
    setResult({ ...r, done: true });
  };

  const unhandled = result?.unhandled?.length ? (
    <div className="text-red-700 mt-2">
      {t('freeText.unhandled')}
      {result.unhandled.map(u => u.text + (REASONS[u.reason] ? ` (${t(REASONS[u.reason])})` : '')).join(' ; ')}
    </div>
  ) : null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden" role="dialog" aria-labelledby="freeTextTitle">

        {/* Header */}
        <div className="p-4 bg-slate-50 border-b flex justify-between items-start gap-4">
          <div>
            <h3 id="freeTextTitle" className="font-bold text-slate-700 flex items-center gap-2">
              <ScrollText size={18}/> {t('freeText.title')}
            </h3>
            <span data-testid="freeTextBeta" className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-semibold">
              {t('freeText.beta')} {shownDate}
            </span>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-200 rounded text-slate-500" title={t('freeText.close')}>
            <X size={20}/>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto flex-1 text-left text-sm text-slate-700">
          <p className="text-slate-500 text-xs mb-2">{t('freeText.intro')}</p>
          <textarea
            value={text}
            autoFocus
            rows={6}
            onFocus={loadEngine}
            onChange={(e) => { setText(e.target.value); setResult(null); }}   // the preview no longer matches
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) analyse(); }}
            placeholder={t('freeText.placeholder')}
            className="w-full p-2 border rounded text-sm resize-y focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={analyse}
              disabled={!text.trim()}
              className="px-3 py-1.5 border border-slate-300 rounded text-xs font-bold hover:bg-slate-100 disabled:opacity-40"
            >
              {t('freeText.analyse')}
            </button>
            {result?.data && !result.done && (
              <button onClick={apply} className="px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700">
                {t('freeText.apply')}
              </button>
            )}
            <button
              onClick={() => { setText(''); setResult(null); }}
              className="px-3 py-1.5 text-xs text-slate-500 hover:underline"
            >
              {t('freeText.clear')}
            </button>
          </div>

          <div className="mt-3 text-xs" aria-live="polite">
            {result?.error === 'noProband' && <div className="text-red-700">{t('freeText.noProband')}</div>}
            {result?.done && <div className="text-green-700 font-semibold">{t('freeText.done')}</div>}
            {result && !result.done && !result.error && result.lines.length > 0 && (
              <>
                <div className="font-bold">{t('freeText.preview')}</div>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                  {result.lines.map((l, k) => (
                    <li key={k}>
                      <span className={l.isNew ? 'font-bold' : ''}>{l.name}</span>
                      {l.isNew && <span className="text-green-700"> ({t('freeText.new')})</span>}
                      {l.details.length > 0 && ' : ' + l.details.join(', ')}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {result && !result.done && !result.error && !result.lines.length && !result.unhandled.length && (
              <div className="text-slate-500">{t('freeText.none')}</div>
            )}
            {!result?.error && unhandled}
            {result?.loading && !result.done && <div className="text-slate-400 mt-1" data-testid="freeTextHpoWait">{t('freeText.loadingHpo')}</div>}
          </div>
        </div>

      </div>
    </div>
  );
};

export default FreeTextModal;
