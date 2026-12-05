/**
 * GenoTree Design System
 * Consistent styling constants for medical pedigree visualization
 */

export const colors = {
  // Clinical palette
  primary: '#3b82f6',
  secondary: '#64748b',
  success: '#10b981',
  warning: '#f59e0b',
  error: '#ef4444',
  
  // Medical specific
  affected: '#ef4444',
  carrier: '#f59e0b',
  deceased: '#1f2937',
  proband: '#3b82f6',
  consultand: '#8b5cf6',
  
  // Condition colors (Bennett Standards)
  conditions: [
    '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', 
    '#06b6d4', '#84cc16', '#d946ef', '#f43f5e', '#64748b'
  ]
};

export const spacing = {
  pedigree: {
    nodeSize: 50,
    xSpacing: 120,
    spouseSpacing: 140,
    groupSpacing: 100,
    ySpacing: 160
  },
  ui: {
    padding: '1rem',
    margin: '0.5rem',
    gap: '0.75rem'
  }
};

export const typography = {
  fontFamily: {
    sans: ['Inter', 'Arial', 'sans-serif'],
    mono: ['JetBrains Mono', 'monospace']
  },
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem'
  }
};

export const shadows = {
  pedigree: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
  ui: '0 1px 3px 0 rgba(0, 0, 0, 0.1)'
};
