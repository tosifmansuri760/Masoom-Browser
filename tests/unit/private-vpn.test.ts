import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  net: {
    request: vi.fn()
  }
}));

import { MasoomDatabase } from '../../src/main/database/db';
import {
  buildVpnProxyRules,
  checkTcpReachable,
  PrivateVpnManager,
  shouldBlockPrivateRequest
} from '../../src/main/privacy/PrivateVpnManager';
import { VpnProfileSchema } from '../../src/shared/schemas';
import type { PrivateVpnState } from '../../src/shared/types';

const tempDirs: string[] = [];

function makeTempDb(): MasoomDatabase {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-vpn-test-'));
  tempDirs.push(dir);
  return new MasoomDatabase(path.join(dir, 'masoom.db'));
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Private Mode VPN', () => {
  it('builds valid Electron proxyRules strings for each protocol', () => {
    expect(
      buildVpnProxyRules({
        id: '1',
        name: 'SOCKS5h',
        protocol: 'socks5h',
        host: '127.0.0.1',
        port: 1080
      })
    ).toBe('socks5h://127.0.0.1:1080');

    expect(
      buildVpnProxyRules({
        id: '2',
        name: 'HTTPS',
        protocol: 'https',
        host: 'vpn.example.com',
        port: 443
      })
    ).toBe('https://vpn.example.com:443');
  });

  it('enforces fail-closed kill-switch when enabled and not connected', () => {
    const base: PrivateVpnState = {
      enabled: true,
      killSwitch: true,
      status: 'disconnected',
      activeProfileId: 'p1',
      profiles: []
    };

    for (const status of ['disconnected', 'connecting', 'error'] as const) {
      const state: PrivateVpnState = { ...base, status };
      expect(shouldBlockPrivateRequest('https://example.com', state)).toBe(true);
      expect(shouldBlockPrivateRequest('http://example.com', state)).toBe(true);
      expect(shouldBlockPrivateRequest('wss://example.com/ws', state)).toBe(true);
      expect(shouldBlockPrivateRequest('masoom://private-newtab', state)).toBe(false);
      expect(shouldBlockPrivateRequest('about:blank', state)).toBe(false);
    }

    const connected: PrivateVpnState = { ...base, status: 'connected' };
    expect(shouldBlockPrivateRequest('https://example.com', connected)).toBe(false);

    const killSwitchOff: PrivateVpnState = { ...base, killSwitch: false, status: 'error' };
    expect(shouldBlockPrivateRequest('https://example.com', killSwitchOff)).toBe(false);

    const disabled: PrivateVpnState = { ...base, enabled: false, status: 'disconnected' };
    expect(shouldBlockPrivateRequest('https://example.com', disabled)).toBe(false);
  });

  it('verifies TCP reachability against a real local server and rejects unreachable ports', async () => {
    const server = net.createServer((sock) => sock.end());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const latency = await checkTcpReachable('127.0.0.1', port, 2000);
      expect(latency).toBeGreaterThanOrEqual(1);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    await expect(checkTcpReachable('127.0.0.1', port, 1000)).rejects.toThrow();
  });

  it('persists VPN profiles in SQLite and connects/disconnects cleanly', async () => {
    const db = makeTempDb();
    const server = net.createServer((sock) => sock.end());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const mgr = new PrivateVpnManager(db);
      const added = mgr.addProfile({
        name: 'Local Tunnel',
        protocol: 'socks5h',
        host: '127.0.0.1',
        port
      });
      expect(added.profiles).toHaveLength(1);
      expect(added.activeProfileId).toBe(added.profiles[0].id);

      const connected = await mgr.setEnabled(true, true);
      expect(connected.enabled).toBe(true);
      expect(connected.status).toBe('connected');
      expect(connected.latencyMs).toBeGreaterThanOrEqual(1);

      const disconnected = await mgr.setEnabled(false);
      expect(disconnected.enabled).toBe(false);
      expect(disconnected.status).toBe('disconnected');

      const removed = await mgr.removeProfile(added.profiles[0].id);
      expect(removed.profiles).toHaveLength(0);
      expect(removed.activeProfileId).toBeNull();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    }
  });

  it('rejects host injection and invalid ports in VpnProfileSchema', () => {
    expect(
      VpnProfileSchema.safeParse({
        name: 'Bad Host',
        protocol: 'socks5h',
        host: '127.0.0.1;http://evil.com',
        port: 1080
      }).success
    ).toBe(false);

    expect(
      VpnProfileSchema.safeParse({
        name: 'Bad Host Space',
        protocol: 'socks5h',
        host: '127.0.0.1 --bad',
        port: 1080
      }).success
    ).toBe(false);

    expect(
      VpnProfileSchema.safeParse({
        name: 'Bad Port',
        protocol: 'socks5h',
        host: '127.0.0.1',
        port: 70000
      }).success
    ).toBe(false);
  });
});
