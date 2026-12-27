import React, { useState } from 'react';
import type { ReaderArticle } from '@shared/types';

type ReaderFont = 'serif' | 'sans' | 'mono';
type ReaderTheme = 'light' | 'sepia' | 'dark';

const FONT_FAMILIES: Record<ReaderFont, string> = {
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, monospace'
};

const READER_THEMES: Record<ReaderTheme, { bg: string; fg: string; muted: string }> = {
  light: { bg: '#ffffff', fg: '#1e293b', muted: '#64748b' },
  sepia: { bg: '#f4ecd8', fg: '#433422', muted: '#7c6a53' },
  dark: { bg: '#0f172a', fg: '#e2e8f0', muted: '#94a3b8' }
};

export const ReaderOverlay: React.FC<{
  article: ReaderArticle;
  onExit: () => void;
}> = ({ article, onExit }) => {
  const [font, setFont] = useState<ReaderFont>('serif');
  const [fontSize, setFontSize] = useState(18);
  const [lineWidth, setLineWidth] = useState(720);
  const [theme, setTheme] = useState<ReaderTheme>('dark');

  const palette = READER_THEMES[theme];

  return (
    <div style={{ minHeight: '100%', background: palette.bg, color: palette.fg, padding: '24px 20px 64px' }}>
      <div
        style={{
          maxWidth: lineWidth,
          margin: '0 auto 24px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: 14,
          borderBottom: '1px solid rgba(148,163,184,0.25)'
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={font}
            onChange={(e) => setFont(e.target.value as ReaderFont)}
            style={{ padding: '4px 8px', borderRadius: 6 }}
          >
            <option value="serif">Serif</option>
            <option value="sans">Sans-Serif</option>
            <option value="mono">Monospace</option>
          </select>
          <button className="btn-secondary" onClick={() => setFontSize((s) => Math.max(13, s - 2))}>A-</button>
          <span style={{ fontSize: 12 }}>{fontSize}px</span>
          <button className="btn-secondary" onClick={() => setFontSize((s) => Math.min(28, s + 2))}>A+</button>
          <select
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            style={{ padding: '4px 8px', borderRadius: 6 }}
          >
            <option value={580}>Narrow</option>
            <option value={720}>Medium</option>
            <option value={880}>Wide</option>
          </select>
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as ReaderTheme)}
            style={{ padding: '4px 8px', borderRadius: 6 }}
          >
            <option value="light">Light</option>
            <option value="sepia">Sepia</option>
            <option value="dark">Dark</option>
          </select>
        </div>
        <button className="btn-secondary" onClick={onExit}>
          Exit Reader Mode
        </button>
      </div>

      <article style={{ maxWidth: lineWidth, margin: '0 auto', fontFamily: FONT_FAMILIES[font], fontSize, lineHeight: 1.75 }}>
        {article.siteName && <div style={{ color: palette.muted, fontSize: 13, marginBottom: 6 }}>{article.siteName}</div>}
        <h1 style={{ fontSize: Math.round(fontSize * 1.75), lineHeight: 1.25, margin: '0 0 10px' }}>{article.title}</h1>
        {article.byline && <p style={{ color: palette.muted, fontSize: 14, marginBottom: 24 }}>{article.byline}</p>}
        <div dangerouslySetInnerHTML={{ __html: article.content }} />
      </article>
    </div>
  );
};
