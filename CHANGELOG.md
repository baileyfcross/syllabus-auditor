# Changelog

Notable changes to Syllabus Auditor are recorded here. This changelog documents intended release contents; build artifacts and public availability must be verified separately.

## [1.2.0] - Unreleased

### Added

- **Optional three-digit course-section detection.** Recognizes patterns such as `ADS 171-301`, `ADS171-302`, and combined sections like `ADS 171-301/302`. Reports each detected section and flags explicitly expected but absent sections as **Missing**.
- **Word-level heading wildcards.** Standalone `*` operators match zero or more complete words, including zero words, at the beginning, middle, or end of a heading pattern. `* Textbook *` matches `Textbook`, `Required Textbook`, and `Recommended Textbook and Materials` when the phrase is heading evidence.
- **In-application DOCX preview.** Presents supported paragraphs, headings, tables, and images inside the desktop review interface, with the original file available to download.
- **Shareable template bundles.** Export modified master-template configurations as ZIP files and import them for other faculty; imported template-linked policies remain inactive until reviewed.
- **Administrator audit cleanup.** Added **Delete All Audit Results** with scope review, counts, explicit confirmation, and safeguards around active audit jobs.
- **Development command.** Added `npm run dev` to prepare development dependencies, build CSS, watch Tailwind changes, and launch the Windows native desktop application.
- **Unified version metadata.** Added a root `VERSION` source of truth and synchronization into npm and desktop build metadata.

### Changed

- **More accurate instructor matching.** Reworked label/value detection to recognize `Instructor:`, `Course Instructor:`, additional contact fields on the same line, and instructor names on a following line while rejecting empty fields and incidental prose references.
- **More reliable course-title comparison.** Separated course prefix, number, optional section, and printed title; improved extraction of titles following identifiers and reduced false mismatches caused by course-code suffixes.
- **Natural syllabus section matching.** More reliably identifies structural headings, including `Heading: explanatory text` on a single line and appropriately wrapped PDF headings.
- **Catalog-description validation.** Improved text-block grouping and avoided redundant template/catalog checks when the authoritative course description is already evaluated.
- **Grading-table extraction.** Improved DOCX table transcription, including supported content controls and text boxes, and added extractable table rows for compatible PDFs.
- **Original PDF preview quality.** Improved raster scaling when zooming so text remains clearer at different display sizes.
- **Course Source Monitor.** Added course-specific lookup that searches for the saved prefix, number, and description rather than treating a broad subject-search page as course-specific evidence.
- **Source Monitor display.** Updates one visible current row per source; an unchanged, verified reference is labeled **Most Recent**, while differences and unavailable sources receive distinct statuses.
- **Audit review flow.** Retains prior findings in revision history, supports reruns with newly configured checks, and keeps evidence tied to the original document location.

### Fixed

- False failures for valid instructor fields containing email/telephone labels.
- False failures for grading-policy headings appearing before explanatory text on the same line.
- Missing grading-table content in supported DOCX and PDF extraction layouts.
- False course-title evidence caused by three-digit section numbers embedded in headings.
- Duplicate Source Monitor rows appearing after repeated refreshes.
- Heading wildcard limitations that previously restricted `*` to a fixed number of trailing words.

### Notes and limitations

- Rule changes do **not** retroactively rewrite saved audit findings. Rerun affected syllabi to apply updated checks; earlier revisions remain available unless explicitly deleted.
- Matching a heading establishes that the heading is present, not that the underlying institutional policy is satisfied. Use exact or semantic content rules for mandatory wording.
- DOCX preview is approximate; PDF images, complex tables, and OCR-dependent pages may require manual review.
- Official catalog access depends on the source website and approved host configuration. Source Monitor does not automatically approve changed catalog references.
- Some extension routes are registered through the Windows desktop launcher. Verify hosted or macOS functionality separately before claiming feature parity.
- A packaged native application must be rebuilt to incorporate source changes. `npm run dev` is a source-mode development command, not the installation workflow.

## [1.1.0] - 2026-11-16

### Added

- Local desktop authentication with optional startup password.
- Tailwind CSS v4 design-system integration and shared UI tokens.
- macOS `.app` / `.dmg` packaging support for platform-specific builds.
- Development-time automatic CSS compilation and optional CSS watch mode.

### Improved

- Independent course prefix, number, and title validation.
- Desktop review workflow and placement of the next-unreviewed action.
- Windows/macOS packaging checks and build-time CSS handling.
- Repository organization and MIT licensing.

See the [official v1.1.0 release](https://github.com/baileyfcross/syllabus-auditor/releases/tag/V1.1.0) for its full notes.

## [1.0.0] - 2026-11-14

Initial published release of Syllabus Auditor.

[1.2.0]: https://github.com/baileyfcross/syllabus-auditor/compare/V1.1.0...V1.2.0
[1.1.0]: https://github.com/baileyfcross/syllabus-auditor/releases/tag/V1.1.0
[1.0.0]: https://github.com/baileyfcross/syllabus-auditor/releases/tag/v1.0.0
