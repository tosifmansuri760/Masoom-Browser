import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REMOTE_CONFIG, DEFAULT_SETTINGS } from '../../src/shared/constants';
import { SplitViewRatioSchema, TabSpaceSchema, TelemetrySettingsSchema } from '../../src/shared/schemas';
import { TelemetryClient } from '../../src/main/analytics/TelemetryClient';
import { RemoteConfigClient } from '../../src/main/remote/RemoteConfigClient';
import { TabManager } from '../../src/main/tabs/TabManager';
import type { RemoteConfig, TabInfo } from '../../src/shared/types';

function makeTab(id: string, spaceId: 'personal' | 'work' | 'fun' = 'personal'): TabInfo {
  return {
    id,
    windowId: 1,
    wcId: 1,
    title: id,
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
    spaceId
  };
}

describe('Major Upgrade Features: Spaces, Schemas, Telemetry & RemoteConfig', () => {
  it('validates Space, SplitView, and Telemetry Zod schemas', () => {
    expect(TabSpaceSchema.safeParse({ windowId: 1, tabId: 't1', spaceId: 'work' }).success).toBe(true);
    expect(TabSpaceSchema.safeParse({ windowId: 1, tabId: 't1', spaceId: 'invalid' }).success).toBe(false);
    expect(SplitViewRatioSchema.safeParse({ windowId: 1, ratio: 0.5 }).success).toBe(true);
    expect(SplitViewRatioSchema.safeParse({ windowId: 1, ratio: 0.1 }).success).toBe(false);
    expect(
      TelemetrySettingsSchema.safeParse({
        enabled: true,
        allowLiveAdminThemes: true,
        serverUrl: 'http://127.0.0.1:4782'
      }).success
    ).toBe(true);
    expect(TelemetrySettingsSchema.safeParse({ serverUrl: 'ftp://bad' }).success).toBe(false);
  });

  it('tracks tab spaces and isolates cycling/indexing per space in TabManager', () => {
    const tm = new TabManager();
    tm.initWindow(1);
    tm.addTab(1, makeTab('p1', 'personal'));
    tm.addTab(1, makeTab('p2', 'personal'));
    tm.addTab(1, makeTab('w1', 'work'));
    tm.addTab(1, makeTab('f1', 'fun'));

    expect(tm.getTabsForSpace(1, 'personal').map((t) => t.id)).toEqual(['p1', 'p2']);
    expect(tm.getTabsForSpace(1, 'work').map((t) => t.id)).toEqual(['w1']);
    expect(tm.getTabsForSpace(1, 'fun').map((t) => t.id)).toEqual(['f1']);

    // Cycling within 'personal' must never jump into 'work' or 'fun'
    expect(tm.getRelativeTabId(1, 'p2', 1, 'personal')).toBe('p1');
    expect(tm.getTabIdByIndex(1, 0, 'work')).toBe('w1');
    expect(tm.getTabIdByIndex(1, 1, 'work')).toBeNull();

    tm.setTabSpace(1, 'p2', 'work');
    expect(tm.getTabsForSpace(1, 'personal').map((t) => t.id)).toEqual(['p1']);
    expect(tm.getTabsForSpace(1, 'work').map((t) => t.id)).toEqual(['p2', 'w1']);
  });

  it('sends anonymous telemetry ping with installId, version, and platform only', async () => {
    let receivedBody: Record<string, unknown> | null = null;
    const server = http.createServer((req, res) => {
      if (req.url === '/api/analytics/ping' && req.method === 'POST') {
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => {
          receivedBody = JSON.parse(raw) as Record<string, unknown>;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        });
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const mockDb = {
        getOrCreateInstallId: () => '11111111-1111-4111-8111-111111111111'
      };
      const settings = {
        ...DEFAULT_SETTINGS,
        telemetry: {
          enabled: true,
          allowLiveAdminThemes: true,
          serverUrl: `http://127.0.0.1:${port}`
        }
      };
      const client = new TelemetryClient(mockDb as never, '2.0.0', () => settings);
      await client.sendPing();
      expect(receivedBody).toMatchObject({
        installId: '11111111-1111-4111-8111-111111111111',
        appVersion: '2.0.0',
        platform: process.platform
      });
    } finally {
      server.close();
    }
  });

  it('fetches and caches remote config from server', async () => {
    let cached: RemoteConfig = { ...DEFAULT_REMOTE_CONFIG };
    const remotePayload: RemoteConfig = {
      ...DEFAULT_REMOTE_CONFIG,
      version: 42,
      themePreset: 'warm-espresso',
      newTabTagline: 'Updated Live!'
    };
    const server = http.createServer((req, res) => {
      if (req.url === '/api/config') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(remotePayload));
      } else if (req.url === '/api/config/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive'
        });
        res.write(`data: ${JSON.stringify(remotePayload)}\n\n`);
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const mockDb = {
        getRemoteConfigCache: () => cached,
        saveRemoteConfigCache: (cfg: RemoteConfig) => {
          cached = cfg;
        }
      };
      const settings = {
        ...DEFAULT_SETTINGS,
        telemetry: {
          enabled: true,
          allowLiveAdminThemes: true,
          serverUrl: `http://127.0.0.1:${port}`
        }
      };
      const rc = new RemoteConfigClient(mockDb as never, () => settings);
      await new Promise<void>((resolve) => {
        rc.on('updated', () => resolve());
        rc.start();
        setTimeout(resolve, 1000);
      });
      rc.stop();
      expect(rc.getStatus().config.themePreset).toBe('warm-espresso');
      expect(rc.getStatus().config.newTabTagline).toBe('Updated Live!');
      expect(cached.version).toBe(42);
    } finally {
      server.close();
    }
  });
});
