/**
 * ValidationPanel.jsx
 * Handles validation error display and family creation modal
 */

import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ClinicalButton } from './ClinicalUI.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export const ValidationPanel = ({
  showErrors,
  validationErrors,
  onClose
}) => {
  const { t } = useLanguage();
  if (!showErrors || validationErrors.length === 0) return null;

  return (
    <div className="absolute top-16 left-4 z-20 bg-white p-4 rounded-lg shadow-xl border border-red-200 w-80">
      <h4 className="font-bold text-red-600 mb-2 flex items-center gap-2">
        <AlertTriangle size={16}/> {t('validation.title')}
      </h4>
      <ul className="space-y-2 max-h-60 overflow-y-auto">
        {validationErrors.map((err, i) => (
          <li key={i} className="text-xs text-slate-700 bg-red-50 p-2 rounded border border-red-100">
            {err}
          </li>
        ))}
      </ul>
      <button
        onClick={onClose}
        className="mt-3 w-full py-1 text-xs text-slate-500 hover:bg-slate-100 rounded"
      >
        {t('validation.dismiss')}
      </button>
    </div>
  );
};

export const CreateFamilyModal = ({
  showCreateModal,
  customCounts,
  onClose,
  onBuildFamily,
  onCustomCountsChange
}) => {
  const { t } = useLanguage();
  if (!showCreateModal) return null;

  const countLabels = {
    bros: t('modal.family.brothers'),
    siss: t('modal.family.sisters'),
    sons: t('modal.family.sons'),
    daus: t('modal.family.daughters'),
    fBros: t('modal.family.patUncles'),
    fSiss: t('modal.family.patAunts'),
    mBros: t('modal.family.matUncles'),
    mSiss: t('modal.family.matAunts'),
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
          <h3 className="font-bold text-slate-700">{t('modal.family.title')}</h3>
          <button onClick={onClose}>
            <X size={20}/>
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => onBuildFamily('nuclear')}
              className="p-3 border rounded-lg hover:bg-blue-50 transition-colors text-sm font-medium"
            >
              {t('modal.family.nuclear')}
            </button>
            <button
              onClick={() => onBuildFamily('first_degree')}
              className="p-3 border rounded-lg hover:bg-blue-50 transition-colors text-sm font-medium"
            >
              {t('modal.family.firstDegree')}
            </button>
          </div>

          <div className="pt-4 border-t">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-3">{t('modal.family.custom')}</label>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              {Object.entries(countLabels).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600">{label}</span>
                  <input
                    type="number" min="0" max="10"
                    value={customCounts[key]}
                    onChange={e => onCustomCountsChange({...customCounts, [key]: parseInt(e.target.value)||0})}
                    className="w-12 p-1 border rounded text-xs text-center"
                  />
                </div>
              ))}
            </div>
            <button
              onClick={() => onBuildFamily('custom')}
              className="w-full mt-6 bg-emerald-600 text-white p-3 rounded-lg font-bold text-sm hover:bg-emerald-700 transition-shadow shadow-lg shadow-emerald-200"
            >
              {t('modal.family.generate')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ValidationPanel;
