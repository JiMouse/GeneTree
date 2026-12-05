/**
 * HpoPickerModal.jsx
 * Searchable HPO phenotype picker modal.
 * Shows first 50 terms by default; filters to max 200 on ≥2 chars query.
 * Already-used conditions from the pedigree are shown at the top.
 */

import React, { useState, useMemo } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export const HpoPickerModal = ({ hpoData, hpoLoading, recentConditions = [], onSelect, onClose }) => {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  const filteredRecent = useMemo(() => {
    if (query.length < 2) return recentConditions;
    const upper = query.toUpperCase();
    return recentConditions.filter(label => label.toUpperCase().includes(upper));
  }, [query, recentConditions]);

  const results = useMemo(() => {
    const recentSet = new Set(recentConditions);
    if (query.length < 2) return hpoData.filter(l => !recentSet.has(l)).slice(0, 50);
    const upper = query.toUpperCase();
    return hpoData.filter(l => !recentSet.has(l) && l.toUpperCase().includes(upper)).slice(0, 200);
  }, [query, hpoData, recentConditions]);

  const hasContent = filteredRecent.length > 0 || results.length > 0;

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[110] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col" style={{ height: '70vh' }}>

        {/* Header */}
        <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
          <h3 className="font-bold text-slate-700">{t('hpo.title')}</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-200 rounded text-slate-500">
            <X size={20}/>
          </button>
        </div>

        {/* Search input */}
        <div className="p-3 border-b">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('hpo.searchPlaceholder')}
            className="w-full p-2 border rounded text-sm"
          />
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto">
          {hpoLoading ? (
            <p className="text-center text-slate-500 text-sm p-6">{t('hpo.loading')}</p>
          ) : !hasContent ? (
            <p className="text-center text-slate-500 text-sm p-6">{t('hpo.noResults')}</p>
          ) : (
            <ul>
              {filteredRecent.length > 0 && (
                <>
                  <li className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400 bg-slate-50 sticky top-0">
                    {t('hpo.alreadyUsed')}
                  </li>
                  {filteredRecent.map((label, i) => (
                    <li key={`r-${i}`}>
                      <button
                        onClick={() => onSelect(label)}
                        className="w-full text-left px-4 py-2 text-sm hover:bg-purple-50 hover:text-purple-700 border-b border-slate-50"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                  {results.length > 0 && (
                    <li className="px-4 py-1 text-[10px] font-bold uppercase text-slate-400 bg-slate-50 sticky top-0">
                      {t('hpo.allTerms')}
                    </li>
                  )}
                </>
              )}
              {results.map((label, i) => (
                <li key={`h-${i}`}>
                  <button
                    onClick={() => onSelect(label)}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-blue-50 hover:text-blue-700 border-b border-slate-50"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
};

export default HpoPickerModal;
