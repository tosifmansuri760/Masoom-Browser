import type { BrowserSettings } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export class TelemetryClient {
  private timer: NodeJS.Timeout | null = null;
  private readonly installId: string;

  constructor(
    private readonly database: MasoomDatabase,
    private readonly appVersion: string,
    private readonly getSettings: () => BrowserSettings,
    private readonly isPaused: () => boolean = () => false
  ) {
    this.installId = this.database.getOrCreateInstallId();
  }

  getInstallId(): string {
    return this.installId;
  }

  start(): void {
    this.stop();
    void this.sendPing();
    this.timer = setInterval(() => {
      void this.sendPing();
    }, 5 * 60_000);
  }

  async sendPing(): Promise<boolean> {
    if (this.isPaused()) return false;
    const settings = this.getSettings();
    if (!settings.telemetry.enabled || !settings.telemetry.serverUrl) {
      return false;
    }

    const baseUrl = settings.telemetry.serverUrl.replace(/\/+$/, '');
    try {
      const res = await fetch(`${baseUrl}/api/analytics/ping`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          installId: this.installId,
          appVersion: this.appVersion,
          platform: process.platform,
          timestamp: Date.now()
        })
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
