"""Regression coverage for headings followed by inline explanatory text.

These checks use the actual configured headings, including the institution's
bold-decorated template headings and Kleene-star wildcard forms.
"""
import json
import pytest
from app.validation import _locate_heading, _check_text, audit_document


def blocks(*lines):
    return [{'text':text, 'location':f'Page 3, line {i}',
             'page':3, 'kind':'paragraph'} for i,text in enumerate(lines,1)]


@pytest.mark.parametrize('heading',["**GRADING POLICY", "Grading Policy", "Grading *"])
def test_screenshot_heading_is_found_as_a_printed_heading(heading):
    original='Grading Policy: Your final grade will be based upon a variety of sources. These sources'
    match=_locate_heading(blocks(original),heading)
    assert match is not None
    assert match['location']=='Page 3, line 1'
    assert match['text']==original
    assert match['score']>=.94


def test_full_audit_passes_screenshot_with_bold_template_heading():
    original='Grading Policy: Your final grade will be based upon a variety of sources. These sources'
    sample=blocks('Student Learning Outcomes',original,'Evaluation Method Composition Percentage')
    template={'sections_json':json.dumps([{'heading':'**GRADING POLICY',
                                         'required':True, 'mode':'heading'}])}
    _,findings=audit_document({'blocks':sample, 'text':'\n'.join(x['text'] for x in sample),
                               'ocr_pages':[]},[],template=template,use_ai=False)
    result=next(f for f in findings if f['category']=='template')
    assert result['status']=='passed',result
    assert result['location']=='Page 3, line 2'
    assert result['observed']==original


def test_long_explanation_does_not_disqualify_the_heading():
    original='Grading Policy: '+('This course evaluates your performance using quizzes, exams, and applied laboratory activities. '*8)
    assert len(original)>500
    match=_locate_heading(blocks(original),'**GRADING POLICY')
    assert match and match['text']==original.strip()


@pytest.mark.parametrize('configured,actual',[
    ('Textbook *','Textbook: Required books are listed in the learning management system.'),
    ('Textbook *','Textbook Materials: The available books are listed below.'),
    ('Grading *','Grading Policy: Your grade comes from several sources.'),
    ('Grading * Policy','Grading Policy: See the following table.'),
    ('Grading * Policy','Grading Assessment Policy: The evaluation methods are summarized below.'),
    ('Attendance Statement','Attendance Statement: Students are expected to attend regularly.'),
])
def test_inline_label_supports_other_headings_and_kleene_stars(configured,actual):
    match=_locate_heading(blocks(actual),configured)
    assert match and match['text']==actual,(configured,actual,match)


def test_alias_can_match_an_inline_label():
    original='Assessment/Grading Policy: Quizzes, projects and attendance make up your grade.'
    match=_locate_heading(blocks(original),'Grading Rules',['Assessment/Grading Policy'])
    assert match and match['alias_match'] and match['text']==original


@pytest.mark.parametrize('configured,actual',[
    ('Grading Policy','Before the Grading Policy: See the following handout.'),
    ('Grading Policy','Our grading policy can be found here: See the following handout.'),
    ('Grading Policy','Grading Rubric: Your final grade is made up of a variety of sources.'),
    ('Textbook *','Required Textbook: Read chapters 1 through 4.'),
    ('Textbook *','Textbooks: Required readings are listed below.'),
])
def test_different_and_prose_labels_do_not_match(configured,actual):
    assert _locate_heading(blocks(actual),configured) is None


def test_table_row_does_not_claim_to_be_an_inline_heading():
    row={'text':'Grading Policy: homework 10% | Exams 90%',
         'location':'Table row 3','page':None,'kind':'table'}
    assert _locate_heading([row],'Grading Policy') is None
    assert _locate_heading([row],'Grading *') is None


def test_heading_only_without_colon_still_works():
    assert _locate_heading(blocks('Grading Policy'),'**GRADING POLICY')
    assert _locate_heading(blocks('Grading Policy:'),'**GRADING POLICY')


def test_presence_wildcard_with_inline_body():
    f=_check_text('Grading *','','present',blocks('Grading Policy: Homework makes up 20%.'),
                  'warning','template',use_ai=False)
    assert f['status']=='passed'
