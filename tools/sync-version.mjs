#!/usr/bin/env node
/**
 * Syllabus Auditor single-source version generator.
 * Edit only /VERSION. Everything else is derived and can be regenerated.
 * No third-party npm dependencies; Node is already required to build Tailwind.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = (path) => resolve(ROOT, path);
const mode = process.argv[2] || 'sync';
if (!['sync', 'check', 'show'].includes(mode)) {
  console.error('Usage: node tools/sync-version.mjs [sync|check|show]');
  process.exit(2);
}
const version = readFileSync(FILE('VERSION'), 'utf8').trim();
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) {
  throw new Error(`Invalid VERSION ${JSON.stringify(version)}. Use X.Y.Z (for example, 1.1.0).`);
}
const parts = version.split('.').map(Number);
if (parts.some(n => n > 65535)) throw new Error('Windows version components must be <= 65535.');
const [major, minor, patch] = parts;
if (mode === 'show') { console.log(version); process.exit(0); }

const updates = new Map();
function prepare(file, contents) {
  updates.set(file, contents.endsWith('\n') ? contents : contents + '\n');
}
function setJsonVersion(file, isLock = false) {
  const full = FILE(file);
  if (!existsSync(full)) { if (isLock) return; throw new Error(`Missing required ${file}`); }
  const data = JSON.parse(readFileSync(full, 'utf8'));
  if (typeof data !== 'object' || !data || Array.isArray(data)) throw new Error(`Invalid JSON object: ${file}`);
  data.version = version;
  if (isLock) {
    if (!data.packages?.['']) throw new Error('Unexpected package-lock.json structure (missing packages[""]).');
    data.packages[''].version = version;
  }
  prepare(file, JSON.stringify(data, null, 2));
}
setJsonVersion('package.json');
setJsonVersion('package-lock.json', true);

// Inno Setup preprocessor include. Never edit the installer version itself.
prepare('packaging/windows/version.iss', `; Generated from /VERSION by tools/sync-version.mjs. DO NOT EDIT.\n#define AppVersion "${version}"`);

// PyInstaller --version-file; populates Windows Explorer > Properties > Details.
const ver = `(${major}, ${minor}, ${patch}, 0)`;
const resource = `# Generated from /VERSION by tools/sync-version.mjs. DO NOT EDIT.\n` +
`VSVersionInfo(\n` +
`  ffi=FixedFileInfo(\n` +
`    filevers=${ver}, prodvers=${ver}, mask=0x3f, flags=0x0,\n` +
`    OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)\n` +
`  ),\n` +
`  kids=[\n` +
`    StringFileInfo([StringTable('040904B0', [\n` +
`      StringStruct('CompanyName', 'Bailey Cross'),\n` +
`      StringStruct('FileDescription', 'Syllabus Auditor'),\n` +
`      StringStruct('FileVersion', '${version}'),\n` +
`      StringStruct('InternalName', 'SyllabusAuditor'),\n` +
`      StringStruct('OriginalFilename', 'SyllabusAuditor.exe'),\n` +
`      StringStruct('ProductName', 'Syllabus Auditor'),\n` +
`      StringStruct('ProductVersion', '${version}'),\n` +
`      StringStruct('LegalCopyright', 'Copyright (c) 2026 Bailey Cross'),\n` +
`    ])]),\n` +
`    VarFileInfo([VarStruct('Translation', [1033, 1200])])\n` +
`  ]\n` +
`)`;
prepare('packaging/windows/windows-version-info.txt', resource);


// Backend reports the same version without needing Node/npm at runtime.
prepare('app/version.py', `# Generated from /VERSION. DO NOT EDIT.\nAPP_VERSION = '${version}'`);
// Convert just the old hardcoded version references once. Do not ship or
// replace the user's full app/main.py (it may contain newer work).
const backendFile = FILE('app/main.py');
if (existsSync(backendFile)) {
  let main = readFileSync(backendFile, 'utf8');
  if (!main.includes('from .version import APP_VERSION')) {
    const marker = 'from . import desktop_auth';
    if (!main.includes(marker)) throw new Error('Cannot safely insert version import into app/main.py.');
    main = main.replace(marker, 'from .version import APP_VERSION\n' + marker);
  }
  const appVersion = /app=FastAPI\(title='Syllabus Auditor',version=(?:'[^']+'|"[^"]+"|APP_VERSION)/;
  if (!appVersion.test(main)) throw new Error('Unexpected FastAPI version declaration in app/main.py; nothing was replaced.');
  main = main.replace(appVersion, "app=FastAPI(title='Syllabus Auditor',version=APP_VERSION");
  main = main.replace(/(['"]version['"]\s*:\s*)['"]\d+\.\d+\.\d+['"]/g, '$1APP_VERSION');
  prepare('app/main.py', main);
}

let changed = 0;
for (const [file, content] of updates) {
  const path = FILE(file);
  const old = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (old === content) continue;
  if (mode === 'check') {
    console.error(`Out of sync: ${file}`);
    changed++;
  } else {
    writeFileSync(path, content, 'utf8');
    console.log(`Synchronized: ${file}`);
    changed++;
  }
}
if (mode === 'check' && changed) {
  console.error(`Run: node tools/sync-version.mjs sync (VERSION=${version})`);
  process.exit(1);
}
console.log(`${mode === 'check' ? 'Verified' : 'Version'} ${version}${changed === 0 ? ' (already synchronized)' : ''}`);
