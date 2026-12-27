import type { BannerRecord, DailyRotationItem, TargetingRule, TargetPlatform } from '../../../src/shared/types';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getIstDateKey(nowMs = Date.now()): string {
  const ist = new Date(nowMs + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIstDayNumber(nowMs = Date.now()): number {
  return Math.floor((nowMs + IST_OFFSET_MS) / 86_400_000);
}

/**
 * Selects the active daily rotation item anchored to 12:00 AM IST (Asia/Kolkata).
 */
export function selectDailyRotationItem(
  items: DailyRotationItem[],
  nowMs = Date.now()
): DailyRotationItem | null {
  if (!items || items.length === 0) return null;
  const dayNum = Math.abs(getIstDayNumber(nowMs));
  return items[dayNum % items.length] ?? null;
}

export function filterActiveBanners(banners: BannerRecord[], nowMs = Date.now()): BannerRecord[] {
  return banners.filter((b) => {
    if (b.status !== 'active') return false;
    if (b.startsAt && nowMs < b.startsAt) return false;
    if (b.expiresAt && nowMs >= b.expiresAt) return false;
    return true;
  });
}

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const x = cleanA[i] ?? 0;
    const y = cleanB[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export function toTargetPlatform(nodePlatform: string): TargetPlatform {
  if (nodePlatform === 'win32' || nodePlatform === 'windows') return 'windows';
  if (nodePlatform === 'darwin' || nodePlatform === 'macos') return 'macos';
  return 'linux';
}

export function matchesTargeting(
  targeting: TargetingRule | undefined,
  platform: string,
  appVersion: string
): boolean {
  if (!targeting) return true;
  const normPlatform = toTargetPlatform(platform);
  if (targeting.targetPlatforms && targeting.targetPlatforms.length > 0) {
    if (!targeting.targetPlatforms.includes(normPlatform)) return false;
  }
  if (targeting.minVersion && compareSemver(appVersion, targeting.minVersion) < 0) {
    return false;
  }
  if (targeting.maxVersion && compareSemver(appVersion, targeting.maxVersion) > 0) {
    return false;
  }
  return true;
}
