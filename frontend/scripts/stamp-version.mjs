import fs from 'node:fs';
import path from 'node:path';

const frontendDir = process.cwd();
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const buildId = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;

const versionJsonPath = path.join(frontendDir, 'public', 'version.json');
const appVersionTsPath = path.join(frontendDir, 'src', 'utils', 'appVersion.ts');

const payload = {
  buildId,
  version: '1.0.6',
  message: 'A new GoReflexa experience is ready!',
  releasedAt: now.toISOString(),
};

fs.writeFileSync(versionJsonPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
fs.writeFileSync(
  appVersionTsPath,
  `// Auto-stamped during frontend prebuild (matches public/version.json on each deployment)\nexport const CLIENT_BUILD_ID: string = '${buildId}';\nexport const CLIENT_APP_VERSION: string = '1.0.6';\n`,
  'utf8'
);

console.log(`[prebuild] Stamped CLIENT_BUILD_ID=${buildId}`);
