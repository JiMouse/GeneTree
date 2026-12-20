/**
 * HpoPickerModal.jsx
 * The phenotype of a person: HPO signs (present or excluded) and Orphanet diseases, chosen in the
 * catalogue, ticked in a disease's list of signs, or read from a free text; exports. The same window
 * as GeneTree's js/phenotype-ui.js, on the same engine. Saved as one Undo step.
 */

import React, { useState, useMemo, useEffect } from 'react';
import {
  X, Search, Plus, Check, Ban, Pin, FileText, Download,
  Copy, Sparkles, ListChecks, Trash2,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import { PhenotypeEngine } from '../utils/phenotypeEngine.js';
import { withoutNoChildren } from '../utils/geneTreeFormat.js';

function buildTextSegments(text, spans) {
  if (!text) return [];
  if (!spans || !spans.length) return [{ text, span: null }];
  const sorted = [...spans].sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const segments = [];
  let cursor = 0;
  for (const sp of sorted) {
    if (sp.start < cursor) continue;
    if (sp.start > cursor) segments.push({ text: text.slice(cursor, sp.start), span: null });
    segments.push({ text: text.slice(sp.start, sp.end), span: sp });
    cursor = sp.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), span: null });
  return segments;
}

function downloadTextFile(content, filename, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const HpoPickerModal = ({
  individual,
  allIndividuals = [],
  catalogReady = false,
  failed = false,
  onSavePhenotype,
  onClose,
}) => {
  const { lang } = useLanguage();
  // the person's conditions that are not the record's (cancers...): they take a column each (hasFreeColumn)
  const manualOf = (record) => PhenotypeEngine.buildPinnedConditions(null, individual?.conditions || [], lang, record);
  const isFr = lang === 'fr';

  // Local draft so multiple clicks commit as a single Undo/Redo step
  const [draft, setDraft] = useState(() =>
    PhenotypeEngine.ensurePhenotype(individual?.phenotype, individual?.conditions)
  );
  const [activeTab, setActiveTab] = useState('catalog'); // 'catalog' | 'orpha' | 'freetext' | 'exports'

  // Tab 1: Search state
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('all'); // 'all' | 'hpo' | 'orpha'
  const [systemFilter, setSystemFilter] = useState('');

  // Tab 2: Active Orphanet checklist ID
  const [checklistOrphaId, setChecklistOrphaId] = useState('');

  // Tab 3: Free-text extraction state
  const [freeText, setFreeText] = useState(individual?.comment || '');
  const [extractedSelection, setExtractedSelection] = useState({}); // id -> 'present' | 'excluded' | 'off'

  // Tab 4: Export options & copy feedback
  const [includeExcludedInCopy, setIncludeExcludedInCopy] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Re-initialize draft once catalog finishes loading (so legacy plain-text conditions resolve to IDs)
  useEffect(() => {
    if (catalogReady) {
      const upgraded = PhenotypeEngine.ensurePhenotype(individual?.phenotype, individual?.conditions);
      setDraft(upgraded);
      if (!checklistOrphaId && upgraded.diseases.length > 0) {
        setChecklistOrphaId(upgraded.diseases[0].id);
      }
    }
  }, [catalogReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fast lookup maps on draft
  const hpoStatusMap = useMemo(() => {
    const m = new Map();
    draft.hpo.forEach((h) => m.set(h.id, h));
    return m;
  }, [draft.hpo]);

  const diseaseStatusMap = useMemo(() => {
    const m = new Map();
    draft.diseases.forEach((d) => m.set(d.id, d));
    return m;
  }, [draft.diseases]);

  // Family-wide already used HPO / Orphanet terms for 1-click reuse on relatives
  const familyTerms = useMemo(() => {
    if (!catalogReady) return [];
    const seen = new Map();
    allIndividuals.forEach((ind) => {
      if (!ind || ind.name === individual?.name) return;
      const p = PhenotypeEngine.ensurePhenotype(ind.phenotype, ind.conditions);
      p.diseases.forEach((d) => {
        if (!seen.has(d.id)) seen.set(d.id, { kind: 'orpha', id: d.id, label: isFr ? (d.label || d.labelEn) : (d.labelEn || d.label) });
      });
      p.hpo.forEach((h) => {
        if (!seen.has(h.id)) seen.set(h.id, { kind: 'hpo', id: h.id, label: isFr ? (h.label || h.labelEn) : (h.labelEn || h.label) });
      });
    });
    return [...seen.values()];
  }, [allIndividuals, individual?.name, catalogReady, isFr]);

  const systems = useMemo(
    () => (catalogReady ? PhenotypeEngine.getSystems(lang) : []),
    [catalogReady, lang]
  );

  // Tab 1: Search results
  const searchResults = useMemo(() => {
    if (!catalogReady) return [];
    return PhenotypeEngine.searchCatalog(query, {
      lang,
      kind: kindFilter,
      system: kindFilter === 'orpha' ? '' : systemFilter,
      limit: 90,
    });
  }, [catalogReady, query, lang, kindFilter, systemFilter]);

  // Tab 2: Diagnostic suggestions + Active Orphanet checklist
  const presentIds = useMemo(
    () => draft.hpo.filter((h) => h.status === 'present').map((h) => h.id),
    [draft.hpo]
  );
  const excludedIds = useMemo(
    () => draft.hpo.filter((h) => h.status === 'excluded').map((h) => h.id),
    [draft.hpo]
  );

  // a disease is recorded (confirmed or suspected): no other one is suggested. A ruled out one does not count
  const hasDisease = draft.diseases.some((d) => d.status !== 'excluded');
  const suggestedDiseases = useMemo(() => {
    if (!catalogReady || hasDisease || presentIds.length === 0) return [];
    return PhenotypeEngine.suggestDiseases(presentIds, excludedIds, { lang, limit: 8 });
  }, [catalogReady, hasDisease, presentIds, excludedIds, lang]);

  const activeChecklist = useMemo(() => {
    if (!catalogReady || !checklistOrphaId) return null;
    return PhenotypeEngine.getDiseaseChecklist(checklistOrphaId, lang);
  }, [catalogReady, checklistOrphaId, lang]);

  // Tab 3: Live extraction from free text
  const extraction = useMemo(() => {
    if (!catalogReady || !freeText.trim()) return { terms: [], diseases: [], spans: [] };
    return PhenotypeEngine.extractHpoFromText(freeText, { lang });
  }, [catalogReady, freeText, lang]);

  useEffect(() => {
    const nextSel = {};
    extraction.terms.forEach((t) => {
      // Relative mentions are unchecked by default to avoid polluting the proband by mistake
      nextSel[t.id] = t.isRelative || t.uncertain ? 'off' : t.status;   // a doubt: the clinician decides
    });
    extraction.diseases.forEach((d) => {
      nextSel[d.id] = 'suspected';
    });
    setExtractedSelection(nextSel);
  }, [extraction]);

  // ── Mutations on Draft ─────────────────────────────────────────────────

  const setHpoTermStatus = (termObj, nextStatus) => {
    const full = PhenotypeEngine.getTerm(termObj.id, lang) || termObj;
    setDraft((prev) => {
      const existing = prev.hpo.find((h) => h.id === full.id);
      let nextHpo;
      if (existing && existing.status === nextStatus) {
        nextHpo = prev.hpo.filter((h) => h.id !== full.id);
      } else if (existing) {
        nextHpo = prev.hpo.map((h) =>
          h.id === full.id ? { ...h, status: nextStatus, pin: nextStatus === 'excluded' ? false : h.pin } : h
        );
      } else {
        nextHpo = [
          ...prev.hpo,
          {
            id: full.id,
            label: full.labelFr || full.label,
            labelEn: full.labelEn || full.label,
            status: nextStatus,
            pin: nextStatus === 'present' && PhenotypeEngine.hasFreeColumn(prev, manualOf(prev)),   // a free column, else the comment
          },
        ];
      }
      return { ...prev, hpo: nextHpo };
    });
  };

  const toggleHpoPin = (hpoId) => {
    setDraft((prev) => ({
      ...prev,
      hpo: prev.hpo.map((h) => (h.id === hpoId ? { ...h, pin: !h.pin } : h)),
    }));
  };

  const openChecklist = (id) => { setChecklistOrphaId(id); setActiveTab('orpha'); };

  const setOrphaStatus = (disObj, nextStatus) => {
    const full = PhenotypeEngine.getTerm(disObj.id, lang) || disObj;
    setDraft((prev) => {
      const existing = prev.diseases.find((d) => d.id === full.id);
      let nextDis;
      if (existing && existing.status === nextStatus) {
        nextDis = prev.diseases.filter((d) => d.id !== full.id);
      } else if (existing) {
        nextDis = prev.diseases.map((d) =>
          d.id === full.id ? { ...d, status: nextStatus, pin: nextStatus !== 'excluded' } : d
        );
      } else {
        nextDis = [
          ...prev.diseases,
          {
            id: full.id,
            label: full.labelFr || full.label,
            labelEn: full.labelEn || full.label,
            status: nextStatus,
            pin: nextStatus !== 'excluded',
          },
        ];
      }
      return { ...prev, diseases: nextDis };
    });
    if (!checklistOrphaId) setChecklistOrphaId(full.id);
  };

  const updateDiseaseField = (orphaId, field, value) => {
    setDraft((prev) => ({
      ...prev,
      diseases: prev.diseases.map((d) => (d.id === orphaId ? { ...d, [field]: value } : d)),
    }));
  };

  const removeEntry = (kind, id) => {
    setDraft((prev) =>
      kind === 'orpha'
        ? { ...prev, diseases: prev.diseases.filter((d) => d.id !== id) }
        : { ...prev, hpo: prev.hpo.filter((h) => h.id !== id) }
    );
  };

  const applyExtractedTerms = () => {
    setDraft((prev) => {
      const hpoMap = new Map(prev.hpo.map((h) => [h.id, h]));
      const disMap = new Map(prev.diseases.map((d) => [d.id, d]));

      extraction.terms.forEach((t) => {
        const st = extractedSelection[t.id];
        if (!st || st === 'off') return;
        const full = PhenotypeEngine.getTerm(t.id, lang) || t;
        hpoMap.set(t.id, {
          ...(hpoMap.get(t.id) || {}),
          id: t.id,
          label: full.labelFr || full.label,
          labelEn: full.labelEn || full.label,
          status: st,
          pin: st === 'present' && (hpoMap.get(t.id)?.status === 'present'
            ? !!hpoMap.get(t.id).pin
            : PhenotypeEngine.hasFreeColumn({ diseases: prev.diseases, hpo: [...hpoMap.values()] }, manualOf(prev))),
        });
      });

      extraction.diseases.forEach((d) => {
        const st = extractedSelection[d.id];
        if (!st || st === 'off' || disMap.has(d.id)) return;
        disMap.set(d.id, {
          ...(disMap.get(d.id) || {}),
          id: d.id,
          label: d.labelFr || d.label,
          labelEn: d.labelEn || d.label,
          status: st,
          pin: st !== 'excluded',
        });
      });

      return {
        diseases: [...disMap.values()],
        hpo: [...hpoMap.values()],
      };
    });
    setActiveTab('exports');
  };

  // ── Clipboard & File Exports ───────────────────────────────────────────

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  // the family for the exports, with the phenotype being edited, without the "SansEnfant" marks
  const familyWith = (ind) => withoutNoChildren({ individuals: allIndividuals.map((x) => (x.name === ind.name ? ind : x)) }).individuals;

  const handleSave = () => {
    onSavePhenotype?.(individual.name, draft);
    onClose();
  };

  const personLabel = individual?.display_name || individual?.name || 'Patient';
  const presentHpoList = draft.hpo.filter((h) => h.status === 'present');
  const excludedHpoList = draft.hpo.filter((h) => h.status === 'excluded');

  return (
    <div className="fixed inset-0 bg-slate-900/55 z-[110] flex items-center justify-center p-3 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl flex flex-col overflow-hidden" style={{ height: '86vh' }}>

        {/* ── HEADER ─────────────────────────────────────────────────── */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="font-bold text-slate-800 text-base">
                {isFr ? 'Phénotypage clinique structuré' : 'Structured Clinical Phenotyping'} — <span className="text-blue-700">{personLabel}</span>
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-medium">
                {draft.diseases.length} Orphanet
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                {presentHpoList.length} HPO +
              </span>
              {excludedHpoList.length > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium">
                  {excludedHpoList.length} NOT
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-500">
            <X size={20} />
          </button>
        </div>

        {/* ── NAVIGATION TABS ────────────────────────────────────────── */}
        <div className="flex border-b border-slate-200 bg-white px-4 gap-1">
          {[
            { id: 'catalog', icon: Search, label: isFr ? '1. Catalogue HPO & Orphanet' : '1. HPO & Orphanet Catalog' },
            { id: 'orpha', icon: ListChecks, label: isFr ? '2. Checklist & Pistes Orphanet' : '2. Orphanet Checklist & Matches' },
            { id: 'freetext', icon: Sparkles, label: isFr ? '3. Extraction Texte Libre' : '3. Free-Text Extractor' },
            { id: 'exports', icon: FileText, label: isFr ? `4. Dossier & Exports (${draft.diseases.length + draft.hpo.length})` : `4. Summary & Exports (${draft.diseases.length + draft.hpo.length})` },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  active ? 'border-blue-600 text-blue-700 bg-blue-50/40' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ── BODY ───────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto bg-slate-50/40">
          {failed ? (
            <div className="p-12 text-center text-rose-700 text-sm">
              {isFr ? 'Le catalogue HPO / Orphanet n’a pas pu être chargé. Rechargez la page.' : 'The HPO / Orphanet catalogue could not be loaded. Reload the page.'}
            </div>
          ) : !catalogReady ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              {isFr ? 'Chargement du référentiel HPO & Orphanet en local...' : 'Loading local HPO & Orphanet catalog...'}
            </div>
          ) : (
            <>
              {/* ══════════ TAB 1: CATALOGUE HPO & ORPHANET ══════════ */}
              {activeTab === 'catalog' && (
                <div className="flex flex-col h-full">
                  <div className="p-3 bg-white border-b border-slate-200 space-y-2.5">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                        <input
                          autoFocus
                          type="text"
                          value={query}
                          onChange={(e) => setQuery(e.target.value)}
                          placeholder={
                            isFr
                              ? 'Rechercher un signe HPO (FR/EN), syndrome Orphanet, synonyme, HP:0001250, ORPHA:558, OMIM...'
                              : 'Search HPO term, Orphanet disease, synonym, HP:0001250, ORPHA:558, OMIM...'
                          }
                          className="w-full pl-9 pr-8 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                        />
                        {query && (
                          <button
                            onClick={() => setQuery('')}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                        {[
                          { id: 'all', label: isFr ? 'Tout' : 'All' },
                          { id: 'hpo', label: isFr ? 'Signes HPO' : 'HPO Terms' },
                          { id: 'orpha', label: isFr ? 'Maladies Orphanet' : 'Orphanet Diseases' },
                        ].map((k) => (
                          <button
                            key={k.id}
                            onClick={() => setKindFilter(k.id)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                              kindFilter === k.id ? 'bg-white shadow-sm text-blue-700' : 'text-slate-600 hover:text-slate-800'
                            }`}
                          >
                            {k.label}
                          </button>
                        ))}
                      </div>

                      {kindFilter !== 'orpha' && systems.length > 0 && (
                        <select
                          value={systemFilter}
                          onChange={(e) => setSystemFilter(e.target.value)}
                          className="p-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 max-w-xs"
                        >
                          <option value="">{isFr ? 'Tous les systèmes anatomiques' : 'All anatomical systems'}</option>
                          {systems.map((s) => (
                            <option key={s.code} value={s.code}>{s.label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-white">
                    {/* Quick family reuse bar when query is empty */}
                    {query.length < 2 && familyTerms.length > 0 && (
                      <div className="p-3 bg-indigo-50/50 border-b border-indigo-100">
                        <div className="text-[10px] font-bold uppercase text-indigo-500 mb-1.5">
                          {isFr ? 'Déjà présents chez les apparentés de la famille' : 'Already recorded in family relatives'}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {familyTerms.map((ft) => {
                            const active = ft.kind === 'orpha' ? diseaseStatusMap.has(ft.id) : hpoStatusMap.has(ft.id);
                            return (
                              <button
                                key={ft.id}
                                onClick={() =>
                                  ft.kind === 'orpha'
                                    ? setOrphaStatus(ft, 'confirmed')
                                    : setHpoTermStatus(ft, 'present')
                                }
                                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                                  active
                                    ? 'bg-blue-600 text-white border-blue-600'
                                    : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'
                                }`}
                              >
                                + {ft.label} <span className="opacity-60 font-mono text-[10px]">{ft.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {searchResults.length === 0 ? (
                      <p className="p-8 text-center text-sm text-slate-400">
                        {query.trim().length < 2
                          ? (isFr ? 'Tapez un signe, une abréviation (DI, RCIU, CIA…), une maladie ou un code, ou choisissez un système.' : 'Type a sign, an abbreviation, a disease or a code, or choose a system.')
                          : (isFr ? 'Aucun résultat. Essayez le terme anglais : tous les signes HPO ne sont pas traduits.' : 'No matching terms.')}
                      </p>
                    ) : (
                      searchResults.map((item) => {
                        if (item.kind === 'orpha') {
                          const cur = diseaseStatusMap.get(item.id);
                          return (
                            <div key={item.id} className="px-4 py-2.5 hover:bg-purple-50/30 flex items-center justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                                    {item.id}
                                  </span>
                                  <span className="text-sm font-medium text-slate-800">{item.label}</span>
                                  {item.untranslated && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold" title="Terme non traduit officiellement en français">
                                      EN
                                    </span>
                                  )}
                                  {item.omim?.length > 0 && (
                                    <span className="text-[10px] text-slate-400 font-mono">
                                      OMIM:{item.omim.slice(0, 2).join(',')}
                                    </span>
                                  )}
                                </div>
                                {(item.matchedSynonym || (isFr && item.labelFr && item.labelEn)) && (
                                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                    {item.matchedSynonym ? `≈ ${item.matchedSynonym}` : item.labelEn}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                {item.hpoCount > 0 && (
                                  <button
                                    onClick={() => openChecklist(item.id)}
                                    className="px-2 py-1 rounded text-xs bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100"
                                    title={isFr ? 'Ouvrir la checklist des signes HPO de cette maladie' : 'Open HPO checklist for this disease'}
                                  >
                                    {isFr ? 'Signes' : 'Signs'} ({item.hpoCount}) →
                                  </button>
                                )}
                                <button
                                  onClick={() => setOrphaStatus(item, 'suspected')}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    cur?.status === 'suspected'
                                      ? 'bg-amber-500 text-white border-amber-500'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50'
                                  }`}
                                >
                                  {isFr ? '? Suspecté' : '? Suspected'}
                                </button>
                                <button
                                  onClick={() => setOrphaStatus(item, 'confirmed')}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    cur?.status === 'confirmed'
                                      ? 'bg-purple-600 text-white border-purple-600'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-purple-50'
                                  }`}
                                >
                                  {isFr ? '✓ Confirmé' : '✓ Confirmed'}
                                </button>
                                <button
                                  onClick={() => setOrphaStatus(item, 'excluded')}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    cur?.status === 'excluded'
                                      ? 'bg-rose-600 text-white border-rose-600'
                                      : 'bg-white text-slate-500 border-slate-200 hover:bg-rose-50'
                                  }`}
                                >
                                  {isFr ? '✕ Exclu' : '✕ Excluded'}
                                </button>
                              </div>
                            </div>
                          );
                        }

                        const curHpo = hpoStatusMap.get(item.id);
                        return (
                          <div key={item.id} className="px-4 py-2 hover:bg-slate-50 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  {item.id}
                                </span>
                                <span className="text-sm text-slate-800">{item.label}</span>
                                {item.untranslated && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold" title="Terme HPO non encore traduit en français (libellé anglais officiel)">
                                    EN
                                  </span>
                                )}
                                {item.systems?.[0] && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600">
                                    {item.systems[0]}
                                  </span>
                                )}
                              </div>
                              {(item.matchedSynonym || (isFr && !item.untranslated && item.labelEn)) && (
                                <div className="text-[11px] text-slate-400 truncate">
                                  {item.matchedSynonym ? `≈ ${item.matchedSynonym}` : item.labelEn}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <button
                                onClick={() => setHpoTermStatus(item, 'present')}
                                className={`px-2.5 py-1 rounded text-xs font-medium border flex items-center gap-1 ${
                                  curHpo?.status === 'present'
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                                }`}
                              >
                                <Check size={12} /> {isFr ? 'Présent' : 'Present'}
                              </button>
                              <button
                                onClick={() => setHpoTermStatus(item, 'excluded')}
                                className={`px-2.5 py-1 rounded text-xs font-medium border flex items-center gap-1 ${
                                  curHpo?.status === 'excluded'
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                                }`}
                              >
                                <Ban size={12} /> {isFr ? 'Exclu (NOT)' : 'Excluded'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* ══════════ TAB 2: CHECKLIST & PISTES ORPHANET ══════════ */}
              {activeTab === 'orpha' && (
                <div className="p-4 space-y-5">
                  {/* Pistes diagnostiques suggérées par similarité HPO */}
                  {!hasDisease && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <div className="flex justify-between items-center mb-2">
                      <h4 className="text-xs font-bold uppercase text-slate-500">
                        {isFr
                          ? 'Pistes Orphanet suggérées selon les HPO présents / exclus'
                          : 'Suggested Orphanet matches from present / excluded HPOs'}
                      </h4>
                      <span className="text-[11px] text-slate-400">
                        {presentIds.length} HPO + / {excludedIds.length} NOT
                      </span>
                    </div>

                    {presentIds.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        {isFr
                          ? 'Ajoutez au moins un signe HPO présent (via le catalogue ou un texte libre) pour calculer les pistes Orphanet les plus proches.'
                          : 'Add at least one present HPO sign to compute matching Orphanet disorders.'}
                      </p>
                    ) : suggestedDiseases.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        {isFr ? 'Aucune piste Orphanet annotée trouvée.' : 'No annotated Orphanet match found.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        <p className="text-[11px] text-slate-500 pb-1">
                          {isFr ? 'Classement par ressemblance des signes : une aide à la réflexion, pas un diagnostic.' : 'Ranked by similarity of the signs: a prompt, not a diagnosis.'}
                        </p>
                        {suggestedDiseases.map((sd) => {
                          const cur = diseaseStatusMap.get(sd.id);
                          return (
                            <div key={sd.id} className="py-2 flex items-center justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                                    {sd.id}
                                  </span>
                                  <span className="text-sm font-medium text-slate-800">{sd.label}</span>
                                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                    {sd.matchedHpoIds.length}/{presentIds.length} HPO (score {sd.score})
                                  </span>
                                </div>
                                {sd.contradicted?.length > 0 && (
                                  <div className="text-[11px] text-rose-600 mt-0.5">
                                    {isFr ? 'Discordant : ' : 'Against: '}
                                    {sd.contradicted.join(', ')}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => setChecklistOrphaId(sd.id)}
                                  className={`px-2.5 py-1 rounded text-xs border ${
                                    checklistOrphaId === sd.id
                                      ? 'bg-slate-800 text-white border-slate-800'
                                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                                  }`}
                                >
                                  {isFr ? 'Voir checklist' : 'View checklist'}
                                </button>
                                <button
                                  onClick={() => setOrphaStatus(sd, cur?.status || 'suspected')}
                                  className={`px-2.5 py-1 rounded text-xs border ${
                                    cur
                                      ? 'bg-purple-600 text-white border-purple-600'
                                      : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'
                                  }`}
                                >
                                  {cur ? (isFr ? 'Retenu ✓' : 'Selected ✓') : (isFr ? '+ Suspecter' : '+ Suspect')}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  )}

                  {/* Checklist des signes HPO d'une maladie Orphanet */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase text-slate-500">
                        {isFr ? 'Checklist des signes HPO attendus (Orphadata)' : 'Expected HPO Signs Checklist (Orphadata)'}
                      </h4>
                      {draft.diseases.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {draft.diseases.map((d) => (
                            <button
                              key={d.id}
                              onClick={() => setChecklistOrphaId(d.id)}
                              className={`text-xs px-2.5 py-1 rounded-full border ${
                                checklistOrphaId === d.id
                                  ? 'bg-purple-600 text-white border-purple-600'
                                  : 'bg-purple-50 text-purple-800 border-purple-200'
                              }`}
                            >
                              {isFr ? (d.label || d.labelEn) : (d.labelEn || d.label)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {!activeChecklist ? (
                      <p className="text-xs text-slate-400 italic">
                        {isFr
                          ? 'Sélectionnez une maladie Orphanet dans le Catalogue (onglet 1) ou parmi les pistes ci-dessus pour dérouler tous ses signes cliniques à cocher.'
                          : 'Select an Orphanet disease in Tab 1 or from the matches above to display its clinical HPO checklist.'}
                      </p>
                    ) : activeChecklist.groups.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        {isFr
                          ? `Orphanet ne fournit pas encore de liste de signes HPO pour ${activeChecklist.label} (${activeChecklist.id}).`
                          : `No HPO annotations available in Orphadata for ${activeChecklist.label} (${activeChecklist.id}).`}
                      </p>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-2.5 bg-purple-50/60 rounded-lg border border-purple-100 flex items-center justify-between">
                          <div>
                            <span className="text-xs font-mono font-bold text-purple-800 mr-2">{activeChecklist.id}</span>
                            <span className="text-sm font-bold text-slate-800">{activeChecklist.label}</span>
                            <span className="text-xs text-slate-500 ml-2">({activeChecklist.totalTerms} HPO)</span>
                          </div>
                          {!diseaseStatusMap.has(activeChecklist.id) && (
                            <button
                              onClick={() => setOrphaStatus(activeChecklist, 'suspected')}
                              className="px-2.5 py-1 bg-purple-600 text-white text-xs rounded-lg hover:bg-purple-700"
                            >
                              {isFr ? '+ Ajouter en hypothèse' : '+ Add as suspected'}
                            </button>
                          )}
                        </div>

                        {activeChecklist.groups.map((grp) => (
                          <div key={grp.freqCode} className="border border-slate-100 rounded-lg overflow-hidden">
                            <div className="px-3 py-1.5 bg-slate-100 text-xs font-bold text-slate-700">
                              {grp.freqLabel} ({grp.terms.length})
                            </div>
                            <div className="divide-y divide-slate-100">
                              {grp.terms.map((term) => {
                                const st = hpoStatusMap.get(term.id)?.status;
                                return (
                                  <div key={term.id} className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50">
                                    <div className="text-xs text-slate-800">
                                      <span className="font-mono text-[10px] text-slate-400 mr-2">{term.id}</span>
                                      {term.label}
                                      {term.untranslated && (
                                        <span className="ml-1.5 text-[9px] px-1 rounded bg-amber-100 text-amber-800 font-semibold">EN</span>
                                      )}
                                    </div>
                                    <div className="flex gap-1 flex-shrink-0">
                                      <button
                                        onClick={() => setHpoTermStatus(term, 'present')}
                                        className={`px-2 py-0.5 rounded text-[11px] border ${
                                          st === 'present'
                                            ? 'bg-emerald-600 text-white border-emerald-600'
                                            : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                                        }`}
                                      >
                                        ✓ {isFr ? 'Présent' : 'Present'}
                                      </button>
                                      <button
                                        onClick={() => setHpoTermStatus(term, 'excluded')}
                                        className={`px-2 py-0.5 rounded text-[11px] border ${
                                          st === 'excluded'
                                            ? 'bg-rose-600 text-white border-rose-600'
                                            : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                                        }`}
                                      >
                                        ✕ {isFr ? 'Exclu' : 'Excluded'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ══════════ TAB 3: EXTRACTION TEXTE LIBRE ══════════ */}
              {activeTab === 'freetext' && (
                <div className="p-4 space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm">
                    <label className="block text-xs font-bold uppercase text-slate-500">
                      {isFr
                        ? 'Observation clinique ou courrier (analyse 100 % locale sans serveur)'
                        : 'Clinical note or referral letter (100% local serverless extraction)'}
                    </label>
                    <textarea
                      rows={4}
                      value={freeText}
                      onChange={(e) => setFreeText(e.target.value)}
                      placeholder={
                        isFr
                          ? 'Ex : Enfant adressé pour retard psychomoteur, hypotonie axiale et microcéphalie (PC < -2 DS). Pas de crise d’épilepsie ni malformation cardiaque...'
                          : 'E.g., Child referred for global developmental delay, microcephaly and arachnodactyly, without seizures or cardiac defect...'
                      }
                      className="w-full p-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
                    />

                    {/* Highlighted text preview */}
                    {freeText.trim() && (
                      <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-sm leading-relaxed">
                        <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                          {isFr ? 'Aperçu annoté (vert = présent, rouge barré = exclu, orange = à vérifier ou apparenté)' : 'Annotated preview (green = present, red = excluded, amber = to check or a relative)'}
                        </div>
                        <div>
                          {buildTextSegments(freeText, extraction.spans).map((seg, idx) => {
                            if (!seg.span) return <span key={idx}>{seg.text}</span>;
                            const isExcl = seg.span.status === 'excluded';
                            const toCheck = seg.span.isRelative || seg.span.uncertain;
                            return (
                              <span
                                key={idx}
                                title={seg.span.id}
                                className={`px-1 py-0.5 rounded font-medium ${
                                  toCheck
                                    ? 'bg-amber-100 text-amber-900 border-b-2 border-dotted border-amber-500'
                                    : isExcl
                                    ? 'bg-rose-100 text-rose-900 line-through border-b-2 border-rose-400'
                                    : 'bg-emerald-100 text-emerald-900 border-b-2 border-emerald-500'
                                }`}
                              >
                                {seg.text}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Interactive validation table before import */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex justify-between items-center">
                      <h4 className="text-xs font-bold uppercase text-slate-500">
                        {isFr
                          ? `Signes HPO détectés (${extraction.terms.length})`
                          : `Detected HPO terms (${extraction.terms.length})`}
                      </h4>
                      {(extraction.terms.length > 0 || extraction.diseases.length > 0) && (
                        <button
                          onClick={applyExtractedTerms}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700"
                        >
                          {isFr ? 'Ajouter la sélection au patient' : 'Import selected terms'}
                        </button>
                      )}
                    </div>

                    {extraction.terms.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">
                        {isFr
                          ? 'Saisissez ou collez une phrase clinique ci-dessus pour extraire automatiquement les signes HPO présents et exclus.'
                          : 'Type or paste clinical text above to extract present and excluded HPO terms.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {extraction.terms.map((t) => {
                          const sel = extractedSelection[t.id] || 'off';
                          return (
                            <div key={t.id} className="py-2 flex items-center justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {t.id}
                                  </span>
                                  <span className="text-sm font-medium text-slate-800">{t.label}</span>
                                  <span className="text-[11px] text-slate-400 italic">« {t.evidence} »</span>
                                  {t.isRelative && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                      {isFr ? 'Apparenté' : 'Relative'}
                                    </span>
                                  )}
                                  {t.uncertain && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                      {t.conflict ? (isFr ? 'Présent et absent dans le texte' : 'Both present and absent in the text') : (isFr ? 'À vérifier' : 'To check')}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => setExtractedSelection((s) => ({ ...s, [t.id]: 'present' }))}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    sel === 'present' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600'
                                  }`}
                                >
                                  {isFr ? 'Présent' : 'Present'}
                                </button>
                                <button
                                  onClick={() => setExtractedSelection((s) => ({ ...s, [t.id]: 'excluded' }))}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    sel === 'excluded' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600'
                                  }`}
                                >
                                  {isFr ? 'Exclu (NOT)' : 'Excluded'}
                                </button>
                                <button
                                  onClick={() => setExtractedSelection((s) => ({ ...s, [t.id]: 'off' }))}
                                  className={`px-2 py-1 rounded text-xs border ${
                                    sel === 'off' ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-slate-400'
                                  }`}
                                >
                                  {isFr ? 'Ignorer' : 'Ignore'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ══════════ TAB 4: DOSSIER & EXPORTS ══════════ */}
              {activeTab === 'exports' && (
                <div className="p-4 space-y-4">
                  {/* Export toolbar */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h4 className="text-xs font-bold uppercase text-slate-500">
                        {isFr ? 'Exports cliniques & bio-informatiques (sans serveur)' : 'Clinical & Bioinformatics Exports'}
                      </h4>
                      <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeExcludedInCopy}
                          onChange={(e) => setIncludeExcludedInCopy(e.target.checked)}
                          className="rounded"
                        />
                        {isFr ? 'Inclure les signes exclus (NOT HP:...)' : 'Include excluded terms (NOT HP:...)'}
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() =>
                          copyText(
                            'codes',
                            PhenotypeEngine.formatPrescriptionHpo(draft, { includeExcluded: includeExcludedInCopy })
                          )
                        }
                        className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium hover:bg-blue-100 flex items-center gap-1.5"
                      >
                        <Copy size={13} />
                        {copiedKey === 'codes'
                          ? (isFr ? 'Codes copiés !' : 'Copied!')
                          : (isFr ? 'Copier codes HPO (SeqOIA / Auragen)' : 'Copy HPO IDs')}
                      </button>

                      <button
                        onClick={() =>
                          copyText(
                            'summary',
                            PhenotypeEngine.formatClinicalSummary({ ...individual, phenotype: draft }, lang)
                          )
                        }
                        className="px-3 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-200 flex items-center gap-1.5"
                      >
                        <Copy size={13} />
                        {copiedKey === 'summary'
                          ? (isFr ? 'Résumé copié !' : 'Copied!')
                          : (isFr ? 'Copier résumé (Courrier / DPI)' : 'Copy clinical summary')}
                      </button>

                      <button
                        onClick={() => {
                          const pkt = PhenotypeEngine.buildPhenopacket({ ...individual, phenotype: draft });
                          downloadTextFile(JSON.stringify(pkt, null, 2), `phenopacket_${personLabel.replace(/\s+/g, '_')}.json`);
                        }}
                        className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 flex items-center gap-1.5"
                      >
                        <Download size={13} />
                        Phenopacket v2 (Individu .json)
                      </button>

                      {allIndividuals.length > 1 && (
                        <button
                          onClick={() => {
                            const updatedInd = { ...individual, phenotype: draft };
                            const fam = familyWith(updatedInd);
                            const pkt = PhenotypeEngine.buildPhenopacket(fam.find((x) => x.proband) || fam[0], fam);
                            downloadTextFile(JSON.stringify(pkt, null, 2), `phenopacket_family_${personLabel.replace(/\s+/g, '_')}.json`);
                          }}
                          className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 flex items-center gap-1.5"
                        >
                          <Download size={13} />
                          Phenopacket v2 (Famille .json)
                        </button>
                      )}

                      <button
                        onClick={() => {
                          const updatedInd = { ...individual, phenotype: draft };
                          const fam = familyWith(updatedInd);
                          const tsv = PhenotypeEngine.exportFamilyTsv(fam, lang);
                          downloadTextFile(tsv, `phenotypes_${personLabel.replace(/\s+/g, '_')}.tsv`, 'text/tab-separated-values');
                        }}
                        className="px-3 py-1.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-200 flex items-center gap-1.5"
                      >
                        <Download size={13} />
                        Export TSV
                      </button>
                    </div>
                  </div>

                  {/* Editable structured dossier */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
                    <p className="text-xs text-slate-500">
                      <Pin size={12} className="inline mr-1 text-blue-600" />
                      {isFr
                        ? 'Astuce lisibilité : épinglez uniquement la maladie principale ou 1 à 2 signes majeurs pour les afficher sur le dessin de l’arbre ; tous les autres signes restent enregistrés dans le dossier phénotypique.'
                        : 'Readability tip: pin only the primary disorder or 1-2 major HPO signs to display on the pedigree symbol; all other signs remain stored in the structured record.'}
                    </p>

                    {/* Orphanet Diseases */}
                    <div>
                      <h5 className="text-xs font-bold uppercase text-purple-700 mb-2">
                        {isFr ? `Maladies Orphanet (${draft.diseases.length})` : `Orphanet Disorders (${draft.diseases.length})`}
                      </h5>
                      {draft.diseases.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">{isFr ? 'Aucune maladie renseignée.' : 'No disorder recorded.'}</p>
                      ) : (
                        <div className="space-y-1.5">
                          {draft.diseases.map((d) => (
                            <div key={d.id} className="p-2 bg-purple-50/40 border border-purple-100 rounded-lg flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <span className="text-[10px] font-mono font-bold text-purple-800 mr-2">{d.id}</span>
                                <span className="text-sm font-medium text-slate-800">
                                  {isFr ? (d.label || d.labelEn) : (d.labelEn || d.label)}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={d.status}
                                  onChange={(e) => updateDiseaseField(d.id, 'status', e.target.value)}
                                  className="p-1 border rounded text-xs bg-white"
                                >
                                  <option value="confirmed">{isFr ? 'Confirmé' : 'Confirmed'}</option>
                                  <option value="suspected">{isFr ? 'Suspecté (?)' : 'Suspected (?)'}</option>
                                  <option value="excluded">{isFr ? 'Exclu' : 'Excluded'}</option>
                                </select>
                                <input
                                  type="number"
                                  min="0"
                                  placeholder={isFr ? 'Âge' : 'Age'}
                                  value={d.age ?? ''}
                                  onChange={(e) => updateDiseaseField(d.id, 'age', e.target.value ? Number(e.target.value) : undefined)}
                                  className="w-16 p-1 border rounded text-xs"
                                />
                                {d.status !== 'excluded' && (
                                  <button
                                    onClick={() => updateDiseaseField(d.id, 'pin', d.pin === false)}
                                    className={`p-1.5 rounded border ${
                                      d.pin !== false ? 'bg-blue-100 text-blue-700 border-blue-300' : 'bg-white text-slate-400'
                                    }`}
                                    title={isFr ? 'Afficher sur le dessin de l’arbre' : 'Show on pedigree drawing'}
                                  >
                                    <Pin size={13} />
                                  </button>
                                )}
                                <button onClick={() => removeEntry('orpha', d.id)} className="p-1 text-slate-400 hover:text-rose-600">
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Present HPO */}
                    <div>
                      <h5 className="text-xs font-bold uppercase text-emerald-700 mb-2">
                        {isFr ? `Signes HPO présents (${presentHpoList.length})` : `Present HPO Features (${presentHpoList.length})`}
                      </h5>
                      {presentHpoList.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">{isFr ? 'Aucun signe HPO présent.' : 'No present HPO sign.'}</p>
                      ) : (
                        <div className="space-y-1">
                          {presentHpoList.map((h) => (
                            <div key={h.id} className="px-2.5 py-1.5 bg-emerald-50/40 border border-emerald-100 rounded-lg flex items-center justify-between gap-2">
                              <div className="text-xs text-slate-800">
                                <span className="font-mono text-[10px] text-emerald-800 mr-2">{h.id}</span>
                                {isFr ? (h.label || h.labelEn) : (h.labelEn || h.label)}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => toggleHpoPin(h.id)}
                                  className={`p-1 rounded border ${
                                    h.pin ? 'bg-blue-100 text-blue-700 border-blue-300' : 'bg-white text-slate-400 border-slate-200'
                                  }`}
                                  title={isFr ? 'Épingler sur l’arbre' : 'Pin on pedigree drawing'}
                                >
                                  <Pin size={12} />
                                </button>
                                <button
                                  onClick={() => setHpoTermStatus(h, 'excluded')}
                                  className="px-2 py-0.5 text-[11px] bg-white border border-slate-200 rounded text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                                >
                                  → NOT
                                </button>
                                <button onClick={() => removeEntry('hpo', h.id)} className="p-1 text-slate-400 hover:text-rose-600">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Excluded HPO */}
                    {excludedHpoList.length > 0 && (
                      <div>
                        <h5 className="text-xs font-bold uppercase text-rose-700 mb-2">
                          {isFr ? `Signes HPO exclus / NOT (${excludedHpoList.length})` : `Excluded HPO Features (${excludedHpoList.length})`}
                        </h5>
                        <div className="space-y-1">
                          {excludedHpoList.map((h) => (
                            <div key={h.id} className="px-2.5 py-1.5 bg-rose-50/40 border border-rose-100 rounded-lg flex items-center justify-between gap-2">
                              <div className="text-xs text-slate-600 line-through">
                                <span className="font-mono text-[10px] text-rose-700 mr-2 no-underline">NOT {h.id}</span>
                                {isFr ? (h.label || h.labelEn) : (h.labelEn || h.label)}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => setHpoTermStatus(h, 'present')}
                                  className="px-2 py-0.5 text-[11px] bg-white border border-slate-200 rounded text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                                >
                                  → +
                                </button>
                                <button onClick={() => removeEntry('hpo', h.id)} className="p-1 text-slate-400 hover:text-rose-600">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── FOOTER ─────────────────────────────────────────────────── */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex justify-between items-center">
          <div className="text-xs text-slate-500">
            HPO {catalogReady ? PhenotypeEngine.getCatalog().version : ''} · Orphadata (CC BY 4.0)
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {isFr ? 'Annuler' : 'Cancel'}
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 flex items-center gap-1.5"
            >
              <Plus size={14} />
              {isFr ? 'Appliquer au patient' : 'Apply to individual'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default HpoPickerModal;
