import React from 'react';
import { colors } from '../styles/design-system.js';

/**
 * ClinicalButton - Consistent button component for clinical interfaces
 */
export const ClinicalButton = ({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  onClick, 
  disabled = false,
  className = '',
  ...props 
}) => {
  const baseClasses = 'font-medium rounded-lg transition-all duration-200 focus:outline-none focus:ring-2';
  
  const variantClasses = {
    primary: `bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-500`,
    secondary: `bg-gray-600 hover:bg-gray-700 text-white focus:ring-gray-500`,
    success: `bg-green-600 hover:bg-green-700 text-white focus:ring-green-500`,
    warning: `bg-yellow-600 hover:bg-yellow-700 text-white focus:ring-yellow-500`,
    error: `bg-red-600 hover:bg-red-700 text-white focus:ring-red-500`,
    outline: `border-2 border-blue-600 text-blue-600 hover:bg-blue-50 focus:ring-blue-500`
  };
  
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg'
  };
  
  const classes = `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`;
  
  return (
    <button
      className={classes}
      onClick={onClick}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};

/**
 * ClinicalCard - Consistent card component for medical data
 */
export const ClinicalCard = ({ 
  children, 
  title, 
  subtitle, 
  className = '',
  padding = 'md',
  ...props 
}) => {
  const paddingClasses = {
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-6'
  };
  
  return (
    <div 
      className={`bg-white rounded-lg shadow-md border border-gray-200 ${paddingClasses[padding]} ${className}`}
      {...props}
    >
      {title && (
        <div className="mb-3">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          {subtitle && (
            <p className="text-sm text-gray-600 mt-1">{subtitle}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
};

