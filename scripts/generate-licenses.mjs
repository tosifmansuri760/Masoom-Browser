import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const pkgPath = path.join(rootDir, 'package.json');
const rootPkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

const deps = Object.keys(rootPkg.dependencies || {}).sort();
const rows = [];

for (const dep of deps) {
  const depPkgPath = path.join(rootDir, 'node_modules', dep, 'package.json');
  if (!fs.existsSync(depPkgPath)) {
    rows.push({ name: dep, version: 'unknown', license: 'UNKNOWN', homepage: '' });
    continue;
  }
  const depPkg = JSON.parse(fs.readFileSync(depPkgPath, 'utf8'));
  const license =
    typeof depPkg.license === 'string'
      ? depPkg.license
      : depPkg.license && typeof depPkg.license.type === 'string'
        ? depPkg.license.type
        : 'SEE PACKAGE';
  rows.push({
    name: dep,
    version: depPkg.version || '0.0.0',
    license,
    homepage: typeof depPkg.homepage === 'string' ? depPkg.homepage : ''
  });
}

const lines = [
  '# Third-Party Licenses & Attributions',
  '',
  'Masoom Browser is built with open-source software and ships without Google-branded Chrome trademarks or proprietary Google services.',
  '',
  '## Core Runtime & Privacy Components',
  '',
  '| Component | License | Attribution / Notes |',
  '| --- | --- | --- |',
  '| **Electron** | MIT | Copyright (c) Electron contributors |',
  '| **Chromium** | BSD-style | Copyright (c) The Chromium Authors |',
  '| **Tor Project (Tor Expert Bundle)** | BSD-3-Clause | Copyright (c) The Tor Project, Inc. (see `resources/tor/LICENSE-TOR.txt`) |',
  '| **EasyList & EasyPrivacy** | CC BY-SA 3.0 / GPLv3+ | The EasyList Authors (`https://easylist.to/`) |',
  '',
  '## Production npm Dependencies',
  '',
  '| Package | Version | License |',
  '| --- | --- | --- |',
  ...rows.map((r) => `| \`${r.name}\` | ${r.version} | ${r.license} |`),
  ''
];

const outPath = path.join(rootDir, 'THIRD_PARTY_LICENSES.md');
fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`Generated ${outPath} with ${rows.length} production dependencies.`);
