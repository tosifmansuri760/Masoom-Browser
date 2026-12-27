import { describe, expect, it } from 'vitest';
import { TabManager } from '../../src/main/tabs/TabManager';
import type { TabInfo } from '../../src/shared/types';

function makeTab(overrides: Partial<TabInfo> = {}): TabInfo {
  return {
    id: `tab-${Math.random().toString(36).slice(2, 7)}`,
    windowId: 1,
    wcId: 10,
    title: 'Example',
    url: 'https://example.com',
    favicon: '',
    thumbnailDataUrl: '',
    loading: false,
    canGoBack: false,
    canGoForward: false,
    pinned: false,
    muted: false,
    audible: false,
    suspended: false,
    scrollY: 0,
    zoomFactor: 1,
    readerMode: false,
    isDuplicate: false,
    blockedCount: 0,
    blockedAds: 0,
    blockedTrackers: 0,
    isHttps: true,
    insecureWarning: false,
    lastActiveAt: 1000,
    spaceId: 'personal',
    ...overrides
  };
}

describe('TabManager state transitions', () => {
  it('pins tabs to the front and reorders tabs cleanly', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    const t1 = makeTab({ id: 't1', title: 'One' });
    const t2 = makeTab({ id: 't2', title: 'Two' });
    const t3 = makeTab({ id: 't3', title: 'Three' });
    tm.addTab(1, t1);
    tm.addTab(1, t2);
    tm.addTab(1, t3);

    tm.togglePin(1, 't3');
    expect(tm.getTabs(1).map((t) => t.id)).toEqual(['t3', 't1', 't2']);

    tm.reorderTab(1, 1, 2);
    expect(tm.getTabs(1).map((t) => t.id)).toEqual(['t3', 't2', 't1']);
  });

  it('pushes closed non-internal tabs to a 25-item stack and pops on restore', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    for (let i = 1; i <= 27; i++) {
      const t = makeTab({ id: `t-${i}`, url: `https://site${i}.example.com`, title: `Site ${i}` });
      tm.addTab(1, t);
      tm.closeTab(1, `t-${i}`, 'private');
    }

    expect(tm.getClosedTabsCount(1)).toBe(25);
    const restored = tm.popClosedTab(1);
    expect(restored?.url).toBe('https://site27.example.com');
  });

  it('suspends only inactive, unpinned, non-audible http tabs past threshold and wakes them', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    const now = 1_000_000;
    const fifteenMin = 15 * 60_000;

    const active = makeTab({ id: 'active', lastActiveAt: 0 });
    const pinned = makeTab({ id: 'pinned', pinned: true, lastActiveAt: 0 });
    const audible = makeTab({ id: 'audible', audible: true, lastActiveAt: 0 });
    const fresh = makeTab({ id: 'fresh', lastActiveAt: now - 60_000 });
    const eligible = makeTab({ id: 'eligible', lastActiveAt: now - fifteenMin - 1000 });

    [active, pinned, audible, fresh, eligible].forEach((t) => tm.addTab(1, t));

    const toSuspend = tm.findTabsToSuspend(1, 'active', fifteenMin, now);
    expect(toSuspend.map((t) => t.id)).toEqual(['eligible']);

    tm.markSuspended(1, 'eligible', 420);
    expect(tm.getTab(1, 'eligible')?.suspended).toBe(true);
    expect(tm.getTab(1, 'eligible')?.scrollY).toBe(420);

    tm.markAwoken(1, 'eligible', 99);
    expect(tm.getTab(1, 'eligible')?.suspended).toBe(false);
    expect(tm.getTab(1, 'eligible')?.wcId).toBe(99);
  });

  it('supports index and relative tab switching', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    tm.addTab(1, makeTab({ id: 'a' }));
    tm.addTab(1, makeTab({ id: 'b' }));
    tm.addTab(1, makeTab({ id: 'c' }));

    expect(tm.getTabIdByIndex(1, 1)).toBe('b');
    expect(tm.getTabIdByIndex(1, 8)).toBe('c'); // Ctrl+9 -> last tab
    expect(tm.getRelativeTabId(1, 'c', 1)).toBe('a');
    expect(tm.getRelativeTabId(1, 'a', -1)).toBe('c');
  });
});
