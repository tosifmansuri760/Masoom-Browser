import type { Session, WebContents } from 'electron';
import type { PermissionDecision, PermissionRecord, WindowMode } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

const RESTRICTED_PERMISSIONS = new Set([
  'media',
  'camera',
  'microphone',
  'geolocation',
  'notifications',
  'clipboard-read',
  'clipboard-sanitized-write',
  'usb',
  'hid',
  'serial',
  'bluetooth',
  'display-capture'
]);

export class PermissionManager {
  private pendingPrompts = new Map<
    string,
    { origin: string; permission: string; isPrivate: boolean; resolve: (allow: boolean) => void }
  >();

  constructor(private readonly database: MasoomDatabase) {}

  configureSession(
    ses: Session,
    mode: WindowMode,
    onPermissionPrompt: (wc: WebContents, payload: { requestId: string; origin: string; permission: string }) => void
  ): void {
    const isPrivate = mode !== 'normal';

    // Check handler denies restricted permissions unless explicitly allowed for origin
    ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
      if (!RESTRICTED_PERMISSIONS.has(permission)) return true;
      if (isPrivate) return false;
      const origin = this.extractOrigin(requestingOrigin || webContents?.getURL() || '');
      if (!origin) return false;
      return this.getDecision(origin, permission) === 'allow';
    });

    // Request handler denies by default and triggers non-blocking permission banner
    ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
      const origin = this.extractOrigin(details.requestingUrl || webContents.getURL());
      if (!origin) {
        callback(false);
        return;
      }

      if (!RESTRICTED_PERMISSIONS.has(permission)) {
        callback(true);
        return;
      }

      if (!isPrivate) {
        const stored = this.getDecision(origin, permission);
        if (stored === 'allow') {
          callback(true);
          return;
        }
        if (stored === 'block') {
          callback(false);
          return;
        }
      }

      const requestId = `perm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      this.pendingPrompts.set(requestId, {
        origin,
        permission,
        isPrivate,
        resolve: callback
      });
      onPermissionPrompt(webContents, { requestId, origin, permission });
    });

    // Third-party cookie blocking
    ses.webRequest.onHeadersReceived((details, callback) => {
      const settings = this.database.getSettings();
      const shouldBlock3p = isPrivate
        ? settings.privateMode.blockThirdPartyCookies
        : settings.privacy.blockThirdPartyCookies;

      if (shouldBlock3p && details.responseHeaders) {
        try {
          const reqHost = new URL(details.url).hostname;
          const refHost = details.referrer ? new URL(details.referrer).hostname : reqHost;
          if (
            reqHost !== refHost &&
            !reqHost.endsWith(`.${refHost}`) &&
            !refHost.endsWith(`.${reqHost}`)
          ) {
            const headers = { ...details.responseHeaders };
            delete headers['set-cookie'];
            delete headers['Set-Cookie'];
            callback({ responseHeaders: headers });
            return;
          }
        } catch {
          // ignore
        }
      }
      callback({ cancel: false });
    });
  }

  applyWebContentsPrivacy(wc: WebContents, mode: WindowMode): void {
    const settings = this.database.getSettings();
    if (mode !== 'normal' || settings.privacy.fingerprintingResistance) {
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    }
  }

  respondToPrompt(requestId: string, decision: PermissionDecision, remember = true): void {
    const entry = this.pendingPrompts.get(requestId);
    if (!entry) return;
    this.pendingPrompts.delete(requestId);

    const allow = decision === 'allow' || decision === 'allow-once';
    if (decision !== 'allow-once' && remember && !entry.isPrivate) {
      this.setDecision(entry.origin, entry.permission, decision);
    }
    entry.resolve(allow);
  }

  setDecision(origin: string, permission: string, decision: 'allow' | 'block'): void {
    this.database.db
      .prepare(
        `INSERT INTO site_permissions (origin, permission, decision, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(origin, permission) DO UPDATE SET decision = excluded.decision, updated_at = excluded.updated_at`
      )
      .run(origin, permission, decision, Date.now());
  }

  getDecision(origin: string, permission: string): 'allow' | 'block' | null {
    const row = this.database.db
      .prepare('SELECT decision FROM site_permissions WHERE origin = ? AND permission = ?')
      .get(origin, permission) as { decision: 'allow' | 'block' } | undefined;
    return row?.decision ?? null;
  }

  getAllPermissions(): PermissionRecord[] {
    return this.database.db
      .prepare('SELECT id, origin, permission, decision, updated_at as updatedAt FROM site_permissions ORDER BY updated_at DESC')
      .all() as PermissionRecord[];
  }

  updatePermission(id: number, decision: 'allow' | 'block'): PermissionRecord[] {
    this.database.db
      .prepare('UPDATE site_permissions SET decision = ?, updated_at = ? WHERE id = ?')
      .run(decision, Date.now(), id);
    return this.getAllPermissions();
  }

  revokePermission(id: number): PermissionRecord[] {
    this.database.db.prepare('DELETE FROM site_permissions WHERE id = ?').run(id);
    return this.getAllPermissions();
  }

  private extractOrigin(rawUrl: string): string {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
      return '';
    } catch {
      return '';
    }
  }
}
