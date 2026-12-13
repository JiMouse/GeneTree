/**
 * ControlPanel.jsx
 * Contains all top control buttons including renderer switch, validation errors,
 * create family, free text, import, new tree, undo/redo, recentre and rearrange.
 */

import React, { useRef, useState, useEffect } from 'react';
import {
  FileUp, FileDown, FileText, Image as ImageIcon,
  Trash2, FilePlus, FileX, Focus, LayoutGrid, Undo2, Redo2, AlertTriangle, Flame, Settings, Save, HelpCircle, Home, ScrollText
} from 'lucide-react';
import { ClinicalButton } from './ClinicalUI.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const A4_WIDTH = 3508;
const A4_HEIGHT = 2480;
const EXPORT_PADDING = 150;

export const ControlPanel = ({
  validationErrors,
  showErrors,
  onToggleErrors,
  onShowCreateModal,
  onShowFreeText,
  onUndo,
  onRedo,
  onAutoLayout,
  onRecenter,
  hasManualPositions = false,
  onImport,
  onReset,
  historyIndex,
  historyLength,
  fileInputRef,
  settings,
  onUpdateSettings,
  onShowClinicalNotes,
  onOpenLibrary,
  onShowHelp,
  onBack,
  disabled = false,
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef(null);
  const { lang, switchLang, t } = useLanguage();

  useEffect(() => {
    if (!showSettings) return;
    const handleClickOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setShowSettings(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside, true);
    return () => document.removeEventListener('mousedown', handleClickOutside, true);
  }, [showSettings]);

  return (
    <div data-overlay="top" className="absolute top-4 left-4 z-10 flex gap-2 bg-white p-2 rounded-lg shadow border border-slate-200">
      {/* Back to the tool chooser: first item of the toolbar */}
      {onBack && (
        <>
          <button
            onClick={onBack}
            className="p-2 hover:bg-slate-100 rounded flex items-center gap-1 text-slate-600"
            title={lang === 'fr' ? "Retour à l'accueil" : 'Back to home'}
          >
            <Home size={18} />
            <span className="text-xs font-bold">{lang === 'fr' ? 'Accueil' : 'Home'}</span>
          </button>
          <div className="w-px bg-slate-200 mx-1"></div>
        </>
      )}
      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <button
          onClick={onToggleErrors}
          className="p-2 bg-red-100 hover:bg-red-200 text-red-600 rounded flex items-center gap-1 animate-pulse"
          title={t('toolbar.errorsTitle')}
        >
          <AlertTriangle size={18} />
          <span className="text-xs font-bold">{validationErrors.length}</span>
        </button>
      )}
      <ClinicalButton
        onClick={onShowCreateModal}
        variant="success"
        size="sm"
        className="flex items-center gap-1 border-l pl-3 ml-1"
        title={t('toolbar.createTitle')}
      >
        <FilePlus size={18}/>
        <span className="text-xs font-bold uppercase">{t('toolbar.create')}</span>
      </ClinicalButton>
      {/* Free-text family history (beta): GeneTree's reader, in the browser */}
      {onShowFreeText && (
        <button
          onClick={onShowFreeText}
          disabled={disabled}
          className="p-2 hover:bg-slate-100 rounded flex items-center gap-1 text-slate-600 disabled:opacity-30"
          title={t('toolbar.freeTextTitle')}
        >
          <ScrollText size={18}/>
          <span className="text-xs font-bold uppercase">{t('toolbar.freeText')}</span>
          <span className="text-[9px] font-bold px-1 rounded bg-amber-100 text-amber-800 border border-amber-300">β</span>
        </button>
      )}

      {/* Where the family comes from: a file, or a new empty tree */}
      <button
        onClick={() => fileInputRef.current?.click()}
        className="p-2 hover:bg-slate-100 rounded flex items-center gap-1"
        title={t('toolbar.importTitle')}
      >
        <FileUp size={18}/>
        <span className="text-xs font-bold">{t('toolbar.import')}</span>
      </button>
      <input
        type="file"
        ref={fileInputRef}
        onChange={onImport}
        className="hidden"
        accept=".json,.txt,.ped,.ged"
      />
      <button
        onClick={onReset}
        disabled={disabled}
        className="p-2 hover:bg-red-50 hover:text-red-700 rounded flex items-center gap-1 disabled:opacity-30"
        title={t('toolbar.resetTitle')}
        data-action="new-tree"
      >
        <FileX size={18}/>
        <span className="text-xs font-bold">{t('toolbar.reset')}</span>
      </button>

      {/* Save / Library (needs the backend: absent from the static build) */}
      {onOpenLibrary && (
        <button
          onClick={onOpenLibrary}
          disabled={disabled}
          className="p-2 hover:bg-slate-100 rounded flex items-center gap-1 text-blue-600 disabled:opacity-40"
          title="Save / Load Pedigrees"
        >
          <Save size={18} />
          <span className="text-xs font-bold">Save</span>
        </button>
      )}
      <div className="w-px bg-slate-200 mx-1"></div>

      {/* Undo/Redo */}
      <button
        onClick={onUndo}
        disabled={historyIndex <= 0}
        className="p-2 rounded hover:bg-slate-100 disabled:opacity-30"
        title={t('toolbar.undoTitle')}
        data-action="undo"
      >
        <Undo2 size={18}/>
      </button>
      <button
        onClick={onRedo}
        disabled={historyIndex >= historyLength - 1}
        className="p-2 rounded hover:bg-slate-100 disabled:opacity-30"
        title={t('toolbar.redoTitle')}
        data-action="redo"
      >
        <Redo2 size={18}/>
      </button>
      <div className="w-px bg-slate-200 mx-1"></div>

      {/* View and layout: recentre only moves the view; rearrange puts everyone back in place (undoable) */}
      <button
        onClick={onRecenter}
        className="p-2 hover:bg-slate-100 rounded flex items-center gap-1"
        title={t('toolbar.recenterTitle')}
        data-action="recenter"
      >
        <Focus size={18}/>
        <span className="text-xs font-bold">{t('toolbar.recenter')}</span>
      </button>
      <button
        onClick={onAutoLayout}
        disabled={disabled || !hasManualPositions}
        className="p-2 hover:bg-slate-100 rounded flex items-center gap-1 disabled:opacity-30"
        title={hasManualPositions ? t('toolbar.autoLayoutTitle') : t('toolbar.autoLayoutNothing')}
        data-action="rearrange"
      >
        <LayoutGrid size={18}/>
        <span className="text-xs font-bold">{t('toolbar.autoLayout')}</span>
      </button>
      <div className="w-px bg-slate-200 mx-1"></div>

      {/* Clinical Notes */}
      <button
        onClick={onShowClinicalNotes}
        className="p-2 hover:bg-slate-100 rounded flex items-center gap-1"
        title={t('toolbar.clinicalNotesTitle')}
      >
        <FileText size={18}/>
        <span className="text-xs font-bold">{t('toolbar.clinicalNotes')}</span>
      </button>

      <div className="w-px bg-slate-200 mx-1"></div>

      {/* Condition mode badge */}
      <span className={`self-center px-1.5 py-0.5 text-[10px] font-bold rounded uppercase ${
        settings?.conditionMode === 'oncological' ? 'bg-pink-100 text-pink-700' :
        settings?.conditionMode === 'hpo'         ? 'bg-purple-100 text-purple-700' :
                                                    'bg-slate-100 text-slate-600'
      }`}>
        {t(`conditionMode.${settings?.conditionMode ?? 'oncological'}`)}
      </span>

      {/* Global Settings */}
      <div className="relative" ref={settingsRef}>
        <button
          onClick={() => setShowSettings(v => !v)}
          className={`p-2 rounded flex items-center gap-1 ${showSettings ? 'bg-slate-200 text-slate-800' : 'hover:bg-slate-100 text-slate-600'}`}
          title={t('toolbar.settings')}
        >
          <Settings size={18}/>
        </button>

        {showSettings && (
          <div
            data-settings-panel
            className="absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain text-left bg-white rounded-lg shadow-xl border border-slate-200 p-4 z-50"
          >
            <h3 className="text-xs font-bold uppercase text-slate-400 mb-3">{t('toolbar.settings')}</h3>

            <label className="flex items-center justify-between gap-3 cursor-pointer py-2 px-1 hover:bg-slate-50 rounded">
              <span className="text-sm text-slate-700">{t('settings.generationNumbers')}</span>
              <button
                role="switch"
                aria-checked={settings?.showGenerationNumbers}
                onClick={() => onUpdateSettings('showGenerationNumbers', !settings?.showGenerationNumbers)}
                className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                  settings?.showGenerationNumbers ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  settings?.showGenerationNumbers ? 'translate-x-4' : 'translate-x-1'
                }`}/>
              </button>
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer py-2 px-1 hover:bg-slate-50 rounded">
              <span className="text-sm text-slate-700">{t('settings.sortByBirth')}</span>
              <button
                role="switch"
                aria-checked={settings?.sortByBirthOrder}
                onClick={() => onUpdateSettings('sortByBirthOrder', !settings?.sortByBirthOrder)}
                className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                  settings?.sortByBirthOrder ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  settings?.sortByBirthOrder ? 'translate-x-4' : 'translate-x-1'
                }`}/>
              </button>
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer py-2 px-1 hover:bg-slate-50 rounded" title={t('settings.duplicatePeopleTitle')}>
              <span className="text-sm text-slate-700">{t('settings.duplicatePeople')}</span>
              <button
                role="switch"
                aria-checked={settings?.duplicatePeople !== false}
                onClick={() => onUpdateSettings('duplicatePeople', settings?.duplicatePeople === false)}
                className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                  settings?.duplicatePeople !== false ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  settings?.duplicatePeople !== false ? 'translate-x-4' : 'translate-x-1'
                }`}/>
              </button>
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer py-2 px-1 hover:bg-slate-50 rounded">
              <span className="text-sm text-slate-700">{t('settings.showLegend')}</span>
              <button
                role="switch"
                aria-checked={settings?.showLegend ?? true}
                onClick={() => onUpdateSettings('showLegend', !(settings?.showLegend ?? true))}
                className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                  (settings?.showLegend ?? true) ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  (settings?.showLegend ?? true) ? 'translate-x-4' : 'translate-x-1'
                }`}/>
              </button>
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer py-2 px-1 hover:bg-slate-50 rounded">
              <span className="text-sm text-slate-700">{t('settings.hideNames')}</span>
              <button
                role="switch"
                aria-checked={settings?.hideNames ?? false}
                onClick={() => onUpdateSettings('hideNames', !(settings?.hideNames ?? false))}
                className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                  (settings?.hideNames ?? false) ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  (settings?.hideNames ?? false) ? 'translate-x-4' : 'translate-x-1'
                }`}/>
              </button>
            </label>

            <div className="flex items-center justify-between gap-3 py-2 px-1 hover:bg-slate-50 rounded">
              <span className="text-sm text-slate-700">{t('settings.nodeSpacing')}</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={20}
                  max={100}
                  step={1}
                  value={settings?.nodeSpacing ?? 36}
                  onChange={(e) => {
                    const v = Math.max(20, Math.min(100, Number(e.target.value)));
                    if (!isNaN(v)) onUpdateSettings('nodeSpacing', v);
                  }}
                  className="w-16 p-1 border rounded text-sm text-right"
                />
                <span className="text-xs text-slate-400">px</span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100">
              <p className="text-xs text-slate-500 mb-2">{t('settings.visibleTabs')}</p>
              {[
                { key: 'showClinicalTab', label: t('settings.tabClinical') },
                { key: 'showCanriskTab', label: t('settings.tabCanrisk') },
                { key: 'showNeurodevTab', label: t('settings.tabNeurodev') },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center justify-between gap-3 cursor-pointer py-1.5 px-1 hover:bg-slate-50 rounded">
                  <span className="text-sm text-slate-700">{label}</span>
                  <button
                    role="switch"
                    aria-checked={settings?.[key] ?? true}
                    onClick={() => onUpdateSettings(key, !(settings?.[key] ?? true))}
                    className={`relative inline-flex shrink-0 h-5 w-9 items-center rounded-full transition-colors ${
                      (settings?.[key] ?? true) ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      (settings?.[key] ?? true) ? 'translate-x-4' : 'translate-x-1'
                    }`}/>
                  </button>
                </label>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100">
              <div className="flex rounded overflow-hidden border border-slate-200 w-fit">
                <button
                  onClick={() => switchLang('en')}
                  className={`px-3 py-1 text-xs font-bold transition-colors ${lang === 'en' ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                >EN</button>
                <button
                  onClick={() => switchLang('fr')}
                  className={`px-3 py-1 text-xs font-bold transition-colors ${lang === 'fr' ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                >FR</button>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100">
              <p className="text-xs text-slate-500 mb-2">{t('settings.conditionMode')}</p>
              <div className="flex rounded overflow-hidden border border-slate-200">
                {['oncological', 'hpo', 'free'].map(mode => (
                  <button
                    key={mode}
                    onClick={() => onUpdateSettings('conditionMode', mode)}
                    className={`flex-1 py-1 text-xs font-bold transition-colors ${
                      settings?.conditionMode === mode
                        ? 'bg-blue-600 text-white'
                        : 'bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    {t(`conditionMode.${mode}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Help / Info */}
      <button
        onClick={onShowHelp}
        className="p-2 rounded hover:bg-slate-100 text-slate-500"
        title={t('toolbar.help')}
      >
        <HelpCircle size={18}/>
      </button>
    </div>
  );
};

export const ExportPanel = ({
  data,
  nodes,
  uniqueDiseases,
  legendPos,
  svgRef,
  onExportJSON,
  onExportText,
  onExportGeneTree,
  onExportGEDCOM,
  onExportFHIR,
  onExportImage
}) => {
  return (
    <div data-overlay="bottom" className="absolute bottom-4 left-4 z-10 flex flex-col gap-2">
      <div className="flex gap-2 bg-white p-2 rounded-lg shadow border border-slate-200">
        <button
          onClick={onExportJSON}
          className="p-2 hover:bg-slate-100 rounded text-blue-600 font-bold text-xs flex items-center gap-1"
        >
          <FileDown size={14}/> JSON
        </button>
        <button
          onClick={() => onExportText('BOADICEA')}
          className="p-2 hover:bg-slate-100 rounded text-slate-600 font-bold text-xs flex items-center gap-1"
        >
          <FileText size={14}/> BOADICEA
        </button>
        <button
          onClick={() => onExportText('CANRISK')}
          className="p-2 hover:bg-slate-100 rounded text-slate-600 font-bold text-xs flex items-center gap-1"
        >
          <FileText size={14}/> CANRISK
        </button>
        <button
          onClick={onExportGeneTree}
          className="p-2 hover:bg-slate-100 rounded text-emerald-600 font-bold text-xs flex items-center gap-1"
          title="Export for GeneTree"
        >
          <FileDown size={14}/> GENETREE
        </button>
        <button
          onClick={onExportGEDCOM}
          className="p-2 hover:bg-slate-100 rounded text-amber-600 font-bold text-xs flex items-center gap-1"
        >
          <FileDown size={14}/> GEDCOM
        </button>
        <button
          onClick={onExportFHIR}
          className="p-2 hover:bg-slate-100 rounded text-orange-600 font-bold text-xs flex items-center gap-1"
          title="Export HL7 FHIR Bundle"
        >
          <Flame size={14}/> FHIR
        </button>
      </div>
      <div className="flex gap-2 bg-white p-2 rounded-lg shadow border border-slate-200 w-fit">
        <button
          onClick={() => onExportImage('jpg')}
          className="p-2 hover:bg-slate-100 rounded text-purple-600 font-bold text-xs flex items-center gap-1"
        >
          <ImageIcon size={14}/> JPG
        </button>
        <button
          onClick={() => onExportImage('png')}
          className="p-2 hover:bg-slate-100 rounded text-green-600 font-bold text-xs flex items-center gap-1"
        >
          <ImageIcon size={14}/> PNG
        </button>
      </div>
    </div>
  );
};

export default ControlPanel;
