/**
 * CanRiskModal.jsx
 * Structured form for CanRisk risk-model parameters in oncological mode.
 * Saves to individual.canrisk (object). Auto-suggests parity and first-birth-age from pedigree.
 */

import React, { useState, useMemo } from 'react';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

// ── Small reusable sub-components ────────────────────────────────────────────

const FieldRow = ({ label, children }) => (
  <div>
    <label className="text-sm text-slate-500 block mb-1">{label}</label>
    {children}
  </div>
);

const YesNoRow = ({ label, value, onChange }) => (
  <div>
    <p className="text-sm text-slate-600 mb-1">{label}</p>
    <div className="flex gap-3">
      {[true, false].map((opt) => (
        <label key={String(opt)} className="flex items-center gap-1.5 cursor-pointer text-sm">
          <input
            type="radio"
            checked={value === opt}
            onChange={() => onChange(opt)}
            className="text-blue-600"
          />
          {opt ? 'Oui' : 'Non'}
        </label>
      ))}
      {value !== null && value !== undefined && (
        <button onClick={() => onChange(null)} className="text-[10px] text-slate-400 hover:text-slate-600 ml-1">✕</button>
      )}
    </div>
  </div>
);

const CheckField = ({ label, checked, onChange }) => (
  <label className="flex items-center gap-2 cursor-pointer p-1.5 hover:bg-slate-50 rounded">
    <input
      type="checkbox"
      checked={checked ?? false}
      onChange={(e) => onChange(e.target.checked)}
      className="rounded text-blue-600"
    />
    <span className="text-sm">{label}</span>
  </label>
);

const SectionToggle = ({ label, open, onToggle }) => (
  <button
    onClick={onToggle}
    className="flex items-center justify-between w-full text-xs font-bold uppercase text-slate-400 tracking-wide hover:text-slate-600"
  >
    {label}
    {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
  </button>
);

// ── Alcohol data ─────────────────────────────────────────────────────────────

const DRINK_TYPES = [
  { key: 'wine',        grams: 15.4, abv: '11.0%', vol: '175 ml' },
  { key: 'beer_pint',   grams: 18.4, abv: '4.0%',  vol: '568 ml' },
  { key: 'beer_bottle', grams: 13.2, abv: '5.0%',  vol: '330 ml' },
  { key: 'alcopops',    grams: 8.8,  abv: '4.0%',  vol: '275 ml' },
  { key: 'spirits',     grams: 8.0,  abv: '40.0%', vol: '25 ml'  },
];

const FREQ_OPTIONS = [
  { value: '<1/week',   factor: 0.5 / 7 },
  { value: '1-2/week',  factor: 1.5 / 7 },
  { value: '3-4/week',  factor: 3.5 / 7 },
  { value: '5-6/week',  factor: 5.5 / 7 },
  { value: 'daily',     factor: 1.0 },
];

const calcAlcoholTotal = (drinks) =>
  DRINK_TYPES.reduce((sum, dt) => {
    const d = drinks?.[dt.key];
    if (!d?.qty) return sum;
    const f = FREQ_OPTIONS.find((o) => o.value === d.freq)?.factor ?? 1;
    return sum + dt.grams * d.qty * f;
  }, 0);

// ── TriStateRow (Oui / Non / Inconnu) ────────────────────────────────────────

const TriStateRow = ({ label, value, onChange }) => (
  <div>
    <p className="text-sm text-slate-600 mb-1">{label}</p>
    <div className="flex gap-3 flex-wrap">
      {([true, false, 'unknown']).map((opt) => (
        <label key={String(opt)} className="flex items-center gap-1.5 cursor-pointer text-sm">
          <input
            type="radio"
            checked={value === opt}
            onChange={() => onChange(opt)}
            className="text-blue-600"
          />
          {opt === true ? 'Oui' : opt === false ? 'Non' : 'Inconnu'}
        </label>
      ))}
      {value !== null && value !== undefined && (
        <button onClick={() => onChange(null)} className="text-[10px] text-slate-400 hover:text-slate-600">✕</button>
      )}
    </div>
  </div>
);

// ── AlcoholDetailModal ────────────────────────────────────────────────────────

const AlcoholDetailModal = ({ initialDrinks, onSave, onClose, t }) => {
  const [drinks, setDrinks] = useState(() => {
    const base = {};
    DRINK_TYPES.forEach((dt) => {
      base[dt.key] = initialDrinks?.[dt.key] ?? { freq: 'daily', qty: null };
    });
    return base;
  });
  const [showInfo, setShowInfo] = useState(false);

  const setDrink = (key, field, value) =>
    setDrinks((d) => ({ ...d, [key]: { ...d[key], [field]: value } }));

  const total = calcAlcoholTotal(drinks);

  const drinkLabel = (key) => t(`canrisk.alcohol.${key}`);
  const freqLabel  = (val) => t(`canrisk.alcohol.freq.${val.replace('/', '_').replace('<', 'lt')}`);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col">

        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-slate-200">
          <h3 className="font-bold">{t('canrisk.alcohol.detailTitle')}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-xs text-slate-500">{t('canrisk.alcohol.detailSubtitle')}</p>

          {/* Drinks table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] text-slate-400 uppercase border-b border-slate-100">
                  <th className="text-left py-2 pr-2">{t('canrisk.alcohol.colType')}</th>
                  <th className="text-left py-2 pr-2">{t('canrisk.alcohol.colFreq')}</th>
                  <th className="text-left py-2">{t('canrisk.alcohol.colQty')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {DRINK_TYPES.map((dt) => (
                  <tr key={dt.key}>
                    <td className="py-2 pr-2 text-xs text-slate-700 leading-tight">{drinkLabel(dt.key)}</td>
                    <td className="py-2 pr-2">
                      <select
                        value={drinks[dt.key].freq}
                        onChange={(e) => setDrink(dt.key, 'freq', e.target.value)}
                        className="w-full p-1.5 border rounded text-xs"
                      >
                        {FREQ_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>{freqLabel(f.value)}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2">
                      <input
                        type="number" min={0} step={1}
                        value={drinks[dt.key].qty ?? ''}
                        onChange={(e) => setDrink(dt.key, 'qty', e.target.value !== '' ? Number(e.target.value) : null)}
                        placeholder="—"
                        className="w-16 p-1.5 border rounded text-xs text-center"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Total */}
          <div className="bg-slate-50 rounded p-3 flex justify-between items-center">
            <span className="text-sm font-medium text-slate-600">{t('canrisk.alcohol.total')}</span>
            <span className="text-base font-bold text-slate-800">
              {total > 0 ? `${total.toFixed(2)} g/jour` : '—'}
            </span>
          </div>

          {/* Info table (collapsible) */}
          <div>
            <button
              onClick={() => setShowInfo((v) => !v)}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600"
            >
              {showInfo ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              {t('canrisk.alcohol.infoTitle')}
            </button>
            {showInfo && (
              <table className="w-full text-xs mt-2 border border-slate-100 rounded overflow-hidden">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="text-left p-1.5">Alcool</th>
                    <th className="p-1.5">TAV</th>
                    <th className="p-1.5">Volume</th>
                    <th className="p-1.5">Grammes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {DRINK_TYPES.map((dt) => (
                    <tr key={dt.key}>
                      <td className="p-1.5">{drinkLabel(dt.key)}</td>
                      <td className="p-1.5 text-center">{dt.abv}</td>
                      <td className="p-1.5 text-center">{dt.vol}</td>
                      <td className="p-1.5 text-center font-mono">{dt.grams}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-2 p-4 border-t border-slate-200">
          <button onClick={onClose} className="flex-1 p-2 border rounded text-sm text-slate-600 hover:bg-slate-50">
            {t('canrisk.cancel')}
          </button>
          <button
            onClick={() => onSave(drinks, total > 0 ? Math.round(total * 100) / 100 : null)}
            className="flex-1 p-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 font-medium"
          >
            {t('canrisk.save')}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Main modal ────────────────────────────────────────────────────────────────

export const CanRiskModal = ({ selectedNode, data, onSave, onClose }) => {
  const { t } = useLanguage();

  const [form, setForm] = useState(() => {
    // parity and first_birth_age are derived from pedigree — never stored
    // contraception (old string field) replaced by ocp_ever/ocp_duration/ocp_recent
    // Strip legacy/derived fields that are no longer stored
    const { parity: _p, first_birth_age: _f, contraception: _c, ths: _t, alcohol: _a, ...rest } = selectedNode?.canrisk ?? {};
    return rest;
  });
  const [showOcp, setShowOcp] = useState(false);
  const [showThs, setShowThs] = useState(false);
  const [showAnthropo, setShowAnthropo] = useState(false);
  const [showChirurgie, setShowChirurgie] = useState(false);
  const [showAlcoholModal, setShowAlcoholModal] = useState(false);
  const [showAnapath, setShowAnapath] = useState(false);

  const setAnapath = (field, value) =>
    setForm((f) => ({ ...f, anapath: { ...(f.anapath || {}), [field]: value } }));

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  // ── Auto-calculations from pedigree ───────────────────────────────────────

  const suggestedParity = useMemo(() => {
    if (!selectedNode || !data?.individuals) return null;
    const id = selectedNode.name;
    const count = data.individuals.filter(
      (ind) => (ind.father === id || ind.mother === id) && !ind.terminated
    ).length;
    return count > 0 ? count : null;
  }, [selectedNode, data]);

  const suggestedFirstBirthAge = useMemo(() => {
    if (!selectedNode?.yob || !data?.individuals) return null;
    const id = selectedNode.name;
    const childYobs = data.individuals
      .filter((ind) => (ind.father === id || ind.mother === id) && !ind.terminated && ind.yob)
      .map((ind) => Number(ind.yob))
      .filter((y) => !isNaN(y));
    if (!childYobs.length) return null;
    const age = Math.min(...childYobs) - Number(selectedNode.yob);
    return age > 10 && age < 60 ? age : null;
  }, [selectedNode, data]);

  const bmi = useMemo(() => {
    if (!form.height_cm || !form.weight_kg) return null;
    const h = form.height_cm / 100;
    return (form.weight_kg / (h * h)).toFixed(1);
  }, [form.height_cm, form.weight_kg]);

  const bmiColor =
    bmi === null ? 'text-slate-400'
    : Number(bmi) < 18.5 ? 'text-blue-600'
    : Number(bmi) <= 24.9 ? 'text-green-600'
    : Number(bmi) <= 29.9 ? 'text-amber-600'
    : 'text-red-600';

  // ── Save ──────────────────────────────────────────────────────────────────

  const handleSave = () => {
    const hasData = Object.values(form).some(
      (v) => v !== null && v !== undefined && v !== false && v !== ''
    );
    onSave(selectedNode.name, hasData ? form : null);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">

        {/* Header */}
        <div className="flex justify-between items-center p-4 border-b border-slate-200">
          <div>
            <h2 className="font-bold text-lg">{t('canrisk.title')}</h2>
            <p className="text-xs text-slate-400">{selectedNode.display_name || selectedNode.name}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* ── SECTION A: Hormonal & Reproductif ────────────────── */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase text-slate-400 tracking-wide">
              {t('canrisk.sectionHormonal')}
            </h3>

            <FieldRow label={t('canrisk.menarcheAge')}>
              <input
                type="number" min={8} max={20}
                value={form.menarche_age ?? ''}
                onChange={(e) => set('menarche_age', e.target.value ? Number(e.target.value) : null)}
                className="w-full p-2 border rounded text-sm"
                placeholder="—"
              />
            </FieldRow>

            <FieldRow label={t('canrisk.menopauseAge')}>
              <input
                type="number" min={30} max={65}
                value={form.menopause_age ?? ''}
                onChange={(e) => set('menopause_age', e.target.value ? Number(e.target.value) : null)}
                className="w-full p-2 border rounded text-sm"
                placeholder="—"
              />
            </FieldRow>

            <FieldRow label={t('canrisk.parity')}>
              <div className="p-2 bg-slate-50 rounded text-sm text-slate-700">
                {suggestedParity !== null ? suggestedParity : <span className="text-slate-400">—</span>}
              </div>
            </FieldRow>

            <FieldRow label={t('canrisk.firstBirthAge')}>
              <div className="p-2 bg-slate-50 rounded text-sm text-slate-700">
                {suggestedFirstBirthAge !== null ? suggestedFirstBirthAge : <span className="text-slate-400">—</span>}
              </div>
            </FieldRow>

            <section className="border-t border-slate-100 pt-3 space-y-3">
              <SectionToggle
                label={t('canrisk.contraception')}
                open={showOcp}
                onToggle={() => setShowOcp((v) => !v)}
              />
              {showOcp && (
                <div className="space-y-2">
                  <YesNoRow
                    label={t('canrisk.ocp.ever')}
                    value={form.ocp_ever}
                    onChange={(v) => { set('ocp_ever', v); if (!v) { set('ocp_duration', null); set('ocp_recent', null); } }}
                  />
                  {form.ocp_ever === true && (
                    <>
                      <FieldRow label={t('canrisk.ocp.duration')}>
                        <select
                          value={form.ocp_duration ?? ''}
                          onChange={(e) => set('ocp_duration', e.target.value || null)}
                          className="w-full p-2 border rounded text-sm"
                        >
                          <option value="">—</option>
                          <option value="<1">{t('canrisk.ocp.dur.lt1')}</option>
                          <option value="1-4">{t('canrisk.ocp.dur.1to4')}</option>
                          <option value="5-9">{t('canrisk.ocp.dur.5to9')}</option>
                          <option value="10-14">{t('canrisk.ocp.dur.10to14')}</option>
                          <option value="15+">{t('canrisk.ocp.dur.15plus')}</option>
                        </select>
                      </FieldRow>
                      <YesNoRow
                        label={t('canrisk.ocp.recent')}
                        value={form.ocp_recent}
                        onChange={(v) => set('ocp_recent', v)}
                      />
                    </>
                  )}
                </div>
              )}
            </section>

            <section className="border-t border-slate-100 pt-3 space-y-3">
              <SectionToggle
                label={t('canrisk.ths')}
                open={showThs}
                onToggle={() => setShowThs((v) => !v)}
              />
              {showThs && (
                <div className="space-y-2">
                  <FieldRow label={t('canrisk.ths.years')}>
                    <div className="flex items-center gap-2">
                      <input
                        type="number" min={0} max={50}
                        value={form.ths_years ?? ''}
                        onChange={(e) => set('ths_years', e.target.value !== '' ? Number(e.target.value) : null)}
                        className="w-24 p-2 border rounded text-sm"
                        placeholder="0"
                      />
                      <span className="text-sm text-slate-500">{t('canrisk.ths.yearsUnit')}</span>
                    </div>
                  </FieldRow>
                  {form.ths_years > 0 && (
                    <>
                      <YesNoRow
                        label={t('canrisk.ths.recent')}
                        value={form.ths_recent}
                        onChange={(v) => set('ths_recent', v)}
                      />
                      <FieldRow label={t('canrisk.ths.type')}>
                        <select
                          value={form.ths_type ?? ''}
                          onChange={(e) => set('ths_type', e.target.value || null)}
                          className="w-full p-2 border rounded text-sm"
                        >
                          <option value="">—</option>
                          <option value="estrogen">{t('canrisk.ths.type.estrogen')}</option>
                          <option value="combined">{t('canrisk.ths.type.combined')}</option>
                          <option value="other">{t('canrisk.ths.type.other')}</option>
                          <option value="unknown">{t('canrisk.ths.type.unknown')}</option>
                        </select>
                      </FieldRow>
                    </>
                  )}
                </div>
              )}
            </section>

          </section>

          {/* ── SECTION B: Anthropométrie & Alcool ───────────────── */}
          <section className="border-t border-slate-100 pt-3 space-y-3">
            <SectionToggle
              label={t('canrisk.sectionAnthropo')}
              open={showAnthropo}
              onToggle={() => setShowAnthropo((v) => !v)}
            />
            {showAnthropo && (
              <div className="space-y-3">
                <FieldRow label={t('canrisk.height')}>
                  <input
                    type="number" min={100} max={220}
                    value={form.height_cm ?? ''}
                    onChange={(e) => set('height_cm', e.target.value ? Number(e.target.value) : null)}
                    className="w-full p-2 border rounded text-sm"
                    placeholder="—"
                  />
                </FieldRow>
                <FieldRow label={t('canrisk.weight')}>
                  <input
                    type="number" min={30} max={200}
                    value={form.weight_kg ?? ''}
                    onChange={(e) => set('weight_kg', e.target.value ? Number(e.target.value) : null)}
                    className="w-full p-2 border rounded text-sm"
                    placeholder="—"
                  />
                </FieldRow>
                <FieldRow label={t('canrisk.bmi')}>
                  <div className={`p-2 bg-slate-50 rounded text-sm font-mono ${bmiColor}`}>
                    {bmi ?? '—'}
                  </div>
                </FieldRow>
                <div className="space-y-2">
                  <TriStateRow
                    label={t('canrisk.alcohol.ever')}
                    value={form.alcohol_ever}
                    onChange={(v) => {
                      set('alcohol_ever', v);
                      if (v !== true) { set('alcohol_drinks', null); set('alcohol_grams_day', null); }
                    }}
                  />
                  {form.alcohol_ever === true && (
                    <div className="pl-2 space-y-1 border-l-2 border-slate-100">
                      {form.alcohol_grams_day != null && (
                        <p className="text-xs text-slate-500">
                          {Number(form.alcohol_grams_day).toFixed(2)} {t('canrisk.alcohol.unit')}
                        </p>
                      )}
                      <button
                        onClick={() => setShowAlcoholModal(true)}
                        className="text-xs text-blue-600 hover:underline"
                      >
                        {t('canrisk.alcohol.configure')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* ── SECTION C: Imagerie & Chirurgie ──────────────────── */}
          <section className="border-t border-slate-100 pt-3 space-y-3">
            <SectionToggle
              label={t('canrisk.sectionSurgical')}
              open={showChirurgie}
              onToggle={() => setShowChirurgie((v) => !v)}
            />
            {showChirurgie && (
              <div className="space-y-2">
                <FieldRow label={t('canrisk.birads')}>
                  <select
                    value={form.birads ?? ''}
                    onChange={(e) => set('birads', e.target.value || null)}
                    className="w-full p-2 border rounded text-sm"
                  >
                    <option value="">—</option>
                    <option value="1">{t('canrisk.opt.birads1')}</option>
                    <option value="2">{t('canrisk.opt.birads2')}</option>
                    <option value="3">{t('canrisk.opt.birads3')}</option>
                    <option value="4">{t('canrisk.opt.birads4')}</option>
                  </select>
                </FieldRow>
                <CheckField label={t('canrisk.tubalLigation')} checked={form.tubal_ligation} onChange={(v) => set('tubal_ligation', v || null)} />
                <CheckField label={t('canrisk.endometriosis')} checked={form.endometriosis} onChange={(v) => set('endometriosis', v || null)} />
                <CheckField label={t('canrisk.oophorectomy')} checked={form.oophorectomy} onChange={(v) => set('oophorectomy', v || null)} />
                <CheckField label={t('canrisk.mastectomy')} checked={form.mastectomy} onChange={(v) => set('mastectomy', v || null)} />
              </div>
            )}
          </section>

          {/* ── SECTION D: Anapathologie ──────────────────────────── */}
          <section className="border-t border-slate-100 pt-3 space-y-3">
            <SectionToggle
              label={t('canrisk.sectionAnapath')}
              open={showAnapath}
              onToggle={() => setShowAnapath((v) => !v)}
            />
            {showAnapath && (
              <div className="space-y-2">
                {[
                  { key: 'er',   label: t('canrisk.anapath.er') },
                  { key: 'pr',   label: t('canrisk.anapath.pr') },
                  { key: 'her2', label: t('canrisk.anapath.her2') },
                  { key: 'ck14', label: t('canrisk.anapath.ck14') },
                  { key: 'ck56', label: t('canrisk.anapath.ck56') },
                ].map(({ key, label }) => (
                  <div key={key}>
                    <p className="text-sm text-slate-600 mb-1">{label}</p>
                    <div className="flex gap-2">
                      {[
                        { value: null,      label: '—' },
                        { value: 'positif', label: t('canrisk.anapath.positive') },
                        { value: 'negatif', label: t('canrisk.anapath.negative') },
                      ].map((opt) => (
                        <button
                          key={String(opt.value)}
                          onClick={() => setAnapath(key, opt.value)}
                          className={`flex-1 py-1.5 text-xs border rounded transition-colors ${
                            (form.anapath?.[key] ?? null) === opt.value
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Alcohol detail sub-modal */}
        {showAlcoholModal && (
          <AlcoholDetailModal
            initialDrinks={form.alcohol_drinks}
            onSave={(drinks, grams) => {
              set('alcohol_drinks', drinks);
              set('alcohol_grams_day', grams);
              setShowAlcoholModal(false);
            }}
            onClose={() => setShowAlcoholModal(false)}
            t={t}
          />
        )}

        {/* Footer */}
        <div className="flex gap-2 p-4 border-t border-slate-200">
          <button
            onClick={onClose}
            className="flex-1 p-2 border rounded text-sm text-slate-600 hover:bg-slate-50"
          >
            {t('canrisk.cancel')}
          </button>
          <button
            onClick={handleSave}
            className="flex-1 p-2 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 font-medium"
          >
            {t('canrisk.save')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CanRiskModal;
