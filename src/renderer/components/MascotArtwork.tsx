import React from 'react';

export const MascotArtwork: React.FC<{ width?: number }> = ({ width = 240 }) => (
  <svg
    width={width}
    height={Math.round((width * 150) / 260)}
    viewBox="0 0 260 150"
    fill="none"
    aria-label="Masoom Explorer Mascot"
  >
    <ellipse cx="130" cy="134" rx="74" ry="8" fill="var(--bg-chrome)" opacity="0.7" />
    <path d="M36 52 L68 40 L52 64 Z" fill="var(--bg-hover)" stroke="var(--text-muted)" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M36 52 L54 54 L52 64" stroke="var(--text-muted)" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M22 68 Q30 62 38 64" stroke="var(--border)" strokeWidth="1.5" strokeDasharray="3 3" strokeLinecap="round" />

    <circle cx="58" cy="112" r="14" fill="var(--bg-chrome)" stroke="var(--text-muted)" strokeWidth="1.6" />
    <circle cx="58" cy="112" r="9.5" stroke="var(--border)" strokeWidth="1.2" />
    <polygon points="58,104 61,112 58,120 55,112" fill="var(--text)" />
    <polygon points="58,104 61,112 55,112" fill="#d97706" />

    <g transform="translate(190 96) rotate(-18)">
      <rect x="0" y="6" width="28" height="9" rx="3" fill="var(--bg-hover)" stroke="var(--text-muted)" strokeWidth="1.6" />
      <rect x="24" y="4.5" width="10" height="12" rx="2.5" fill="var(--bg-chrome)" stroke="var(--text)" strokeWidth="1.6" />
      <line x1="10" y1="15" x2="4" y2="30" stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" />
      <line x1="16" y1="15" x2="22" y2="30" stroke="var(--text-muted)" strokeWidth="1.8" strokeLinecap="round" />
    </g>

    <path
      d="M98 92 C98 78 162 78 162 92 L166 126 C166 129 163 132 159 132 L101 132 C97 132 94 129 94 126 Z"
      fill="var(--bg-hover)"
      stroke="var(--text-muted)"
      strokeWidth="1.8"
    />
    <path d="M114 86 L130 98 L146 86" fill="var(--bg-chrome)" stroke="var(--text)" strokeWidth="1.6" strokeLinejoin="round" />
    <text x="130" y="116" textAnchor="middle" fill="var(--text)" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="700">
      M
    </text>

    <circle cx="130" cy="60" r="26" fill="#f3f4f6" stroke="var(--border)" strokeWidth="2" />
    <path d="M104 48 C106 30 154 30 156 48 Z" fill="#25282e" stroke="#9ca3af" strokeWidth="1.8" />
    <ellipse cx="130" cy="48" rx="34" ry="6" fill="#1c1e21" stroke="#9ca3af" strokeWidth="1.8" />
    <rect x="122" y="38" width="16" height="5" rx="2" fill="#d97706" />

    <circle cx="119" cy="62" r="8" fill="#141517" fillOpacity="0.08" stroke="#1f2937" strokeWidth="2" />
    <circle cx="141" cy="62" r="8" fill="#141517" fillOpacity="0.08" stroke="#1f2937" strokeWidth="2" />
    <line x1="127" y1="62" x2="133" y2="62" stroke="#1f2937" strokeWidth="2" />

    <circle cx="119" cy="62" r="2.2" fill="#141517" />
    <circle cx="141" cy="62" r="2.2" fill="#141517" />
    <path d="M123 73 Q130 78 137 73" stroke="#141517" strokeWidth="2" strokeLinecap="round" fill="none" />
  </svg>
);
