import React, { useState } from 'react';
import type { PrivateVpnState, VpnProtocol } from '@shared/types';
import { MasoomLogo } from '../components/MasoomLogo';

export const PrivateExplainerPage: React.FC<{
  vpnState: PrivateVpnState;
  onNavigate: (input: string) => void;
}> = ({ vpnState, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(vpnState.profiles.length === 0);
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState<VpnProtocol>('socks5h');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('1080');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [formErr, setFormErr] = useState('');
  const [busy, setBusy] = useState(false);

  const statusColor =
    vpnState.status === 'connected'
      ? '#22c55e'
      : vpnState.status === 'error'
        ? '#ef4444'
        : vpnState.status === 'connecting'
          ? '#f59e0b'
          : 'var(--text-muted)';

  const handleAddProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const parsedPort = Number(port);
    if (!name.trim() || !host.trim() || !Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setFormErr('Please enter a valid server name, host, and port (1–65535).');
      return;
    }
    setBusy(true);
    try {
      await window.masoomAPI.addPrivateVpnProfile({
        name: name.trim(),
        protocol,
        host: host.trim(),
        port: parsedPort,
        username: username.trim() || undefined,
        password: password || undefined
      });
      setName('');
      setHost('');
      setPort('1080');
      setUsername('');
      setPassword('');
      setShowAddForm(false);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'Failed to save VPN server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 760, margin: '36px auto', padding: '0 24px 48px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <MasoomLogo size={44} />
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>Private Window</h1>
          <div className="muted">
            In-memory ephemeral session — zero local history or cookies saved after closing.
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
          placeholder="Search or enter URL privately..."
          style={{
            flex: 1,
            height: 44,
            padding: '0 16px',
            borderRadius: 999,
            border: '1px solid var(--border)',
            background: 'var(--bg-chrome)',
            color: 'var(--text)',
            fontSize: 14,
            outline: 'none'
          }}
        />
        <button type="submit" className="btn-primary" style={{ borderRadius: 999, padding: '0 20px' }}>
          Go
        </button>
      </form>

      {/* Private Mode VPN Card */}
      <div className="card" data-testid="private-vpn-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ margin: 0 }}>Private Mode VPN</h3>
              <span
                data-testid="private-vpn-status"
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: 999,
                  border: `1px solid ${statusColor}`,
                  color: statusColor,
                  textTransform: 'uppercase'
                }}
              >
                {vpnState.status}
              </span>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>
              {vpnState.status === 'connected'
                ? `Tunnel active${vpnState.exitIp ? ` · Exit IP: ${vpnState.exitIp}` : ''}${vpnState.latencyMs !== undefined ? ` · ${vpnState.latencyMs}ms` : ''}`
                : vpnState.errorMessage
                  ? vpnState.errorMessage
                  : 'Route Private Window traffic through an encrypted SOCKS5h/HTTPS VPN endpoint.'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn-secondary"
              disabled={busy || !vpnState.activeProfileId}
              onClick={() => void window.masoomAPI.testPrivateVpn()}
            >
              Test Connection
            </button>
            <button
              data-testid="private-vpn-toggle-btn"
              className={vpnState.enabled ? 'btn-danger' : 'btn-primary'}
              disabled={busy || (!vpnState.enabled && vpnState.profiles.length === 0)}
              onClick={() => void window.masoomAPI.togglePrivateVpn(!vpnState.enabled)}
            >
              {vpnState.enabled ? 'Disconnect VPN' : 'Connect VPN'}
            </button>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={vpnState.killSwitch}
            onChange={(e) => void window.masoomAPI.togglePrivateVpn(vpnState.enabled, e.target.checked)}
          />
          <span>
            <strong>Fail-Closed Kill-Switch:</strong> Block all Private Mode requests if the VPN is disconnected or unreachable (prevents clearnet IP leaks).
          </span>
        </label>

        {vpnState.profiles.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Saved VPN / Proxy Servers</span>
              <button className="btn-secondary" style={{ fontSize: 12 }} onClick={() => setShowAddForm((v) => !v)}>
                {showAddForm ? 'Cancel' : '+ Add Server'}
              </button>
            </div>
            {vpnState.profiles.map((p) => {
              const selected = p.id === vpnState.activeProfileId;
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                    background: 'var(--bg)'
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 }}>
                    <input
                      type="radio"
                      name="private-vpn-profile"
                      checked={selected}
                      onChange={() => void window.masoomAPI.selectPrivateVpnProfile(p.id)}
                    />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{p.name}</span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {p.protocol}://{p.host}:{p.port}
                    </span>
                  </label>
                  <button
                    className="btn-secondary"
                    style={{ fontSize: 11, padding: '3px 8px' }}
                    onClick={() => void window.masoomAPI.removePrivateVpnProfile(p.id)}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {(showAddForm || vpnState.profiles.length === 0) && (
          <form
            onSubmit={handleAddProfile}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 8,
              padding: 12,
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--bg)'
            }}
          >
            <input
              className="input-field"
              placeholder="Server Name (e.g. NL Proxy)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <select
              className="input-field"
              value={protocol}
              onChange={(e) => setProtocol(e.target.value as VpnProtocol)}
            >
              <option value="socks5h">SOCKS5h (DNS via VPN)</option>
              <option value="socks5">SOCKS5</option>
              <option value="https">HTTPS Proxy</option>
              <option value="http">HTTP Proxy</option>
            </select>
            <input
              className="input-field"
              placeholder="Host / IP (e.g. 127.0.0.1)"
              value={host}
              onChange={(e) => setHost(e.target.value)}
            />
            <input
              className="input-field"
              placeholder="Port (e.g. 1080)"
              value={port}
              onChange={(e) => setPort(e.target.value)}
            />
            <input
              className="input-field"
              placeholder="Username (optional)"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <input
              className="input-field"
              type="password"
              placeholder="Password (optional)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ color: '#ef4444', fontSize: 12 }}>{formErr}</span>
              <button type="submit" className="btn-primary" disabled={busy}>
                Save VPN Server
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>What Masoom Protects in This Window</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>History, cookies, cache, search queries, and form data are never written to SQLite or disk.</li>
          <li>Third-party cookies are blocked and WebRTC non-proxied UDP is strictly disabled.</li>
          <li>Ad and tracker blocking remains active with zero persistent storage.</li>
        </ul>
      </div>

      <div className="card" style={{ borderColor: 'var(--warn)' }}>
        <h3 style={{ marginTop: 0, color: 'var(--warn)' }}>Important Privacy Limitations</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>
            <strong>Without VPN:</strong> Your ISP, employer, or school network can still see sites you visit.
          </li>
          <li>
            <strong>With VPN:</strong> Your VPN provider sees your destination traffic instead of your ISP; use <code>SOCKS5h</code> to prevent local DNS leaks.
          </li>
          <li>
            <strong>Logins &amp; Fingerprinting:</strong> Signing into personal accounts still identifies you to those websites.
          </li>
        </ul>
      </div>
    </div>
  );
};
