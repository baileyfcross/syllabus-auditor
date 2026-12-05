# Syllabus Auditor: Accurate Heading Evidence and Prefix-First Missing Course Lookup

This patch builds on **Syllabus_Auditor_Table_Catalog_Review_Rerun_Patch.zip**, the immediately preceding workflow update. It does not replace or modify the user's SQLite database, model weights, stored documents, installer definitions, or account settings.

## Apply

1. Close Syllabus Auditor. Back up your repository and application data folder before source updates.
2. Extract the patch ZIP into the **root of the `syllabus-auditor` source repository**, allowing the included `app/` and `tests/` files to replace matching source files.
3. Rebuild your desktop installer or portable Windows build to incorporate the updated Python and JavaScript code. For Windows, from VS Code PowerShell:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\packaging\windows\build-windows.ps1 -PythonVersion 3.14 -SkipInstaller
   ```

   Omit `-SkipInstaller` if you want an Inno Setup installer. If your Python 3.14 AI runtime cannot be bundled, rebuild in a Python 3.12 build environment per existing build instructions.

4. On macOS, use your existing `packaging/macos/build-macos.sh` workflow; this patch does not change packaging scripts.
5. **Rerun checks** on previously audited syllabi: saved past findings are immutable snapshots and will not change until rerun.

## Fixes

### 1. Heading validation and evidence locations

- Heading-only template checks now match short, recognizable heading lines directly, rather than accepting a fuzzy paragraph/AI navigation candidate as authoritative evidence.
- Retains approved alternative headings (including `&` / `and` variants) and support for two-line PDF headings.
- The recorded **Text Found in Syllabus** field now contains the identified heading itself, never four unrelated following text blocks.
- A grade row (such as `A` or `93–100`) will no longer count as a `REQUIRED TEXT/MATERIALS` heading.
- When the heading is absent, the result is a failed heading check with no invented location. Review and update approved heading aliases when appropriate.

### 2. Recognize course codes, not semester labels

- Course identifier extraction excludes semester labels such as `FALL-2026` and `SPRING-2027`.
- Uses a recognizable code in a source filename (such as `CIS_130_SYLLABUS.pdf`) as fallback.
- Checks of course prefix/number also ignore semester labels rather than reporting them as mismatched course identifiers.
- Missing-course detection re-evaluates old completed audits with incorrect stored semester codes **without modifying historical findings**. A rerun stores the corrected code.

### 3. Prefix-first course lookup and exact-number selection

- Missing course prompt: select a course (e.g. `CIS-130`) -> retrieve **CIS** options for the correct institution and academic year -> select the exact course number from the list -> review the title, description and source -> confirm importing only that one course.
- If no staged CIS courses are found, clicking Find CIS course automatically initiates a **CIS-only catalog scan** using the approved official source, and displays progress and results. Scanning depends on the institution site being reachable and permitting automated retrieval.
- A wrong number (e.g. CIS-125 when the missing syllabus is CIS-130) cannot be imported through this workflow.
- Choices are drawn from existing **ready/applied** catalog scans; newly added course descriptions remain **unverified** until manually checked against the official catalog.
- If a source cannot be scanned, use Course Catalog > Browser Capture Import. No courses are imported on scan completion without a confirmation.
- Recognizes the duplicated MyOCC URL `/Student/Student/Courses` as a configuration error and offers an Institution settings correction; the prefix scanner uses `https://colss-prod.ec.sunyocc.edu/Student/Courses` for OCC profiles.

### 4. Where missing-course prompts appear

- Check Syllabi: banner for previously missing course references; after an upload batch finishes, the processing dialog offers Find missing courses.
- Audit Results: existing banner/dialog with the corrected course identifiers, including older audits.
- Individual audit details: visible missing-course banner based on the current audit record.
- Course Catalog: banner even when **zero courses are locally saved**.

## Tests (run in the source repository)

```sh
python -m pytest -q tests/test_system.py tests/test_course_identifier_title_and_desktop_css.py
node tests/test_prefix_course_review_ui.js
node --check app/static/app.js
```

Tests cover false positive headings in grade-scale text; correct PDF line locations; approved aliases; semester/fallback identifiers; a legacy `FALL-2026` audit pointing to a CIS filename; strict institution/year/prefix staging; and selected-only importing.

**Scope:** The patch corrects deterministic heading recognition and the missing-course lookup workflow. It does not prove that all institutional websites are accessible or that every scanned PDF heading will be readable. Real Word/PDF layout and catalog pages should be verified in your target Windows/macOS build.
