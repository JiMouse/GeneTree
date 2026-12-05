/**
 * HelpModal.jsx
 * Info/help page explaining what GenoTree is, its main features,
 * and detailed descriptions of each feature.
 */

import React, { useState } from 'react';
import {
  X, ChevronDown, ChevronRight,
  PenTool, User, Eye, FileUp, FileDown, FileText,
  ShieldCheck, Library, Building2, Globe, Brain
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const FeatureDetail = ({ icon: Icon, title, items, iconColor = 'text-blue-600' }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors text-left"
      >
        <Icon size={18} className={iconColor} />
        <span className="font-semibold text-sm text-slate-700 flex-1">{title}</span>
        {open ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
      </button>
      {open && (
        <div className="px-4 pb-3 border-t border-slate-100">
          <ul className="mt-2 space-y-1.5">
            {items.map((item, i) => (
              <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                <span className="text-slate-300 mt-1 shrink-0">&#8226;</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export const HelpModal = ({ onClose }) => {
  const { t } = useLanguage();

  const features = [
    {
      icon: PenTool,
      titleKey: 'help.feature.editor',
      itemsKey: 'help.feature.editor.items',
      iconColor: 'text-blue-600',
    },
    {
      icon: User,
      titleKey: 'help.feature.dataPanel',
      itemsKey: 'help.feature.dataPanel.items',
      iconColor: 'text-emerald-600',
    },
    {
      icon: Eye,
      titleKey: 'help.feature.visualization',
      itemsKey: 'help.feature.visualization.items',
      iconColor: 'text-purple-600',
    },
    {
      icon: FileUp,
      titleKey: 'help.feature.import',
      itemsKey: 'help.feature.import.items',
      iconColor: 'text-amber-600',
    },
    {
      icon: FileDown,
      titleKey: 'help.feature.export',
      itemsKey: 'help.feature.export.items',
      iconColor: 'text-orange-600',
    },
    {
      icon: FileText,
      titleKey: 'help.feature.clinicalNotes',
      itemsKey: 'help.feature.clinicalNotes.items',
      iconColor: 'text-teal-600',
    },
    {
      icon: ShieldCheck,
      titleKey: 'help.feature.validation',
      itemsKey: 'help.feature.validation.items',
      iconColor: 'text-red-500',
    },
    {
      icon: Library,
      titleKey: 'help.feature.library',
      itemsKey: 'help.feature.library.items',
      iconColor: 'text-indigo-600',
    },
    {
      icon: Building2,
      titleKey: 'help.feature.centre',
      itemsKey: 'help.feature.centre.items',
      iconColor: 'text-slate-600',
    },
    {
      icon: Globe,
      titleKey: 'help.feature.i18n',
      itemsKey: 'help.feature.i18n.items',
      iconColor: 'text-cyan-600',
    },
    {
      icon: Brain,
      titleKey: 'help.feature.neurodev',
      itemsKey: 'help.feature.neurodev.items',
      iconColor: 'text-pink-600',
    },
  ];

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="p-4 bg-slate-50 border-b flex justify-between items-center gap-4 shrink-0">
          <h3 className="font-bold text-slate-700">{t('help.title')}</h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-200 rounded text-slate-500"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6">

          {/* What is GenoTree */}
          <section>
            <h4 className="text-sm font-bold uppercase text-slate-400 mb-2">{t('help.whatIs')}</h4>
            <p className="text-sm text-slate-600 leading-relaxed">{t('help.whatIsBody')}</p>
          </section>

          {/* Main Features */}
          <section>
            <h4 className="text-sm font-bold uppercase text-slate-400 mb-2">{t('help.mainFeatures')}</h4>
            <div className="grid grid-cols-2 gap-2">
              {features.map(({ icon: Icon, titleKey, iconColor }) => (
                <div key={titleKey} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50">
                  <Icon size={16} className={iconColor} />
                  <span className="text-sm text-slate-700">{t(titleKey)}</span>
                </div>
              ))}
            </div>
          </section>

          {/* More in Details */}
          <section>
            <h4 className="text-sm font-bold uppercase text-slate-400 mb-3">{t('help.moreDetails')}</h4>
            <div className="space-y-2">
              {features.map(({ icon, titleKey, itemsKey, iconColor }) => (
                <FeatureDetail
                  key={titleKey}
                  icon={icon}
                  title={t(titleKey)}
                  items={t(itemsKey)}
                  iconColor={iconColor}
                />
              ))}
            </div>
          </section>

          {/* Keyboard shortcuts */}
          <section>
            <h4 className="text-sm font-bold uppercase text-slate-400 mb-2">{t('help.shortcuts')}</h4>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-slate-600">
              {(t('help.shortcutList')).map(([keys, desc], i) => (
                <div key={i} className="flex items-center gap-2">
                  <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-xs font-mono text-slate-500">{keys}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default HelpModal;
