import type { BrowserSettings, SpaceId, TabInfo } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export interface SavedTabState {
  url: string;
  title: string;
  pinned: boolean;
  spaceId?: SpaceId;
}

export interface SavedWindowSession {
  activeIndex: number;
  tabs: SavedTabState[];
}

export class SessionManager {
  private debounceTimer: NodeJS.Timeout | null = null;
  private latestSnapshot: SavedWindowSession[] = [];

  constructor(private readonly database: MasoomDatabase) {}

  serializeWindows(
    windows: { tabs: TabInfo[]; activeTabId: string | null }[]
  ): SavedWindowSession[] {
    return windows
      .map((w) => {
        const tabs = w.tabs
          .filter((t) => t.url && t.url !== 'about:blank')
          .map((t) => ({ url: t.url, title: t.title, pinned: t.pinned, spaceId: t.spaceId }));
        const activeIdx = Math.max(
          0,
          w.tabs.findIndex((t) => t.id === w.activeTabId)
        );
        return { activeIndex: Math.min(activeIdx, Math.max(0, tabs.length - 1)), tabs };
      })
      .filter((w) => w.tabs.length > 0);
  }

  scheduleSave(windows: { tabs: TabInfo[]; activeTabId: string | null }[]): void {
    this.latestSnapshot = this.serializeWindows(windows);
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.flush();
    }, 500);
  }

  flush(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.saveImmediate(this.latestSnapshot);
  }

  saveImmediate(snapshot: SavedWindowSession[]): void {
    this.database.db
      .prepare(
        `INSERT INTO sessions (id, windows_json, updated_at)
         VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET windows_json = excluded.windows_json, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(snapshot), Date.now());
  }

  loadSavedWindows(): SavedWindowSession[] {
    const row = this.database.db
      .prepare('SELECT windows_json FROM sessions WHERE id = 1')
      .get() as { windows_json: string } | undefined;
    if (!row) return [];
    try {
      const parsed = JSON.parse(row.windows_json) as SavedWindowSession[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  resolveStartupTabs(settings: BrowserSettings): SavedWindowSession[] {
    const behavior = settings.general.startupBehavior || (settings.general.restoreSessionOnStartup ? 'restore' : 'newtab');
    if (behavior === 'restore') {
      const saved = this.loadSavedWindows();
      if (saved.length > 0) return saved;
    }
    if (behavior === 'homepage' && settings.general.homepage) {
      return [{ activeIndex: 0, tabs: [{ url: settings.general.homepage, title: 'Homepage', pinned: false }] }];
    }
    return [{ activeIndex: 0, tabs: [{ url: 'masoom://newtab', title: 'New Tab', pinned: false }] }];
  }
}
