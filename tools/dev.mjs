#!/usr/bin/env node
/**
 * Windows desktop source development for Syllabus Auditor.
 *
 * Run: npm run dev
 * Options: npm run dev -- --setup       (recheck/reinstall dependencies)
 *          npm run dev -- --no-watch    (disable Tailwind watch mode)
 *
 * The native desktop window and backend are started by the existing
 * tools/desktop_dev.py launcher, so both entry points use the same settings.
 * Nothing downloads the optional local AI model or builds an installer.
 */

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VENV_PYTHON = join(ROOT, '.venv', 'Scripts', 'python.exe');
const VENV_STAMP = join(ROOT, '.venv', '.syllabus-dev-deps.sha256');
const NODE_STAMP = join(ROOT, 'node_modules', '.syllabus-dev-deps.sha256');
const PYWEBVIEW = 'pywebview>=6,<8';
const options = new Set(process.argv.slice(2));

function usage() {
  console.log(`Syllabus Auditor desktop development\n\n` +
    `  npm run dev                     Setup, compile CSS, watch and open desktop\n` +
    `  npm run dev -- --setup          Force dependency installation\n` +
    `  npm run dev -- --no-watch       Setup, compile CSS and open without watcher\n` +
    `  npm run dev -- --help           Display this help`);
}

function fail(message) {
  console.error(`\n[dev] ${message}`);
  process.exitCode = 1;
}

function run(command, args, label, options = {}) {
  console.log(`\n[dev] ${label}`);
  const child = spawnSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    windowsHide: false,
    ...options,
  });
  if (child.error) {
    throw new Error(`${label}: ${child.error.message}`);
  }
  if (child.status !== 0) {
    throw new Error(`${label} failed (exit code ${child.status ?? 'unknown'}).`);
  }
}

function hash(...paths) {
  const digest = createHash('sha256');
  for (const path of paths) {
    digest.update(path);
    digest.update(readFileSync(join(ROOT, path)));
  }
  return digest.digest('hex');
}

function storedStamp(path) {
  try { return readFileSync(path, 'utf8').trim(); }
  catch { return ''; }
}

function writeStamp(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content + '\n', 'utf8');
}

function npmCommand(args, label) {
  // npm sets npm_execpath when running a script. Calling npm-cli.js with Node
  // avoids Windows' special .cmd spawning behavior and shell quoting issues.
  const cli = process.env.npm_execpath;
  if (!cli || !existsSync(cli)) {
    throw new Error('Run this command with npm run dev, using Node.js 20 or newer.');
  }
  run(process.execPath, [cli, ...args], label);
}

function ensureNodeDependencies(force) {
  const packageLock = existsSync(join(ROOT, 'package-lock.json'));
  const signature = hash('package.json', ...(packageLock ? ['package-lock.json'] : []));
  const tailwind = join(ROOT, 'node_modules', '.bin', 'tailwindcss.cmd');
  if (!force && existsSync(tailwind) && storedStamp(NODE_STAMP) === signature) {
    console.log('[dev] npm dependencies already prepared.');
    return;
  }
  const action = packageLock ? 'ci' : 'install';
  npmCommand([action, '--no-audit', '--no-fund'], `Installing npm dependencies (npm ${action})...`);
  if (!existsSync(tailwind)) {
    throw new Error('Tailwind CLI was not installed. Check your npm dependency installation.');
  }
  writeStamp(NODE_STAMP, signature);
}

function pythonCandidate() {
  const candidates = [
    ['py', ['-3']],
    ['python', []],
    ['python3', []],
  ];
  for (const [executable, args] of candidates) {
    const test = spawnSync(executable, [...args, '-c',
      'import sys; assert sys.version_info >= (3, 11), "Python 3.11+ required"'],
      { cwd: ROOT, stdio: 'ignore' });
    if (!test.error && test.status === 0) return [executable, args];
  }
  throw new Error('Python 3.11 or newer was not found. Install Python, then reopen VS Code.');
}

function ensurePythonEnvironment() {
  if (existsSync(VENV_PYTHON)) return;
  const [exe, args] = pythonCandidate();
  run(exe, [...args, '-m', 'venv', '.venv'], 'Creating Python virtual environment (.venv)...');
  if (!existsSync(VENV_PYTHON)) {
    throw new Error('Python environment was not created at .venv\\Scripts\\python.exe.');
  }
}

function pythonImportsWork() {
  const probe = spawnSync(VENV_PYTHON, ['-c',
    'import fastapi, uvicorn, multipart, docx, fitz, pytesseract, PIL, rapidfuzz, httpx, bs4, reportlab, playwright, webview'],
    { cwd: ROOT, stdio: 'ignore' });
  return !probe.error && probe.status === 0;
}

function ensurePythonDependencies(force) {
  const signature = hash('requirements.txt') + ':' + PYWEBVIEW;
  if (!force && storedStamp(VENV_STAMP) === signature && pythonImportsWork()) {
    console.log('[dev] Python dependencies already prepared.');
    return;
  }
  run(VENV_PYTHON, ['-m', 'pip', 'install', '--disable-pip-version-check', '-r',
    'requirements.txt', PYWEBVIEW], 'Installing backend and desktop Python dependencies...');
  if (!pythonImportsWork()) {
    throw new Error('Some Python modules still cannot be imported. Check the output above.');
  }
  writeStamp(VENV_STAMP, signature);
}

async function launchDesktop(watch) {
  const entry = join(ROOT, 'tools', 'desktop_dev.py');
  if (!existsSync(entry)) throw new Error('Missing tools/desktop_dev.py. Copy the patch into the project root.');
  if (!existsSync(join(ROOT, 'packaging', 'windows', 'desktop_launcher.py'))) {
    throw new Error('Missing packaging/windows/desktop_launcher.py.');
  }
  console.log(`\n[dev] Compiling Tailwind CSS and opening the native desktop window${watch ? ' (CSS watch enabled)' : ''}...`);
  console.log('[dev] Close the desktop window to stop the development session.');
  const child = spawn(VENV_PYTHON, [entry, ...(watch ? ['--watch'] : [])], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, SA_DATA_DIR: join(ROOT, 'data') },
  });
  const code = await new Promise((resolvePromise, reject) => {
    child.once('error', reject);
    child.once('exit', (exitCode, signal) => {
      resolvePromise(exitCode ?? (signal ? 130 : 1));
    });
  });
  process.exitCode = code;
}

async function main() {
  if (options.has('--help') || options.has('-h')) {
    usage();
    return;
  }
  for (const option of options) {
    if (!['--setup', '--no-watch'].includes(option)) {
      throw new Error(`Unknown option ${option}. Run npm run dev -- --help.`);
    }
  }
  if (process.platform !== 'win32') {
    throw new Error('This dev command launches the Windows native desktop. Use the OS-specific source launcher on other platforms.');
  }
  if (Number(process.versions.node.split('.')[0]) < 20) {
    throw new Error('Node.js 20 or newer is required.');
  }
  for (const filename of ['requirements.txt', 'styles/tailwind.css', 'package.json']) {
    if (!existsSync(join(ROOT, filename))) {
      throw new Error(`Missing ${filename}. Extract this patch into the Syllabus Auditor project root.`);
    }
  }
  const force = options.has('--setup');
  ensureNodeDependencies(force);
  ensurePythonEnvironment();
  ensurePythonDependencies(force);
  await launchDesktop(!options.has('--no-watch'));
}

main().catch(error => fail(error.message || String(error)));
