import React, { useEffect, useState } from 'react';
import type {
  AdblockStats,
  DailyRotationItem,
  FestivalPreset,
  HistoryItem,
  NewTabShortcut,
  RemoteConfigStatus,
  WindowMode
} from '@shared/types';
import { resolveAssetUrl } from '../components/BannerBar';
import { MascotArtwork } from '../components/MascotArtwork';
import { MasoomLogo } from '../components/MasoomLogo';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FESTIVAL_ACCENTS: Record<FestivalPreset, string | undefined> = {
  default: undefined,
  diwali: 'radial-gradient(circle at top right, rgba(245, 158, 11, 0.14), transparent 55%)',
  eid: 'radial-gradient(circle at top right, rgba(16, 185, 129, 0.14), transparent 55%)',
  christmas: 'radial-gradient(circle at top right, rgba(239, 68, 68, 0.12), transparent 55%)'
};

export const NewTabPage: React.FC<{
  mode: WindowMode;
  stats: AdblockStats;
  background: string;
  overlayOpacity?: number;
  overlayBlur?: number;
  festivalPreset?: FestivalPreset;
  greetingText?: string;
  activeDailyRotation?: DailyRotationItem | null;
  serverUrl?: string;
  showClock?: boolean;
  showShortcuts?: boolean;
  showPrivacyStats?: boolean;
  showMascot?: boolean;
  tagline?: string;
  remoteStatus?: RemoteConfigStatus;
  onNavigate: (input: string) => void;
}> = ({
  mode,
  stats,
  background,
  overlayOpacity = 0.35,
  overlayBlur = 0,
  festivalPreset = 'default',
  greetingText = '',
  activeDailyRotation = null,
  serverUrl = '',
  showClock = true,
  showShortcuts = true,
  showPrivacyStats = true,
  showMascot = true,
  tagline = 'Your friendly private browser',
  remoteStatus,
  onNavigate
}) => {
  const [query, setQuery] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [topSites, setTopSites] = useState<HistoryItem[]>([]);
  const [shortcuts, setShortcuts] = useState<NewTabShortcut[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [addingShortcut, setAddingShortcut] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    void window.masoomAPI.getShortcuts().then(setShortcuts);
    if (mode === 'normal') {
      void window.masoomAPI.getTopSites().then(setTopSites);
    }
    return () => clearInterval(timer);
  }, [mode]);

  const resolvedBg = background && background !== 'default' ? resolveAssetUrl(background, serverUrl) : undefined;
  const festivalGradient = FESTIVAL_ACCENTS[festivalPreset];

  const bgStyle: React.CSSProperties = resolvedBg
    ? { backgroundImage: `url(${resolvedBg})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : festivalGradient
      ? { backgroundImage: festivalGradient }
      : {};

  const handleSaveShortcut = async () => {
    if (!formTitle.trim() || !formUrl.trim()) return;
    if (editingId !== null) {
      setShortcuts(await window.masoomAPI.updateShortcut(editingId, formTitle.trim(), formUrl.trim()));
      setEditingId(null);
    } else {
      setShortcuts(await window.masoomAPI.addShortcut(formTitle.trim(), formUrl.trim()));
      setAddingShortcut(false);
    }
    setFormTitle('');
    setFormUrl('');
  };

  const totalBlocked = stats.totalBlockedAds + stats.totalBlockedTrackers;

  return (
    <div
      style={{
        minHeight: '100%',
        padding: '32px 24px 20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        ...bgStyle
      }}
    >
      {resolvedBg && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `rgba(20, 21, 23, ${Math.min(0.9, Math.max(0, overlayOpacity))})`,
            backdropFilter: overlayBlur > 0 ? `blur(${overlayBlur}px)` : undefined,
            pointerEvents: 'none'
          }}
        />
      )}
      <div style={{ position: 'relative', zIndex: 1, maxWidth: 720, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20, alignItems: 'center' }}>
        {greetingText && (
          <div
            className="card"
            style={{
              padding: '6px 14px',
              borderRadius: 999,
              fontSize: 12.5,
              borderColor: 'var(--accent)'
            }}
          >
            {greetingText}
          </div>
        )}

        {showMascot && (
          <div style={{ marginTop: 4 }}>
            <MascotArtwork width={220} />
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MasoomLogo size={38} />
          <div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>Masoom</h1>
            <div className="muted" style={{ fontSize: 13 }}>{tagline}</div>
          </div>
        </div>

        {showClock && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              {now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
            </div>
          </div>
        )}

        {activeDailyRotation && (
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: 560,
              padding: '10px 16px',
              background: activeDailyRotation.bgColor || 'var(--bg-chrome)',
              display: 'flex',
              flexDirection: 'column',
              gap: 4
            }}
          >
            <strong style={{ fontSize: 12.5 }}>{activeDailyRotation.title}</strong>
            <span className="muted" style={{ fontSize: 12.5 }}>{activeDailyRotation.quote}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) onNavigate(query);
          }}
          style={{ display: 'flex', gap: 8, width: '100%', maxWidth: 560 }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or type URL..."
            style={{
              flex: 1,
              height: 44,
              padding: '0 18px',
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--bg-chrome)',
              color: 'var(--text)',
              fontSize: 14,
              outline: 'none'
            }}
          />
          <button type="submit" className="btn-primary" style={{ height: 44, padding: '0 20px', borderRadius: 999 }}>
            Go
          </button>
        </form>

        {showShortcuts && (
          <div style={{ width: '100%', maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>QUICK SHORTCUTS</span>
              <button
                className="btn-secondary"
                style={{ fontSize: 11.5, padding: '4px 9px' }}
                onClick={() => {
                  setEditingId(null);
                  setFormTitle('');
                  setFormUrl('');
                  setAddingShortcut((v) => !v);
                }}
              >
                {addingShortcut ? 'Cancel' : '+ Add'}
              </button>
            </div>

            {(addingShortcut || editingId !== null) && (
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  className="input"
                  style={{ flex: 1 }}
                  placeholder="Title (e.g. YouTube)"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                />
                <input
                  className="input"
                  style={{ flex: 2 }}
                  placeholder="URL (https://...)"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                />
                <button className="btn-primary" onClick={() => void handleSaveShortcut()}>
                  Save
                </button>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 10 }}>
              {shortcuts.map((s) => (
                <div
                  key={s.id}
                  className="card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 12px',
                    cursor: 'pointer',
                    background: 'var(--bg-chrome)'
                  }}
                  onClick={() => onNavigate(s.url)}
                >
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.title}
                  </span>
                  <button
                    className="tab-icon-btn"
                    title="Edit shortcut"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAddingShortcut(false);
                      setEditingId(s.id);
                      setFormTitle(s.title);
                      setFormUrl(s.url);
                    }}
                  >
                    ✎
                  </button>
                  <button
                    className="tab-icon-btn"
                    title="Remove shortcut"
                    onClick={async (e) => {
                      e.stopPropagation();
                      setShortcuts(await window.masoomAPI.removeShortcut(s.id));
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {mode === 'normal' && topSites.length > 0 && (
          <div style={{ width: '100%', maxWidth: 640 }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>FREQUENTLY VISITED</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {topSites.slice(0, 6).map((site) => (
                <button
                  key={site.id}
                  className="btn-secondary"
                  style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  onClick={() => onNavigate(site.url)}
                >
                  {site.title || site.url}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Understated Single-Line Footer */}
      {showPrivacyStats && (
        <div
          className="muted"
          data-testid="newtab-footer"
          style={{
            textAlign: 'center',
            fontSize: 12,
            paddingTop: 24,
            borderTop: '1px solid var(--border)',
            maxWidth: 720,
            width: '100%',
            margin: '24px auto 0'
          }}
        >
          {totalBlocked.toLocaleString()} Ads &amp; Trackers Blocked · {formatBytes(stats.estimatedBandwidthSavedBytes)} Bandwidth Saved · Shield Active · Admin Sync: {remoteStatus?.connected ? 'Connected' : 'Offline'}
        </div>
      )}
    </div>
  );
};
