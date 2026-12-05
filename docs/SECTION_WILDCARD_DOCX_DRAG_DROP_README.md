# Syllabus Auditor: Course Sections, Heading Wildcards, and DOCX Preview

## Install: Drag and drop only

1. Close the desktop development window.
2. Extract the ZIP.
3. Copy the enclosed `app`, `packaging`, and `tests` folders into the root of your existing `syllabus-auditor` project. Let Windows merge folders and replace only the same-named files.
4. Open VS Code at the project root and use `npm run dev`, or use `Start Syllabus Auditor Desktop.bat`.
5. Rerun existing syllabus audits to reclassify old results.

**No script to apply the patch.** This archive contains finished source files. It does not replace `package.json`, `app/main.py`, the database file, or any user data. Keep a backup of local source changes that have not yet been committed.

## New functionality

### Three-digit course sections
- `ADS 171-301` means course `ADS-171`, section `301`.
- `ADS171-302` means course `ADS-171`, section `302`.
- `ADS 171-301/302` means **both** sections on one syllabus.
- A section is optional, so a syllabus with just `ADS 171` does not fail automatically.
- On **Check Syllabi**, an optional **Expected sections** field allows a list like `301, 302`. Each uploaded syllabus is checked independently. For several different syllabi, separate expected-section inputs are provided next to each selected file. A file named `ADS171-302.docx` is initially suggested as expecting section `302`; you can change or remove the suggestion.
- If an expected section is absent, the new finding is a failure named `Section 302 (Missing)` and the section summary reads `302: Missing`.
- When no expected section list is provided, detected sections are still reported under **Course sections**, without treating an omitted section as an error.
- The application keeps the original extracted line reference.
- Section expectations are stored in an additive SQLite table and applied at the end of an asynchronous batch (or immediately when an already-completed batch is configured). Rerunning a previously checked syllabus retains the previous batch's expectations where its history identifies the previous audit.

### Heading wildcard rules
- A wildcard pattern must be at the **end** of a heading, with a space before the stars.
- `Grading *` matches `Grading Policy` or `Grading Rubric`.
- `Student **` matches `Student Materials` or `Student Materials and Textbooks`.
- Each `*` allows one significant word **after all explicit heading words**. One or two significant trailing words satisfy `**`.
- Common connecting words, including `and`, `of`, `the`, and `for`, do not count toward that limit.
- Matching requires the explicit words at the start of a heading, in order, and does not match arbitrary descriptive paragraphs.
- These patterns work with template/requirement **Heading** checks and wildcard **Present** checks. Formatting stars at the beginning of master template headings remain decoration.

### View original DOCX in-app
- In the audit detail panel for a DOCX file, click **View original DOCX**.
- A protected local endpoint renders paragraphs, headings, tables and safe embedded raster images inside the same modal used for PDF previews.
- This is an approximate layout preview, **not** a lossless Word renderer. Exact DOCX pagination, headers/footers, text boxes and some styles can differ from Word. **Download original** is available for precise viewing.
- Preview output escapes document text, has no external document requests, and preserves the original file unchanged.
- Existing PDF functionality is untouched. The existing application's no-iframe security policy is unchanged.

## Files in this patch
- `app/validation.py`: course sections, corrected title extraction, wildcard structural matching; retains previous instructor improvements
- `app/feature_extensions.py`: new authenticated DOCX preview and optional expected-section API for the desktop launcher
- `app/static/index.html`: includes separate extension CSS/JS
- `app/static/audit_extensions.js`: section settings, report summary and DOCX modal integration
- `app/static/section-extensions.css`: component styles
- `packaging/windows/desktop_launcher.py`: registers the backend feature endpoints before desktop startup
- `tests/test_sections_wildcards_docx.py`: regression coverage

## Development checks

The patch uses existing dependencies (`python-docx`, `FastAPI`, `rapidfuzz`) and has no new npm dependencies.

    python -m pytest tests/test_sections_wildcards_docx.py -q
    node --check app/static/audit_extensions.js

**Scope:** The feature routes are registered for the **Windows native desktop launcher** (`npm run dev` and the desktop BAT file). The standalone web-only `start-local.ps1` launcher does not register these endpoints. If web-server deployment support is needed, the small `register(app)` call should be moved into the main application factory/import rather than replacing `app/main.py` wholesale.
