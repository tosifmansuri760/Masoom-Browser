import { EventEmitter } from 'node:events';
import net from 'node:net';
import { net as electronNet, type Session } from 'electron';
import type { PrivateVpnState, VpnProfile } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export function buildVpnProxyRules(profile: VpnProfile): string {
  return `${profile.protocol}://${profile.host}:${profile.port}`;
}

export function shouldBlockPrivateRequest(url: string, state: PrivateVpnState): boolean {
  if (!state.enabled || !state.killSwitch) return false;
  if (state.status === 'connected') return false;
  // Allow internal masoom:// and about:blank
  if (url.startsWith('masoom://') || url === 'about:blank') return false;
  return /^(https?|wss?):\/\//i.test(url);
}

export function checkTcpReachable(host: string, port: number, timeoutMs = 4000): Promise<number> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const socket = net.createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`Timed out connecting to ${host}:${port}`));
    }, timeoutMs);

    socket.once('connect', () => {
      clearTimeout(timer);
      const latency = Math.max(1, Date.now() - start);
      socket.destroy();
      resolve(latency);
    });

    socket.once('error', (err) => {
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    });
  });
}

export class PrivateVpnManager extends EventEmitter {
  private status: PrivateVpnState['status'] = 'disconnected';
  private latencyMs: number | undefined;
  private exitIp: string | undefined;
  private errorMessage: string | undefined;
  private attachedSessions = new Set<Session>();

  constructor(private readonly database: MasoomDatabase) {
    super();
  }

  getState(): PrivateVpnState {
    const vpn = this.database.getSettings().privateMode.vpn;
    return {
      enabled: vpn.enabled,
      status: vpn.enabled ? this.status : 'disconnected',
      killSwitch: vpn.killSwitch,
      activeProfileId: vpn.activeProfileId,
      profiles: structuredClone(vpn.profiles),
      latencyMs: this.latencyMs,
      exitIp: this.exitIp,
      errorMessage: this.errorMessage
    };
  }

  getActiveProfile(): VpnProfile | null {
    const vpn = this.database.getSettings().privateMode.vpn;
    if (!vpn.activeProfileId) return vpn.profiles[0] ?? null;
    return vpn.profiles.find((p) => p.id === vpn.activeProfileId) ?? vpn.profiles[0] ?? null;
  }

  private emitState(): void {
    this.emit('state-updated', this.getState());
  }

  async attachToPrivateSession(ses: Session): Promise<void> {
    this.attachedSessions.add(ses);
    await this.applyProxyToSession(ses);
  }

  detachSession(ses: Session): void {
    this.attachedSessions.delete(ses);
  }

  async applyProxyToAllPrivateSessions(): Promise<void> {
    await Promise.allSettled(
      Array.from(this.attachedSessions).map((ses) => this.applyProxyToSession(ses))
    );
  }

  private async applyProxyToSession(ses: Session): Promise<void> {
    const state = this.getState();
    const profile = this.getActiveProfile();
    if (state.enabled && profile) {
      await ses.setProxy({
        mode: 'fixed_servers',
        proxyRules: buildVpnProxyRules(profile),
        proxyBypassRules: ''
      });
    } else {
      await ses.setProxy({ mode: 'direct' });
    }
  }

  async setEnabled(enabled: boolean, killSwitch?: boolean): Promise<PrivateVpnState> {
    const cur = this.database.getSettings().privateMode.vpn;
    this.database.updateSettings({
      privateMode: {
        vpn: {
          ...cur,
          enabled,
          killSwitch: killSwitch ?? cur.killSwitch
        }
      }
    });

    if (!enabled) {
      this.status = 'disconnected';
      this.latencyMs = undefined;
      this.exitIp = undefined;
      this.errorMessage = undefined;
      await this.applyProxyToAllPrivateSessions();
      this.emitState();
      return this.getState();
    }

    return this.connectAndVerify();
  }

  async connectAndVerify(): Promise<PrivateVpnState> {
    const profile = this.getActiveProfile();
    if (!profile) {
      this.status = 'error';
      this.errorMessage = 'No VPN / Proxy server configured. Add a server below.';
      await this.applyProxyToAllPrivateSessions();
      this.emitState();
      return this.getState();
    }

    this.status = 'connecting';
    this.errorMessage = undefined;
    this.emitState();

    try {
      const latency = await checkTcpReachable(profile.host, profile.port);
      this.latencyMs = latency;
      this.status = 'connected';
      this.errorMessage = undefined;
      await this.applyProxyToAllPrivateSessions();

      // Best-effort exit IP check through the private session
      const firstSes = Array.from(this.attachedSessions)[0];
      if (firstSes) {
        this.exitIp = await this.fetchExitIp(firstSes).catch(() => undefined);
      }
    } catch (err) {
      this.status = 'error';
      this.latencyMs = undefined;
      this.exitIp = undefined;
      this.errorMessage = err instanceof Error ? err.message : `Unable to reach ${profile.host}:${profile.port}`;
      await this.applyProxyToAllPrivateSessions();
    }

    this.emitState();
    return this.getState();
  }

  private fetchExitIp(ses: Session): Promise<string | undefined> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(undefined), 4000);
      try {
        const req = electronNet.request({
          method: 'GET',
          url: 'https://api.ipify.org?format=json',
          session: ses
        });
        let raw = '';
        req.on('response', (res) => {
          res.on('data', (chunk) => {
            raw += chunk.toString();
          });
          res.on('end', () => {
            clearTimeout(timer);
            try {
              const parsed = JSON.parse(raw) as { ip?: string };
              resolve(parsed.ip);
            } catch {
              resolve(undefined);
            }
          });
        });
        req.on('error', () => {
          clearTimeout(timer);
          resolve(undefined);
        });
        req.end();
      } catch {
        clearTimeout(timer);
        resolve(undefined);
      }
    });
  }

  addProfile(input: Omit<VpnProfile, 'id'>): PrivateVpnState {
    const cur = this.database.getSettings().privateMode.vpn;
    const profile: VpnProfile = {
      ...input,
      id: `vpn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    const nextProfiles = [...cur.profiles, profile];
    this.database.updateSettings({
      privateMode: {
        vpn: {
          ...cur,
          profiles: nextProfiles,
          activeProfileId: profile.id
        }
      }
    });
    this.emitState();
    return this.getState();
  }

  async removeProfile(id: string): Promise<PrivateVpnState> {
    const cur = this.database.getSettings().privateMode.vpn;
    const nextProfiles = cur.profiles.filter((p) => p.id !== id);
    const nextActive = cur.activeProfileId === id ? (nextProfiles[0]?.id ?? null) : cur.activeProfileId;
    this.database.updateSettings({
      privateMode: {
        vpn: {
          ...cur,
          profiles: nextProfiles,
          activeProfileId: nextActive,
          enabled: nextProfiles.length === 0 ? false : cur.enabled
        }
      }
    });
    if (nextProfiles.length === 0) {
      this.status = 'disconnected';
      await this.applyProxyToAllPrivateSessions();
    }
    this.emitState();
    return this.getState();
  }

  async selectProfile(id: string): Promise<PrivateVpnState> {
    const cur = this.database.getSettings().privateMode.vpn;
    if (!cur.profiles.some((p) => p.id === id)) return this.getState();
    this.database.updateSettings({
      privateMode: {
        vpn: {
          ...cur,
          activeProfileId: id
        }
      }
    });
    if (cur.enabled) {
      return this.connectAndVerify();
    }
    this.emitState();
    return this.getState();
  }
}
