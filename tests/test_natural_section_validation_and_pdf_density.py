"""Regression cases for recognized grading headings, multiline descriptions and PDF sharpness."""
import importlib.util
import json
import re
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]




def blocks(*lines):
    return [{'text':v,'location':f'Page 3, line {i}','page':3,'kind':'paragraph'} for i,v in enumerate(lines,1)]


def audit(lines,course=None,template=None):
    from app.validation import audit_document
    b=blocks(*lines)
    return audit_document({'blocks':b,'text':'\n'.join(lines),'ocr_pages':[]},
                                    [],course=course,template=template,use_ai=False)[1]


def finding_from(lines,heading,aliases=None):
    template={'sections_json':json.dumps([{'heading':heading,'required':True,'mode':'heading',
                                           'alternative_headings': aliases or []}])}
    return audit(lines,template=template)[0]


def test_assessment_grading_policy_counts_as_a_real_heading():
    item=finding_from(['Total Hours:','37.5','Assessment/ Grading Policy',
                       'Assessment Method','Weight of Grade (%)','Exercises & Assignments','40%'],
                      '**GRADING POLICY')
    assert item['status']=='passed',item
    assert item['observed']=='Assessment/ Grading Policy'
    assert item['location']=='Page 3, line 3'


def test_grading_policy_is_not_claimed_from_a_body_sentence():
    item=finding_from(['This course has an assessment/grading policy and students can learn more online.'],
                      '**GRADING POLICY')
    assert item['status']=='failed',item


def test_grading_scale_does_not_count_as_grading_policy_heading():
    item=finding_from(['Grading Scale','A','93–100','Assessment Method'], '**GRADING POLICY')
    assert item['status']=='failed',item


def test_course_description_is_one_natural_section_even_when_pdf_splits_lines():
    section=[
        'Course Description',
        'This course introduces students to fundamental web development concepts',
        'and principles through a combination of readings and hands-on exercises.',
        'The course includes topics related to protocols, file management,',
        'remote access, and file transfer. In addition, students will learn CSS',
        'and HTML, and web forms techniques for accessible sites.',
        'Assessment/ Grading Policy',
        'Exercises & Assignments 40%'
    ]
    reference=' '.join(section[1:6])
    course={'code':'CIS-130','description':reference,'last_verified_at':'2026-12-04',
            'source_url':'https://college.example.edu/'}
    result=audit(section,course=course)
    c=next(item for item in result if item['code']=='catalog_description')
    assert c['status']=='passed',c
    assert c['location']=='Page 3, line 2',c
    assert 'Assessment/ Grading Policy' not in c['observed'],c
    assert 'fundamental web development concepts' in c['observed']


def test_course_description_template_heading_can_be_named_course_description():
    item=finding_from(['Course Description','Students study HTML, CSS and web development.'],
                      '**CATALOG DESCRIPTION (INCLUDING PREREQUISITES):')
    assert item['status']=='passed',item
    assert item['observed']=='Course Description'


def test_pdf_raster_scales_with_target_size_and_density():
    js=(ROOT/'app/static/app.js').read_text()
    backend=(ROOT/'app/main.py').read_text()
    assert 'page_sizes' in backend
    assert 'displayWidth*density/pdfWidth' in js
    assert 'Math.max(2,Math.min(3,window.devicePixelRatio||1))' in js
    assert 'img.style.width=`${displayWidth}px`' in js
    assert '.style.width=`${Math.round(100*p.zoom)}%`' not in js
    assert '12000000' in js
    assert '12_000_000' in backend


def test_wrapped_header_is_excluded_from_body():
    from app.validation import build_natural_sections
    parts=blocks('Catalog Description', '(Including Prerequisites)',
                 'Students learn development concepts.', 'Grading Policy', 'Assignments 40%')
    sections=build_natural_sections(parts,['Catalog Description (Including Prerequisites)',
                                            'Grading Policy'])
    target=next((s for s in sections if s['heading'].startswith('Catalog Description')),None)
    assert target is not None
    assert target['body']=='Students learn development concepts.',target
    assert target['body_location']=='Page 3, line 3'
