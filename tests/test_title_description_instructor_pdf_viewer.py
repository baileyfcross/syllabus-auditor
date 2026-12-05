"""Regressions for course-title evidence, section deduplication and embedded PDF viewing."""
from __future__ import annotations
import json
from pathlib import Path


def blocks(*lines):
    return [{'text':line,'location':f'Page 1, line {i}', 'page':1,'kind':'paragraph'}
            for i,line in enumerate(lines,1)]


def run(lines,course=None,template=None):
    from app.validation import audit_document
    data=blocks(*lines)
    return audit_document({'blocks':data,'text':'\n'.join(lines),'ocr_pages':[]}, [],course=course,template=template,use_ai=False)[1]


def test_comma_after_identifier_exposes_actual_different_title():
    course={'code':'CIS-130','title':'Foundations of the Internet',
            'last_verified_at':'2026-12-03','source_url':'https://college.example.edu/cis130'}
    findings=run(['FALL 2026','CIS 130, Fundamentals of the Internet',
                  'Instructor: Harrison Russell','Catalog Description:'],course=course)
    title=next(x for x in findings if x['code']=='catalog_title')
    assert title['status']=='review',title
    assert title['expected']=='Foundations of the Internet'
    assert title['observed']=='Fundamentals of the Internet'
    assert title['location']=='Page 1, line 2'
    assert 'wording differs' in title['explanation']
    assert next(x for x in findings if x['code']=='catalog_course_number')['status']=='passed'


def test_identical_title_after_comma_passes_when_verified():
    course={'code':'CIS-130','title':'Fundamentals of the Internet','last_verified_at':'2026-11-29'}
    f=run(['CIS 130, Fundamentals of the Internet'],course=course)
    title=next(x for x in f if x['code']=='catalog_title')
    assert title['status']=='passed' and title['observed']=='Fundamentals of the Internet'


def test_filled_in_instructor_label_is_valid_structural_evidence():
    template={'sections_json':json.dumps([{'heading':'INSTRUCTOR: [ ]','required':True,'mode':'heading'}])}
    f=run(['CIS 130, Fundamentals of the Internet','Instructor: Harrison Russell'],template=template)
    matched=next(x for x in f if x['category']=='template')
    assert matched['status']=='passed',matched
    assert matched['observed']=='Instructor: Harrison Russell'
    assert matched['location']=='Page 1, line 2'


def test_instructor_name_mentioned_in_body_is_not_heading():
    template={'sections_json':json.dumps([{'heading':'INSTRUCTOR: [ ]','required':True,'mode':'heading'}])}
    f=run(['Your instructor Harrison Russell will be available for help.'],template=template)
    assert f[0]['status']=='failed',f[0]
    assert not f[0]['observed']


def test_catalog_description_appears_once_when_course_reference_exists():
    course={'code':'CIS-130','description':'Official detailed course description that appears here.',
            'last_verified_at':'2026-11-25'}
    sections=[{'heading':'**CATALOG DESCRIPTION (INCLUDING PREREQUISITES):','required':True,'mode':'heading'},
              {'heading':'INSTRUCTOR: [ ]','required':True,'mode':'heading'}]
    template={'sections_json':json.dumps(sections)}
    f=run(['CIS 130, Fundamentals of the Internet','Instructor: Harrison Russell',
           'Catalog Description:','Official detailed course description that appears here.'],
          course=course,template=template)
    descriptions=[x for x in f if x['code']=='catalog_description' or 'catalog_description' in x['code']]
    assert len(descriptions)==1,descriptions
    assert descriptions[0]['category']=='catalog'
    assert next(x for x in f if x['code'].startswith('template_instructor'))['status']=='passed'


def test_template_description_still_required_without_catalog_reference():
    template={'sections_json':json.dumps([{'heading':'CATALOG DESCRIPTION (INCLUDING PREREQUISITES)',
                                          'required':True,'mode':'heading'}])}
    f=run(['This syllabus does not include any catalog description'],template=template)
    assert len(f)==1 and f[0]['category']=='template'


def test_pdf_preview_requires_auth_and_renders_original_page(tmp_path):
    """Use a fresh process so the API's environment-scoped database is isolated."""
    import os, subprocess, sys, textwrap
    root=Path(__file__).resolve().parents[1]
    snippet=r'''
from pathlib import Path
import fitz
from fastapi.testclient import TestClient
from app.main import app, TOKEN_FILE
from app.database import execute, now
from app.config import UPLOAD_DIR
with TestClient(app) as client:
    token=TOKEN_FILE.read_text().strip()
    r=client.post('/api/setup',json={'token':token,'username':'preview-user','password':'test-password-1234567'})
    assert r.status_code==200,r.text
    signed=client.post('/api/login',json={'username':'preview-user','password':'test-password-1234567'})
    assert signed.status_code==200,signed.text
    user=signed.json()['id']
    created=client.post('/api/institutions',json={'name':'PDF preview example'},headers={'X-CSRF-Token':signed.json()['csrf']})
    assert created.status_code==200,created.text
    institution=created.json()['id']
    document=fitz.open()
    page=document.new_page()
    page.insert_text((75,75),'Original confidential syllabus PDF')
    raw=document.tobytes();document.close()
    path=UPLOAD_DIR/'pdf-preview-test-original.pdf';path.write_bytes(raw)
    aid=execute('INSERT INTO audits(institution_id,filename,storage_path,filetype,academic_year,created_at,created_by,status) VALUES(?,?,?,?,?,?,?,?)',
        (institution,'original.pdf',str(path),'.pdf','2026-2027',now(),user,'complete'))
    anonymous=TestClient(app)
    assert anonymous.get(f'/api/audits/{aid}/original-pdf').status_code==401
    assert anonymous.get(f'/api/audits/{aid}/original-pdf/1').status_code==401
    info=client.get(f'/api/audits/{aid}/original-pdf')
    assert info.status_code==200 and info.json()['pages']==1,info.text
    image=client.get(f'/api/audits/{aid}/original-pdf/1')
    assert image.status_code==200 and image.headers['content-type']=='image/png' and image.content.startswith(b'\x89PNG')
    assert client.get(f'/api/audits/{aid}/original-pdf/2').status_code==404
    assert client.get(f'/api/audits/{aid}/original-pdf/1?zoom=100').status_code==400
    # Path traversal via a tampered stored-document record must not be accepted.
    execute('UPDATE audits SET storage_path=? WHERE id=?',('/tmp/unrelated.pdf',aid))
    assert client.get(f'/api/audits/{aid}/original-pdf').status_code==409
'''
    env=os.environ.copy()
    env['SA_DATA_DIR']=str(tmp_path)
    env['SA_HOST']='127.0.0.1'
    env.pop('SA_DESKTOP_BOOTSTRAP_SECRET',None)
    result=subprocess.run([sys.executable,'-c',textwrap.dedent(snippet)],cwd=root,env=env,
                          capture_output=True,text=True,timeout=45)
    assert result.returncode==0,result.stdout+'\n'+result.stderr


def test_pdf_viewer_uses_local_api_not_external_browser():
    js=(Path(__file__).resolve().parents[1]/'app/static/app.js').read_text(encoding='utf-8')
    assert 'function showOriginalPdfPage()' in js
    assert 'async function openOriginalPdfViewer(id)' in js
    assert "return openOriginalPdfViewer(id)" in js
    assert "window.open(`/api/audits/${id}/document`" not in js
