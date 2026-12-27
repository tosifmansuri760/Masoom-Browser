import React, { useEffect, useState } from 'react';
import type { AdblockStats, BrowserSettings, CosmeticRuleRecord } from '@shared/types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PrivacyDashboard: React.FC<{
  stats: AdblockStats;
  settings: BrowserSettings;
  onRefreshStats: () => void;
}> = ({ stats, settings, onRefreshStats }) => {
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState('');
  const [cosmeticRules, setCosmeticRules] = useState<CosmeticRuleRecord[]>([]);

  useEffect(() => {
    void window.masoomAPI.getCosmeticRules().then(setCosmeticRules);
  }, []);

  const topBlockedSites = Object.entries(stats.perSiteCounts || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  return (
    <div style={{ maxWidth: 920, margin: '28px auto', padding: '0 24px 48px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 26 }}>Masoom Privacy &amp; Ad Blocker Dashboard</h1>
          <div className="muted">Real-time SQLite-persisted network &amp; cosmetic protection telemetry</div>
        </div>
        <button
          className="btn-primary"
          disabled={updating}
          onClick={async () => {
            setUpdating(true);
            const res = await window.masoomAPI.updateFilterLists();
            setUpdateMsg(`${res.message} (${res.rulesCount.toLocaleString()} active rules)`);
            onRefreshStats();
            setUpdating(false);
          }}
        >
          {updating ? 'Updating...' : 'Update Lists'}
        </button>
      </div>

      {updateMsg && <div className="card">{updateMsg}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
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
          <div className="muted">TOTAL REQUESTS BLOCKED</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>
            {stats.totalBlockedRequests.toLocaleString()}
          </div>
        </div>
        <div className="card">
          <div className="muted">BANDWIDTH SAVED</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', marginTop: 4 }}>
            {formatBytes(stats.estimatedBandwidthSavedBytes)}
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Filter List Status</h3>
        <div className="muted" style={{ marginBottom: 8 }}>
          Active rules: <strong>{stats.activeRulesCount.toLocaleString()}</strong> · Last updated:{' '}
          <strong>
            {stats.lastListUpdateAt ? new Date(stats.lastListUpdateAt).toLocaleString() : 'Bundled Baseline'}
          </strong>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="muted">• Bundled EasyList &amp; EasyPrivacy Baseline (Offline Instant Startup)</div>
          {settings.adblock.filterListUrls.map((u) => (
            <div key={u} className="muted">• {u}</div>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Per-Site Blocked Counts</h3>
          {topBlockedSites.length === 0 ? (
            <div className="muted">No blocked requests recorded yet.</div>
          ) : (
            topBlockedSites.map(([host, count]) => (
              <div key={host} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{host}</span>
                <strong>{count}</strong>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Custom Cosmetic Rules ({cosmeticRules.length})</h3>
          {cosmeticRules.length === 0 ? (
            <div className="muted">Use &quot;Pick Element to Hide&quot; in the Shield menu to add cosmetic rules.</div>
          ) : (
            cosmeticRules.map((r) => (
              <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ overflow: 'hidden' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.hostname}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{r.selector}</div>
                </div>
                <button
                  className="btn-danger"
                  onClick={async () => setCosmeticRules(await window.masoomAPI.deleteCosmeticRule(r.id))}
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
