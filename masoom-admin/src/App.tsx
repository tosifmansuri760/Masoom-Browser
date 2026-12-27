import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Monitor, Palette, Radio, RefreshCw, Send, Trash2, Users } from 'lucide-react';

type ThemePreset = 'matte-graphite' | 'crisp-light' | 'warm-espresso' | 'nordic-slate';

interface RemoteShortcut {
  title: string;
  url: string;
}

interface RemoteConfig {
  version: number;
  updatedAt: number;
  themePreset: ThemePreset;
  accentColor: string;
  newTabMascotEnabled: boolean;
  newTabTagline: string;
  newTabBackground: string;
  announcement: {
    id: string;
    enabled: boolean;
    message: string;
  };
  featuredShortcuts: RemoteShortcut[];
  featureFlags: {
    splitView: boolean;
    vibeMode: boolean;
  };
}

interface AnalyticsStats {
  onlineUsers: number;
  dailyActiveUsers: number;
  totalInstalls: number;
  connectedStreams: number;
  osBreakdown: { platform: string; count: number }[];
  dailyActivity: { date: string; activeUsers: number }[];
}

const PRESET_PREVIEW: Record<ThemePreset, { bg: string; fg: string; card: string }> = {
  'matte-graphite': { bg: '#141517', fg: '#f3f4f6', card: '#1c1e21' },
  'crisp-light': { bg: '#f8f8f7', fg: '#18181b', card: '#ffffff' },
  'warm-espresso': { bg: '#191614', fg: '#f5efe8', card: '#221e1b' },
  'nordic-slate': { bg: '#13171c', fg: '#eef2f6', card: '#1a2027' }
};

export const App: React.FC = () => {
  const [serverBase, setServerBase] = useState(
    () => localStorage.getItem('masoom_admin_server') || 'http://127.0.0.1:4782'
  );
  const [token, setToken] = useState(() => localStorage.getItem('masoom_admin_token') || '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [config, setConfig] = useState<RemoteConfig | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [newShortcutTitle, setNewShortcutTitle] = useState('');
  const [newShortcutUrl, setNewShortcutUrl] = useState('');

  const apiBase = serverBase.trim().replace(/\/+$/, '');

  const fetchAll = useCallback(async () => {
    if (!token) return;
    try {
      const [statsRes, cfgRes] = await Promise.all([
        fetch(`${apiBase}/api/admin/stats`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${apiBase}/api/config`)
      ]);
      if (statsRes.status === 401) {
        setToken('');
        localStorage.removeItem('masoom_admin_token');
        return;
      }
      if (statsRes.ok) {
        setStats((await statsRes.json()) as AnalyticsStats);
      }
      if (cfgRes.ok) {
        setConfig((await cfgRes.json()) as RemoteConfig);
      }
    } catch {
      setStatusMsg('Failed to reach Masoom Server.');
    }
  }, [apiBase, token]);

  useEffect(() => {
    void fetchAll();
    if (!token) return;
    const timer = setInterval(() => void fetchAll(), 15_000);
    return () => clearInterval(timer);
  }, [fetchAll, token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch(`${apiBase}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });
      if (!res.ok) {
        setLoginError('Invalid admin password.');
        return;
      }
      const data = (await res.json()) as { token: string };
      localStorage.setItem('masoom_admin_token', data.token);
      localStorage.setItem('masoom_admin_server', serverBase);
      setToken(data.token);
      setPassword('');
    } catch {
      setLoginError('Could not connect to Masoom Server.');
    }
  };

  const handlePublish = async () => {
    if (!config || !token) return;
    setStatusMsg('Publishing...');
    try {
      const res = await fetch(`${apiBase}/api/admin/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          themePreset: config.themePreset,
          accentColor: config.accentColor,
          newTabMascotEnabled: config.newTabMascotEnabled,
          newTabTagline: config.newTabTagline,
          newTabBackground: config.newTabBackground,
          announcement: config.announcement,
          featuredShortcuts: config.featuredShortcuts,
          featureFlags: config.featureFlags
        })
      });
      if (!res.ok) {
        setStatusMsg('Publish failed. Check fields and try again.');
        return;
      }
      const updated = (await res.json()) as RemoteConfig;
      setConfig(updated);
      setStatusMsg(`Published live (v${updated.version}) to all connected browsers!`);
    } catch {
      setStatusMsg('Network error publishing config.');
    }
  };

  if (!token) {
    return (
      <div className="admin-shell" style={{ maxWidth: 420, paddingTop: 90 }}>
        <div className="card">
          <h2 style={{ margin: '0 0 6px' }}>Masoom Admin</h2>
          <p className="muted" style={{ margin: '0 0 18px' }}>
            Sign in to view live browser analytics and publish themes &amp; announcements.
          </p>
          <form onSubmit={handleLogin}>
            <label className="field">
              <span className="muted">Server URL (leave blank for local proxy)</span>
              <input
                className="input"
                value={serverBase}
                onChange={(e) => setServerBase(e.target.value)}
                placeholder="http://127.0.0.1:4782"
              />
            </label>
            <label className="field">
              <span className="muted">Admin Password</span>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter ADMIN_PASSWORD"
                required
              />
            </label>
            {loginError && <div style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>{loginError}</div>}
            <button type="submit" className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }}>
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  const maxDaily = Math.max(1, ...(stats?.dailyActivity.map((d) => d.activeUsers) || [1]));
  const preview = config ? PRESET_PREVIEW[config.themePreset] : PRESET_PREVIEW['matte-graphite'];

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 21 }}>Masoom Live Control Center</h1>
          <div className="muted">Real-time browser telemetry &amp; remote configuration</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" onClick={() => void fetchAll()}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            className="btn"
            onClick={() => {
              localStorage.removeItem('masoom_admin_token');
              setToken('');
            }}
          >
            Sign Out
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="card">
          <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Radio size={14} color="#22c55e" /> Online Now (5m)
          </div>
          <div className="stat-value">{stats?.onlineUsers ?? '—'}</div>
        </div>
        <div className="card">
          <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Activity size={14} /> Daily Active Users
          </div>
          <div className="stat-value">{stats?.dailyActiveUsers ?? '—'}</div>
        </div>
        <div className="card">
          <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Users size={14} /> Total Unique Installs
          </div>
          <div className="stat-value">{stats?.totalInstalls ?? '—'}</div>
        </div>
        <div className="card">
          <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Monitor size={14} /> Live SSE Streams
          </div>
          <div className="stat-value">{stats?.connectedStreams ?? '—'}</div>
        </div>
      </section>

      <section className="studio-grid" style={{ marginBottom: 20 }}>
        <div className="card">
          <strong>7-Day Active Users</strong>
          <div className="bar-chart">
            {(stats?.dailyActivity || []).map((d) => (
              <div key={d.date} className="bar-col" title={`${d.date}: ${d.activeUsers}`}>
                <span className="muted" style={{ fontSize: 11 }}>{d.activeUsers}</span>
                <div className="bar-fill" style={{ height: `${Math.max(6, (d.activeUsers / maxDaily) * 76)}px` }} />
                <span className="muted" style={{ fontSize: 10 }}>{d.date.slice(5)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <strong>OS Breakdown</strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
            {(stats?.osBreakdown || []).length === 0 ? (
              <div className="muted">No installs recorded yet.</div>
            ) : (
              stats?.osBreakdown.map((os) => (
                <div key={os.platform} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                  <span>{os.platform}</span>
                  <strong>{os.count}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {config && (
        <section className="studio-grid">
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Palette size={16} /> Theme &amp; Branding Studio (v{config.version})
              </strong>
              <button className="btn btn-primary" onClick={() => void handlePublish()}>
                <Send size={14} /> Publish Live
              </button>
            </div>

            {statusMsg && (
              <div className="card" style={{ marginBottom: 14, padding: '8px 12px', fontSize: 13 }}>
                {statusMsg}
              </div>
            )}

            <div className="field">
              <span className="muted">Quick Theme Switch (Black / White)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn ${config.themePreset !== 'crisp-light' ? 'btn-primary' : ''}`}
                  onClick={() => setConfig({ ...config, themePreset: 'matte-graphite' })}
                >
                  Black (Dark)
                </button>
                <button
                  type="button"
                  className={`btn ${config.themePreset === 'crisp-light' ? 'btn-primary' : ''}`}
                  onClick={() => setConfig({ ...config, themePreset: 'crisp-light' })}
                >
                  White (Light)
                </button>
              </div>
            </div>

            <label className="field">
              <span className="muted">Global Theme Preset</span>
              <select
                className="select"
                value={config.themePreset}
                onChange={(e) => setConfig({ ...config, themePreset: e.target.value as ThemePreset })}
              >
                <option value="matte-graphite">Matte Graphite</option>
                <option value="crisp-light">Crisp Light</option>
                <option value="warm-espresso">Warm Espresso</option>
                <option value="nordic-slate">Nordic Slate</option>
              </select>
            </label>

            <label className="field">
              <span className="muted">Accent Color</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  type="color"
                  value={config.accentColor}
                  onChange={(e) => setConfig({ ...config, accentColor: e.target.value })}
                />
                <input
                  className="input"
                  value={config.accentColor}
                  onChange={(e) => setConfig({ ...config, accentColor: e.target.value })}
                />
              </div>
            </label>

            <label className="field">
              <span className="muted">New Tab Tagline</span>
              <input
                className="input"
                value={config.newTabTagline}
                onChange={(e) => setConfig({ ...config, newTabTagline: e.target.value })}
              />
            </label>

            <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={config.newTabMascotEnabled}
                onChange={(e) => setConfig({ ...config, newTabMascotEnabled: e.target.checked })}
              />
              Show Explorer Mascot on New Tab
            </label>

            <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={config.featureFlags.splitView}
                onChange={(e) =>
                  setConfig({ ...config, featureFlags: { ...config.featureFlags, splitView: e.target.checked } })
                }
              />
              Enable Split View feature flag
            </label>

            <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 18, fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={config.featureFlags.vibeMode}
                onChange={(e) =>
                  setConfig({ ...config, featureFlags: { ...config.featureFlags, vibeMode: e.target.checked } })
                }
              />
              Enable Vibe / Focus Mode feature flag
            </label>

            <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} />

            <strong>Global Announcement Banner</strong>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '10px 0', fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={config.announcement.enabled}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    announcement: {
                      ...config.announcement,
                      id: config.announcement.id || `ann-${Date.now()}`,
                      enabled: e.target.checked
                    }
                  })
                }
              />
              Show announcement banner in all Masoom browsers
            </label>
            <input
              className="input"
              value={config.announcement.message}
              onChange={(e) =>
                setConfig({
                  ...config,
                  announcement: {
                    ...config.announcement,
                    id: `ann-${Date.now()}`,
                    message: e.target.value
                  }
                })
              }
              placeholder="e.g. Masoom v2.0 is live with Split View & Spaces!"
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Live New Tab Preview</strong>
              <div className="preview-box" style={{ background: preview.bg, color: preview.fg }}>
                {config.announcement.enabled && config.announcement.message && (
                  <div
                    style={{
                      background: preview.card,
                      border: `1px solid ${config.accentColor}`,
                      padding: '6px 10px',
                      borderRadius: 6,
                      fontSize: 12
                    }}
                  >
                    {config.announcement.message}
                  </div>
                )}
                <div style={{ textAlign: 'center', marginTop: 14 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>Masoom</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{config.newTabTagline}</div>
                  {config.newTabMascotEnabled && (
                    <div style={{ fontSize: 11, marginTop: 8, color: config.accentColor }}>
                      [Explorer Mascot Illustration Active]
                    </div>
                  )}
                </div>
                <div
                  style={{
                    marginTop: 'auto',
                    background: preview.card,
                    borderRadius: 999,
                    padding: '8px 14px',
                    fontSize: 12,
                    opacity: 0.75
                  }}
                >
                  Search or type URL...
                </div>
              </div>
            </div>

            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Featured New Tab Shortcuts</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {config.featuredShortcuts.map((s, i) => (
                  <div key={`${s.url}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                    <span>
                      <strong>{s.title}</strong> <span className="muted">({s.url})</span>
                    </span>
                    <button
                      className="btn"
                      style={{ padding: '4px 8px' }}
                      onClick={() =>
                        setConfig({
                          ...config,
                          featuredShortcuts: config.featuredShortcuts.filter((_, idx) => idx !== i)
                        })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={newShortcutTitle}
                  onChange={(e) => setNewShortcutTitle(e.target.value)}
                  placeholder="Title"
                />
                <input
                  className="input"
                  value={newShortcutUrl}
                  onChange={(e) => setNewShortcutUrl(e.target.value)}
                  placeholder="https://..."
                />
                <button
                  className="btn"
                  onClick={() => {
                    if (!newShortcutTitle.trim() || !/^https?:\/\//i.test(newShortcutUrl.trim())) return;
                    setConfig({
                      ...config,
                      featuredShortcuts: [
                        ...config.featuredShortcuts,
                        { title: newShortcutTitle.trim(), url: newShortcutUrl.trim() }
                      ]
                    });
                    setNewShortcutTitle('');
                    setNewShortcutUrl('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
