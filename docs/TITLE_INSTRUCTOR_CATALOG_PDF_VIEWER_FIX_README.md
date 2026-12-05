# Syllabus Auditor: Course-title evidence, instructor labels, catalog description, and in-app PDF preview

This incremental source patch builds on `Syllabus_Auditor_Heading_Evidence_CIS_Catalog_Lookup_Fix.zip` (and the preceding workflow patches). It includes **only the changed source files and tests**. It does **not** include or overwrite your app data, SQLite database, model weights, stored syllabi, build settings, or installer.

## Changes

1. **Title after course identifier:** Recognizes an early header such as `CIS 130, Fundamentals of the Internet` and records `Fundamentals of the Internet` at its actual location as syllabus title evidence. Commas and common separators are removed after the code. If the catalog expects `Foundations of the Internet`, the title stays **review**, not passed, because the wording differs. Prefix and number checks remain independent. Unverified catalog titles also continue to require review.
2. **Instructor placeholders:** A master-template heading like `**INSTRUCTOR: [ ]` is recognized when the syllabus contains `Instructor: Harrison Russell`. The finding points to the actual line and includes the full printed field. The matcher requires the label before a colon and does not accept an incidental paragraph mentioning an instructor.
3. **One catalog-description finding:** When a stored catalog course has a description, the authoritative description check replaces a redundant master-template heading check for `CATALOG DESCRIPTION (INCLUDING PREREQUISITES)` or `Course Description`. When no catalog description is stored, the template heading check remains active.
4. **Original PDF inside the app:** The `View original PDF` button opens a large, themed dialog containing PDF pages rendered by the existing PyMuPDF dependency through **authenticated local API endpoints**. Navigate pages and zoom without a browser window, PDF plugin, iframe permission change, or sending documents to a third-party service. Original PDF download remains available as an optional explicit action within the dialog. Non-PDF original downloads remain unchanged.
5. **Security:** Original PDF metadata and page images both require the existing authenticated session; the backend rejects document paths outside Syllabus Auditor's private upload directory, out-of-range pages, and excessive raster sizes.

## Apply the patch

1. Exit Syllabus Auditor completely.
2. Back up the project and application data before source changes.
3. Extract the ZIP into your `syllabus-auditor` **source project root** (the directory containing `app/`), merging the `app/` and `tests/` subdirectories and replacing matching files.
4. Rebuild the desktop application on your Windows/macOS development machine. Launch the **newly built** executable, not the older copy from GitHub releases.
5. Open an affected audit and click **Rerun checks** or **Rerun all checks**. Stored prior findings remain unchanged as revision-history snapshots.

### Windows (VS Code PowerShell)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14 -SkipInstaller
```

For a Windows installer, omit `-SkipInstaller`; Python 3.12 can be selected if your Python 3.14 AI runtime wheel is unavailable. The resulting portable app appears in `dist\SyllabusAuditor\`.

### macOS

```bash
./packaging/macos/build-macos.sh --python python3.12 --version 1.1.0 --no-dmg
open dist/macos/arm64/SyllabusAuditor.app
```

## Regression tests

```bash
python -m pytest -q
node --check app/static/app.js
```

The new tests cover the exact CIS-130/title mismatch, exact title match, filled-in Instructor labels, duplicate catalog description elimination, preservation of template-only checks when no catalog course exists, protected original-PDF rendering and out-of-range/path checks. The existing JavaScript UI tests were also run.

## Notes

- The PDF viewer renders one page at a time, so it works without relying on Windows Edge or macOS Cocoa browser PDF viewers. Rasterized pages preserve visual layout but do not expose selectable PDF text. The existing extracted-text panel provides searchable/copyable document text.
- Original DOCX documents still use the existing download action; this patch specifically replaces the external-browser behavior of **Open original PDF**.
- The DOCX template heading match treats `Instructor:` as a structural heading; auditing whether a nonempty instructor name is required is a separate validation rule.
- No code was pushed to GitHub; install the patch locally before making your next release.
