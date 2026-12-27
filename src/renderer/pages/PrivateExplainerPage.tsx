import React, { useState } from 'react';
import type { TorState, WindowMode } from '@shared/types';
import { MasoomLogo } from '../components/MasoomLogo';

export const PrivateExplainerPage: React.FC<{
  mode: WindowMode;
  torState: TorState;
  onNavigate: (input: string) => void;
}> = ({ mode, torState, onNavigate }) => {
  const [query, setQuery] = useState('');

  return (
    <div style={{ maxWidth: 780, margin: '42px auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <MasoomLogo size={44} />
        <div>
          <h1 style={{ margin: 0, fontSize: 26 }}>
            {mode === 'tor' ? 'Private Window with Tor' : 'Private Window'}
          </h1>
          <div className="muted">
            {mode === 'tor'
              ? `Tor status: ${torState.message} (${torState.bootstrapProgress}%)`
              : 'In-memory ephemeral session — zero local history or cookies saved after closing.'}
          </div>
        </div>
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
          placeholder={mode === 'tor' ? 'Search or browse over Tor...' : 'Search or enter URL privately...'}
          style={{
            flex: 1,
            height: 44,
            padding: '0 14px',
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'var(--bg-input)',
            color: 'var(--text)',
            fontSize: 15
          }}
        />
        <button type="submit" className="btn-primary">
          Go
        </button>
      </form>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>What Masoom Protects in This Window</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>History, cookies, cache, search queries, and form data are never written to SQLite or disk.</li>
          <li>Third-party cookies are blocked and WebRTC non-proxied UDP is disabled.</li>
          {mode === 'tor' && (
            <li>
              Traffic is routed through Tor SOCKS5 with <strong>fail-closed</strong> blocking: if Tor disconnects,
              Masoom blocks requests instead of leaking to your direct connection.
            </li>
          )}
        </ul>
      </div>

      <div className="card" style={{ borderColor: 'var(--warn)' }}>
        <h3 style={{ marginTop: 0, color: 'var(--warn)' }}>Important Privacy Limitations</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>
            <strong>Logins &amp; Account Activity:</strong> Signing into personal accounts still identifies you to those websites.
          </li>
          <li>
            <strong>Browser Fingerprinting:</strong> Advanced fingerprinting techniques may still distinguish your device or window characteristics.
          </li>
          <li>
            <strong>Network Speed:</strong> Tor multi-hop routing reduces traceability at the cost of slower page loads.
          </li>
        </ul>
      </div>
    </div>
  );
};
