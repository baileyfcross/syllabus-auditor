# Syllabus Auditor: Natural Section Evidence & Sharp PDF Preview

A source-code patch for the project that includes the earlier **Title, Instructor, Catalog Description & Embedded PDF Viewer** patch and the **Unified Versioning** update.

## Changes

- `app/validation.py`: Recognizes exact/curated equivalent template headings. In particular, `**GRADING POLICY` matches the actual heading `Assessment/ Grading Policy`, but not a prose mention or `Grading Scale`. Logical section blocks collect all text after a recognized heading until the next recognized heading, preserving the original line-level evidence locations. Full course-description paragraphs can now match across more than four or five PDF lines.
- `app/main.py`: Adds PDF page dimensions to the authenticated original-preview metadata and allows higher-resolution bounded page rasterization. Preserves `APP_VERSION` imported from `app/version.py`; `VERSION` is not altered.
- `app/static/app.js`: The PDF preview renders the current page at approximately two or more pixels per displayed CSS pixel, within server safety caps. Display zoom and render quality are decoupled so zooming out does not blur previously stretched images. No browser popup is used.
- `tests/test_natural_section_validation_and_pdf_density.py`: Regressions for the heading, course-description paragraph grouping, wrapped headings, and PDF density handling.

## Apply

1. Close Syllabus Auditor and back up any locally modified `app/main.py`, `app/validation.py` and `app/static/app.js`.
2. Extract this ZIP into the project root, retaining folders, and replace matching source files.
3. If you have the unified `VERSION` patch, run `npm run sync:version` to verify all files remain aligned (or `npm run check:version` to verify without changing files).
4. Restart source-mode Syllabus Auditor. To update an installed desktop application, rebuild it using the existing platform build scripts. Windows PowerShell portable build:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14 -SkipInstaller
   ```

5. Select **Rerun checks** (or **Rerun all checks**) for affected syllabi. Previous findings remain in revision history until checks are rerun.

## Important details

- A heading-only pass means the required heading was found. It is **not** evidence that the underlying grading rules comply with a required policy. Use an exact or semantic text rule for checking required wording.
- The equivalent-heading map is deliberately short. Additional institution-specific wording belongs in approved alternative headings rather than a broadly permissive fuzzy matcher.
- Natural section parsing groups logical evidence for validation; the central Document extraction pane retains individual page/line locations for reviewing each source line.
- Official catalog descriptions still require independently verified source information before a confirmed compliance pass.
- The server caps preview rasters at 4.0x, 4800 pixels per side, and 12 million pixels total. This avoids unbounded memory use from unusually large PDFs. Text in an image-only source is limited by the source scan resolution.

## Tested

Focused validation regression suite: 13 passed; 2 prior end-to-end tests (native app/API) not executed in this environment. `node --check app/static/app.js`, `python -m compileall app/validation.py app/main.py`, and `node tools/sync-version.mjs check` passed in a simulated unified-version workspace.

Actual Windows EXE / macOS `.app` PDF viewing must be smoke-tested on those operating systems.

No app data, AI models, installer settings, or previous reports are included in this ZIP.
