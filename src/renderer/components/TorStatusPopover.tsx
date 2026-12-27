import React from 'react';
import type { TorState } from '@shared/types';

interface TorStatusPopoverProps {
  torState: TorState;
  onNewIdentity: () => void;
  onReconnect: () => void;
  onDisconnect: () => void;
  onOpenTorSettings: () => void;
}

export const TorStatusPopover: React.FC<TorStatusPopoverProps> = ({
  torState,
  onNewIdentity,
  onReconnect,
  onDisconnect,
  onOpenTorSettings
}) => (
  <div className="popover">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
      <strong>Tor Circuit Status</strong>
      <span className="muted" style={{ fontSize: 11.5 }}>
        {torState.status.toUpperCase()}
      </span>
    </div>
    <p className="muted" style={{ margin: '0 0 8px' }}>
      {torState.message} ({torState.bootstrapProgress}%)
    </p>

    <div
      style={{
        height: 6,
        borderRadius: 999,
        background: 'var(--bg-input)',
        overflow: 'hidden',
        marginBottom: 12
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${torState.bootstrapProgress}%`,
          background: torState.status === 'connected' ? 'var(--success)' : 'var(--accent)',
          transition: 'width 200ms ease'
        }}
      />
    </div>

    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button className="btn-primary" onClick={onNewIdentity}>
        New Identity (Circuit #{torState.circuitId})
      </button>
      {torState.status !== 'connected' ? (
        <button className="btn-secondary" onClick={onReconnect}>
          Reconnect Tor
        </button>
      ) : (
        <button className="btn-secondary" onClick={onDisconnect}>
          Disconnect Tor (Fail-Closed)
        </button>
      )}
      <button className="btn-secondary" onClick={onOpenTorSettings}>
        Tor &amp; Bridge Settings
      </button>
    </div>
  </div>
);
