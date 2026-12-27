import type { ClosedTabRecord, SpaceId, TabInfo, WindowMode } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

const MAX_CLOSED_STACK = 25;

export class TabManager {
  private tabsByWindow = new Map<number, TabInfo[]>();
  private closedStackByWindow = new Map<number, ClosedTabRecord[]>();

  constructor(private readonly database?: MasoomDatabase) {}

  initWindow(windowId: number): void {
    this.tabsByWindow.set(windowId, []);
    this.closedStackByWindow.set(windowId, []);
  }

  getTabs(windowId: number): TabInfo[] {
    return this.tabsByWindow.get(windowId) || [];
  }

  getTabsForSpace(windowId: number, spaceId: SpaceId): TabInfo[] {
    return this.getTabs(windowId).filter((t) => t.spaceId === spaceId);
  }

  getTab(windowId: number, tabId: string): TabInfo | undefined {
    return this.getTabs(windowId).find((t) => t.id === tabId);
  }

  setTabSpace(windowId: number, tabId: string, spaceId: SpaceId): TabInfo | undefined {
    const tab = this.getTab(windowId, tabId);
    if (!tab) return undefined;
    tab.spaceId = spaceId;
    return tab;
  }

  addTab(windowId: number, tab: TabInfo): void {
    const list = this.getTabs(windowId);
    if (tab.pinned) {
      const firstUnpinned = list.findIndex((t) => !t.pinned);
      list.splice(firstUnpinned === -1 ? list.length : firstUnpinned, 0, tab);
    } else {
      list.push(tab);
    }
    this.recomputeDuplicates(list);
  }

  closeTab(windowId: number, tabId: string, mode: WindowMode): TabInfo | undefined {
    const list = this.getTabs(windowId);
    const idx = list.findIndex((t) => t.id === tabId);
    if (idx === -1) return undefined;
    const [removed] = list.splice(idx, 1);

    if (removed.url && !removed.url.startsWith('masoom://') && removed.url !== 'about:blank') {
      const stack = this.closedStackByWindow.get(windowId) || [];
      stack.unshift({
        title: removed.title,
        url: removed.url,
        favicon: removed.favicon,
        pinned: removed.pinned,
        closedAt: Date.now()
      });
      if (stack.length > MAX_CLOSED_STACK) stack.pop();
      this.closedStackByWindow.set(windowId, stack);
    }

    this.recomputeDuplicates(list);
    if (mode === 'normal') {
      this.persistNormalSession(list, Math.max(0, idx - 1));
    }
    return removed;
  }

  popClosedTab(windowId: number): ClosedTabRecord | undefined {
    const stack = this.closedStackByWindow.get(windowId);
    if (!stack || stack.length === 0) return undefined;
    return stack.shift();
  }

  getClosedTabsCount(windowId: number): number {
    return (this.closedStackByWindow.get(windowId) || []).length;
  }

  reorderTab(windowId: number, fromIndex: number, toIndex: number): void {
    const list = this.getTabs(windowId);
    if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return;
    const [item] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, item);
  }

  togglePin(windowId: number, tabId: string): TabInfo | undefined {
    const list = this.getTabs(windowId);
    const idx = list.findIndex((t) => t.id === tabId);
    if (idx === -1) return undefined;
    const tab = list[idx];
    tab.pinned = !tab.pinned;
    list.splice(idx, 1);
    if (tab.pinned) {
      const firstUnpinned = list.findIndex((t) => !t.pinned);
      list.splice(firstUnpinned === -1 ? list.length : firstUnpinned, 0, tab);
    } else {
      list.push(tab);
    }
    return tab;
  }

  getTabIdByIndex(windowId: number, index: number, spaceId?: SpaceId): string | null {
    const list = spaceId ? this.getTabsForSpace(windowId, spaceId) : this.getTabs(windowId);
    if (list.length === 0) return null;
    if (index >= 8) return list[list.length - 1].id;
    return list[index]?.id ?? null;
  }

  getRelativeTabId(windowId: number, activeTabId: string | null, delta: 1 | -1, spaceId?: SpaceId): string | null {
    const list = spaceId ? this.getTabsForSpace(windowId, spaceId) : this.getTabs(windowId);
    if (list.length === 0) return null;
    const cur = list.findIndex((t) => t.id === activeTabId);
    if (cur === -1) return list[0].id;
    const next = (cur + delta + list.length) % list.length;
    return list[next].id;
  }

  findTabsToSuspend(windowId: number, activeTabId: string | null, thresholdMs: number, now = Date.now()): TabInfo[] {
    return this.getTabs(windowId).filter(
      (t) =>
        t.id !== activeTabId &&
        !t.pinned &&
        !t.audible &&
        !t.suspended &&
        !t.loading &&
        t.url.startsWith('http') &&
        now - t.lastActiveAt >= thresholdMs
    );
  }

  markSuspended(windowId: number, tabId: string, scrollY = 0): TabInfo | undefined {
    const tab = this.getTab(windowId, tabId);
    if (!tab) return undefined;
    tab.suspended = true;
    tab.scrollY = scrollY;
    tab.wcId = 0;
    return tab;
  }

  markAwoken(windowId: number, tabId: string, newWcId: number): TabInfo | undefined {
    const tab = this.getTab(windowId, tabId);
    if (!tab) return undefined;
    tab.suspended = false;
    tab.wcId = newWcId;
    tab.lastActiveAt = Date.now();
    return tab;
  }

  recomputeDuplicates(list: TabInfo[]): void {
    const counts = new Map<string, number>();
    for (const t of list) {
      if (t.url && !t.url.startsWith('masoom://')) {
        counts.set(t.url, (counts.get(t.url) || 0) + 1);
      }
    }
    for (const t of list) {
      t.isDuplicate = (counts.get(t.url) || 0) > 1;
    }
  }

  persistNormalSession(list: TabInfo[], activeIndex: number): void {
    if (!this.database) return;
    const serializable = list
      .filter((t) => t.url && t.url !== 'about:blank')
      .map((t) => ({ url: t.url, title: t.title, pinned: t.pinned }));
    this.database.db
      .prepare(
        `INSERT INTO session_state (id, tabs_json, active_index, updated_at)
         VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET tabs_json = excluded.tabs_json, active_index = excluded.active_index, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(serializable), activeIndex, Date.now());
  }

  loadNormalSession(): { url: string; title: string; pinned: boolean }[] {
    if (!this.database) return [];
    const row = this.database.db
      .prepare('SELECT tabs_json FROM session_state WHERE id = 1')
      .get() as { tabs_json: string } | undefined;
    if (!row) return [];
    try {
      return JSON.parse(row.tabs_json) as { url: string; title: string; pinned: boolean }[];
    } catch {
      return [];
    }
  }

  destroyWindow(windowId: number): void {
    this.tabsByWindow.delete(windowId);
    this.closedStackByWindow.delete(windowId);
  }
}
