# Syllabus Auditor: Table Extraction, Source Monitor, Delete All Audit Results

## Installation: drag and drop, no installer

1. Close Syllabus Auditor.
2. **Back up the project source and the `data` folder first**, especially if your local source has uncommitted edits.
3. Extract this ZIP. Copy its `app` and `tests` folders into your existing `syllabus-auditor` project root. Allow Windows to **merge directories** and **replace matching files**.
4. Open the project in VS Code. Start with `npm run dev` or your existing **Start Syllabus Auditor Desktop.bat**.
5. **Rerun** previously completed syllabus audits to regenerate their extracted text blocks and grading findings. Older stored findings are not silently changed.

**Prerequisite:** This is an incremental patch for the earlier **Sections, Wildcards & DOCX Preview** drag-and-drop patch. It retains those features and the existing instructor fix. It does not replace `app/main.py`, `app/validation.py`, or `package.json`.

## What changed

### Grading tables and the matching heading

- DOCX extraction now reads paragraphs and tables in source order, including tables under supported Word content controls and tables in text boxes. Table rows appear as distinct blocks such as `Midterm Exam | 15%` and `A | 93 - 100`, with a **table and row location**.
- PDF extraction keeps the original page/line blocks and additionally uses PyMuPDF table detection, when available, to add searchable table rows with cell boundaries, including `Quizzes | 10%`. The PDF's original line evidence is preserved.
- The **View original DOCX** in-app preview now handles body tables and tables wrapped in content controls or text boxes. It remains a *layout approximation*; Word may paginate differently. The original file can still be downloaded unchanged.
- Template heading `**GRADING POLICY` accepts the **standalone heading** `Assessment/Grading Policy` (and `Assessment and Grading Policy`). This is a narrowly scoped structural alias, not unrestricted fuzzy text matching. A grading heading being present does **not** prove the percentages or policy wording are institutionally correct; configure specific policies for those content checks.
- Some scan/image-only PDFs still require working OCR. Tables embedded as images or using uncommon drawing techniques may need manual review; no table detector can guarantee perfect extraction for all layouts.

### Source Monitor: one current row per saved source

- **Refresh sources** now updates the latest record for each institution + source type + saved target ID instead of appending a new row each time.
- Previously duplicated records are **retained in the underlying database for history**, but the Source Monitor shows only the most recent entry per target. It does not delete or rewrite older monitoring evidence.
- A source is shown in **green as “Most Recent”** only when its currently published, readable text still contains the stored approved reference. Existing verified rows are labeled accordingly.
- A genuinely changed readable reference remains **Changed**, requiring the existing manual approval workflow. A source that cannot be checked reliably, for example a JavaScript-only MyOCC catalog page with no readable course description, displays **Unavailable** rather than claiming a change or falsely claiming freshness.
- This does not automatically approve changed catalog or policy wording.

### Delete All Audit Results

- **Audit Results** now has an **admin-only Delete All Audit Results** action.
- The confirmation dialog shows the selected scope (current institution, or all institutions), syllabus count, and total audit revisions. The administrator must type `DELETE ALL AUDIT RESULTS` and confirm the current audit count.
- Deletion is blocked while a matching batch or audit is running. Only stored audit records, extracted evidence, findings, audit revisions, and their original/approved files are deleted. File moves are staged so a failed database operation can restore them.
- **Course catalog records, institution settings, policies, templates, source monitor records and users are not deleted.** This is irreversible after the database commit; keep backups.

## Files in this patch

- `app/quality_extensions.py`: DOCX/PDF table extraction, DOCX viewer, grading alias, in-place source refresh and guarded bulk-audit API
- `app/feature_extensions.py`: previous extension, plus registration of the new features (replacement based on the previous drag-and-drop patch)
- `app/static/quality_extensions.js`: new Source Monitor and Delete All Audit Results UI behavior
- `app/static/quality-extensions.css`: status and confirmation styling
- `app/static/index.html`: loads new UI extensions after existing JS/CSS
- `tests/test_quality_tables_sources_audit_delete.py`: table parsing and source-monitor regression tests

No new external APIs, npm dependencies, or installer scripts. This patch is intended for the Windows desktop development launcher; it does not separately reconfigure the web-only launcher.

## Test commands (optional, not needed to install the patch)

```
python -m pytest tests/test_quality_tables_sources_audit_delete.py -q
node --check app/static/quality_extensions.js
```

**Important:** The provided screenshots demonstrate a DOCX table omission, but the specific original DOCX was not provided. Functional validation uses synthetic DOCX and PDF grading tables. Run an audit with the affected real syllabus after installing to confirm its particular layout is extracted correctly.
