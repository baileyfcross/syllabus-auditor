"""Regression tests for optional course sections, heading wildcards, DOCX preview.

Run from the Syllabus Auditor project root after copying the patch into place:
    python -m pytest tests/test_sections_wildcards_docx.py -q
"""
from __future__ import annotations

import json

from docx import Document
from app.validation import (
    _check_course_title, _locate_heading, _section_findings,
    audit_document, detect_course_sections,
)
from app.feature_extensions import _section_list, _sanitize_config, _docx_document_html


def blocks(*lines):
    return [dict(text=line, location=f'Page 1, line {i}', page=1, kind='paragraph')
            for i, line in enumerate(lines,1)]


def test_section_suffixes_with_or_without_separators():
    b=blocks('ADS 171-301 | ARCHITECTURAL CAD 1',
             'ADS171-302 | Architectural CAD 1',
             'Instructor: Minh Lam')
    assert detect_course_sections(b,'ADS-171') == {
        '301':'Page 1, line 1', '302':'Page 1, line 2'
    }


def test_one_syllabus_multiple_sections():
    b=blocks('ADS-171-301/302 - Architectural CAD I')
    found=detect_course_sections(b,'ADS-171')
    assert set(found)=={'301','302'}


def test_explicit_section_label_requires_a_course_heading():
    b=blocks('ADS 171 Architectural CAD I','Sections: 301 and 302')
    assert set(detect_course_sections(b,'ADS-171'))=={'301','302'}
    assert detect_course_sections(blocks('Sections: 301 and 302'), 'ADS-171')=={}


def test_non_sections_do_not_count():
    b=blocks('ADS 171 Architectural CAD I','3 credits, Fall 2026','Room 301','Phone: 315-391-1052')
    assert detect_course_sections(b,'ADS-171')=={}
    assert _section_findings(b,'ADS-171')==[]


def test_mismatched_other_course_not_counted():
    assert detect_course_sections(blocks('ADS 172-301 CAD II'), 'ADS-171') == {}


def test_section_expected_pass_or_missing():
    b=blocks('ADS171-301 | Architectural CAD I','ADS171-302 | Architectural CAD I')
    findings=_section_findings(b,'ADS-171',['301','302','303'])
    assert [(f['code'],f['status']) for f in findings] == [
        ('course_sections','passed'),
        ('section_301','passed'),('section_302','passed'),('section_303','failed')
    ]
    assert findings[-1]['observed']=='Missing'
    assert 'Missing' in findings[-1]['title']


def test_optional_when_not_requested():
    b=blocks('ADS171 Architectural CAD I')
    assert _section_findings(b,'ADS-171',None)==[]


def test_wildcards_count_significant_words_not_connectors():
    b=blocks('Grading Policy','Student Materials','Student Materials and Textbooks')
    assert _locate_heading(b,'Grading *')['text']=='Grading Policy'
    assert _locate_heading(b,'Student **')['text']=='Student Materials'
    b2=blocks('Student Materials and Textbooks')
    assert _locate_heading(b2,'Student **')['text']=='Student Materials and Textbooks'
    assert _locate_heading(b2,'Student *')['text']=='Student Materials and Textbooks'


def test_wildcards_reject_body_mentions_and_partial_prefixes():
    b=blocks('Our Grading Policy is described in the following paragraph.',
             'General Student Materials and Textbooks')
    assert _locate_heading(b,'Grading *') is None
    assert _locate_heading(b,'Student **') is None


def test_wildcard_heading_passes_in_template_audit():
    sections=[{'heading':'Grading *','mode':'heading','required':True},
              {'heading':'Student **','mode':'heading','required':True}]
    b=blocks('Grading Rubric','Student Materials and Textbooks')
    _,findings=audit_document({'blocks':b,'text':'\n'.join(x['text'] for x in b),'ocr_pages':[]},
                              [],template={'sections_json':json.dumps(sections)},use_ai=False)
    assert [f['status'] for f in findings if f['category']=='template']==['passed','passed']


def test_section_suffix_is_not_catalog_course_title():
    b=blocks('ADS 171-301 | ARCHITECTURAL CAD 1',
             'ADS171-302 | ARCHITECTURAL CAD 1')
    course={'code':'ADS-171','title':'Architectural CAD I','last_verified_at':'2026-12-01'}
    finding=_check_course_title(course['title'],b,course=course)
    assert finding['status']=='passed',finding
    assert finding['observed']=='ARCHITECTURAL CAD 1'
    assert '301' not in finding['observed']


def test_expected_section_config_validation():
    assert _section_list('301, 302; 302')==['301','302']
    assert _sanitize_config({'sections':'301','by_filename':{'ADS171-302.docx':'302'}})=={
        'sections':['301'],'by_filename':{'ADS171-302.docx':['302']}
    }
    import pytest
    with pytest.raises(ValueError):_section_list('301, 33')
    with pytest.raises(ValueError):_section_list('301, 2026')


def test_docx_preview_preserves_text_tables_and_escapes_script(tmp_path):
    doc=Document()
    doc.add_heading('Architectural CAD I',0)
    doc.add_paragraph('Instructor: <script>alert(1)</script>')
    table=doc.add_table(rows=1,cols=2)
    table.cell(0,0).text='Section 301'
    table.cell(0,1).text='Section 302'
    path=tmp_path/'test.docx';doc.save(path)
    page=_docx_document_html(path,'test.docx')
    assert 'Architectural CAD I' in page
    assert 'Section 301' in page and 'Section 302' in page
    assert '<script>alert(1)</script>' not in page
    assert '&lt;script&gt;' in page
    assert '<table>' in page


def test_previous_course_instructor_fix_is_preserved():
    b=blocks('ADS171-301 | Architectural CAD I',
             'Course Instructor: Prof. Chris Cunningham')
    matched=_locate_heading(b,'INSTRUCTOR: [ ]')
    assert matched is not None
    assert matched['location']=='Page 1, line 2'
    assert matched['text']=='Course Instructor: Prof. Chris Cunningham'


def test_course_identifier_keeps_three_digit_base_number():
    from app.validation import _course_identifier_findings
    b=blocks('ADS171-301 | ARCHITECTURAL CAD I')
    result=_course_identifier_findings({'code':'ADS-171'},b)
    assert [item['status'] for item in result]==['passed','passed']
    assert result[1]['observed']=='171'
