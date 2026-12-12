/**
 * GenoTree — Home Page
 * Same visual identity as GeneTree (navy menu bar, light-blue banner with an
 * italic title, white content under light-blue section headers, Bootstrap-blue
 * buttons), so the two interfaces read as one site.
 *
 * To add a tool:
 *   1. Add an object to the TOOLS array below
 *   2. Add the matching case in main.jsx (and in STATIC_PAGES, staticMode.js)
 */

import React, { useState, useEffect } from 'react';
import { useLanguage } from './i18n/LanguageContext.jsx';
import { STATIC, STATIC_PAGES } from './config/staticMode.js';

// ─── GeneTree design tokens (css/main.css, bootstrap.min.css) ─────────────────

const G = {
  navy:       '#002e5d',  // menu bar
  lightBlue:  '#dbe9f5',  // banner, section headers, menu links
  title:      '#173753',  // h1
  text:       '#333333',
  muted:      '#4a6075',
  border:     '#ccd6e0',
  primary:    '#337ab7',  // Bootstrap .btn-primary
  primaryDk:  '#2e6da4',
  primaryHov: '#286090',
  tint:       '#f2f6fa',
  font:       '"Helvetica Neue", Helvetica, Arial, sans-serif',
};

// GeneTree pages, relative to genotree/ (the GeneTree site root is one level up).
const GENETREE = STATIC ? '../' : '/GeneTree/';

// ─── Tool definitions ─────────────────────────────────────────────────────────

const TOOLS = [
  {
    id: 'clinician',
    icon: (
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
        <rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
        <circle cx="19.5" cy="6.5" r="3.5" stroke="currentColor" strokeWidth="1.8"/>
        <path d="M10 6.5H16M13 6.5V13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
        <rect x="9.5" y="13" width="7" height="7" rx="1" stroke="currentColor" strokeWidth="1.8"/>
        <path d="M18.5 29.5L19.4 25.6L27.2 17.8C27.9 17.1 29 17.1 29.7 17.8C30.4 18.5 30.4 19.6 29.7 20.3L21.9 28.1Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
        <path d="M25.6 19.4L28.1 21.9" stroke="currentColor" strokeWidth="1.8"/>
      </svg>
    ),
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
    available: true,
  },
];

// ─── Menu bar (same as GeneTree's) ────────────────────────────────────────────

// Bootstrap's breakpoint: below 768 px, GeneTree folds its menu behind a ☰ button.
const NARROW = '(max-width: 767px)';

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const onChange = (e) => setNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

function MenuBar() {
  const { lang, switchLang, t } = useLanguage();
  const narrow = useNarrow();
  const [langOpen, setLangOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const flag = (l) => `${GENETREE}data/images/${l === 'fr' ? 'fr' : 'eng'}.svg`;
  const links = [
    { href: GENETREE,                         label: t('home.nav.home'), icon: '⌂' },
    { href: `${GENETREE}tool.html`,         label: t('home.nav.tool') },
    { href: `${GENETREE}docs/patient.html`,  label: t('home.nav.patient') },
    { href: 'tool.html',                      label: t('home.nav.genotree'), current: true },
    { href: `${GENETREE}docs/guide.html`,    label: t('home.nav.guide'), icon: 'ℹ' },
    { href: `${GENETREE}docs/about.html`,    label: t('home.nav.about') },
  ];

  const langMenu = (
    <div style={{ position: 'relative', padding: narrow ? '5px 0' : 0 }}>
      <button
        type="button"
        onClick={() => setLangOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={langOpen}
        style={{ background: G.navy, color: G.lightBlue, border: 0, padding: '6px 12px', fontSize: 14, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontFamily: G.font }}
      >
        <img src={flag(lang)} alt="" width={20} height={14} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        {lang === 'fr' ? 'Fr' : 'Eng'} <span style={{ fontSize: 9 }}>▼</span>
      </button>
      {langOpen && (
        <div style={{ position: narrow ? 'static' : 'absolute', top: '100%', left: 0, background: G.navy, padding: 5, zIndex: 10, minWidth: '100%', borderRadius: 4, boxShadow: narrow ? 'none' : '0 6px 12px rgba(0,0,0,.175)' }}>
          {['fr', 'en'].map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => { switchLang(l); setLangOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: 5, width: '100%', background: G.navy, color: G.lightBlue, border: 0, padding: '6px 12px', fontSize: 14, cursor: 'pointer', fontFamily: G.font }}
            >
              <img src={flag(l)} alt="" width={20} height={14} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              {l === 'fr' ? 'Fr' : 'Eng'}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const linkList = (
    <ul style={{ display: 'flex', flexDirection: narrow ? 'column' : 'row', flexWrap: 'wrap', listStyle: 'none', margin: 0, padding: 0 }}>
      {links.map((l) => (
        <li key={l.href}>
          <a
            href={l.href}
            aria-current={l.current ? 'page' : undefined}
            style={{
              display: 'block', padding: narrow ? '10px 15px' : '15px', lineHeight: '20px', fontSize: 14,
              color: G.lightBlue, textDecoration: 'none',
              background: l.current ? 'rgba(219,233,245,0.12)' : 'transparent',
            }}
          >
            {l.icon && <span aria-hidden="true">{l.icon}&nbsp;&nbsp;</span>}
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );

  if (narrow) {
    return (
      <nav style={{ flexShrink: 0, background: G.navy }}>
        <div style={{ height: 50, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '0 15px' }}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="genotree-menu"
            aria-label="Navigation"
            style={{ background: 'transparent', border: `1px solid ${G.lightBlue}`, borderRadius: 4, padding: '9px 10px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 4 }}
          >
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ display: 'block', width: 22, height: 2, borderRadius: 1, background: G.lightBlue }} />
            ))}
          </button>
        </div>
        {menuOpen && (
          <div id="genotree-menu" style={{ borderTop: `1px solid ${G.lightBlue}`, padding: '5px 0 10px' }}>
            {langMenu}
            {linkList}
          </div>
        )}
      </nav>
    );
  }

  return (
    <nav style={{ flexShrink: 0, background: G.navy, minHeight: 50, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '0 15px 0 30px' }}>
      {langMenu}
      {linkList}
    </nav>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

const container = { maxWidth: 1170, margin: '0 auto', padding: '0 15px', boxSizing: 'border-box', width: '100%' };

export default function HomePage({ onSelect }) {
  const { t } = useLanguage();
  const [hovered, setHovered] = useState(null);
  const tools = TOOLS.filter((tool) => !STATIC || tool.id in STATIC_PAGES);

  return (
    // height + overflowY: the page scrolls here, because index.css stops html/body/#root from scrolling
    // A column flex box of fixed height shrinks its children: the menu bar, banner and
    // footer have flexShrink: 0, or the menu bar's wrapped links are cut off on phones.
    <div style={{ height: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch', display: 'flex', flexDirection: 'column', background: '#fff', color: G.text, fontFamily: G.font, fontSize: 14, lineHeight: 1.42857, textAlign: 'left' }}>
      <MenuBar />

      {/* Banner (GeneTree's .jumbotron) */}
      <header style={{ flexShrink: 0, background: G.lightBlue, padding: '48px 0' }}>
        <div style={{ ...container, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 20, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 600px' }}>
            <h1 style={{ fontStyle: 'italic', fontSize: 'clamp(40px, 8vw, 63px)', fontWeight: 500, color: G.text, margin: 0, lineHeight: 1.1 }}>
              GenoTree
            </h1>
            <p style={{ fontSize: 'clamp(17px, 2.5vw, 21px)', fontWeight: 200, margin: '20px 0 0', maxWidth: 900 }}>
              {t('home.lead')}
            </p>
          </div>
          <a
            href="https://github.com/JiMouse/GeneTree/"
            style={{ background: G.primary, border: `1px solid ${G.primaryDk}`, color: '#fff', padding: '10px 16px', fontSize: 18, borderRadius: 6, textDecoration: 'none', lineHeight: 1.33 }}
          >
            GitHub
          </a>
        </div>
      </header>

      <main style={{ ...container, padding: '30px 15px 40px', flex: 1 }}>
        {/* Section header (as "Table" on GeneTree's page) */}
        <h2 style={{ background: G.lightBlue, margin: '0 0 20px', padding: '10px 15px', fontSize: 24, fontWeight: 500, color: G.text }}>
          {t('home.choose')}
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
          {tools.map((tool) => {
            const isHover = hovered === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => tool.available && onSelect(tool.id)}
                onMouseEnter={() => setHovered(tool.id)}
                onMouseLeave={() => setHovered(null)}
                disabled={!tool.available}
                style={{
                  textAlign: 'left', font: 'inherit', color: 'inherit',
                  background: '#fff',
                  border: `1px solid ${isHover ? G.primary : G.border}`,
                  borderRadius: 4,
                  padding: 20,
                  display: 'flex', flexDirection: 'column', gap: 12,
                  cursor: tool.available ? 'pointer' : 'default',
                  boxShadow: isHover ? '0 2px 8px rgba(51,122,183,0.18)' : '0 1px 1px rgba(0,0,0,0.05)',
                  transition: 'border-color .15s, box-shadow .15s',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ width: 48, height: 48, borderRadius: 4, background: G.lightBlue, color: G.primary, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {tool.icon}
                  </span>
                  <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: G.muted, background: G.tint, border: `1px solid ${G.border}`, borderRadius: 3, padding: '2px 7px' }}>
                    {t(`home.tool.${tool.id}.badge`)}
                  </span>
                </div>
                <span style={{ fontSize: 18, fontWeight: 600, color: G.title }}>
                  {t(`home.tool.${tool.id}.label`)}
                </span>
                <span style={{ flex: 1 }}>
                  {t(`home.tool.${tool.id}.desc`)}
                </span>
                <span style={{
                  alignSelf: 'flex-start',
                  background: tool.available ? (isHover ? G.primaryHov : G.primary) : '#ccc',
                  border: `1px solid ${G.primaryDk}`, color: '#fff',
                  borderRadius: 4, padding: '6px 12px',
                }}>
                  {tool.available ? `${t('home.cta.open')} →` : t('home.cta.soon')}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      <footer style={{ flexShrink: 0, textAlign: 'center', borderTop: `1px solid ${G.border}`, padding: '15px 0', color: G.muted, fontSize: 12 }}>
        {t('home.footer')}
      </footer>
    </div>
  );
}
