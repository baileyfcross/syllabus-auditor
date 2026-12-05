"""Zero-or-more heading wildcard semantics and regression tests."""
import json
import pytest
from app.validation import _wildcard_pattern, _locate_heading, _check_text, audit_document


def blocks(*lines):
    return [{'text':s, 'location':f'Page 1, line {i}', 'page':1,
             'kind':'paragraph'} for i,s in enumerate(lines,1)]


@pytest.mark.parametrize('pattern,heading',[
    ('Textbook *', 'Textbook'),
    ('Textbook *', 'Textbook:'),
    ('Textbook *', 'Textbook Materials'),
    ('Textbook *', 'Textbook Materials and Resources'),
    ('Grading *', 'Grading'),
    ('Grading *', 'Grading Policy'),
    ('Grading *', 'Grading Policy and Assessment Rubric'),
    ('Student **', 'Student'),
    ('Student **', 'Student Materials'),
    ('Student **', 'Student Materials and Textbooks'),
    ('Student *', 'Student Materials and Textbooks'),
    ('Grading * Policy', 'Grading Policy'),
    ('Grading * Policy', 'Grading Assessment Policy'),
    ('Grading * Policy', 'Grading and Assessment of Student Learning Policy'),
    ('Course * Requirements *', 'Course Requirements'),
    ('Course * Requirements *', 'Course Materials and Requirements for Lab Safety'),
])
def test_kleene_zero_or_more(pattern,heading):
    found = _locate_heading(blocks(heading), pattern)
    assert found and found['text']==heading, (pattern,heading,found)
    assert found['location']=='Page 1, line 1'


@pytest.mark.parametrize('pattern,heading',[
    ('Textbook *','Required Textbook'),
    ('Textbook *','Textbooks'),
    ('Textbook *','Textbookish'),
    ('Grading * Policy','Grading Rubric'),
    ('Grading * Policy','Course Grading Policy'),
    ('Student **','Nonstudent Materials'),
    ('Student *','Our Student Materials are described below.'),
    ('Textbook *','The textbook is in the library.'),
])
def test_no_unrelated_heading_or_body_match(pattern,heading):
    assert _locate_heading(blocks(heading),pattern) is None


def test_exact_heading_remains_exact_without_wildcard():
    assert _locate_heading(blocks('Textbook'),'Textbook')
    assert _locate_heading(blocks('Textbook Materials'),'Textbook') is None


def test_table_rows_are_not_section_headings():
    row={'text':'Textbook Materials | Required reading',
         'location':'Table row 1','kind':'table','page':None}
    assert _locate_heading([row],'Textbook *') is None


def test_wildcards_require_standalone_star_and_explicit_word():
    assert _wildcard_pattern('Textbook *') == ('textbook','*')
    assert _wildcard_pattern('Student **') == ('student','*')
    assert _wildcard_pattern('Textbook * *') == ('textbook','*')
    assert _wildcard_pattern('Textbook*') is None
    assert _wildcard_pattern('*') is None
    assert _wildcard_pattern('**GRADING POLICY') is None


def test_literal_alias_is_accepted_when_kleene_primary_does_not_match():
    found = _locate_heading(blocks('Required Learning Materials'),
                            'Textbook *', ['Required Learning Materials'])
    assert found and found['alias_match']


def test_template_and_present_rule_use_kleene_star():
    for mode in ['heading','present']:
        template={'sections_json':json.dumps([{
            'heading':'Textbook *','required':True,'mode':mode}])}
        observed=blocks('Textbook')
        _,findings=audit_document({'blocks':observed,'text':'Textbook','ocr_pages':[]},[],
                                  template=template,use_ai=False)
        matched=next(f for f in findings if f['category']=='template')
        assert matched['status']=='passed',matched
        assert matched['observed']=='Textbook'


def test_policy_heading_mode_uses_kleene_star():
    f=_check_text('Grading *','','heading',blocks('Grading'),
                  'warning','policy',use_ai=False)
    assert f['status']=='passed'


def test_earliest_match_preserves_location():
    found=_locate_heading(blocks('Textbook', 'Textbook Materials'),'Textbook *')
    assert found and found['location']=='Page 1, line 1'
