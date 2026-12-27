import { describe, expect, it } from 'vitest';
import { ElectronBlocker, Request } from '@ghostery/adblocker-electron';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { TorProcessManager } from '../../src/main/tor/TorProcessManager';
import { TorSessionGuard } from '../../src/main/tor/TorSessionGuard';

describe('TorSessionGuard fail-closed behavior', () => {
  it('blocks remote HTTP/HTTPS/WS/WSS requests when Tor is not connected', () => {
    const tor = new TorProcessManager(() => DEFAULT_SETTINGS);
    const guard = new TorSessionGuard();
    const state = tor.getState();

    expect(state.status).toBe('disconnected');
    expect(guard.isRequestBlocked('https://example.com', state)).toBe(true);
    expect(guard.isRequestBlocked('http://example.com', state)).toBe(true);
    expect(guard.isRequestBlocked('wss://socket.example.com', state)).toBe(true);
    expect(guard.isRequestBlocked('ws://socket.example.com', state)).toBe(true);
    expect(guard.isRequestBlocked('masoom://private-newtab', state)).toBe(false);
  });
});

describe('Adblocker filter engine', () => {
  it('blocks ads and trackers and respects exception rules', () => {
    const engine = ElectronBlocker.parse(
      ['||doubleclick.net^', '||google-analytics.com^', '@@||allowed.doubleclick.net^'].join('\n'),
      { enableCompression: false }
    );

    const blocked = engine.match(
      Request.fromRawDetails({
        url: 'https://stats.doubleclick.net/collect',
        sourceUrl: 'https://news.example.com',
        type: 'xhr'
      })
    );
    expect(blocked.match).toBe(true);

    const allowed = engine.match(
      Request.fromRawDetails({
        url: 'https://allowed.doubleclick.net/ok.js',
        sourceUrl: 'https://news.example.com',
        type: 'script'
      })
    );
    expect(allowed.match).toBe(false);
  });
});
