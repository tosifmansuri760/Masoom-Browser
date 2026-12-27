import type { Session } from 'electron';
import type { WindowMode } from '../../shared/types';

export function buildPrivatePartitionName(mode: WindowMode, windowId: number, timestamp = Date.now()): string {
  const prefix = mode === 'tor' ? 'masoom-tor' : 'masoom-private';
  // Never use 'persist:' prefix so Chromium keeps the BrowserContext strictly in-memory
  return `${prefix}-${windowId}-${timestamp}`;
}

export class PrivateWindowManager {
  private sessionsByWindow = new Map<number, { mode: WindowMode; session: Session }>();

  registerSession(windowId: number, mode: WindowMode, ses: Session): void {
    if (mode === 'normal') return;
    this.sessionsByWindow.set(windowId, { mode, session: ses });
  }

  getActiveCount(mode?: WindowMode): number {
    if (!mode) return this.sessionsByWindow.size;
    let count = 0;
    for (const entry of this.sessionsByWindow.values()) {
      if (entry.mode === mode) count += 1;
    }
    return count;
  }

  async teardownWindow(windowId: number, clearOnClose = true): Promise<void> {
    const entry = this.sessionsByWindow.get(windowId);
    if (!entry) return;
    this.sessionsByWindow.delete(windowId);

    if (clearOnClose) {
      await Promise.allSettled([
        entry.session.clearStorageData(),
        entry.session.clearCache(),
        entry.session.clearAuthCache(),
        entry.session.clearHostResolverCache()
      ]);
    }
  }
}
