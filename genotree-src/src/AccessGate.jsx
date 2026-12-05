/**
 * GenoTree — Access Gate (temporary, pre-launch)
 *
 * Simple client-side password gate to restrict access while the platform
 * is deployed on a VPS for a small group of testers. NOT a real security
 * boundary — intended only to keep the URL out of public hands.
 *
 * Configuration:
 *   - Set VITE_ACCESS_PASSWORD at build time (e.g. in a `.env` file or
 *     via the host's environment). If unset, the gate stays open in dev
 *     and refuses every attempt in production builds.
 *
 * To remove the gate later: drop this file and the wrapper in main.jsx.
 */

import React, { useState } from 'react';
import { useLanguage } from './i18n/LanguageContext.jsx';
import GenoTreeLogo from './components/GenoTreeLogo.jsx';

const T = {
  navy:       '#0B1D32',
  navyDeep:   '#06111F',
  navyMid:    '#102742',
  teal:       '#0FB5A2',
  tealBright: '#34D1B6',
  slate:      '#8FA3B8',
  slateLt:    '#C2D0DC',
  white:      '#F0F4F7',
  warn:       '#F5B445',
  card:       'rgba(255,255,255,0.04)',
  cardBorder: 'rgba(255,255,255,0.08)',
};

const STORAGE_KEY = 'genotree_access_ok';
const EXPECTED = import.meta.env.VITE_ACCESS_PASSWORD;

export default function AccessGate({ children }) {
  const { t } = useLanguage();

  const [unlocked, setUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [pwd, setPwd] = useState('');
  const [error, setError] = useState(false);

  if (unlocked) return children;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!EXPECTED) {
      setError(true);
      return;
    }
    if (pwd === EXPECTED) {
      try { sessionStorage.setItem(STORAGE_KEY, '1'); } catch { /* ignore */ }
      setUnlocked(true);
    } else {
      setError(true);
      setPwd('');
    }
  };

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
    }}>
      {/* Logo + wordmark */}
      <div style={{ textAlign: 'center', marginBottom: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
          <GenoTreeLogo size={56} variant="color" animate />
        </div>
        <h1 style={{
          fontSize: 32,
          fontWeight: 700,
          color: T.white,
          margin: '0 0 6px',
          letterSpacing: '-0.04em',
        }}>
          Geno<span style={{ color: T.teal }}>Tree</span>
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: T.slate, letterSpacing: '0.04em' }}>
          {t('access.title')}
        </p>
        <div style={{
          width: 40,
          height: 2,
          background: `linear-gradient(90deg, ${T.teal}, ${T.tealBright})`,
          borderRadius: 2,
          margin: '16px auto 0',
        }} />
      </div>

      {/* Card */}
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 380,
          background: T.card,
          border: `1px solid ${T.cardBorder}`,
          borderRadius: 16,
          padding: '28px 26px',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
        }}
      >
        <label style={{
          display: 'block',
          fontSize: 11,
          fontWeight: 600,
          color: T.slate,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          marginBottom: 10,
        }}>
          {t('access.passwordLabel')}
        </label>

        <input
          type="password"
          value={pwd}
          autoFocus
          onChange={(e) => { setPwd(e.target.value); setError(false); }}
          placeholder={t('access.passwordPlaceholder')}
          style={{
            width: '100%',
            padding: '12px 14px',
            fontSize: 15,
            color: T.white,
            background: 'rgba(0,0,0,0.25)',
            border: `1px solid ${error ? '#E5484D' : T.cardBorder}`,
            borderRadius: 10,
            outline: 'none',
            fontFamily: 'inherit',
            boxSizing: 'border-box',
            transition: 'border-color 0.15s',
          }}
        />

        {error && (
          <p style={{
            margin: '10px 0 0',
            fontSize: 12,
            color: '#E5484D',
            letterSpacing: '0.02em',
          }}>
            {t('access.passwordIncorrect')}
          </p>
        )}

        <button
          type="submit"
          style={{
            marginTop: 18,
            width: '100%',
            padding: '12px 16px',
            fontSize: 14,
            fontWeight: 600,
            color: T.navyDeep,
            background: `linear-gradient(90deg, ${T.teal}, ${T.tealBright})`,
            border: 'none',
            borderRadius: 10,
            cursor: 'pointer',
            letterSpacing: '0.02em',
            fontFamily: 'inherit',
          }}
        >
          {t('access.enter')}
        </button>

        <p style={{
          margin: '16px 0 0',
          fontSize: 11,
          color: `${T.slate}cc`,
          lineHeight: 1.55,
          textAlign: 'center',
        }}>
          {t('access.notice')}
        </p>
      </form>

      {/* Footer warning */}
      <div style={{
        marginTop: 40,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 14px',
        border: `1px solid ${T.warn}55`,
        background: `${T.warn}12`,
        borderRadius: 999,
      }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
          <path d="M12 3L22 20H2L12 3Z" stroke={T.warn} strokeWidth="2" strokeLinejoin="round"/>
          <path d="M12 10V14" stroke={T.warn} strokeWidth="2" strokeLinecap="round"/>
          <circle cx="12" cy="17" r="1" fill={T.warn}/>
        </svg>
        <span style={{
          fontSize: 12,
          fontWeight: 600,
          color: T.warn,
          letterSpacing: '0.04em',
        }}>
          {t('access.notForClinical')}
        </span>
      </div>
    </div>
  );
}
