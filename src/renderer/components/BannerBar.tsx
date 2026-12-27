import React from 'react';
import { X } from 'lucide-react';
import type { BannerRecord, TargetPlatform } from '@shared/types';

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

function toTargetPlatform(p: NodeJS.Platform): TargetPlatform {
  if (p === 'win32') return 'windows';
  if (p === 'darwin') return 'macos';
  return 'linux';
}

export function resolveAssetUrl(rawUrl: string | undefined, serverUrl: string): string | undefined {
  if (!rawUrl) return undefined;
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return rawUrl;
  if (rawUrl.startsWith('/')) {
    return `${serverUrl.replace(/\/+$/, '')}${rawUrl}`;
  }
  return rawUrl;
}

export const BannerBar: React.FC<{
  banners: BannerRecord[];
  dismissed: Record<string, number>;
  platform: NodeJS.Platform;
  appVersion: string;
  serverUrl: string;
  onDismiss: (bannerId: string, publishRevision: number) => void;
  onNavigate: (url: string) => void;
}> = ({ banners, dismissed, platform, appVersion, serverUrl, onDismiss, onNavigate }) => {
  const now = Date.now();
  const tp = toTargetPlatform(platform);

  const visible = banners.filter((b) => {
    if (b.status !== 'active') return false;
    if (b.startsAt && now < b.startsAt) return false;
    if (b.expiresAt && now >= b.expiresAt) return false;
    if (b.mode === 'temporary' && (dismissed[b.id] ?? 0) >= b.publishRevision) return false;
    if (b.targeting) {
      if (b.targeting.targetPlatforms?.length && !b.targeting.targetPlatforms.includes(tp)) return false;
      if (b.targeting.minVersion && compareSemver(appVersion, b.targeting.minVersion) < 0) return false;
      if (b.targeting.maxVersion && compareSemver(appVersion, b.targeting.maxVersion) > 0) return false;
    }
    return true;
  });

  if (visible.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {visible.map((b) => {
        const imgSrc = resolveAssetUrl(b.imageUrl, serverUrl);
        return (
          <div
            key={b.id}
            data-testid={`banner-${b.mode}`}
            className="announcement-bar"
            style={{
              background: b.bgColor || undefined,
              justifyContent: 'space-between',
              gap: 12,
              padding: '7px 14px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
              {imgSrc && (
                <img
                  src={imgSrc}
                  alt=""
                  style={{ width: 26, height: 26, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                {b.title && <strong style={{ marginRight: 6 }}>{b.title}</strong>}
                <span>{b.message}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              {b.ctaLabel && b.ctaUrl && (
                <button className="btn-secondary" onClick={() => onNavigate(b.ctaUrl!)}>
                  {b.ctaLabel}
                </button>
              )}
              {b.mode === 'temporary' && (
                <button
                  type="button"
                  className="tab-icon-btn"
                  title="Dismiss banner"
                  onClick={() => onDismiss(b.id, b.publishRevision)}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
