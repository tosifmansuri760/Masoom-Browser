import { Pool } from 'pg';
import { DEFAULT_REMOTE_CONFIG } from '../../../src/shared/constants';
import type {
  AppReleaseConfig,
  BannerRecord,
  ConfigSnapshot,
  RemoteConfig
} from '../../../src/shared/types';
import { filterActiveBanners, selectDailyRotationItem } from './ist';

export interface AdminStats {
  onlineUsers: number;
  dailyActiveUsers: number;
  totalInstalls: number;
  osBreakdown: { platform: string; count: number }[];
  versionBreakdown: { version: string; count: number }[];
  dailyActivity: { date: string; activeUsers: number }[];
}

export interface BlobRecord {
  data: Buffer;
  contentType: string;
}

export interface BlobStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<BlobRecord | null>;
}

export class InMemoryBlobStorage implements BlobStorage {
  private map = new Map<string, BlobRecord>();

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    this.map.set(key, { data, contentType });
  }

  async get(key: string): Promise<BlobRecord | null> {
    return this.map.get(key) ?? null;
  }
}

export interface BackendStore {
  recordPing(installId: string, appVersion: string, platform: string, now?: number): Promise<void>;
  getStats(now?: number): Promise<AdminStats>;
  getRawConfig(): Promise<RemoteConfig>;
  getPublicConfig(now?: number): Promise<RemoteConfig>;
  saveConfig(next: Partial<RemoteConfig>, snapshotLabel?: string): Promise<RemoteConfig>;
  saveRelease(release: AppReleaseConfig | null): Promise<AppReleaseConfig | null>;
  listBanners(): Promise<BannerRecord[]>;
  createBanner(input: Omit<BannerRecord, 'id' | 'createdAt' | 'publishRevision' | 'status'>): Promise<BannerRecord>;
  updateBanner(
    id: string,
    action: 'archive' | 'republish' | 'edit',
    patch?: Partial<Omit<BannerRecord, 'id' | 'createdAt'>>
  ): Promise<BannerRecord | null>;
  deleteBanner(id: string): Promise<boolean>;
  clearBannerHistory(): Promise<void>;
  listSnapshots(): Promise<ConfigSnapshot[]>;
  rollbackToSnapshot(snapshotId: string): Promise<RemoteConfig | null>;
}

export class InMemoryStore implements BackendStore {
  private installs = new Map<string, { appVersion: string; platform: string; lastSeenAt: number }>();
  private dailyActivity = new Map<string, Set<string>>();
  private config: RemoteConfig = structuredClone(DEFAULT_REMOTE_CONFIG);
  private banners: BannerRecord[] = [];
  private snapshots: ConfigSnapshot[] = [];
  private release: AppReleaseConfig | null = null;

  async recordPing(installId: string, appVersion: string, platform: string, now = Date.now()): Promise<void> {
    this.installs.set(installId, { appVersion, platform, lastSeenAt: now });
    const day = new Date(now).toISOString().slice(0, 10);
    const set = this.dailyActivity.get(day) ?? new Set<string>();
    set.add(installId);
    this.dailyActivity.set(day, set);
  }

  async getStats(now = Date.now()): Promise<AdminStats> {
    const fiveMinAgo = now - 5 * 60_000;
    const today = new Date(now).toISOString().slice(0, 10);
    let onlineUsers = 0;
    const osMap = new Map<string, number>();
    const verMap = new Map<string, number>();
    for (const v of this.installs.values()) {
      if (v.lastSeenAt >= fiveMinAgo) onlineUsers++;
      osMap.set(v.platform, (osMap.get(v.platform) || 0) + 1);
      verMap.set(v.appVersion, (verMap.get(v.appVersion) || 0) + 1);
    }
    const dailyActivity: { date: string; activeUsers: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
      dailyActivity.push({ date, activeUsers: this.dailyActivity.get(date)?.size ?? 0 });
    }
    return {
      onlineUsers,
      dailyActiveUsers: this.dailyActivity.get(today)?.size ?? 0,
      totalInstalls: this.installs.size,
      osBreakdown: Array.from(osMap.entries()).map(([platform, count]) => ({ platform, count })),
      versionBreakdown: Array.from(verMap.entries()).map(([version, count]) => ({ version, count })),
      dailyActivity
    };
  }

  async getRawConfig(): Promise<RemoteConfig> {
    return {
      ...structuredClone(this.config),
      banners: structuredClone(this.banners),
      appRelease: structuredClone(this.release)
    };
  }

  async getPublicConfig(now = Date.now()): Promise<RemoteConfig> {
    const activeBanners = filterActiveBanners(this.banners, now);
    return {
      ...structuredClone(this.config),
      banners: activeBanners,
      activeDailyRotation: selectDailyRotationItem(this.config.dailyRotation || [], now),
      appRelease: this.release && this.release.rolloutEnabled ? structuredClone(this.release) : null
    };
  }

  async saveConfig(next: Partial<RemoteConfig>, snapshotLabel = 'Published Update'): Promise<RemoteConfig> {
    const updated: RemoteConfig = {
      ...this.config,
      ...next,
      version: (this.config.version || 0) + 1,
      updatedAt: Date.now(),
      banners: this.banners,
      appRelease: this.release
    };
    this.config = updated;
    const snap: ConfigSnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      version: updated.version,
      createdAt: updated.updatedAt,
      label: snapshotLabel,
      config: structuredClone(updated)
    };
    this.snapshots.unshift(snap);
    if (this.snapshots.length > 10) {
      this.snapshots = this.snapshots.slice(0, 10);
    }
    return this.getRawConfig();
  }

  async saveRelease(release: AppReleaseConfig | null): Promise<AppReleaseConfig | null> {
    this.release = release ? { ...release, publishedAt: release.publishedAt || Date.now() } : null;
    this.config.version = (this.config.version || 0) + 1;
    this.config.updatedAt = Date.now();
    return structuredClone(this.release);
  }

  async listBanners(): Promise<BannerRecord[]> {
    const now = Date.now();
    return this.banners.map((b) => {
      if (b.status === 'active' && b.expiresAt && now >= b.expiresAt) {
        return { ...b, status: 'expired' as const };
      }
      return { ...b };
    });
  }

  async createBanner(
    input: Omit<BannerRecord, 'id' | 'createdAt' | 'publishRevision' | 'status'>
  ): Promise<BannerRecord> {
    const banner: BannerRecord = {
      ...input,
      id: `bnr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'active',
      createdAt: Date.now(),
      publishRevision: 1
    };
    this.banners.unshift(banner);
    this.config.version = (this.config.version || 0) + 1;
    this.config.updatedAt = Date.now();
    return structuredClone(banner);
  }

  async updateBanner(
    id: string,
    action: 'archive' | 'republish' | 'edit',
    patch?: Partial<Omit<BannerRecord, 'id' | 'createdAt'>>
  ): Promise<BannerRecord | null> {
    const idx = this.banners.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    const cur = this.banners[idx];
    let updated: BannerRecord;
    if (action === 'archive') {
      updated = { ...cur, status: 'archived' };
    } else if (action === 'republish') {
      updated = {
        ...cur,
        ...patch,
        status: 'active',
        publishRevision: cur.publishRevision + 1
      };
    } else {
      updated = { ...cur, ...patch, publishRevision: cur.publishRevision + 1 };
    }
    this.banners[idx] = updated;
    this.config.version = (this.config.version || 0) + 1;
    this.config.updatedAt = Date.now();
    return structuredClone(updated);
  }

  async deleteBanner(id: string): Promise<boolean> {
    const before = this.banners.length;
    this.banners = this.banners.filter((b) => b.id !== id);
    return this.banners.length !== before;
  }

  async clearBannerHistory(): Promise<void> {
    this.banners = [];
    this.config.version = (this.config.version || 0) + 1;
    this.config.updatedAt = Date.now();
  }

  async listSnapshots(): Promise<ConfigSnapshot[]> {
    return structuredClone(this.snapshots);
  }

  async rollbackToSnapshot(snapshotId: string): Promise<RemoteConfig | null> {
    const snap = this.snapshots.find((s) => s.id === snapshotId);
    if (!snap) return null;
    return this.saveConfig(snap.config, `Rollback to v${snap.version}`);
  }
}

export class PostgresStore implements BackendStore {
  private pool: Pool;
  private initialized = false;

  constructor(databaseUrl: string) {
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
    });
  }

  private async ensureInit(): Promise<void> {
    if (this.initialized) return;
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS installs (
        install_id TEXT PRIMARY KEY,
        app_version TEXT NOT NULL,
        platform TEXT NOT NULL,
        first_seen_at BIGINT NOT NULL,
        last_seen_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS daily_activity (
        day TEXT NOT NULL,
        install_id TEXT NOT NULL,
        PRIMARY KEY (day, install_id)
      );
      CREATE TABLE IF NOT EXISTS remote_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        config_json JSONB NOT NULL,
        updated_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS config_snapshots (
        id TEXT PRIMARY KEY,
        version INTEGER NOT NULL,
        label TEXT NOT NULL,
        config_json JSONB NOT NULL,
        created_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS banner_history (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        image_url TEXT,
        image_key TEXT,
        cta_label TEXT,
        cta_url TEXT,
        bg_color TEXT,
        starts_at BIGINT,
        expires_at BIGINT,
        status TEXT NOT NULL,
        publish_revision INTEGER NOT NULL DEFAULT 1,
        targeting_json JSONB,
        created_at BIGINT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_release (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        release_json JSONB,
        updated_at BIGINT NOT NULL
      );
    `);

    await this.pool.query(
      `INSERT INTO remote_config (id, config_json, updated_at)
       VALUES (1, $1::jsonb, $2)
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(DEFAULT_REMOTE_CONFIG), Date.now()]
    );
    await this.pool.query(
      `INSERT INTO app_release (id, release_json, updated_at)
       VALUES (1, NULL, $1)
       ON CONFLICT (id) DO NOTHING`,
      [Date.now()]
    );
    this.initialized = true;
  }

  async recordPing(installId: string, appVersion: string, platform: string, now = Date.now()): Promise<void> {
    await this.ensureInit();
    const day = new Date(now).toISOString().slice(0, 10);
    await this.pool.query(
      `INSERT INTO installs (install_id, app_version, platform, first_seen_at, last_seen_at)
       VALUES ($1, $2, $3, $4, $4)
       ON CONFLICT (install_id) DO UPDATE SET
         app_version = EXCLUDED.app_version,
         platform = EXCLUDED.platform,
         last_seen_at = EXCLUDED.last_seen_at`,
      [installId, appVersion, platform, now]
    );
    await this.pool.query(
      `INSERT INTO daily_activity (day, install_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [day, installId]
    );
  }

  async getStats(now = Date.now()): Promise<AdminStats> {
    await this.ensureInit();
    const fiveMinAgo = now - 5 * 60_000;
    const today = new Date(now).toISOString().slice(0, 10);

    const onlineRes = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM installs WHERE last_seen_at >= $1', [fiveMinAgo]);
    const dauRes = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM daily_activity WHERE day = $1', [today]);
    const totalRes = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM installs');
    const osRes = await this.pool.query('SELECT platform, COUNT(*)::int AS count FROM installs GROUP BY platform ORDER BY count DESC');
    const verRes = await this.pool.query('SELECT app_version AS version, COUNT(*)::int AS count FROM installs GROUP BY app_version ORDER BY count DESC');

    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      days.push(new Date(now - i * 86_400_000).toISOString().slice(0, 10));
    }
    const chartRes = await this.pool.query(
      'SELECT day, COUNT(*)::int AS "activeUsers" FROM daily_activity WHERE day >= $1 GROUP BY day',
      [days[0]]
    );
    const chartMap = new Map<string, number>(
      chartRes.rows.map((r: { day: string; activeUsers: number }) => [r.day, r.activeUsers])
    );

    return {
      onlineUsers: onlineRes.rows[0]?.cnt ?? 0,
      dailyActiveUsers: dauRes.rows[0]?.cnt ?? 0,
      totalInstalls: totalRes.rows[0]?.cnt ?? 0,
      osBreakdown: osRes.rows,
      versionBreakdown: verRes.rows,
      dailyActivity: days.map((date) => ({ date, activeUsers: chartMap.get(date) ?? 0 }))
    };
  }

  private async getRelease(): Promise<AppReleaseConfig | null> {
    const res = await this.pool.query('SELECT release_json FROM app_release WHERE id = 1');
    return (res.rows[0]?.release_json as AppReleaseConfig | null) ?? null;
  }

  async getRawConfig(): Promise<RemoteConfig> {
    await this.ensureInit();
    const res = await this.pool.query('SELECT config_json FROM remote_config WHERE id = 1');
    const cfg = (res.rows[0]?.config_json as RemoteConfig) ?? structuredClone(DEFAULT_REMOTE_CONFIG);
    const banners = await this.listBanners();
    const release = await this.getRelease();
    return {
      ...DEFAULT_REMOTE_CONFIG,
      ...cfg,
      banners,
      appRelease: release
    };
  }

  async getPublicConfig(now = Date.now()): Promise<RemoteConfig> {
    const raw = await this.getRawConfig();
    return {
      ...raw,
      banners: filterActiveBanners(raw.banners, now),
      activeDailyRotation: selectDailyRotationItem(raw.dailyRotation || [], now),
      appRelease: raw.appRelease && raw.appRelease.rolloutEnabled ? raw.appRelease : null
    };
  }

  async saveConfig(next: Partial<RemoteConfig>, snapshotLabel = 'Published Update'): Promise<RemoteConfig> {
    await this.ensureInit();
    const current = await this.getRawConfig();
    const updated: RemoteConfig = {
      ...current,
      ...next,
      version: (current.version || 0) + 1,
      updatedAt: Date.now()
    };
    await this.pool.query(
      'UPDATE remote_config SET config_json = $1::jsonb, updated_at = $2 WHERE id = 1',
      [JSON.stringify(updated), updated.updatedAt]
    );
    const snapId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await this.pool.query(
      'INSERT INTO config_snapshots (id, version, label, config_json, created_at) VALUES ($1, $2, $3, $4::jsonb, $5)',
      [snapId, updated.version, snapshotLabel, JSON.stringify(updated), updated.updatedAt]
    );
    await this.pool.query(
      `DELETE FROM config_snapshots WHERE id NOT IN (
         SELECT id FROM config_snapshots ORDER BY created_at DESC LIMIT 10
       )`
    );
    return this.getRawConfig();
  }

  async saveRelease(release: AppReleaseConfig | null): Promise<AppReleaseConfig | null> {
    await this.ensureInit();
    const val = release ? { ...release, publishedAt: release.publishedAt || Date.now() } : null;
    await this.pool.query(
      'UPDATE app_release SET release_json = $1::jsonb, updated_at = $2 WHERE id = 1',
      [val ? JSON.stringify(val) : null, Date.now()]
    );
    return val;
  }

  private mapBannerRow(r: Record<string, unknown>): BannerRecord {
    const now = Date.now();
    const expiresAt = r.expires_at ? Number(r.expires_at) : null;
    let status = String(r.status) as BannerRecord['status'];
    if (status === 'active' && expiresAt && now >= expiresAt) {
      status = 'expired';
    }
    return {
      id: String(r.id),
      mode: String(r.mode) as BannerRecord['mode'],
      title: String(r.title || ''),
      message: String(r.message || ''),
      imageUrl: r.image_url ? String(r.image_url) : undefined,
      imageKey: r.image_key ? String(r.image_key) : undefined,
      ctaLabel: r.cta_label ? String(r.cta_label) : undefined,
      ctaUrl: r.cta_url ? String(r.cta_url) : undefined,
      bgColor: r.bg_color ? String(r.bg_color) : undefined,
      startsAt: r.starts_at ? Number(r.starts_at) : null,
      expiresAt,
      status,
      publishRevision: Number(r.publish_revision || 1),
      targeting: r.targeting_json as BannerRecord['targeting'],
      createdAt: Number(r.created_at)
    };
  }

  async listBanners(): Promise<BannerRecord[]> {
    await this.ensureInit();
    const res = await this.pool.query('SELECT * FROM banner_history ORDER BY created_at DESC');
    return res.rows.map((r: Record<string, unknown>) => this.mapBannerRow(r));
  }

  async createBanner(
    input: Omit<BannerRecord, 'id' | 'createdAt' | 'publishRevision' | 'status'>
  ): Promise<BannerRecord> {
    await this.ensureInit();
    const id = `bnr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();
    await this.pool.query(
      `INSERT INTO banner_history
       (id, mode, title, message, image_url, image_key, cta_label, cta_url, bg_color, starts_at, expires_at, status, publish_revision, targeting_json, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'active',1,$12::jsonb,$13)`,
      [
        id,
        input.mode,
        input.title,
        input.message,
        input.imageUrl ?? null,
        input.imageKey ?? null,
        input.ctaLabel ?? null,
        input.ctaUrl ?? null,
        input.bgColor ?? null,
        input.startsAt ?? null,
        input.expiresAt ?? null,
        input.targeting ? JSON.stringify(input.targeting) : null,
        now
      ]
    );
    return { ...input, id, status: 'active', publishRevision: 1, createdAt: now };
  }

  async updateBanner(
    id: string,
    action: 'archive' | 'republish' | 'edit',
    patch?: Partial<Omit<BannerRecord, 'id' | 'createdAt'>>
  ): Promise<BannerRecord | null> {
    await this.ensureInit();
    const existing = await this.pool.query('SELECT * FROM banner_history WHERE id = $1', [id]);
    if (existing.rows.length === 0) return null;
    const cur = this.mapBannerRow(existing.rows[0] as Record<string, unknown>);
    const next: BannerRecord =
      action === 'archive'
        ? { ...cur, status: 'archived' }
        : { ...cur, ...patch, status: 'active', publishRevision: cur.publishRevision + 1 };

    await this.pool.query(
      `UPDATE banner_history SET
         mode=$2, title=$3, message=$4, image_url=$5, image_key=$6, cta_label=$7, cta_url=$8,
         bg_color=$9, starts_at=$10, expires_at=$11, status=$12, publish_revision=$13, targeting_json=$14::jsonb
       WHERE id=$1`,
      [
        id,
        next.mode,
        next.title,
        next.message,
        next.imageUrl ?? null,
        next.imageKey ?? null,
        next.ctaLabel ?? null,
        next.ctaUrl ?? null,
        next.bgColor ?? null,
        next.startsAt ?? null,
        next.expiresAt ?? null,
        next.status,
        next.publishRevision,
        next.targeting ? JSON.stringify(next.targeting) : null
      ]
    );
    return next;
  }

  async deleteBanner(id: string): Promise<boolean> {
    await this.ensureInit();
    const res = await this.pool.query('DELETE FROM banner_history WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async clearBannerHistory(): Promise<void> {
    await this.ensureInit();
    await this.pool.query('DELETE FROM banner_history');
  }

  async listSnapshots(): Promise<ConfigSnapshot[]> {
    await this.ensureInit();
    const res = await this.pool.query('SELECT id, version, label, config_json, created_at FROM config_snapshots ORDER BY created_at DESC LIMIT 10');
    return res.rows.map((r: Record<string, unknown>) => ({
      id: String(r.id),
      version: Number(r.version),
      label: String(r.label),
      createdAt: Number(r.created_at),
      config: r.config_json as RemoteConfig
    }));
  }

  async rollbackToSnapshot(snapshotId: string): Promise<RemoteConfig | null> {
    await this.ensureInit();
    const res = await this.pool.query('SELECT version, config_json FROM config_snapshots WHERE id = $1', [snapshotId]);
    if (res.rows.length === 0) return null;
    const row = res.rows[0] as { version: number; config_json: RemoteConfig };
    return this.saveConfig(row.config_json, `Rollback to v${row.version}`);
  }
}
