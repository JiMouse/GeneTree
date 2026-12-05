/**
 * GenoTreeLogo.jsx
 * Abstract DNA double-helix that fans upward into a tree canopy.
 * Two intertwined strands rise from a single trunk; rungs connect them;
 * the top branches into leaf-like nodes (circles) evoking both a pedigree
 * chart and an organic tree crown.
 *
 * Props:
 *   size     – width/height in px (default 48)
 *   variant  – 'color' (navy+teal on transparent) | 'white' (mono white) | 'dark' (mono navy)
 *   animate  – gentle pulse on the leaf nodes (default false)
 */

import React from 'react';

const PALETTE = {
  navy:    '#0B1D32',
  teal:    '#0FB5A2',
  tealDk:  '#0A8E7E',
  emerald: '#34D1B6',
  slate:   '#8FA3B8',
};

export default function GenoTreeLogo({ size = 48, variant = 'color', animate = false, className = '' }) {
  const id = React.useId?.() || 'gtl';

  // Mono overrides
  const mono = variant === 'white' ? '#fff' : variant === 'dark' ? PALETTE.navy : null;
  const strandA  = mono || PALETTE.navy;
  const strandB  = mono || PALETTE.teal;
  const rung     = mono || PALETTE.slate;
  const leafFill = mono || PALETTE.teal;
  const leafAlt  = mono || PALETTE.emerald;
  const leafOpacity = mono ? 0.85 : 1;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="GenoTree logo"
    >
      {/* ── Gradient for colour variant ─────────────────────────────────── */}
      {!mono && (
        <defs>
          <linearGradient id={`${id}-gr`} x1="32" y1="58" x2="32" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={PALETTE.navy} />
            <stop offset="100%" stopColor={PALETTE.tealDk} />
          </linearGradient>
        </defs>
      )}

      {/* ── Trunk ───────────────────────────────────────────────────────── */}
      <line x1="32" y1="58" x2="32" y2="38" stroke={strandA} strokeWidth="2.4" strokeLinecap="round" />

      {/* ── Left helix strand ───────────────────────────────────────────── */}
      <path
        d="M32 38 C28 36, 22 33, 20 28 C18 23, 20 18, 22 14 C23 12, 24 10, 22 7"
        stroke={strandA}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />

      {/* ── Right helix strand ──────────────────────────────────────────── */}
      <path
        d="M32 38 C36 36, 42 33, 44 28 C46 23, 44 18, 42 14 C41 12, 40 10, 42 7"
        stroke={strandB}
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />

      {/* ── Rungs (base pairs) ──────────────────────────────────────────── */}
      <line x1="26" y1="34" x2="38" y2="34" stroke={rung} strokeWidth="1.3" strokeLinecap="round" opacity="0.5" />
      <line x1="22" y1="28" x2="42" y2="28" stroke={rung} strokeWidth="1.3" strokeLinecap="round" opacity="0.45" />
      <line x1="21" y1="22" x2="43" y2="22" stroke={rung} strokeWidth="1.3" strokeLinecap="round" opacity="0.4" />
      <line x1="23" y1="16" x2="41" y2="16" stroke={rung} strokeWidth="1.3" strokeLinecap="round" opacity="0.35" />

      {/* ── Leaf / node clusters (tree canopy + pedigree nod) ───────────── */}
      {/* Top row */}
      <circle cx="22" cy="7"  r="3.8" fill={leafFill} opacity={leafOpacity}>
        {animate && <animate attributeName="r" values="3.8;4.2;3.8" dur="3s" repeatCount="indefinite" />}
      </circle>
      <circle cx="32" cy="5"  r="4"   fill={leafAlt}  opacity={leafOpacity}>
        {animate && <animate attributeName="r" values="4;4.5;4" dur="3.4s" repeatCount="indefinite" />}
      </circle>
      <circle cx="42" cy="7"  r="3.8" fill={leafFill} opacity={leafOpacity}>
        {animate && <animate attributeName="r" values="3.8;4.2;3.8" dur="2.8s" repeatCount="indefinite" />}
      </circle>

      {/* Secondary branches */}
      <circle cx="15" cy="12" r="2.8" fill={leafAlt}  opacity={leafOpacity * 0.8} />
      <circle cx="49" cy="12" r="2.8" fill={leafAlt}  opacity={leafOpacity * 0.8} />

      {/* Tiny outer leaves */}
      <circle cx="11" cy="18" r="1.8" fill={leafFill} opacity={leafOpacity * 0.55} />
      <circle cx="53" cy="18" r="1.8" fill={leafFill} opacity={leafOpacity * 0.55} />

      {/* Branch connectors to outer leaves */}
      <line x1="22" y1="9"  x2="15" y2="12" stroke={strandA} strokeWidth="1.2" opacity="0.5" />
      <line x1="42" y1="9"  x2="49" y2="12" stroke={strandB} strokeWidth="1.2" opacity="0.5" />
      <line x1="15" y1="13" x2="11" y2="18" stroke={strandA} strokeWidth="1"   opacity="0.35" />
      <line x1="49" y1="13" x2="53" y2="18" stroke={strandB} strokeWidth="1"   opacity="0.35" />

      {/* Center top connector */}
      <line x1="25" y1="9"  x2="29" y2="7"  stroke={strandA} strokeWidth="1" opacity="0.3" />
      <line x1="39" y1="9"  x2="35" y2="7"  stroke={strandB} strokeWidth="1" opacity="0.3" />
    </svg>
  );
}

export { PALETTE };
