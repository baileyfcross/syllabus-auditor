# Syllabus Auditor

**Version 1.2.0** | Local-first syllabus validation and academic catalog review

Syllabus Auditor is a desktop-first application for reviewing course syllabi against institutional templates, required policies, and saved course catalog references. It combines explainable, location-aware checks with optional embedded local AI. Instructors and reviewers can identify missing sections, inspect the evidence, review findings, export reports, and track revisions without sending uploaded syllabi to a third-party AI service.

[Latest releases](https://github.com/baileyfcross/syllabus-auditor/releases) | [Changelog](CHANGELOG.md) | [License](LICENSE)

> **Release status:** The source repository is not the same as an installed desktop release. Download a platform-specific installer or portable package from GitHub Releases when available. Source checkouts and development mode require local dependencies. The optional local AI model is not included merely because source files are present.

## What's new in v1.2.0

- **More reliable document evidence.** Improved recognition of instructor fields, course headings, inline `Heading: description` text, natural syllabus sections, and grading tables in supported DOCX/PDF layouts.
- **Course sections.** Detect optional three-digit sections (for example, `ADS 171-301`) and multiple sections within the same syllabus. Check explicitly expected sections individually and report **Missing** when absent.
- **Flexible heading wildcards.** A standalone `*` matches **zero or more complete words**, before, after, or between definite words. For example, `* Textbook *` matches `Textbook`, `Required Textbook`, and `Recommended Textbook and Materials` when they appear as headings.
- **Better original-document previews.** View PDF pages and supported DOCX content inside the application. PDF rendering preserves zoom clarity; DOCX previews show supported paragraphs, headings, tables, and images.
- **Course-aware Source Monitor.** Verify saved catalog descriptions against the matching course rather than treating a subject-wide search page as a course description. Display current status per source without a new visible row on each refresh.
- **Template sharing and audit maintenance.** Export and import configured template bundles, manage audit revision histories, and use a guarded administrator-only bulk audit deletion option.
- **Easier Windows development.** `npm run dev` prepares missing development dependencies, compiles Tailwind CSS, starts CSS watch mode, and launches the native desktop window.

See [CHANGELOG.md](CHANGELOG.md) for the release history and detailed change categories.

## Core capabilities

| Area | Capabilities |
| --- | --- |
| Syllabus auditing | Template heading checks, policy checks, catalog comparisons, instructor and course identity fields, section detection, evidence locations |
| Document formats | PDF, DOCX, UTF-8 TXT, and ZIP batches containing supported documents |
| Review workflow | Passed, failed, warning, and review findings; approve/dismiss decisions; next-unreviewed navigation; reruns with revision history |
| Reports | PDF/DOCX reports, batch exports, approved syllabus copies, and conservative accepted DOCX corrections |
| Catalog management | Saved course references, academic years, subject filtering, bounded Acalog/MyOCC imports, and reviewed source updates |
| Template management | Required/optional sections, matching modes, approved alternative headings, and shareable template bundles |
| Local desktop | Native Windows window using pywebview; source-mode development; macOS packaging scripts (build and test on macOS) |
| Optional embedded AI | Locally packaged Qwen3 model, when included and supported by the target runtime; no paid AI API or Ollama requirement |

## Installing the desktop application

### Windows

1. Open [GitHub Releases](https://github.com/baileyfcross/syllabus-auditor/releases).
2. Download the Windows installer or portable package for the intended release, **if that asset has been published**.
3. Run the installer, or extract the portable package and launch the application.
4. Keep a backup of your existing data before installing an update.

The installed desktop build is designed to run without Node.js/npm. Do not copy source-code patches into an installed `.exe` expecting it to update; rebuild or install a newly packaged release.

### macOS

Builds for Apple Silicon and Intel must be produced and verified on compatible Mac hardware. If a `.dmg` asset has been published, use the one that matches your architecture. Unsigned builds may require approval in macOS security settings. See `packaging/macos/build-macos.sh` and `docs/UNIFIED_VERSIONING.md` for build details.

## Development setup

For the native Windows development workflow, install **Node.js 20+**, Python, and the dependencies required by your local platform. Python 3.12 is a practical choice when optional native AI wheels are unavailable for a newer interpreter; the Windows packaging script also supports 3.13/3.14 with compatible dependencies.

Open the repository root in VS Code or PowerShell and run:

```powershell
npm run dev
```

The development command checks the local Node and Python dependencies, builds Tailwind CSS, launches the Windows desktop app, and watches Tailwind styles. The first run may need internet access to install Python/npm packages. The optional model, Tesseract binaries, and browser binaries are **not** all downloaded automatically.

Other development commands:

```powershell
npm run dev -- --no-watch   # Launch without the CSS watcher
npm run dev -- --setup      # Force dependency setup checks
npm run build               # Compile frontend CSS
npm run check:version       # Verify generated version files
```

Existing alternatives include `Start Syllabus Auditor Desktop.bat` and the web-only launcher `scripts/windows/start-local.ps1`. Some v1.2.0 extension endpoints are registered by the desktop launcher; do not assume every extension is available through the standalone web-only launcher without integrating and testing those routes.

### Build a Windows installer

The canonical application version lives in the root `VERSION` file. Synchronize generated metadata before building:

```powershell
npm run sync:version
npm run check:version
.\Build Windows Installer.bat
```

The packaging script also supports a portable build:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14 -SkipInstaller
```

Native AI wheels and OCR components can affect packaging; verify the actual build output, bundled dependencies, version metadata, and first-launch behavior before uploading a public asset. See [Unified Versioning](docs/UNIFIED_VERSIONING.md).

## Typical audit workflow

1. Set up an institution profile and approve the official catalog domains.
2. Create or upload a master syllabus template and mark its required sections.
3. Configure policy requirements and, where appropriate, their exact or semantic text rules.
4. Add or import course catalog records, then verify course-specific source information before treating it as authoritative.
5. Upload PDF, DOCX, or TXT syllabi, individually or in a ZIP batch. Optionally specify expected three-digit sections.
6. Review findings alongside extracted text and original document previews. Use the location references to confirm each match.
7. Accept or dismiss flagged findings, export reports, and approve the syllabus when your review is complete.
8. Rerun a syllabus after changing its template, catalog reference, or validation rules. Older findings remain in the revision history until explicitly deleted.

### Course identity and section numbers

A syllabus heading such as `ADS 171-301` identifies course **ADS-171** and section **301**. `ADS 171-301/302` can identify both sections. A syllabus can omit a section number unless one or more specific sections were supplied as expected. When a required section is absent, the associated finding is labeled **Missing**. Course prefix, number, and title are evaluated separately to reduce title-matching false negatives.

### Heading wildcards

Use a **standalone** `*` surrounded by spaces in a heading rule. The operator matches zero or more **whole words** (including zero words, the epsilon case), not arbitrary characters within a word.

| Configured heading | Example headings that match |
| --- | --- |
| `Textbook *` | `Textbook`, `Textbook Materials` |
| `* Textbook` | `Textbook`, `Required Textbook` |
| `* Textbook *` | `Textbook`, `Required Textbook`, `Recommended Textbook and Materials` |
| `Grading * Policy` | `Grading Policy`, `Grading Assessment Policy` |

A definite word must match as a complete word (`Textbook` is not `Textbooks`). Consecutive standalone stars such as `**` have the same zero-or-more-word meaning as a single `*`. Legacy decorative heading text such as `**GRADING POLICY` is treated as formatting, not as a wildcard. Heading matching uses structural evidence rather than treating any mention in narrative body text as a valid heading.

### PDF and DOCX document evidence

Syllabus Auditor preserves source positions when possible. For a line such as `Grading Policy: Your final grade will be based on...`, the heading can be recognized before the colon, while the rest of the line stays available as evidence. Tables in supported DOCX structures and detectable PDF layouts are also transcribed as searchable rows.

The embedded PDF viewer rasterizes pages for display; the original can still be downloaded. The DOCX viewer is an **approximation** of Word formatting and pagination. Scanned/image-only PDFs may require OCR, and unusual tables, floating shapes, text boxes, or document layouts can still need manual review.

### Catalog sources and the Source Monitor

Course-specific monitoring looks for an explicit prefix, number, and catalog description in approved course listings or detail views. In the Source Monitor:

- **Most Recent** indicates that the saved course/policy reference has been verified against a readable source and remains unchanged.
- **Changed** indicates a verifiable difference that requires manual approval.
- **Unavailable** indicates that a reliable comparison could not be made, including when a dynamic catalog site does not expose the needed course description.

Refreshing updates the current visible status for a source rather than adding a duplicate visible row. Historical check records can remain stored. Catalog scanning is bounded and uses approved HTTPS hosts; the application does not bypass authentication or anti-bot controls. Some MyOCC pages require browser-driven discovery, and coverage is not guaranteed.

### Sharing syllabus templates

From **Syllabus Templates**, export a **shared ZIP** containing the master document and its saved heading, matching-mode, and policy configuration. Importing creates a new template and retains configuration for review. Template-linked policies are imported as **inactive drafts** until checked and activated. The export does not rewrite the original master DOCX/PDF.

### Deleting audit results

Administrators can use **Delete All Audit Results** to remove selected stored audits and associated revision records. This operation requires an explicit confirmation phrase and does not delete course catalogs, institutions, templates, or required policies. **Back up the database and stored documents first.**

## Safety and data handling

- Syllabi and local audit records remain on the configured device/server. No uploaded syllabus is sent to a paid external AI API.
- The optional embedded AI assists with navigation and candidate matching; deterministic rules and human review remain the basis for compliance decisions.
- Source discovery uses approved public HTTPS hosts and rejects nonpublic network addresses.
- Changes to official course or policy references are staged for review rather than silently approved.
- Desktop convenience authentication is not equivalent to disk encryption. Protect local files and application backups separately.
- Hosted deployments require their own HTTPS, access control, and backup configuration. Do not expose the loopback development backend directly to the internet.

## Verification and tests

From a configured source environment:

```powershell
python -m pytest -q
node --check app/static/app.js
node --check app/static/audit_extensions.js
node --check app/static/quality_extensions.js
node --check app/static/academic_extensions.js
npm run check:version
```

Automated tests cannot prove compatibility with every institutional catalog, scanned PDF, Word layout, or installed desktop build. Verify representative documents and both the installer and portable application before publishing.

## Project structure

```text
app/            Python backend, validation, document handling, UI assets
packaging/      Windows and macOS desktop packaging
scripts/        Local and platform-specific startup scripts
tools/          Development, version synchronization and distribution helpers
tests/          Python and JavaScript regression tests
docs/           Technical and patch-specific documentation
VERSION         Single-source application release version
```

## License and credits

Syllabus Auditor is distributed under the [MIT License](LICENSE). Third-party packages, optional AI model weights, and bundled runtime components retain their own licensing obligations.

Developed by **Bailey Cross**. See [GitHub Releases](https://github.com/baileyfcross/syllabus-auditor/releases) for platform-specific distributions and [CHANGELOG.md](CHANGELOG.md) for release history.
