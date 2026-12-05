"""Word-level Kleene-star heading matching before and after explicit terms."""
import json
import pytest
from app.validation import _wildcard_pattern, _locate_heading, _check_text, audit_document


def blocks(*rows, kind='paragraph'):
    return [{'text':row, 'location':f'Page 2, line {i}',
             'kind':kind, 'page':2} for i,row in enumerate(rows,1)]


@pytest.mark.parametrize('pattern,printed', [
    ('* Textbook *', 'Textbook'),
    ('* Textbook *', 'Required Textbook'),
    ('* Textbook *', 'Recommended Textbook and Materials'),
    ('* Textbook', 'Textbook'),
    ('* Textbook', 'Required Textbook'),
    ('Textbook *', 'Textbook'),
    ('Textbook *', 'Textbook Materials'),
    ('* Grading * Policy', 'Grading Policy'),
    ('* Grading * Policy', 'Assessment Grading and Evaluation Policy'),
    ('* Course * Policy *', 'Course Policy'),
    ('* Course * Policy *', 'Required Course Safety Policy and Procedures'),
    ('** Textbook **', 'Recommended Textbook and Materials'),
    ('* Student **', 'Student'),
    ('* Student **', 'Required Student Resources and Materials'),
])
def test_leading_middle_and_trailing_kleene_stars(pattern, printed):
    found = _locate_heading(blocks(printed), pattern)
    assert found and found['text'] == printed and found['location']=='Page 2, line 1'


@pytest.mark.parametrize('configured,printed', [
    ('* Textbook *', 'Textbooks'),
    ('* Textbook *', 'Textbookish'),
    ('* Textbook *', 'TextbookRequirement'),
    ('* Grading * Policy', 'Assessment Grading Rubric'),
    ('* Grading Policy', 'Required Grading Policies'),
    ('* Textbook *', 'The textbook is available in the library.'),
    ('* Textbook *', 'Students should bring their Textbook'),
    ('* Textbook *', 'Read the Required Textbook before class.'),
])
def test_literal_word_boundaries_and_no_body_prose(configured, printed):
    assert _locate_heading(blocks(printed), configured) is None


def test_pattern_parser_keeps_leading_stars_but_not_decorative_markdown():
    assert _wildcard_pattern('* Textbook *') == ('*', 'textbook', '*')
    assert _wildcard_pattern('* Grading * Policy') == ('*', 'grading', '*', 'policy')
    assert _wildcard_pattern('** Textbook **') == ('*', 'textbook', '*')
    assert _wildcard_pattern('*') is None
    assert _wildcard_pattern('***') is None
    assert _wildcard_pattern('* *') is None
    assert _wildcard_pattern('**GRADING POLICY') is None
    assert _wildcard_pattern('Textbook*') is None


def test_prefix_glob_matches_heading_followed_by_inline_body():
    printed='Recommended Textbook and Materials: Required reading includes five chapters of this course handbook.'
    match=_locate_heading(blocks(printed),'* Textbook *')
    assert match and match['text']==printed and match['location']=='Page 2, line 1'


def test_word_case_does_not_change_matching_of_explicit_heading():
    text='recommended textbook and materials'
    assert _locate_heading(blocks(text,kind='heading'), '* TEXTBOOK *')


def test_wildcard_does_not_match_table_cell_or_other_document_prose():
    assert not _locate_heading(blocks('Required Textbook | Provided by the library',kind='table'), '* Textbook *')
    assert not _locate_heading(blocks('The Required Textbook for this course is listed below.'), '* Textbook *')


def test_literal_headings_remain_literal_and_previous_wildcards_work():
    assert _locate_heading(blocks('Textbook'),'Textbook')
    assert _locate_heading(blocks('Textbook Materials'),'Textbook') is None
    assert _locate_heading(blocks('Textbook Materials'),'Textbook *')
    assert _locate_heading(blocks('Grading Policy: Your final grade is based on exams.'),'**GRADING POLICY')


def test_alias_and_presence_rule_use_prefix_star():
    printed=blocks('Recommended Textbook and Materials')
    found=_locate_heading(printed,'Course Materials',['* Textbook *'])
    assert found and found['alias_match'] is True
    finding=_check_text('* Textbook *','', 'present',printed,'warning','template',use_ai=False)
    assert finding['status']=='passed'


def test_full_template_audit_preserves_location_and_passes():
    section={'heading':'* Textbook *', 'required':True, 'mode':'heading'}
    doc=blocks('Student Learning Outcomes', 'Recommended Textbook and Materials')
    extracted={'blocks':doc,'text':'\n'.join(b['text'] for b in doc),'ocr_pages':[]}
    _, results=audit_document(extracted,[], template={'sections_json':json.dumps([section])},use_ai=False)
    r=next(f for f in results if f['category']=='template')
    assert r['status']=='passed' and r['location']=='Page 2, line 2'
    assert r['observed']=='Recommended Textbook and Materials'
