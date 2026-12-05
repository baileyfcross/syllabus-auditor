# Syllabus Auditor: single-source release version

**Only edit the root `VERSION` file** when preparing a new release. The initial
value in this patch is `1.1.0`.

For a new release, replace its single line, for example:

```text
1.2.0
```

Do NOT manually change the version in `package.json`, `package-lock.json`,
`app/main.py`, `app/version.py`, or any installer/EXE metadata file.

## What gets synchronized

| Destination | How it uses VERSION |
|---|---|
| `package.json` | npm package version (not Tailwind dependency versions) |
| `package-lock.json` | Top-level package and root package version only, if lockfile exists |
| `packaging/windows/version.iss` | Inno Setup `AppVersion`, setup executable version, setup filename |
| `packaging/windows/windows-version-info.txt` | PyInstaller Windows EXE FileVersion and ProductVersion resources |
| `app/version.py` | Bundled Python `APP_VERSION` constant |
| `app/main.py` | Imports `APP_VERSION` and uses it for FastAPI, `/health`, and `/api/bootstrap` |
| `packaging/macos/build-macos.sh` | Reads VERSION for the DMG filename; --version must match |

A source file is converted from hard-coded backend version values only once by
the first synchronization; later releases change only the generated `app/version.py`.
Existing application logic is not replaced. Desktop users do not need Node.js.

## Installation

Extract this patch into the **Syllabus Auditor project root**, merging folders.
Back up locally customized files before replacing matching files.

First time (or any time before committing a release), from PowerShell in VS Code:

```powershell
node tools/sync-version.mjs sync
node tools/sync-version.mjs check
```

Or using npm scripts:

```powershell
npm run sync:version
npm run check:version
```

The sync command is also automatically called by the supported release builders
**before `npm ci`**. `npm run build` calls the sync command via npm lifecycle hooks.

## Build the Windows portable EXE

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14 -SkipInstaller
```

EXE: `dist\SyllabusAuditor\SyllabusAuditor.exe`.

## Build the Windows installer

```powershell
.\Build Windows Installer.bat
```

Or:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14
```

Installer: `dist\installer\SyllabusAuditor_Setup_1.1.0.exe` for VERSION=1.1.0.
The Windows build stops if the final EXE's binary version does not match VERSION.

**Verify** in PowerShell:

```powershell
(Get-Item .\dist\SyllabusAuditor\SyllabusAuditor.exe).VersionInfo |
    Select-Object FileVersion, ProductVersion
```

Windows may display `1.1.0.0` for the four-part binary file version. This is the
same release as the three-part `VERSION=1.1.0`.

## Build macOS

```bash
./packaging/macos/build-macos.sh --python python3.12
```

The generated DMG is named for the root VERSION, such as
`dist/releases/SyllabusAuditor-1.1.0-macOS-arm64.dmg`.

Existing commands that pass `--version 1.1.0` still work if they match the root
VERSION. A different value is rejected to prevent releasing conflicting builds.

**Note:** The macOS DMG filename is synchronized. This patch does not rewrite
PyInstaller's macOS `.app` Info.plist or Apple code-signing/notarization metadata.

## For future releases

1. Edit only `VERSION`.
2. Run `node tools/sync-version.mjs sync` and review generated file changes.
3. Commit `VERSION`, the generated files, and other release changes together.
4. Use your normal build script; it automatically re-synchronizes before packaging.
5. Confirm the EXE/installer output and tag the GitHub release consistently.

## Technical constraints

Only `MAJOR.MINOR.PATCH` numeric versions are accepted; each component must be
0–65535 for the Windows binary version resource. No release number is derived
from Git tags or npm package dependencies. The script requires Node.js on the
**build computer**, already needed for Tailwind CSS. It has no npm package
imports or network requests.
