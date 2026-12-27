import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import type { BrowserSettings, TorState } from '../../shared/types';
import { TorControlClient } from './TorControlClient';

export function probeSocks5(host: string, port: number, timeoutMs = 1800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => finish(false));
    socket.on('error', () => finish(false));
    socket.connect(port, host, () => {
      socket.write(Buffer.from([0x05, 0x01, 0x00]));
    });
    socket.on('data', (chunk) => {
      finish(chunk.length >= 2 && chunk[0] === 0x05 && chunk[1] === 0x00);
    });
  });
}

export function findAvailablePort(preferredPort: number, host = '127.0.0.1'): Promise<number> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.listen(0, host, () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
        fallback.close(() => resolve(port));
      });
    });
    server.listen(preferredPort, host, () => {
      server.close(() => resolve(preferredPort));
    });
  });
}

export function findTorBinary(customPath?: string): { path: string; bundled: boolean } | null {
  if (customPath && customPath.trim() && fs.existsSync(customPath.trim())) {
    return { path: customPath.trim(), bundled: false };
  }

  const exeName = process.platform === 'win32' ? 'tor.exe' : 'tor';
  const shortPlatform =
    process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';

  const bundledCandidates: string[] = [];
  for (const dirName of [shortPlatform, process.platform]) {
    if (process.resourcesPath) {
      bundledCandidates.push(path.join(process.resourcesPath, 'tor', dirName, exeName));
    }
    bundledCandidates.push(path.join(process.cwd(), 'resources', 'tor', dirName, exeName));
  }
  if (process.resourcesPath) bundledCandidates.push(path.join(process.resourcesPath, 'tor', exeName));
  bundledCandidates.push(path.join(process.cwd(), 'resources', 'tor', exeName));

  for (const candidate of bundledCandidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return { path: candidate, bundled: true };
      }
    } catch {
      // ignore
    }
  }

  const pathEnv = process.env.PATH || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const full = path.join(dir, exeName);
    try {
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        return { path: full, bundled: false };
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export function buildTorrcLines(opts: {
  socksHost: string;
  socksPort: number;
  controlPort: number;
  dataDir: string;
  cookieAuthFile: string;
  useBridges: boolean;
  bridges: string[];
}): string[] {
  const safeHost = opts.socksHost.replace(/[\r\n\s]/g, '');
  const lines = [
    `SocksPort ${safeHost}:${opts.socksPort}`,
    `ControlPort ${safeHost}:${opts.controlPort}`,
    `DataDirectory ${opts.dataDir}`,
    `ClientOnly 1`,
    `CookieAuthentication 1`,
    `CookieAuthFile ${opts.cookieAuthFile}`
  ];
  if (opts.useBridges && opts.bridges.length > 0) {
    lines.push('UseBridges 1');
    for (const b of opts.bridges) {
      const trimmed = b.trim();
      if (!trimmed || /[\r\n\0]/.test(trimmed)) {
        throw new Error('Invalid Tor bridge line: control characters or newlines are not permitted');
      }
      lines.push(`Bridge ${trimmed}`);
    }
  }
  return lines;
}

export function sendControlCommand(
  host: string,
  port: number,
  options: { cookieFile?: string; password?: string },
  command: string
): Promise<string> {
  const client = new TorControlClient(host, port, options);
  return client.sendCommand(command);
}

export class TorProcessManager extends EventEmitter {
  private state: TorState = {
    status: 'disconnected',
    bootstrapProgress: 0,
    message: 'Tor is disconnected',
    socksHost: '127.0.0.1',
    socksPort: 9050,
    controlPort: 9051,
    circuitId: 1,
    usingBundledBinary: false
  };

  private torProcess: ChildProcess | null = null;
  private torDataDir: string | null = null;
  private cookieAuthFile: string | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private activeDemand = false;

  constructor(private readonly getSettings: () => BrowserSettings) {
    super();
  }

  getState(): TorState {
    return { ...this.state };
  }

  private setState(patch: Partial<TorState>): void {
    this.state = { ...this.state, ...patch };
    this.emit('state-changed', this.getState());
  }

  nextBackoffMs(attempt: number): number {
    return Math.min(30_000, 2000 * Math.pow(2, Math.max(0, attempt)));
  }

  async start(): Promise<TorState> {
    this.activeDemand = true;
    if (this.state.status === 'connected' || this.state.status === 'connecting') {
      return this.getState();
    }

    const cfg = this.getSettings().tor;
    const host = cfg.socksHost || '127.0.0.1';
    const preferredSocks = Number(cfg.socksPort) || 9050;
    const preferredCtrl = Number(cfg.controlPort) || 9051;

    this.setState({
      status: 'connecting',
      bootstrapProgress: 5,
      message: `Connecting to Tor (${host}:${preferredSocks})...`,
      socksHost: host,
      socksPort: preferredSocks,
      controlPort: preferredCtrl
    });

    if (cfg.mode !== 'bundled') {
      const running = await probeSocks5(host, preferredSocks, 1500);
      if (running) {
        this.reconnectAttempts = 0;
        this.setState({
          status: 'connected',
          bootstrapProgress: 100,
          message: `Connected via Tor SOCKS5 (${host}:${preferredSocks})`,
          usingBundledBinary: false
        });
        return this.getState();
      }
    }

    if (cfg.mode === 'auto' || cfg.mode === 'bundled') {
      const found = findTorBinary(cfg.binaryPath);
      if (found) {
        try {
          const socksPort = await findAvailablePort(preferredSocks, host);
          const controlPort = await findAvailablePort(preferredCtrl, host);
          await this.spawnTorProcess(found.path, found.bundled, host, socksPort, controlPort, cfg);
          this.reconnectAttempts = 0;
          return this.getState();
        } catch (err) {
          this.setState({
            status: 'error',
            bootstrapProgress: 0,
            message: err instanceof Error ? err.message : 'Failed to start Tor process'
          });
          return this.getState();
        }
      }
    }

    this.setState({
      status: 'error',
      bootstrapProgress: 0,
      message: `Tor binary not found and no SOCKS5 proxy at ${host}:${preferredSocks}. Run "npm run fetch-tor" or configure Tor in Settings.`
    });
    return this.getState();
  }

  private spawnTorProcess(
    binPath: string,
    bundled: boolean,
    host: string,
    port: number,
    controlPort: number,
    cfg: BrowserSettings['tor']
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.cleanupProcessOnly();
      this.torDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'masoom-tor-'));
      this.cookieAuthFile = path.join(this.torDataDir, 'control_auth_cookie');

      const torrcPath = path.join(this.torDataDir, 'torrc');
      const lines = buildTorrcLines({
        socksHost: host,
        socksPort: port,
        controlPort,
        dataDir: this.torDataDir,
        cookieAuthFile: this.cookieAuthFile,
        useBridges: cfg.useBridges,
        bridges: cfg.bridges
      });
      fs.writeFileSync(torrcPath, lines.join('\n'), 'utf8');

      const proc = spawn(binPath, ['-f', torrcPath], { stdio: ['ignore', 'pipe', 'pipe'] });
      this.torProcess = proc;

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Tor bootstrap timed out after 45s'));
        }
      }, 45_000);

      const onData = (chunk: Buffer) => {
        const text = chunk.toString('utf8');
        const match = text.match(/Bootstrapped\s+(\d+)%/i);
        if (match) {
          const pct = Number(match[1]);
          this.setState({
            status: pct >= 100 ? 'connected' : 'connecting',
            bootstrapProgress: pct,
            socksPort: port,
            controlPort,
            message: pct >= 100 ? `Connected via Tor (${host}:${port})` : `Bootstrapping Tor (${pct}%)...`,
            usingBundledBinary: bundled
          });
          if (pct >= 100 && !settled) {
            settled = true;
            clearTimeout(timer);
            resolve();
          }
        }
      };

      proc.stdout.on('data', onData);
      proc.stderr.on('data', onData);

      proc.on('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });

      proc.on('exit', (code) => {
        this.torProcess = null;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`Tor exited unexpectedly (code ${code ?? 'null'})`));
        } else if (this.activeDemand && this.state.status === 'connected') {
          this.setState({
            status: 'reconnecting',
            bootstrapProgress: 0,
            message: 'Tor disconnected — fail-closed active, attempting reconnect...'
          });
          this.scheduleReconnect();
        }
      });
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || !this.activeDemand) return;
    const delay = this.nextBackoffMs(this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.activeDemand) {
        await this.start();
      }
    }, delay);
  }

  async newIdentity(): Promise<TorState> {
    const cfg = this.getSettings().tor;
    const host = this.state.socksHost || cfg.socksHost || '127.0.0.1';
    const controlPort = this.state.controlPort || Number(cfg.controlPort) || 9051;
    try {
      await sendControlCommand(
        host,
        controlPort,
        { cookieFile: this.cookieAuthFile || undefined, password: cfg.controlPassword || undefined },
        'SIGNAL NEWNYM'
      );
      this.setState({
        circuitId: this.state.circuitId + 1,
        message: `New Tor identity active (Circuit #${this.state.circuitId + 1})`
      });
    } catch (err) {
      this.setState({
        message: `New Identity failed: ${err instanceof Error ? err.message : 'ControlPort unavailable'}`
      });
    }
    return this.getState();
  }

  async stop(): Promise<void> {
    this.activeDemand = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupProcessOnly();
    this.setState({
      status: 'disconnected',
      bootstrapProgress: 0,
      message: 'Tor is disconnected',
      usingBundledBinary: false
    });
  }

  private cleanupProcessOnly(): void {
    if (this.torProcess) {
      try {
        this.torProcess.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.torProcess = null;
    }
    if (this.torDataDir) {
      try {
        fs.rmSync(this.torDataDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      this.torDataDir = null;
      this.cookieAuthFile = null;
    }
  }
}
