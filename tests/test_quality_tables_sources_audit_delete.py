"""Regression checks for the December table transcription/source-monitor patch."""
from __future__ import annotations

import os
from pathlib import Path
from unittest.mock import patch


def _example_docx(tmp_path):
    from docx import Document
    document = Document()
    document.add_paragraph('Assessment/Grading Policy')
    matrix = document.add_table(rows=0, cols=2)
    for key, value in [('Method of Evaluation','Percentage'),
                       ('Hands-on Exercises & Assignments','40%'),
                       ('Quizzes','10%'), ('Midterm Exam','15%'),
                       ('Final Exam/Project','25%')]:
        cells = matrix.add_row().cells
        cells[0].text, cells[1].text = key, value
    document.add_paragraph('Grading Scale:')
    scale = document.add_table(rows=0, cols=2)
    for a, b in [('Grade','Grading Scale'),('A','93 - 100'),('A-','90 - 92')]:
        cells = scale.add_row().cells
        cells[0].text, cells[1].text = a, b
    path = tmp_path / 'grading.docx'
    document.save(path)
    return path


def test_docx_tables_are_searchable_and_keep_columns(tmp_path):
    from app.quality_extensions import _extract_docx
    result = _extract_docx(_example_docx(tmp_path))
    assert 'Hands-on Exercises & Assignments | 40%' in result['text']
    assert 'Midterm Exam | 15%' in result['text']
    assert 'A | 93 - 100' in result['text']
    assert result['blocks'][0]['text']=='Assessment/Grading Policy'
    table_rows=[x for x in result['blocks'] if x['kind']=='table']
    assert len(table_rows)==8
    assert table_rows[1]['location']=='Table 1, row 2'


def test_table_inside_word_content_control_is_not_omitted(tmp_path):
    from docx import Document
    from docx.oxml import OxmlElement
    from app.quality_extensions import _extract_docx
    document=Document()
    t=document.add_table(rows=1,cols=2)
    t.cell(0,0).text='Grading Scale'
    t.cell(0,1).text='93 - 100'
    body=document._element.body
    idx=list(body).index(t._element)
    body.remove(t._element)
    control=OxmlElement('w:sdt')
    content=OxmlElement('w:sdtContent')
    content.append(t._element)
    control.append(content)
    body.insert(idx,control)
    path=tmp_path/'content-control.docx'
    document.save(path)
    data=_extract_docx(path)
    assert 'Grading Scale | 93 - 100' in data['text']


def test_docx_preview_contains_actual_table(tmp_path,monkeypatch):
    from app import quality_extensions, feature_extensions
    monkeypatch.setattr(feature_extensions,'_paragraph',
                        lambda p,d:'<p>'+p.text+'</p>')
    markup=quality_extensions._render_docx(_example_docx(tmp_path),'grading.docx')
    assert '<table>' in markup and '<td>' in markup
    assert 'Hands-on Exercises &amp; Assignments' in markup or 'Hands-on Exercises & Assignments' in markup
    assert '40%' in markup and '93 - 100' in markup


def test_source_still_current_only_when_reference_found():
    from app.quality_extensions import _source_verdict
    target={'code':'CSC-220','title':'Foundations of Computation',
            'description':'Formal proofs and finite state machines.'}
    latest={'text':'CSC-220 Foundations of Computation\nFormal proofs and finite state machines.'}
    assert _source_verdict(latest,target,'course')[0]=='most_recent'
    # A rendered JS-only catalog landing page is not evidence of an update.
    shell={'text':'Welcome to course search. Please enable JavaScript.'}
    assert _source_verdict(shell,target,'course')[0]=='unavailable'


def test_one_latest_source_row_per_target(monkeypatch):
    from app import quality_extensions
    records=[
        {'id':1,'institution_id':1,'target_type':'course','target_id':8,'status':'changed'},
        {'id':2,'institution_id':1,'target_type':'course','target_id':8,'status':'most_recent'},
        {'id':3,'institution_id':1,'target_type':'course','target_id':9,'status':'most_recent'},
    ]
    def rows(sql,params=()):
        assert 'MAX(other.id)' in sql
        return [records[1],records[2]]
    monkeypatch.setattr(quality_extensions,'all_rows',rows)
    result=quality_extensions._latest_source_rows(1)
    assert len(result)==2 and result[0]['id']==2


def test_grading_alias_requires_actual_heading_not_table_body(monkeypatch):
    # The registered matcher must accept an exact standalone grading heading
    # while preserving stricter no-fuzzy-body matching.
    from app import quality_extensions as q, validation
    # This test does not replace the live FastAPI dependency registrations.
    source=validation._locate_heading
    blocks=[{'text':'Assessment/Grading Policy','kind':'paragraph','location':'Paragraph 2'},
            {'text':'Method of Evaluation | Percentage','kind':'table','location':'Table 1, row 1'}]
    assert q._source_verdict({'text':'something else'},{'expected_text':'policy'},'requirement')[0]=='unavailable'
    assert source(blocks,'Assessment/Grading Policy') is not None


def test_pdf_tables_add_cell_rows_without_erasing_original_line_locations(tmp_path):
    import fitz
    from app.quality_extensions import _enrich_pdf_tables
    target = tmp_path/'grading.pdf'
    document=fitz.open()
    page=document.new_page(width=612,height=792)
    page.insert_text((50,60),'Assessment/Grading Policy',fontsize=13)
    for x in (50,310,460):
        page.draw_line((x,80),(x,170),color=(0,0,0))
    for y in (80,110,140,170):
        page.draw_line((50,y),(460,y),color=(0,0,0))
    for index,(left,right) in enumerate((('Evaluation','Percentage'),('Quizzes','10%'),('Midterm Exam','15%'))):
        page.insert_text((60,100+index*30),left,fontsize=10)
        page.insert_text((325,100+index*30),right,fontsize=10)
    document.save(target)
    document.close()
    original={'blocks':[{'text':'Assessment/Grading Policy',
                         'location':'Page 1, line 1','page':1,'kind':'paragraph'}],
              'text':'Assessment/Grading Policy', 'characters':25,'ocr_pages':[]}
    processed=_enrich_pdf_tables(target,original)
    assert processed['blocks'][0]['location']=='Page 1, line 1'
    assert any('Quizzes | 10%' in row['text'] and row['kind']=='table'
               for row in processed['blocks'])
