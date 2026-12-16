/**
 * ClinicalNotesModal.jsx
 * Displays a plain-text clinical narrative generated from the pedigree,
 * with a copy-to-clipboard button.
 */

import React, { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { buildClinicalNotes } from '../utils/storyGenerator.js';

export const ClinicalNotesModal = ({ data, onClose }) => {
  const { t, lang } = useLanguage();
  const [copied, setCopied] = useState(false);

  // the codes: for a genomics board, not for a letter; the choice is kept on this computer
  const [codes, setCodes] = useState(() => { try { return localStorage.getItem('storyCodes') === '1'; } catch { return false; } });
  const changeCodes = (on) => { setCodes(on); try { localStorage.setItem('storyCodes', on ? '1' : '0'); } catch { /* private browsing */ } };
  const hasPhenotype = (data?.individuals || []).some(i => i.phenotype?.hpo?.length || i.phenotype?.diseases?.length);

  const text = buildClinicalNotes(data?.individuals, lang, codes);

  const handleCopy = () => {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="p-4 bg-slate-50 border-b flex justify-between items-center gap-4">
          <h3 className="font-bold text-slate-700">{t('notes.title')}</h3>
          <div className="flex items-center gap-2">
            {hasPhenotype && (
              <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer mr-2">
                <input type="checkbox" checked={codes} onChange={(e) => changeCodes(e.target.checked)} />
                {lang === 'fr' ? 'Codes [HP] et [ORPHA]' : '[HP] and [ORPHA] codes'}
              </label>
            )}
            <button
              onClick={handleCopy}
              disabled={!text}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded hover:bg-blue-700 disabled:opacity-40 transition-colors"
            >
              {copied ? <Check size={14}/> : <Copy size={14}/>}
              {copied ? t('notes.copied') : t('notes.copy')}
            </button>
            <button
              onClick={onClose}
              className="p-1 hover:bg-slate-200 rounded text-slate-500"
            >
              <X size={20}/>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {text ? (
            <div className="whitespace-pre-wrap text-left text-sm text-slate-700 font-serif leading-relaxed">{text}</div>
          ) : (
            <p className="text-slate-500 text-sm italic">{t('notes.noProband')}</p>
          )}
        </div>

      </div>
    </div>
  );
};

export default ClinicalNotesModal;
