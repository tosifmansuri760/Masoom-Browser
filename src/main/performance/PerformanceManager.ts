import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { BrowserSettings, TabInfo } from '../../shared/types';
import type { TabManager } from '../tabs/TabManager';

export function shouldDisableHardwareAcceleration(userDataPath: string): boolean {
  const dbPath = path.join(userDataPath, 'masoom.db');
  if (!fs.existsSync(dbPath)) return false;
  let db: Database.Database | null = null;
  try {
    db = new Database(dbPath, { readonly: true });
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('browser_settings') as
      | { value: string }
      | undefined;
    if (!row) return false;
    const parsed = JSON.parse(row.value) as Partial<BrowserSettings>;
    return parsed.performance?.hardwareAcceleration === false;
  } catch {
    return false;
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
  }
}

export class PerformanceManager {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly getSettings: () => BrowserSettings,
    private readonly tabManager: TabManager,
    private readonly onSuspendTab: (windowId: number, tab: TabInfo) => void
  ) {}

  start(getWindowEntries: () => { windowId: number; activeTabId: string | null }[]): void {
    this.stop();
    this.timer = setInterval(() => {
      const settings = this.getSettings();
      if (!settings.performance.tabSuspensionEnabled || settings.performance.tabSuspensionMinutes <= 0) {
        return;
      }

      const thresholdMs = settings.performance.tabSuspensionMinutes * 60_000;
      const now = Date.now();

      for (const entry of getWindowEntries()) {
        const candidates = this.tabManager.findTabsToSuspend(entry.windowId, entry.activeTabId, thresholdMs, now);
        for (const tab of candidates) {
          this.onSuspendTab(entry.windowId, tab);
        }
      }

      // Proactive low-memory protection when free system RAM drops below 350 MB
      const freeMemMb = os.freemem() / (1024 * 1024);
      if (freeMemMb < 350) {
        this.suspendOldestBackgroundTabs(getWindowEntries(), 2);
      }
    }, 30_000);
  }

  suspendOldestBackgroundTabs(
    windows: { windowId: number; activeTabId: string | null }[],
    maxTabs = 2
  ): number {
    const candidates: { windowId: number; tab: TabInfo }[] = [];
    for (const w of windows) {
      const eligible = this.tabManager.findTabsToSuspend(w.windowId, w.activeTabId, 0, Date.now());
      for (const tab of eligible) {
        candidates.push({ windowId: w.windowId, tab });
      }
    }
    candidates.sort((a, b) => a.tab.lastActiveAt - b.tab.lastActiveAt);

    let suspended = 0;
    for (const item of candidates.slice(0, maxTabs)) {
      this.onSuspendTab(item.windowId, item.tab);
      suspended += 1;
    }
    return suspended;
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
