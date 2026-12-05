/**
 * MergeModal.jsx
 * Modal for merging two individuals into one.
 * Shows side-by-side comparison and conflict resolution.
 */

import React, { useState, useMemo } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

// Fields to compare (excluding structural fields like name, father, mother)
const COMPARE_FIELDS = [
  { key: 'display_name', label: 'Display name' },
  { key: 'yob', label: 'Year of birth' },
  { key: 'age', label: 'Age' },
  { key: 'status', label: 'Deceased', format: v => v === 1 ? 'Yes' : v === 0 ? 'No' : '' },
  { key: 'proband', label: 'Proband', format: v => v ? 'Yes' : '' },
  { key: 'carrier', label: 'Carrier', format: v => v ? 'Yes' : '' },
  { key: 'copy_number', label: 'Copy number' },
  { key: 'consultand', label: 'Consultand', format: v => v ? 'Yes' : '' },
  { key: 'pregnant', label: 'Pregnant', format: v => v ? 'Yes' : '' },
  { key: 'noparents', label: 'No parents', format: v => v ? 'Yes' : '' },
  { key: 'adoption_type', label: 'Adoption' },
  { key: 'gender_identity', label: 'Gender identity' },
];

const formatValue = (field, value) => {
  if (value === null || value === undefined || value === '' || value === false) return '';
  if (field.format) return field.format(value);
  return String(value);
};

const isEmptyish = (v) => v === null || v === undefined || v === '' || v === false;

/**
 * Check if merging would create a cycle: after replacing all removeId refs with keepId,
 * would any individual become their own ancestor?
 */
const wouldCreateCycle = (individuals, keepId, removeId) => {
  // Build a simulated parent map after merge
  const parentMap = new Map();
  for (const ind of individuals) {
    if (ind.name === removeId) continue; // will be removed
    const father = ind.father === removeId ? keepId : ind.father;
    const mother = ind.mother === removeId ? keepId : ind.mother;
    parentMap.set(ind.name, { father, mother });
  }

  // Check for cycles: for each individual, walk ancestors and detect if we revisit
  const isAncestor = (start, target, visited = new Set()) => {
    if (!start || visited.has(start)) return false;
    if (start === target) return true;
    visited.add(start);
    const parents = parentMap.get(start);
    if (!parents) return false;
    return isAncestor(parents.father, target, visited) || isAncestor(parents.mother, target, visited);
  };

  // Check if keepId would become its own ancestor
  const keepParents = parentMap.get(keepId);
  if (keepParents) {
    if (isAncestor(keepParents.father, keepId) || isAncestor(keepParents.mother, keepId)) return true;
  }

  // Check all individuals that will have keepId as parent
  for (const [name, parents] of parentMap) {
    if (parents.father === keepId || parents.mother === keepId) {
      if (isAncestor(keepId, name)) return true; // keepId is both ancestor and descendant
    }
  }

  return false;
};

export const MergeModal = ({ ind1, ind2, individuals, onConfirm, onClose }) => {
  const { t } = useLanguage();

  // ind1 = "keep" candidate (left), ind2 = "remove" candidate (right)
  const [keepSide, setKeepSide] = useState('left'); // 'left' keeps ind1, 'right' keeps ind2
  const keepInd = keepSide === 'left' ? ind1 : ind2;
  const removeInd = keepSide === 'left' ? ind2 : ind1;

  // Find conflicting fields
  const conflicts = useMemo(() => {
    return COMPARE_FIELDS.filter(field => {
      const v1 = ind1[field.key];
      const v2 = ind2[field.key];
      return !isEmptyish(v1) && !isEmptyish(v2) && v1 !== v2;
    });
  }, [ind1, ind2]);

  // For each conflict, track which side the user picks (default: keep side)
  const [resolutions, setResolutions] = useState({});

  // Check sex mismatch (allow if one is 'U' — just warn)
  const sexMismatch = ind1.sex !== ind2.sex && ind1.sex !== 'U' && ind2.sex !== 'U';

  // Check cycle
  const cycleDetected = useMemo(
    () => wouldCreateCycle(individuals, keepInd.name, removeInd.name),
    [individuals, keepInd.name, removeInd.name]
  );

  // Find children that will be affected (those referencing removeInd as parent)
  const affectedChildren = useMemo(() => {
    return individuals.filter(ind =>
      ind.father === removeInd.name || ind.mother === removeInd.name
    );
  }, [individuals, removeInd.name]);

  const handleConfirm = () => {
    // Build field resolutions: for conflicting fields, which value to use
    const fieldValues = {};
    for (const field of conflicts) {
      const side = resolutions[field.key] || 'keep';
      fieldValues[field.key] = side === 'keep' ? keepInd[field.key] : removeInd[field.key];
    }
    onConfirm(keepInd.name, removeInd.name, fieldValues);
  };

  const sexWarning = ind1.sex !== ind2.sex; // warn even if one is 'U'
  const canMerge = !sexMismatch && !cycleDetected;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
      <div className="bg-white rounded-xl shadow-2xl w-[520px] max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="text-base font-semibold">{t('merge.title')}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={18}/></button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-4 flex-1">
          <p className="text-xs text-slate-500">{t('merge.description')}</p>

          {/* Sex mismatch error (hard block) */}
          {sexMismatch && (
            <div className="bg-red-50 border border-red-200 rounded p-3 flex items-start gap-2">
              <AlertTriangle size={16} className="text-red-500 mt-0.5 shrink-0"/>
              <span className="text-sm text-red-700">{t('merge.sexMismatch')}</span>
            </div>
          )}

          {/* Sex warning (one is 'U' — allowed but warn) */}
          {!sexMismatch && sexWarning && (
            <div className="bg-amber-50 border border-amber-200 rounded p-3 flex items-start gap-2">
              <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0"/>
              <span className="text-sm text-amber-700">{t('merge.sexWarning') || t('merge.sexMismatch')}</span>
            </div>
          )}

          {/* Cycle error */}
          {cycleDetected && (
            <div className="bg-red-50 border border-red-200 rounded p-3 flex items-start gap-2">
              <AlertTriangle size={16} className="text-red-500 mt-0.5 shrink-0"/>
              <span className="text-sm text-red-700">{t('merge.wouldCreateCycle')}</span>
            </div>
          )}

          {/* Side-by-side: pick which to keep */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { side: 'left', ind: ind1 },
              { side: 'right', ind: ind2 },
            ].map(({ side, ind }) => (
              <button
                key={side}
                onClick={() => setKeepSide(side)}
                className={`p-3 rounded-lg border-2 text-left transition-colors ${
                  keepSide === side
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-xs font-medium text-slate-400 mb-1">
                  {keepSide === side ? t('merge.keep') : t('merge.remove')}
                </div>
                <div className="font-semibold text-sm">{ind.display_name || ind.name}</div>
                <div className="text-xs text-slate-500">{ind.name} &middot; {ind.sex}</div>
                {ind.yob && <div className="text-xs text-slate-400">YOB: {ind.yob}</div>}
              </button>
            ))}
          </div>

          {/* Conflict resolution */}
          {conflicts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-amber-600">{t('merge.conflict')}</p>
              {conflicts.map(field => {
                const res = resolutions[field.key] || 'keep';
                return (
                  <div key={field.key} className="bg-amber-50 rounded p-2">
                    <div className="text-xs font-medium text-slate-600 mb-1">{field.label}</div>
                    <div className="flex gap-2">
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="radio"
                          checked={res === 'keep'}
                          onChange={() => setResolutions(prev => ({ ...prev, [field.key]: 'keep' }))}
                          className="text-blue-600"
                        />
                        <span className="font-medium">{formatValue(field, keepInd[field.key])}</span>
                        <span className="text-slate-400">({keepInd.name})</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="radio"
                          checked={res === 'remove'}
                          onChange={() => setResolutions(prev => ({ ...prev, [field.key]: 'remove' }))}
                          className="text-blue-600"
                        />
                        <span className="font-medium">{formatValue(field, removeInd[field.key])}</span>
                        <span className="text-slate-400">({removeInd.name})</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Affected children */}
          {affectedChildren.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-slate-500">{t('merge.affectedChildren')}</p>
              <div className="flex flex-wrap gap-1">
                {affectedChildren.map(c => (
                  <span key={c.name} className="bg-slate-100 text-xs px-2 py-0.5 rounded">
                    {c.display_name || c.name}
                  </span>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 italic">{t('merge.consanguinityNote')}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-sm border rounded-lg hover:bg-slate-50"
          >
            {t('merge.cancel')}
          </button>
          <button
            onClick={handleConfirm}
            disabled={!canMerge}
            className={`px-4 py-1.5 text-sm rounded-lg text-white ${
              canMerge ? 'bg-blue-600 hover:bg-blue-700' : 'bg-slate-300 cursor-not-allowed'
            }`}
          >
            {t('merge.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MergeModal;
