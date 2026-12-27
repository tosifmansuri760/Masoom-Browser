import React from 'react';
import type { AdblockStats } from '@shared/types';

interface ShieldPopoverProps {
  currentHost: string;
  isAllowlisted: boolean;
  blockedAds: number;
  blockedTrackers: number;
  stats: AdblockStats;
  onToggleAllowlist: () => void;
  onStartPicker: () => void;
  onOpenDashboard: () => void;
  onManageCustomRules: () => void;
}

export const ShieldPopover: React.FC<ShieldPopoverProps> = ({
  currentHost,
  isAllowlisted,
  blockedAds,
  blockedTrackers,
  stats,
  onToggleAllowlist,
  onStartPicker,
  onOpenDashboard,
  onManageCustomRules
}) => (
  <div className="popover">
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
      <strong>Masoom Shield</strong>
      <span className="muted">{currentHost || 'Internal'}</span>
    </div>
    <p className="muted" style={{ marginTop: 0 }}>
      {blockedAds} ads &amp; {blockedTrackers} trackers blocked on this tab
      {currentHost && stats.perSiteCounts[currentHost] ? ` (${stats.perSiteCounts[currentHost]} total for site)` : ''}.
    </p>
    {currentHost && (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button className="btn-secondary" onClick={onToggleAllowlist}>
          {isAllowlisted ? 'Resume Blocking on This Site' : 'Pause Blocking on This Site'}
        </button>
        <button className="btn-secondary" onClick={onStartPicker}>
          Pick Element to Hide (Esc to cancel)
        </button>
        <button className="btn-secondary" onClick={onManageCustomRules}>
          Manage Custom Rules
        </button>
      </div>
    )}
    <button className="btn-primary" style={{ width: '100%', marginTop: 8 }} onClick={onOpenDashboard}>
      Open Privacy Dashboard
    </button>
    {stats.tabBlockedDomains.length > 0 && (
      <div style={{ marginTop: 10, maxHeight: 110, overflowY: 'auto' }}>
        <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>Blocked on this tab:</div>
        {stats.tabBlockedDomains.map((d) => (
          <div key={d} className="muted" style={{ fontSize: 11.5 }}>{d}</div>
        ))}
      </div>
    )}
  </div>
);
