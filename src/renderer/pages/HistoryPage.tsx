import React, { useEffect, useState } from 'react';
import type { HistoryClearRange, HistoryItem } from '@shared/types';

function groupHistory(items: HistoryItem[]): { label: string; items: HistoryItem[] }[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;

  const groups: Record<string, HistoryItem[]> = {
    Today: [],
    Yesterday: [],
    'Last 7 Days': [],
    Older: []
  };

  for (const item of items) {
    if (item.lastVisitedAt >= startOfToday) groups.Today.push(item);
    else if (item.lastVisitedAt >= startOfYesterday) groups.Yesterday.push(item);
    else if (item.lastVisitedAt >= startOfWeek) groups['Last 7 Days'].push(item);
    else groups.Older.push(item);
  }

  return Object.entries(groups)
    .filter(([, list]) => list.length > 0)
    .map(([label, list]) => ({ label, items: list }));
}

export const HistoryPage: React.FC<{ onNavigate: (url: string) => void }> = ({ onNavigate }) => {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [clearRange, setClearRange] = useState<HistoryClearRange>('all');

  const load = () => {
    void window.masoomAPI.getHistory().then(setItems);
  };

  useEffect(() => {
    load();
  }, []);

  const q = search.trim().toLowerCase();
  const filtered = items.filter(
    (i) => !q || i.title.toLowerCase().includes(q) || i.url.toLowerCase().includes(q)
  );
  const grouped = groupHistory(filtered);

  return (
    <div style={{ maxWidth: 880, margin: '28px auto', padding: '0 24px 48px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24 }}>Browsing History</h1>
        <div style={{ display: 'flex', gap: 8 }}>
          <select
            value={clearRange}
            onChange={(e) => setClearRange(e.target.value as HistoryClearRange)}
            style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-input)', color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            <option value="hour">Last Hour</option>
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="all">All Time</option>
          </select>
          <button
            className="btn-danger"
            onClick={async () => {
              await window.masoomAPI.clearHistory(clearRange);
              load();
            }}
          >
            Clear History
          </button>
        </div>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search history..."
        style={{ width: '100%', padding: '9px 12px', marginBottom: 18, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-input)', color: 'var(--text)' }}
      />

      {grouped.length === 0 ? (
        <div className="muted">No browsing history recorded.</div>
      ) : (
        grouped.map((g) => (
          <div key={g.label} style={{ marginBottom: 22 }}>
            <h3 style={{ margin: '0 0 10px', color: 'var(--accent)', fontSize: 14 }}>{g.label}</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {g.items.map((item) => (
                <div key={item.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div style={{ overflow: 'hidden', cursor: 'pointer', flex: 1 }} onClick={() => onNavigate(item.url)}>
                    <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title}
                    </div>
                    <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.url} · {new Date(item.lastVisitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <button
                    className="btn-secondary"
                    onClick={async () => setItems(await window.masoomAPI.deleteHistoryItem(item.id))}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
};
