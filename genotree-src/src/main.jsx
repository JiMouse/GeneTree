/**
 * GenoTree — Point d'entrée
 *
 * Routage basé sur état (pas de react-router).
 * Pour ajouter un outil :
 *   1. Importer le composant
 *   2. Ajouter une entrée dans VIEWS ci-dessous
 *   3. Ajouter la carte dans HomePage.jsx (tableau TOOLS)
 */

import { StrictMode, useState, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

import { LanguageProvider } from './i18n/LanguageContext.jsx';
import { AuthProvider }     from './auth/AuthContext.jsx';
import { STATIC, STATIC_PAGES } from './config/staticMode.js';

import AccessGate           from './AccessGate.jsx';                     // Gate temporaire pré-lancement
import HomePage             from './HomePage.jsx';
import App                  from './App.jsx';                          // Interface clinicien
import PatientQuestionnaire from './PatientQuestionnaire.jsx';         // Interface patient
import BiometricPage        from './BiometricPage.jsx';                // Bilan auxologique
import PrescriptionFormsPage from './PrescriptionFormsPage.jsx';

// ─── Registre des vues ────────────────────────────────────────────────────────
//
// Chaque entrée associe un mode (string) à un composant React.
// Le composant reçoit toujours la prop `onBack` pour revenir à l'accueil.
//
// Pour ajouter un futur outil :
//   import MonOutil from './MonOutil.jsx';
//   puis ajouter : mon_outil: MonOutil
//
const VIEWS = {
  clinician:  App,
  patient:    PatientQuestionnaire,
  biometric:  BiometricPage,
  forms:      PrescriptionFormsPage,
};

// ─── Racine de l'application ─────────────────────────────────────────────────

// Page that opens one tool directly (tool.html…): <div id="root" data-view="…">
const INITIAL_VIEW = document.getElementById('root')?.dataset.view || 'home';

function Root() {
  const [mode, setMode] = useState(INITIAL_VIEW);

  // Static build: each tool has its own page, so the address can be shared.
  const handleSelect = useCallback((id) => {
    if (STATIC) window.location.href = STATIC_PAGES[id] ?? 'index.html';
    else setMode(id);
  }, []);
  const handleBack = useCallback(() => {
    // Static build: every tool page (genotree/*.html) returns to GeneTree's
    // home page (/GeneTree/).
    if (STATIC) window.location.href = '../';
    else setMode('home');
  }, []);

  // Page d'accueil
  if (mode === 'home') {
    return <HomePage onSelect={handleSelect} />;
  }

  // Outil correspondant au mode
  const View = VIEWS[mode];
  if (View) {
    return <View onBack={handleBack} />;
  }

  // Fallback : mode inconnu → retour à l'accueil
  console.warn(`[GenoTree] Mode inconnu : "${mode}". Redirection vers l'accueil.`);
  setMode('home');
  return null;
}

// ─── Rendu ───────────────────────────────────────────────────────────────────

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <LanguageProvider>
        {STATIC ? (
          <Root />            // static build: public site, no gate
        ) : (
          <AccessGate>
            <Root />
          </AccessGate>
        )}
      </LanguageProvider>
    </AuthProvider>
  </StrictMode>,
);
