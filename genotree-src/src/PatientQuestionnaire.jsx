/**
 * PatientQuestionnaire.jsx
 *
 * 5-step wizard for patients preparing an oncogenetics consultation.
 * Mirrors the CHRU Nancy paper questionnaire (Questionnaire v. 07/2016).
 *
 * Route: /patient  (registered in main.jsx)
 *
 * Steps:
 *   1 — Personal info + reason for consultation
 *   2 — Patient's own medical history
 *   3 — Family members + their histories
 *   4 — Preview: SVG pedigree + summary table
 *   5 — Download / send to doctor
 */

import React, { useState, useCallback, useMemo } from 'react';
import GenoTreeLogo from './components/GenoTreeLogo.jsx';
import {
  questionnaireToData,
  downloadPedigreeJSON,
  submitToCentre,
  validateCentreCode,
  validateQuestionnaire,
  validateForSend,
} from './patientUtils.js';
import { STATIC } from './config/staticMode.js';

// ─── Constants ────────────────────────────────────────────────────────────────

const CANCERS = [
  'Cancer du sein', 'Cancer du sein bilatéral', "Cancer de l'ovaire",
  'Cancer des trompes / péritoine', 'Cancer du côlon', 'Cancer du rectum',
  'Cancer du pancréas', 'Cancer de la prostate', 'Cancer de la thyroïde',
  'Cancer du poumon', "Cancer de l'utérus / endomètre", 'Mélanome',
  'Cancer de l\'estomac', 'Cancer du rein', 'Leucémie', 'Lymphome',
  'Polypes coliques', 'Kystes', 'Autre',
];

const REASONS = [
  'Connaître mon risque personnel de cancer',
  'Assurer un suivi médical',
  'Questions au sujet des hormones / pilule contraceptive',
  'Questions au sujet de la chirurgie préventive',
  'Pour ma famille',
  "Parce que mon médecin m'a référé",
  'Faire une analyse génétique',
  "Questions au sujet de l'analyse génétique",
  'Autre raison',
];

const RELATIONS = [
  { value: 'father',               label: 'Père',                 sex: 'M', unique: true },
  { value: 'mother',               label: 'Mère',                 sex: 'F', unique: true },
  { value: 'sibling',              label: 'Frère / Sœur',         sex: null },
  { value: 'child',                label: 'Enfant',               sex: null },
  { value: 'paternal_grandfather', label: 'Grand-père paternel',  sex: 'M', unique: true },
  { value: 'paternal_grandmother', label: 'Grand-mère paternelle',sex: 'F', unique: true },
  { value: 'maternal_grandfather', label: 'Grand-père maternel',  sex: 'M', unique: true },
  { value: 'maternal_grandmother', label: 'Grand-mère maternelle',sex: 'F', unique: true },
  { value: 'paternal_uncle',       label: 'Oncle paternel',       sex: 'M' },
  { value: 'paternal_aunt',        label: 'Tante paternelle',     sex: 'F' },
  { value: 'maternal_uncle',       label: 'Oncle maternel',       sex: 'M' },
  { value: 'maternal_aunt',        label: 'Tante maternelle',     sex: 'F' },
  { value: 'other',                label: 'Autre apparenté(e)',   sex: null },
];

const REL_LABEL = Object.fromEntries(RELATIONS.map((r) => [r.value, r.label]));

const STEPS = [
  { id: 1, label: 'Vous',        sub: 'Informations personnelles' },
  { id: 2, label: 'Antécédents', sub: 'Vos cancers' },
  { id: 3, label: 'Famille',     sub: 'Vos proches' },
  { id: 4, label: 'Aperçu',      sub: 'Arbre & tableau' },
  STATIC
    ? { id: 5, label: 'Télécharger', sub: 'Pour votre médecin' }
    : { id: 5, label: 'Envoyer',     sub: 'À votre médecin' },
];

// ─── Utility ──────────────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).substr(2, 8);

// ─── Shared UI primitives ─────────────────────────────────────────────────────

function Field({ label, children, hint }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold tracking-wider uppercase text-slate-500">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Input(props) {
  return (
    <input
      {...props}
      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:opacity-50"
    />
  );
}

function Select({ children, ...props }) {
  return (
    <select
      {...props}
      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
    >
      {children}
    </select>
  );
}

function Btn({ children, variant = 'primary', className = '', ...props }) {
  const base = 'inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition disabled:opacity-40';
  const variants = {
    primary:  'bg-teal-600 text-white hover:bg-teal-700 active:scale-95',
    outline:  'border border-slate-300 text-slate-700 hover:bg-slate-50 active:scale-95',
    green:    'bg-teal-600 text-white hover:bg-teal-700 active:scale-95',
    danger:   'bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 active:scale-95',
  };
  return (
    <button {...props} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
}

function Card({ children, className = '' }) {
  return (
    <div className={`rounded-xl border border-slate-100 bg-white p-6 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

function InfoBox({ children, color = 'blue' }) {
  const colors = {
    blue:   'bg-blue-50 border-blue-200 text-blue-800',
    green:  'bg-teal-50 border-teal-200 text-teal-800',
    amber:  'bg-amber-50 border-amber-200 text-amber-800',
    red:    'bg-red-50 border-red-200 text-red-800',
  };
  return (
    <div className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${colors[color]}`}>
      {children}
    </div>
  );
}

// ─── Cancer row component ─────────────────────────────────────────────────────

function CancerRow({ cancer, onChange, onRemove }) {
  return (
    <div className="flex items-center gap-2">
      <Select
        value={cancer.type}
        onChange={(e) => onChange('type', e.target.value)}
        className="flex-1"
      >
        <option value="">Type de cancer / polype / kyste…</option>
        {CANCERS.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </Select>
      <Input
        type="number"
        min={0}
        max={120}
        value={cancer.age}
        placeholder="Âge"
        onChange={(e) => onChange('age', e.target.value)}
        className="w-20"
      />
      <span className="text-xs text-slate-400 flex-shrink-0">ans</span>
      <button
        onClick={onRemove}
        className="flex-shrink-0 rounded-md bg-red-50 text-red-500 hover:bg-red-100 px-2.5 py-1.5 text-sm transition"
        type="button"
      >
        ✕
      </button>
    </div>
  );
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────

function Sidebar({ step, totalMembers, onGo }) {
  return (
    <div className="w-52 flex-shrink-0 flex flex-col text-white" style={{ background: '#0B1D32' }}>
      <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
        <GenoTreeLogo size={32} variant="white" />
        <div>
          <div className="text-sm font-semibold leading-tight">Questionnaire<br />Familial</div>
          <div className="text-xs mt-0.5" style={{ color: '#0FB5A2' }}>Oncogénétique</div>
        </div>
      </div>

      <nav className="flex-1 py-3">
        {STEPS.map((s) => {
          const done = s.id < step;
          const act  = s.id === step;
          return (
            <button
              key={s.id}
              onClick={() => done && onGo(s.id)}
              className={`flex items-center gap-3 w-full px-5 py-3 text-left transition
                ${act  ? 'border-l-2' : ''}
                ${done ? 'cursor-pointer hover:bg-white/5' : 'cursor-default'}
              `}
              style={act ? { background: 'rgba(15,181,162,0.12)', borderColor: '#0FB5A2' } : {}}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0`}
                style={
                  done ? { background: '#0FB5A2', color: '#fff' }
                  : act ? { background: '#fff', color: '#0B1D32' }
                  : { background: 'rgba(255,255,255,0.1)', color: 'rgba(255,255,255,0.4)' }
                }
              >
                {done ? '✓' : s.id}
              </div>
              <div>
                <div className={`text-sm font-medium ${act ? 'text-white' : done ? 'text-white/70' : 'text-white/40'}`}>
                  {s.label}
                </div>
                <div className="text-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>{s.sub}</div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-white/10">
        <div className="text-xs uppercase tracking-wider mb-1" style={{ color: '#0FB5A2' }}>Membres ajoutés</div>
        <div className="text-3xl font-semibold text-white">{totalMembers}</div>
      </div>
    </div>
  );
}

// ─── Step 1 — Personal info ───────────────────────────────────────────────────

function Step1({ state, onChange }) {
  const { patientInfo } = state;
  const set = (k, v) => onChange('patientInfo', { ...patientInfo, [k]: v });

  const toggleReason = (i) => {
    const r = patientInfo.reasons ?? [];
    const next = r.includes(i) ? r.filter((x) => x !== i) : [...r, i];
    set('reasons', next);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">Vos informations personnelles</h2>
        <p className="text-sm text-slate-500 mt-1">Ces informations sont strictement confidentielles.</p>
      </div>

      <Card>
        <div className="grid grid-cols-3 gap-4 mb-4">
          <Field label="Prénom *">
            <Input value={patientInfo.fn ?? ''} placeholder="Marie" onChange={(e) => set('fn', e.target.value)} />
          </Field>
          <Field label="Nom de naissance">
            <Input value={patientInfo.ln ?? ''} placeholder="Dupont" onChange={(e) => set('ln', e.target.value)} />
          </Field>
          <Field label="Date de naissance">
            <Input type="date" value={patientInfo.dob ?? ''} onChange={(e) => set('dob', e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Sexe">
            <Select value={patientInfo.sex ?? 'F'} onChange={(e) => set('sex', e.target.value)}>
              <option value="F">Féminin</option>
              <option value="M">Masculin</option>
            </Select>
          </Field>
          <Field label="Téléphone">
            <Input type="tel" value={patientInfo.phone ?? ''} placeholder="06 12 34 56 78" onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Ville">
            <Input value={patientInfo.city ?? ''} placeholder="Nancy" onChange={(e) => set('city', e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-1">Raison de la consultation</div>
        <p className="text-xs text-slate-500 mb-4">Cochez une ou plusieurs raisons :</p>
        <div className="grid grid-cols-2 gap-2">
          {REASONS.map((r, i) => {
            const on = (patientInfo.reasons ?? []).includes(i);
            return (
              <label
                key={i}
                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 cursor-pointer transition
                  ${on ? 'border-teal-300 bg-teal-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggleReason(i)}
                  className="mt-0.5 accent-teal-600 w-4 h-4 flex-shrink-0"
                />
                <span className="text-sm text-slate-700 leading-snug">{r}</span>
              </label>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ─── Step 2 — Own medical history ────────────────────────────────────────────

function Step2({ state, onChange }) {
  const { myCancers } = state;

  const setField = (id, k, v) =>
    onChange('myCancers', myCancers.map((c) => c.id === id ? { ...c, [k]: v } : c));
  const add    = () => onChange('myCancers', [...myCancers, { id: uid(), type: '', age: '' }]);
  const remove = (id) => onChange('myCancers', myCancers.filter((c) => c.id !== id));

  const hasAny = myCancers.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">Vos antécédents médicaux</h2>
        <p className="text-sm text-slate-500 mt-1">Avez-vous eu un cancer, des polypes ou des kystes ?</p>
      </div>

      <Card>
        <div className="flex gap-3 mb-5">
          <Btn
            variant={!hasAny ? 'primary' : 'outline'}
            onClick={() => onChange('myCancers', [])}
          >
            Non, aucun antécédent
          </Btn>
          <Btn
            variant={hasAny ? 'primary' : 'outline'}
            onClick={() => { if (!hasAny) add(); }}
          >
            Oui, j'ai eu un ou des cancer(s)
          </Btn>
        </div>

        {hasAny && (
          <div className="space-y-2.5">
            {myCancers.map((c) => (
              <CancerRow
                key={c.id}
                cancer={c}
                onChange={(k, v) => setField(c.id, k, v)}
                onRemove={() => remove(c.id)}
              />
            ))}
            <button
              onClick={add}
              className="w-full mt-1 rounded-lg border border-dashed border-slate-300 py-2 text-sm text-slate-500 hover:bg-slate-50 transition"
              type="button"
            >
              + Ajouter un autre cancer / polype / kyste
            </button>
          </div>
        )}
      </Card>

      <InfoBox color="blue">
        Des informations approximatives sont utiles. Votre médecin pourra préciser les détails lors de la consultation.
      </InfoBox>
    </div>
  );
}

// ─── Member modal ─────────────────────────────────────────────────────────────

function MemberModal({ member, usedUnique, onSave, onClose }) {
  const [m, setM] = useState({ ...member, cancers: [...member.cancers] });
  const upd = (k, v) => setM((prev) => ({ ...prev, [k]: v }));

  const relDef   = RELATIONS.find((r) => r.value === m.rel);
  const sexFixed = relDef?.sex ?? null;

  const available = RELATIONS.filter(
    (r) => !r.unique || !usedUnique.includes(r.value) || r.value === member.rel
  );

  const addC    = () => upd('cancers', [...m.cancers, { id: uid(), type: '', age: '' }]);
  const remC    = (id) => upd('cancers', m.cancers.filter((c) => c.id !== id));
  const setC    = (id, k, v) => upd('cancers', m.cancers.map((c) => c.id === id ? { ...c, [k]: v } : c));

  const handleSave = () => {
    if (!m.rel || !m.name?.trim()) {
      alert('Veuillez choisir le lien de parenté et indiquer un prénom.');
      return;
    }
    onSave(m);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[88vh] overflow-y-auto">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">
              {member.name ? 'Modifier' : 'Ajouter'} un proche
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Renseignez ses informations médicales</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">×</button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <Field label="Lien de parenté">
            <Select
              value={m.rel}
              onChange={(e) => {
                const rd = RELATIONS.find((r) => r.value === e.target.value);
                setM((prev) => ({ ...prev, rel: e.target.value, sex: rd?.sex ?? prev.sex }));
              }}
            >
              <option value="">Choisir…</option>
              {available.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Prénom">
              <Input value={m.name} placeholder="Ex : Marie" onChange={(e) => upd('name', e.target.value)} />
            </Field>
            <Field label="Sexe">
              <Select
                value={m.sex}
                disabled={!!sexFixed}
                onChange={(e) => upd('sex', e.target.value)}
              >
                <option value="F">Féminin</option>
                <option value="M">Masculin</option>
                <option value="U">Non précisé</option>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Année de naissance (approx.)">
              <Input
                type="number" min={1900} max={2025}
                value={m.yob} placeholder="1958"
                onChange={(e) => upd('yob', e.target.value)}
              />
            </Field>
            <Field label=" " hint="Cochez si décédé(e)">
              <label className="flex items-center gap-2.5 cursor-pointer mt-1">
                <input
                  type="checkbox"
                  checked={m.deceased}
                  onChange={(e) => upd('deceased', e.target.checked)}
                  className="w-4 h-4 accent-teal-600"
                />
                <span className="text-sm text-slate-700 font-medium">Décédé(e)</span>
              </label>
            </Field>
          </div>

          {m.deceased && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Âge au décès">
                <Input type="number" min={0} max={130} value={m.ageAtDeath} placeholder="74" onChange={(e) => upd('ageAtDeath', e.target.value)} />
              </Field>
              <Field label="Cause du décès">
                <Input value={m.causeOfDeath} placeholder="cancer du côlon" onChange={(e) => upd('causeOfDeath', e.target.value)} />
              </Field>
            </div>
          )}

          <Field label="Cancer(s), polype(s) ou kyste(s)">
            <div className="space-y-2">
              {m.cancers.map((c) => (
                <CancerRow
                  key={c.id}
                  cancer={c}
                  onChange={(k, v) => setC(c.id, k, v)}
                  onRemove={() => remC(c.id)}
                />
              ))}
              <button
                onClick={addC}
                className="w-full rounded-lg border border-dashed border-slate-300 py-2 text-sm text-slate-500 hover:bg-slate-50 transition"
                type="button"
              >
                + Ajouter un cancer / polype / kyste
              </button>
            </div>
          </Field>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3">
          <Btn variant="outline" onClick={onClose}>Annuler</Btn>
          <Btn variant="primary" onClick={handleSave}>
            {member.name ? 'Enregistrer' : 'Ajouter ce membre'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ─── Step 3 — Family ──────────────────────────────────────────────────────────

const BLANK_MEMBER = { rel: '', name: '', sex: 'F', yob: '', deceased: false, ageAtDeath: '', causeOfDeath: '', cancers: [] };

function Step3({ state, onChange }) {
  const { family, extendedFamily, prevConsultation } = state;
  const [modal, setModal] = useState(null); // null | { member, isNew }

  const usedUnique = family
    .filter((m) => RELATIONS.find((r) => r.value === m.rel)?.unique)
    .map((m) => m.rel);

  const openNew = (rel = '') => {
    setModal({ member: { ...BLANK_MEMBER, id: uid(), rel }, isNew: true });
  };

  const saveModal = (m) => {
    onChange('family',
      modal.isNew
        ? [...family, m]
        : family.map((x) => x.id === m.id ? m : x)
    );
    setModal(null);
  };

  const del = (id) => onChange('family', family.filter((m) => m.id !== id));

  const quickRels = ['father', 'mother', 'sibling', 'child'].filter(
    (v) => !RELATIONS.find((r) => r.value === v)?.unique || !usedUnique.includes(v)
  );

  // Group family by relation for display
  const groups = RELATIONS
    .map((r) => ({ ...r, members: family.filter((m) => m.rel === r.value) }))
    .filter((g) => g.members.length > 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">Votre famille</h2>
        <p className="text-sm text-slate-500 mt-1">
          Ajoutez vos proches et leurs antécédents. Des informations approximatives sont utiles.
        </p>
      </div>

      {/* Quick-add buttons */}
      <div className="flex flex-wrap gap-2">
        {quickRels.map((v) => (
          <Btn key={v} variant="outline" onClick={() => openNew(v)}>
            + {REL_LABEL[v]}
          </Btn>
        ))}
        <Btn variant="outline" onClick={() => openNew('')}>
          + Autre membre…
        </Btn>
      </div>

      {/* Member list */}
      {groups.length === 0 ? (
        <Card className="text-center py-10">
          <div className="text-4xl mb-3">👨‍👩‍👧‍👦</div>
          <p className="text-slate-500 text-sm">Aucun membre ajouté. Utilisez les boutons ci-dessus.</p>
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.value}>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                {g.label} ({g.members.length})
              </div>
              <div className="space-y-2">
                {g.members.map((m) => (
                  <Card key={m.id} className="flex items-center gap-4 !p-4">
                    <div
                      className={`w-10 h-10 flex-shrink-0 flex items-center justify-center text-lg
                        ${m.sex === 'F' ? 'rounded-full' : 'rounded-lg'}
                        ${m.cancers.length > 0 ? 'bg-red-100 text-red-600' : 'bg-teal-100 text-teal-700'}`}
                    >
                      {m.sex === 'M' ? '♂' : '♀'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-800">
                        {m.name || '(Sans prénom)'}
                        {m.yob && <span className="ml-2 text-slate-400 font-normal text-sm">né(e) {m.yob}</span>}
                        {m.deceased && <span className="ml-2 text-slate-400 text-sm">✝{m.ageAtDeath ? ` ${m.ageAtDeath} ans` : ''}</span>}
                      </div>
                      {m.cancers.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {m.cancers.map((c, i) => (
                            <span key={i} className="rounded-full bg-red-50 border border-red-200 text-red-700 px-2 py-0.5 text-xs">
                              {c.type}{c.age ? ` (${c.age} ans)` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <Btn variant="outline" className="!px-3 !py-1.5 !text-xs"
                        onClick={() => setModal({ member: m, isNew: false })}>
                        Modifier
                      </Btn>
                      <Btn variant="danger" className="!px-3 !py-1.5 !text-xs" onClick={() => del(m.id)}>
                        ✕
                      </Btn>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Extended family — free text */}
      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-1">Famille plus éloignée</div>
        <p className="text-xs text-slate-500 mb-3">
          Cousins, oncles éloignés… Décrivez librement tout autre cas connu.
        </p>
        <textarea
          rows={3}
          value={extendedFamily}
          onChange={(e) => onChange('extendedFamily', e.target.value)}
          placeholder="Ex : un cousin germain côté maternel a eu un cancer du côlon à 45 ans…"
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none resize-y focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
      </Card>

      {/* Prior consultation */}
      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-3">
          Consultation d'oncogénétique antérieure ?
        </div>
        <div className="flex gap-3 mb-3">
          <Btn
            variant={!prevConsultation.had ? 'primary' : 'outline'}
            onClick={() => onChange('prevConsultation', { ...prevConsultation, had: false })}
          >
            Non
          </Btn>
          <Btn
            variant={prevConsultation.had ? 'primary' : 'outline'}
            onClick={() => onChange('prevConsultation', { ...prevConsultation, had: true })}
          >
            Oui
          </Btn>
        </div>
        {prevConsultation.had && (
          <div className="grid grid-cols-2 gap-3 mt-2">
            <Field label="Qui ?">
              <Input
                value={prevConsultation.who ?? ''}
                placeholder="Prénom Nom"
                onChange={(e) => onChange('prevConsultation', { ...prevConsultation, who: e.target.value })}
              />
            </Field>
            <Field label="Où ?">
              <Input
                value={prevConsultation.where ?? ''}
                placeholder="CHU Nancy…"
                onChange={(e) => onChange('prevConsultation', { ...prevConsultation, where: e.target.value })}
              />
            </Field>
          </div>
        )}
      </Card>

      {modal && (
        <MemberModal
          member={modal.member}
          usedUnique={usedUnique}
          onSave={saveModal}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

// ─── Step 4 — Preview ─────────────────────────────────────────────────────────

function Step4({ state }) {
  const pedigree = useMemo(() => questionnaireToData(state), [state]);

  // Simple inline pedigree SVG
  const SVGPreview = () => {
    const W = 800, H = 460;
    const NR = 17;
    const GY = { 1: 60, 2: 160, 3: 270, 4: 375 };
    const inds = pedigree.individuals;
    const get  = (name) => inds.find((i) => i.name === name);
    const prob = inds.find((i) => i.proband);

    const nodesByName = Object.fromEntries(inds.map((i) => [i.name, i]));

    // Assign X positions — simple linear layout by generation
    const byGen = { 1: [], 2: [], 3: [], 4: [] };
    inds.forEach((i) => {
      if (!i.father && !i.mother) {
        if (!i.proband && !inds.some((c) => c.father === i.name || c.mother === i.name)) return;
      }
    });

    // Use the pedigree data to reconstruct positions
    const father = prob && prob.father ? get(prob.father) : null;
    const mother = prob && prob.mother ? get(prob.mother) : null;
    const pgf = father?.father ? get(father.father) : null;
    const pgm = father?.mother ? get(father.mother) : null;
    const mgf = mother?.father ? get(mother.father) : null;
    const mgm = mother?.mother ? get(mother.mother) : null;
    const siblings = inds.filter((i) => !i.proband && i.father === prob?.father && i.mother === prob?.mother);
    const children = inds.filter((i) => i.father === prob?.name || i.mother === prob?.name);
    const patUA = father ? inds.filter((i) => i.father === father.father && i.mother === father.mother && i.name !== father.name) : [];
    const matUA = mother ? inds.filter((i) => i.father === mother.father && i.mother === mother.mother && i.name !== mother.name) : [];

    const G = 58;
    const CX = W / 2;

    const nodeEl = (x, y, ind, isProband) => {
      if (!ind || x < 10 || x > W - 10) return null;
      const aff = ind.conditions?.length > 0;
      const fill  = aff ? '#B91C1C' : '#fff';
      const stroke = aff ? '#B91C1C' : '#0B1D32';
      const dec   = ind.status === 1;
      return (
        <g key={ind.name}>
          {ind.sex === 'M'
            ? <rect x={x - NR} y={y - NR} width={NR * 2} height={NR * 2} fill={fill} stroke={stroke} strokeWidth={2} rx={2} />
            : ind.sex === 'F'
            ? <circle cx={x} cy={y} r={NR} fill={fill} stroke={stroke} strokeWidth={2} />
            : <polygon points={`${x},${y - NR} ${x + NR},${y} ${x},${y + NR} ${x - NR},${y}`} fill={fill} stroke={stroke} strokeWidth={2} />
          }
          {dec && <line x1={x - NR} y1={y + NR} x2={x + NR} y2={y - NR} stroke="#94a3b8" strokeWidth={1.5} />}
          {isProband && <polygon points={`${x - NR - 14},${y + 5} ${x - NR - 3},${y} ${x - NR - 14},${y - 5}`} fill="#0B1D32" />}
          <text x={x} y={y + NR + 11} textAnchor="middle" fontSize={9} fill={isProband ? '#0B1D32' : '#64748b'} fontWeight={isProband ? 600 : 400}>{(ind.display_name ?? '').substring(0, 10)}</text>
        </g>
      );
    };

    const line = (x1, y1, x2, y2, dash) => (
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#CBD5E1" strokeWidth={1.5} strokeDasharray={dash ? '4,3' : undefined} />
    );

    const elements = [];

    // Gen I
    if (pgf && pgm) { elements.push(line(CX - 130 + NR, GY[1], CX - 80 - NR, GY[1])); }
    if (mgf && mgm) { elements.push(line(CX + 80 + NR, GY[1], CX + 130 - NR, GY[1])); }
    if (pgf) elements.push(nodeEl(CX - 130, GY[1], pgf, false));
    if (pgm) elements.push(nodeEl(CX - 80,  GY[1], pgm, false));
    if (mgf) elements.push(nodeEl(CX + 80,  GY[1], mgf, false));
    if (mgm) elements.push(nodeEl(CX + 130, GY[1], mgm, false));
    if (father && (pgf || pgm)) elements.push(line(CX - 110, GY[1] + NR, CX - 110, GY[2] - NR));
    if (mother && (mgf || mgm)) elements.push(line(CX + 110, GY[1] + NR, CX + 110, GY[2] - NR));

    // Gen II
    if (father && mother) elements.push(line(CX - 110 + NR, GY[2], CX + 110 - NR, GY[2]));
    patUA.forEach((m, i) => elements.push(nodeEl(CX - 180 - i * G, GY[2], m, false)));
    matUA.forEach((m, i) => elements.push(nodeEl(CX + 165 + i * G, GY[2], m, false)));
    if (father) elements.push(nodeEl(CX - 110, GY[2], father, false));
    if (mother) elements.push(nodeEl(CX + 110, GY[2], mother, false));

    // Gen III
    const gen3 = [prob, ...siblings].filter(Boolean);
    const gen3X = CX;
    const dy3 = GY[2] + NR + 22;
    if (father || mother) {
      elements.push(line(gen3X, GY[2] + NR, gen3X, dy3));
      if (gen3.length > 1) {
        elements.push(line(gen3X - G * (gen3.length - 1) / 2, dy3, gen3X + G * (gen3.length - 1) / 2, dy3));
      }
    }
    gen3.forEach((m, i) => {
      const x = gen3X + (i - (gen3.length - 1) / 2) * G;
      if (father || mother) elements.push(line(x, dy3, x, GY[3] - NR));
      elements.push(nodeEl(x, GY[3], m, m.proband));
    });

    // Gen IV
    if (children.length > 0) {
      const dy4 = GY[3] + NR + 22;
      elements.push(line(gen3X, GY[3] + NR, gen3X, dy4));
      if (children.length > 1) {
        elements.push(line(gen3X - G * (children.length - 1) / 2, dy4, gen3X + G * (children.length - 1) / 2, dy4));
      }
      children.forEach((m, i) => {
        const x = gen3X + (i - (children.length - 1) / 2) * G;
        elements.push(line(x, dy4, x, GY[4] - NR));
        elements.push(nodeEl(x, GY[4], m, false));
      });
    }

    // Generation labels
    const genLabels = [1, 2, 3, ...(children.length > 0 ? [4] : [])];
    const genRoman  = ['I', 'II', 'III', 'IV'];

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-slate-50">
        {genLabels.map((g, i) => (
          <text key={g} x={8} y={GY[g]} dominantBaseline="middle" fontSize={9} fill="#94a3b8" fontWeight={600} fontFamily="system-ui">{genRoman[i]}</text>
        ))}
        {/* Legend */}
        <g transform={`translate(${W - 155}, 10)`}>
          <rect width={148} height={66} rx={5} fill="white" stroke="#e2e8f0" strokeWidth={0.5} />
          <rect x={10} y={12} width={11} height={11} fill="white" stroke="#0B1D32" strokeWidth={1.5} rx={1} />
          <text x={26} y={18} fontSize={8} fill="#64748b" dominantBaseline="middle" fontFamily="system-ui">Homme non atteint</text>
          <circle cx={15} cy={32} r={6} fill="white" stroke="#0B1D32" strokeWidth={1.5} />
          <text x={26} y={32} fontSize={8} fill="#64748b" dominantBaseline="middle" fontFamily="system-ui">Femme non atteinte</text>
          <circle cx={15} cy={48} r={6} fill="#B91C1C" stroke="#B91C1C" strokeWidth={1.5} />
          <text x={26} y={48} fontSize={8} fill="#64748b" dominantBaseline="middle" fontFamily="system-ui">Cancer connu</text>
          <text x={10} y={61} fontSize={8} fill="#0B1D32" fontWeight={600} fontFamily="system-ui">← Cas index (vous)</text>
        </g>
        {elements}
      </svg>
    );
  };

  // Summary table
  const rows = [
    {
      rel: 'Vous (cas index)',
      name: `${state.patientInfo.fn ?? ''} ${state.patientInfo.ln ?? ''}`.trim() || '—',
      sex: state.patientInfo.sex,
      yob: state.patientInfo.dob ? state.patientInfo.dob.substring(0, 4) : '—',
      status: 'En vie',
      cancers: state.myCancers.filter((c) => c.type),
    },
    ...state.family.map((m) => ({
      rel: REL_LABEL[m.rel] ?? m.rel,
      name: m.name || '—',
      sex: m.sex,
      yob: m.yob || '—',
      status: m.deceased ? `✝${m.ageAtDeath ? ` ${m.ageAtDeath} ans` : ''}` : 'En vie',
      cancers: m.cancers.filter((c) => c.type),
    })),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">Aperçu de votre arbre généalogique</h2>
        <p className="text-sm text-slate-500 mt-1">
          Vérifiez les informations avant de continuer. Retournez aux étapes précédentes si nécessaire.
        </p>
      </div>

      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-4">Arbre (aperçu simplifié)</div>
        <SVGPreview />
        <p className="text-xs text-slate-400 text-center mt-2">
          Représentation simplifiée — le généticien établira l'arbre officiel lors de la consultation.
        </p>
      </Card>

      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-4">Tableau récapitulatif</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                {['Lien', 'Prénom', 'Sexe', 'Né(e)', 'Statut', 'Antécédents oncologiques'].map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={i % 2 ? 'bg-slate-50' : ''}>
                  <td className="px-3 py-2 font-medium text-teal-700 text-xs">{r.rel}</td>
                  <td className="px-3 py-2 text-slate-800">{r.name}</td>
                  <td className="px-3 py-2 text-slate-600">{r.sex === 'M' ? '♂ H' : r.sex === 'F' ? '♀ F' : '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{r.yob}</td>
                  <td className="px-3 py-2 text-slate-600 text-xs">{r.status}</td>
                  <td className="px-3 py-2">
                    {r.cancers.length > 0
                      ? r.cancers.map((c, j) => (
                          <span key={j} className="inline-block mr-1 mb-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 px-2 py-0.5 text-xs">
                            {c.type}{c.age ? ` (${c.age} ans)` : ''}
                          </span>
                        ))
                      : <span className="text-slate-400 text-xs">Aucun</span>
                    }
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ─── Step 5 — Download / Send ─────────────────────────────────────────────────

function Step5({ state, onChange }) {
  const { sendInfo = {}, patientInfo = {} } = state;
  const set = (k, v) => onChange('sendInfo', { ...sendInfo, [k]: v });

  const [centreStatus, setCentreStatus] = useState(null); // null | 'checking' | 'valid' | 'invalid'
  const [centreName,   setCentreName]   = useState('');
  const [sending,      setSending]      = useState(false);
  const [sent,         setSent]         = useState(false);
  const [sendError,    setSendError]    = useState('');
  const [dlErrors,     setDlErrors]     = useState([]);

  const pedigree = useMemo(() => questionnaireToData(state), [state]);
  const filename = `pedigree_${pedigree.familyId}.json`;

  // Centre code validation (debounced effect via onBlur)
  const checkCentre = useCallback(async () => {
    const code = sendInfo.centreCode?.trim();
    if (!code || code.length < 4) { setCentreStatus(null); return; }
    setCentreStatus('checking');
    const result = await validateCentreCode(code);
    if (result.valid) {
      setCentreStatus('valid');
      setCentreName(result.centreName ?? '');
      if (result.doctorName && !sendInfo.doctorName) set('doctorName', result.doctorName);
    } else {
      setCentreStatus('invalid');
      setCentreName('');
    }
  }, [sendInfo.centreCode]);

  const handleDownload = () => {
    const errors = validateQuestionnaire(state);
    if (errors.length > 0) { setDlErrors(errors); return; }
    setDlErrors([]);
    downloadPedigreeJSON(pedigree, filename);
  };

  const handleSend = async () => {
    const errors = validateForSend(state);
    if (errors.length > 0) { setDlErrors(errors); return; }
    setDlErrors([]);
    setSending(true);
    setSendError('');
    try {
      await submitToCentre(state);
      setSent(true);
    } catch (e) {
      setSendError(e.message ?? 'Une erreur est survenue. Veuillez réessayer.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center text-center py-10 gap-4">
        <div className="w-16 h-16 rounded-full bg-teal-100 flex items-center justify-center text-3xl">✅</div>
        <h2 className="text-2xl font-semibold text-teal-700">Questionnaire envoyé !</h2>
        <p className="text-slate-500 max-w-sm leading-relaxed">
          Votre médecin a bien reçu votre questionnaire. Il le consultera avant votre rendez-vous.
        </p>
        <Card className="text-left !p-5 mt-2">
          <div className="text-xs text-slate-500 mb-0.5">Envoyé à</div>
          <div className="font-semibold text-slate-800">Dr {sendInfo.doctorName}</div>
          {centreName && <div className="text-sm text-slate-500 mt-0.5">{centreName}</div>}
          <div className="text-xs text-slate-400 mt-1">Code centre : {sendInfo.centreCode}</div>
        </Card>
        <p className="text-xs text-slate-400 mt-2">
          Vous pouvez aussi télécharger votre questionnaire ci-dessous pour en garder une copie.
        </p>
        <Btn variant="outline" onClick={handleDownload}>⬇ Télécharger le fichier JSON</Btn>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          {STATIC ? 'Télécharger votre questionnaire' : 'Envoyer à votre médecin'}
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          {STATIC
            ? 'Vérifiez vos coordonnées, puis téléchargez le fichier et transmettez-le à votre médecin, de la façon convenue avec le service de génétique.'
            : 'Indiquez vos coordonnées et les informations transmises par le secrétariat de génétique clinique.'}
        </p>
      </div>

      {/* Patient identity confirmation */}
      <Card>
        <div className="text-sm font-semibold text-slate-700 mb-4">Vos coordonnées</div>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Prénom *">
            <Input value={sendInfo.fn ?? patientInfo.fn ?? ''} onChange={(e) => set('fn', e.target.value)} />
          </Field>
          <Field label="Nom *">
            <Input value={sendInfo.ln ?? patientInfo.ln ?? ''} onChange={(e) => set('ln', e.target.value)} />
          </Field>
          <Field label="Date de naissance *">
            <Input type="date" value={sendInfo.dob ?? patientInfo.dob ?? ''} onChange={(e) => set('dob', e.target.value)} />
          </Field>
        </div>
      </Card>

      {/* Centre + doctor (sending needs the backend: absent from the static build) */}
      {!STATIC && <Card>
        <div className="text-sm font-semibold text-slate-700 mb-1">Informations du service de génétique</div>
        <p className="text-xs text-slate-500 mb-4">
          Ces informations vous ont été transmises par le secrétariat de génétique clinique lors de la prise de rendez-vous.
        </p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nom du médecin *" hint="Ex : Dr Martin">
            <Input
              value={sendInfo.doctorName ?? ''}
              placeholder="Dr Martin"
              onChange={(e) => set('doctorName', e.target.value)}
            />
          </Field>
          <Field
            label="Code du centre *"
            hint={
              centreStatus === 'checking' ? 'Vérification…'
              : centreStatus === 'valid'   ? `✓ ${centreName || 'Centre reconnu'}`
              : centreStatus === 'invalid' ? '✗ Code non reconnu — vérifiez avec le secrétariat'
              : 'Fourni par le secrétariat de génétique'
            }
          >
            <Input
              value={sendInfo.centreCode ?? ''}
              placeholder="Ex : CHRU2024"
              onChange={(e) => set('centreCode', e.target.value.toUpperCase())}
              onBlur={checkCentre}
              className={
                centreStatus === 'valid'   ? '!border-teal-400 !ring-teal-100'
                : centreStatus === 'invalid' ? '!border-red-400 !ring-red-100'
                : ''
              }
            />
          </Field>
        </div>
      </Card>}

      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          ['Membres renseignés', state.family.length],
          ['Cancers (vous)', state.myCancers.filter((c) => c.type).length],
          ['Cancers (famille)', state.family.reduce((s, m) => s + m.cancers.filter((c) => c.type).length, 0)],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl bg-slate-100 px-5 py-4">
            <div className="text-xs text-slate-500 mb-1">{label}</div>
            <div className="text-2xl font-semibold text-slate-800">{val}</div>
          </div>
        ))}
      </div>

      {/* Errors */}
      {dlErrors.length > 0 && (
        <InfoBox color="red">
          <ul className="list-disc list-inside space-y-1">
            {dlErrors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </InfoBox>
      )}
      {sendError && <InfoBox color="red">{sendError}</InfoBox>}

      {/* Actions */}
      <Card className="!bg-slate-50">
        <div className="text-sm font-semibold text-slate-700 mb-1">Fichier généré</div>
        <div className="flex items-center gap-3 mb-5">
          <div className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 font-mono text-xs text-slate-600 truncate">
            {filename}
          </div>
          <Btn variant="outline" onClick={handleDownload}>
            ⬇ Télécharger
          </Btn>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Le fichier JSON est identique au format natif de l'éditeur GenoTree — votre médecin peut l'ouvrir directement.
        </p>
        {STATIC ? (
          <p className="text-xs text-slate-500">
            Rien n'est envoyé sur Internet : le questionnaire reste dans votre navigateur jusqu'au téléchargement du fichier.
          </p>
        ) : (<>
        <Btn
          variant="green"
          onClick={handleSend}
          disabled={sending || centreStatus === 'invalid'}
          className="w-full justify-center !py-3"
        >
          {sending ? 'Envoi en cours…' : `📤 Envoyer au centre ${sendInfo.centreCode ? `(${sendInfo.centreCode})` : ''}`}
        </Btn>
        <p className="text-xs text-slate-400 text-center mt-2">
          Vous pouvez télécharger le fichier en plus de l'envoyer, ou à la place si vous préférez le transmettre vous-même.
        </p>
        </>)}
      </Card>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

const INITIAL_STATE = {
  step:             1,
  patientInfo:      { fn: '', ln: '', dob: '', sex: 'F', phone: '', city: '', reasons: [] },
  myCancers:        [],
  family:           [],
  extendedFamily:   '',
  prevConsultation: { had: false, who: '', where: '' },
  // fn, ln, dob left unset: step 5 then shows the ones given at step 1 until changed.
  sendInfo:         { doctorName: '', centreCode: '' },
};

export default function PatientQuestionnaire({ onBack }) {
  const [state, setState] = useState(INITIAL_STATE);

  const update = useCallback((key, value) => {
    setState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const goTo = (n) => setState((prev) => ({ ...prev, step: n }));
  const next  = () => setState((prev) => ({ ...prev, step: Math.min(5, prev.step + 1) }));
  const prev  = () => setState((prev) => ({ ...prev, step: Math.max(1, prev.step - 1) }));

  const STEP_COMPONENTS = {
    1: <Step1 state={state} onChange={update} />,
    2: <Step2 state={state} onChange={update} />,
    3: <Step3 state={state} onChange={update} />,
    4: <Step4 state={state} />,
    5: <Step5 state={state} onChange={update} />,
  };

  return (
    <div className="flex h-screen bg-slate-100 overflow-hidden font-sans">
      <Sidebar
        step={state.step}
        totalMembers={state.family.length}
        onGo={goTo}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between px-8 py-3 bg-white border-b border-slate-200">
          <button
            onClick={() => onBack?.()}
            className="text-sm text-slate-500 hover:text-slate-800 transition flex items-center gap-1.5"
          >
            ← {navigator.language?.startsWith('fr') ? 'Accueil' : 'Home'}
          </button>
          <div className="text-xs text-slate-400">
            Étape {state.step} / {STEPS.length}
            <span className="mx-2 text-slate-200">|</span>
            <span className="font-medium text-slate-600">{STEPS[state.step - 1]?.label}</span>
          </div>
          <div className="w-24" /> {/* spacer */}
        </div>

        {/* Progress bar */}
        <div className="h-0.5 bg-slate-200">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${(state.step / STEPS.length) * 100}%`, background: '#0FB5A2' }}
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-10 py-8">
          <div className="max-w-3xl mx-auto">
            {STEP_COMPONENTS[state.step]}
          </div>
        </div>

        {/* Navigation footer */}
        <div className="bg-white border-t border-slate-200 px-10 py-4 flex items-center justify-between">
          <div>
            {state.step > 1 && (
              <Btn variant="outline" onClick={prev}>← Précédent</Btn>
            )}
          </div>
          <div>
            {state.step < 5 && (
              <Btn variant="primary" onClick={next}>
                {state.step === 4 ? 'Continuer →' : 'Suivant →'}
              </Btn>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
