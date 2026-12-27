import React, { useEffect, useState } from 'react';
import type { AdblockStats, HistoryItem, NewTabShortcut, WindowMode } from '@shared/types';
import { MasoomLogo } from '../components/MasoomLogo';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const NewTabPage: React.FC<{
  mode: WindowMode;
  stats: AdblockStats;
  background: string;
  showClock?: boolean;
  showShortcuts?: boolean;
  showPrivacyStats?: boolean;
  onNavigate: (input: string) => void;
}> = ({
  mode,
  stats,
  background,
  showClock = true,
  showShortcuts = true,
  showPrivacyStats = true,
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

  const bgStyle: React.CSSProperties =
    background && background !== 'default'
      ? { backgroundImage: `url(${background})`, backgroundSize: 'cover', backgroundPosition: 'center' }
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

  return (
    <div style={{ minHeight: '100%', padding: '42px 24px', ...bgStyle }}>
      <div style={{ maxWidth: 860, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <MasoomLogo size={48} />
            <div>
              <h1 style={{ margin: 0, fontSize: 28 }}>Masoom</h1>
              <div className="muted">Zero-telemetry Chromium browser</div>
            </div>
          </div>
          {showClock && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 24, fontWeight: 700 }}>
                {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="muted">{now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) onNavigate(query);
          }}
          style={{ display: 'flex', gap: 10 }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search privately or enter URL..."
            style={{
              flex: 1,
              height: 46,
              padding: '0 16px',
              borderRadius: 12,
              border: '1px solid var(--border)',
              background: 'var(--bg-input)',
              color: 'var(--text)',
              fontSize: 15,
              outline: 'none'
            }}
          />
          <button type="submit" className="btn-primary" style={{ height: 46, padding: '0 22px' }}>
            Search
          </button>
        </form>

        {/* Real Privacy Stats (never hardcoded) */}
        {showPrivacyStats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
            <div className="card">
              <div className="muted">ADS BLOCKED</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>
                {stats.totalBlockedAds.toLocaleString()}
              </div>
            </div>
            <div className="card">
              <div className="muted">TRACKERS BLOCKED</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>
                {stats.totalBlockedTrackers.toLocaleString()}
              </div>
            </div>
            <div className="card">
              <div className="muted">EST. BANDWIDTH SAVED</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>
                {formatBytes(stats.estimatedBandwidthSavedBytes)}
              </div>
            </div>
          </div>
        )}

        {/* SQLite-Persisted Editable Quick-Access Shortcuts */}
        {showShortcuts && <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong>Quick Shortcuts</strong>
            <button
              className="btn-secondary"
              onClick={() => {
                setEditingId(null);
                setFormTitle('');
                setFormUrl('');
                setAddingShortcut((v) => !v);
              }}
            >
              {addingShortcut ? 'Cancel' : '+ Add Shortcut'}
            </button>
          </div>

          {(addingShortcut || editingId !== null) && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                placeholder="Title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                style={{ padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
              />
              <input
                placeholder="https://example.com"
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
              />
              <button className="btn-primary" onClick={() => void handleSaveShortcut()}>
                {editingId !== null ? 'Update' : 'Save'}
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 10 }}>
            {shortcuts.map((s) => (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)',
                  cursor: 'pointer',
                  gap: 6
                }}
                onClick={() => onNavigate(s.url)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, flex: 1 }}>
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
        </div>}

        {mode === 'normal' && topSites.length > 0 && (
          <div className="card">
            <strong style={{ display: 'block', marginBottom: 10 }}>Frequently Visited</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
              {topSites.map((site) => (
                <button
                  key={site.id}
                  className="btn-secondary"
                  style={{ textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  onClick={() => onNavigate(site.url)}
                >
                  {site.title || site.url}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
