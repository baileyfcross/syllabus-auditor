# Syllabus Auditor: Table, catalog import, and audit review update

**Drag-and-drop source patch for the existing Syllabus Auditor project.**

## Installation

1. Close Syllabus Auditor. Back up the existing source files you have customized and your application data folder.
2. Extract the ZIP into the **project root**, the folder containing `app/`, `packaging/` and `tests/`. Preserve the folder hierarchy and allow matching source files to be replaced.
3. Restart source-mode Syllabus Auditor to test the changes. To update an *installed* desktop executable, rebuild on the target OS as shown below. Replacing source files does not change an already-built EXE or APP.
4. When a missing course is added to the local catalog, use **Rerun checks** (or **Rerun all checks**) to evaluate that syllabus against the new reference.

## Changes

- **Tables:** Shared panel table borders and header/body corners now clip to the same rounded radius across screens. Existing color/theme tokens remain authoritative.
- **Catalog bulk import:** Preview lists a checkbox for each course with a usable description. Use the page-selection checkbox, search, pagination and **Clear selection** as needed. Selection is retained when searching and paging the same catalog scan. Both import actions now require at least one checked course and show a centered **in-app confirmation** in the application's theme. The backend only creates/updates explicitly selected record IDs and rejects IDs from a different scan. Imported source data remains **unverified** until checked against the official website.
- **Missing local course references:** Audit Results detects course codes not present for the syllabus academic year and offers to search the institution's authorized catalog. A reviewer must choose a discovered source or add a course manually; suggested metadata is editable. No catalog records are automatically added, and an official-site search is not proof that a record has been verified. Review Syllabus also links to the missing-course assistant.
- **Rerun all checks:** Audit Results has a scoped, confirmed bulk rerun. Only finished syllabi the signed-in user may manage are queued; other running jobs are ignored. Each rerun becomes an immutable new revision, preserving earlier findings and review history. Work is grouped by institution, template and academic year so every syllabus retains its correct validation context. Limit: 500 eligible syllabi per request. Progress is shown inside the app.

## Files in this patch

- `app/static/design-system.css` – global rounded table borders and modal/checkbox styles
- `app/static/app.js` – checkboxes, native-themed confirmations, rerun-all, missing-course assistance
- `app/catalog_bulk.py` – apply only the selected staged course records
- `app/main.py` – safe selected-only import, bulk rerun, missing course discovery APIs
- `tests/test_system.py` – regression and integration tests

## Build updated applications

**Windows (VS Code PowerShell):**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14
```

Or add `-SkipInstaller` to produce only `dist\SyllabusAuditor\`.

**macOS:**

```bash
./packaging/macos/build-macos.sh --python python3.12 --version 1.1.0
```

**Docker:** rebuild the application image after updating source.

No new Python or npm packages are required by this patch. The existing Tailwind asset build remains unchanged.

## Local validation

From the project root:

```bash
python -m pytest -q tests/test_system.py tests/test_zip_uploads.py tests/test_desktop_authentication.py
node --check app/static/app.js
```

The patch was validated with 77 Python tests and six existing Node.js UI tests on Linux. Actual Windows/macOS installed applications and live official-catalog websites have not been end-to-end tested in this environment. Test with sample data before publishing a release.

**No source files are pushed to GitHub by this ZIP. No application data, uploaded syllabi, databases, AI models or packaging binaries are included.**
