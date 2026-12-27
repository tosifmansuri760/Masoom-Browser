import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const TOR_VERSION = '14.0.4';
const PLATFORM_MAP: Record<string, { url: string; folder: string; bin: string }> = {
  win: {
    url: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-windows-x86_64-${TOR_VERSION}.tar.gz`,
    folder: 'win',
    bin: 'tor.exe'
  },
  linux: {
    url: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-linux-x86_64-${TOR_VERSION}.tar.gz`,
    folder: 'linux',
    bin: 'tor'
  },
  mac: {
    url: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-macos-x86_64-${TOR_VERSION}.tar.gz`,
    folder: 'mac',
    bin: 'tor'
  }
};

async function main(): Promise<void> {
  const defaultTarget =
    process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
  const target = process.argv[2] || defaultTarget;
  const spec = PLATFORM_MAP[target];
  if (!spec) {
    console.error(`Unsupported target "${target}". Use win, mac, or linux.`);
    process.exit(1);
  }

  const outDir = path.resolve('resources', 'tor', spec.folder);
  fs.mkdirSync(outDir, { recursive: true });
  const archivePath = path.join(outDir, 'tor-expert-bundle.tar.gz');

  console.log(`Downloading Tor Expert Bundle (${TOR_VERSION}) for ${spec.folder}...`);
  const res = await fetch(spec.url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${spec.url}`);
  }
  fs.writeFileSync(archivePath, Buffer.from(await res.arrayBuffer()));
  execSync(`tar -xzf "${archivePath}" -C "${outDir}"`, { stdio: 'inherit' });
  fs.unlinkSync(archivePath);

  const nestedBin = path.join(outDir, 'tor', spec.bin);
  const flatBin = path.join(outDir, spec.bin);
  if (fs.existsSync(nestedBin) && !fs.existsSync(flatBin)) {
    fs.copyFileSync(nestedBin, flatBin);
    if (spec.folder !== 'win') fs.chmodSync(flatBin, 0o755);
  }

  console.log(`Tor Expert Bundle ready at ${outDir}`);
}

void main();
