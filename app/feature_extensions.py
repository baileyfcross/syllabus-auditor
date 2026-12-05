"""Desktop-only section expectations and protected DOCX preview endpoints.

Loaded explicitly by the Windows desktop launcher.  No monkeypatches of
validation semantics: section checks use app.validation._section_findings.
"""
from __future__ import annotations

import base64
import html
import json
import re
from pathlib import Path

from fastapi import Depends, HTTPException, Request
from fastapi.responses import HTMLResponse
from docx import Document
from docx.oxml.ns import qn

from .database import all_rows, one, transaction
from .validation import _section_findings


def _section_list(value):
    if isinstance(value, str):
        parts = re.split(r'[\s,;/]+', value.strip())
    elif isinstance(value, list):
        parts = value
    else:
        raise ValueError('Expected sections must be a string or list.')
    result = []
    for item in parts:
        section = str(item).strip()
        if not section:
            continue
        if not re.fullmatch(r'\d{3}', section):
            raise ValueError('Each expected section must be exactly three digits (example: 301).')
        if section not in result:
            result.append(section)
    if len(result) > 30:
        raise ValueError('Limit expected sections to 30 per syllabus.')
    return result


def _sanitize_config(body):
    defaults = _section_list(body.get('sections', ''))
    mapping = body.get('by_filename') or {}
    if not isinstance(mapping, dict) or len(mapping) > 100:
        raise ValueError('Expected sections by file must be a mapping with up to 100 entries.')
    return {'sections': defaults, 'by_filename': {
        str(name)[:255]: _section_list(values) for name, values in mapping.items()
        if isinstance(name, str) and name and not ('/' in name or '\\' in name)
    }}


def _expected_config(audit):
    row = one('SELECT sections_json FROM audit_expected_sections WHERE job_id=?',
              (audit.get('job_id'),)) if audit.get('job_id') else None
    if not row and audit.get('rerun_of_id'):
        old = one('SELECT job_id FROM audits WHERE id=?', (audit['rerun_of_id'],))
        if old and old.get('job_id'):
            row = one('SELECT sections_json FROM audit_expected_sections WHERE job_id=?',
                      (old['job_id'],))
    try:
        config = json.loads(row['sections_json']) if row else {}
        mapping = config.get('by_filename') or {}
        return mapping.get(audit['filename'], config.get('sections', []))
    except (ValueError, TypeError, KeyError):
        return []


def reconcile_job_sections(job_id):
    """Update derived section findings after asynchronous audits complete.

    Running a second time gives the same result. The original audit revision
    and all unrelated findings remain untouched.
    """
    for audit in all_rows('SELECT * FROM audits WHERE job_id=?', (job_id,)):
        if audit['status'] != 'complete':
            continue
        try:
            blocks = json.loads(audit.get('extraction_json') or '[]')
        except (ValueError, TypeError):
            blocks = []
        if not blocks:
            continue
        expected = _expected_config(audit)
        if not expected:
            continue
        new_findings = _section_findings(blocks, audit.get('course_code') or '', expected)
        with transaction() as db:
            # Only generated section findings are replaced.  Other sections,
            # user policy verdicts and existing review actions are unchanged.
            db.execute("DELETE FROM findings WHERE audit_id=? AND "
                       "(code='course_sections' OR code LIKE 'section_%')",
                       (audit['id'],))
            for f in new_findings:
                db.execute('''INSERT INTO findings(
                        audit_id,requirement_id,code,title,category,status,severity,
                        observed,expected,explanation,source_url,location,confidence,evidence_json)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                    (audit['id'], f['requirement_id'], f['code'], f['title'],
                     f['category'], f['status'], f['severity'], f['observed'],
                     f['expected'], f['explanation'], f['source_url'],
                     f['location'], f['confidence'], f['evidence_json']))
            totals = db.execute("SELECT status,COUNT(*) FROM findings WHERE audit_id=? GROUP BY status",
                                (audit['id'],)).fetchall()
            counts = {status: count for status, count in totals}
            db.execute('''UPDATE audits SET passed=?,warnings=?,failed=?,review=? WHERE id=?''',
                       (counts.get('passed',0), counts.get('warning',0),
                        counts.get('failed',0), counts.get('review',0), audit['id']))


def _docx_image(run, document):
    """Safe embedded raster images, with bounded output and no external links."""
    tags = []
    for blip in run._element.xpath('.//a:blip'):
        rid = blip.get(qn('r:embed'))
        if not rid:
            continue
        part = document.part.related_parts.get(rid)
        if part is None:
            continue
        mime = str(part.content_type or '').lower()
        data = part.blob
        if mime not in ('image/png', 'image/jpeg', 'image/gif', 'image/webp') or len(data) > 2_000_000:
            continue
        if len(tags) >= 4:  # Bound repeated images in a single run.
            break
        b64 = base64.b64encode(data).decode('ascii')
        tags.append(f'<img loading="lazy" alt="Embedded document image" src="data:{mime};base64,{b64}">')
    return ''.join(tags)


def _paragraph(paragraph, document):
    style = str(paragraph.style.name if paragraph.style else '')
    heading = re.match(r'(?i)^heading\s*([1-6])', style)
    is_title = style.lower() in ('title', 'subtitle')
    tag = 'h'+heading.group(1) if heading else 'h1' if is_title else 'p'
    contents = []
    for run in paragraph.runs:
        value = html.escape(run.text or '')
        if run.bold:
            value = '<strong>'+value+'</strong>'
        if run.italic:
            value = '<em>'+value+'</em>'
        if run.underline:
            value = '<u>'+value+'</u>'
        contents.append(value + _docx_image(run, document))
    if not contents:
        contents = [html.escape(paragraph.text or '')]
    return f'<{tag}>{"".join(contents) or "&nbsp;"}</{tag}>'


def _docx_document_html(path, filename):
    doc = Document(path)
    output = []
    output_chars = 0
    for i, part in enumerate(doc.iter_inner_content()):
        if i > 2500:
            output.append('<p>Preview truncated at 2,500 document blocks.</p>')
            break
        if hasattr(part, 'rows'):
            rows = []
            for row in part.rows[:200]:
                cells = []
                for cell in row.cells[:30]:
                    cells.append('<td>'+''.join(_paragraph(p,doc) for p in cell.paragraphs[:50])+'</td>')
                rows.append('<tr>'+''.join(cells)+'</tr>')
            rendered = '<table>'+''.join(rows)+'</table>'
        else:
            rendered = _paragraph(part,doc)
        if output_chars + len(rendered) > 12_000_000:
            output.append('<p>Preview size limit reached. Download the original to view the remaining content.</p>')
            break
        output.append(rendered)
        output_chars += len(rendered)
    label = html.escape(filename)
    css = '''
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
            f'<title>{label}</title><style>{css}</style></head><body>'
            '<div class="notice">DOCX preview: approximate layout. Download the original'
            ' for exact pagination and formatting.</div><main class="page">'
            + ''.join(output) + '</main></body></html>')


def register(app):
    """Attach protected desktop features before the local server begins."""
    from . import main

    @app.on_event('startup')
    def create_section_expectations_table():
        with transaction() as db:
            db.execute('''CREATE TABLE IF NOT EXISTS audit_expected_sections (
                job_id INTEGER PRIMARY KEY REFERENCES audit_jobs(id) ON DELETE CASCADE,
                sections_json TEXT NOT NULL DEFAULT '{}')''')

    @app.post('/api/jobs/{ident}/expected-sections')
    async def set_expected_sections(ident: int, request: Request,
                                    user=Depends(main.current_user)):
        job = one('SELECT id,created_by FROM audit_jobs WHERE id=?', (ident,))
        if not job:
            main.fail('Audit batch was not found',404)
        if user['role'] != 'admin' and job['created_by'] != user['id']:
            main.fail('Only the batch owner or administrator can configure sections',403)
        try:
            config = _sanitize_config(await request.json())
        except (ValueError, TypeError) as exc:
            main.fail(str(exc), 400)
        with transaction() as db:
            db.execute('''INSERT INTO audit_expected_sections(job_id,sections_json)
                VALUES(?,?) ON CONFLICT(job_id) DO UPDATE SET sections_json=excluded.sections_json''',
                (ident, json.dumps(config)))
        reconcile_job_sections(ident)
        return {'ok':True, 'expected_sections':config}

    @app.get('/api/audits/{ident}/original-docx')
    def original_docx_view(ident: int, user=Depends(main.current_user)):
        audit = one('SELECT filename,storage_path,filetype FROM audits WHERE id=?',(ident,))
        if not audit:
            main.fail('Audit not found',404)
        if str(audit['filetype']).lower() != '.docx':
            main.fail('Original document is not a DOCX',400)
        path = main._saved_document_path(audit)
        if not path.is_file():
            main.fail('Original DOCX is missing',404)
        try:
            contents = _docx_document_html(path, audit['filename'])
        except (ValueError, OSError, KeyError, TypeError) as exc:
            main.fail('The original DOCX could not be previewed',422)
        return HTMLResponse(contents, headers={
            'Cache-Control':'private, no-store',
            'X-Content-Type-Options':'nosniff',
            'Content-Security-Policy':("default-src 'none'; style-src 'unsafe-inline'; "
                                       "img-src data:; frame-ancestors 'self'; base-uri 'none'; "
                                       "form-action 'none'")})

    # Schedule reconciliation after the original asynchronous audit run, rather
    # than editing the main audit-processing code. Section expectations that
    # arrive before or after completion are both handled.
    run_original = main.run_job
    def run_with_section_reconciliation(job_id):
        try:
            return run_original(job_id)
        finally:
            reconcile_job_sections(job_id)
    main.run_job = run_with_section_reconciliation

    # Additional table extraction, source-monitor and audit-management features.
    from .quality_extensions import register_quality
    register_quality(app)

    # Reusable instructor-field matching, per-course source checks and portable templates.
    from .academic_extensions import register_academic
    register_academic(app)
