import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  Bell,
  Clock,
  Download,
  History,
  Monitor,
  Palette,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users
} from 'lucide-react';

type ThemePreset = 'matte-graphite' | 'crisp-light' | 'warm-espresso' | 'nordic-slate';
type FestivalPreset = 'default' | 'diwali' | 'eid' | 'christmas';
type TargetPlatform = 'windows' | 'macos' | 'linux';
type AdminTab = 'analytics' | 'theme' | 'banners' | 'rotations' | 'updates' | 'killswitch';
type BannerFilter = 'all' | 'temporary' | 'permanent' | 'active' | 'archived';

interface RemoteShortcut {
  title: string;
  url: string;
}

interface TargetingRule {
  targetPlatforms: TargetPlatform[];
  minVersion?: string;
  maxVersion?: string;
}

interface AppReleaseConfig {
  latestVersion: string;
  minRequiredVersion?: string;
  releaseNotes: string;
  downloadUrl: string;
  sha256?: string;
  targetPlatforms: TargetPlatform[];
  rolloutEnabled: boolean;
  publishedAt: number;
}

interface BannerRecord {
  id: string;
  mode: 'temporary' | 'permanent';
  title: string;
  message: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  bgColor?: string;
  startsAt?: number | null;
  expiresAt?: number | null;
  status: 'active' | 'archived' | 'expired';
  createdAt: number;
  publishRevision: number;
  targeting?: TargetingRule;
}

interface DailyRotationItem {
  id: string;
  title: string;
  quote: string;
  bgColor?: string;
}

interface ConfigSnapshot {
  id: string;
  version: number;
  createdAt: number;
  label: string;
}

interface RemoteConfig {
  version: number;
  updatedAt: number;
  themePreset: ThemePreset;
  accentColor: string;
  festivalPreset: FestivalPreset;
  greetingText: string;
  newTabMascotEnabled: boolean;
  newTabTagline: string;
  newTabBackground: string;
  newTabOverlayOpacity: number;
  newTabOverlayBlur: number;
  dailyRotation: DailyRotationItem[];
  activeDailyRotation?: DailyRotationItem | null;
  appRelease: AppReleaseConfig | null;
  targeting: TargetingRule;
  killSwitch: {
    disableRemoteThemes: boolean;
    pauseTelemetry: boolean;
    maintenanceMode: boolean;
    maintenanceMessage: string;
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
  osBreakdown: { platform: string; count: number }[];
  versionBreakdown?: { version: string; count: number }[];
  dailyActivity: { date: string; activeUsers: number }[];
}

const PRESET_PREVIEW: Record<ThemePreset, { bg: string; fg: string; card: string }> = {
  'matte-graphite': { bg: '#141517', fg: '#f3f4f6', card: '#1c1e21' },
  'crisp-light': { bg: '#f8f8f7', fg: '#18181b', card: '#ffffff' },
  'warm-espresso': { bg: '#191614', fg: '#f5efe8', card: '#221e1b' },
  'nordic-slate': { bg: '#13171c', fg: '#eef2f6', card: '#1a2027' }
};

const BAKED_SERVER =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_MASOOM_SERVER_URL ||
  'http://127.0.0.1:4782';

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const App: React.FC = () => {
  const [serverBase, setServerBase] = useState(
    () => localStorage.getItem('masoom_admin_server') || BAKED_SERVER
  );
  const [token, setToken] = useState(() => localStorage.getItem('masoom_admin_token') || '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');

  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [config, setConfig] = useState<RemoteConfig | null>(null);
  const [banners, setBanners] = useState<BannerRecord[]>([]);
  const [snapshots, setSnapshots] = useState<ConfigSnapshot[]>([]);
  const [toastMsg, setToastMsg] = useState('');

  // Shortcuts form
  const [newShortcutTitle, setNewShortcutTitle] = useState('');
  const [newShortcutUrl, setNewShortcutUrl] = useState('');

  // Banner composer (auto-clears on Publish Live)
  const [bannerMode, setBannerMode] = useState<'temporary' | 'permanent'>('temporary');
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');
  const [bannerImg, setBannerImg] = useState('');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('');
  const [bannerCtaUrl, setBannerCtaUrl] = useState('');
  const [bannerBg, setBannerBg] = useState('#1f2937');
  const [bannerStartsAt, setBannerStartsAt] = useState('');
  const [bannerExpiresAt, setBannerExpiresAt] = useState('');
  const [bannerTargetOs, setBannerTargetOs] = useState<TargetPlatform[]>(['windows', 'macos', 'linux']);
  const [bannerFilter, setBannerFilter] = useState<BannerFilter>('all');

  // IST Daily Rotation composer
  const [rotTitle, setRotTitle] = useState('');
  const [rotQuote, setRotQuote] = useState('');

  // Release rollout composer (auto-clears on Rollout Update)
  const [relVersion, setRelVersion] = useState('');
  const [relMinVersion, setRelMinVersion] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relUrl, setRelUrl] = useState('');
  const [relSha, setRelSha] = useState('');
  const [relMandatory, setRelMandatory] = useState(false);
  const [relPlatforms, setRelPlatforms] = useState<TargetPlatform[]>(['windows']);

  const apiBase = serverBase.trim().replace(/\/+$/, '');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const fetchAll = useCallback(
    async (includeConfig = false) => {
      if (!token) return;
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [statsRes, cfgRes, bnrRes, snapRes] = await Promise.all([
          fetch(`${apiBase}/api/admin/stats`, { headers }),
          includeConfig ? fetch(`${apiBase}/api/admin/config`, { headers }) : Promise.resolve(null),
          fetch(`${apiBase}/api/admin/banners`, { headers }),
          fetch(`${apiBase}/api/admin/snapshots`, { headers })
        ]);
        if (statsRes.status === 401) {
          setToken('');
          localStorage.removeItem('masoom_admin_token');
          return;
        }
        if (statsRes.ok) setStats((await statsRes.json()) as AnalyticsStats);
        if (cfgRes && cfgRes.ok) {
          setConfig((await cfgRes.json()) as RemoteConfig);
        }
        if (bnrRes.ok) setBanners((await bnrRes.json()) as BannerRecord[]);
        if (snapRes.ok) setSnapshots((await snapRes.json()) as ConfigSnapshot[]);
      } catch {
        showToast('Failed to reach Masoom Server.');
      }
    },
    [apiBase, token]
  );

  useEffect(() => {
    void fetchAll(true);
    if (!token) return;
    const timer = setInterval(() => void fetchAll(false), 15_000);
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

  const uploadImageFile = async (file: File): Promise<string | null> => {
    try {
      const base64 = await fileToBase64(file);
      const res = await fetch(`${apiBase}/api/admin/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || 'image/png',
          base64
        })
      });
      if (!res.ok) {
        showToast('Image upload failed.');
        return null;
      }
      const data = (await res.json()) as { url: string };
      showToast('Image uploaded to storage.');
      return data.url;
    } catch {
      showToast('Image upload error.');
      return null;
    }
  };

  const handlePublishConfig = async (override?: Partial<RemoteConfig>) => {
    if (!config || !token) return;
    const next = { ...config, ...override };
    try {
      const res = await fetch(`${apiBase}/api/admin/config`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          themePreset: next.themePreset,
          accentColor: next.accentColor,
          festivalPreset: next.festivalPreset,
          greetingText: next.greetingText,
          newTabMascotEnabled: next.newTabMascotEnabled,
          newTabTagline: next.newTabTagline,
          newTabBackground: next.newTabBackground,
          newTabOverlayOpacity: next.newTabOverlayOpacity,
          newTabOverlayBlur: next.newTabOverlayBlur,
          dailyRotation: next.dailyRotation,
          targeting: next.targeting,
          killSwitch: next.killSwitch,
          featuredShortcuts: next.featuredShortcuts,
          featureFlags: next.featureFlags
        })
      });
      if (!res.ok) {
        showToast('Publish failed. Check fields and try again.');
        return;
      }
      const updated = (await res.json()) as RemoteConfig;
      setConfig(updated);
      void fetchAll();
      showToast(`Published live (v${updated.version})!`);
    } catch {
      showToast('Network error publishing config.');
    }
  };

  const handlePublishBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerMsg.trim()) return;
    try {
      const res = await fetch(`${apiBase}/api/admin/banners`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          mode: bannerMode,
          title: bannerTitle.trim(),
          message: bannerMsg.trim(),
          imageUrl: bannerImg.trim() || undefined,
          ctaLabel: bannerCtaLabel.trim() || undefined,
          ctaUrl: bannerCtaUrl.trim() || undefined,
          bgColor: bannerBg.trim() || undefined,
          startsAt: bannerStartsAt ? new Date(bannerStartsAt).getTime() : null,
          expiresAt: bannerExpiresAt ? new Date(bannerExpiresAt).getTime() : null,
          targeting: { targetPlatforms: bannerTargetOs }
        })
      });
      if (!res.ok) {
        showToast('Failed to publish banner.');
        return;
      }
      // Auto-clear composer fields
      setBannerTitle('');
      setBannerMsg('');
      setBannerImg('');
      setBannerCtaLabel('');
      setBannerCtaUrl('');
      setBannerStartsAt('');
      setBannerExpiresAt('');
      showToast('Banner published live! Form cleared.');
      void fetchAll();
    } catch {
      showToast('Network error publishing banner.');
    }
  };

  const handleBannerAction = async (id: string, action: 'archive' | 'republish') => {
    await fetch(`${apiBase}/api/admin/banners/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ action })
    });
    showToast(action === 'archive' ? 'Banner archived.' : 'Banner republished with new revision.');
    void fetchAll();
  };

  const handleDeleteBanner = async (id: string) => {
    await fetch(`${apiBase}/api/admin/banners/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    showToast('Banner deleted from history.');
    void fetchAll();
  };

  const handleClearBannerHistory = async () => {
    await fetch(`${apiBase}/api/admin/banners`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    showToast('Banner history cleared.');
    void fetchAll();
  };

  const handleRolloutUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relVersion.trim() || !relUrl.trim().startsWith('https://')) {
      showToast('Provide a valid version and HTTPS GitHub Releases .exe URL.');
      return;
    }
    try {
      const res = await fetch(`${apiBase}/api/admin/release`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          latestVersion: relVersion.trim(),
          minRequiredVersion: relMandatory ? relVersion.trim() : relMinVersion.trim() || undefined,
          releaseNotes: relNotes.trim(),
          downloadUrl: relUrl.trim(),
          sha256: relSha.trim() || undefined,
          targetPlatforms: relPlatforms,
          rolloutEnabled: true
        })
      });
      if (!res.ok) {
        showToast('Failed to publish release rollout.');
        return;
      }
      // Auto-clear form
      setRelVersion('');
      setRelMinVersion('');
      setRelNotes('');
      setRelUrl('');
      setRelSha('');
      setRelMandatory(false);
      showToast('Software update rollout published live!');
      void fetchAll();
    } catch {
      showToast('Network error publishing update.');
    }
  };

  const handleClearRollout = async () => {
    await fetch(`${apiBase}/api/admin/release`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ clear: true })
    });
    showToast('Active update rollout paused & cleared.');
    void fetchAll();
  };

  const handleRollback = async (snapId: string) => {
    const res = await fetch(`${apiBase}/api/admin/rollback/${encodeURIComponent(snapId)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      showToast('Rolled back to selected snapshot!');
      void fetchAll(true);
    }
  };

  if (!token) {
    return (
      <div className="admin-shell" style={{ maxWidth: 440, paddingTop: 90 }}>
        <div className="card">
          <h2 style={{ margin: '0 0 6px' }}>Masoom Admin Control Center</h2>
          <p className="muted" style={{ margin: '0 0 18px' }}>
            Sign in to manage analytics, themes, banners, IST rotations, and GitHub Releases rollouts.
          </p>
          <form onSubmit={handleLogin}>
            <label className="field">
              <span className="muted">Backend Server URL</span>
              <input
                className="input"
                value={serverBase}
                onChange={(e) => setServerBase(e.target.value)}
                placeholder="https://your-site.netlify.app or http://127.0.0.1:4782"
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
  const filteredBanners = banners.filter((b) => {
    if (bannerFilter === 'all') return true;
    if (bannerFilter === 'temporary' || bannerFilter === 'permanent') return b.mode === bannerFilter;
    return b.status === bannerFilter;
  });

  const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'analytics', label: 'Analytics', icon: <Activity size={14} /> },
    { id: 'theme', label: 'Theme & Festivals', icon: <Palette size={14} /> },
    { id: 'banners', label: 'Banners & History', icon: <Bell size={14} /> },
    { id: 'rotations', label: 'IST Rotations', icon: <Clock size={14} /> },
    { id: 'updates', label: 'Software Updates', icon: <Download size={14} /> },
    { id: 'killswitch', label: 'Kill-Switch', icon: <Power size={14} /> }
  ];

  return (
    <div className="admin-shell">
      <header className="admin-header">
        <div>
          <h1 style={{ margin: 0, fontSize: 21 }}>Masoom Admin Control Center</h1>
          <div className="muted">Connected to {apiBase}</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn" onClick={() => void fetchAll(true)}>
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

      {toastMsg && (
        <div className="card" style={{ marginBottom: 16, borderColor: 'var(--success)', padding: '10px 14px', fontSize: 13 }}>
          {toastMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`btn ${activeTab === item.id ? 'btn-primary' : ''}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>

      {activeTab === 'analytics' && (
        <>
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
                <Monitor size={14} /> Active Release
              </div>
              <div className="stat-value" style={{ fontSize: 20 }}>
                {config?.appRelease ? `v${config.appRelease.latestVersion}` : 'None'}
              </div>
            </div>
          </section>

          <section className="studio-grid">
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
              <strong>OS &amp; Version Breakdown</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
                {(stats?.osBreakdown || []).map((os) => (
                  <div key={os.platform} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>OS: {os.platform}</span>
                    <strong>{os.count}</strong>
                  </div>
                ))}
                {(stats?.versionBreakdown || []).map((v) => (
                  <div key={v.version} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span>Version: {v.version}</span>
                    <strong>{v.count}</strong>
                  </div>
                ))}
                {(!stats?.osBreakdown?.length && !stats?.versionBreakdown?.length) && (
                  <div className="muted">No installs recorded yet.</div>
                )}
              </div>
            </div>
          </section>
        </>
      )}

      {activeTab === 'theme' && config && (
        <section className="studio-grid">
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} /> Theme &amp; Festival Studio (v{config.version})
              </strong>
              <button className="btn btn-primary" onClick={() => void handlePublishConfig()}>
                <Send size={14} /> Publish Live
              </button>
            </div>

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
              <span className="muted">Festival Preset</span>
              <select
                className="select"
                value={config.festivalPreset}
                onChange={(e) => setConfig({ ...config, festivalPreset: e.target.value as FestivalPreset })}
              >
                <option value="default">Default Clean</option>
                <option value="diwali">Diwali (Warm Amber)</option>
                <option value="eid">Eid (Emerald)</option>
                <option value="christmas">Christmas (Crimson)</option>
              </select>
            </label>

            <label className="field">
              <span className="muted">Festival / Greeting Text</span>
              <input
                className="input"
                value={config.greetingText || ''}
                onChange={(e) => setConfig({ ...config, greetingText: e.target.value })}
                placeholder="e.g. Happy Diwali!"
              />
            </label>

            <label className="field">
              <span className="muted">New Tab Wallpaper (Upload or URL)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={config.newTabBackground || ''}
                  onChange={(e) => setConfig({ ...config, newTabBackground: e.target.value })}
                  placeholder="default or https://..."
                />
                <label className="btn" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadImageFile(f);
                      if (url) setConfig({ ...config, newTabBackground: url });
                    }}
                  />
                </label>
              </div>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">
                <span className="muted">Overlay Opacity ({Math.round((config.newTabOverlayOpacity ?? 0.35) * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.05}
                  value={config.newTabOverlayOpacity ?? 0.35}
                  onChange={(e) => setConfig({ ...config, newTabOverlayOpacity: Number(e.target.value) })}
                />
              </label>
              <label className="field">
                <span className="muted">Overlay Blur ({config.newTabOverlayBlur ?? 0}px)</span>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={config.newTabOverlayBlur ?? 0}
                  onChange={(e) => setConfig({ ...config, newTabOverlayBlur: Number(e.target.value) })}
                />
              </label>
            </div>

            <label className="field">
              <span className="muted">Accent Color</span>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input type="color" value={config.accentColor} onChange={(e) => setConfig({ ...config, accentColor: e.target.value })} />
                <input className="input" value={config.accentColor} onChange={(e) => setConfig({ ...config, accentColor: e.target.value })} />
              </div>
            </label>

            <label className="field">
              <span className="muted">New Tab Tagline</span>
              <input className="input" value={config.newTabTagline} onChange={(e) => setConfig({ ...config, newTabTagline: e.target.value })} />
            </label>

            <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={config.newTabMascotEnabled}
                onChange={(e) => setConfig({ ...config, newTabMascotEnabled: e.target.checked })}
              />
              Show Explorer Mascot on New Tab
            </label>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Live Mini-Preview</strong>
              <div className="preview-box" style={{ background: preview.bg, color: preview.fg }}>
                {config.greetingText && (
                  <div style={{ fontSize: 12, textAlign: 'center', color: config.accentColor }}>{config.greetingText}</div>
                )}
                <div style={{ textAlign: 'center', marginTop: 12 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>Masoom</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{config.newTabTagline}</div>
                  <div style={{ fontSize: 11, marginTop: 6, opacity: 0.6 }}>Festival: {config.festivalPreset}</div>
                </div>
                <div style={{ marginTop: 'auto', background: preview.card, borderRadius: 999, padding: '8px 14px', fontSize: 12, opacity: 0.75 }}>
                  Search or type URL...
                </div>
              </div>
            </div>

            <div className="card">
              <strong style={{ display: 'block', marginBottom: 10 }}>Featured Shortcuts</strong>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {config.featuredShortcuts.map((s, i) => (
                  <div key={`${s.url}-${i}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span><strong>{s.title}</strong> ({s.url})</span>
                    <button
                      className="btn"
                      style={{ padding: '3px 7px' }}
                      onClick={() => setConfig({ ...config, featuredShortcuts: config.featuredShortcuts.filter((_, idx) => idx !== i) })}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="input" value={newShortcutTitle} onChange={(e) => setNewShortcutTitle(e.target.value)} placeholder="Title" />
                <input className="input" value={newShortcutUrl} onChange={(e) => setNewShortcutUrl(e.target.value)} placeholder="https://..." />
                <button
                  className="btn"
                  onClick={() => {
                    if (!newShortcutTitle.trim() || !/^https?:\/\//i.test(newShortcutUrl.trim())) return;
                    setConfig({
                      ...config,
                      featuredShortcuts: [...config.featuredShortcuts, { title: newShortcutTitle.trim(), url: newShortcutUrl.trim() }]
                    });
                    setNewShortcutTitle('');
                    setNewShortcutUrl('');
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div className="card">
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <History size={15} /> Snapshots &amp; One-Click Rollback (Last 10)
              </strong>
              {snapshots.length === 0 ? (
                <div className="muted">No snapshots yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                  {snapshots.map((s) => (
                    <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                      <span>
                        <strong>v{s.version}</strong> · {s.label} ({new Date(s.createdAt).toLocaleTimeString()})
                      </span>
                      <button className="btn" style={{ padding: '4px 8px' }} onClick={() => void handleRollback(s.id)}>
                        <RotateCcw size={12} /> Rollback
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'banners' && (
        <section className="studio-grid">
          <form className="card" onSubmit={handlePublishBanner}>
            <strong style={{ display: 'block', marginBottom: 12 }}>Publish New Banner</strong>
            <div className="field">
              <span className="muted">Banner Mode</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn ${bannerMode === 'temporary' ? 'btn-primary' : ''}`}
                  onClick={() => setBannerMode('temporary')}
                >
                  Temporary (User Can Dismiss)
                </button>
                <button
                  type="button"
                  className={`btn ${bannerMode === 'permanent' ? 'btn-primary' : ''}`}
                  onClick={() => setBannerMode('permanent')}
                >
                  Permanent (No Close Button)
                </button>
              </div>
            </div>
            <label className="field">
              <span className="muted">Title (optional)</span>
              <input className="input" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} placeholder="e.g. Diwali Offer" />
            </label>
            <label className="field">
              <span className="muted">Message *</span>
              <textarea className="textarea" rows={2} required value={bannerMsg} onChange={(e) => setBannerMsg(e.target.value)} placeholder="Banner message..." />
            </label>
            <label className="field">
              <span className="muted">Image (Upload or HTTPS URL)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input" value={bannerImg} onChange={(e) => setBannerImg(e.target.value)} placeholder="https://... or /api/assets/..." />
                <label className="btn" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await uploadImageFile(f);
                      if (url) setBannerImg(url);
                    }}
                  />
                </label>
              </div>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px', gap: 8 }}>
              <label className="field">
                <span className="muted">CTA Label</span>
                <input className="input" value={bannerCtaLabel} onChange={(e) => setBannerCtaLabel(e.target.value)} placeholder="Learn More" />
              </label>
              <label className="field">
                <span className="muted">CTA URL</span>
                <input className="input" value={bannerCtaUrl} onChange={(e) => setBannerCtaUrl(e.target.value)} placeholder="https://..." />
              </label>
              <label className="field">
                <span className="muted">Color</span>
                <input type="color" value={bannerBg} onChange={(e) => setBannerBg(e.target.value)} style={{ height: 36, width: '100%' }} />
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label className="field">
                <span className="muted">Schedule Start (optional)</span>
                <input type="datetime-local" className="input" value={bannerStartsAt} onChange={(e) => setBannerStartsAt(e.target.value)} />
              </label>
              <label className="field">
                <span className="muted">Auto-Expire (optional)</span>
                <input type="datetime-local" className="input" value={bannerExpiresAt} onChange={(e) => setBannerExpiresAt(e.target.value)} />
              </label>
            </div>
            <div className="field">
              <span className="muted">Target Platforms</span>
              <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
                {(['windows', 'macos', 'linux'] as TargetPlatform[]).map((os) => (
                  <label key={os} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={bannerTargetOs.includes(os)}
                      onChange={(e) =>
                        setBannerTargetOs((prev) =>
                          e.target.checked ? [...prev, os] : prev.filter((x) => x !== os)
                        )
                      }
                    />
                    {os}
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <Send size={14} /> Publish Live (Auto-Clears Form)
            </button>
          </form>

          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>Banner History ({banners.length})</strong>
              <button className="btn" onClick={() => void handleClearBannerHistory()}>
                Clear History
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {(['all', 'temporary', 'permanent', 'active', 'archived'] as BannerFilter[]).map((f) => (
                <button
                  key={f}
                  className={`btn ${bannerFilter === f ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 12 }}
                  onClick={() => setBannerFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto' }}>
              {filteredBanners.length === 0 ? (
                <div className="muted">No banners match filter.</div>
              ) : (
                filteredBanners.map((b) => (
                  <div key={b.id} className="card" style={{ padding: 12, background: 'var(--bg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span>
                        <strong>{b.mode.toUpperCase()}</strong> · {b.status} · rev {b.publishRevision}
                      </span>
                      <span className="muted">{new Date(b.createdAt).toLocaleString()}</span>
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{b.title || '(No title)'}</div>
                    <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>{b.message}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => void handleBannerAction(b.id, 'republish')}>
                        Republish
                      </button>
                      <button
                        className="btn"
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        onClick={() => {
                          setBannerMode(b.mode);
                          setBannerTitle(b.title);
                          setBannerMsg(b.message);
                          setBannerImg(b.imageUrl || '');
                          setBannerCtaLabel(b.ctaLabel || '');
                          setBannerCtaUrl(b.ctaUrl || '');
                          setBannerBg(b.bgColor || '#1f2937');
                        }}
                      >
                        Edit &amp; Resend
                      </button>
                      {b.status === 'active' && (
                        <button className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => void handleBannerAction(b.id, 'archive')}>
                          <Archive size={11} /> Archive
                        </button>
                      )}
                      <button className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => void handleDeleteBanner(b.id)}>
                        <Trash2 size={11} /> Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'rotations' && config && (
        <section className="studio-grid">
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>Daily 12:00 AM IST Rotation Queue</strong>
              <button className="btn btn-primary" onClick={() => void handlePublishConfig()}>
                <Send size={14} /> Publish Queue
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
              {(config.dailyRotation || []).map((r, i) => (
                <div key={r.id} className="card" style={{ padding: 10, background: 'var(--bg)', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>#{i + 1} {r.title}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{r.quote}</div>
                  </div>
                  <button
                    className="btn"
                    onClick={() => setConfig({ ...config, dailyRotation: config.dailyRotation.filter((_, idx) => idx !== i) })}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            <label className="field">
              <span className="muted">Card Title</span>
              <input className="input" value={rotTitle} onChange={(e) => setRotTitle(e.target.value)} placeholder="Daily Tip / Fact" />
            </label>
            <label className="field">
              <span className="muted">Quote / Message</span>
              <input className="input" value={rotQuote} onChange={(e) => setRotQuote(e.target.value)} placeholder="Rotates automatically at 12:00 AM IST" />
            </label>
            <button
              className="btn"
              onClick={() => {
                if (!rotTitle.trim() || !rotQuote.trim()) return;
                setConfig({
                  ...config,
                  dailyRotation: [
                    ...(config.dailyRotation || []),
                    { id: `rot-${Date.now()}`, title: rotTitle.trim(), quote: rotQuote.trim() }
                  ]
                });
                setRotTitle('');
                setRotQuote('');
              }}
            >
              Add to IST Queue
            </button>
          </div>
          <div className="card">
            <strong style={{ display: 'block', marginBottom: 10 }}>12:00 AM IST Live Preview</strong>
            {config.dailyRotation?.length ? (
              <div className="card" style={{ background: 'var(--bg)' }}>
                <div style={{ fontWeight: 600 }}>{config.dailyRotation[0].title}</div>
                <div className="muted" style={{ marginTop: 4 }}>{config.dailyRotation[0].quote}</div>
              </div>
            ) : (
              <div className="muted">Add items to preview the daily IST rotation card.</div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'updates' && (
        <section className="studio-grid">
          <form className="card" onSubmit={handleRolloutUpdate}>
            <strong style={{ display: 'block', marginBottom: 12 }}>GitHub Releases In-App Auto-Updater</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">
                <span className="muted">Latest Version (semver) *</span>
                <input className="input" required value={relVersion} onChange={(e) => setRelVersion(e.target.value)} placeholder="2.3.0" />
              </label>
              <label className="field">
                <span className="muted">Min Required Version (optional)</span>
                <input className="input" value={relMinVersion} onChange={(e) => setRelMinVersion(e.target.value)} placeholder="2.0.0" />
              </label>
            </div>
            <label className="field">
              <span className="muted">Direct GitHub Releases HTTPS URL (.exe) *</span>
              <input
                className="input"
                required
                value={relUrl}
                onChange={(e) => setRelUrl(e.target.value)}
                placeholder="https://github.com/.../releases/download/v2.3.0/Masoom.Setup.2.3.0.exe"
              />
            </label>
            <label className="field">
              <span className="muted">SHA-256 Checksum (optional 64-hex)</span>
              <input className="input" value={relSha} onChange={(e) => setRelSha(e.target.value)} placeholder="Optional SHA-256 verification hash" />
            </label>
            <label className="field">
              <span className="muted">Release Notes</span>
              <textarea className="textarea" rows={3} value={relNotes} onChange={(e) => setRelNotes(e.target.value)} placeholder="What's new in this release..." />
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, fontSize: 13 }}>
              <input type="checkbox" checked={relMandatory} onChange={(e) => setRelMandatory(e.target.checked)} />
              Mandatory Update (disables &quot;Later&quot; button)
            </label>
            <div className="field">
              <span className="muted">Target Platforms</span>
              <div style={{ display: 'flex', gap: 12, fontSize: 13 }}>
                {(['windows', 'macos', 'linux'] as TargetPlatform[]).map((os) => (
                  <label key={os} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={relPlatforms.includes(os)}
                      onChange={(e) =>
                        setRelPlatforms((prev) =>
                          e.target.checked ? [...prev, os] : prev.filter((x) => x !== os)
                        )
                      }
                    />
                    {os}
                  </label>
                ))}
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <Send size={14} /> Rollout Update (Auto-Clears Form)
            </button>
          </form>

          <div className="card">
            <strong style={{ display: 'block', marginBottom: 12 }}>Active Rollout</strong>
            {config?.appRelease ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div><strong>Version:</strong> v{config.appRelease.latestVersion}</div>
                <div className="muted" style={{ wordBreak: 'break-all' }}>{config.appRelease.downloadUrl}</div>
                <div className="muted">{config.appRelease.releaseNotes}</div>
                <button className="btn" onClick={() => void handleClearRollout()}>
                  Pause / Clear Rollout
                </button>
              </div>
            ) : (
              <div className="muted">No active software update rollout.</div>
            )}
          </div>
        </section>
      )}

      {activeTab === 'killswitch' && config && (
        <div className="card" style={{ maxWidth: 640 }}>
          <strong style={{ display: 'block', marginBottom: 14 }}>Emergency Kill-Switch &amp; Maintenance Mode</strong>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={config.killSwitch?.disableRemoteThemes ?? false}
              onChange={(e) =>
                setConfig({
                  ...config,
                  killSwitch: { ...config.killSwitch, disableRemoteThemes: e.target.checked }
                })
              }
            />
            Disable Remote Themes (forces browsers back to local Black/White theme)
          </label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={config.killSwitch?.pauseTelemetry ?? false}
              onChange={(e) =>
                setConfig({
                  ...config,
                  killSwitch: { ...config.killSwitch, pauseTelemetry: e.target.checked }
                })
              }
            />
            Pause Telemetry Pings globally
          </label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, fontSize: 13.5 }}>
            <input
              type="checkbox"
              checked={config.killSwitch?.maintenanceMode ?? false}
              onChange={(e) =>
                setConfig({
                  ...config,
                  killSwitch: { ...config.killSwitch, maintenanceMode: e.target.checked }
                })
              }
            />
            Enable Maintenance Mode Banner across all browsers
          </label>
          <label className="field">
            <span className="muted">Maintenance Message</span>
            <input
              className="input"
              value={config.killSwitch?.maintenanceMessage || ''}
              onChange={(e) =>
                setConfig({
                  ...config,
                  killSwitch: { ...config.killSwitch, maintenanceMessage: e.target.value }
                })
              }
            />
          </label>
          <button className="btn btn-primary" onClick={() => void handlePublishConfig()}>
            <Send size={14} /> Apply Kill-Switch Settings Live
          </button>
        </div>
      )}
    </div>
  );
};
