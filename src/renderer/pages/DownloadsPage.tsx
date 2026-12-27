import React from 'react';
import type { DownloadItem } from '@shared/types';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DownloadsPage: React.FC<{ downloads: DownloadItem[] }> = ({ downloads }) => (
  <div style={{ maxWidth: 880, margin: '28px auto', padding: '0 24px 48px' }}>
    <h1 style={{ margin: '0 0 18px', fontSize: 24 }}>Downloads</h1>
    {downloads.length === 0 ? (
      <div className="muted">No downloads yet.</div>
    ) : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {downloads.map((d) => {
          const pct = d.totalBytes > 0 ? Math.round((d.receivedBytes / d.totalBytes) * 100) : 0;
          return (
            <div key={d.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontWeight: 600 }}>{d.fileName}</div>
                <div className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.state.toUpperCase()} · {formatSize(d.receivedBytes)}
                  {d.totalBytes > 0 ? ` / ${formatSize(d.totalBytes)} (${pct}%)` : ''}
                  {d.state === 'progressing' && d.speedBytesPerSec > 0 ? ` · ${formatSize(d.speedBytesPerSec)}/s` : ''}
                </div>
                <div className="muted" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {d.savePath}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {d.state === 'progressing' && (
                  <>
                    <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'pause')}>Pause</button>
                    <button className="btn-danger" onClick={() => void window.masoomAPI.downloadAction(d.id, 'cancel')}>Cancel</button>
                  </>
                )}
                {d.state === 'paused' && (
                  <>
                    <button className="btn-primary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'resume')}>Resume</button>
                    <button className="btn-danger" onClick={() => void window.masoomAPI.downloadAction(d.id, 'cancel')}>Cancel</button>
                  </>
                )}
                {(d.state === 'interrupted' || d.state === 'cancelled') && (
                  <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'retry')}>Retry</button>
                )}
                {d.state === 'completed' && (
                  <>
                    <button className="btn-primary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'open')}>Open File</button>
                    <button className="btn-secondary" onClick={() => void window.masoomAPI.downloadAction(d.id, 'show')}>Show in Folder</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
