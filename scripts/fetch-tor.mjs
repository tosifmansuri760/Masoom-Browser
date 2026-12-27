#!/usr/bin/env node
/**
 * Fetches official Tor Expert Bundle archives from archive.torproject.org
 * into resources/tor/<platform>/ for bundling with Masoom Browser.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const TOR_VERSION = '14.0.4';
const PLATFORM_MAP = {
  win32: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-windows-x86_64-${TOR_VERSION}.tar.gz`,
  linux: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-linux-x86_64-${TOR_VERSION}.tar.gz`,
  darwin: `https://archive.torproject.org/tor-package-archive/torbrowser/${TOR_VERSION}/tor-expert-bundle-macos-x86_64-${TOR_VERSION}.tar.gz`
};

const targetPlatform = process.argv[2] || process.platform;
const url = PLATFORM_MAP[targetPlatform];
if (!url) {
  console.error(`Unsupported platform: ${targetPlatform}. Use win32, linux, or darwin.`);
  process.exit(1);
}

const outDir = path.resolve('resources', 'tor', targetPlatform);
fs.mkdirSync(outDir, { recursive: true });
const archivePath = path.join(outDir, 'tor-expert-bundle.tar.gz');

console.log(`Downloading Tor Expert Bundle (${TOR_VERSION}) for ${targetPlatform}...`);
const res = await fetch(url);
if (!res.ok) {
  throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
}
const buf = Buffer.from(await res.arrayBuffer());
fs.writeFileSync(archivePath, buf);

execSync(`tar -xzf "${archivePath}" -C "${outDir}"`, { stdio: 'inherit' });
fs.unlinkSync(archivePath);

// Flatten tor binary to resources/tor/<platform>/tor(.exe) if extracted under tor/
const nestedBin = path.join(outDir, 'tor', targetPlatform === 'win32' ? 'tor.exe' : 'tor');
const flatBin = path.join(outDir, targetPlatform === 'win32' ? 'tor.exe' : 'tor');
if (fs.existsSync(nestedBin) && !fs.existsSync(flatBin)) {
  fs.copyFileSync(nestedBin, flatBin);
  if (targetPlatform !== 'win32') fs.chmodSync(flatBin, 0o755);
}

console.log(`Tor Expert Bundle ready at ${outDir}`);
