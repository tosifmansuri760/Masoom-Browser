import { EventEmitter } from 'node:events';
import type { BrowserSettings, RemoteConfig, RemoteConfigStatus } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

const POLL_INTERVAL_MS = 15_000;

export class RemoteConfigClient extends EventEmitter {
  private status: RemoteConfigStatus;
  private pollTimer: NodeJS.Timeout | null = null;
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
    void this.syncNow();
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (!this.stopped) void this.syncNow();
    }, POLL_INTERVAL_MS);
  }

  restart(): void {
    this.stop();
    this.start();
  }

  async syncNow(): Promise<boolean> {
    if (this.stopped) return false;
    const serverUrl = this.getSettings().telemetry.serverUrl?.replace(/\/+$/, '');
    if (!serverUrl) return false;

    try {
      const res = await fetch(`${serverUrl}/api/config`, {
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) {
        this.setConnected(false);
        return false;
      }
      const cfg = (await res.json()) as RemoteConfig;
      this.applyConfig(cfg, true);
      return true;
    } catch {
      this.setConnected(false);
      return false;
    }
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

  stop(): void {
    this.stopped = true;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.status.connected = false;
  }
}
