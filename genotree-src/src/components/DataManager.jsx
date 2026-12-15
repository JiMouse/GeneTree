/**
 * DataManager.jsx
 * Handles the sidebar for editing individual data including personal information,
 * clinical data, relationships, and graph actions.
 */

import { useState, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, Link2, Link2Off, ChevronDown, ChevronUp } from 'lucide-react';
import { getDiseaseColor, ONCOLOGICAL_DISEASES, NEURODEV_DISEASES, getNeurodevByField } from '../config/diseases.js';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { ongoingFoetuses, isEmptyFoetus, endPregnancy, setPregnancyWeeks } from '../utils/pregnancy.js';
import { BIOMETRIC_REFS, computeSD, formatSD, calcAge } from '../config/biometricReferences.js';

// ── Reusable checkbox row ──────────────────────────────────────────────────
const CheckRow = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 cursor-pointer p-1.5 hover:bg-slate-50 rounded">
    <input
      type="checkbox"
      checked={checked || false}
      onChange={(e) => onChange(e.target.checked)}
      className="rounded text-blue-600"
    />
    <span className="text-sm">{label}</span>
  </label>
);

// ── Section header ─────────────────────────────────────────────────────────
const SectionLabel = ({ children }) => (
  <label className="text-xs font-bold uppercase text-slate-400">{children}</label>
);

export const DataManager = ({
  selectedNode,
  selectedPartners,
  selectedSiblings,
  data,
  onClose,
  onUpdateNodeData,
  onHandleDateChange,
  onToggleConsanguinity,
  isPartnershipConsanguineous,
  onToggleTwin,
  onToggleDzTwin,
  onAddDisease,
  onRemoveDisease,
  onPushToHistory,
  conditionMode = 'oncological',
  onOpenHpoPicker,
  onOpenCanRisk,
  onAddFoetus,
  initialTab = 'personal',
  showClinicalTab = true,
  showCanriskTab = true,
  showNeurodevTab = true,
  onOpenBiometricTool,
}) => {
  const { lang, t } = useLanguage();
  const [localConditions, setLocalConditions] = useState(selectedNode?.conditions || []);
  const [newGeneName, setNewGeneName] = useState('');
  const [newConditionName, setNewConditionName] = useState('');
  const [showIdentityMore, setShowIdentityMore] = useState(false);
  const [activeTab, setActiveTab] = useState('personal');
  // the woman whose pregnancy is being ended (the question "what happened?" is shown for her)
  const [endingPregnancyOf, setEndingPregnancyOf] = useState(null);
  const [yobPrompt, setYobPrompt] = useState(null); // { conditionIndex, year }
  const [yobPromptValue, setYobPromptValue] = useState({ yob: '', age: '' });

  const existingConditionNames = useMemo(() => {
    const names = new Set();
    data?.individuals?.forEach(ind => {
      ind.conditions?.forEach(c => { if (c.name) names.add(c.name); });
    });
    return [...names];
  }, [data?.individuals]);

  useEffect(() => {
    setLocalConditions(selectedNode?.conditions || []);
  }, [selectedNode]);

  // Fall back to 'personal' if the current active tab gets hidden
  useEffect(() => {
    if (activeTab === 'clinical' && !showClinicalTab) setActiveTab('personal');
    if (activeTab === 'canrisk' && !showCanriskTab) setActiveTab('personal');
    if (activeTab === 'neurodev' && !showNeurodevTab) setActiveTab('personal');
  }, [showClinicalTab, showCanriskTab, showNeurodevTab]);

  // Reset tab when a new node is selected; honour initialTab when coming from CanRisk
  useEffect(() => {
    setActiveTab(initialTab); // eslint-disable-line react-hooks/exhaustive-deps
  }, [selectedNode?.name]); // intentionally omits initialTab — only fires on node change

  if (!selectedNode) return null;

  const update = (field, value) => onUpdateNodeData(selectedNode.name, field, value);

  const handleConditionColorChange = (conditionIndex, newColor) => {
    const updatedConditions = localConditions.map((con, index) =>
      index === conditionIndex ? { ...con, color: newColor } : con
    );
    setLocalConditions(updatedConditions);
    // one colour per condition in the whole family (the legend shows one): everyone who has it changes
    const changed = localConditions[conditionIndex]?.name;
    const key = (n) => String(n || '').toLowerCase().trim();
    const newInds = data.individuals.map(ind => {
      if (!ind.conditions?.some(con => key(con.name) === key(changed))) return ind;
      return { ...ind, conditions: ind.conditions.map(con => key(con.name) === key(changed) ? { ...con, color: newColor } : con) };
    });
    onPushToHistory({ ...data, individuals: newInds });
  };

  const handleConditionAgeChange = (conditionIndex, newAge) => {
    const updatedConditions = localConditions.map((con, index) =>
      index === conditionIndex ? { ...con, age: newAge } : con
    );
    setLocalConditions(updatedConditions);
    const newInds = data.individuals.map(ind =>
      ind.name === selectedNode.name
        ? { ...ind, conditions: ind.conditions?.map((con, index) => index === conditionIndex ? { ...con, age: newAge } : con) || [] }
        : ind
    );
    onPushToHistory({ ...data, individuals: newInds });
  };

  const handleConditionYearChange = (conditionIndex, yearStr) => {
    const year = yearStr ? parseInt(yearStr) : null;
    const yob = selectedNode.yob;
    const computedAge = (yob && year) ? year - yob : undefined;

    const patch = (con) => {
      const updated = { ...con, year };
      if (computedAge !== undefined) updated.age = computedAge;
      return updated;
    };
    setLocalConditions(prev => prev.map((con, i) => i === conditionIndex ? patch(con) : con));
    const newInds = data.individuals.map(ind =>
      ind.name === selectedNode.name
        ? { ...ind, conditions: ind.conditions?.map((con, i) => i === conditionIndex ? patch(con) : con) || [] }
        : ind
    );
    onPushToHistory({ ...data, individuals: newInds });
    if (!yob && year) {
      setYobPrompt({ conditionIndex, year });
      setYobPromptValue({ yob: '', age: '' });
    }
  };

  const handleYobPromptConfirm = () => {
    if (!yobPrompt) return;
    const { conditionIndex, year } = yobPrompt;
    const currentYear = new Date().getFullYear();
    const parsedYob = yobPromptValue.yob ? parseInt(yobPromptValue.yob) : null;
    const parsedAge = yobPromptValue.age ? parseInt(yobPromptValue.age) : null;
    const finalYob = parsedYob || (parsedAge ? currentYear - parsedAge : null);
    const finalAge = parsedAge || (parsedYob ? currentYear - parsedYob : null);
    const conditionAge = (finalYob && year) ? year - finalYob : null;

    const newInds = data.individuals.map(ind => {
      if (ind.name !== selectedNode.name) return ind;
      const updated = { ...ind };
      if (finalYob) updated.yob = finalYob;
      if (finalAge) updated.age = finalAge;
      updated.conditions = ind.conditions?.map((con, i) =>
        i === conditionIndex ? { ...con, age: conditionAge ?? con.age } : con
      ) || [];
      return updated;
    });
    onPushToHistory({ ...data, individuals: newInds });
    setYobPrompt(null);
  };


  const geneTests = selectedNode.gene_tests || [];
  const addGeneTest = (geneName) => {
    const trimmed = geneName.trim().toUpperCase();
    if (!trimmed) return;
    update('gene_tests', [...geneTests, { gene: trimmed, type: '-', result: '-' }]);
  };
  const removeGeneTest = (index) => {
    update('gene_tests', geneTests.filter((_, i) => i !== index));
  };
  const updateGeneTestEntry = (index, field, value) => {
    update('gene_tests', geneTests.map((gt, i) => i === index ? { ...gt, [field]: value } : gt));
  };

  // Resolve localized disease name from stored condition name
  const getLocalizedDiseaseName = (storedName) => {
    const disease = ONCOLOGICAL_DISEASES.find(
      d => d.name === storedName || d.nameEn === storedName
    );
    if (disease) {
      return lang === 'fr' ? disease.name : disease.nameEn;
    }
    return storedName;
  };

  const isTerminated = selectedNode.terminated;
  // the pregnancy is her ongoing foetus(es): the checkbox follows them
  const foetuses = ongoingFoetuses(data.individuals, selectedNode.name);
  const isPregnant = foetuses.length > 0;
  const pregnancyWeeks = foetuses.find(f => f.pregnancy_weeks)?.pregnancy_weeks ?? '';
  const askingEnd = isPregnant && endingPregnancyOf === selectedNode.name;
  const finishPregnancy = (outcome) => {
    setEndingPregnancyOf(null);
    const names = lang === 'fr' ? { born: 'Enfant', SAB: 'FCS', TOP: 'IMG', SB: 'MFIU' }
                                : { born: 'Child', SAB: 'SAB', TOP: 'TOP', SB: 'SB' };
    onPushToHistory({ ...data, individuals: endPregnancy(data.individuals, selectedNode.name, outcome, names) });
  };
  const hasNoParents = selectedNode.noparents;

  // ── CanRisk summary helper ─────────────────────────────────────────────
  const renderCanRiskSummary = () => {
    const cr = selectedNode.canrisk;
    if (!cr) {
      return (
        <div className="space-y-3">
          <p className="text-sm text-slate-400 italic">{t('dm.canrisk.empty')}</p>
          {conditionMode === 'oncological' && (
            <button
              onClick={() => onOpenCanRisk?.()}
              className="w-full p-2 border border-dashed border-blue-300 rounded text-sm text-blue-600 hover:bg-blue-50"
            >
              {t('dm.canriskOpen')}
            </button>
          )}
        </div>
      );
    }

    const bmi = (cr.height_cm && cr.weight_kg)
      ? (cr.weight_kg / ((cr.height_cm / 100) ** 2)).toFixed(1)
      : '—';

    const rows = [
      { label: t('dm.canrisk.menarche'), value: cr.menarche_age ?? '—' },
      { label: t('dm.canrisk.bmi'), value: bmi },
      { label: t('dm.canrisk.alcohol'), value: cr.alcohol_ever === false ? t('canrisk.opt.never') : cr.alcohol_grams_day != null ? `${cr.alcohol_grams_day} ${t('dm.canrisk.gDay')}` : '—' },
      { label: t('dm.canrisk.ocp'), value: cr.ocp_ever ? (cr.ocp_recent ? t('canrisk.opt.current') : t('canrisk.opt.past')) : t('canrisk.opt.never') },
      { label: t('dm.canrisk.ths'), value: cr.ths_years != null ? `${cr.ths_years} ${t('dm.canrisk.years')}` : '—' },
      { label: t('dm.canrisk.birads'), value: cr.birads ?? '—' },
    ];

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {rows.map(({ label, value }) => (
            <div key={label} className="bg-slate-50 rounded p-1.5">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">{label}</div>
              <div className="text-sm font-medium text-slate-700">{value}</div>
            </div>
          ))}
        </div>
        <button
          onClick={() => onOpenCanRisk?.()}
          className="w-full p-2 border border-dashed border-blue-300 rounded text-sm text-blue-600 hover:bg-blue-50"
        >
          {t('dm.canriskEdit')}
        </button>
      </div>
    );
  };

  return (
    <div className="dm-sidebar w-80 bg-white border-l border-slate-200 shadow-xl z-20 transition-all duration-300 flex flex-col translate-x-0 absolute right-0 h-full">

      {/* ── STICKY HEADER (non-scrollable) ────────────────────────────── */}
      <div className="flex-shrink-0 border-b border-slate-200 bg-white">
        {/* Title row */}
        <div className="flex justify-between items-center px-4 pt-4 pb-2">
          <h2 className="font-bold text-lg">{t('dm.editIndividual')}</h2>
          <button onClick={onClose}><X size={20}/></button>
        </div>

      </div>

      {/* ── YOB PROMPT MODAL ──────────────────────────────────────────── */}
      {yobPrompt && (
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-50 rounded-lg">
          <div className="bg-white rounded-lg shadow-xl p-4 w-64 space-y-3">
            <p className="text-sm font-semibold text-slate-700">{t('dm.yobPrompt.title')}</p>
            <p className="text-xs text-slate-500">{t('dm.yobPrompt.message')}</p>
            <div className="space-y-2">
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">{t('dm.yob')}</label>
                <input
                  type="number"
                  value={yobPromptValue.yob}
                  onChange={(e) => setYobPromptValue(v => ({ ...v, yob: e.target.value, age: '' }))}
                  placeholder="1980"
                  className="w-full p-1.5 border rounded text-sm"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">{t('dm.age')}</label>
                <input
                  type="number"
                  value={yobPromptValue.age}
                  onChange={(e) => setYobPromptValue(v => ({ ...v, age: e.target.value, yob: '' }))}
                  placeholder="45"
                  className="w-full p-1.5 border rounded text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                disabled={!yobPromptValue.yob && !yobPromptValue.age}
                onClick={handleYobPromptConfirm}
                className="flex-1 bg-blue-600 text-white py-1.5 rounded text-xs hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t('dm.yobPrompt.confirm')}
              </button>
              <button
                onClick={() => setYobPrompt(null)}
                className="flex-1 bg-slate-100 text-slate-600 py-1.5 rounded text-xs hover:bg-slate-200"
              >
                {t('dm.yobPrompt.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SCROLLABLE CONTENT ────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* ── IDENTITY ──────────────────────────────────────────────── */}
        <div className="space-y-3">
          <SectionLabel>{t('dm.identity')}</SectionLabel>

          <div className="flex gap-2">
            <input
              placeholder={t('dm.namePlaceholder')}
              value={selectedNode.display_name || ''}
              onChange={(e) => update('display_name', e.target.value)}
              className="flex-1 p-2 border rounded text-sm"
            />
            <select
              value={selectedNode.sex || 'F'}
              onChange={(e) => update('sex', e.target.value)}
              className="w-20 p-2 border rounded text-sm"
            >
              <option value="M">{t('dm.sex.male')}</option>
              <option value="F">{t('dm.sex.female')}</option>
              <option value="U">{t('dm.sex.unknown')}</option>
            </select>
          </div>

          {/* YOB / Age / YOD */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-500 block">{t('dm.yob')}</label>
              <input
                type="number"
                value={selectedNode.yob || ''}
                onChange={(e) => onHandleDateChange(selectedNode.name, 'yob', e.target.value)}
                className="w-full p-2 border rounded text-sm"
                placeholder="1980"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block">{t('dm.age')}</label>
              <input
                type="number"
                value={selectedNode.age || ''}
                onChange={(e) => onHandleDateChange(selectedNode.name, 'age', e.target.value)}
                className="w-full p-2 border rounded text-sm"
                placeholder="45"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block">{t('dm.yod')}</label>
              <input
                type="number"
                value={selectedNode.yod || ''}
                onChange={(e) => onHandleDateChange(selectedNode.name, 'yod', e.target.value)}
                className="w-full p-2 border rounded text-sm"
                placeholder="2010"
              />
            </div>
          </div>

          {/* Date de naissance */}
          <div>
            <label className="text-[10px] text-slate-500 block mb-1">{t('dm.dob')}</label>
            <input
              type="date"
              value={selectedNode.dob || ''}
              onChange={(e) => onHandleDateChange(selectedNode.name, 'dob', e.target.value)}
              className="w-full p-2 border rounded text-sm"
            />
          </div>

          {/* Texte libre / Comment */}
          <div>
            <label className="text-[10px] text-slate-500 block mb-1">{t('dm.comment')}</label>
            <textarea
              value={selectedNode.comment || ''}
              onChange={(e) => update('comment', e.target.value || null)}
              placeholder={t('dm.commentPlaceholder')}
              rows={2}
              className="w-full p-2 border rounded text-sm resize-none"
            />
          </div>

          {/* More: Gender identity + ART */}
          <button
            onClick={() => setShowIdentityMore(v => !v)}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600"
          >
            {showIdentityMore ? <ChevronUp size={12}/> : <ChevronDown size={12}/>}
            {showIdentityMore ? t('dm.less') : t('dm.more')}
          </button>

          {showIdentityMore && (
            <div className="space-y-2">
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">{t('dm.genderIdentity')}</label>
                <select
                  value={selectedNode.gender_identity || ''}
                  onChange={(e) => update('gender_identity', e.target.value || null)}
                  className="w-full p-2 border rounded text-sm"
                >
                  <option value="">{t('dm.none')}</option>
                  <option value="TM">{t('dm.transMale')}</option>
                  <option value="TF">{t('dm.transFemale')}</option>
                  <option value="NB">{t('dm.nonBinary')}</option>
                  <option value="GNC">{t('dm.gnc')}</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500 block mb-1">{t('dm.artDonor')}</label>
                <select
                  value={selectedNode.donor_type || ''}
                  onChange={(e) => update('donor_type', e.target.value || null)}
                  className="w-full p-2 border rounded text-sm"
                >
                  <option value="">{t('dm.none')}</option>
                  <option value="egg">{t('dm.eggDonor')}</option>
                  <option value="sperm">{t('dm.spermDonor')}</option>
                  <option value="embryo">{t('dm.embryoDonor')}</option>
                  <option value="surrogate">{t('dm.surrogate')}</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* ── PARTNERS ──────────────────────────────────────────────── */}
        {selectedPartners.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <SectionLabel>{t('dm.spouses')}</SectionLabel>
            {selectedPartners.map(partnerId => {
              const partner = data.individuals.find(ind => ind.name === partnerId);
              if (!partner) return null;
              return (
                <div key={partnerId} className="p-2 bg-slate-50 rounded text-sm space-y-1">
                  <span className="font-medium">{partner.display_name || partner.name}</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={isPartnershipConsanguineous && isPartnershipConsanguineous(selectedNode.name, partnerId)}
                        onChange={() => onToggleConsanguinity && onToggleConsanguinity(selectedNode.name, partnerId)}
                        className="rounded"
                      />
                      {t('dm.consanguineous')}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={selectedNode.divorced || false}
                        onChange={(e) => update('divorced', e.target.checked)}
                        className="rounded"
                      />
                      {t('dm.divorced')}
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={selectedNode.informal || false}
                        onChange={(e) => update('informal', e.target.checked)}
                        className="rounded"
                      />
                      {t('dm.informal')}
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── SIBLINGS & TWINS ──────────────────────────────────────── */}
        {selectedSiblings.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <SectionLabel>{t('dm.siblings')}</SectionLabel>
            {selectedSiblings.map(sib => {
              const isMz = selectedNode.mztwin && selectedNode.mztwin === sib.mztwin;
              const isDz = selectedNode.dztwin && selectedNode.dztwin === sib.dztwin;
              return (
                <div key={sib.name} className="flex items-center justify-between p-2 bg-slate-50 rounded text-sm">
                  <span>{sib.display_name || sib.name}</span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => onToggleTwin(selectedNode.name, sib.name)}
                      className={`p-1 rounded flex items-center gap-1 text-xs ${isMz ? 'bg-blue-100 text-blue-700' : 'bg-white border text-slate-500'}`}
                      title={t('dm.mzTitle')}
                    >
                      {isMz ? <Link2 size={14}/> : <Link2Off size={14}/>} MZ
                    </button>
                    <button
                      onClick={() => onToggleDzTwin(selectedNode.name, sib.name)}
                      className={`p-1 rounded flex items-center gap-1 text-xs ${isDz ? 'bg-purple-100 text-purple-700' : 'bg-white border text-slate-500'}`}
                      title={t('dm.dzTitle')}
                    >
                      {isDz ? <Link2 size={14}/> : <Link2Off size={14}/>} DZ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── TABS ──────────────────────────────────────────────────── */}
        <div className="pt-2 border-t border-slate-100">
          {/* Tab buttons */}
          <div className="flex border-b border-slate-200 mb-4">
            {[
              { id: 'personal', label: t('dm.tab.personal') },
              showClinicalTab && { id: 'clinical', label: t('dm.tab.clinical') },
              showCanriskTab && { id: 'canrisk', label: t('dm.tab.canrisk') },
              showNeurodevTab && { id: 'neurodev', label: t('dm.tab.neurodev') },
            ].filter(Boolean).map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'canrisk' && !selectedNode.canrisk) onOpenCanRisk?.();
                }}
                className={`flex-1 py-2 text-xs font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* ── TAB: PERSONNEL ────────────────────────────────────── */}
          {activeTab === 'personal' && (
            <div className="space-y-4">
              {/* Status */}
              <div className="space-y-1">
                <SectionLabel>{t('dm.status')}</SectionLabel>
                <CheckRow label={t('dm.deceased')} checked={selectedNode.status === 1} onChange={(v) => update('status', v ? 1 : 0)} />
                <CheckRow label={t('dm.proband')} checked={selectedNode.proband} onChange={(v) => update('proband', v)} />
                <CheckRow label={t('dm.consultand')} checked={selectedNode.consultand} onChange={(v) => update('consultand', v)} />
                <CheckRow label={t('dm.carrier')} checked={selectedNode.carrier} onChange={(v) => update('carrier', v)} />
                {selectedNode.carrier && (
                  <div className="pl-6 pt-1">
                    <label className="text-[10px] text-slate-500 block mb-1">{t('dm.copyNumber')}</label>
                    <select
                      value={selectedNode.copy_number || ''}
                      onChange={(e) => update('copy_number', e.target.value || null)}
                      className="w-full p-1.5 border rounded text-sm"
                    >
                      <option value="">{t('dm.unspecified')}</option>
                      <option value="het">{t('dm.het')}</option>
                      <option value="hom">{t('dm.hom')}</option>
                      <option value="compound_het">{t('dm.compoundHet')}</option>
                    </select>
                  </div>
                )}

              </div>

              {/* Pregnancy */}
              <div className="space-y-1">
                <SectionLabel>{t('dm.pregnancy')}</SectionLabel>
                <CheckRow label={t('dm.currentlyPregnant')} checked={isPregnant} onChange={(v) => {
                  if (v) {
                    if (!isPregnant) onAddFoetus(selectedNode.name, 'ongoing', null);
                  } else if (foetuses.every(isEmptyFoetus) && foetuses.length === 1) {
                    finishPregnancy('remove');          // nothing written about it: removed (Undo brings it back)
                  } else {
                    setEndingPregnancyOf(selectedNode.name);
                  }
                }} />
                {askingEnd && (
                  <div className="ml-6 p-2 rounded border border-amber-300 bg-amber-50 space-y-1.5" data-testid="pregnancy-end">
                    <div className="text-xs font-semibold text-amber-900">
                      {foetuses.length > 1 ? t('dm.pregnancyEnd.questionMany') : t('dm.pregnancyEnd.question')}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button onClick={() => finishPregnancy('born')} className="px-2 py-1 text-xs rounded bg-white border hover:bg-slate-50" data-outcome="born">{t('dm.pregnancyEnd.born')}</button>
                      <button onClick={() => finishPregnancy('SAB')} className="px-2 py-1 text-xs rounded bg-white border hover:bg-slate-50" data-outcome="SAB">{t('dm.pregnancyEnd.sab')}</button>
                      <button onClick={() => finishPregnancy('TOP')} className="px-2 py-1 text-xs rounded bg-white border hover:bg-slate-50" data-outcome="TOP">{t('dm.pregnancyEnd.top')}</button>
                      <button onClick={() => finishPregnancy('SB')} className="px-2 py-1 text-xs rounded bg-white border hover:bg-slate-50" data-outcome="SB">{t('dm.pregnancyEnd.sb')}</button>
                      <button onClick={() => finishPregnancy('remove')} className="px-2 py-1 text-xs rounded bg-white border text-red-700 hover:bg-red-50" data-outcome="remove">{t('dm.pregnancyEnd.remove')}</button>
                      <button onClick={() => setEndingPregnancyOf(null)} className="px-2 py-1 text-xs rounded bg-white border text-slate-600 hover:bg-slate-50" data-outcome="cancel">{t('dm.pregnancyEnd.cancel')}</button>
                    </div>
                  </div>
                )}
                {isPregnant && !askingEnd && (
                  <div className="pl-6">
                    <label className="text-[10px] text-slate-500 block mb-1">{t('dm.gestationalAge')}</label>
                    <input
                      type="number"
                      value={pregnancyWeeks}
                      onChange={(e) => onPushToHistory({ ...data, individuals: setPregnancyWeeks(data.individuals, selectedNode.name, e.target.value ? Number(e.target.value) : null) })}
                      className="w-24 p-1.5 border rounded text-sm"
                      placeholder="28"
                      min="1" max="42"
                      data-testid="pregnancy-weeks"
                    />
                  </div>
                )}
                <CheckRow label={t('dm.terminatedPregnancy')} checked={selectedNode.terminated} onChange={(v) => update('terminated', v)} />
                {isTerminated && (
                  <div className="pl-6">
                    <label className="text-[10px] text-slate-500 block mb-1">{t('dm.outcomeType')}</label>
                    <select
                      value={selectedNode.terminated_type || ''}
                      onChange={(e) => update('terminated_type', e.target.value || null)}
                      className="w-full p-1.5 border rounded text-sm"
                    >
                      <option value="">{t('dm.unspecified')}</option>
                      <option value="SAB">{t('dm.sab')}</option>
                      <option value="TOP">{t('dm.top')}</option>
                      <option value="SB">{t('dm.sb')}</option>
                      <option value="ectopic">{t('dm.ectopic')}</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Family structure */}
              <div className="space-y-1">
                <SectionLabel>{t('dm.familyStructure')}</SectionLabel>
                <CheckRow label={t('dm.noKnownParents')} checked={selectedNode.noparents} onChange={(v) => update('noparents', v)} />
                {hasNoParents && (
                  <div className="pl-6">
                    <label className="text-[10px] text-slate-500 block mb-1">{t('dm.adoptionType')}</label>
                    <select
                      value={selectedNode.adoption_type || ''}
                      onChange={(e) => update('adoption_type', e.target.value || null)}
                      className="w-full p-1.5 border rounded text-sm"
                    >
                      <option value="">{t('dm.unspecified')}</option>
                      <option value="in">{t('dm.adoptedIn')}</option>
                      <option value="out">{t('dm.adoptedOut')}</option>
                      <option value="foster">{t('dm.foster')}</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── TAB: CLINIQUE ─────────────────────────────────────── */}
          {activeTab === 'clinical' && (
            <div className="space-y-4">
              {/* Clinical conditions */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <SectionLabel>{t('dm.clinicalConditions')}</SectionLabel>
                  {conditionMode === 'hpo' && (
                    <button onClick={() => onOpenHpoPicker?.(selectedNode.name)} className="text-blue-600">
                      <Plus size={12}/>
                    </button>
                  )}
                </div>

                {conditionMode === 'oncological' && (
                  <select
                    onChange={(e) => {
                      if (e.target.value) {
                        const condition = ONCOLOGICAL_DISEASES.find(d => d.name === e.target.value);
                        onAddDisease(selectedNode.name, condition);
                        e.target.value = "";
                      }
                    }}
                    className="w-full p-2 border rounded text-sm"
                  >
                    <option value="">{t('dm.addCondition')}</option>
                    {ONCOLOGICAL_DISEASES.map(d => (
                      <option key={d.name} value={d.name}>
                        {lang === 'fr' ? d.name : (d.nameEn || d.name)}
                      </option>
                    ))}
                  </select>
                )}

                {(conditionMode === 'hpo' || selectedNode.phenotype?.diseases?.length > 0 || selectedNode.phenotype?.hpo?.length > 0) && (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <button
                      onClick={() => onOpenHpoPicker?.(selectedNode.name)}
                      className="w-full py-1.5 px-2.5 bg-blue-600 text-white rounded text-xs font-medium hover:bg-blue-700 flex items-center justify-center gap-1.5"
                    >
                      <Plus size={14}/>
                      {lang === 'fr' ? 'Ouvrir le phénotype HPO / Orphanet' : 'Open HPO / Orphanet Phenotype'}
                    </button>

                    {selectedNode.phenotype?.diseases?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.phenotype.diseases.map((d) => (
                          <span
                            key={d.id}
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              d.status === 'excluded'
                                ? 'bg-rose-50 text-rose-700 line-through'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {lang === 'fr' ? (d.label || d.labelEn) : (d.labelEn || d.label)}
                            {d.status === 'suspected' ? ' (?)' : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    {selectedNode.phenotype?.hpo?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.phenotype.hpo.map((h) => (
                          <span
                            key={h.id}
                            title={h.id}
                            className={`text-[11px] px-1.5 py-0.5 rounded border ${
                              h.status === 'excluded'
                                ? 'bg-rose-50 text-rose-700 border-rose-200 line-through'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {h.status === 'excluded' ? 'NOT ' : ''}
                            {lang === 'fr' ? (h.label || h.labelEn) : (h.labelEn || h.label)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {conditionMode === 'free' && (
                  <div className="flex gap-2">
                    <datalist id="dm-condition-list">
                      {existingConditionNames.map(name => (
                        <option key={name} value={name}/>
                      ))}
                    </datalist>
                    <input
                      type="text"
                      list="dm-condition-list"
                      value={newConditionName}
                      onChange={(e) => setNewConditionName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newConditionName.trim()) {
                          onAddDisease(selectedNode.name, { name: newConditionName.trim() });
                          setNewConditionName('');
                        }
                      }}
                      placeholder={t('free.addCondition')}
                      className="flex-1 p-1.5 border rounded text-xs"
                    />
                    <button
                      onClick={() => {
                        if (newConditionName.trim()) {
                          onAddDisease(selectedNode.name, { name: newConditionName.trim() });
                          setNewConditionName('');
                        }
                      }}
                      className="text-blue-600 hover:text-blue-800 px-2"
                    >
                      <Plus size={14}/>
                    </button>
                  </div>
                )}

                {localConditions.map((c, i) => (
                  <div key={i} className="bg-slate-50 p-1 rounded space-y-1">
                    <div className="flex gap-2 items-center">
                      <input
                        type="color"
                        value={c.color || getDiseaseColor(c.name)}
                        onChange={(e) => handleConditionColorChange(i, e.target.value)}
                        className="w-6 h-6 border rounded cursor-pointer"
                      />
                      <span className="flex-1 text-xs">{getLocalizedDiseaseName(c.name)}</span>
                      <button onClick={() => onRemoveDisease(selectedNode.name, i)} className="text-slate-400 hover:text-red-500">
                        <Trash2 size={14}/>
                      </button>
                    </div>
                    {/* When it was diagnosed: age and year side by side */}
                    <div className="pl-8 flex items-center gap-1 text-[11px] text-slate-500" data-field="diagnosis">
                      <span>{t('dm.diagnosedAt')}</span>
                      <input
                        type="number"
                        value={c.age || ''}
                        onChange={(e) => handleConditionAgeChange(i, e.target.value)}
                        placeholder={t('dm.agePlaceholder')}
                        aria-label={t('dm.ageAtDiagnosis')}
                        className="w-14 p-1 border rounded text-xs"
                      />
                      <span>{t('dm.diagnosedYears')}</span>
                      <span className="ml-1">{t('dm.diagnosedIn')}</span>
                      <input
                        type="number"
                        value={c.year || ''}
                        onChange={(e) => handleConditionYearChange(i, e.target.value)}
                        placeholder={t('dm.yearPlaceholder')}
                        aria-label={t('dm.yearOfDiagnosis')}
                        className="w-16 p-1 border rounded text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Gene tests */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <SectionLabel>{t('dm.geneTests')}</SectionLabel>

                {geneTests.map((gt, i) => (
                  <div key={i} className="bg-slate-50 rounded p-2 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-600">{gt.gene}</span>
                      <button onClick={() => removeGeneTest(i)} className="text-red-400 hover:text-red-600">
                        <X size={12}/>
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <select
                        value={gt.type || '-'}
                        onChange={(e) => updateGeneTestEntry(i, 'type', e.target.value)}
                        className="flex-1 p-1.5 border rounded text-xs"
                      >
                        <option value="-">{t('dm.notTested')}</option>
                        <option value="T">{t('dm.tested')}</option>
                        <option value="S">{t('dm.inProgress')}</option>
                      </select>
                      <select
                        value={gt.result || '-'}
                        onChange={(e) => updateGeneTestEntry(i, 'result', e.target.value)}
                        className="flex-1 p-1.5 border rounded text-xs"
                        disabled={gt.type === '-'}
                      >
                        <option value="-">{t('dm.resultUnknown')}</option>
                        <option value="P">{t('dm.positive')}</option>
                        <option value="N">{t('dm.negative')}</option>
                      </select>
                    </div>
                  </div>
                ))}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newGeneName}
                    onChange={(e) => setNewGeneName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { addGeneTest(newGeneName); setNewGeneName(''); } }}
                    placeholder={t('dm.genePlaceholder')}
                    className="flex-1 p-1.5 border rounded text-xs"
                  />
                  <button
                    onClick={() => { addGeneTest(newGeneName); setNewGeneName(''); }}
                    className="text-blue-600 hover:text-blue-800 px-2"
                  >
                    <Plus size={14}/>
                  </button>
                </div>

                {conditionMode === 'oncological' && (
                  <button
                    onClick={() => {
                      const PANEL_GENES = ['BRCA1', 'BRCA2', 'PALB2', 'CHEK2', 'ATM', 'RAD51D', 'RAD51C', 'BRIP1'];
                      const existing = new Set(geneTests.map(gt => gt.gene));
                      const toAdd = PANEL_GENES.filter(g => !existing.has(g)).map(g => ({ gene: g, type: 'T', result: 'N' }));
                      if (toAdd.length > 0) update('gene_tests', [...geneTests, ...toAdd]);
                    }}
                    className="w-full p-1.5 border border-dashed border-slate-300 rounded text-xs text-slate-500 hover:bg-slate-50 hover:border-slate-400"
                  >
                    {t('dm.oncoPanelNeg')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ── TAB: CANRISK ──────────────────────────────────────── */}
          {activeTab === 'canrisk' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <SectionLabel>{t('dm.canriskInfo')}</SectionLabel>
                {selectedNode.canrisk && (
                  <span className="text-[10px] text-green-600 font-medium">{t('dm.canriskFilled')}</span>
                )}
              </div>
              {renderCanRiskSummary()}
            </div>
          )}

          {/* ── TAB: NEURODEVELOPMENTAL ───────────────────────────── */}
          {activeTab === 'neurodev' && (() => {
            const nd = selectedNode.neurodev || {};
            const updateNd = (field, value) => {
              const updated = { ...nd, [field]: value };
              // Clean up empty values
              if (value === '' || value === null || value === undefined) delete updated[field];
              update('neurodev', updated);
            };
            const assessments = nd.assessments || [];
            const addAssessment = () => {
              updateNd('assessments', [...assessments, { type: '', score: '', date: '' }]);
            };
            const updateAssessment = (idx, field, value) => {
              const updated = assessments.map((a, i) => i === idx ? { ...a, [field]: value } : a);
              updateNd('assessments', updated);
            };
            const removeAssessment = (idx) => {
              updateNd('assessments', assessments.filter((_, i) => i !== idx));
            };

            // Bridge neurodev diagnoses ↔ conditions (single history push)
            const toggleNeurodevDiagnosis = (field, checked) => {
              const updatedNd = { ...nd, [field]: checked || null };
              if (!checked) delete updatedNd[field];
              const disease = getNeurodevByField(field);
              let updatedConditions = [...(selectedNode.conditions || [])];
              if (disease) {
                if (checked) {
                  const existing = updatedConditions.find(c => c.name === disease.name);
                  if (!existing) updatedConditions.push({ name: disease.name });
                } else {
                  updatedConditions = updatedConditions.filter(c => c.name !== disease.name);
                }
              }
              // Single bulk update: neurodev + conditions together
              onUpdateNodeData(selectedNode.name, null, { neurodev: updatedNd, conditions: updatedConditions });
            };

            // Biometric quick-entry helpers
            const bioSex = selectedNode.sex || 'M';
            const bioAge = selectedNode.yob ? calcAge(`${selectedNode.yob}-01-01`, new Date().toISOString().split('T')[0]) : null;
            const bioAgeDecimal = bioAge?.decimal ?? null;
            const heightSD = bioAgeDecimal != null && selectedNode.height ? computeSD(BIOMETRIC_REFS.height[bioSex], bioAgeDecimal, selectedNode.height) : null;
            const weightSD = bioAgeDecimal != null && selectedNode.weight ? computeSD(BIOMETRIC_REFS.weight[bioSex], bioAgeDecimal, selectedNode.weight) : null;
            const hcSD = bioAgeDecimal != null && selectedNode.hc ? computeSD(BIOMETRIC_REFS.hc[bioSex], bioAgeDecimal, selectedNode.hc) : null;

            const sdColorClass = (val) => {
              if (val == null) return '';
              return Math.abs(val) > 2 ? 'text-red-600 font-bold' : Math.abs(val) > 1.5 ? 'text-orange-500' : 'text-slate-500';
            };

            return (
              <div className="space-y-4">
                {/* Biometric Quick Entry */}
                <div className="space-y-2 pb-3 border-b border-slate-200 mb-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                      {t('biometric.measurements')}
                    </h3>
                    {onOpenBiometricTool && (
                      <button
                        onClick={() => onOpenBiometricTool?.()}
                        className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                      >
                        {t('biometric.open')}
                      </button>
                    )}
                  </div>

                  {/* Height with SD */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500 w-24">{t('biometric.height')}</label>
                    <input
                      type="number"
                      value={selectedNode.height || ''}
                      onChange={(e) => update('height', parseFloat(e.target.value) || null)}
                      className="flex-1 text-sm border rounded px-2 py-1"
                      placeholder="cm"
                    />
                    {selectedNode.height && bioAgeDecimal !== null && (
                      <span className={`text-xs font-mono w-16 text-right ${sdColorClass(heightSD)}`}>
                        {formatSD(heightSD, t)}
                      </span>
                    )}
                  </div>

                  {/* Weight with SD */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500 w-24">{t('biometric.weight')}</label>
                    <input
                      type="number"
                      value={selectedNode.weight || ''}
                      onChange={(e) => update('weight', parseFloat(e.target.value) || null)}
                      className="flex-1 text-sm border rounded px-2 py-1"
                      placeholder="kg"
                    />
                    {selectedNode.weight && bioAgeDecimal !== null && (
                      <span className={`text-xs font-mono w-16 text-right ${sdColorClass(weightSD)}`}>
                        {formatSD(weightSD, t)}
                      </span>
                    )}
                  </div>

                  {/* Head Circumference with SD */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-500 w-24">{t('biometric.hc')}</label>
                    <input
                      type="number"
                      value={selectedNode.hc || ''}
                      onChange={(e) => update('hc', parseFloat(e.target.value) || null)}
                      className="flex-1 text-sm border rounded px-2 py-1"
                      placeholder="cm"
                    />
                    {selectedNode.hc && bioAgeDecimal !== null && (
                      <span className={`text-xs font-mono w-16 text-right ${sdColorClass(hcSD)}`}>
                        {formatSD(hcSD, t)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Milestones */}
                <div className="space-y-1">
                  <SectionLabel>{t('dm.neurodev.milestones')}</SectionLabel>
                  {[
                    ['walking_age_months', 'walkingAge'],
                    ['first_words_months', 'firstWords'],
                    ['first_sentences_months', 'firstSentences'],
                    ['toilet_trained_months', 'toiletTrained'],
                  ].map(([field, key]) => (
                    <div key={field} className="flex items-center gap-2">
                      <label className="text-xs text-slate-600 flex-1">{t(`dm.neurodev.${key}`)}</label>
                      <input
                        type="number"
                        min="0"
                        max="120"
                        value={nd[field] ?? ''}
                        onChange={(e) => updateNd(field, e.target.value ? Number(e.target.value) : null)}
                        className="w-20 p-1 border rounded text-xs text-right"
                      />
                    </div>
                  ))}
                </div>

                {/* Diagnoses */}
                <div className="space-y-1">
                  <SectionLabel>{t('dm.neurodev.diagnoses')}</SectionLabel>
                  <CheckRow label={t('dm.neurodev.asd')} checked={nd.asd} onChange={(v) => toggleNeurodevDiagnosis('asd', v)} />
                  <CheckRow label={t('dm.neurodev.adhd')} checked={nd.adhd} onChange={(v) => toggleNeurodevDiagnosis('adhd', v)} />
                  <CheckRow label={t('dm.neurodev.intellectualDisability')} checked={nd.intellectual_disability} onChange={(v) => toggleNeurodevDiagnosis('intellectual_disability', v)} />
                  {nd.intellectual_disability && (
                    <div className="pl-6 pt-1">
                      <label className="text-[10px] text-slate-500 block mb-1">{t('dm.neurodev.idSeverity')}</label>
                      <select
                        value={nd.id_severity || ''}
                        onChange={(e) => updateNd('id_severity', e.target.value || null)}
                        className="w-full p-1.5 border rounded text-xs"
                      >
                        <option value="">—</option>
                        <option value="mild">{t('dm.neurodev.idMild')}</option>
                        <option value="moderate">{t('dm.neurodev.idModerate')}</option>
                        <option value="severe">{t('dm.neurodev.idSevere')}</option>
                        <option value="profound">{t('dm.neurodev.idProfound')}</option>
                      </select>
                    </div>
                  )}
                  <CheckRow label={t('dm.neurodev.epilepsy')} checked={nd.epilepsy} onChange={(v) => toggleNeurodevDiagnosis('epilepsy', v)} />
                  <CheckRow label={t('dm.neurodev.speechDelay')} checked={nd.speech_delay} onChange={(v) => toggleNeurodevDiagnosis('speech_delay', v)} />
                  <CheckRow label={t('dm.neurodev.motorDelay')} checked={nd.motor_delay} onChange={(v) => toggleNeurodevDiagnosis('motor_delay', v)} />
                  <CheckRow label={t('dm.neurodev.learningDisability')} checked={nd.learning_disability} onChange={(v) => toggleNeurodevDiagnosis('learning_disability', v)} />
                  <CheckRow label={t('dm.neurodev.behavioralDisorder')} checked={nd.behavioral_disorder} onChange={(v) => toggleNeurodevDiagnosis('behavioral_disorder', v)} />
                </div>

                {/* Assessments */}
                <div className="space-y-2">
                  <SectionLabel>{t('dm.neurodev.assessments')}</SectionLabel>
                  {assessments.map((a, i) => (
                    <div key={i} className="bg-slate-50 p-2 rounded space-y-1">
                      <div className="flex gap-1 items-center">
                        <select
                          value={a.type || ''}
                          onChange={(e) => updateAssessment(i, 'type', e.target.value)}
                          className="flex-1 p-1 border rounded text-xs"
                        >
                          <option value="">{t('dm.neurodev.assessmentType')}</option>
                          <option value="Bayley">Bayley</option>
                          <option value="WISC">WISC</option>
                          <option value="WAIS">WAIS</option>
                          <option value="Vineland">Vineland</option>
                          <option value="other">{t('dm.neurodev.other')}</option>
                        </select>
                        <input
                          type="number"
                          value={a.score ?? ''}
                          onChange={(e) => updateAssessment(i, 'score', e.target.value ? Number(e.target.value) : '')}
                          placeholder={t('dm.neurodev.assessmentScore')}
                          className="w-16 p-1 border rounded text-xs text-right"
                        />
                        <button onClick={() => removeAssessment(i)} className="text-red-400 hover:text-red-600 p-0.5">
                          <Trash2 size={12}/>
                        </button>
                      </div>
                      <input
                        type="date"
                        value={a.date || ''}
                        onChange={(e) => updateAssessment(i, 'date', e.target.value)}
                        className="w-full p-1 border rounded text-xs"
                      />
                    </div>
                  ))}
                  <button
                    onClick={addAssessment}
                    className="w-full p-1.5 border border-dashed border-slate-300 rounded text-xs text-slate-500 hover:bg-slate-50 hover:border-slate-400 flex items-center justify-center gap-1"
                  >
                    <Plus size={12}/> {t('dm.neurodev.addAssessment')}
                  </button>
                </div>

                {/* Regression */}
                <div className="space-y-1">
                  <CheckRow label={t('dm.neurodev.regression')} checked={nd.regression} onChange={(v) => updateNd('regression', v || null)} />
                  {nd.regression && (
                    <div className="pl-6 flex items-center gap-2">
                      <label className="text-xs text-slate-600 flex-1">{t('dm.neurodev.regressionAge')}</label>
                      <input
                        type="number"
                        min="0"
                        value={nd.regression_age_months ?? ''}
                        onChange={(e) => updateNd('regression_age_months', e.target.value ? Number(e.target.value) : null)}
                        className="w-20 p-1 border rounded text-xs text-right"
                      />
                    </div>
                  )}
                </div>

                {/* Educational placement */}
                <div className="space-y-1">
                  <label className="text-xs text-slate-600">{t('dm.neurodev.educationalPlacement')}</label>
                  <select
                    value={nd.educational_placement || ''}
                    onChange={(e) => updateNd('educational_placement', e.target.value || null)}
                    className="w-full p-1.5 border rounded text-xs"
                  >
                    <option value="">—</option>
                    <option value="mainstream">{t('dm.neurodev.mainstream')}</option>
                    <option value="supported_mainstream">{t('dm.neurodev.supportedMainstream')}</option>
                    <option value="special_education">{t('dm.neurodev.specialEducation')}</option>
                    <option value="other">{t('dm.neurodev.other')}</option>
                  </select>
                </div>

                {/* Functional level */}
                <div className="space-y-1">
                  <label className="text-xs text-slate-600">{t('dm.neurodev.functionalLevel')}</label>
                  <select
                    value={nd.functional_level || ''}
                    onChange={(e) => updateNd('functional_level', e.target.value || null)}
                    className="w-full p-1.5 border rounded text-xs"
                  >
                    <option value="">—</option>
                    <option value="independent">{t('dm.neurodev.independent')}</option>
                    <option value="supervised">{t('dm.neurodev.supervised')}</option>
                    <option value="dependent">{t('dm.neurodev.dependent')}</option>
                  </select>
                </div>

                {/* Notes */}
                <div className="space-y-1">
                  <label className="text-xs text-slate-600">{t('dm.neurodev.notes')}</label>
                  <textarea
                    value={nd.neurodev_notes || ''}
                    onChange={(e) => updateNd('neurodev_notes', e.target.value || null)}
                    placeholder={t('dm.neurodev.notesPlaceholder')}
                    rows={3}
                    className="w-full p-1.5 border rounded text-xs resize-y"
                  />
                </div>
              </div>
            );
          })()}
        </div>

      </div>
    </div>
  );
};

export default DataManager;
