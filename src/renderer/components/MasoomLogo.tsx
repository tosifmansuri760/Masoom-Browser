import React from 'react';

export const MasoomLogo: React.FC<{ size?: number }> = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 128 128" fill="none" aria-label="Masoom Logo">
    <defs>
      <linearGradient id="masoomLogoGrad" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38BDF8" />
        <stop offset="55%" stopColor="#6366F1" />
        <stop offset="100%" stopColor="#8B5CF6" />
      </linearGradient>
    </defs>
    <rect x="8" y="8" width="112" height="112" rx="28" fill="url(#masoomLogoGrad)" />
    <path
      d="M64 24L96 38V62C96 82.5 82.3 99.6 64 106C45.7 99.6 32 82.5 32 62V38L64 24Z"
      fill="#0B1120"
      fillOpacity="0.88"
    />
    <path
      d="M44 74V50L64 64L84 50V74"
      stroke="#E0E7FF"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="64" cy="43" r="4.5" fill="#38BDF8" />
  </svg>
);
