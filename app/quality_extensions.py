"""Additive desktop patch: OOXML table fidelity, source freshness, safe bulk audit deletion.

Registered by app.feature_extensions from the source-mode Windows desktop launcher.
No migrations to existing tables, existing audit records, or catalog baselines.
"""
from __future__ import annotations

import html
import json
import re
import secrets
import threading
from pathlib import Path

from docx import Document
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from fastapi import Depends, Request

from .database import all_rows, one, now, transaction

_MONITOR_LOCK = threading.RLock()
_BODY = {qn('w:p'), qn('w:tbl')}
_WRAPPERS = {qn('w:sdt'), qn('w:sdtContent'), qn('w:customXml'),
             qn('w:ins'), qn('w:moveTo')}
_TEXTBOX = qn('w:txbxContent')
_PARA = qn('w:p')
_TABLE = qn('w:tbl')
_ROW = qn('w:tr')
_CELL = qn('w:tc')
_TEXT = qn('w:t')
_TAB = qn('w:tab')
_BR = qn('w:br')


def _direct_content(parent):
    """Walk paragraphs/tables through OOXML content controls in document order."""
    for child in parent:
        if child.tag in _BODY:
            yield child
        elif child.tag in _WRAPPERS:
            yield from _direct_content(child)


def _textboxes(element):
    """Paragraphs in floating shapes and text boxes are otherwise missed by python-docx."""
    for child in element.iter(_TEXTBOX):
        yield from _direct_content(child)


def _paragraph_text(element):
    result = []
    for item in element.iter():
        if item.tag not in (_TEXT, _TAB, _BR):
            continue
        # Text inside a shape is extracted separately, not duplicated here.
        if any(parent.tag == _TEXTBOX for parent in item.iterancestors()):
            continue
        if item.tag == _TEXT:
            result.append(item.text or '')
        elif item.tag == _TAB:
            result.append('\t')
        else:
            result.append(' ')
    return ''.join(result).strip()


def _paragraph_kind(element):
    values = element.xpath('./w:pPr/w:pStyle')
    label = values[0].get(qn('w:val'), '') if values else ''
    return 'heading' if label.lower().startswith(('heading', 'title', 'subtitle')) else 'paragraph'


def _cell_text(cell):
    pieces = []
    for element in _direct_content(cell):
        if element.tag == _PARA:
            text = _paragraph_text(element)
            if text:
                pieces.append(text)
            for inner in _textboxes(element):
                if inner.tag == _PARA and _paragraph_text(inner):
                    pieces.append(_paragraph_text(inner))
        elif element.tag == _TABLE:
            for row in _table_rows(element):
                pieces.append(' | '.join(row))
    return ' '.join(pieces).strip()


def _table_rows(table):
    for row in table:
        if row.tag != _ROW:
            continue
        cells = [_cell_text(cell) for cell in row if cell.tag == _CELL]
        if any(cells):
            yield cells


def _extract_docx(path):
    """Preserve table rows as searchable blocks, including content-control tables.

    Table cell values are joined with explicit column separators, making
    rubric percentages, grade ranges and similar structured data searchable.
    Does not generate fictitious page numbers for DOCX.
    """
    document = Document(path)
    blocks = []
    paragraph_number = 0
    table_number = 0

    def add_paragraph(element, context=''):
        nonlocal paragraph_number
        raw = _paragraph_text(element)
        if raw:
            paragraph_number += 1
            blocks.append({'text':raw,
                           'location': f'{context}Paragraph {paragraph_number}' if context else f'Paragraph {paragraph_number}',
                           'page':None, 'kind':_paragraph_kind(element)})
        for inner in _textboxes(element):
            if inner.tag == _PARA:
                add_paragraph(inner, 'Text box, ')
            elif inner.tag == _TABLE:
                add_table(inner, 'Text box, ')

    def add_table(element, context=''):
        nonlocal table_number
        table_number += 1
        number = table_number
        for index, cells in enumerate(_table_rows(element), 1):
            value = ' | '.join(cells)
            if value.strip(' |'):
                blocks.append({'text':value, 'location':f'{context}Table {number}, row {index}',
                               'page':None, 'kind':'table'})

    for item in _direct_content(document._element.body):
        if len(blocks) > 5000:
            break
        if item.tag == _PARA:
            add_paragraph(item)
        else:
            add_table(item)

    # Existing header/footer support, but avoid duplicating linked sections.
    seen_headers = set()
    for section in document.sections:
        for label, area in [('Header', section.header), ('Footer', section.footer)]:
            if area.is_linked_to_previous:
                continue
            for element in _direct_content(area._element):
                if element.tag == _PARA:
                    raw = _paragraph_text(element)
                    if raw and (label, raw) not in seen_headers:
                        seen_headers.add((label, raw))
                        blocks.append({'text':raw, 'location':label, 'page':None, 'kind':'paragraph'})
                elif element.tag == _TABLE:
                    add_table(element, f'{label}, ')
    full = '\n'.join(block['text'] for block in blocks)
    return {'blocks':blocks, 'text':full, 'ocr_pages':[], 'characters':len(full)}


def _enrich_pdf_tables(path, extracted):
    """Add structured PDF table evidence when PyMuPDF can detect table cells.

    Keep original line blocks and their locations intact; the appended rows
    are extra evidence, not a replacement for OCR, natural headings or PDF lines.
    """
    try:
        import fitz
    except ImportError:
        return extracted
    added = []
    try:
        with fitz.open(path) as pdf:
            for page_index, page in enumerate(pdf):
                if not hasattr(page, 'find_tables'):
                    break
                try:
                    tables = page.find_tables().tables
                except (RuntimeError, ValueError, AttributeError):
                    continue
                for table_index, table in enumerate(tables[:25], 1):
                    try:
                        rows = table.extract()
                    except (ValueError, RuntimeError, AttributeError):
                        continue
                    for row_index, cells in enumerate(rows[:180], 1):
                        tokens = [re.sub(r'\s+', ' ', str(cell or '')).strip() for cell in cells[:30]]
                        if sum(bool(token) for token in tokens) < 2:
                            continue
                        added.append({
                            'text':' | '.join(tokens)[:1200],
                            'location':f'Page {page_index+1}, table {table_index}, row {row_index}',
                            'page':page_index+1,
                            'kind':'table',
                        })
                        if len(added) >= 1000:
                            break
                    if len(added) >= 1000:
                        break
                if len(added) >= 1000:
                    break
    except (OSError, RuntimeError, ValueError):
        return extracted
    if not added:
        return extracted
    ordered = []
    by_page = {}
    for row in added:
        by_page.setdefault(row['page'], []).append(row)
    previous_page = None
    for block in extracted.get('blocks',[]):
        current_page = block.get('page')
        if previous_page is not None and current_page != previous_page:
            ordered.extend(by_page.pop(previous_page,[]))
        ordered.append(block)
        previous_page = current_page
    if previous_page is not None:
        ordered.extend(by_page.pop(previous_page,[]))
    for page_number in sorted(by_page):
        ordered.extend(by_page[page_number])
    full='\n'.join(block['text'] for block in ordered)
    return {**extracted,'blocks':ordered,'text':full,'characters':len(full)}


def _render_docx(path, filename):
    """Render actual OOXML body tables (including tables inside content controls).

    Approximate Word layout; image extraction and escaping are delegated to
    the existing safe preview paragraph renderer. Never executes macros.
    """
    from . import feature_extensions as original
    document = Document(path)
    chunks = []
    budget = 12_000_000
    total = 0
    count = 0

    def paragraph_html(element):
        try:
            return original._paragraph(Paragraph(element, document._body), document)
        except (ValueError, TypeError, AttributeError):
            return '<p>' + html.escape(_paragraph_text(element)) + '</p>'

    def table_html(element):
        rows = []
        for i, row in enumerate(element):
            if row.tag != _ROW or i > 200:
                continue
            cols = []
            for j, cell in enumerate(row):
                if cell.tag != _CELL or j > 30:
                    continue
                content = []
                for child in _direct_content(cell):
                    if child.tag == _PARA:
                        content.append(paragraph_html(child))
                        for embedded in _textboxes(child):
                            if embedded.tag == _TABLE:
                                content.append(table_html(embedded))
                            elif embedded.tag == _PARA:
                                content.append(paragraph_html(embedded))
                    elif child.tag == _TABLE:
                        content.append(table_html(child))
                cols.append('<td>' + ''.join(content) + '</td>')
            if cols:
                rows.append('<tr>' + ''.join(cols) + '</tr>')
        return '<table>' + ''.join(rows) + '</table>'

    for item in _direct_content(document._element.body):
        if count >= 2500:
            chunks.append('<p>Preview limited to 2,500 document items.</p>')
            break
        count += 1
        if item.tag == _PARA:
            rendered = paragraph_html(item)
            for inner in _textboxes(item):
                rendered += paragraph_html(inner) if inner.tag == _PARA else table_html(inner)
        else:
            rendered = table_html(item)
        if total + len(rendered) > budget:
            chunks.append('<p>Preview size limit reached. Download the original for remaining content.</p>')
            break
        chunks.append(rendered)
        total += len(rendered)

    styles = '''
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#e9edf4;color:#202937;font:15px/1.6 'Segoe UI',Arial,sans-serif}
.notice{background:#e5efff;color:#24436c;border-bottom:1px solid #bcd0f0;padding:12px 24px;text-align:center}
.page{background:white;width:min(816px,calc(100% - 32px));min-height:1056px;margin:22px auto 45px;padding:52px 60px;box-shadow:0 3px 24px #283e5822;overflow-wrap:anywhere}
p{margin:0 0 13px;white-space:pre-wrap}h1,h2,h3,h4{line-height:1.3;margin:18px 0 10px}
h1{font-size:24px}h2{font-size:20px}h3{font-size:18px}h4{font-size:16px}
table{border-collapse:collapse;width:100%;margin:14px 0}td{border:1px solid #a7afba;vertical-align:top;padding:8px}
td p{margin:0 0 5px}img{max-width:100%;height:auto;display:block;margin:10px auto}
@media(max-width:650px){.page{padding:22px 20px;width:calc(100% - 12px);margin:6px auto}}
'''
    return ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{html.escape(filename)}</title><style>{styles}</style></head><body>'
            '<div class="notice">DOCX preview: approximate layout. Download original for exact formatting.</div>'
            '<main class="page">'+''.join(chunks)+'</main></body></html>')


def _normalize_source(value):
    return re.sub(r'\s+', ' ', str(value or '')).strip().casefold()


def _source_verdict(page, target, target_type):
    """Only assert current/changed when the source actually exposes this item.

    A dynamic MyOCC catalog shell is not evidence that a saved description
    changed. In that case report unavailable, never a false green/current.
    """
    from .sources import _context
    text = page.get('text') or ''
    expected = target.get('description','') if target_type == 'course' else target.get('expected_text','')
    if not expected.strip():
        return 'needs_review', text[:1800], '', 'No approved reference text is configured.'
    if _normalize_source(expected) in _normalize_source(text):
        # A generic description copied elsewhere on a listing is not enough
        # evidence for a course-specific freshness verdict.
        if target_type != 'course' or (target.get('code','').casefold() in text.casefold()
                or _normalize_source(target.get('title','')) in _normalize_source(text)):
            return 'most_recent', expected, '', ''
    label = target.get('code','') if target_type=='course' else target.get('name','')
    # A code/name on a dynamic search landing page alone does not show a
    # usable, authoritative description; require a substantial local excerpt.
    hit = re.search(re.escape(label).replace(r'\-', r'[\s\-]*'), text, re.I) if label else None
    if not hit:
        return 'unavailable', '', 'The source did not expose this course/policy in readable text; dynamic pages require manual verification.', ''
    context = _context(text, label, 1700)
    # In a course catalog listing, the code may appear in navigation or an
    # empty search shell. Require the title adjacent to the same entry before
    # concluding that the description has changed.
    if target_type == 'course':
        title = str(target.get('title') or '').strip()
        if not title or _normalize_source(title) not in _normalize_source(context):
            return 'unavailable', '', 'The live page did not expose a usable course title and description for comparison.', ''
    if len(context.strip()) < 90:
        return 'unavailable', '', 'The source item appeared without enough readable detail to compare.', ''
    return 'changed', context, '', ''


def _check_target_inplace(institution, target_type, target_id):
    from . import sources
    if target_type not in ('course', 'requirement'):
        raise ValueError('Unknown source target')
    table = 'courses' if target_type == 'course' else 'requirements'
    target = one(f'SELECT * FROM {table} WHERE id=? AND institution_id=?',
                 (target_id, institution['id']))
    if not target:
        raise ValueError('Item not found')
    url = target.get('source_url') or ''
    if not url:
        raise ValueError('Item has no official source URL')
    baseline = target.get('description','') if target_type=='course' else target.get('expected_text','')
    try:
        page = sources.fetch_source(url, institution)
        status, candidate, error, extra = _source_verdict(page,target,target_type)
        checked, resolved = now(), page['url']
        evidence = (page.get('text') or '')[:4000]
    except Exception as exc:
        status, candidate, error, extra = 'unavailable', '', str(exc)[:600], ''
        checked, resolved, evidence = now(), url, ''
    # One row per source target for future updates. Old duplicates remain in
    # historical storage, but the UI reads only the newest record per target.
    with _MONITOR_LOCK, transaction() as db:
        existing = db.execute('''SELECT id FROM source_checks
                    WHERE institution_id=? AND target_type=? AND target_id=?
                    ORDER BY id DESC LIMIT 1''', (institution['id'], target_type, target_id)).fetchone()
        if existing:
            ident = existing[0]
            db.execute('''UPDATE source_checks SET url=?,checked_at=?,status=?,old_text=?,
                          new_text=?,evidence=?,error=?,approved_at='' WHERE id=?''',
                       (resolved, checked, status, baseline, candidate, evidence, error, ident))
        else:
            ident = db.execute('''INSERT INTO source_checks(institution_id,target_type,target_id,
                       url,checked_at,status,old_text,new_text,evidence,error)
                       VALUES(?,?,?,?,?,?,?,?,?,?)''',
                       (institution['id'],target_type,target_id,resolved,checked,status,
                        baseline,candidate,evidence,error)).lastrowid
        if status == 'most_recent' and target_type == 'course':
            db.execute('UPDATE courses SET last_verified_at=? WHERE id=?',(checked,target_id))
    return {'id':ident, 'status':status, 'url':resolved, 'old_text':baseline,
            'new_text':candidate, 'error':error, 'checked_at':checked}


def _refresh_inplace(institution):
    results = []
    for table, label in (('courses','course'),('requirements','requirement')):
        targets = all_rows(f'''SELECT id FROM {table} WHERE institution_id=?
                              AND source_url IS NOT NULL AND TRIM(source_url)!='' ''',
                           (institution['id'],))
        for target in targets:
            results.append(_check_target_inplace(institution, label, target['id']))
    return results


def _latest_source_rows(institution_id=None):
    filters = '' if institution_id is None else ' AND sc.institution_id=?'
    params = () if institution_id is None else (institution_id,)
    rows = all_rows('''SELECT sc.* FROM source_checks sc
         WHERE sc.id = (SELECT MAX(other.id) FROM source_checks other
                        WHERE other.institution_id=sc.institution_id
                          AND other.target_type=sc.target_type
                          AND other.target_id=sc.target_id)'''+filters+
        ' ORDER BY sc.checked_at DESC, sc.id DESC LIMIT 500', params)
    for row in rows:
        if row['status'] == 'verified':
            row['status'] = 'most_recent'
    return rows


def _audit_scope_sql(institution_id):
    if institution_id is None:
        return '', ()
    return ' WHERE institution_id=?', (institution_id,)


def _audit_delete_summary(institution_id=None):
    condition, params = _audit_scope_sql(institution_id)
    records = all_rows('SELECT id,series_id,job_id,storage_path,approved_path,status FROM audits'+condition, params)
    return records, {'audits':len(records),
                     'syllabi':len({r['series_id'] or r['id'] for r in records}),
                     'scope':'all institutions' if institution_id is None else f'institution #{institution_id}'}


def _delete_all_audits(institution_id, expected_count):
    from . import main
    records, summary = _audit_delete_summary(institution_id)
    if summary['audits'] != expected_count:
        main.fail('Audit count changed. Refresh Audit Results and confirm again.',409)
    if any(r['status'] in ('queued','running') for r in records):
        main.fail('One or more audits are running; deletion is blocked.',409)
    job_ids = {r['job_id'] for r in records if r['job_id']}
    if job_ids:
        slots = ','.join('?' for _ in job_ids)
        running = all_rows('SELECT id FROM audit_jobs WHERE id IN ('+slots+") AND status IN ('queued','running')",tuple(job_ids))
        if running:
            main.fail('A related batch is still running; deletion is blocked.',409)

    # Move only private audit artifacts out of sight first. If SQL fails,
    # restore them instead of losing a report file while metadata remains.
    paths = set()
    root = main.UPLOAD_DIR.resolve()
    selected_ids = {r['id'] for r in records}
    for record in records:
        for key in ('storage_path', 'approved_path'):
            name = record.get(key) or ''
            if not name:
                continue
            path = Path(name).resolve()
            if not path.is_relative_to(root):
                main.fail('An audit file is outside protected storage. Nothing was deleted.',409)
            paths.add(path)
    staged = []
    try:
        for path in paths:
            if not path.exists():
                continue
            if not path.is_file():
                main.fail('An audit artifact is not a file. Nothing was deleted.',409)
            other = one('''SELECT id FROM audits WHERE (storage_path=? OR approved_path=?)'''
                        + ('' if institution_id is None else ' AND institution_id!=?') + ' LIMIT 1',
                        (str(path),str(path)) if institution_id is None else (str(path),str(path),institution_id))
            # When deleting across all institutions there are no outside refs.
            if other and institution_id is not None:
                continue
            hidden = root / ('.deleting-'+secrets.token_hex(16))
            path.rename(hidden)
            staged.append((path,hidden))
        with transaction() as db:
            condition, params = _audit_scope_sql(institution_id)
            current = [r[0] for r in db.execute('SELECT id FROM audits'+condition,params)]
            if set(current) != selected_ids:
                main.fail('Audit results changed during deletion. Please retry.',409)
            active = db.execute("SELECT COUNT(*) FROM audits" +
                (condition + " AND status IN ('queued','running')" if condition
                 else " WHERE status IN ('queued','running')"), params).fetchone()[0]
            if active:
                main.fail('An audit started running during deletion; no records were removed.',409)
            db.execute('DELETE FROM audits'+condition,params)
            if job_ids:
                slots = ','.join('?' for _ in job_ids)
                db.execute('''DELETE FROM audit_jobs WHERE id IN ('''+slots+
                           ''') AND NOT EXISTS (SELECT 1 FROM audits WHERE audits.job_id=audit_jobs.id)''',tuple(job_ids))
    except Exception:
        for old,hidden in reversed(staged):
            if hidden.exists():
                hidden.rename(old)
        raise
    removed = 0
    for _old,hidden in staged:
        try:
            hidden.unlink()
            removed += 1
        except OSError:
            pass
    return {'ok':True,'deleted_audits':len(records),'deleted_syllabi':summary['syllabi'],
            'removed_files':removed}


def register_quality(app):
    """Register before Uvicorn startup; no changes to app/main.py needed."""
    from . import main, documents, validation, feature_extensions

    original_extract = documents.extract
    def extract_tables(path):
        suffix = Path(path).suffix.lower()
        if suffix == '.docx':
            return _extract_docx(path)
        extracted = original_extract(path)
        return _enrich_pdf_tables(path,extracted) if suffix == '.pdf' else extracted
    documents.extract = extract_tables
    main.extract = extract_tables
    # template_sections() resolves documents.extract at call time, too.
    feature_extensions._docx_document_html = _render_docx

    # Curated grading aliases, not fuzzy paragraph matching. The official
    # template's "**GRADING POLICY" is heading decoration, not wildcard syntax.
    old_heading = validation._locate_heading
    def locate_heading_with_grading(blocks, heading, alternative_headings=None):
        result = old_heading(blocks, heading, alternative_headings)
        if result:
            return result
        expected = validation.letters(validation._heading_line(heading))
        if expected not in ('grading policy','assessment grading policy'):
            return None
        accepted = {'grading policy', 'assessment grading policy',
                    'grading assessment policy'}
        for index, block in enumerate(blocks):
            raw = str(block.get('text') or '').strip()
            if (block.get('kind') == 'table' or len(raw) > 125 or ' | ' in raw or
                not validation._heading_like(raw,block.get('kind','paragraph'))):
                continue
            if validation.letters(validation._heading_line(raw).replace('&',' and ')) in accepted:
                return {'text':raw, 'location':block.get('location',''),
                        'score':.99,'index':index,'alias_match':True}
        return None
    validation._locate_heading = locate_heading_with_grading

    # Existing main routes use these imported globals at request time.
    main.check_target = _check_target_inplace
    main.refresh_institution = _refresh_inplace

    @app.get('/api/source-monitor/current')
    def current_sources(institution_id: int | None = None, user=Depends(main.current_user)):
        if institution_id is not None:
            main.assert_institution(institution_id)
        return _latest_source_rows(institution_id)

    @app.get('/api/audit-maintenance/summary')
    def delete_summary(institution_id: int | None = None, user=Depends(main.admin)):
        if institution_id is not None:
            main.assert_institution(institution_id)
        return _audit_delete_summary(institution_id)[1]

    @app.post('/api/audit-maintenance/delete-all')
    async def delete_all_results(request: Request, user=Depends(main.admin)):
        body = await request.json()
        institution_id = body.get('institution_id')
        if institution_id is not None:
            institution_id = main.nint(institution_id,'institution ID')
            main.assert_institution(institution_id)
        if body.get('confirmation') != 'DELETE ALL AUDIT RESULTS':
            main.fail('Type DELETE ALL AUDIT RESULTS to confirm.',400)
        try:
            expected_count = int(body.get('expected_count'))
            if expected_count < 0:
                raise ValueError()
        except (ValueError,TypeError):
            main.fail('Valid expected audit count required.',400)
        result = _delete_all_audits(institution_id,expected_count)
        main.log(user['id'], 'audit.delete_all', str(institution_id or 'all'),
                 f"Removed {result['deleted_audits']} audit revisions")
        return result
