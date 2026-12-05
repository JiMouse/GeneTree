/**
 * GenoTree — Home Page
 * Deep navy + emerald teal visual identity.
 *
 * Pour ajouter un nouvel outil :
 *   1. Ajouter un objet dans le tableau TOOLS ci-dessous
 *   2. Ajouter le cas correspondant dans main.jsx
 */

import React, { useState } from 'react';
import { useLanguage } from './i18n/LanguageContext.jsx';
import GenoTreeLogo from './components/GenoTreeLogo.jsx';
import { STATIC, STATIC_PAGES } from './config/staticMode.js';

// ─── Design tokens ────────────────────────────────────────────────────────────

const T = {
  navy:       '#0B1D32',
  navyDeep:   '#06111F',
  navyMid:    '#102742',
  teal:       '#0FB5A2',
  tealBright: '#34D1B6',
  tealDim:    '#0A8E7E',
  slate:      '#8FA3B8',
  slateLt:    '#C2D0DC',
  white:      '#F0F4F7',
  card:       'rgba(255,255,255,0.04)',
  cardBorder: 'rgba(255,255,255,0.08)',
  cardHover:  'rgba(255,255,255,0.08)',
};

// ─── Tool definitions ─────────────────────────────────────────────────────────

const TOOLS = [
  {
    id: 'clinician',
    icon: (
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
        <rect x="4" y="10" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.8"/>
        <circle cx="9" cy="24" r="5" stroke="currentColor" strokeWidth="1.8"/>
        <rect x="18" y="4" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.8"/>
        <circle cx="23" cy="24" r="5" stroke="currentColor" strokeWidth="1.8"/>
        <line x1="9" y1="10" x2="9" y2="5" stroke="currentColor" strokeWidth="1.8"/>
        <line x1="9" y1="5" x2="23" y2="5" stroke="currentColor" strokeWidth="1.8"/>
        <line x1="23" y1="14" x2="23" y2="19" stroke="currentColor" strokeWidth="1.8"/>
      </svg>
    ),
    accent: T.teal,
    available: true,
  },
  {
    id: 'patient',
    icon: (
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
        <path d="M16 4C18.2 4 20 5.8 20 8C20 10.2 18.2 12 16 12C13.8 12 12 10.2 12 8C12 5.8 13.8 4 16 4Z" stroke="currentColor" strokeWidth="1.8"/>
        <path d="M8 28C8 22.5 11.6 18 16 18C20.4 18 24 22.5 24 28" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <path d="M4 14H10M7 11V17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      </svg>
    ),
    accent: T.tealBright,
    available: true,
  },
  {
    id: 'biometric',
    icon: (
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
        <path d="M6 26V8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <path d="M6 26H28" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <path d="M10 22C12 18 14 12 17 10C20 8 23 9 26 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
        <path d="M10 24C12 22 14 19 17 17C20 15 23 16 26 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="3 2" fill="none"/>
        <circle cx="17" cy="10" r="2.5" fill="currentColor" opacity="0.7"/>
      </svg>
    ),
    accent: T.tealDim,
    available: true,
  },
  {
    id: 'forms',
    icon: (
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
        <rect x="6" y="4" width="20" height="24" rx="2" stroke="currentColor" strokeWidth="1.8"/>
        <line x1="11" y1="11" x2="21" y2="11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <line x1="11" y1="16" x2="21" y2="16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <line x1="11" y1="21" x2="17" y2="21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      </svg>
    ),
    accent: T.tealBright,
    available: true,
  },
];

// ─── Floating DNA dots background ─────────────────────────────────────────────

function DnaBackground() {
  // Decorative double-helix dots rendered absolutely behind content
  const dots = [];
  for (let i = 0; i < 18; i++) {
    const y = 5 + (i / 18) * 90;
    const phase = (i / 18) * Math.PI * 2;
    const x1 = 50 + Math.sin(phase) * 18;
    const x2 = 50 - Math.sin(phase) * 18;
    const r = 2.5 + Math.cos(phase) * 1.2;
    const opacity = 0.04 + Math.abs(Math.cos(phase)) * 0.06;
    dots.push(
      <circle key={`a${i}`} cx={`${x1}%`} cy={`${y}%`} r={r} fill={T.teal} opacity={opacity} />,
      <circle key={`b${i}`} cx={`${x2}%`} cy={`${y}%`} r={r} fill={T.tealBright} opacity={opacity * 0.7} />,
    );
    // Rungs
    if (i % 2 === 0) {
      dots.push(
        <line key={`r${i}`} x1={`${x1}%`} y1={`${y}%`} x2={`${x2}%`} y2={`${y}%`}
          stroke={T.slate} strokeWidth="0.5" opacity={opacity * 0.5} />
      );
    }
  }
  return (
    <svg
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      xmlns="http://www.w3.org/2000/svg"
    >
      {dots}
    </svg>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function HomePage({ onSelect }) {
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(null);

  const subtitle = t('home.subtitle');
  const chooseLabel = t('home.choose');

  return (
    <div style={{
      minHeight: '100vh',
      background: `linear-gradient(165deg, ${T.navyDeep} 0%, ${T.navy} 40%, ${T.navyMid} 100%)`,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '40px 24px',
      fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      position: 'relative',
      overflow: 'auto',
    }}>
      <DnaBackground />

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div style={{ textAlign: 'center', marginBottom: 52, position: 'relative', zIndex: 1 }}>
        {/* Logo mark */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 20,
        }}>
          <GenoTreeLogo size={64} variant="color" animate />
        </div>

        {/* Wordmark */}
        <h1 style={{
          fontSize: 38,
          fontWeight: 700,
          color: T.white,
          margin: '0 0 6px',
          letterSpacing: '-0.04em',
          lineHeight: 1.1,
        }}>
          Geno<span style={{ color: T.teal }}>Tree</span>
        </h1>

        <p style={{
          margin: 0,
          fontSize: 14,
          color: T.slate,
          letterSpacing: '0.04em',
          fontWeight: 400,
        }}>
          {subtitle}
        </p>

        {/* Accent line */}
        <div style={{
          width: 48,
          height: 2,
          background: `linear-gradient(90deg, ${T.teal}, ${T.tealBright})`,
          borderRadius: 2,
          margin: '20px auto 0',
        }} />
      </div>

      {/* ── Section label ───────────────────────────────────────────────── */}
      <p style={{
        fontSize: 11,
        fontWeight: 600,
        color: T.slate,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        margin: '0 0 20px',
        position: 'relative',
        zIndex: 1,
      }}>
        {chooseLabel}
      </p>

      {/* ── Tool cards ──────────────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 16,
        width: '100%',
        maxWidth: 960,
        position: 'relative',
        zIndex: 1,
      }}>
        {TOOLS.filter((tool) => !STATIC || tool.id in STATIC_PAGES).map((tool) => {
          const label = t(`home.tool.${tool.id}.label`);
          const desc  = t(`home.tool.${tool.id}.desc`);
          const badge = t(`home.tool.${tool.id}.badge`);
          const isHov = hovered === tool.id;

          return (
            <button
              key={tool.id}
              disabled={!tool.available}
              onClick={() => tool.available && onSelect(tool.id)}
              onMouseEnter={() => setHovered(tool.id)}
              onMouseLeave={() => setHovered(null)}
              style={{
                background: isHov ? T.cardHover : T.card,
                border: `1px solid ${isHov ? tool.accent + '55' : T.cardBorder}`,
                borderRadius: 16,
                padding: '28px 26px',
                textAlign: 'left',
                cursor: tool.available ? 'pointer' : 'default',
                opacity: tool.available ? 1 : 0.45,
                transition: 'all 0.22s ease',
                transform: isHov && tool.available ? 'translateY(-3px)' : 'none',
                boxShadow: isHov && tool.available
                  ? `0 8px 32px rgba(15,181,162,0.12), 0 0 0 1px ${tool.accent}22`
                  : 'none',
                display: 'flex',
                flexDirection: 'column',
                gap: 0,
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
              }}
            >
              {/* Icon + Badge */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: `${tool.accent}15`,
                  color: tool.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  {tool.icon}
                </div>
                <span style={{
                  fontSize: 10,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: tool.accent,
                  background: `${tool.accent}15`,
                  padding: '3px 8px',
                  borderRadius: 6,
                }}>
                  {badge}
                </span>
              </div>

              {/* Title */}
              <div style={{
                fontSize: 17,
                fontWeight: 600,
                color: T.white,
                marginBottom: 8,
                letterSpacing: '-0.01em',
              }}>
                {label}
              </div>

              {/* Description */}
              <div style={{
                fontSize: 13,
                color: T.slateLt,
                lineHeight: 1.65,
                marginBottom: 22,
                flexGrow: 1,
              }}>
                {desc}
              </div>

              {/* CTA */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                fontWeight: 600,
                color: tool.available ? tool.accent : T.slate,
                transition: 'gap 0.2s',
                ...(isHov ? { gap: 10 } : {}),
              }}>
                {tool.available ? t('home.cta.open') : t('home.cta.soon')}
                {tool.available && (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M3 7H11M8 4L11 7L8 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <p style={{
        marginTop: 56,
        fontSize: 11,
        color: `${T.slate}99`,
        textAlign: 'center',
        letterSpacing: '0.03em',
        position: 'relative',
        zIndex: 1,
      }}>
        {t('home.footer')}
      </p>
      {STATIC && (
        <a
          href="../index.html"
          style={{ marginTop: 14, fontSize: 12, color: T.teal, position: 'relative', zIndex: 1 }}
        >
          ← GeneTree
        </a>
      )}
    </div>
  );
}
