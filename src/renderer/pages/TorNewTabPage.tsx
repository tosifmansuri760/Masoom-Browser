import React, { useState } from 'react';
import type { TorState } from '@shared/types';
import { MasoomLogo } from '../components/MasoomLogo';

export const TorNewTabPage: React.FC<{
  torState: TorState;
  onNavigate: (input: string) => void;
  onNewIdentity: () => void;
  onReconnect: () => void;
}> = ({ torState, onNavigate, onNewIdentity, onReconnect }) => {
  const [query, setQuery] = useState('');

  return (
    <div style={{ maxWidth: 800, margin: '42px auto', padding: '0 24px 48px', display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <MasoomLogo size={46} />
          <div>
            <h1 style={{ margin: 0, fontSize: 26 }}>Private Window with Tor</h1>
            <div className="muted">
              {torState.message} · SOCKS5h {torState.socksHost}:{torState.socksPort}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-primary" onClick={onNewIdentity}>
            New Identity
          </button>
          {torState.status !== 'connected' && (
            <button className="btn-secondary" onClick={onReconnect}>
              Reconnect
            </button>
          )}
        </div>
      </div>

      {/* Live Bootstrap Progress Bar */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 13 }}>
          <strong>Tor Network Bootstrap</strong>
          <span>{torState.bootstrapProgress}% ({torState.status})</span>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-input)', overflow: 'hidden' }}>
          <div
            style={{
              height: '100%',
              width: `${torState.bootstrapProgress}%`,
              background: torState.status === 'connected' ? 'var(--success)' : torState.status === 'error' ? 'var(--danger)' : 'var(--accent)',
              transition: 'width 200ms ease'
            }}
          />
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
          placeholder="Search or browse privately over Tor..."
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
        <button type="submit" className="btn-primary">Go</button>
      </form>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Tor Fail-Closed &amp; Leak Protections</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>All traffic and DNS queries route strictly through Tor&apos;s <code>socks5h://</code> proxy.</li>
          <li>WebRTC non-proxied UDP is disabled to prevent local/public IP leaks.</li>
          <li>
            <strong>Fail-Closed:</strong> If Tor disconnects, all HTTP/HTTPS/WebSocket requests are blocked rather
            than falling back to your normal internet connection.
          </li>
        </ul>
      </div>

      <div className="card" style={{ borderColor: 'var(--warn)' }}>
        <h3 style={{ marginTop: 0, color: 'var(--warn)' }}>Honest Privacy Disclaimer</h3>
        <p style={{ margin: 0, lineHeight: 1.65 }}>
          Tor reduces network-level traceability and hides your IP address from destination sites, but it does{' '}
          <strong>not</strong> guarantee complete anonymity. Logging into personal accounts, behavioral tracking,
          and advanced browser fingerprinting can still identify you. Tor routing also results in slower browsing speeds.
        </p>
      </div>
    </div>
  );
};
