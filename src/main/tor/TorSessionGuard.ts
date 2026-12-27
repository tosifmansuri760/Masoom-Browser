import type { Session, WebContents } from 'electron';
import type { TorState } from '../../shared/types';

const GUARDED_SCHEMES = ['http:', 'https:', 'ws:', 'wss:'];

export class TorSessionGuard {
  private torSessions = new Set<Session>();

  async bindSession(ses: Session, socksHost: string, socksPort: number): Promise<void> {
    // Chromium's session.setProxy expects socks5:// (socks5h:// is rejected by Chromium's ProxyConfig parser).
    // Empty proxyBypassRules prevents external hosts from bypassing Tor.
    await ses.setProxy({
      mode: 'fixed_servers',
      proxyRules: `socks5://${socksHost}:${socksPort}`,
      proxyBypassRules: ''
    });
    this.torSessions.add(ses);
  }

  applyWebContentsGuard(wc: WebContents): void {
    wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  }

  isRequestBlocked(url: string, torState: TorState): boolean {
    if (!url) return false;
    if (url.startsWith('masoom://') || url === 'about:blank') return false;

    const lower = url.toLowerCase();
    const isGuarded = GUARDED_SCHEMES.some((s) => lower.startsWith(s));
    if (!isGuarded) return false;

    // Mandatory fail-closed: block all HTTP/HTTPS/WS/WSS traffic unless Tor is 100% connected
    return torState.status !== 'connected';
  }

  unbindSession(ses: Session): number {
    this.torSessions.delete(ses);
    return this.torSessions.size;
  }

  getActiveSessionCount(): number {
    return this.torSessions.size;
  }
}
