import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-p4-sql-'));
const dbFile = path.join(tmpDir, 'masoom.db');

function openAndMigrate(file) {
  const db = new Database(file);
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
    INSERT OR IGNORE INTO privacy_stats (id) VALUES (1);
    CREATE TABLE IF NOT EXISTS site_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      origin TEXT NOT NULL,
      permission TEXT NOT NULL,
      decision TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(origin, permission)
    );
    CREATE TABLE IF NOT EXISTS site_allowlist (
      origin TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS cosmetic_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hostname TEXT NOT NULL,
      selector TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(hostname, selector)
    );
  `);
  return db;
}

try {
  // 1. Permission persistence & revoke
  let db = openAndMigrate(dbFile);
  assert.equal(db.prepare('SELECT decision FROM site_permissions WHERE origin = ?').get('https://a.test'), undefined);
  db.prepare('INSERT INTO site_permissions (origin, permission, decision, updated_at) VALUES (?, ?, ?, ?)').run(
    'https://a.test',
    'geolocation',
    'allow',
    Date.now()
  );
  assert.equal(
    db.prepare('SELECT decision FROM site_permissions WHERE origin = ? AND permission = ?').get('https://a.test', 'geolocation').decision,
    'allow'
  );
  db.prepare('DELETE FROM site_permissions WHERE origin = ?').run('https://a.test');
  assert.equal(db.prepare('SELECT COUNT(*) as c FROM site_permissions').get().c, 0);

  // 2. Privacy stats increment & persistence across restart
  db.prepare(
    'UPDATE privacy_stats SET total_ads = total_ads + 2, total_trackers = total_trackers + 1, total_requests = total_requests + 3, bandwidth_bytes = bandwidth_bytes + 55296, per_site_json = ? WHERE id = 1'
  ).run(JSON.stringify({ 'news.test': 3 }));
  db.close();

  db = openAndMigrate(dbFile);
  const row = db.prepare('SELECT * FROM privacy_stats WHERE id = 1').get();
  assert.equal(row.total_ads, 2);
  assert.equal(row.total_trackers, 1);
  assert.equal(row.total_requests, 3);
  assert.equal(JSON.parse(row.per_site_json)['news.test'], 3);
  db.close();

  console.log('ALL SQLITE PHASE 4 PRIVACY TESTS PASSED');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
