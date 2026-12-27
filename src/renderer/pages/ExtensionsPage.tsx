import React, { useEffect, useState } from 'react';
import type { BrowserSettings, ExtensionInfo } from '@shared/types';

interface ExtensionsPageProps {
  settings: BrowserSettings;
}

export const ExtensionsPage: React.FC<ExtensionsPageProps> = ({ settings }) => {
  const [extensions, setExtensions] = useState<ExtensionInfo[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [manualPath, setManualPath] = useState('');
  const devMode = settings.extensions.developerMode;

  useEffect(() => {
    void window.masoomAPI.getExtensions().then(setExtensions);
  }, []);

  const toggleDevMode = (enabled: boolean) => {
    void window.masoomAPI.updateSettings({ extensions: { developerMode: enabled } });
  };

  const handleLoadUnpacked = async (pathOverride?: string) => {
    setErrorMsg('');
    try {
      const ext = await window.masoomAPI.loadUnpackedExtension(pathOverride);
      if (ext) {
        setExtensions(await window.masoomAPI.getExtensions());
        setManualPath('');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load unpacked extension.');
    }
  };

  return (
    <div style={{ maxWidth: 940, margin: '0 auto', padding: '28px 24px', display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Extensions</h1>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
            Manage unpacked Chromium extensions for normal browsing sessions.
          </p>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={devMode}
            onChange={(e) => toggleDevMode(e.target.checked)}
          />
          Developer Mode
        </label>
      </div>

      {devMode && (
        <div className="card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className="btn-primary" onClick={() => void handleLoadUnpacked()}>
              Load Unpacked Extension…
            </button>
            <input
              className="input"
              style={{ flex: 1, minWidth: 240 }}
              placeholder="Or paste extension folder path (contains manifest.json)…"
              value={manualPath}
              onChange={(e) => setManualPath(e.target.value)}
            />
            <button
              className="btn-secondary"
              disabled={!manualPath.trim()}
              onClick={() => void handleLoadUnpacked(manualPath.trim())}
            >
              Load Path
            </button>
          </div>
          {errorMsg && (
            <div style={{ color: 'var(--danger)', fontSize: 13 }}>{errorMsg}</div>
          )}
        </div>
      )}

      <div className="card" style={{ borderColor: 'var(--border)' }}>
        <strong style={{ fontSize: 13 }}>Electron Extension API Limitations</strong>
        <p className="muted" style={{ fontSize: 12, margin: '6px 0 0', lineHeight: 1.55 }}>
          Masoom uses Electron&apos;s Chromium extension loader (<code>session.loadExtension</code>). Core Manifest V2/V3
          content scripts, declarativeNetRequest, and standard storage APIs work, while Chrome Web Store sync,
          <code>chrome.identity</code>, <code>chrome.tabs.captureVisibleTab</code>, and some Chrome-specific UI surfaces
          are not supported by Electron. Extensions are never auto-loaded into Private or Tor windows.
        </p>
      </div>

      {extensions.length === 0 ? (
        <div className="card muted" style={{ fontSize: 13 }}>
          No extensions installed. Enable Developer Mode above to load an unpacked Chromium extension.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {extensions.map((ext) => (
            <div key={ext.id} className="card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  {ext.iconDataUrl ? (
                    <img
                      src={ext.iconDataUrl}
                      alt={ext.name}
                      style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'contain' }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background: 'var(--bg-chrome)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 15
                      }}
                    >
                      {ext.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{ext.name}</strong>
                      <span className="muted" style={{ fontSize: 12 }}>v{ext.version}</span>
                      <span
                        style={{
                          fontSize: 11,
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: 'var(--bg-chrome)',
                          border: '1px solid var(--border)'
                        }}
                      >
                        MV{ext.manifestVersion || 3}
                      </span>
                    </div>
                    {ext.description && (
                      <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{ext.description}</div>
                    )}
                    <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{ext.path}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    className="btn-secondary"
                    onClick={() => void window.masoomAPI.toggleExtension(ext.id, !ext.enabled).then(setExtensions)}
                  >
                    {ext.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() => void window.masoomAPI.reloadExtension(ext.id).then(setExtensions)}
                  >
                    Reload
                  </button>
                  <button
                    className="btn-secondary"
                    onClick={() => void window.masoomAPI.removeExtension(ext.id).then(setExtensions)}
                  >
                    Remove
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="muted" style={{ fontSize: 12 }}>Permissions:</span>
                {ext.permissions.length === 0 ? (
                  <span className="muted" style={{ fontSize: 12 }}>None requested</span>
                ) : (
                  ext.permissions.map((perm) => (
                    <span
                      key={perm}
                      style={{
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: 'var(--bg-chrome)',
                        border: '1px solid var(--border)'
                      }}
                    >
                      {perm}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
