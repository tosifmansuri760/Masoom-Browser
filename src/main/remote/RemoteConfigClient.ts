import { EventEmitter } from 'node:events';
import http from 'node:http';
import https from 'node:https';
import type { BrowserSettings, RemoteConfig, RemoteConfigStatus } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export class RemoteConfigClient extends EventEmitter {
  private status: RemoteConfigStatus;
  private activeReq: http.ClientRequest | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private stopped = false;

  constructor(
    private readonly database: MasoomDatabase,
    private readonly getSettings: () => BrowserSettings
  ) {
    super();
    this.status = {
      connected: false,
      lastSyncedAt: 0,
      config: this.database.getRemoteConfigCache()
    };
  }

  getStatus(): RemoteConfigStatus {
    return structuredClone(this.status);
  }

  start(): void {
    this.stopped = false;
    void this.fetchInitial().then(() => this.connectStream());
  }

  restart(): void {
    this.disconnectStream();
    this.start();
  }

  private async fetchInitial(): Promise<void> {
    const serverUrl = this.getSettings().telemetry.serverUrl?.replace(/\/+$/, '');
    if (!serverUrl) return;
    try {
      const res = await fetch(`${serverUrl}/api/config`);
      if (!res.ok) return;
      const cfg = (await res.json()) as RemoteConfig;
      this.applyConfig(cfg, true);
    } catch {
      // Offline fallback uses cached SQLite config
    }
  }

  private connectStream(): void {
    if (this.stopped) return;
    const serverUrl = this.getSettings().telemetry.serverUrl?.replace(/\/+$/, '');
    if (!serverUrl) return;

    let parsed: URL;
    try {
      parsed = new URL(`${serverUrl}/api/config/stream`);
    } catch {
      return;
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(
      parsed,
      { headers: { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' } },
      (res) => {
        if (res.statusCode !== 200) {
          this.setConnected(false);
          res.resume();
          this.scheduleReconnect();
          return;
        }
        this.setConnected(true);
        let buffer = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          buffer += chunk;
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!dataLine) continue;
            try {
              const payload = JSON.parse(dataLine.slice(5).trim()) as RemoteConfig;
              this.applyConfig(payload, true);
            } catch {
              // ignore malformed SSE event
            }
          }
        });
        res.on('end', () => {
          this.setConnected(false);
          this.scheduleReconnect();
        });
      }
    );

    req.on('error', () => {
      this.setConnected(false);
      this.scheduleReconnect();
    });

    this.activeReq = req;
  }

  private setConnected(connected: boolean): void {
    if (this.status.connected === connected) return;
    this.status.connected = connected;
    this.emit('updated', this.getStatus());
  }

  private applyConfig(config: RemoteConfig, connected: boolean): void {
    this.database.saveRemoteConfigCache(config);
    this.status = {
      connected,
      lastSyncedAt: Date.now(),
      config
    };
    this.emit('updated', this.getStatus());
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectStream();
    }, 5000);
  }

  private disconnectStream(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.activeReq) {
      this.activeReq.destroy();
      this.activeReq = null;
    }
    this.status.connected = false;
  }

  stop(): void {
    this.stopped = true;
    this.disconnectStream();
  }
}
