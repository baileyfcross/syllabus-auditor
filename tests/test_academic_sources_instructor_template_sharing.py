"""Regression tests for general instructor fields, course-specific source checks, templates.

Run from the Syllabus Auditor repository root:
python -m pytest tests/test_academic_sources_instructor_template_sharing.py -q
Tests use local fixtures, never access an institution site or make network calls.
"""
from __future__ import annotations

import io
import json
from zipfile import ZipFile

import pytest
from docx import Document
from app import academic_extensions as ext
from app import validation


def blocks(*lines):
    return [{'text':line,'location':f'Page 1, line {i}',
             'page':1,'kind':'paragraph'} for i,line in enumerate(lines,1)]


@pytest.fixture
def fields():
    # Restore global functions, so this unit test does not change other tests.
    orig_heading=validation._locate_heading
    orig_inst=validation._locate_instructor_field
    ext._install_field_matching()
    yield
    validation._locate_heading=orig_heading
    validation._locate_instructor_field=orig_inst


@pytest.mark.parametrize('source',[
    'Instructor: Madonna Millerschin | e-mail: m.h.millerschin@sunyocc.edu | cell: 315.289.4384',
    'Course Instructor: Prof. Chris Cunningham',
    'Professor: Dr. Jane Doe',
    'Instructor Name: Harrison Russell',
    'Instructor - Mary Smith',
])
def test_structural_instructor_fields_pass_and_anchor(fields,source):
    finding=validation._check_text('INSTRUCTOR: [ ]','','heading',
                                   blocks('COURSE 230',source),'warning','template')
    assert finding['status']=='passed',finding
    assert finding['location']=='Page 1, line 2'
    assert finding['observed']==source


def test_name_and_contact_are_separate(fields):
    text='Instructor: Madonna Millerschin | e-mail: m.h.millerschin@sunyocc.edu | cell: 315.289.4384'
    got=ext._locate_labeled_value(blocks(text),ext.INSTRUCTOR_LABELS,require_person=True)
    assert got['parsed_value']=='Madonna Millerschin'
    assert got['text']==text


def test_following_paragraph_value(fields):
    got=validation._check_text('INSTRUCTOR: [ ]','','heading',
        blocks('Course Instructor:','Dr. Avery Jones'),'warning','template')
    assert got['status']=='passed'
    assert got['location']=='Page 1, line 1'


@pytest.mark.parametrize('source',[
    'The instructor will be available for consultation.',
    'Instructor: TBD',
    'Instructor: ',
    'Instructor: professor name here',
    'Student Instructor: Jane Smith',
    'Instructor Email: jane@example.com',
])
def test_missing_or_unrelated_instructor_does_not_pass(fields,source):
    finding=validation._check_text('INSTRUCTOR: [ ]','','heading',
            blocks(source),'warning','template')
    assert finding['status']=='failed',finding


def test_other_label_placeholders_use_reusable_parser(fields):
    finding=validation._check_text('Coordinator: [ ]','','heading',
        blocks('Coordinator: Elizabeth Smith'),'warning','template')
    assert finding['status']=='passed',finding


def test_existing_wildcards_remain_supported(fields):
    for expected, actual in [('Grading *','Grading Rubric'),
                             ('Student **','Student Materials and Textbooks')]:
        finding=validation._check_text(expected,'','heading',blocks(actual),
                                       'warning','template')
        assert finding['status']=='passed',finding


def test_changed_vs_unchanged_from_specific_course_description():
    expected='A course that surveys principles and methodology of computational logic.'
    course={'code':'CSC-220','description':expected}
    item={'code':'CSC-220','title':'Foundations of Computation','description':expected}
    assert ext._compare_course(item,course)[0]=='most_recent'
    changed={**item,'description':'A significantly revised course covering different programming topics.'}
    assert ext._compare_course(changed,course)[0]=='changed'
    assert ext._compare_course({**item,'description':''},course)[0]=='unavailable'


def test_source_catalog_crawl_requires_exact_course_and_follows_detail(monkeypatch):
    from app import sources,catalog_bulk
    listing='https://catalog.sunyocc.edu/content.php?catoid=15&navoid=755'
    detail='https://catalog.sunyocc.edu/preview_course_nopop.php?catoid=15&coid=1001'
    unrelated='https://catalog.sunyocc.edu/preview_course_nopop.php?catoid=15&coid=1002'
    pages={
        listing:{'url':listing,'text':'Find courses\nCIS 130 - Web Technology\n',
                 'links':[{'url':unrelated,'label':'CSC 220 - Other course'},
                          {'url':detail,'label':'CIS 130 - Web Technology'}]},
        detail:{'url':detail,'text':'CIS 130 - Web Technology\n'
                'Study web technologies, HTML, CSS, and programming basics in detail.', 'links':[]},
        unrelated:{'url':unrelated,'text':'CSC 220 - Other course\n'
                   'This description should never be used for the requested class.', 'links':[]},
    }
    monkeypatch.setattr(sources,'validate_url',lambda url, inst: True)
    visited=[]
    def fake_fetch(url,inst):
        visited.append(url)
        return pages[url]
    monkeypatch.setattr(sources,'fetch_source',fake_fetch)
    monkeypatch.setattr(catalog_bulk,'_acalog_urls',lambda *args:[])
    monkeypatch.setattr(catalog_bulk,'_acalog_pagination_urls',lambda *args:[])
    item, err=ext._discover_catalog_course({'id':1},
                                            {'source_url':listing,'code':'CIS-130'})
    assert item and item['code']=='CIS-130'
    assert item['source_url']==detail
    assert detail in visited
    assert 'HTML, CSS' in item['description']


def test_shared_export_preserves_saved_template_and_requirements(tmp_path):
    source=tmp_path/'master.docx'
    word=Document();word.add_heading('Grading Policy');word.save(source)
    sections=[{'heading':'GRADING *','required':True,'mode':'heading',
              'alternative_headings':['Assessment Policy'],'sample':'',
              'expected_text':'','location':'Paragraph 1'}]
    template={'name':'CSC 220 Faculty Template','academic_year':'2026-2027',
              'notes':'Shared departmental template','sections_json':json.dumps(sections)}
    policies=[{'name':'Academic Dishonesty','category':'policy',
               'mode':'exact','severity':'critical','expected_text':'Example approved wording',
               'variants_json':'[]','keywords':'','effective_from':'',
               'effective_to':'','department':'CSC'}]
    data=ext._export_bundle(template,source,policies)
    with ZipFile(io.BytesIO(data)) as z:
        assert set(z.namelist())=={'template.json','master.docx','SHARING_README.txt'}
        assert z.read('master.docx')==source.read_bytes()
        metadata=json.loads(z.read('template.json'))
        assert metadata['template']['sections'][0]['alternative_headings']==['Assessment Policy']
        assert len(metadata['linked_requirements'])==1
    imported,got_sections,got_policies,suffix,document=ext._unpack_template_bundle(data)
    assert suffix=='.docx'
    assert document==source.read_bytes()
    assert imported['name']==template['name']
    assert got_sections[0]['heading']=='GRADING *'
    assert got_policies[0]['name']=='Academic Dishonesty'


def test_invalid_shared_template_zip_is_rejected():
    with pytest.raises(ValueError,match='shared template'):
        ext._unpack_template_bundle(b'not a zip file')
