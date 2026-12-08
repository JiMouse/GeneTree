/**
 * PrescriptionFormsPage.jsx
 * Searchable table of genetics analysis prescription forms.
 * Reached from HomePage → "Bons de prescription".
 */

import React, { useState, useMemo } from 'react';
import { Search, ExternalLink, FileText, ArrowLeft, X } from 'lucide-react';
import { useLanguage } from './i18n/LanguageContext.jsx';
import FORMS from './data/prescriptionForms.js';

function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function makeHaystack(f) {
  return [
    f.title,
    f.center,
    f.specialty,
    f.disease,
    (f.genes || []).join(' '),
    (f.tags  || []).join(' '),
    f.notes,
  ].filter(Boolean).join(' ').toLowerCase();
}

const HAYSTACKS = new WeakMap();
function haystackOf(f) {
  let h = HAYSTACKS.get(f);
  if (!h) { h = makeHaystack(f); HAYSTACKS.set(f, h); }
  return h;
}

export default function PrescriptionFormsPage({ onBack }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const rows = useMemo(() => {
    if (tokens.length === 0) return FORMS;
    return FORMS.filter((f) => {
      const h = haystackOf(f);
      return tokens.every((tok) => h.includes(tok));
    });
  }, [tokens]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <button
            onClick={onBack}
            className="text-sm text-slate-500 hover:text-slate-800 transition flex items-center gap-1.5"
          >
            <ArrowLeft size={14} /> {t('forms.back') || 'Accueil'}
          </button>
          <h1 className="text-base font-semibold text-slate-800">
            {t('forms.title') || 'Bons de prescription génétique'}
          </h1>
          <div className="w-20" />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* ── Search bar ────────────────────────────────────────── */}
        <div className="relative mb-4">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('forms.searchPlaceholder') || 'Rechercher (ex. "Nancy exome")...'}
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500 mb-4">
          {rows.length} / {FORMS.length} {t('forms.results') || 'résultats'}
        </p>

        {/* ── Table ────────────────────────────────────────────── */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 font-semibold">{t('forms.col.title')   || 'Titre'}</th>
                  <th className="px-4 py-3 font-semibold">{t('forms.col.center')  || 'Centre'}</th>
                  <th className="px-4 py-3 font-semibold">{t('forms.col.disease') || 'Indication'}</th>
                  <th className="px-4 py-3 font-semibold">{t('forms.col.genes')   || 'Gènes / Panel'}</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">{t('forms.col.updated') || 'Mis à jour'}</th>
                  <th className="px-4 py-3 font-semibold w-24">{t('forms.col.action') || 'Accès'}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-400 text-sm">
                      {t('forms.empty') || 'Aucun résultat. Essayez "Nancy", "BRCA", "exome"…'}
                    </td>
                  </tr>
                )}
                {rows.map((f) => (
                  <tr key={f.id} className="border-t border-slate-100 hover:bg-slate-50/60 transition">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{f.title}</div>
                      {f.specialty && (
                        <div className="text-xs text-slate-500 mt-0.5">{f.specialty}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{f.center}</td>
                    <td className="px-4 py-3 text-slate-700">{f.disease || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(f.genes || []).slice(0, 6).map((g) => (
                          <span
                            key={g}
                            className="inline-block text-xs px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-100"
                          >
                            {g}
                          </span>
                        ))}
                        {(f.genes || []).length > 6 && (
                          <span className="text-xs text-slate-400">
                            +{(f.genes || []).length - 6}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                      {formatDate(f.updated)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        {(f.accesses || []).map((a, i) => (
                          <a
                            key={i}
                            href={a.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 hover:underline"
                          >
                            {a.type === 'pdf' || a.type === 'doc' ? <FileText size={13} /> : <ExternalLink size={13} />}
                            {a.type === 'pdf'  ? (t('forms.openPdf')  || 'PDF')
                           : a.type === 'doc'  ? (t('forms.openDoc')  || 'Word')
                           :                     (t('forms.openLink') || 'Ouvrir')}
                          </a>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs text-slate-400 mt-4">
          {t('forms.disclaimer') || 'Liens externes — vérifiez la version la plus récente directement auprès du centre prescripteur.'}
        </p>
      </div>
    </div>
  );
}
