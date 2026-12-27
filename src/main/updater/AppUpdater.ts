import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { app, shell } from 'electron';
import type { AppReleaseConfig, TargetPlatform, UpdateStatus } from '../../shared/types';

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i++) {
    const x = cleanA[i] ?? 0;
    const y = cleanB[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export function getTargetPlatform(nodePlatform: string = process.platform): TargetPlatform {
  if (nodePlatform === 'win32') return 'windows';
  if (nodePlatform === 'darwin') return 'macos';
  return 'linux';
}

export function evaluateRelease(
  currentVersion: string,
  nodePlatform: string,
  release: AppReleaseConfig | null
): { available: boolean; mandatory: boolean } {
  if (!release || !release.rolloutEnabled) {
    return { available: false, mandatory: false };
  }
  if (!release.downloadUrl.startsWith('https://')) {
    return { available: false, mandatory: false };
  }
  const tp = getTargetPlatform(nodePlatform);
  if (release.targetPlatforms.length > 0 && !release.targetPlatforms.includes(tp)) {
    return { available: false, mandatory: false };
  }
  if (compareSemver(currentVersion, release.latestVersion) >= 0) {
    return { available: false, mandatory: false };
  }
  const mandatory = Boolean(
    release.minRequiredVersion && compareSemver(currentVersion, release.minRequiredVersion) < 0
  );
  return { available: true, mandatory };
}

export async function verifyFileSha256(filePath: string, expectedSha256: string): Promise<boolean> {
  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return hash.digest('hex').toLowerCase() === expectedSha256.trim().toLowerCase();
}

function downloadHttpsWithRedirects(
  urlStr: string,
  destPath: string,
  onProgress: (received: number, total: number, speedBps: number) => void,
  redirectsLeft = 5
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!urlStr.startsWith('https://')) {
      reject(new Error('Only HTTPS download URLs are permitted.'));
      return;
    }

    const req = https.get(
      urlStr,
      { headers: { 'User-Agent': 'Masoom-Browser-Updater' } },
      (res) => {
        const code = res.statusCode ?? 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many HTTPS redirects while downloading update.'));
            return;
          }
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          downloadHttpsWithRedirects(nextUrl, destPath, onProgress, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (code !== 200) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${code}`));
          return;
        }

        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        const startTs = Date.now();
        const file = fs.createWriteStream(destPath);

        res.on('data', (chunk: Buffer) => {
          received += chunk.length;
          const elapsedSec = Math.max(0.2, (Date.now() - startTs) / 1000);
          onProgress(received, total, Math.round(received / elapsedSec));
        });

        res.pipe(file);
        file.on('finish', () => {
          file.close((err) => {
            if (err) reject(err);
            else resolve();
          });
        });
        file.on('error', (err) => {
          fs.rmSync(destPath, { force: true });
          reject(err);
        });
      }
    );

    req.on('error', (err) => {
      fs.rmSync(destPath, { force: true });
      reject(err);
    });
  });
}

export class AppUpdater extends EventEmitter {
  private status: UpdateStatus = {
    state: 'idle',
    release: null,
    mandatory: false,
    progressPercent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    speedBytesPerSec: 0
  };

  constructor(private readonly currentVersion: string) {
    super();
  }

  getStatus(): UpdateStatus {
    return structuredClone(this.status);
  }

  private setStatus(patch: Partial<UpdateStatus>): void {
    this.status = { ...this.status, ...patch };
    this.emit('status-updated', this.getStatus());
  }

  checkRelease(release: AppReleaseConfig | null): void {
    const evalRes = evaluateRelease(this.currentVersion, process.platform, release);
    if (!evalRes.available || !release) {
      if (this.status.state !== 'idle') {
        this.setStatus({
          state: 'idle',
          release: null,
          mandatory: false,
          progressPercent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          speedBytesPerSec: 0,
          installerPath: undefined,
          errorMessage: undefined
        });
      }
      return;
    }

    if (
      this.status.state === 'downloading' ||
      this.status.state === 'verifying' ||
      (this.status.state === 'ready' && this.status.release?.latestVersion === release.latestVersion)
    ) {
      this.setStatus({ mandatory: evalRes.mandatory, release });
      return;
    }

    this.setStatus({
      state: 'available',
      release,
      mandatory: evalRes.mandatory,
      errorMessage: undefined
    });
  }

  async startDownload(): Promise<UpdateStatus> {
    const release = this.status.release;
    if (!release || !release.downloadUrl.startsWith('https://')) {
      this.setStatus({ state: 'error', errorMessage: 'Invalid or non-HTTPS release URL.' });
      return this.getStatus();
    }

    const fileName = path.basename(new URL(release.downloadUrl).pathname) || `Masoom-Setup-${release.latestVersion}.exe`;
    const destPath = path.join(app.getPath('temp'), fileName);

    this.setStatus({
      state: 'downloading',
      progressPercent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      errorMessage: undefined
    });

    try {
      await downloadHttpsWithRedirects(release.downloadUrl, destPath, (received, total, speedBps) => {
        const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
        this.setStatus({
          state: 'downloading',
          downloadedBytes: received,
          totalBytes: total,
          speedBytesPerSec: speedBps,
          progressPercent: pct
        });
      });

      if (release.sha256) {
        this.setStatus({ state: 'verifying', progressPercent: 100 });
        const valid = await verifyFileSha256(destPath, release.sha256);
        if (!valid) {
          fs.rmSync(destPath, { force: true });
          this.setStatus({
            state: 'error',
            errorMessage: 'SHA-256 verification failed. Installer was deleted for your safety.'
          });
          return this.getStatus();
        }
      }

      this.setStatus({
        state: 'ready',
        progressPercent: 100,
        installerPath: destPath
      });
      return this.getStatus();
    } catch (err) {
      this.setStatus({
        state: 'error',
        errorMessage: err instanceof Error ? err.message : 'Download failed.'
      });
      return this.getStatus();
    }
  }

  async restartAndInstall(): Promise<boolean> {
    if (this.status.state !== 'ready' || !this.status.installerPath) return false;
    if (!fs.existsSync(this.status.installerPath)) {
      this.setStatus({ state: 'error', errorMessage: 'Downloaded installer file is missing.' });
      return false;
    }
    const err = await shell.openPath(this.status.installerPath);
    if (err) {
      this.setStatus({ state: 'error', errorMessage: err });
      return false;
    }
    setTimeout(() => app.quit(), 400);
    return true;
  }

  dismiss(): void {
    if (this.status.mandatory || !this.status.release) return;
    this.setStatus({ dismissedVersion: this.status.release.latestVersion });
  }
}
