import React from 'react';
import { Download, RefreshCw, RotateCcw, ShieldCheck, X } from 'lucide-react';
import type { UpdateStatus } from '@shared/types';

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSpeed(bps: number): string {
  if (bps < 1024 * 1024) return `${Math.round(bps / 1024)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
}

export const UpdateBanner: React.FC<{
  status: UpdateStatus;
  onDownload: () => void;
  onRestartInstall: () => void;
  onDismiss: () => void;
}> = ({ status, onDownload, onRestartInstall, onDismiss }) => {
  if (status.state === 'idle' || !status.release) return null;
  if (!status.mandatory && status.dismissedVersion === status.release.latestVersion && status.state === 'available') {
    return null;
  }

  return (
    <div
      data-testid="update-banner"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '7px 14px',
        background: 'var(--bg-surface)',
        borderBottom: '1px solid var(--accent)',
        fontSize: 12.5
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
        <ShieldCheck size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong>
            Masoom v{status.release.latestVersion} {status.mandatory ? '(Required Update)' : 'Available'}
          </strong>
          {status.state === 'available' && status.release.releaseNotes && (
            <span className="muted" style={{ marginLeft: 8 }}>
              {status.release.releaseNotes.slice(0, 120)}
            </span>
          )}
          {status.state === 'downloading' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
              <div
                style={{
                  width: 160,
                  height: 6,
                  background: 'var(--border)',
                  borderRadius: 99,
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    width: `${status.progressPercent}%`,
                    height: '100%',
                    background: 'var(--accent)'
                  }}
                />
              </div>
              <span className="muted">
                {status.progressPercent}% · {formatMb(status.downloadedBytes)}
                {status.totalBytes > 0 ? ` / ${formatMb(status.totalBytes)}` : ''} · {formatSpeed(status.speedBytesPerSec)}
              </span>
            </div>
          )}
          {status.state === 'verifying' && <span className="muted" style={{ marginLeft: 8 }}>Verifying SHA-256 checksum...</span>}
          {status.state === 'ready' && <span className="muted" style={{ marginLeft: 8 }}>Ready to install.</span>}
          {status.state === 'error' && (
            <span style={{ color: 'var(--danger)', marginLeft: 8 }}>{status.errorMessage || 'Update failed.'}</span>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {status.state === 'available' && (
          <button className="btn-primary" onClick={onDownload}>
            <Download size={13} /> Download New Version
          </button>
        )}
        {status.state === 'error' && (
          <button className="btn-primary" onClick={onDownload}>
            <RotateCcw size={13} /> Retry Download
          </button>
        )}
        {status.state === 'ready' && (
          <button className="btn-primary" onClick={onRestartInstall}>
            <RefreshCw size={13} /> Restart &amp; Install
          </button>
        )}
        {!status.mandatory && status.state === 'available' && (
          <button className="btn-secondary" onClick={onDismiss} title="Later">
            Later
          </button>
        )}
        {!status.mandatory && status.state === 'error' && (
          <button className="tab-icon-btn" onClick={onDismiss} title="Dismiss">
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
