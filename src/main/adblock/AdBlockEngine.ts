import fs from 'node:fs';
import path from 'node:path';
import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import type { Session } from 'electron';
import type { AdblockStats, BrowserSettings } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

const TRACKER_DOMAIN_HINTS = [
  'analytics',
  'telemetry',
  'pixel',
  'segment',
  'mixpanel',
  'hotjar',
  'amplitude',
  'sentry',
  'chartbeat',
  'scorecardresearch',
  'quantserve',
  'clarity',
  'fullstory'
];

export interface TabBlockCounter {
  total: number;
  ads: number;
  trackers: number;
  domains: string[];
}

export class AdBlockEngine {
  private blocker: ElectronBlocker | null = null;
  private tabCounters = new Map<number, TabBlockCounter>();
  private cachedListsText = '';
  private updateTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly database: MasoomDatabase,
    private readonly getSettings: () => BrowserSettings
  ) {}

  initSync(): void {
    this.cachedListsText = this.loadBundledLists();
    this.rebuildEngine();

    if (this.getSettings().adblock.autoUpdateLists) {
      // Background auto-update every 12 hours
      this.updateTimer = setInterval(() => {
        if (this.getSettings().adblock.autoUpdateLists) {
          void this.updateLists();
        }
      }, 12 * 3600_000);
    }
  }

  private resolveFilterListPaths(): string[] {
    const names = ['easylist.txt', 'easyprivacy.txt', 'baseline.txt'];
    const found: string[] = [];
    for (const name of names) {
      const candidates = [
        process.resourcesPath ? path.join(process.resourcesPath, 'filter-lists', name) : '',
        path.join(process.cwd(), 'resources', 'filter-lists', name)
      ].filter(Boolean);
      const match = candidates.find((p) => fs.existsSync(p));
      if (match) found.push(match);
    }
    return found;
  }

  private loadBundledLists(): string {
    return this.resolveFilterListPaths()
      .map((p) => fs.readFileSync(p, 'utf8'))
      .join('\n');
  }

  rebuildEngine(): void {
    const settings = this.getSettings();
    const customText = (settings.adblock.customRules || []).join('\n');
    const combined = `${this.cachedListsText}\n${customText}`;
    this.blocker = ElectronBlocker.parse(combined, {
      enableCompression: false,
      loadCosmeticFilters: true,
      loadNetworkFilters: true
    });

    const rulesCount = combined
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('!') && !l.startsWith('[')).length;
    this.database.updateListMetadata(rulesCount, this.database.getAdblockStats().lastListUpdateAt || Date.now());
  }

  async updateLists(): Promise<{ ok: boolean; rulesCount: number; message: string }> {
    const settings = this.getSettings();
    const urls = settings.adblock.filterListUrls || [];
    const chunks: string[] = [this.loadBundledLists()];

    let fetched = 0;
    for (const url of urls) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (res.ok) {
          chunks.push(await res.text());
          fetched += 1;
        }
      } catch {
        // Offline or blocked; keep bundled lists
      }
    }

    this.cachedListsText = chunks.join('\n');
    this.rebuildEngine();
    const rulesCount = this.database.getAdblockStats().activeRulesCount;
    this.database.updateListMetadata(rulesCount, Date.now());
    return {
      ok: fetched > 0 || chunks.length > 0,
      rulesCount,
      message: fetched > 0 ? `Updated ${fetched} filter list(s)` : 'Using bundled EasyList/EasyPrivacy baseline'
    };
  }

  isSiteAllowlisted(pageUrl: string): boolean {
    if (!pageUrl) return false;
    try {
      const host = new URL(pageUrl).hostname.toLowerCase();
      const dbAllow = this.database.getSiteAllowlist();
      const settingsAllow = this.getSettings().adblock.siteAllowlist || [];
      const combined = new Set([...dbAllow, ...settingsAllow].map((s) => s.trim().toLowerCase()).filter(Boolean));
      for (const allowed of combined) {
        if (host === allowed || host.endsWith(`.${allowed}`)) return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  shouldBlockRequest(details: {
    url: string;
    sourceUrl?: string;
    type?: string;
  }): { blocked: boolean; isTracker: boolean } {
    const settings = this.getSettings();
    if (!settings.adblock.enabled || !this.blocker) {
      return { blocked: false, isTracker: false };
    }
    if (!details.url || details.url.startsWith('masoom://')) {
      return { blocked: false, isTracker: false };
    }
    if (!details.url.startsWith('http://') && !details.url.startsWith('https://')) {
      return { blocked: false, isTracker: false };
    }
    if (details.sourceUrl && this.isSiteAllowlisted(details.sourceUrl)) {
      return { blocked: false, isTracker: false };
    }

    const req = Request.fromRawDetails({
      url: details.url,
      sourceUrl: details.sourceUrl || details.url,
      type: (details.type as Request['type']) || 'other'
    });
    const match = this.blocker.match(req);
    if (!match.match) {
      return { blocked: false, isTracker: false };
    }

    const lowerUrl = details.url.toLowerCase();
    const isTracker = TRACKER_DOMAIN_HINTS.some((hint) => lowerUrl.includes(hint));
    return { blocked: true, isTracker };
  }

  getCosmeticCssForUrl(pageUrl: string): string {
    const settings = this.getSettings();
    if (!settings.adblock.enabled || !settings.adblock.cosmeticEnabled || !this.blocker) return '';
    if (!pageUrl.startsWith('http://') && !pageUrl.startsWith('https://')) return '';
    if (this.isSiteAllowlisted(pageUrl)) return '';

    try {
      const parsed = new URL(pageUrl);
      const { styles } = this.blocker.getCosmeticsFilters({
        url: pageUrl,
        hostname: parsed.hostname,
        domain: parsed.hostname
      });
      return styles || '';
    } catch {
      return '';
    }
  }

  attachToSession(
    ses: Session,
    options: {
      isTorSession: boolean;
      isTorBlocked: (url: string) => boolean;
      getPageUrl: (wcId: number) => string;
      onBeforeTopLevel?: (details: Electron.OnBeforeRequestListenerDetails) => { cancel?: boolean; redirectURL?: string } | null;
      onBlocked: (wcId: number, counter: TabBlockCounter) => void;
    }
  ): void {
    ses.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (details, callback) => {
        // 1. Fail-closed Tor enforcement (covers http, https, ws, wss)
        if (options.isTorSession && options.isTorBlocked(details.url)) {
          callback({ cancel: true });
          return;
        }

        if (details.url.startsWith('ws://') || details.url.startsWith('wss://')) {
          callback({ cancel: false });
          return;
        }

      // 2. Top-level HTTPS-First / parameter stripping hook
      if (details.resourceType === 'mainFrame') {
        const hardened = options.onBeforeTopLevel ? options.onBeforeTopLevel(details) : null;
        if (hardened) {
          callback(hardened);
          return;
        }
        callback({ cancel: false });
        return;
      }

      // 3. Sub-resource Ad & Tracker blocking
      const wcId = details.webContentsId ?? 0;
      const sourceUrl = (wcId ? options.getPageUrl(wcId) : '') || details.referrer || '';
      const result = this.shouldBlockRequest({
        url: details.url,
        sourceUrl,
        type: details.resourceType
      });

      if (result.blocked) {
        const adsDelta = result.isTracker ? 0 : 1;
        const trackersDelta = result.isTracker ? 1 : 0;
        let siteHost = '';
        try {
          siteHost = sourceUrl ? new URL(sourceUrl).hostname.toLowerCase() : '';
        } catch {
          // ignore malformed sourceUrl
        }
        this.database.incrementAdblockStats(adsDelta, trackersDelta, 18432, siteHost);

        if (wcId) {
          const cur = this.tabCounters.get(wcId) || { total: 0, ads: 0, trackers: 0, domains: [] };
          cur.total += 1;
          cur.ads += adsDelta;
          cur.trackers += trackersDelta;
          try {
            const host = new URL(details.url).hostname;
            if (!cur.domains.includes(host)) {
              cur.domains.unshift(host);
              if (cur.domains.length > 25) cur.domains.pop();
            }
          } catch {
            // ignore
          }
          this.tabCounters.set(wcId, cur);
          options.onBlocked(wcId, { ...cur });
        }

        callback({ cancel: true });
        return;
      }

      callback({ cancel: false });
    });
  }

  resetTabCounter(wcId: number): void {
    this.tabCounters.set(wcId, { total: 0, ads: 0, trackers: 0, domains: [] });
  }

  getTabCounter(wcId: number): TabBlockCounter {
    return this.tabCounters.get(wcId) || { total: 0, ads: 0, trackers: 0, domains: [] };
  }

  clearTabCounter(wcId: number): void {
    this.tabCounters.delete(wcId);
  }

  getStats(wcId?: number): AdblockStats {
    const dbStats = this.database.getAdblockStats();
    const tab = wcId ? this.getTabCounter(wcId) : null;
    return {
      ...dbStats,
      tabBlockedDomains: tab ? tab.domains : []
    };
  }

  dispose(): void {
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
  }
}
