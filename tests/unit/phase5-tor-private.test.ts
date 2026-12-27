import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/shared/constants';
import { TorBridgeLineSchema, TorSettingsSchema } from '../../src/shared/schemas';
import { buildPrivatePartitionName } from '../../src/main/browser/PrivateWindowManager';
import { TorControlClient } from '../../src/main/tor/TorControlClient';
import { TorProcessManager, buildTorrcLines } from '../../src/main/tor/TorProcessManager';
import { TorSessionGuard } from '../../src/main/tor/TorSessionGuard';

describe('Phase 5 PrivateWindowManager & TorProcessManager', () => {
  it('builds non-persistent partition names without persist: prefix', () => {
    const priv = buildPrivatePartitionName('private', 2, 12345);
    const tor = buildPrivatePartitionName('tor', 3, 12345);
    expect(priv).toBe('masoom-private-2-12345');
    expect(tor).toBe('masoom-tor-3-12345');
    expect(priv.startsWith('persist:')).toBe(false);
    expect(tor.startsWith('persist:')).toBe(false);
  });

  it('generates torrc with CookieAuthentication 1 and optional Bridges, rejecting injection', () => {
    const lines = buildTorrcLines({
      socksHost: '127.0.0.1',
      socksPort: 9050,
      controlPort: 9051,
      dataDir: '/tmp/tor-data',
      cookieAuthFile: '/tmp/tor-data/control_auth_cookie',
      useBridges: true,
      bridges: ['obfs4 1.2.3.4:443 ABCDEF']
    });
    expect(lines).toContain('CookieAuthentication 1');
    expect(lines).toContain('UseBridges 1');
    expect(lines).toContain('Bridge obfs4 1.2.3.4:443 ABCDEF');

    // Reject newline torrc injection in bridge lines & Zod schema
    expect(() =>
      buildTorrcLines({
        socksHost: '127.0.0.1',
        socksPort: 9050,
        controlPort: 9051,
        dataDir: '/tmp/tor-data',
        cookieAuthFile: '/tmp/tor-data/control_auth_cookie',
        useBridges: true,
        bridges: ['obfs4 1.2.3.4:443 ABC\nCookieAuthentication 0']
      })
    ).toThrow();

    expect(TorBridgeLineSchema.safeParse('obfs4 1.2.3.4:443 ABC\nControlPort 9999').success).toBe(false);
    expect(TorBridgeLineSchema.safeParse('SocksPort 0.0.0.0:9050').success).toBe(false);
    expect(TorSettingsSchema.safeParse({ socksPort: 9050, bridges: ['obfs4 1.2.3.4:443 ABCDEF'] }).success).toBe(
      true
    );
  });

  it('computes exponential backoff capped at 30s', () => {
    const mgr = new TorProcessManager(() => DEFAULT_SETTINGS);
    expect(mgr.nextBackoffMs(0)).toBe(2000);
    expect(mgr.nextBackoffMs(1)).toBe(4000);
    expect(mgr.nextBackoffMs(2)).toBe(8000);
    expect(mgr.nextBackoffMs(10)).toBe(30000);
  });

  it('allows traffic only when Tor state is connected', () => {
    const guard = new TorSessionGuard();
    const base = new TorProcessManager(() => DEFAULT_SETTINGS).getState();
    expect(guard.isRequestBlocked('https://check.torproject.org', { ...base, status: 'connecting' })).toBe(true);
    expect(guard.isRequestBlocked('https://check.torproject.org', { ...base, status: 'error' })).toBe(true);
    expect(guard.isRequestBlocked('https://check.torproject.org', { ...base, status: 'connected' })).toBe(false);
  });

  it('TorControlClient authenticates with cookie file and sends SIGNAL NEWNYM', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-ctrl-'));
    const cookiePath = path.join(tmpDir, 'control_auth_cookie');
    const cookieBytes = Buffer.from('0123456789abcdef0123456789abcdef', 'hex');
    fs.writeFileSync(cookiePath, cookieBytes);

    const receivedCommands: string[] = [];
    const server = net.createServer((socket) => {
      socket.on('data', (chunk) => {
        const line = chunk.toString('utf8').trim();
        receivedCommands.push(line);
        if (line.startsWith('AUTHENTICATE ') || line === 'SIGNAL NEWNYM') {
          socket.write('250 OK\r\n');
        } else if (line === 'QUIT') {
          socket.end();
        }
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as net.AddressInfo;

    try {
      const client = new TorControlClient('127.0.0.1', addr.port, { cookieFile: cookiePath });
      const resp = await client.newNym();
      expect(resp).toBe('250 OK');
      expect(receivedCommands[0]).toBe(`AUTHENTICATE ${cookieBytes.toString('hex')}`);
      expect(receivedCommands[1]).toBe('SIGNAL NEWNYM');
    } finally {
      server.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
