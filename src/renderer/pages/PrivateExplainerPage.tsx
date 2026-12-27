import React, { useState } from 'react';
import { MasoomLogo } from '../components/MasoomLogo';

export const PrivateExplainerPage: React.FC<{
  onNavigate: (input: string) => void;
}> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');

  return (
    <div style={{ maxWidth: 740, margin: '42px auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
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

      <div className="card">
        <h3 style={{ marginTop: 0 }}>What Masoom Protects in This Window</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>History, cookies, cache, search queries, and form data are never written to SQLite or disk.</li>
          <li>Third-party cookies are blocked and WebRTC non-proxied UDP is restricted.</li>
          <li>Ad and tracker blocking remains active with zero persistent storage.</li>
        </ul>
      </div>

      <div className="card" style={{ borderColor: 'var(--warn)' }}>
        <h3 style={{ marginTop: 0, color: 'var(--warn)' }}>Important Privacy Limitations</h3>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>
            <strong>Network Visibility:</strong> Your ISP, employer, or school network can still see sites you visit.
          </li>
          <li>
            <strong>Logins &amp; Account Activity:</strong> Signing into personal accounts still identifies you to those websites.
          </li>
        </ul>
      </div>
    </div>
  );
};
