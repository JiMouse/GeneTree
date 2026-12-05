/**
 * BiometricPage.jsx
 * Standalone page wrapper for the Biometric Growth Tool.
 * Used when launched from the HomePage (not as an overlay inside the pedigree editor).
 */

import BiometricTool from './components/BiometricTool.jsx';

export default function BiometricPage({ onBack }) {
  return <BiometricTool onClose={onBack} />;
}
