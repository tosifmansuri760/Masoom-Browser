import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { CustomSearchEngineSchema } from '../../src/shared/schemas';
import { resolveUserInput } from '../../src/shared/utils/urlResolver';
import { parseExtensionManifest } from '../../src/main/extensions/ExtensionManager';
import { PerformanceManager } from '../../src/main/performance/PerformanceManager';
import { TabManager } from '../../src/main/tabs/TabManager';
import type { TabInfo } from '../../src/shared/types';

function makeTab(overrides: Partial<TabInfo>): TabInfo {
  return {
    id: 'tab-1',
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
    lastActiveAt: Date.now(),
    spaceId: 'personal',
    ...overrides
  };
}

describe('Phase 6 Custom Search Engines & urlResolver', () => {
  it('validates custom search engine URLs with %s and resolves queries', () => {
    expect(
      CustomSearchEngineSchema.safeParse({
        id: 'searx',
        name: 'SearXNG',
        queryUrl: 'https://searx.example/search?q=%s'
      }).success
    ).toBe(true);

    expect(
      CustomSearchEngineSchema.safeParse({
        id: 'bad1',
        name: 'Bad',
        queryUrl: 'https://searx.example/search?q='
      }).success
    ).toBe(false);

    expect(
      CustomSearchEngineSchema.safeParse({
        id: 'bad2',
        name: 'JS',
        queryUrl: 'javascript:alert(%s)'
      }).success
    ).toBe(false);

    const customSettings = {
      ...DEFAULT_SETTINGS,
      general: {
        ...DEFAULT_SETTINGS.general,
        searchEngine: 'custom' as const,
        customSearchEngineId: 'searx',
        customSearchEngines: [
          { id: 'searx', name: 'SearXNG', queryUrl: 'https://searx.example/search?q=%s' }
        ]
      }
    };

    const res = resolveUserInput('privacy browser', customSettings);
    expect(res.kind).toBe('search');
    expect(res.url).toBe('https://searx.example/search?q=privacy%20browser');
  });
});

describe('Phase 6 ExtensionManager manifest parsing', () => {
  it('parses valid MV3 manifest with permissions and rejects invalid directories', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-ext-'));
    try {
      expect(() => parseExtensionManifest(path.join(tmpDir, 'does-not-exist'))).toThrow();
      expect(() => parseExtensionManifest(tmpDir)).toThrow(/manifest\.json/i);

      fs.writeFileSync(
        path.join(tmpDir, 'manifest.json'),
        JSON.stringify({
          manifest_version: 3,
          name: 'Masoom Test Extension',
          version: '1.2.0',
          description: 'Test unpacked extension',
          permissions: ['storage', 'tabs'],
          host_permissions: ['https://example.com/*']
        })
      );

      const parsed = parseExtensionManifest(tmpDir);
      expect(parsed.name).toBe('Masoom Test Extension');
      expect(parsed.version).toBe('1.2.0');
      expect(parsed.manifestVersion).toBe(3);
      expect(parsed.permissions).toEqual(['storage', 'tabs', 'https://example.com/*']);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Phase 6 PerformanceManager & Lazy Tab Suspension', () => {
  it('suspends oldest inactive background tabs first and skips active/pinned/audible tabs', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    const now = Date.now();
    tm.addTab(1, makeTab({ id: 'active', url: 'https://a.example', lastActiveAt: now - 900_000 }));
    tm.addTab(1, makeTab({ id: 'pinned', url: 'https://b.example', pinned: true, lastActiveAt: now - 900_000 }));
    tm.addTab(1, makeTab({ id: 'audible', url: 'https://c.example', audible: true, lastActiveAt: now - 900_000 }));
    tm.addTab(1, makeTab({ id: 'older', url: 'https://d.example', lastActiveAt: now - 800_000 }));
    tm.addTab(1, makeTab({ id: 'newer', url: 'https://e.example', lastActiveAt: now - 100_000 }));

    const suspendedIds: string[] = [];
    const pm = new PerformanceManager(
      () => DEFAULT_SETTINGS,
      tm,
      (_winId, tab) => {
        suspendedIds.push(tab.id);
        tm.markSuspended(1, tab.id, 0);
      }
    );

    const count = pm.suspendOldestBackgroundTabs([{ windowId: 1, activeTabId: 'active' }], 1);
    expect(count).toBe(1);
    expect(suspendedIds).toEqual(['older']);
    expect(tm.getTab(1, 'older')?.suspended).toBe(true);
    expect(tm.getTab(1, 'older')?.wcId).toBe(0);
    expect(tm.getTab(1, 'pinned')?.suspended).toBe(false);
    expect(tm.getTab(1, 'audible')?.suspended).toBe(false);
    pm.stop();
  });
});
