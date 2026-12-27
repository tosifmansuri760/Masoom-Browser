import type { Session } from 'electron';
import { TRACKING_PARAMS_TO_STRIP } from '../../shared/constants';
import type { BrowserSettings } from '../../shared/types';

export function stripTrackingParams(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return rawUrl;
    let changed = false;
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_PARAMS_TO_STRIP.has(lower)) {
        parsed.searchParams.delete(key);
        changed = true;
      }
    }
    return changed ? parsed.toString() : rawUrl;
  } catch {
    return rawUrl;
  }
}

export class RequestHardener {
  private httpAllowOnce = new Set<string>();
  private upgradedHttpsToHttp = new Map<string, string>();

  allowHttpOnce(httpUrl: string): void {
    this.httpAllowOnce.add(httpUrl);
  }

  consumeUpgradedFallback(httpsUrl: string): string | null {
    const orig = this.upgradedHttpsToHttp.get(httpsUrl) || null;
    if (orig) this.upgradedHttpsToHttp.delete(httpsUrl);
    return orig;
  }

  hardenTopLevelRequest(
    rawUrl: string,
    settings: BrowserSettings
  ): { redirectURL?: string } | null {
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      return null;
    }

    let candidate = settings.privacy.stripTrackingParams ? stripTrackingParams(rawUrl) : rawUrl;

    if (this.httpAllowOnce.has(rawUrl)) {
      this.httpAllowOnce.delete(rawUrl);
      if (candidate !== rawUrl) {
        return { redirectURL: candidate };
      }
      return null;
    }

    if (settings.privacy.httpsFirst && candidate.startsWith('http://')) {
      try {
        const parsed = new URL(candidate);
        if (
          parsed.hostname !== 'localhost' &&
          parsed.hostname !== '127.0.0.1' &&
          !parsed.hostname.endsWith('.onion')
        ) {
          parsed.protocol = 'https:';
          const upgraded = parsed.toString();
          this.upgradedHttpsToHttp.set(upgraded, candidate);
          candidate = upgraded;
        }
      } catch {
        // ignore
      }
    }

    if (candidate !== rawUrl) {
      return { redirectURL: candidate };
    }
    return null;
  }

  applyPrivacyHeaders(ses: Session, getSettings: () => BrowserSettings): void {
    ses.webRequest.onBeforeSendHeaders({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => {
      const settings = getSettings();
      const headers = { ...details.requestHeaders };

      if (settings.privacy.fingerprintingResistance) {
        headers['DNT'] = '1';
        headers['Sec-GPC'] = '1';

        const referer = headers['Referer'] || headers['referer'];
        if (referer) {
          try {
            const refOrigin = new URL(referer).origin;
            const reqOrigin = new URL(details.url).origin;
            if (refOrigin !== reqOrigin) {
              headers['Referer'] = `${refOrigin}/`;
            }
          } catch {
            // ignore
          }
        }
      }

      callback({ requestHeaders: headers });
    });
  }
}
