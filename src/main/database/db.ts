import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from './migrations';
import { DEFAULT_REMOTE_CONFIG, DEFAULT_SETTINGS } from '../../shared/constants';
import type { BrowserSettings, CosmeticRuleRecord, NewTabShortcut, RemoteConfig } from '../../shared/types';

function deepMerge<T extends Record<string, unknown>>(target: T, source: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...target };
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = out[key];
    if (
      srcVal &&
      typeof srcVal === 'object' &&
      !Array.isArray(srcVal) &&
      tgtVal &&
      typeof tgtVal === 'object' &&
      !Array.isArray(tgtVal)
    ) {
      out[key] = deepMerge(tgtVal as Record<string, unknown>, srcVal as Record<string, unknown>);
    } else if (srcVal !== undefined) {
      out[key] = srcVal;
    }
  }
  return out as T;
}

export class MasoomDatabase {
  public readonly db: Database.Database;
  private cachedSettings: BrowserSettings;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    runMigrations(this.db);
    this.cachedSettings = this._loadSettings();
  }

  private _loadSettings(): BrowserSettings {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get('browser_settings') as
      | { value: string }
      | undefined;
    if (!row) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    try {
      const parsed = JSON.parse(row.value) as Record<string, unknown>;
      const merged = deepMerge(
        structuredClone(DEFAULT_SETTINGS) as unknown as Record<string, unknown>,
        parsed
      ) as unknown as BrowserSettings;
      if (!merged.telemetry.serverUrl || merged.telemetry.serverUrl === 'http://localhost:4100') {
        merged.telemetry.serverUrl = DEFAULT_SETTINGS.telemetry.serverUrl;
      }
      return merged;
    } catch {
      return structuredClone(DEFAULT_SETTINGS);
    }
  }

  getSettings(): BrowserSettings {
    return structuredClone(this.cachedSettings);
  }

  updateSettings(partial: Record<string, unknown>): BrowserSettings {
    this.cachedSettings = deepMerge(
      this.cachedSettings as unknown as Record<string, unknown>,
      partial
    ) as unknown as BrowserSettings;
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('browser_settings', JSON.stringify(this.cachedSettings));
    return this.getSettings();
  }

  resetSettings(): BrowserSettings {
    this.cachedSettings = structuredClone(DEFAULT_SETTINGS);
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('browser_settings', JSON.stringify(this.cachedSettings));
    return this.getSettings();
  }

  getAdblockStats(): {
    totalBlockedAds: number;
    totalBlockedTrackers: number;
    totalBlockedRequests: number;
    estimatedBandwidthSavedBytes: number;
    perSiteCounts: Record<string, number>;
    lastListUpdateAt: number;
    activeRulesCount: number;
  } {
    const row = this.db
      .prepare(
        'SELECT total_ads, total_trackers, total_requests, bandwidth_bytes, per_site_json, last_list_update_at, active_rules_count FROM privacy_stats WHERE id = 1'
      )
      .get() as
      | {
          total_ads: number;
          total_trackers: number;
          total_requests: number;
          bandwidth_bytes: number;
          per_site_json: string;
          last_list_update_at: number;
          active_rules_count: number;
        }
      | undefined;

    let perSiteCounts: Record<string, number> = {};
    try {
      perSiteCounts = row?.per_site_json ? (JSON.parse(row.per_site_json) as Record<string, number>) : {};
    } catch {
      // ignore invalid JSON
    }

    return {
      totalBlockedAds: row?.total_ads ?? 0,
      totalBlockedTrackers: row?.total_trackers ?? 0,
      totalBlockedRequests: row?.total_requests ?? 0,
      estimatedBandwidthSavedBytes: row?.bandwidth_bytes ?? 0,
      perSiteCounts,
      lastListUpdateAt: row?.last_list_update_at ?? 0,
      activeRulesCount: row?.active_rules_count ?? 0
    };
  }

  incrementAdblockStats(adsDelta: number, trackersDelta: number, bytesDelta: number, siteHost = ''): void {
    const cur = this.getAdblockStats();
    if (siteHost) {
      cur.perSiteCounts[siteHost] = (cur.perSiteCounts[siteHost] || 0) + adsDelta + trackersDelta;
    }
    this.db
      .prepare(
        'UPDATE privacy_stats SET total_ads = total_ads + ?, total_trackers = total_trackers + ?, total_requests = total_requests + ?, bandwidth_bytes = bandwidth_bytes + ?, per_site_json = ? WHERE id = 1'
      )
      .run(adsDelta, trackersDelta, adsDelta + trackersDelta, bytesDelta, JSON.stringify(cur.perSiteCounts));
  }

  updateListMetadata(rulesCount: number, updatedAt = Date.now()): void {
    this.db
      .prepare('UPDATE privacy_stats SET active_rules_count = ?, last_list_update_at = ? WHERE id = 1')
      .run(rulesCount, updatedAt);
  }

  getSiteAllowlist(): string[] {
    const rows = this.db.prepare('SELECT origin FROM site_allowlist ORDER BY created_at DESC').all() as {
      origin: string;
    }[];
    return rows.map((r) => r.origin);
  }

  toggleSiteAllowlist(origin: string): string[] {
    const clean = origin.trim().toLowerCase();
    if (!clean) return this.getSiteAllowlist();
    const exists = this.db.prepare('SELECT 1 FROM site_allowlist WHERE origin = ?').get(clean);
    if (exists) {
      this.db.prepare('DELETE FROM site_allowlist WHERE origin = ?').run(clean);
    } else {
      this.db.prepare('INSERT INTO site_allowlist (origin, created_at) VALUES (?, ?)').run(clean, Date.now());
    }
    return this.getSiteAllowlist();
  }

  getCosmeticRules(hostname?: string): CosmeticRuleRecord[] {
    if (hostname) {
      return this.db
        .prepare(
          'SELECT id, hostname, selector, created_at as createdAt FROM cosmetic_rules WHERE hostname = ? ORDER BY created_at DESC'
        )
        .all(hostname.trim().toLowerCase()) as CosmeticRuleRecord[];
    }
    return this.db
      .prepare('SELECT id, hostname, selector, created_at as createdAt FROM cosmetic_rules ORDER BY created_at DESC')
      .all() as CosmeticRuleRecord[];
  }

  addCosmeticRule(hostname: string, selector: string): CosmeticRuleRecord[] {
    const cleanHost = hostname.trim().toLowerCase();
    const cleanSel = selector.trim();
    if (cleanHost && cleanSel) {
      this.db
        .prepare('INSERT OR IGNORE INTO cosmetic_rules (hostname, selector, created_at) VALUES (?, ?, ?)')
        .run(cleanHost, cleanSel, Date.now());
    }
    return this.getCosmeticRules();
  }

  deleteCosmeticRule(id: number): CosmeticRuleRecord[] {
    this.db.prepare('DELETE FROM cosmetic_rules WHERE id = ?').run(id);
    return this.getCosmeticRules();
  }

  getShortcuts(): NewTabShortcut[] {
    return this.db
      .prepare(
        'SELECT id, title, url, position, created_at as createdAt FROM newtab_shortcuts ORDER BY position ASC, id ASC'
      )
      .all() as NewTabShortcut[];
  }

  addShortcut(title: string, url: string): NewTabShortcut[] {
    const maxRow = this.db.prepare('SELECT COALESCE(MAX(position), -1) as m FROM newtab_shortcuts').get() as {
      m: number;
    };
    this.db
      .prepare('INSERT INTO newtab_shortcuts (title, url, position, created_at) VALUES (?, ?, ?, ?)')
      .run(title.trim(), url.trim(), maxRow.m + 1, Date.now());
    return this.getShortcuts();
  }

  updateShortcut(id: number, title: string, url: string): NewTabShortcut[] {
    this.db
      .prepare('UPDATE newtab_shortcuts SET title = ?, url = ? WHERE id = ?')
      .run(title.trim(), url.trim(), id);
    return this.getShortcuts();
  }

  removeShortcut(id: number): NewTabShortcut[] {
    this.db.prepare('DELETE FROM newtab_shortcuts WHERE id = ?').run(id);
    return this.getShortcuts();
  }

  getOrCreateInstallId(): string {
    const row = this.db.prepare('SELECT install_id FROM telemetry_meta WHERE id = 1').get() as
      | { install_id: string }
      | undefined;
    if (row?.install_id) return row.install_id;
    const installId = crypto.randomUUID();
    this.db
      .prepare('INSERT INTO telemetry_meta (id, install_id, created_at) VALUES (1, ?, ?)')
      .run(installId, Date.now());
    return installId;
  }

  getRemoteConfigCache(): RemoteConfig {
    const row = this.db.prepare('SELECT config_json FROM remote_config_cache WHERE id = 1').get() as
      | { config_json: string }
      | undefined;
    if (!row) return structuredClone(DEFAULT_REMOTE_CONFIG);
    try {
      const parsed = JSON.parse(row.config_json) as Partial<RemoteConfig>;
      return deepMerge(
        structuredClone(DEFAULT_REMOTE_CONFIG) as unknown as Record<string, unknown>,
        parsed as unknown as Record<string, unknown>
      ) as unknown as RemoteConfig;
    } catch {
      return structuredClone(DEFAULT_REMOTE_CONFIG);
    }
  }

  saveRemoteConfigCache(config: RemoteConfig): void {
    this.db
      .prepare(
        `INSERT INTO remote_config_cache (id, config_json, updated_at)
         VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(config), Date.now());
  }

  getDismissedBanners(): Record<string, number> {
    const rows = this.db
      .prepare('SELECT banner_id, publish_revision FROM dismissed_banners')
      .all() as { banner_id: string; publish_revision: number }[];
    const out: Record<string, number> = {};
    for (const r of rows) {
      out[r.banner_id] = r.publish_revision;
    }
    return out;
  }

  dismissBanner(bannerId: string, publishRevision: number): Record<string, number> {
    this.db
      .prepare(
        `INSERT INTO dismissed_banners (banner_id, publish_revision, dismissed_at)
         VALUES (?, ?, ?)
         ON CONFLICT(banner_id) DO UPDATE SET publish_revision = excluded.publish_revision, dismissed_at = excluded.dismissed_at`
      )
      .run(bannerId, publishRevision, Date.now());
    return this.getDismissedBanners();
  }

  close(): void {
    this.db.close();
  }
}
