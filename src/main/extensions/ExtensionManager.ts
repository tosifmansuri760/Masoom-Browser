import fs from 'node:fs';
import path from 'node:path';
import type { Session } from 'electron';
import type { ExtensionInfo } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export interface ParsedExtensionManifest {
  name: string;
  version: string;
  description: string;
  manifestVersion: number;
  permissions: string[];
  iconDataUrl: string;
}

interface RawManifest {
  name?: unknown;
  version?: unknown;
  description?: unknown;
  manifest_version?: unknown;
  permissions?: unknown;
  host_permissions?: unknown;
  optional_permissions?: unknown;
  icons?: Record<string, unknown>;
  action?: { default_icon?: unknown };
  browser_action?: { default_icon?: unknown };
}

function pickIconRelPath(manifest: RawManifest): string | null {
  const fromAction = manifest.action?.default_icon ?? manifest.browser_action?.default_icon;
  if (typeof fromAction === 'string') return fromAction;
  if (fromAction && typeof fromAction === 'object') {
    const rec = fromAction as Record<string, unknown>;
    const pick = rec['48'] ?? rec['32'] ?? rec['16'] ?? Object.values(rec)[0];
    if (typeof pick === 'string') return pick;
  }
  if (manifest.icons && typeof manifest.icons === 'object') {
    const pick = manifest.icons['48'] ?? manifest.icons['32'] ?? manifest.icons['128'] ?? Object.values(manifest.icons)[0];
    if (typeof pick === 'string') return pick;
  }
  return null;
}

function loadSafeIconDataUrl(extPath: string, relIconPath: string | null): string {
  if (!relIconPath) return '';
  const resolvedRoot = path.resolve(extPath);
  const resolvedIcon = path.resolve(resolvedRoot, relIconPath);
  if (!resolvedIcon.startsWith(resolvedRoot + path.sep)) return '';
  if (!fs.existsSync(resolvedIcon)) return '';
  try {
    const stat = fs.statSync(resolvedIcon);
    if (!stat.isFile() || stat.size > 256 * 1024) return '';
    const ext = path.extname(resolvedIcon).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.svg'
            ? 'image/svg+xml'
            : ext === '.webp'
              ? 'image/webp'
              : '';
    if (!mime) return '';
    return `data:${mime};base64,${fs.readFileSync(resolvedIcon).toString('base64')}`;
  } catch {
    return '';
  }
}

export function parseExtensionManifest(extPath: string): ParsedExtensionManifest {
  if (!extPath || !fs.existsSync(extPath) || !fs.statSync(extPath).isDirectory()) {
    throw new Error('Selected path is not an existing extension directory.');
  }
  const manifestPath = path.join(extPath, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('Missing manifest.json in selected extension directory.');
  }

  let raw: RawManifest;
  try {
    raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as RawManifest;
  } catch {
    throw new Error('Invalid JSON in manifest.json.');
  }

  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new Error('manifest.json must specify a valid extension "name".');
  }
  if (typeof raw.version !== 'string' || !raw.version.trim()) {
    throw new Error('manifest.json must specify a valid extension "version".');
  }

  const manifestVersion = typeof raw.manifest_version === 'number' ? raw.manifest_version : 3;
  const description = typeof raw.description === 'string' ? raw.description : '';
  const permLists = [raw.permissions, raw.host_permissions, raw.optional_permissions];
  const permissions: string[] = [];
  for (const list of permLists) {
    if (Array.isArray(list)) {
      for (const item of list) {
        if (typeof item === 'string' && !permissions.includes(item)) {
          permissions.push(item);
        }
      }
    }
  }

  const iconDataUrl = loadSafeIconDataUrl(extPath, pickIconRelPath(raw));

  return {
    name: raw.name.trim(),
    version: raw.version.trim(),
    description,
    manifestVersion,
    permissions,
    iconDataUrl
  };
}

export class ExtensionManager {
  constructor(private readonly database: MasoomDatabase) {}

  async restoreEnabledExtensions(ses: Session): Promise<void> {
    const list = this.listExtensions();
    for (const ext of list) {
      if (ext.enabled && fs.existsSync(ext.path)) {
        try {
          await ses.loadExtension(ext.path, { allowFileAccess: false });
        } catch {
          // Skip broken or incompatible extension
        }
      }
    }
  }

  async loadUnpacked(ses: Session, extPath: string): Promise<ExtensionInfo> {
    const parsed = parseExtensionManifest(extPath);
    const loaded = await ses.loadExtension(extPath, { allowFileAccess: false });
    const info: ExtensionInfo = {
      id: loaded.id,
      name: loaded.name || parsed.name,
      version: loaded.version || parsed.version,
      description: parsed.description,
      manifestVersion: parsed.manifestVersion,
      iconDataUrl: parsed.iconDataUrl,
      path: path.resolve(extPath),
      enabled: true,
      permissions: parsed.permissions
    };

    this.database.db
      .prepare(
        `INSERT INTO extensions (id, name, version, description, manifest_version, icon_data_url, path, enabled, permissions_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(path) DO UPDATE SET
           id = excluded.id,
           name = excluded.name,
           version = excluded.version,
           description = excluded.description,
           manifest_version = excluded.manifest_version,
           icon_data_url = excluded.icon_data_url,
           enabled = 1,
           permissions_json = excluded.permissions_json`
      )
      .run(
        info.id,
        info.name,
        info.version,
        info.description,
        info.manifestVersion,
        info.iconDataUrl,
        info.path,
        JSON.stringify(info.permissions)
      );

    return info;
  }

  async toggleExtension(ses: Session, id: string, enabled: boolean): Promise<ExtensionInfo[]> {
    const row = this.database.db
      .prepare('SELECT path FROM extensions WHERE id = ?')
      .get(id) as { path: string } | undefined;
    if (!row) return this.listExtensions();

    if (enabled) {
      if (fs.existsSync(row.path)) {
        await ses.loadExtension(row.path, { allowFileAccess: false });
      }
    } else {
      try {
        ses.removeExtension(id);
      } catch {
        // ignore if already unloaded
      }
    }

    this.database.db.prepare('UPDATE extensions SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id);
    return this.listExtensions();
  }

  async reloadExtension(ses: Session, id: string): Promise<ExtensionInfo[]> {
    const row = this.database.db
      .prepare('SELECT path, enabled FROM extensions WHERE id = ?')
      .get(id) as { path: string; enabled: number } | undefined;
    if (!row) return this.listExtensions();

    try {
      ses.removeExtension(id);
    } catch {
      // ignore if not loaded
    }

    const parsed = parseExtensionManifest(row.path);
    const loaded = await ses.loadExtension(row.path, { allowFileAccess: false });

    this.database.db
      .prepare(
        `UPDATE extensions
         SET id = ?, name = ?, version = ?, description = ?, manifest_version = ?, icon_data_url = ?, enabled = 1, permissions_json = ?
         WHERE path = ?`
      )
      .run(
        loaded.id,
        loaded.name || parsed.name,
        loaded.version || parsed.version,
        parsed.description,
        parsed.manifestVersion,
        parsed.iconDataUrl,
        JSON.stringify(parsed.permissions),
        row.path
      );

    return this.listExtensions();
  }

  removeExtension(ses: Session, id: string): ExtensionInfo[] {
    try {
      ses.removeExtension(id);
    } catch {
      // ignore if already unloaded
    }
    this.database.db.prepare('DELETE FROM extensions WHERE id = ?').run(id);
    return this.listExtensions();
  }

  listExtensions(): ExtensionInfo[] {
    const rows = this.database.db
      .prepare(
        'SELECT id, name, version, description, manifest_version, icon_data_url, path, enabled, permissions_json FROM extensions ORDER BY name ASC'
      )
      .all() as {
      id: string;
      name: string;
      version: string;
      description: string;
      manifest_version: number;
      icon_data_url: string;
      path: string;
      enabled: number;
      permissions_json: string;
    }[];

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      version: r.version,
      description: r.description || '',
      manifestVersion: r.manifest_version || 3,
      iconDataUrl: r.icon_data_url || '',
      path: r.path,
      enabled: r.enabled === 1,
      permissions: JSON.parse(r.permissions_json || '[]') as string[]
    }));
  }
}

export { ExtensionManager as ExtensionsManager };
