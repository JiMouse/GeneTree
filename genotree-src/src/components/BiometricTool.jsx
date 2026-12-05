/**
 * BiometricTool.jsx
 * Full-page overlay panel for auxological / growth assessment.
 * Uses French reference standards (Sempé, Nellhaus, Rolland-Cachera).
 */

import { useState, useMemo } from 'react';
import { X, Clipboard, Check } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';
import BiometricChart from './BiometricChart.jsx';
import {
  BIOMETRIC_REFS,
  computeSD,
  formatSD,
  calcTMP,
  calcBSA,
  calcBMI,
  calcVelocity,
  calcSegments,
  footLengthToShoeSize,
  calcAge,
  generateClinicalText,
} from '../config/biometricReferences.js';

function InputRow({ label, value, onChange, type = 'number', placeholder, suffix }) {
  return (
    <div className="flex items-center gap-2">
      <label className="text-xs text-slate-600 w-40 shrink-0">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 min-w-0 text-sm border border-slate-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
        placeholder={placeholder}
      />
      {suffix && (
        <span className={`text-xs font-mono w-20 text-right shrink-0 ${
          typeof suffix === 'object' ? '' :
          Math.abs(parseFloat(suffix)) > 2 ? 'text-red-600 font-bold' :
          Math.abs(parseFloat(suffix)) > 1.5 ? 'text-orange-500' : 'text-slate-500'
        }`}>
          {typeof suffix === 'object' ? suffix : suffix}
        </span>
      )}
    </div>
  );
}

function SectionTitle({ children }) {
  return <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mt-4 mb-1 border-b border-slate-200 pb-1">{children}</h3>;
}

function ResultRow({ label, value, warn }) {
  return (
    <div className="flex items-center justify-between text-xs py-0.5">
      <span className="text-slate-600">{label}</span>
      <span className={`font-mono ${warn ? 'text-red-600 font-bold' : 'text-slate-800'}`}>{value}</span>
    </div>
  );
}

export default function BiometricTool({ initialNode, onClose }) {
  const { t, lang } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [chartType, setChartType] = useState('height');

  const [form, setForm] = useState({
    sex: initialNode?.sex || 'M',
    dob: initialNode?.yob ? `${initialNode.yob}-01-01` : '',
    dateConsult: new Date().toISOString().split('T')[0],
    height: initialNode?.height || '',
    weight: initialNode?.weight || '',
    hc: initialNode?.hc || '',
    sittingHeight: '',
    wingspan: '',
    footLength: '',
    fatherHeight: '',
    motherHeight: '',
    boneAgeGP: '',
    boneAgeRUS: '',
    pStage: '',
    aStage: '',
    sStage: '',
    menarche: false,
    menarcheDate: '',
    prevDate: '',
    prevHeight: '',
    systolic: '',
    diastolic: '',
  });

  const set = (field) => (value) => setForm(prev => ({ ...prev, [field]: value }));

  const results = useMemo(() => {
    const age = calcAge(form.dob, form.dateConsult);
    const ageDecimal = age?.decimal ?? null;
    const ageYears = age?.years ?? null;
    const ageMonths = age?.months ?? null;

    const h = parseFloat(form.height) || null;
    const w = parseFloat(form.weight) || null;
    const hcVal = parseFloat(form.hc) || null;
    const sh = parseFloat(form.sittingHeight) || null;
    const ws = parseFloat(form.wingspan) || null;
    const fl = parseFloat(form.footLength) || null;
    const fh = parseFloat(form.fatherHeight) || null;
    const mh = parseFloat(form.motherHeight) || null;

    const heightSD = ageDecimal != null && h ? computeSD(BIOMETRIC_REFS.height[form.sex], ageDecimal, h) : null;
    const weightSD = ageDecimal != null && w ? computeSD(BIOMETRIC_REFS.weight[form.sex], ageDecimal, w) : null;
    const hcSD = ageDecimal != null && hcVal ? computeSD(BIOMETRIC_REFS.hc[form.sex], ageDecimal, hcVal) : null;

    const bmi = calcBMI(w, h);
    const bmiSD = ageDecimal != null && bmi ? computeSD(BIOMETRIC_REFS.bmi[form.sex], ageDecimal, bmi) : null;
    const bsa = calcBSA(h, w);

    const tmpResult = calcTMP(fh, mh, form.sex);
    const tmp = tmpResult?.tmp ?? null;
    const tmpRange = tmpResult?.range ?? null;

    const segments = calcSegments(h, sh);
    const wingspanRatio = ws && h ? (ws / h).toFixed(2) : null;
    const shoeSize = footLengthToShoeSize(fl);

    const prevH = parseFloat(form.prevHeight) || null;
    const velocity = calcVelocity(prevH, h, form.prevDate, form.dateConsult);

    const prevAge = form.prevDate && form.dob ? calcAge(form.dob, form.prevDate)?.decimal : null;

    const boneAgeDelta = form.boneAgeGP && ageDecimal
      ? (parseFloat(form.boneAgeGP) - ageDecimal).toFixed(1)
      : null;

    return {
      ageDecimal, ageYears, ageMonths,
      heightSD, weightSD, hcSD, bmiSD,
      bmi, bsa, tmp, tmpRange,
      segments, wingspanRatio, shoeSize,
      velocity, velocitySD: null,
      boneAgeDelta,
      prevAge, prevH,
    };
  }, [form]);

  const clinicalText = useMemo(() => {
    if (results.ageDecimal == null) return '';
    return generateClinicalText(form, results, lang);
  }, [form, results, lang]);

  const handleCopy = () => {
    navigator.clipboard.writeText(clinicalText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const ageDisplay = results.ageYears != null
    ? t('biometric.ageValue').replace('{years}', results.ageYears).replace('{months}', results.ageMonths)
    : '';

  const sdSuffix = (val) => val != null ? formatSD(val, t) : '';

  const chartButtons = [
    { key: 'height', label: t('biometric.chartHeight') },
    { key: 'weight', label: t('biometric.chartWeight') },
    { key: 'bmi',    label: t('biometric.chartBMI') },
    { key: 'hc',     label: t('biometric.chartHC') },
  ];

  const chartValue = {
    height: parseFloat(form.height) || null,
    weight: parseFloat(form.weight) || null,
    bmi: results.bmi,
    hc: parseFloat(form.hc) || null,
  };

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="text-sm text-slate-500 hover:text-slate-800 transition flex items-center gap-1.5"
          >
            ← {lang === 'fr' ? 'Retour' : 'Back'}
          </button>
          <h2 className="text-lg font-semibold text-slate-800">{t('biometric.title')}</h2>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500">
          <X size={20} />
        </button>
      </div>

      {/* Body: 3 columns */}
      <div className="flex-1 overflow-hidden flex">
        {/* LEFT: Input form */}
        <div className="w-[380px] shrink-0 border-r border-slate-200 overflow-y-auto p-4 space-y-1">
          {/* Patient info */}
          <SectionTitle>{t('biometric.sex')}</SectionTitle>
          <div className="flex gap-2">
            {['M', 'F'].map(s => (
              <button
                key={s}
                onClick={() => set('sex')(s)}
                className={`flex-1 text-sm py-1.5 rounded-lg border transition-colors ${
                  form.sex === s
                    ? 'bg-blue-50 border-blue-400 text-blue-700 font-medium'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s === 'M' ? t('biometric.male') : t('biometric.female')}
              </button>
            ))}
          </div>

          <InputRow label={t('biometric.dob')} value={form.dob} onChange={set('dob')} type="date" />
          <InputRow label={t('biometric.dateConsult')} value={form.dateConsult} onChange={set('dateConsult')} type="date" />
          {ageDisplay && (
            <div className="flex items-center gap-2 text-xs text-slate-500 pl-1">
              <span className="font-medium">{t('biometric.age')}:</span> {ageDisplay}
            </div>
          )}

          <SectionTitle>{t('biometric.measurements')}</SectionTitle>
          <InputRow label={t('biometric.height')} value={form.height} onChange={set('height')} suffix={sdSuffix(results.heightSD)} />
          <InputRow label={t('biometric.weight')} value={form.weight} onChange={set('weight')} suffix={sdSuffix(results.weightSD)} />
          <InputRow label={t('biometric.hc')} value={form.hc} onChange={set('hc')} suffix={sdSuffix(results.hcSD)} />
          <InputRow label={t('biometric.sittingHeight')} value={form.sittingHeight} onChange={set('sittingHeight')} />
          <InputRow label={t('biometric.wingspan')} value={form.wingspan} onChange={set('wingspan')} />
          <InputRow label={t('biometric.footLength')} value={form.footLength} onChange={set('footLength')} />

          <SectionTitle>{t('biometric.parents')}</SectionTitle>
          <InputRow label={t('biometric.fatherHeight')} value={form.fatherHeight} onChange={set('fatherHeight')} />
          <InputRow label={t('biometric.motherHeight')} value={form.motherHeight} onChange={set('motherHeight')} />
          {results.tmp && (
            <div className="text-xs text-emerald-700 bg-emerald-50 rounded px-2 py-1 font-medium">
              {t('biometric.tmp')}: {Math.round(results.tmp)} cm ({results.tmpRange[0].toFixed(0)}–{results.tmpRange[1].toFixed(0)} cm)
            </div>
          )}

          <SectionTitle>{t('biometric.puberty')}</SectionTitle>
          <InputRow label={t('biometric.pStage')} value={form.pStage} onChange={set('pStage')} placeholder="0–5" />
          <InputRow label={t('biometric.aStage')} value={form.aStage} onChange={set('aStage')} placeholder="0–5" />
          {form.sex === 'F' && (
            <>
              <InputRow label={t('biometric.sStage')} value={form.sStage} onChange={set('sStage')} placeholder="0–5" />
              <div className="flex items-center gap-2 text-xs">
                <label className="text-slate-600 w-40 shrink-0">{t('biometric.menarche')}</label>
                <button
                  onClick={() => set('menarche')(!form.menarche)}
                  className={`px-3 py-1 rounded border text-xs ${form.menarche ? 'bg-blue-50 border-blue-400 text-blue-700' : 'border-slate-300 text-slate-600'}`}
                >
                  {form.menarche ? t('biometric.menarcheYes') : t('biometric.menarcheNo')}
                </button>
              </div>
              {form.menarche && (
                <InputRow label={t('biometric.menarcheDate')} value={form.menarcheDate} onChange={set('menarcheDate')} type="date" />
              )}
            </>
          )}

          <SectionTitle>{t('biometric.boneAge')}</SectionTitle>
          <InputRow label={t('biometric.boneAgeGP')} value={form.boneAgeGP} onChange={set('boneAgeGP')} />
          <InputRow label={t('biometric.boneAgeRUS')} value={form.boneAgeRUS} onChange={set('boneAgeRUS')} />
          {results.boneAgeDelta && (
            <div className="text-xs text-slate-600 pl-1">
              {t('biometric.boneAgeDelta')}: <span className="font-mono font-medium">{results.boneAgeDelta >= 0 ? '+' : ''}{results.boneAgeDelta} {lang === 'fr' ? 'ans' : 'yr'}</span>
            </div>
          )}

          <SectionTitle>{t('biometric.bloodPressure')}</SectionTitle>
          <InputRow label={t('biometric.systolic')} value={form.systolic} onChange={set('systolic')} />
          <InputRow label={t('biometric.diastolic')} value={form.diastolic} onChange={set('diastolic')} />

          <SectionTitle>{t('biometric.velocity')}</SectionTitle>
          <InputRow label={t('biometric.prevDate')} value={form.prevDate} onChange={set('prevDate')} type="date" />
          <InputRow label={t('biometric.prevHeight')} value={form.prevHeight} onChange={set('prevHeight')} />
          {results.velocity != null && (
            <div className="text-xs text-slate-600 pl-1">
              {t('biometric.velocityResult')}: <span className="font-mono font-medium">{results.velocity.toFixed(1)} cm/{lang === 'fr' ? 'an' : 'yr'}</span>
            </div>
          )}
        </div>

        {/* CENTER: Growth chart */}
        <div className="flex-1 flex flex-col overflow-hidden p-4">
          <div className="flex gap-1 mb-3">
            {chartButtons.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setChartType(key)}
                className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                  chartType === key
                    ? 'bg-blue-50 border-blue-400 text-blue-700 font-medium'
                    : 'border-slate-300 text-slate-500 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 flex items-center justify-center">
            <BiometricChart
              sex={form.sex}
              measureType={chartType}
              patientAge={results.ageDecimal}
              patientValue={chartValue[chartType]}
              prevAge={chartType === 'height' ? results.prevAge : null}
              prevValue={chartType === 'height' ? results.prevH : null}
              tmpData={chartType === 'height' && results.tmp ? { tmp: results.tmp, range: results.tmpRange } : null}
            />
          </div>

          {!results.ageDecimal && (
            <p className="text-xs text-amber-600 text-center mt-2">{t('biometric.noAge')}</p>
          )}
        </div>

        {/* RIGHT: Results + Clinical report */}
        <div className="w-[340px] shrink-0 border-l border-slate-200 overflow-y-auto p-4 space-y-2">
          <h3 className="text-sm font-semibold text-slate-700 mb-2">{t('biometric.results')}</h3>

          {results.heightSD != null && <ResultRow label={t('biometric.height')} value={formatSD(results.heightSD, t)} warn={Math.abs(results.heightSD) > 2} />}
          {results.weightSD != null && <ResultRow label={t('biometric.weight')} value={formatSD(results.weightSD, t)} warn={Math.abs(results.weightSD) > 2} />}
          {results.bmi != null && (
            <ResultRow label={t('biometric.bmi')} value={`${results.bmi.toFixed(1)} ${results.bmiSD != null ? `(${formatSD(results.bmiSD, t)})` : ''}`} warn={results.bmiSD && Math.abs(results.bmiSD) > 2} />
          )}
          {results.hcSD != null && <ResultRow label={t('biometric.hc')} value={formatSD(results.hcSD, t)} warn={Math.abs(results.hcSD) > 2} />}
          {results.bsa != null && <ResultRow label={t('biometric.bsa')} value={`${results.bsa.toFixed(3)} m²`} />}
          {results.segments && (
            <>
              <ResultRow label={t('biometric.segInf')} value={`${results.segments.lowerSegment.toFixed(1)} cm`} />
              <ResultRow label={t('biometric.ratioTAT')} value={results.segments.ratio.toFixed(2)} />
            </>
          )}
          {results.wingspanRatio && <ResultRow label={t('biometric.ratioEnv')} value={results.wingspanRatio} />}
          {results.shoeSize && <ResultRow label={t('biometric.shoeSize')} value={results.shoeSize} />}
          {results.tmp && <ResultRow label={t('biometric.tmp')} value={`${Math.round(results.tmp)} cm`} />}
          {results.velocity != null && <ResultRow label={t('biometric.velocityResult')} value={`${results.velocity.toFixed(1)} cm/${lang === 'fr' ? 'an' : 'yr'}`} />}

          {/* Clinical report */}
          {clinicalText && (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-semibold text-slate-700">{t('biometric.clinicalReport')}</h3>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800"
                >
                  {copied ? <Check size={12} /> : <Clipboard size={12} />}
                  {copied ? t('biometric.copied') : t('biometric.copyReport')}
                </button>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-mono">
                {clinicalText}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="px-6 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
        <p className="text-xs text-slate-400">{t('biometric.references')}</p>
      </div>
    </div>
  );
}
