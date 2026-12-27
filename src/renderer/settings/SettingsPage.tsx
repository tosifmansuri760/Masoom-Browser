import React, { useEffect, useState } from 'react';
import type {
  AdblockStats,
  BookmarkFolder,
  BookmarkItem,
  BrowserSettings,
  DownloadItem,
  ExtensionInfo,
  HistoryItem,
  LayoutMode,
  PermissionRecord,
  SearchEngineId,
  SystemVersions,
  ThemeMode,
  ThemePreset,
  VpnProtocol,
  WebRtcPolicy
} from '@shared/types';

interface SettingsPageProps {
  section: string;
  settings: BrowserSettings;
  bookmarksData: { bookmarks: BookmarkItem[]; folders: BookmarkFolder[] };
  downloads: DownloadItem[];
  adblockStats: AdblockStats;
  onSelectSection: (s: string) => void;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onOpenClearData: () => void;
}

const SECTIONS = [
  { id: 'general', label: 'General & Search', keywords: 'startup homepage language default browser search engine' },
  { id: 'appearance', label: 'Appearance & Sidebar', keywords: 'theme dark light matte graphite sidebar layout mascot accent color clock shortcuts' },
  { id: 'privacy', label: 'Privacy & Security', keywords: 'https cookies tracking webrtc fingerprint clear data' },
  { id: 'private', label: 'Private Browsing & VPN', keywords: 'incognito private clear close vpn proxy socks5 kill-switch' },
  { id: 'analytics', label: 'Analytics & Live Admin', keywords: 'telemetry analytics ping remote config live theme server' },
  { id: 'adblock', label: 'Ad Blocker & Filters', keywords: 'adblock easylist easyprivacy cosmetic allowlist' },
  { id: 'permissions', label: 'Site Permissions', keywords: 'camera microphone location notifications usb' },
  { id: 'performance', label: 'Performance', keywords: 'memory saver suspension timeout hardware acceleration ram' },
  { id: 'bookmarks', label: 'Bookmarks', keywords: 'bookmarks folders' },
  { id: 'history', label: 'History', keywords: 'history visited' },
  { id: 'downloads', label: 'Downloads', keywords: 'downloads folder save path' },
  { id: 'extensions', label: 'Extensions', keywords: 'extensions developer mode unpacked manifest' },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', keywords: 'shortcuts hotkeys keybindings' },
  { id: 'about', label: 'Reset & About Masoom', keywords: 'about version electron chromium updates reset defaults' }
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  section,
  settings,
  bookmarksData,
  downloads,
  adblockStats,
  onSelectSection,
  onClose,
  onNavigate,
  onOpenClearData
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [extensions, setExtensions] = useState<ExtensionInfo[]>([]);
  const [versions, setVersions] = useState<SystemVersions | null>(null);
  const [customRulesText, setCustomRulesText] = useState((settings.adblock.customRules || []).join('\n'));
  const [allowlistInput, setAllowlistInput] = useState('');
  const [folderInput, setFolderInput] = useState('');
  const [listUpdateMsg, setListUpdateMsg] = useState('');
  const [newEngineName, setNewEngineName] = useState('');
  const [newEngineUrl, setNewEngineUrl] = useState('');
  const [engineError, setEngineError] = useState('');
  const [hwRestartNeeded, setHwRestartNeeded] = useState(false);
  const [updateCheckMsg, setUpdateCheckMsg] = useState('');
  const [licensesText, setLicensesText] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [vpnName, setVpnName] = useState('');
  const [vpnProto, setVpnProto] = useState<VpnProtocol>('socks5h');
  const [vpnHost, setVpnHost] = useState('');
  const [vpnPort, setVpnPort] = useState('1080');
  const [vpnUser, setVpnUser] = useState('');
  const [vpnPass, setVpnPass] = useState('');
  const [vpnMsg, setVpnMsg] = useState('');

  useEffect(() => {
    setCustomRulesText((settings.adblock.customRules || []).join('\n'));
  }, [settings.adblock.customRules]);

  useEffect(() => {
    if (section === 'history') void window.masoomAPI.getHistory().then(setHistory);
    if (section === 'permissions') void window.masoomAPI.getPermissions().then(setPermissions);
    if (section === 'extensions') void window.masoomAPI.getExtensions().then(setExtensions);
    if (section === 'about') void window.masoomAPI.getSystemVersions().then(setVersions);
  }, [section]);

  const update = (partial: Record<string, unknown>) => window.masoomAPI.updateSettings(partial);

  const filteredSections = SECTIONS.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q);
  });

  return (
    <div style={{ display: 'flex', minHeight: '100%' }}>
      <aside
        style={{
          width: 240,
          background: 'var(--bg-chrome)',
          borderRight: '1px solid var(--border)',
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 4
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)', padding: '6px 10px' }}>
          MASOOM CONTROL CENTER
        </div>
        <input
          placeholder="Search settings..."
          value={searchQuery}
          onChange={(e) => {
            const val = e.target.value;
            setSearchQuery(val);
            const firstMatch = SECTIONS.find(
              (s) =>
                s.label.toLowerCase().includes(val.trim().toLowerCase()) ||
                s.keywords.toLowerCase().includes(val.trim().toLowerCase())
            );
            if (firstMatch && val.trim()) {
              onSelectSection(firstMatch.id);
            }
          }}
          style={{
            margin: '4px 0 8px',
            padding: '7px 10px',
            borderRadius: 8,
            border: '1px solid var(--border)',
            background: 'var(--bg-input)',
            color: 'var(--text)',
            fontSize: 12.5
          }}
        />
        {filteredSections.map((s) => (
          <button
            key={s.id}
            onClick={() => onSelectSection(s.id)}
            style={{
              textAlign: 'left',
              padding: '8px 12px',
              borderRadius: 8,
              border: 'none',
              cursor: 'pointer',
              background: section === s.id ? 'var(--bg-tab-active)' : 'transparent',
              color: section === s.id ? 'var(--text)' : 'var(--text-muted)',
              fontWeight: section === s.id ? 600 : 400
            }}
          >
            {s.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="btn-secondary" onClick={onClose}>
          Return to Tab
        </button>
      </aside>

      <div style={{ flex: 1, padding: '28px 36px', maxWidth: 860, overflowY: 'auto' }}>
        {section === 'general' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ marginTop: 0 }}>General &amp; Search Engines</h2>
            <label>
              <div className="muted">Default Search Engine</div>
              <select
                value={settings.general.searchEngine}
                onChange={(e) => void update({ general: { searchEngine: e.target.value as SearchEngineId } })}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="duckduckgo">DuckDuckGo</option>
                <option value="startpage">Startpage</option>
                <option value="brave">Brave Search</option>
                <option value="google">Google</option>
                <option value="custom">Custom Search Engine</option>
              </select>
            </label>
            {settings.general.searchEngine === 'custom' && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>Custom Search Engines (%s template)</div>
                {(settings.general.customSearchEngines || []).map((eng) => (
                  <div key={eng.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                      <input
                        type="radio"
                        name="custom-engine"
                        checked={settings.general.customSearchEngineId === eng.id}
                        onChange={() =>
                          void update({
                            general: { customSearchEngineId: eng.id, customSearchUrl: eng.queryUrl }
                          })
                        }
                      />
                      <span><strong>{eng.name}</strong> <span className="muted" style={{ fontSize: 12 }}>{eng.queryUrl}</span></span>
                    </label>
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        const next = (settings.general.customSearchEngines || []).filter((x) => x.id !== eng.id);
                        void update({ general: { customSearchEngines: next } });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    value={newEngineName}
                    onChange={(e) => setNewEngineName(e.target.value)}
                    placeholder="Engine name (e.g. SearXNG)"
                    style={{ width: 170, padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  />
                  <input
                    value={newEngineUrl}
                    onChange={(e) => setNewEngineUrl(e.target.value)}
                    placeholder="https://searx.example/search?q=%s"
                    style={{ flex: 1, minWidth: 220, padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  />
                  <button
                    className="btn-secondary"
                    onClick={() => {
                      setEngineError('');
                      const url = newEngineUrl.trim();
                      const name = newEngineName.trim();
                      if (!name || !/^https?:\/\//i.test(url) || !url.includes('%s')) {
                        setEngineError('Provide a name and an http(s):// URL containing %s.');
                        return;
                      }
                      const id = `eng-${Date.now()}`;
                      const next = [...(settings.general.customSearchEngines || []), { id, name, queryUrl: url }];
                      void update({
                        general: {
                          customSearchEngines: next,
                          customSearchEngineId: id,
                          customSearchUrl: url
                        }
                      });
                      setNewEngineName('');
                      setNewEngineUrl('');
                    }}
                  >
                    Add Engine
                  </button>
                </div>
                {engineError && <div style={{ color: 'var(--danger)', fontSize: 12 }}>{engineError}</div>}
              </div>
            )}
            <label>
              <div className="muted">Language</div>
              <select
                value={settings.general.language || 'en-US'}
                onChange={(e) => void update({ general: { language: e.target.value } })}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="en-US">English (United States)</option>
                <option value="en-GB">English (United Kingdom)</option>
                <option value="fr">Français</option>
                <option value="de">Deutsch</option>
                <option value="es">Español</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="ja">日本語</option>
              </select>
            </label>
            <label>
              <div className="muted">On Startup</div>
              <select
                value={settings.general.startupBehavior || 'restore'}
                onChange={(e) =>
                  void update({
                    general: {
                      startupBehavior: e.target.value as 'restore' | 'newtab' | 'homepage',
                      restoreSessionOnStartup: e.target.value === 'restore'
                    }
                  })
                }
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="restore">Continue where you left off</option>
                <option value="newtab">Open New Tab page</option>
                <option value="homepage">Open specific homepage</option>
              </select>
            </label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={settings.general.showBookmarksBar}
                onChange={(e) => void update({ general: { showBookmarksBar: e.target.checked } })}
              />
              Show Bookmarks Bar
            </label>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={settings.general.showHomeButton}
                onChange={(e) => void update({ general: { showHomeButton: e.target.checked } })}
              />
              Show Home Button in Toolbar
            </label>
            <div>
              <button className="btn-secondary" onClick={() => void window.masoomAPI.setDefaultBrowser()}>
                Set Masoom as Default Browser
              </button>
            </div>
          </div>
        )}

        {section === 'appearance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 style={{ marginTop: 0 }}>Appearance &amp; Sidebar</h2>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className={settings.appearance.theme !== 'light' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => void update({ appearance: { themePreset: 'matte-graphite', theme: 'dark' } })}
              >
                Black (Matte Dark)
              </button>
              <button
                className={settings.appearance.theme === 'light' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => void update({ appearance: { themePreset: 'crisp-light', theme: 'light' } })}
              >
                White (Crisp Light)
              </button>
            </div>
            <label>
              <div className="muted">Browser Layout</div>
              <select
                value={settings.appearance.layoutMode || 'sidebar'}
                onChange={(e) => void update({ appearance: { layoutMode: e.target.value as LayoutMode } })}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="sidebar">Matte Graphite Left Sidebar (Default)</option>
                <option value="top">Classic Top Tabs &amp; Toolbar</option>
              </select>
            </label>
            <label>
              <div className="muted">Theme Preset</div>
              <select
                value={settings.appearance.themePreset || 'matte-graphite'}
                onChange={(e) => {
                  const preset = e.target.value as ThemePreset;
                  const mode: ThemeMode = preset === 'crisp-light' ? 'light' : 'dark';
                  void update({ appearance: { themePreset: preset, theme: mode } });
                }}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="matte-graphite">Matte Graphite (Default)</option>
                <option value="crisp-light">Crisp Light</option>
                <option value="warm-espresso">Warm Espresso</option>
                <option value="nordic-slate">Nordic Slate</option>
              </select>
            </label>
            <label>
              <div className="muted">Color Mode</div>
              <select
                value={settings.appearance.theme}
                onChange={(e) => void update({ appearance: { theme: e.target.value as ThemeMode } })}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
                <option value="system">System (Automatic OS Detection)</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span>Accent Color</span>
              <input
                type="color"
                value={settings.appearance.accentColor}
                onChange={(e) => void update({ appearance: { accentColor: e.target.value } })}
              />
            </label>
            <label>
              <div className="muted">New Tab Custom Background Image URL (optional)</div>
              <input
                value={settings.appearance.newTabBackground}
                onChange={(e) => void update({ appearance: { newTabBackground: e.target.value } })}
                placeholder="default or https://..."
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              />
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.appearance.showMascot ?? true}
                onChange={(e) => void update({ appearance: { showMascot: e.target.checked } })}
              />
              Show Explorer Mascot illustration on New Tab page
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.appearance.showClock}
                onChange={(e) => void update({ appearance: { showClock: e.target.checked } })}
              />
              Show clock &amp; date on New Tab page
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.appearance.showShortcuts}
                onChange={(e) => void update({ appearance: { showShortcuts: e.target.checked } })}
              />
              Show quick-access shortcuts on New Tab page
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.appearance.showPrivacyStats}
                onChange={(e) => void update({ appearance: { showPrivacyStats: e.target.checked } })}
              />
              Show real-time privacy stats on New Tab page
            </label>
          </div>
        )}

        {section === 'privacy' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Privacy &amp; Security</h2>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privacy.httpsFirst}
                onChange={(e) => void update({ privacy: { httpsFirst: e.target.checked } })}
              />
              HTTPS-First Mode (upgrade HTTP navigations to HTTPS when possible)
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privacy.blockThirdPartyCookies}
                onChange={(e) => void update({ privacy: { blockThirdPartyCookies: e.target.checked } })}
              />
              Block third-party cookies
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privacy.stripTrackingParams}
                onChange={(e) => void update({ privacy: { stripTrackingParams: e.target.checked } })}
              />
              Strip URL tracking parameters (utm_*, fbclid, gclid, etc.)
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privacy.fingerprintingResistance}
                onChange={(e) => void update({ privacy: { fingerprintingResistance: e.target.checked } })}
              />
              WebRTC non-proxied UDP restriction &amp; fingerprinting hardening
            </label>
            <label>
              <div className="muted">WebRTC IP Handling Policy (Normal &amp; Private Windows)</div>
              <select
                value={settings.privacy.webrtcPolicy || 'disable_non_proxied_udp'}
                onChange={(e) => void update({ privacy: { webrtcPolicy: e.target.value as WebRtcPolicy } })}
                style={{ width: '100%', padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="disable_non_proxied_udp">Disable Non-Proxied UDP (Recommended)</option>
                <option value="default_public_interface_only">Default Public Interface Only</option>
                <option value="default">Default (Unrestricted)</option>
              </select>
            </label>
            <div style={{ marginTop: 10 }}>
              <button className="btn-danger" onClick={onOpenClearData}>
                Clear Browsing Data...
              </button>
            </div>
          </div>
        )}

        {section === 'private' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Private Browsing &amp; VPN</h2>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privateMode.blockThirdPartyCookies}
                onChange={(e) => void update({ privateMode: { blockThirdPartyCookies: e.target.checked } })}
              />
              Block all third-party cookies in Private windows
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.privateMode.clearOnClose}
                onChange={(e) => void update({ privateMode: { clearOnClose: e.target.checked } })}
              />
              Destroy all storage, cache, and auth data when Private window closes
            </label>

            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>Private Mode VPN</strong>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Applies strictly to Private windows. Normal windows remain direct.
                  </div>
                </div>
                <button
                  className={settings.privateMode.vpn.enabled ? 'btn-danger' : 'btn-primary'}
                  disabled={!settings.privateMode.vpn.enabled && settings.privateMode.vpn.profiles.length === 0}
                  onClick={() => void window.masoomAPI.togglePrivateVpn(!settings.privateMode.vpn.enabled)}
                >
                  {settings.privateMode.vpn.enabled ? 'Disable VPN' : 'Enable VPN'}
                </button>
              </div>

              <label style={{ display: 'flex', gap: 10 }}>
                <input
                  type="checkbox"
                  checked={settings.privateMode.vpn.killSwitch}
                  onChange={(e) =>
                    void window.masoomAPI.togglePrivateVpn(settings.privateMode.vpn.enabled, e.target.checked)
                  }
                />
                <span>
                  <strong>Fail-Closed Kill-Switch:</strong> Block all Private Mode requests if the VPN is disconnected or unreachable.
                </span>
              </label>

              {settings.privateMode.vpn.profiles.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {settings.privateMode.vpn.profiles.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: '1px solid var(--border)'
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="settings-vpn-profile"
                          checked={p.id === settings.privateMode.vpn.activeProfileId}
                          onChange={() => void window.masoomAPI.selectPrivateVpnProfile(p.id)}
                        />
                        <strong>{p.name}</strong>
                        <span className="muted" style={{ fontSize: 12 }}>
                          {p.protocol}://{p.host}:{p.port}
                        </span>
                      </label>
                      <button
                        className="btn-secondary"
                        style={{ fontSize: 11, padding: '2px 8px' }}
                        onClick={() => void window.masoomAPI.removePrivateVpnProfile(p.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
                <input
                  className="input-field"
                  placeholder="Server name"
                  value={vpnName}
                  onChange={(e) => setVpnName(e.target.value)}
                />
                <select
                  className="input-field"
                  value={vpnProto}
                  onChange={(e) => setVpnProto(e.target.value as VpnProtocol)}
                >
                  <option value="socks5h">SOCKS5h (DNS via VPN)</option>
                  <option value="socks5">SOCKS5</option>
                  <option value="https">HTTPS Proxy</option>
                  <option value="http">HTTP Proxy</option>
                </select>
                <input
                  className="input-field"
                  placeholder="Host / IP"
                  value={vpnHost}
                  onChange={(e) => setVpnHost(e.target.value)}
                />
                <input
                  className="input-field"
                  placeholder="Port"
                  value={vpnPort}
                  onChange={(e) => setVpnPort(e.target.value)}
                />
                <input
                  className="input-field"
                  placeholder="Username (optional)"
                  value={vpnUser}
                  onChange={(e) => setVpnUser(e.target.value)}
                />
                <input
                  className="input-field"
                  type="password"
                  placeholder="Password (optional)"
                  value={vpnPass}
                  onChange={(e) => setVpnPass(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="muted" style={{ fontSize: 12 }}>{vpnMsg}</span>
                <button
                  className="btn-primary"
                  onClick={async () => {
                    const pNum = Number(vpnPort);
                    if (!vpnName.trim() || !vpnHost.trim() || !Number.isInteger(pNum) || pNum < 1 || pNum > 65535) {
                      setVpnMsg('Enter a valid name, host, and port.');
                      return;
                    }
                    await window.masoomAPI.addPrivateVpnProfile({
                      name: vpnName.trim(),
                      protocol: vpnProto,
                      host: vpnHost.trim(),
                      port: pNum,
                      username: vpnUser.trim() || undefined,
                      password: vpnPass || undefined
                    });
                    setVpnName('');
                    setVpnHost('');
                    setVpnPort('1080');
                    setVpnUser('');
                    setVpnPass('');
                    setVpnMsg('VPN server saved.');
                  }}
                >
                  Add VPN Server
                </button>
              </div>
            </div>
          </div>
        )}

        {section === 'analytics' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Analytics &amp; Live Admin Sync</h2>
            <div className="card">
              <strong>Privacy Disclosure:</strong> When enabled, Masoom sends only a random anonymous{' '}
              <code>installId</code>, app version, and OS platform to calculate total installs, DAU, and online users.
              Masoom never collects browsing history, visited URLs, search queries, or personal data.
            </div>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.telemetry?.enabled ?? true}
                onChange={(e) => void update({ telemetry: { enabled: e.target.checked } })}
              />
              Send anonymous usage heartbeat (install ID, version, OS only)
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.telemetry?.allowLiveAdminThemes ?? true}
                onChange={(e) => void update({ telemetry: { allowLiveAdminThemes: e.target.checked } })}
              />
              Allow Live Admin Themes, New Tab artwork &amp; announcement updates
            </label>
          </div>
        )}

        {section === 'adblock' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Ad Blocker &amp; Filter Lists</h2>
            <div className="card">
              Blocked so far: <strong>{adblockStats.totalBlockedAds}</strong> ads &amp;{' '}
              <strong>{adblockStats.totalBlockedTrackers}</strong> trackers.
            </div>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.adblock.enabled}
                onChange={(e) => void update({ adblock: { enabled: e.target.checked } })}
              />
              Enable Network Ad &amp; Tracker Blocking
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.adblock.cosmeticEnabled}
                onChange={(e) => void update({ adblock: { cosmeticEnabled: e.target.checked } })}
              />
              Enable Cosmetic Element Hiding
            </label>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button
                className="btn-secondary"
                onClick={async () => {
                  const res = await window.masoomAPI.updateFilterLists();
                  setListUpdateMsg(`${res.message} (${res.rulesCount} lines)`);
                }}
              >
                Update Filter Lists Now
              </button>
              {listUpdateMsg && <span className="muted">{listUpdateMsg}</span>}
            </div>
            <div>
              <div className="muted" style={{ marginBottom: 6 }}>Custom Filter Rules (EasyList / uBlock syntax)</div>
              <textarea
                rows={7}
                value={customRulesText}
                onChange={(e) => setCustomRulesText(e.target.value)}
                style={{ width: '100%', padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              />
              <button
                className="btn-primary"
                style={{ marginTop: 8 }}
                onClick={() => void update({ adblock: { customRules: customRulesText.split('\n') } })}
              >
                Save Custom Rules
              </button>
            </div>
            <div>
              <div className="muted" style={{ marginBottom: 6 }}>Per-Site Allowlist</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={allowlistInput}
                  onChange={(e) => setAllowlistInput(e.target.value)}
                  placeholder="example.com"
                  style={{ flex: 1, padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
                />
                <button
                  className="btn-secondary"
                  onClick={() => {
                    if (!allowlistInput.trim()) return;
                    void window.masoomAPI.toggleSiteAllowlist(allowlistInput.trim());
                    setAllowlistInput('');
                  }}
                >
                  Add
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                {settings.adblock.siteAllowlist.map((host) => (
                  <button key={host} className="pill-btn" onClick={() => void window.masoomAPI.toggleSiteAllowlist(host)}>
                    {host} ×
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'permissions' && (
          <div>
            <h2 style={{ marginTop: 0 }}>Website Permissions</h2>
            {permissions.length === 0 ? (
              <p className="muted">No saved per-origin permissions. Dangerous permissions are denied by default.</p>
            ) : (
              permissions.map((p) => (
                <div key={p.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div>
                    <strong>{p.origin}</strong> — {p.permission}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <select
                      value={p.decision}
                      onChange={async (e) =>
                        setPermissions(
                          await window.masoomAPI.updatePermission(p.id, e.target.value as 'allow' | 'block')
                        )
                      }
                      style={{ padding: '4px 8px', borderRadius: 6, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
                    >
                      <option value="allow">Allow</option>
                      <option value="block">Block</option>
                    </select>
                    <button
                      className="btn-danger"
                      onClick={async () => setPermissions(await window.masoomAPI.revokePermission(p.id))}
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {section === 'performance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Performance &amp; Memory</h2>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.performance.tabSuspensionEnabled}
                onChange={(e) => void update({ performance: { tabSuspensionEnabled: e.target.checked } })}
              />
              Memory Saver: Automatically suspend inactive background tabs to save RAM
            </label>
            <label>
              <div className="muted">Suspend inactive tabs after</div>
              <select
                value={String(settings.performance.tabSuspensionMinutes)}
                onChange={(e) => void update({ performance: { tabSuspensionMinutes: Number(e.target.value) } })}
                style={{ width: 220, padding: 8, marginTop: 6, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              >
                <option value="5">5 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="0">Never</option>
              </select>
            </label>
            <label style={{ display: 'flex', gap: 10 }}>
              <input
                type="checkbox"
                checked={settings.performance.hardwareAcceleration}
                onChange={(e) => {
                  void update({ performance: { hardwareAcceleration: e.target.checked } });
                  setHwRestartNeeded(true);
                }}
              />
              Use hardware acceleration when available
            </label>
            {hwRestartNeeded && (
              <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderColor: 'var(--accent)' }}>
                <span style={{ fontSize: 13 }}>Restart Masoom to apply hardware acceleration changes.</span>
                <button className="btn-primary" onClick={() => void window.masoomAPI.relaunchApp()}>
                  Restart Now
                </button>
              </div>
            )}
          </div>
        )}

        {section === 'bookmarks' && (
          <div>
            <h2 style={{ marginTop: 0 }}>Bookmarks Manager</h2>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                value={folderInput}
                onChange={(e) => setFolderInput(e.target.value)}
                placeholder="New folder name..."
                style={{ flex: 1, padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
              />
              <button
                className="btn-secondary"
                onClick={() => {
                  if (!folderInput.trim()) return;
                  void window.masoomAPI.addBookmarkFolder(folderInput.trim());
                  setFolderInput('');
                }}
              >
                Create Folder
              </button>
            </div>
            {bookmarksData.bookmarks.map((bm) => (
              <div key={bm.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <div style={{ overflow: 'hidden' }}>
                  <div><strong>{bm.title}</strong></div>
                  <div className="muted">{bm.url}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-secondary" onClick={() => onNavigate(bm.url)}>Open</button>
                  <button className="btn-danger" onClick={() => void window.masoomAPI.removeBookmark(bm.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'history' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ marginTop: 0 }}>Browsing History</h2>
              <button
                className="btn-danger"
                onClick={async () => {
                  await window.masoomAPI.clearHistory();
                  setHistory([]);
                }}
              >
                Clear History
              </button>
            </div>
            {history.map((h) => (
              <div key={h.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <div style={{ overflow: 'hidden' }}>
                  <div><strong>{h.title}</strong></div>
                  <div className="muted">{h.url}</div>
                </div>
                <button className="btn-secondary" onClick={() => onNavigate(h.url)}>Visit</button>
              </div>
            ))}
          </div>
        )}

        {section === 'downloads' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ marginTop: 0 }}>Downloads</h2>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Default Download Location</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {settings.downloads.defaultPath || 'System Downloads folder'}
                  </div>
                </div>
                <button className="btn-secondary" onClick={() => void window.masoomAPI.selectDownloadDir()}>
                  Change Folder…
                </button>
              </div>
              <label style={{ display: 'flex', gap: 10 }}>
                <input
                  type="checkbox"
                  checked={settings.downloads.askWhereToSave}
                  onChange={(e) => void update({ downloads: { askWhereToSave: e.target.checked } })}
                />
                Ask where to save each file before downloading
              </label>
            </div>
            {downloads.length === 0 ? (
              <p className="muted">No downloads yet.</p>
            ) : (
              downloads.map((d) => (
                <div key={d.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <div>
                    <div><strong>{d.fileName}</strong> ({d.state})</div>
                    <div className="muted">{d.savePath}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {d.state === 'progressing' && (
                      <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'pause')}>Pause</button>
                    )}
                    {d.state === 'paused' && (
                      <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'resume')}>Resume</button>
                    )}
                    {(d.state === 'interrupted' || d.state === 'cancelled') && (
                      <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'retry')}>Retry</button>
                    )}
                    {d.state === 'completed' && (
                      <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'show')}>Show in Folder</button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {section === 'extensions' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ marginTop: 0 }}>Extensions</h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={settings.extensions.developerMode}
                    onChange={(e) => void update({ extensions: { developerMode: e.target.checked } })}
                  />
                  Developer Mode
                </label>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    onClose();
                    onNavigate('masoom://extensions');
                  }}
                >
                  Open Extensions Page
                </button>
                {settings.extensions.developerMode && (
                  <button
                    className="btn-primary"
                    onClick={async () => {
                      await window.masoomAPI.loadUnpackedExtension();
                      setExtensions(await window.masoomAPI.getExtensions());
                    }}
                  >
                    Load Unpacked
                  </button>
                )}
              </div>
            </div>
            <div className="card" style={{ marginBottom: 14 }}>
              <strong>Note on Electron Extension Support:</strong> Masoom supports unpacked Manifest V2/V3 extensions
              via Chromium&apos;s Electron extension loader. Full Chrome Web Store API parity (such as Chrome sync or
              browser-action popups requiring Chrome UI surfaces) is not available in Electron.
            </div>
            {extensions.map((ext) => (
              <div key={ext.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <div>
                  <div><strong>{ext.name}</strong> v{ext.version}</div>
                  <div className="muted">Permissions: {ext.permissions.join(', ') || 'None'}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn-secondary"
                    onClick={async () => setExtensions(await window.masoomAPI.toggleExtension(ext.id, !ext.enabled))}
                  >
                    {ext.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={async () => setExtensions(await window.masoomAPI.reloadExtension(ext.id))}
                  >
                    Reload
                  </button>
                  <button
                    className="btn-danger"
                    onClick={async () => setExtensions(await window.masoomAPI.removeExtension(ext.id))}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'shortcuts' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={{ marginTop: 0 }}>Keyboard Shortcuts</h2>
            <div className="card" style={{ display: 'grid', gap: 10 }}>
              {Object.entries(settings.shortcuts || {}).map(([key, binding]) => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 13 }}>{key}</span>
                  <input
                    value={binding}
                    onChange={(e) =>
                      void update({ shortcuts: { ...settings.shortcuts, [key]: e.target.value } })
                    }
                    style={{ width: 200, padding: '6px 10px', borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'about' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ marginTop: 0 }}>Reset &amp; About Masoom</h2>
            <div className="card" style={{ display: 'grid', gap: 6 }}>
              <div><strong>Masoom Browser v{versions?.app || '2.0.0'}</strong></div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                Electron {versions?.electron || '—'} · Chromium {versions?.chrome || '—'} · Node {versions?.node || '—'}
              </div>
              <p className="muted" style={{ margin: '6px 0 0' }}>
                Built on the open-source Chromium engine via Electron, React, TypeScript, SQLite, and @ghostery/adblocker-electron.
                Ships without Google-branded components or Chrome trademarks.
              </p>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                <button
                  className="btn-secondary"
                  onClick={() => setUpdateCheckMsg(`Masoom v${versions?.app || '2.0.0'} is up to date (offline build).`)}
                >
                  Check for Updates
                </button>
                <button
                  className="btn-secondary"
                  onClick={async () => {
                    if (licensesText) {
                      setLicensesText('');
                    } else {
                      setLicensesText(await window.masoomAPI.getThirdPartyLicenses());
                    }
                  }}
                >
                  {licensesText ? 'Hide Third-Party Licenses' : 'Third-Party Licenses'}
                </button>
                {updateCheckMsg && <span className="muted" style={{ fontSize: 12.5 }}>{updateCheckMsg}</span>}
              </div>
              {licensesText && (
                <pre
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: 8,
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border)',
                    fontSize: 11.5,
                    maxHeight: 260,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap'
                  }}
                >
                  {licensesText}
                </pre>
              )}
            </div>
            <div>
              <button className="btn-danger" onClick={() => setResetModalOpen(true)}>
                Reset All Settings to Defaults
              </button>
            </div>
            {resetModalOpen && (
              <div className="card" style={{ borderColor: 'var(--danger)', display: 'grid', gap: 10 }}>
                <strong>Confirm Reset to Defaults</strong>
                <span className="muted" style={{ fontSize: 13 }}>
                  This will restore all General, Appearance, Privacy, Ad Blocker, and Performance settings to their defaults.
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn-secondary" onClick={() => setResetModalOpen(false)}>
                    Cancel
                  </button>
                  <button
                    className="btn-danger"
                    onClick={async () => {
                      await window.masoomAPI.resetSettings();
                      setResetModalOpen(false);
                    }}
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
