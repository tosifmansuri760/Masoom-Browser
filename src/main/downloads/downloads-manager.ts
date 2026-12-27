import path from 'node:path';
import { app, shell, type DownloadItem as ElectronDownloadItem, type Session, type WebContents } from 'electron';
import type { DownloadItem, WindowMode } from '../../shared/types';
import type { MasoomDatabase } from '../database/db';

export class DownloadsManager {
  private activeItems = new Map<string, ElectronDownloadItem>();
  private privateDownloads: DownloadItem[] = [];

  constructor(
    private readonly database: MasoomDatabase,
    private readonly onUpdated: () => void
  ) {}

  attachToSession(ses: Session, mode: WindowMode, windowId: number): void {
    const isPrivate = mode !== 'normal';

    ses.on('will-download', (_event, item: ElectronDownloadItem, _wc: WebContents) => {
      const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const fileName = item.getFilename();
      const dlSettings = this.database.getSettings().downloads;
      const baseDir = dlSettings.defaultPath || app.getPath('downloads');
      const savePath = path.join(baseDir, fileName);

      if (!dlSettings.askWhereToSave) {
        item.setSavePath(savePath);
      }

      const record: DownloadItem = {
        id,
        fileName,
        url: item.getURL(),
        savePath: item.getSavePath() || savePath,
        totalBytes: item.getTotalBytes(),
        receivedBytes: 0,
        speedBytesPerSec: 0,
        state: 'progressing',
        isPrivate,
        windowId,
        startedAt: Date.now()
      };

      let lastBytes = 0;
      let lastTime = Date.now();

      this.activeItems.set(id, item);
      if (isPrivate) {
        this.privateDownloads.unshift(record);
      } else {
        this.upsertRecord(record);
      }
      this.onUpdated();

      item.on('updated', (_e, state) => {
        const now = Date.now();
        const curBytes = item.getReceivedBytes();
        const dtSec = Math.max(0.1, (now - lastTime) / 1000);
        record.speedBytesPerSec = Math.max(0, Math.round((curBytes - lastBytes) / dtSec));
        lastBytes = curBytes;
        lastTime = now;

        record.receivedBytes = curBytes;
        record.totalBytes = item.getTotalBytes();
        record.savePath = item.getSavePath() || record.savePath;
        record.state = item.isPaused() ? 'paused' : state === 'interrupted' ? 'interrupted' : 'progressing';
        if (!isPrivate) this.upsertRecord(record);
        this.onUpdated();
      });

      item.once('done', (_e, state) => {
        record.receivedBytes = item.getReceivedBytes();
        record.totalBytes = item.getTotalBytes();
        record.speedBytesPerSec = 0;
        record.savePath = item.getSavePath() || record.savePath;
        record.state = state;
        this.activeItems.delete(id);
        if (!isPrivate) this.upsertRecord(record);
        this.onUpdated();
      });
    });
  }

  upsertRecord(d: DownloadItem): void {
    this.database.db
      .prepare(
        `INSERT INTO downloads (id, file_name, url, save_path, total_bytes, received_bytes, speed_bytes_per_sec, state, started_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           save_path = excluded.save_path,
           total_bytes = excluded.total_bytes,
           received_bytes = excluded.received_bytes,
           speed_bytes_per_sec = excluded.speed_bytes_per_sec,
           state = excluded.state`
      )
      .run(
        d.id,
        d.fileName,
        d.url,
        d.savePath,
        d.totalBytes,
        d.receivedBytes,
        d.speedBytesPerSec,
        d.state,
        d.startedAt
      );
  }

  transitionState(id: string, nextState: DownloadItem['state']): DownloadItem | null {
    const row = this.database.db
      .prepare(
        'SELECT id, file_name as fileName, url, save_path as savePath, total_bytes as totalBytes, received_bytes as receivedBytes, speed_bytes_per_sec as speedBytesPerSec, state, started_at as startedAt FROM downloads WHERE id = ?'
      )
      .get(id) as Omit<DownloadItem, 'isPrivate' | 'windowId'> | undefined;
    if (!row) return null;
    this.database.db.prepare('UPDATE downloads SET state = ?, speed_bytes_per_sec = 0 WHERE id = ?').run(nextState, id);
    return { ...row, state: nextState, speedBytesPerSec: 0, isPrivate: false, windowId: 0 };
  }

  getDownloads(windowId?: number, includePrivate = false): DownloadItem[] {
    const dbRows = this.database.db
      .prepare(
        'SELECT id, file_name as fileName, url, save_path as savePath, total_bytes as totalBytes, received_bytes as receivedBytes, speed_bytes_per_sec as speedBytesPerSec, state, 0 as isPrivate, 0 as windowId, started_at as startedAt FROM downloads ORDER BY started_at DESC LIMIT 100'
      )
      .all() as DownloadItem[];

    const normalizedDb = dbRows.map((r) => ({ ...r, isPrivate: false }));
    if (!includePrivate) return normalizedDb;

    const priv = this.privateDownloads.filter((d) => windowId === undefined || d.windowId === windowId);
    return [...priv, ...normalizedDb];
  }

  performAction(
    id: string,
    action: 'pause' | 'resume' | 'cancel' | 'retry' | 'open' | 'show',
    retryUrl?: (url: string) => void
  ): void {
    const active = this.activeItems.get(id);
    if (action === 'pause' && active) {
      active.pause();
      return;
    }
    if (action === 'resume' && active && active.canResume()) {
      active.resume();
      return;
    }
    if (action === 'cancel' && active) {
      active.cancel();
      return;
    }

    const all = this.getDownloads(undefined, true);
    const target = all.find((d) => d.id === id);
    if (!target) return;

    if (action === 'open') {
      void shell.openPath(target.savePath);
    } else if (action === 'show') {
      shell.showItemInFolder(target.savePath);
    } else if (action === 'retry' && retryUrl) {
      retryUrl(target.url);
    }
  }

  purgePrivateWindow(windowId: number): void {
    this.privateDownloads = this.privateDownloads.filter((d) => d.windowId !== windowId);
    this.onUpdated();
  }

  clearHistory(): void {
    this.database.db.prepare('DELETE FROM downloads').run();
    this.onUpdated();
  }
}
