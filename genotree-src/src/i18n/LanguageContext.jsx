/**
 * LanguageContext.jsx
 * Provides language state, t() translation function, and browser language detection.
 * Usage: wrap app in <LanguageProvider>, consume with useLanguage().
 */

import React, { createContext, useContext, useState, useCallback } from 'react';
import { translations } from './translations.js';

const LanguageContext = createContext(null);

function detectLanguage() {
  const stored = localStorage.getItem('genotree_lang');
  if (stored === 'en' || stored === 'fr') return stored;
  // Otherwise follow GeneTree's choice (same site: localStorage "language" = fr | eng)
  const genetree = localStorage.getItem('language');
  if (genetree === 'fr') return 'fr';
  if (genetree === 'eng') return 'en';
  const browserLang = navigator.languages
    ? navigator.languages[0]
    : navigator.language;
  return browserLang?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(detectLanguage);

  const switchLang = useCallback((newLang) => {
    setLang(newLang);
    localStorage.setItem('genotree_lang', newLang);
    localStorage.setItem('language', newLang === 'fr' ? 'fr' : 'eng'); // GeneTree follows too
  }, []);

  const t = useCallback((key) => {
    return translations[lang]?.[key] ?? translations['en']?.[key] ?? key;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, switchLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
