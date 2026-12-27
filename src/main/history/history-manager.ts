import type { HistoryClearRange, HistoryItem, WindowMode } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export class HistoryManager {
  constructor(private readonly database: MasoomDatabase) {}

  recordVisit(title: string, url: string, mode: WindowMode, favicon = '', now = Date.now()): void {
    // Hard guard: never record history for Private or Tor windows, internal URLs, or blank pages
    if (mode !== 'normal') return;
    if (!url || url.startsWith('masoom://') || url === 'about:blank') return;

    this.database.db
      .prepare(
        `INSERT INTO history_entries (url, title, favicon, visit_count, last_visited_at)
         VALUES (?, ?, ?, 1, ?)
         ON CONFLICT(url) DO UPDATE SET
           title = excluded.title,
           favicon = CASE WHEN excluded.favicon != '' THEN excluded.favicon ELSE history_entries.favicon END,
           visit_count = history_entries.visit_count + 1,
           last_visited_at = excluded.last_visited_at`
      )
      .run(url, title || url, favicon, now);
  }

  getRecent(limit = 300): HistoryItem[] {
    return this.database.db
      .prepare(
        'SELECT id, title, url, favicon, visit_count as visitCount, last_visited_at as lastVisitedAt FROM history_entries ORDER BY last_visited_at DESC LIMIT ?'
      )
      .all(limit) as HistoryItem[];
  }

  search(query: string, limit = 15): HistoryItem[] {
    const q = `%${query.trim()}%`;
    return this.database.db
      .prepare(
        'SELECT id, title, url, favicon, visit_count as visitCount, last_visited_at as lastVisitedAt FROM history_entries WHERE url LIKE ? OR title LIKE ? ORDER BY visit_count DESC, last_visited_at DESC LIMIT ?'
      )
      .all(q, q, limit) as HistoryItem[];
  }

  getTopSites(limit = 8): HistoryItem[] {
    return this.database.db
      .prepare(
        'SELECT id, title, url, favicon, visit_count as visitCount, last_visited_at as lastVisitedAt FROM history_entries ORDER BY visit_count DESC, last_visited_at DESC LIMIT ?'
      )
      .all(limit) as HistoryItem[];
  }

  deleteItem(id: number): HistoryItem[] {
    this.database.db.prepare('DELETE FROM history_entries WHERE id = ?').run(id);
    return this.getRecent();
  }

  clear(range: HistoryClearRange = 'all', now = Date.now()): void {
    if (range === 'all') {
      this.database.db.prepare('DELETE FROM history_entries').run();
      return;
    }
    const deltaMs =
      range === 'hour' ? 3600_000 : range === '24h' ? 86_400_000 : 7 * 86_400_000;
    const cutoff = now - deltaMs;
    this.database.db.prepare('DELETE FROM history_entries WHERE last_visited_at >= ?').run(cutoff);
  }
}
