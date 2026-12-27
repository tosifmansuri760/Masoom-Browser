import Database from 'better-sqlite3';

export type ThemePreset = 'matte-graphite' | 'crisp-light' | 'warm-espresso' | 'nordic-slate';

export interface RemoteShortcut {
  title: string;
  url: string;
}

export interface RemoteConfig {
  version: number;
  updatedAt: number;
  themePreset: ThemePreset;
  accentColor: string;
  newTabMascotEnabled: boolean;
  newTabTagline: string;
  newTabBackground: string;
  announcement: {
    id: string;
    enabled: boolean;
    message: string;
    linkUrl?: string;
    linkText?: string;
  };
  featuredShortcuts: RemoteShortcut[];
  featureFlags: {
    splitView: boolean;
    vibeMode: boolean;
  };
}

export const DEFAULT_REMOTE_CONFIG: RemoteConfig = {
  version: 1,
  updatedAt: Date.now(),
  themePreset: 'matte-graphite',
  accentColor: '#9ca3af',
  newTabMascotEnabled: true,
  newTabTagline: 'Your friendly private browser',
  newTabBackground: 'default',
  announcement: {
    id: '',
    enabled: false,
    message: ''
  },
  featuredShortcuts: [
    { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'GitHub', url: 'https://github.com' },
    { title: 'Discord', url: 'https://discord.com' },
    { title: 'ChatGPT', url: 'https://chatgpt.com' }
  ],
  featureFlags: {
    splitView: true,
    vibeMode: true
  }
};

export interface AnalyticsStats {
  onlineUsers: number;
  dailyActiveUsers: number;
  totalInstalls: number;
  osBreakdown: { platform: string; count: number }[];
  dailyActivity: { date: string; activeUsers: number }[];
}

export class ServerDatabase {
  public readonly db: Database.Database;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.init();
  }

  private init(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS installs (
        install_id TEXT PRIMARY KEY,
        app_version TEXT NOT NULL,
        platform TEXT NOT NULL,
        first_seen_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_installs_last_seen ON installs(last_seen_at);

      CREATE TABLE IF NOT EXISTS daily_activity (
        day TEXT NOT NULL,
        install_id TEXT NOT NULL,
        PRIMARY KEY (day, install_id)
      );

      CREATE TABLE IF NOT EXISTS remote_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        config_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);

    const row = this.db.prepare('SELECT id FROM remote_config WHERE id = 1').get();
    if (!row) {
      this.db
        .prepare('INSERT INTO remote_config (id, config_json, updated_at) VALUES (1, ?, ?)')
        .run(JSON.stringify(DEFAULT_REMOTE_CONFIG), Date.now());
    }
  }

  recordPing(installId: string, appVersion: string, platform: string, now = Date.now()): void {
    const day = new Date(now).toISOString().slice(0, 10);
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO installs (install_id, app_version, platform, first_seen_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(install_id) DO UPDATE SET
             app_version = excluded.app_version,
             platform = excluded.platform,
             last_seen_at = excluded.last_seen_at`
        )
        .run(installId, appVersion, platform, now, now);

      this.db
        .prepare('INSERT OR IGNORE INTO daily_activity (day, install_id) VALUES (?, ?)')
        .run(day, installId);
    });
    tx();
  }

  getStats(now = Date.now()): AnalyticsStats {
    const fiveMinAgo = now - 5 * 60_000;
    const today = new Date(now).toISOString().slice(0, 10);

    const onlineRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM installs WHERE last_seen_at >= ?')
      .get(fiveMinAgo) as { cnt: number };

    const dauRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM daily_activity WHERE day = ?')
      .get(today) as { cnt: number };

    const totalRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM installs')
      .get() as { cnt: number };

    const osRows = this.db
      .prepare('SELECT platform, COUNT(*) AS count FROM installs GROUP BY platform ORDER BY count DESC')
      .all() as { platform: string; count: number }[];

    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
      days.push(d);
    }

    const chartRows = this.db
      .prepare(
        `SELECT day, COUNT(*) AS activeUsers
         FROM daily_activity
         WHERE day >= ?
         GROUP BY day`
      )
      .all(days[0]) as { day: string; activeUsers: number }[];

    const map = new Map(chartRows.map((r) => [r.day, r.activeUsers]));
    const dailyActivity = days.map((date) => ({
      date,
      activeUsers: map.get(date) || 0
    }));

    return {
      onlineUsers: onlineRow.cnt,
      dailyActiveUsers: dauRow.cnt,
      totalInstalls: totalRow.cnt,
      osBreakdown: osRows,
      dailyActivity
    };
  }

  getConfig(): RemoteConfig {
    const row = this.db.prepare('SELECT config_json FROM remote_config WHERE id = 1').get() as
      | { config_json: string }
      | undefined;
    if (!row) return { ...DEFAULT_REMOTE_CONFIG };
    try {
      return JSON.parse(row.config_json) as RemoteConfig;
    } catch {
      return { ...DEFAULT_REMOTE_CONFIG };
    }
  }

  saveConfig(next: Omit<RemoteConfig, 'version' | 'updatedAt'>): RemoteConfig {
    const current = this.getConfig();
    const updated: RemoteConfig = {
      ...next,
      version: (current.version || 0) + 1,
      updatedAt: Date.now()
    };
    this.db
      .prepare('UPDATE remote_config SET config_json = ?, updated_at = ? WHERE id = 1')
      .run(JSON.stringify(updated), updated.updatedAt);
    return updated;
  }

  close(): void {
    this.db.close();
  }
}
