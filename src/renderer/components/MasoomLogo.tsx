import React from 'react';

export const MasoomLogo: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Masoom Logo"
  >
    <circle cx="32" cy="32" r="30" fill="#25282e" stroke="#3a3f47" strokeWidth="2" />
    {/* Explorer hat brim & crown */}
    <path d="M20 24 C21 15 43 15 44 24 Z" fill="#1c1e21" stroke="#9ca3af" strokeWidth="1.6" />
    <ellipse cx="32" cy="24" rx="16" ry="3.2" fill="#141517" stroke="#9ca3af" strokeWidth="1.4" />
    <rect x="28" y="19" width="8" height="2.6" rx="1" fill="#d97706" />
    {/* Friendly face + glasses */}
    <circle cx="32" cy="33" r="11" fill="#f3f4f6" />
    <circle cx="27.5" cy="33" r="3.4" stroke="#1f2937" strokeWidth="1.5" />
    <circle cx="36.5" cy="33" r="3.4" stroke="#1f2937" strokeWidth="1.5" />
    <line x1="30.9" y1="33" x2="33.1" y2="33" stroke="#1f2937" strokeWidth="1.5" />
    <circle cx="27.5" cy="33" r="1.1" fill="#141517" />
    <circle cx="36.5" cy="33" r="1.1" fill="#141517" />
    <path d="M29 38.5 Q32 41 35 38.5" stroke="#141517" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    {/* Subtle M collar badge */}
    <path d="M21 48 C23 43 41 43 43 48" stroke="#9ca3af" strokeWidth="1.5" fill="none" />
    <text x="32" y="54" textAnchor="middle" fill="#e5e7eb" fontFamily="system-ui, sans-serif" fontSize="9" fontWeight="700">
      M
    </text>
  </svg>
);
