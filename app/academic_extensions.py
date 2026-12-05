"""Syllabus Auditor: reusable field validation, course-specific monitoring, template sharing.

Additive registration for the existing desktop development app. No source-code
installer, database schema replacement, paid API, or remote AI dependency.
"""
from __future__ import annotations

import io
import json
import re
import secrets
import threading
import zipfile
from collections import deque
from pathlib import Path
from urllib.parse import urlencode, urlsplit, urlunsplit, urldefrag

from fastapi import Depends, Request, UploadFile, File, Form
from fastapi.responses import Response

from .database import all_rows, one, now, transaction

INSTRUCTOR_LABELS = {
    'instructor', 'instructor name', 'name of instructor', 'course instructor',
    'instructor of record', 'professor', 'course professor', 'faculty instructor',
    'faculty member', 'instructors', 'instructor s', 'teaching faculty',
}
EMPTY_VALUES = {'tbd', 'tba', 'n a', 'na', 'not applicable', 'staff', 'unknown',
                'none', 'not assigned', 'to be determined', 'to be announced',
                'pending', 'instructor', 'professor', 'instructor name',
                'name', 'name here', 'your name'}
CONTACT_FIELDS = re.compile(
    r'(?i)\s*(?:\||;|\t)\s*(?:e-?mail|phone|cell(?:phone)?|tel(?:ephone)?|'
    r'office(?:\s+hours)?|room|location|contact(?:\s+info)?|fax)\s*[:=-]'
    r'|\s{2,}(?:e-?mail|phone|cell|office(?:\s+hours)?)\s*[:=-]'
)
PREFIX_TITLES = re.compile(r'(?i)^(?:prof(?:essor)?\.?|dr\.?|mr\.?|mrs\.?|ms\.?)\s+')
FIELD_SEPARATOR = re.compile(r'^\s*(?P<label>[^:\n|=\u2013\u2014]{2,95}?)\s*(?::|=|\||\u2013|\u2014|\s+-\s+)\s*(?P<value>.*?)\s*$')


def _name_value(value):
    """Extract the name only; don't confuse additional contact labels with it."""
    raw = str(value or '').strip()
    raw = CONTACT_FIELDS.split(raw, maxsplit=1)[0].strip(' |;\t.,:')
    raw = re.split(r'\s+(?:e-?mail|phone|cell|tel|office(?:\s+hours)?)\s*:', raw,
                   maxsplit=1, flags=re.I)[0].strip()
    if not raw or len(raw) > 140 or '[' in raw or ']' in raw:
        return ''
    # Avoid treating unfilled field placeholders and instructions as names.
    lowered = re.sub(r'[^a-z0-9]+', ' ', raw.casefold()).strip()
    if (lowered in EMPTY_VALUES or lowered in ('name here','professor name here', 'instructor name here')
            or lowered.startswith(('see ', 'refer ', 'contact ',
            'please ', 'enter ', 'email ', 'phone ', 'office ', 'awaiting '))):
        return ''
    cleaned = PREFIX_TITLES.sub('', raw)
    if '@' in cleaned or '://' in cleaned or '\\' in cleaned:
        return ''
    words = re.findall(r"[^\W\d_][\w.'\-]*", cleaned, flags=re.UNICODE)
    if not 2 <= len(words) <= 7:
        return ''
    if any(re.fullmatch(r'(?i)(?:is|will|be|contact|instructor|professor|staff)',x) for x in words[:2]):
        return ''
    if re.search(r'\b(?:office|phone|room|hours|course|section|syllabus|policy)\b',cleaned,re.I):
        return ''
    return raw


def _normalize_field_label(text):
    from .validation import letters, _heading_line
    value = str(text or '').strip()
    value = re.sub(r'^\s*[\*#•\-_]+\s*', '', value)
    value = re.sub(r'\s*:\s*(?:\[\s*\]|\(\s*\)|_{2,}|<[^>]{1,24}>)\s*$', '', value)
    value = re.sub(r'\s*:\s*$', '', value)
    return letters(_heading_line(value))


def _valid_label(label, aliases):
    return _normalize_field_label(label) in aliases


def _locate_labeled_value(blocks, labels, *, require_person=False):
    """Recognize a structural label, optional inline value, or a next-line value.

    Works for paragraphs and table cells, PDF text lines, and multi-field
    contact rows. Never treats a random mention in body prose as a heading.
    """
    normalized = {_normalize_field_label(label) for label in labels if str(label).strip()}
    for idx, block in enumerate(blocks):
        kind = block.get('kind', 'paragraph')
        original = str(block.get('text') or '').strip()
        if not original or len(original)>500 or kind not in ('heading','paragraph','table'):
            continue
        lines = [line.strip() for line in original.splitlines() if line.strip()]
        for line_idx, line in enumerate(lines):
            # Word tables are joined with ' | '. A contact field may occupy
            # the first cell while subsequent cells contain other fields.
            first_cell = line.split(' | ',1)[0].strip()
            candidates = (line, first_cell) if first_cell != line else (line,)
            for candidate in candidates:
                match = FIELD_SEPARATOR.fullmatch(candidate)
                if not match:
                    continue
                label = _normalize_field_label(match.group('label'))
                if label not in normalized:
                    continue
                value = match.group('value').strip()
                # For inline contact rows, extract name before e-mail/phone.
                if require_person:
                    result = _name_value(value)
                else:
                    result = value if value and _normalize_field_label(value) not in EMPTY_VALUES else ''
                observed = line
                if not result:
                    following = ''
                    if line_idx+1<len(lines):
                        following=lines[line_idx+1]
                    elif idx+1<len(blocks):
                        nxt=blocks[idx+1]
                        if (block.get('page') is None or nxt.get('page') is None or
                                block['page']==nxt['page']):
                            following=str(nxt.get('text') or '').strip()
                    # A continuation with its own label isn't a name/value.
                    if FIELD_SEPARATOR.match(following):
                        continue
                    result = _name_value(following) if require_person else following.strip()
                    if not result or len(result)>180:
                        continue
                    observed = line+'\n'+following
                return {'text':observed, 'location':block.get('location',''),
                        'score':.99,'index':idx,'alias_match':label not in {
                            _normalize_field_label(x) for x in ('Instructor','INSTRUCTOR: [ ]')},
                        'parsed_value':result}
    return None


def _install_field_matching():
    from . import validation
    original = validation._locate_heading

    def recognize_instructor(blocks, alternative_headings=None):
        labels = INSTRUCTOR_LABELS | {
            _normalize_field_label(s) for s in (alternative_headings or [])
            if isinstance(s,str) and s.strip()}
        return _locate_labeled_value(blocks,labels,require_person=True)

    validation._locate_instructor_field = recognize_instructor

    def locate_with_fields(blocks, heading, alternative_headings=None):
        result = original(blocks, heading, alternative_headings)
        if result:
            return result
        all_headings = [heading] + list(alternative_headings or [])
        # A placeholder template field is structurally a label with a response,
        # not a free-text heading. Treat all such fields consistently.
        placeholder = re.compile(r'^\s*[\*#•\-_]*\s*([^:\n]{2,95})\s*:\s*'
                                 r'(?:\[\s*\]|\(\s*\)|_{2,})\s*$', re.I)
        labels = [m.group(1) for h in all_headings if isinstance(h,str)
                  if (m:=placeholder.fullmatch(h))]
        if not labels:
            return None
        is_person = any(_normalize_field_label(h) in INSTRUCTOR_LABELS for h in labels)
        return _locate_labeled_value(blocks,labels,require_person=is_person)

    validation._locate_heading = locate_with_fields


_REFRESH_LOCK = threading.RLock()


def _canonical_code(code):
    from .catalog_bulk import canonical_code
    return canonical_code(str(code or '').strip().upper())


def _comparable(text):
    # Strip presentation punctuation and whitespace without replacing content.
    return re.sub(r'[^\w]+',' ',str(text or '').casefold()).strip()


def _compare_course(record, course):
    """Compare only an explicitly parsed matching course, not a generic page."""
    descr = str(record.get('description') or '').strip()
    title = str(record.get('title') or '').strip()
    expected = str(course.get('description') or '').strip()
    if not descr or len(descr)<36:
        return 'unavailable', '', 'The matching course was found but its catalog description was not readable.'
    if not expected:
        return 'needs_review', descr, 'No saved catalog description is configured for comparison.'
    if _comparable(descr) == _comparable(expected):
        return 'most_recent',descr,''
    # A partial result is useful for review but cannot establish that a
    # previously complete catalog paragraph actually changed.
    if descr.endswith(('…','...')):
        return 'unavailable', descr, 'The catalog description appears truncated.'
    return 'changed',descr,'The course-specific description differs from the stored reference.'


def _discover_catalog_course(institution, course, page_limit=55):
    """Follow individual course detail links in a bounded approved-site crawl.

    Reuses the same extraction and link filters as the missing-course finder.
    Skips unrelated subject/year links. A code occurrence without its own
    course description is not a verified lookup.
    """
    from . import catalog_bulk, sources
    seed = str(course.get('source_url') or '').strip()
    code = _canonical_code(course.get('code'))
    sources.validate_url(seed, institution)
    if not code:
        return None, 'The saved course identifier was not recognizable.'
    queue = deque([seed]); seen=set(); partial=None
    while queue and len(seen)<page_limit:
        url=queue.popleft()
        if url in seen:
            continue
        seen.add(url)
        try:
            sources.validate_url(url,institution)
            page=sources.fetch_source(url,institution)
        except (ValueError,OSError,RuntimeError) as exc:
            continue
        items = (catalog_bulk._extract(page.get('text',''),page['url'])+
                 catalog_bulk._acalog_heading_recovery(page))
        direct = [item for item in items if _canonical_code(item.get('code'))==code]
        for item in direct:
            if item.get('description') and len(item['description'])>=36:
                return item, ''
            partial=item
        # Prefer link labels containing the desired course ID, then listing
        # pagination; unrelated departments are never prioritized.
        candidates=[]
        for link in page.get('links',[]):
            href=link.get('url','')
            if not catalog_bulk._relevant_link(link,seed):
                continue
            label=str(link.get('label',''))
            exact = _canonical_code(label)==code or code.lower().replace('-','') in re.sub(r'[^a-z0-9]','',label.lower())
            if exact:
                candidates.insert(0,href)
            elif 'preview_course' not in urlsplit(href).path.lower():
                candidates.append(href)
        # Acalog filter forms often have useful links not exposed in hrefs.
        if len(seen)<2:
            candidates += catalog_bulk._acalog_urls(page,seed)
        candidates += catalog_bulk._acalog_pagination_urls(page,url,seed)
        for href in candidates:
            href=urldefrag(href)[0]
            if href in seen or href in queue or len(queue)>500:
                continue
            if not catalog_bulk._relevant_link({'url':href,'label':''},seed):
                continue
            queue.append(href)
    if partial:
        return partial, 'The course was located but its description could not be extracted.'
    return None, 'Could not find the course-specific catalog description in the pages checked.'


def _scan_myocc_subject(institution, seed, prefix, target_codes, page_limit=90):
    """Navigate dynamic subject results and exact matching course cards.

    Uses the public isolated Playwright browser already used by Syllabus
    Auditor's missing-course finder. Stops after finding all target codes with
    descriptions or reaching a bounded page count; never trusts a shell page.
    """
    from . import sources
    from .myocc_bulk import _pick_browser, EXTRACT_PAGE_JS, NEXT_SELECTORS
    from playwright.sync_api import sync_playwright

    p=urlsplit(seed)
    root_path=re.sub(r'/Search/?$', '', p.path, flags=re.I).rstrip('/')
    target=urlunsplit((p.scheme,p.netloc,root_path+'/Search',urlencode({'subjects':prefix}),''))
    sources.validate_url(target,institution)
    wanted={_canonical_code(code) for code in target_codes}
    found={};fingerprints=set();errors=[]; visited=0
    with sync_playwright() as browser_api:
        browser=_pick_browser(browser_api)
        try:
            context=browser.new_context(accept_downloads=False,ignore_https_errors=False)
            page=context.new_page()
            # Keep this public-only, like the existing missing-course finder.
            page.goto(target,wait_until='domcontentloaded',timeout=22000)
            for index in range(page_limit):
                visited+=1
                try:
                    page.wait_for_function("!!document.body && /[A-Z]{2,6}[- ]\\d{2,4}/.test(document.body.innerText)",timeout=5500)
                except Exception: pass
                for selector in ['a:has-text("more")','button:has-text("more")']:
                    try:
                        elements=page.locator(selector)
                        for j in range(min(elements.count(),35)):
                            node=elements.nth(j)
                            if node.is_visible(timeout=350):node.click(timeout=650)
                    except Exception:pass
                data=page.evaluate(EXTRACT_PAGE_JS,prefix)
                for entry in data.get('courses',[]):
                    code=_canonical_code(entry.get('code'))
                    if code not in wanted:
                        continue
                    old=found.get(code)
                    if not old or len(entry.get('description',''))>len(old.get('description','')):
                        found[code]=entry
                if all(code in found and len(found[code].get('description',''))>=36 for code in wanted):
                    break
                stamp=(tuple(sorted((item.get('code'), item.get('description','')[:30])
                                    for item in data.get('courses',[]))),
                       data.get('headings',0))
                if stamp in fingerprints:
                    errors.append('The course listing did not advance to new results.')
                    break
                fingerprints.add(stamp)
                moved=False
                for selector in NEXT_SELECTORS:
                    try:
                        node=page.locator(selector).first
                        if node.count() and node.is_visible() and node.is_enabled():
                            node.click(timeout=1300)
                            page.wait_for_timeout(650)
                            moved=True;break
                    except Exception:pass
                if not moved:
                    break
        finally:
            browser.close()
    return found, errors+([f'Checked {visited} subject result page(s).'] if not found else [])


def _live_course(institution, course, cache):
    from .catalog_bulk import _self_service
    url=str(course.get('source_url') or '')
    host=urlsplit(url).hostname or ''
    if _self_service(url):
        code=_canonical_code(course.get('code'))
        prefix=code.split('-')[0]
        key=('myocc',host,prefix)
        if key not in cache:
            wanted=cache.get(('wanted',host,prefix),{code})
            try:
                cache[key]=_scan_myocc_subject(institution,url,prefix,wanted)
            except Exception as exc:
                cache[key]=({},[str(exc)[:500]])
        found,errors=cache[key]
        return found.get(code), ('; '.join(errors) if errors else
                 f'The public {prefix} listing did not contain a readable {code} description.')
    return _discover_catalog_course(institution, course)


def _write_course_source_check(institution,course,status,current='',error='',resolved_url='',evidence=''):
    """Update latest source check in place, as the prior monitor patch intended."""
    baseline=str(course.get('description') or '')
    checked=now()
    source=resolved_url or str(course.get('source_url') or '')
    with _REFRESH_LOCK,transaction() as db:
        old=db.execute('''SELECT id,status,new_text,approved_at FROM source_checks WHERE institution_id=?
             AND target_type='course' AND target_id=? ORDER BY id DESC LIMIT 1''',
             (institution['id'],course['id'])).fetchone()
        if old:
            ident=old[0]
            preserve_approval=old[3] if old[1]==status and old[2]==current else ''
            db.execute('''UPDATE source_checks SET url=?,checked_at=?,status=?,old_text=?,
                         new_text=?,evidence=?,error=?,approved_at=? WHERE id=?''',
                       (source,checked,status,baseline,current,evidence[:4000],error[:600],
                        preserve_approval,ident))
        else:
            ident=db.execute('''INSERT INTO source_checks(institution_id,target_type,target_id,
                        url,checked_at,status,old_text,new_text,evidence,error)
                        VALUES(?,?,?,?,?,?,?,?,?,?)''',
                        (institution['id'],'course',course['id'],source,checked,status,
                         baseline,current,evidence[:4000],error[:600])).lastrowid
        if status=='most_recent':
            db.execute('UPDATE courses SET last_verified_at=? WHERE id=?',(checked,course['id']))
    return {'id':ident,'status':status,'url':source,'old_text':baseline,
            'new_text':current,'error':error[:600],'checked_at':checked}


def _course_check(institution,target_type,target_id,cache=None):
    from . import quality_extensions
    if target_type!='course':
        return quality_extensions._check_target_inplace(institution,target_type,target_id)
    course=one('SELECT * FROM courses WHERE id=? AND institution_id=?',(target_id,institution['id']))
    if not course:
        raise ValueError('Course record not found')
    if not str(course.get('source_url') or '').strip():
        raise ValueError('The course does not have an official source URL')
    try:
        item,error=_live_course(institution,course,cache if cache is not None else {})
        if item:
            status,text,reason=_compare_course(item,course)
            return _write_course_source_check(institution,course,status,text,reason or error,
                   item.get('source_url') or course['source_url'],
                   f"{item.get('code','')} | {item.get('title','')} | {item.get('description','')}")
        return _write_course_source_check(institution,course,'unavailable','',error)
    except Exception as exc:
        return _write_course_source_check(institution,course,'unavailable','',str(exc))


def _refresh_courses(institution):
    """Fetch shared MyOCC subject listings once per refresh, not once per course."""
    from .catalog_bulk import _self_service
    rows=all_rows('''SELECT id,code,source_url FROM courses WHERE institution_id=?
                 AND source_url IS NOT NULL AND TRIM(source_url)!='' ''',(institution['id'],))
    cache={}
    for row in rows:
        code=_canonical_code(row['code'])
        if _self_service(row['source_url']) and code:
            key=('wanted',urlsplit(row['source_url']).hostname or '',code.split('-')[0])
            cache.setdefault(key,set()).add(code)
    results=[_course_check(institution,'course',row['id'],cache) for row in rows]
    for row in all_rows('''SELECT id FROM requirements WHERE institution_id=?
                        AND source_url IS NOT NULL AND TRIM(source_url)!='' ''',(institution['id'],)):
        results.append(_course_check(institution,'requirement',row['id'],cache))
    return results


def _safe_template_file(template,root):
    path=Path(str(template.get('doc_path') or '')).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError('The master template is missing or outside protected storage.')
    if path.suffix.lower() not in ('.docx','.pdf'):
        raise ValueError('Sharing supports DOCX and PDF master templates.')
    return path


def _validated_sections(value):
    parsed=json.loads(value) if isinstance(value,str) else value
    if not isinstance(parsed,list) or len(parsed)>120:
        raise ValueError('The template has an invalid section list.')
    accepted=[]
    for item in parsed:
        if not isinstance(item,dict):
            raise ValueError('A template section is invalid.')
        heading=item.get('heading','')
        if not isinstance(heading,str) or not heading.strip() or len(heading)>180:
            raise ValueError('Invalid section heading.')
        mode=item.get('mode','heading')
        if mode not in ('heading','present','exact','semantic'):
            raise ValueError('Invalid section comparison mode.')
        aliases=item.get('alternative_headings') or []
        if (not isinstance(aliases,list) or len(aliases)>20 or
                any(not isinstance(a,str) or len(a)>180 or not a.strip() for a in aliases)):
            raise ValueError('Invalid alternative headings.')
        accepted.append({'heading':heading,'required':bool(item.get('required',False)),
                         'mode':mode,'alternative_headings':aliases,
                         'sample':str(item.get('sample') or '')[:500],
                         'expected_text':str(item.get('expected_text') or '')[:5000],
                         'location':str(item.get('location') or '')[:150]})
    return accepted


def _export_bundle(template,source,policies):
    sections=_validated_sections(template.get('sections_json') or '[]')
    manifest={'format':'syllabus-auditor-template','schema_version':1,
              'template':{'name':template['name'],'academic_year':template.get('academic_year') or '',
                          'notes':template.get('notes') or '',
                          'sections':sections},
              'master_filename':'master'+source.suffix.lower(),
              'linked_requirements':[{key:p.get(key) for key in
                     ('name','category','mode','severity','expected_text','variants_json',
                      'keywords','effective_from','effective_to','department')}
                      for p in policies]}
    buffer=io.BytesIO()
    with zipfile.ZipFile(buffer,'w',compression=zipfile.ZIP_DEFLATED,
                         compresslevel=6) as archive:
        archive.writestr('template.json',json.dumps(manifest,ensure_ascii=False,indent=2))
        archive.write(source,arcname=manifest['master_filename'])
        archive.writestr('SHARING_README.txt',
            'Syllabus Auditor shared template bundle\n\n'
            'Includes the original master document and your SAVED configured headings,\n'
            'required flags, alternative wordings, and comparison modes.\n'
            'Import on the Syllabus Templates page using Import shared template.\n'
            'Attached required policies are included for portability, but imported\n'
            'policies are initially INACTIVE and must be reviewed by an administrator.\n'
            'The master document is not rewritten; ZIP metadata contains your edits.\n')
    return buffer.getvalue()


def _unpack_template_bundle(raw):
    if len(raw)>28_000_000:
        raise ValueError('The shared template ZIP exceeds 28 MB.')
    try:
        archive=zipfile.ZipFile(io.BytesIO(raw))
    except (zipfile.BadZipFile,ValueError) as exc:
        raise ValueError('Not a valid shared template ZIP.') from exc
    with archive:
        entries=archive.infolist()
        if len(entries)>6 or sum(e.file_size for e in entries)>29_000_000 or any(
            e.flag_bits & 1 or e.filename.startswith(('/', '\\')) or '..' in e.filename.split('/')
            for e in entries):
            raise ValueError('The template archive contains unsafe or oversized entries.')
        if 'template.json' not in archive.namelist():
            raise ValueError('Missing template.json. Use Export shared template in Syllabus Auditor.')
        try:
            meta=json.loads(archive.read('template.json'))
        except (ValueError,json.JSONDecodeError) as exc:
            raise ValueError('The template configuration is not valid JSON.') from exc
        if meta.get('format')!='syllabus-auditor-template' or meta.get('schema_version')!=1:
            raise ValueError('Unsupported shared template format.')
        title=str(meta.get('template',{}).get('name','')).strip()
        if not title or len(title)>180:
            raise ValueError('The shared template has no valid name.')
        sections=_validated_sections(meta['template'].get('sections',[]))
        filename=meta.get('master_filename','')
        if filename not in ('master.docx','master.pdf') or filename not in archive.namelist():
            raise ValueError('The bundle is missing its DOCX/PDF master document.')
        document=archive.read(filename)
        from .documents import validate_upload
        validate_upload(filename,document)
        policies=meta.get('linked_requirements',[])
        if not isinstance(policies,list) or len(policies)>100:
            raise ValueError('Too many linked policies in shared template.')
        return meta['template'],sections,policies,Path(filename).suffix,document


def register_academic(app):
    """Install after previous section, quality and source-monitor registrations."""
    from . import main
    _install_field_matching()
    main.check_target=_course_check
    main.refresh_institution=_refresh_courses

    @app.get('/api/template-sharing/{ident}/export')
    def export_shared_template(ident:int,user=Depends(main.current_user)):
        template=main.assert_template(ident)
        try:
            source=_safe_template_file(template,main.UPLOAD_DIR)
            policies=all_rows('SELECT * FROM requirements WHERE template_id=? ORDER BY id',(ident,))
            bundle=_export_bundle(template,source,policies)
        except (ValueError,OSError) as exc:
            main.fail(str(exc),422)
        basename=re.sub(r'[^a-zA-Z0-9._-]+','-',template['name'])[:85].strip('-') or 'template'
        return Response(bundle,media_type='application/zip',headers={
            'Content-Disposition':f'attachment; filename="{basename}-shared-template.zip"',
            'Cache-Control':'private, no-store'})

    @app.post('/api/template-sharing/import')
    async def import_shared_template(institution_id:int=Form(...),
                                     file:UploadFile=File(...),
                                     user=Depends(main.admin)):
        main.assert_institution(institution_id)
        payload=await file.read(28_000_001)
        try:
            template,sections,policies,extension,document=_unpack_template_bundle(payload)
        except (ValueError,KeyError,TypeError,zipfile.BadZipFile) as exc:
            main.fail(str(exc),400)
        path=main.UPLOAD_DIR/(secrets.token_hex(18)+extension)
        path.write_bytes(document)
        name=template['name'][:180]
        academic_year=str(template.get('academic_year') or '')[:30]
        notes=str(template.get('notes') or '')[:2000]
        try:
            with transaction() as db:
                ident=db.execute('''INSERT INTO templates(
                    institution_id,name,academic_year,notes,doc_path,sections_json,
                    is_default,active,created_at) VALUES(?,?,?,?,?,?,0,1,?)''',
                    (institution_id,name,academic_year,notes,str(path),
                     json.dumps(sections,ensure_ascii=False),now())).lastrowid
                imported=0
                for policy in policies:
                    if not isinstance(policy,dict):
                        continue
                    mode=policy.get('mode','exact')
                    if mode not in ('exact','semantic','present','heading'):
                        continue
                    label=str(policy.get('name') or '').strip()[:180]
                    if not label:
                        continue
                    variants=policy.get('variants_json') or '[]'
                    if not isinstance(variants,str):
                        variants=json.dumps(variants)
                    try:
                        if not isinstance(json.loads(variants),list):
                            continue
                    except ValueError:
                        continue
                    db.execute('''INSERT INTO requirements(institution_id,template_id,
                        name,category,mode,severity,expected_text,variants_json,
                        keywords,source_url,effective_from,effective_to,department,
                        active,created_at,updated_at)
                        VALUES(?,?,?,?,?,?,?,?,?,'',?,?,?,0,?,?)''',(
                        institution_id,ident,label,str(policy.get('category') or 'policy')[:60],
                        mode,str(policy.get('severity') or 'warning')[:25],
                        str(policy.get('expected_text') or '')[:12000],variants[:8000],
                        str(policy.get('keywords') or '')[:600],
                        str(policy.get('effective_from') or '')[:30],
                        str(policy.get('effective_to') or '')[:30],
                        str(policy.get('department') or '')[:25], now(),now()))
                    imported+=1
        except Exception:
            path.unlink(missing_ok=True)
            raise
        main.log(user['id'],'template.import',str(ident),f'Shared template; {imported} attached policies pending review')
        return {'id':ident,'name':name,'sections':len(sections),
                'linked_policies_pending_review':imported}
