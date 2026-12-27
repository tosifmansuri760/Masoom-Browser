import type Database from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS bookmark_folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          parent_id INTEGER REFERENCES bookmark_folders(id) ON DELETE CASCADE,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS bookmarks (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          url TEXT NOT NULL UNIQUE,
          folder_id INTEGER REFERENCES bookmark_folders(id) ON DELETE SET NULL,
          favicon TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          url TEXT NOT NULL UNIQUE,
          visit_count INTEGER NOT NULL DEFAULT 1,
          last_visited_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_history_last_visited ON history(last_visited_at DESC);

        CREATE TABLE IF NOT EXISTS downloads (
          id TEXT PRIMARY KEY,
          file_name TEXT NOT NULL,
          url TEXT NOT NULL,
          save_path TEXT NOT NULL,
          total_bytes INTEGER NOT NULL DEFAULT 0,
          received_bytes INTEGER NOT NULL DEFAULT 0,
          state TEXT NOT NULL,
          started_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS permissions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          origin TEXT NOT NULL,
          permission TEXT NOT NULL,
          decision TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          UNIQUE(origin, permission)
        );

        CREATE TABLE IF NOT EXISTS extensions (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          version TEXT NOT NULL,
          path TEXT NOT NULL UNIQUE,
          enabled INTEGER NOT NULL DEFAULT 1,
          permissions_json TEXT NOT NULL DEFAULT '[]'
        );

        CREATE TABLE IF NOT EXISTS session_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          tabs_json TEXT NOT NULL DEFAULT '[]',
          active_index INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS adblock_stats (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          total_ads INTEGER NOT NULL DEFAULT 0,
          total_trackers INTEGER NOT NULL DEFAULT 0,
          bandwidth_bytes INTEGER NOT NULL DEFAULT 0
        );
        INSERT OR IGNORE INTO adblock_stats (id, total_ads, total_trackers, bandwidth_bytes) VALUES (1, 0, 0, 0);
      `);
    }
  },
  {
    version: 2,
    name: 'newtab_shortcuts',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS newtab_shortcuts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          url TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL
        );
      `);
      const count = (db.prepare('SELECT COUNT(*) as c FROM newtab_shortcuts').get() as { c: number }).c;
      if (count === 0) {
        const now = Date.now();
        const ins = db.prepare(
          'INSERT INTO newtab_shortcuts (title, url, position, created_at) VALUES (?, ?, ?, ?)'
        );
        ins.run('DuckDuckGo', 'https://duckduckgo.com', 0, now);
        ins.run('Wikipedia', 'https://www.wikipedia.org', 1, now);
        ins.run('Tor Project', 'https://www.torproject.org', 2, now);
      }
    }
  },
  {
    version: 3,
    name: 'phase3_data_managers',
    up: (db) => {
      db.exec(`
        ALTER TABLE bookmarks ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE bookmark_folders ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE downloads ADD COLUMN speed_bytes_per_sec INTEGER NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS history_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          url TEXT NOT NULL UNIQUE,
          title TEXT NOT NULL,
          favicon TEXT NOT NULL DEFAULT '',
          visit_count INTEGER NOT NULL DEFAULT 1,
          last_visited_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_history_entries_visited ON history_entries(last_visited_at DESC);

        INSERT OR IGNORE INTO history_entries (url, title, favicon, visit_count, last_visited_at)
        SELECT url, title, '', visit_count, last_visited_at FROM history;

        CREATE TABLE IF NOT EXISTS sessions (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          windows_json TEXT NOT NULL DEFAULT '[]',
          updated_at INTEGER NOT NULL
        );
      `);
    }
  },
  {
    version: 4,
    name: 'phase4_privacy_suite',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS privacy_stats (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          total_ads INTEGER NOT NULL DEFAULT 0,
          total_trackers INTEGER NOT NULL DEFAULT 0,
          total_requests INTEGER NOT NULL DEFAULT 0,
          bandwidth_bytes INTEGER NOT NULL DEFAULT 0,
          per_site_json TEXT NOT NULL DEFAULT '{}',
          last_list_update_at INTEGER NOT NULL DEFAULT 0,
          active_rules_count INTEGER NOT NULL DEFAULT 0
        );
        INSERT OR IGNORE INTO privacy_stats (id, total_ads, total_trackers, total_requests, bandwidth_bytes, per_site_json, last_list_update_at, active_rules_count)
        SELECT 1, total_ads, total_trackers, total_ads + total_trackers, bandwidth_bytes, '{}', 0, 0 FROM adblock_stats WHERE id = 1;
        INSERT OR IGNORE INTO privacy_stats (id, total_ads, total_trackers, total_requests, bandwidth_bytes, per_site_json, last_list_update_at, active_rules_count)
        VALUES (1, 0, 0, 0, 0, '{}', 0, 0);

        CREATE TABLE IF NOT EXISTS site_allowlist (
          origin TEXT PRIMARY KEY,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS site_permissions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          origin TEXT NOT NULL,
          permission TEXT NOT NULL,
          decision TEXT NOT NULL,
          updated_at INTEGER NOT NULL,
          UNIQUE(origin, permission)
        );
        INSERT OR IGNORE INTO site_permissions (origin, permission, decision, updated_at)
        SELECT origin, permission, CASE WHEN decision = 'deny' THEN 'block' ELSE decision END, updated_at FROM permissions;

        CREATE TABLE IF NOT EXISTS cosmetic_rules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          hostname TEXT NOT NULL,
          selector TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          UNIQUE(hostname, selector)
        );
      `);
    }
  },
  {
    version: 5,
    name: 'phase6_extensions_metadata',
    up: (db) => {
      db.exec(`
        ALTER TABLE extensions ADD COLUMN description TEXT NOT NULL DEFAULT '';
        ALTER TABLE extensions ADD COLUMN manifest_version INTEGER NOT NULL DEFAULT 3;
        ALTER TABLE extensions ADD COLUMN icon_data_url TEXT NOT NULL DEFAULT '';
      `);
    }
  },
  {
    version: 6,
    name: 'telemetry_and_remote_config',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS telemetry_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          install_id TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS remote_config_cache (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          config_json TEXT NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
    }
  },
  {
    version: 7,
    name: 'dismissed_banners_state',
    up: (db) => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS dismissed_banners (
          banner_id TEXT PRIMARY KEY,
          publish_revision INTEGER NOT NULL,
          dismissed_at INTEGER NOT NULL
        );
      `);
    }
  }
];

export function runMigrations(db: Database.Database): number {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const applied = new Set<number>(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map(
      (r) => r.version
    )
  );

  let count = 0;
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    const tx = db.transaction(() => {
      m.up(db);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        m.version,
        m.name,
        Date.now()
      );
    });
    tx();
    count += 1;
  }
  return count;
}
