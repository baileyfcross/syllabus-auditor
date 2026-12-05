"""Evidence-first syllabus validation: deterministic verdicts, AI-assisted navigation."""
import re, json
from rapidfuzz import fuzz
from .documents import infer_course_code, NOT_COURSE_PREFIXES
from .ai import ai

HEADINGS={
 'description':['course description','catalog description','description','course overview','about this course'],
 'title':['course title','course name','title'],
 'credits':['credits','credit hours','credit value'],
 'prerequisites':['prerequisites','pre requisites','prerequisite','required prior courses'],
}

def norm(value):
    value=str(value or '').lower().replace('–','-').replace('—','-')
    return re.sub(r'\s+',' ',value).strip()

def letters(value): return re.sub(r'[^a-z0-9]+',' ',norm(value)).strip()
def similarity(a,b): return fuzz.ratio(letters(a),letters(b))/100

def candidate_segments(blocks, target='', keys=''):
    terms=[x.strip() for x in (keys or '').replace(';',',').split(',') if x.strip()]
    terms += HEADINGS.get(target,[])
    if not terms: terms=[target]
    scored=[]
    for i,b in enumerate(blocks):
        txt=b['text']
        if not txt.strip(): continue
        head=' '.join(txt.split()[:12])[:110]
        score=max((max(fuzz.partial_ratio(letters(term),letters(head))/100,
                      fuzz.ratio(letters(term),letters(head))/100) if letters(term) else 0 for term in terms),default=0)
        if score>=.59:
            content=txt
            if len(txt)<125:
                content+='\n'+'\n'.join(x['text'] for x in blocks[i+1:i+5])
            scored.append({'text':content[:3500],'location':b['location'],'score':score,'index':i})
    scored.sort(key=lambda c:c['score'],reverse=True)
    return scored[:10]

def locate_content(blocks,name,expected='',keywords='',mode='exact',category='policy',use_ai=True):
    segments=candidate_segments(blocks,name if name in HEADINGS else '',keywords or name)
    if expected:
        ex=letters(expected)
        for i,b in enumerate(blocks):
            txt=b['text']
            # exact and fuzzy full blocks; never infer from isolated 2-word fragments
            score=max(similarity(txt,expected),fuzz.partial_ratio(ex,letters(txt))/100 if len(letters(txt))>=min(25,len(ex)) and len(ex)>=30 else 0)
            if score>.65:
                segments.append({'text':txt,'location':b['location'],'score':score,'index':i})
        # multi-block contiguous paragraphs for policy statements
        for i in range(len(blocks)):
            joined=' '.join(x['text'] for x in blocks[i:i+5])
            if len(joined)>70 and len(ex)>=30:
                score=fuzz.partial_ratio(ex,letters(joined))/100
                if score>.72:
                    segments.append({'text':joined[:3500],'location':blocks[i]['location'],'score':score,'index':i})
    # dedupe per location while retaining highest scores
    unique={}
    for s in segments:
        if s['location'] not in unique or s['score']>unique[s['location']]['score']: unique[s['location']]=s
    segments=sorted(unique.values(),key=lambda x:x['score'],reverse=True)[:10]
    choice=segments[0] if segments else None
    if use_ai and segments and (not choice or choice['score']<.87 or len(segments)>1 and choice['score']-segments[1]['score']<.07):
        answer=ai.classify({'name':name,'category':category,'keywords':keywords},segments)
        if answer: choice=answer['candidate'];choice['ai_confidence']=answer['confidence']
    return choice

def _finding(code,title,category,status,severity,expected='',observed='',location='',reason='',url='',confidence=0,evidence=None,requirement_id=None):
    return {'code':code,'title':title,'category':category,'status':status,'severity':severity,
        'expected':expected,'observed':observed,'location':location,'explanation':reason,'source_url':url,
        'confidence':round(confidence,2),'evidence_json':json.dumps(evidence or {}),'requirement_id':requirement_id}

def _heading_line(value):
    """Strip decoration without treating arbitrary section body text as a label."""
    value = str(value or '').strip()
    value = re.sub(r'^[\s*#•\-_]+', '', value)
    value = re.sub(r'[\s:*#\-_]+$', '', value)
    return value.strip()


def _heading_like(value, kind):
    """PDFs have no style metadata; accept short standalone label-shaped lines."""
    label = _heading_line(value)
    if not label or len(label) > 125 or len(label.split()) > 15:
        return False
    if re.search(r'[.!?]\s*$', label):
        return False
    # Explicit Word heading, all-caps heading, or a short phrase (PDF line).
    return kind in ('heading', 'paragraph') and (
        kind == 'heading' or
        label.endswith(':') or
        label.upper() == label or
        len(label.split()) <= 12
    )


def _explicit_heading_label(value, kind='paragraph'):
    """Read a printed `Heading: explanatory text` as a heading plus its body.

    Keep the text evidence in the original block and require the heading at the
    beginning of a paragraph. The trailing explanation can be arbitrarily long
    and must not be confused with the configured heading name. In contrast,
    a passing mention buried inside prose or a row of unrelated table fields
    is NOT a structural heading.
    """
    if kind not in ('heading', 'paragraph'):
        return None
    text = str(value or '').strip()
    if not text or '\n' in text or ' | ' in text:
        return None
    split = re.match(r'^\s*[\*#•\-_]*\s*([^:\n]{2,105}?)\s*:\s*(.*)$', text)
    if not split:
        return None
    label = _heading_line(split.group(1))
    if (not label or len(label) > 90 or len(label.split()) > 12
            or re.search(r'[.!?]\s*$', label)):
        return None
    return label


def _instructor_label(value):
    """Normalize a template field label without treating [ ] as literal text."""
    text = re.sub(r'^[\s*#•\-_]+', '', str(value or '').strip())
    text = re.sub(r'\s*:\s*(?:\[\s*\]|\(\s*\)|_{2,})\s*$', '', text)
    return letters(_heading_line(text))


def _instructor_value_filled(value):
    """Require a plausible printed instructor name rather than an empty slot."""
    text = str(value or '').strip()
    normalized = letters(text)
    if not normalized or len(text) > 180 or ':' in text:
        return False
    if normalized in {
        'tba', 'tbd', 'na', 'n a', 'none', 'unknown', 'staff',
        'to be determined', 'to be announced', 'not assigned',
        'instructor', 'instructor name', 'course instructor',
        'office hours', 'contact info', 'contact information',
    }:
        return False
    if normalized.startswith(('see ', 'refer ', 'contact ', 'email ', 'office ',
                              'phone ', 'hours ', 'pending ', 'assigned ')):
        return False
    if '@' in text and re.fullmatch(r'\S+@\S+', text):
        return False
    # Accept "Prof. Chris Cunningham", "Dr. Jane Doe", "Harrison Russell",
    # and similar printed names, but not a blank/punctuation-only value.
    return len(re.findall(r"[A-Za-z][A-Za-z'.-]*", text)) >= 2


def _locate_instructor_field(blocks, alternative_headings=None):
    """Locate an instructor label/value field using exact, curated labels.

    Handles both a filled-in same-line label and a value on the next line.
    Evidence always anchors at the actual printed label, not an incidental
    mention of the word 'instructor' elsewhere in the document.
    """
    labels = {
        'instructor', 'course instructor', 'instructor name',
        'name of instructor', 'instructor of record', 'course professor',
    }
    aliases = {_instructor_label(value) for value in (alternative_headings or [])
               if isinstance(value, str) and value.strip()}
    labels.update(aliases)

    for i, block in enumerate(blocks):
        original = str(block.get('text') or '').strip()
        if not original:
            continue
        lines = [line.strip() for line in original.splitlines() if line.strip()]
        for offset, line in enumerate(lines):
            field = re.fullmatch(
                r'\s*[\*#•\-\s]*(?P<label>[^:\n]{2,80}?)\s*:\s*(?P<value>[^\n]*)\s*',
                line,
            )
            if not field:
                continue
            normalized_label = letters(field.group('label'))
            if normalized_label not in labels:
                continue
            value = field.group('value').strip()
            observed = line
            if not _instructor_value_filled(value):
                continuation = ''
                if offset + 1 < len(lines):
                    continuation = lines[offset + 1]
                elif i + 1 < len(blocks):
                    following = blocks[i + 1]
                    same_page = (block.get('page') is None or following.get('page') is None
                                 or block.get('page') == following.get('page'))
                    if same_page and following.get('kind', 'paragraph') in ('paragraph', 'heading'):
                        continuation = str(following.get('text') or '').strip()
                if not _instructor_value_filled(continuation):
                    continue
                observed = line + '\n' + continuation
            score = 1.0 if normalized_label == 'instructor' else .99
            return {
                'text': observed,
                'location': block.get('location', ''),
                'score': score,
                'index': i,
                'alias_match': normalized_label in aliases,
            }
    return None


# Standalone * and ** in a configured heading use word-level Kleene-star
# semantics: zero or more entire words (epsilon is allowed), before, between,
# or after explicit words. An all-wildcard pattern is never accepted.
# Decorative formatting such as **GRADING POLICY stays a literal heading.


def _wildcard_pattern(heading):
    """Parse a heading pattern containing word-level Kleene-star operators.

    Each standalone group of one or more stars is one wildcard. Preserve the
    order and exact spelling of all definite words. A pattern must contain at
    least one definite word, and literal embedded '*' is not accepted. This
    distinguishes `* Textbook *` from Markdown decoration `**GRADING POLICY`.
    """
    raw = str(heading or '').strip()
    # Remove conventional *attached* Markdown emphasis markers; do NOT strip
    # standalone leading star tokens (the previous bug with `* Textbook *`).
    raw = re.sub(r'^[\s#•\-_]+', '', raw).strip()
    raw = re.sub(r'^\*{2,}(?=[A-Za-z0-9])', '', raw)
    raw = re.sub(r'(?<=[A-Za-z0-9])\*{2,}$', '', raw).strip()
    tokens = []
    wildcards = False
    literals = 0
    for fragment in raw.split():
        if re.fullmatch(r'\*{1,8}', fragment):
            wildcards = True
            if not tokens or tokens[-1] != '*':
                tokens.append('*')
            continue
        if '*' in fragment:
            return None
        words = letters(fragment.replace('&', ' and ')).split()
        literals += len(words)
        tokens.extend(words)
    return tuple(tokens) if wildcards and literals else None


def _compile_wildcard_heading(pattern):
    """Compile full-heading word matching, including optional leading words.

    Star is a sequence of complete normalized words; it never matches a
    substring of a definite word (Textbook != Textbooks).
    """
    if not pattern or not any(word != '*' for word in pattern):
        raise ValueError('Wildcard heading must include a definite word')
    expression = ''
    for i, word in enumerate(pattern):
        if word == '*':
            if i == 0:
                expression += r'(?:[a-z0-9]+\s+)*'
            else:
                expression += r'(?:\s+[a-z0-9]+)*'
        else:
            expression += (r'\s+' if i and not (i == 1 and pattern[0] == '*') else '') + re.escape(word)
    return re.compile(r'\A' + expression + r'\Z')


def _heading_case_evidence(raw):
    """Require heading-like typography for an unstyled, prefix-star PDF line.

    A pattern starting with * could otherwise accept any short incidental body
    text containing 'Textbook'. Explicit heading styles and `Heading: ...`
    labels are independently recognized and do not use this fallback.
    """
    words = re.findall(r'[A-Za-z][A-Za-z0-9]*', raw)
    if not words or len(words) > 12:
        return False
    if raw.isupper():
        return True
    connectors = {'and', 'or', 'of', 'the', 'a', 'an', 'for', 'to', 'in', 'on', 'with', 'at'}
    substantial = [w for w in words if w.lower() not in connectors]
    return bool(substantial and all(w[0].isupper() for w in substantial))


def _locate_wildcard_heading(blocks, heading, is_alias=False):
    """Locate complete headings using optional prefix/middle/suffix words.

    Uses the printed label before `:` when explanatory prose shares a line,
    and preserves the original full text and location as evidence. It does
    not promote unrelated table rows or arbitrary narrative paragraphs.
    """
    pattern = _wildcard_pattern(heading)
    if not pattern:
        return None
    matcher = _compile_wildcard_heading(pattern)
    starts_with_star = pattern[0] == '*'
    best = None
    for i, block in enumerate(blocks):
        raw = str(block.get('text') or '').strip()
        if not raw or '\n' in raw:
            continue
        kind = block.get('kind', 'paragraph')
        if kind == 'table' or ' | ' in raw:
            continue
        inline_label = _explicit_heading_label(raw, kind)
        if inline_label is None and (len(raw) > 125 or not _heading_like(raw, kind)):
            continue
        # A leading star is necessarily broad; a short paragraph without a
        # label is only evidence if it looks like a printed section heading.
        if starts_with_star and inline_label is None and kind != 'heading':
            if not _heading_case_evidence(raw):
                continue
        normalized = letters(_heading_line(inline_label or raw).replace('&', ' and '))
        if not matcher.fullmatch(normalized):
            continue
        candidate = {'text':raw, 'location':block.get('location', ''),
                     'score':.99, 'index':i, 'alias_match':is_alias}
        if best is None or i < best['index']:
            best = candidate
    return best


def _locate_heading(blocks, heading, alternative_headings=None):
    """Find the actual printed heading, not a fuzzy paragraph or nearby text.

    Permits a heading wrapped across 2 adjacent PDF lines, provided they are
    on the same page. Evidence is only the heading itself and its true location.
    No AI choice can promote a different passage into a passed heading.
    """
    if _instructor_label(heading) in {
            'instructor', 'course instructor', 'instructor name',
            'name of instructor', 'instructor of record'}:
        return _locate_instructor_field(blocks, alternative_headings)
    # Wildcards are explicit patterns, never fuzzy search terms or arbitrary
    # regexes. Try each declared heading/alias independently.
    for pattern, is_alias in [(heading, False)] + [
            (alias, True) for alias in (alternative_headings or [])
            if isinstance(alias, str) and alias.strip()]:
        if _wildcard_pattern(pattern):
            found = _locate_wildcard_heading(blocks, pattern, is_alias)
            if found:
                return found
    # A wildcard pattern must not fall back to fuzzy prose matching. However,
    # explicitly configured *literal* alternative headings remain acceptable.
    if _wildcard_pattern(heading):
        literal_aliases = [alias for alias in (alternative_headings or [])
                           if isinstance(alias, str) and alias.strip()
                           and not _wildcard_pattern(alias)]
        return _locate_heading(blocks, '', literal_aliases) if literal_aliases else None
    names=[(heading, False)]+[(v, True) for v in (alternative_headings or []) if isinstance(v,str) and v.strip()]
    wanted=[(letters(_heading_line(name).replace('&',' and ')),alias) for name,alias in names if letters(_heading_line(name).replace('&',' and '))]
    best=None
    # Placeholder-style labels in the institutional master template (e.g.
    # "INSTRUCTOR: [ ]") require the label, NOT an empty response. An actual
    # syllabus may have "Instructor: Harrison Russell" on the same line.
    placeholder_labels=set()
    for name,_alias in names:
        placeholder=re.fullmatch(r'\s*[\*#•\-]*\s*([^:\n]{2,100}):\s*(?:\[\s*\]|\(\s*\)|_{2,})\s*',str(name))
        if placeholder:
            placeholder_labels.add(letters(placeholder.group(1)))
    for i,b in enumerate(blocks):
        original=str(b.get('text') or '').strip()
        if not original or '\n' in original and len(original)>200:continue
        kind=b.get('kind','paragraph')
        inline_label=_explicit_heading_label(original,kind)
        if not inline_label and not _heading_like(original,kind):continue
        # A heading and its descriptive paragraph can share a PDF/DOCX line.
        # Compare only the leading label; preserve the full printed evidence
        # and exact location. This works for every configured heading, not
        # just a predefined "Grading Policy" special case.
        if inline_label:
            normalized_label=letters(inline_label.replace('&',' and '))
            for target,alias in wanted:
                if normalized_label==target:
                    score=.99
                elif (len(target)>=12 and len(normalized_label)>=12 and
                      .75<=len(normalized_label)/len(target)<=1.35 and
                      fuzz.ratio(normalized_label,target)/100>=.94):
                    score=.94
                else:
                    continue
                candidate={'text':original, 'location':b.get('location',''),
                           'score':score, 'index':i,'alias_match':alias}
                if best is None or (score,-i)>(best['score'],-best['index']):
                    best=candidate
        # Validate actual label BEFORE its colon, preserving the filled-in
        # value as observed evidence. Never pass a random mention of the word.
        actual_label=re.match(r'^\s*[\*#•\-]*\s*([^:\n]{2,100})\s*:\s*(.*)$',original)
        if actual_label and letters(actual_label.group(1)) in placeholder_labels:
            candidate={'text':original, 'location':b.get('location',''),
                       'score':.99,'index':i,'alias_match':False}
            if best is None or (.99,-i)>(best['score'],-best['index']):best=candidate
        forms=[original]
        # PDF extraction often splits a long approved heading in half.
        if (b.get('page') is not None and i+1<len(blocks)
                and blocks[i+1].get('page')==b.get('page')
                and blocks[i+1].get('kind')=='paragraph'
                and _heading_like(blocks[i+1].get('text',''),'paragraph')):
            forms.append(original+' '+str(blocks[i+1].get('text') or '').strip())
        for raw in forms:
            clean=letters(_heading_line(raw).replace('&',' and '))
            if not clean:continue
            for target,alias in wanted:
                # Permit placeholder brackets following a heading, as in
                # 'INSTRUCTOR: [ ]'. Avoid punctuation-only false positives.
                matches=clean==target or clean.startswith(target+' ') and (
                    len(clean)-len(target)<=10 and all(x in ('n','a','tbd') for x in clean[len(target):].split()))
                if matches:
                    score=1.0 if clean==target else .98
                elif (len(target)>=12 and len(clean)>=12 and
                      .75<=len(clean)/len(target)<=1.35 and
                      fuzz.ratio(clean,target)/100 >= .94):
                    score=fuzz.ratio(clean,target)/100
                else:continue
                candidate={'text':raw.strip(), 'location':b.get('location',''),
                           'score':score,'index':i,'alias_match':alias}
                if best is None or (score,-i)>(best['score'],-best['index']):best=candidate
    return best


def _section_heading_alias(blocks, alternative_headings):
    """Backward-compatible helper used by template alias matching."""
    if not alternative_headings:return None
    match=_locate_heading(blocks,'',alternative_headings)
    return match if match and match.get('alias_match') else None

def _check_text(name,expected,mode,blocks,severity,category,req_id=None,variants=None,keywords='',source_url='',use_ai=True,heading_aliases=None):
    variants=variants or []
    # A template heading is a labeled structural element. Never allow fuzzy
    # body matches or AI navigation to claim that the heading was found.
    found=(_locate_heading(blocks,name,heading_aliases) if mode=='heading' or
           (mode=='present' and _wildcard_pattern(name)) else
           locate_content(blocks,name,expected,keywords,mode,category,use_ai=use_ai))
    alias_found=found if found and found.get('alias_match') else None
    loc=found['location'] if found else ''
    observed=found['text'] if found else ''
    confidence=found.get('ai_confidence',found['score']) if found else 0
    if not expected and mode not in ('present','heading'):
        return _finding(name,name,category,'review',severity,expected,observed,loc,'The required reference text has not been configured.',source_url,confidence,requirement_id=req_id)
    if mode=='heading':
        passed=bool(found and found['score']>=.94)
        return _finding(name,name,category,'passed' if passed else 'failed',severity,expected,observed,loc,
            ('Recognized an approved alternative section heading.' if alias_found else 'Recognized section heading.') if passed else 'Required template heading not found.',source_url,confidence,requirement_id=req_id)
    if mode=='present':
        found_ok=bool(found and found['score']>=.8)
        return _finding(name,name,category,'passed' if found_ok else 'failed',severity,expected,observed,loc,
            'Required section located.' if found_ok else 'Required section not located.',source_url,confidence,requirement_id=req_id)
    if not found:
        return _finding(name,name,category,'failed',severity,expected,'','','No matching passage was found in the syllabus.',source_url,0,requirement_id=req_id)
    expected_options=[expected]+[v for v in variants if v]
    # Concatenated text may include a label or additional fields. Check normalized substring for exact text.
    if len(expected.strip())<=3 and expected.strip().isdigit():
        is_exact=any(bool(re.search(r'(?<!\d)'+re.escape(p.strip())+r'(?!\d)',observed)) for p in expected_options)
    else:
        is_exact=any(norm(p) and norm(p) in norm(observed) for p in expected_options)
    if is_exact:
        return _finding(name,name,category,'passed',severity,expected,observed,loc,'Approved text matched.',source_url,1,requirement_id=req_id)
    s=max((similarity(observed,e) for e in expected_options if e),default=0)
    partial=max((fuzz.partial_ratio(letters(e),letters(observed))/100 for e in expected_options if e and len(letters(e))>=20),default=0)
    if mode=='semantic':
        if max(s,partial)>=.90:
            status='passed'; reason='High-confidence equivalent wording found; verify if exact wording is required.'
        elif max(s,partial)>=.72:
            status='review';reason='Possible semantic equivalent; human verification required.'
        else: status='failed';reason='Matching section differs substantially from required meaning.'
    else:
        status='warning' if max(s,partial)>=.82 else 'failed'
        reason='Expected wording was not found verbatim. Similar passage detected.' if status=='warning' else 'Located section does not contain required approved wording.'
    return _finding(name,name,category,status,severity,expected,observed,loc,reason,source_url,confidence,requirement_id=req_id)

# The course prefix and number are authoritative identifiers, distinct from the
# human-readable course title. Compare their values independently, using a
# single title/header code occurrence rather than combining unrelated mentions.
COURSE_IDENTIFIER = re.compile(
    r'(?<![A-Za-z0-9])(?P<prefix>[A-Za-z]{2,5})\s*[-\u2013\u2014 ]?\s*'
    r'(?P<number>\d{3,4}[A-Za-z]?)(?![A-Za-z0-9])', re.I)

# `ADS 171-301`, `ADS171-302`, `ADS-171 301`, plus shared multi-section
# headings such as `ADS 171-301/302` are syllabus identifiers, not catalog
# course-number or title components.
SECTION_AFTER_CODE = re.compile(r'^\s*[-\u2013\u2014]\s*(\d{3})(?!\d)')
SECTION_CONTINUATION = re.compile(r'^\s*(?:[,/&+]\s*|(?:and|or)\s+)(\d{3})(?!\d)', re.I)
SECTIONS_LABEL = re.compile(r'\bsections?\s*(?:[:#]\s*|[-\u2013]\s*)?((?:\d{3}(?:\s*(?:,|/|&|and)\s*\d{3})+)|\d{3})\b', re.I)


def _section_values_in_line(raw, expected_code=''):
    """Yield (3-digit section, starting offset) from course-header evidence.

    Unrelated three-digit identifiers, telephone numbers, credits and dates are
    never treated as sections. A label like `Sections: 301, 302` is acceptable
    only alongside a recognized course in the early syllabus header.
    """
    code_match = COURSE_IDENTIFIER.fullmatch(str(expected_code or '').strip())
    for found in COURSE_IDENTIFIER.finditer(raw):
        if found.group('prefix').upper() in NOT_COURSE_PREFIXES:
            continue
        if code_match and (found.group('prefix').upper() != code_match.group('prefix').upper()
                or found.group('number').upper() != code_match.group('number').upper()):
            continue
        suffix = raw[found.end():]
        first = SECTION_AFTER_CODE.match(suffix)
        if not first:
            continue
        yield first.group(1), found.end() + first.start(1)
        cursor = first.end()
        while cursor < len(suffix):
            extra = SECTION_CONTINUATION.match(suffix[cursor:])
            if not extra:
                break
            yield extra.group(1), found.end() + cursor + extra.start(1)
            cursor += extra.end()


def detect_course_sections(blocks, course_code=''):
    """Return ordered unique sections and original evidence locations.

    Look only in the document header. A section label is associated with the
    course only after an actual course identifier is present nearby.
    """
    found = {}
    header = blocks[:45]
    code_seen = False
    expected_code = COURSE_IDENTIFIER.fullmatch(str(course_code or '').strip())
    excluded_codes = NOT_COURSE_PREFIXES | {'AND', 'OR', 'THE', 'FOR', 'WITH', 'SECTIONS', 'SECTION'}
    for i, block in enumerate(header):
        raw = str(block.get('text') or '')
        for line in raw.replace(' | ', '\n').splitlines():
            for course_match in COURSE_IDENTIFIER.finditer(line):
                if course_match.group('prefix').upper() in excluded_codes:
                    continue
                if expected_code and (course_match.group('prefix').upper() != expected_code.group('prefix').upper()
                        or course_match.group('number').upper() != expected_code.group('number').upper()):
                    continue
                code_seen = True
                break
            for section, offset in _section_values_in_line(line, course_code):
                found.setdefault(section, block.get('location',''))
            if code_seen and i < 25:
                for group in SECTIONS_LABEL.finditer(line):
                    for sec in re.findall(r'(?<!\d)\d{3}(?!\d)', group.group(1)):
                        found.setdefault(sec, block.get('location',''))
    return found


def _section_findings(blocks, course_code='', expected_sections=None):
    identified = detect_course_sections(blocks, course_code)
    summary = []
    if identified:
        summary = [_finding('course_sections', 'Course sections', 'document',
                            'passed', 'info', observed=', '.join(identified),
                            location=next(iter(identified.values())),
                            reason='Section numbers identified in the syllabus header.',
                            confidence=1, evidence={'sections': list(identified)})]
    if not expected_sections:
        return summary  # Sections are optional unless an expectation exists.
    expected = []
    for section in expected_sections:
        value = str(section).strip()
        if re.fullmatch(r'\d{3}',value) and value not in expected:
            expected.append(value)
    checks = [_finding('section_'+value,
                       'Section '+value+(' (Missing)' if value not in identified else ''),
                       'document','passed' if value in identified else 'failed',
                       'warning', expected=value,
                       observed=value if value in identified else 'Missing',
                       location=identified.get(value,''),
                       reason='Section located in syllabus header.' if value in identified
                       else 'Missing: expected section was not found in the syllabus header.',
                       confidence=1 if value in identified else 0,
                       evidence={'identified_sections':list(identified)})
              for value in expected]
    return summary + checks


def _title_equivalence(value):
    """Normalize course-level Roman numerals only at the end of a title."""
    tokens = letters(value).split()
    if tokens:
        romans = {'i':'1', 'ii':'2', 'iii':'3', 'iv':'4', 'v':'5'}
        tokens[-1] = romans.get(tokens[-1],tokens[-1])
    return ' '.join(tokens)


def _course_identifier_findings(course, blocks):
    source_url = course.get('source_url', '')
    expected = str(course.get('code') or '').strip()
    code = COURSE_IDENTIFIER.fullmatch(expected)
    if not code:
        return [_finding('catalog_course_prefix', 'Course prefix', 'catalog',
                         'review', 'warning', reason='The catalog course identifier is not configured in a recognizable prefix-and-number format.', url=source_url),
                _finding('catalog_course_number', 'Course number', 'catalog',
                         'review', 'warning', reason='The catalog course identifier is not configured in a recognizable prefix-and-number format.', url=source_url)]

    # Prefer explicit identifier fields and early headings; these are much
    # more reliable than course codes in prerequisites or related-course lists.
    identifiers = []
    label = re.compile(r'^\s*(?:course\s+(?:code|number|identifier)|course|class|subject)\s*[:\-|]\s*', re.I)
    unrelated = re.compile(r'^\s*(?:prerequisites?|corequisites?|recommended|related\s+courses?|cross[- ]listed)\s*[:\-]', re.I)
    for i, block in enumerate(blocks[:45]):
        raw = str(block.get('text') or '')
        for line in raw.replace(' | ', '\n').splitlines():
            line = line.strip()
            if not line or len(line) > 180 or unrelated.match(line):
                continue
            for found in COURSE_IDENTIFIER.finditer(line):
                prefix, number = found.group('prefix').upper(), found.group('number').upper()
                if prefix in NOT_COURSE_PREFIXES or re.fullmatch(r'20\d{2}', number):
                    continue  # e.g. FALL 2026 is the semester, not the course
                labeled = bool(label.match(line))
                heading = block.get('kind') == 'heading'
                # One code on a short, early title line is strong evidence.
                short_title_line = i < 12 and len(line.split()) <= 20
                if not (labeled or heading or short_title_line):
                    continue
                # The earliest labeled/heading code wins; a prerequisite mention
                # later in the syllabus must not override the course's identity.
                priority = (2 if labeled else 1 if heading else 0,
                            1 if i < 12 else 0,
                            1 if prefix == code.group('prefix').upper() and number == code.group('number').upper() else 0,
                            -i)
                identifiers.append((priority, prefix, number, found.group(0), block.get('location', '')))
    best = max(identifiers, key=lambda item:item[0]) if identifiers else None
    expected_prefix, expected_number = code.group('prefix').upper(), code.group('number').upper()
    parts = [('catalog_course_prefix', 'Course prefix', expected_prefix, 1),
             ('catalog_course_number', 'Course number', expected_number, 2)]
    output = []
    for finding_code, title, expected_value, ix in parts:
        if not best:
            output.append(_finding(finding_code, title, 'catalog', 'review', 'critical',
                expected_value, reason=f'The syllabus {title.lower()} was not located in a recognizable course identifier near the beginning of the document.', url=source_url))
            continue
        actual = best[ix]
        matched = actual == expected_value
        output.append(_finding(finding_code, title, 'catalog',
            'passed' if matched else 'failed', 'critical', expected_value, actual,
            best[4], f'The syllabus {title.lower()} matches the catalog.' if matched else
            f'The syllabus {title.lower()} differs from the selected catalog course identifier.',
            source_url, 1, evidence={'syllabus_course_code': best[3],
                                     'catalog_course_code': expected}))
    return output


def _check_course_title(expected, blocks, source_url='', course=None):
    """Match the *catalog value* against title-bearing syllabus text, not the label.

    "Course title" is a field name and must never be used as a semantic search
    target. In particular, a later heading such as "Course Materials and Support"
    is not evidence of the syllabus title. Exact title recognition is deterministic;
    nearby, possibly misspelled values are sent for human review only.
    """
    value = str(expected or '').strip()
    if not value or letters(value) in ('title','course title','course name'):
        return _finding('catalog_title', 'Course title', 'catalog', 'review', 'warning',
                        reason='No approved catalog course title is configured.', url=source_url)

    # A printed title may be a heading, a line in a table, or a label/value pair.
    label = re.compile(r'^\s*(?:(?:official\s+)?course\s+(?:title|name)|title)\s*[:\-|]\s*', re.I)
    compact_expected = letters(value)
    candidates = []
    mismatched = []
    code_titles = []
    catalog_code = COURSE_IDENTIFIER.fullmatch(str((course or {}).get('code') or '').strip())
    for i, block in enumerate(blocks[:60]):
        original = str(block.get('text') or '').strip()
        if not original:
            continue
        # Restrict location to the beginning of the syllabus, except for
        # explicitly labeled title fields which can occur in a cover table.
        lines = [line.strip() for line in original.replace(' | ', '\n').splitlines() if line.strip()]
        # Retain a course-code-plus-title table row as one title-bearing line.
        # Splitting `ADS 171-301 | Architectural CAD 1` at the pipe loses the
        # direct association between the catalog course ID and its title.
        if '|' in original and COURSE_IDENTIFIER.match(original):
            lines.insert(0, original.strip())
        for line in lines:
            labeled = bool(label.match(line))
            if i > 29 and not labeled:
                continue
            if len(line) > 250:
                continue
            cleaned = label.sub('', line).strip()
            # Treat the identifier as a separate field even when it precedes
            # the title in the same heading (e.g. CSC-220 Foundations...).
            code_at_start = COURSE_IDENTIFIER.match(cleaned)
            if code_at_start:
                # A three-digit section AFTER the course number belongs to
                # the identifier, not to the title: ADS171-301 | CAD 1.
                remainder = cleaned[code_at_start.end():]
                section = SECTION_AFTER_CODE.match(remainder)
                if section:
                    remainder = remainder[section.end():]
                    # Handle a multi-section header: 301/302 | Title.
                    while True:
                        continuation = SECTION_CONTINUATION.match(remainder)
                        if not continuation:
                            break
                        remainder = remainder[continuation.end():]
                cleaned = remainder.lstrip(' ,:|–—-;\t').strip()
            # A bare "Course Title" label is not a course title.
            if not cleaned or letters(cleaned) in ('title', 'course title', 'course name'):
                continue
            # Do not classify ordinary descriptive sentences as a title.
            looks_like_title = (labeled or len(cleaned) <= 140 and
                (i < 20 or block.get('kind') == 'heading') and
                not re.search(r'[.!?]\s*$', cleaned) and len(cleaned.split()) <= 17)
            if not looks_like_title:
                continue
            # The code-plus-title line is itself title evidence even if the
            # title is significantly different from the selected catalog.
            # This is stronger evidence than a fuzzy match to an unrelated
            # header later in the document.
            if (code_at_start and catalog_code and i < 20 and
                code_at_start.group('prefix').upper()==catalog_code.group('prefix').upper() and
                code_at_start.group('number').upper()==catalog_code.group('number').upper()):
                code_titles.append((i,block,cleaned))
            text = letters(cleaned)
            # Compare the *title* rather than scoring against the words "Course title".
            if re.search(r'(?<![a-z0-9])' + re.escape(compact_expected) + r'(?![a-z0-9])', text):
                candidates.append((1.0 if text == compact_expected else .98, i, block, cleaned))
            elif len(compact_expected) >= 8:
                score = similarity(cleaned, value)
                if score >= .89:
                    candidates.append((score, i, block, cleaned))
                elif labeled and len(cleaned) > 3:
                    mismatched.append((i, block, cleaned))
            elif labeled and len(cleaned) > 3:
                mismatched.append((i, block, line))
    # Label and value may be separate paragraphs or table lines.
    for i, block in enumerate(blocks[:35]):
        raw = str(block.get('text') or '').strip()
        if re.fullmatch(r'(?i)(?:official\s+)?(?:course\s+)?(?:title|name)\s*[:\-]?', raw):
            if i + 1 < len(blocks):
                next_text = str(blocks[i+1].get('text') or '').strip()
                if letters(next_text) == compact_expected:
                    candidates.append((1., i+1, blocks[i+1], next_text))

    if code_titles:
        # A matching code near the beginning identifies the syllabus title
        # field even when its wording does not match the catalog reference.
        _, block, found_text = min(code_titles,key=lambda item:item[0])
        score = similarity(found_text,value)
        if _title_equivalence(found_text)==_title_equivalence(value):
            result='passed'
            explanation=('The syllabus course title matches the selected catalog title.'
                         if letters(found_text)==compact_expected else
                         'The syllabus course title matches after Roman/Arabic numeral normalization.')
            if course is not None and not course.get('last_verified_at'):
                result='review'
                explanation+=' The stored catalog reference has not been independently verified against its official source.'
        else:
            result='review' if score>=.70 else 'failed'
            explanation='The course title was located after the course identifier, but its wording differs from the catalog. Confirm the title manually.'
        return _finding('catalog_title','Course title','catalog',result,'warning',
            value,found_text,block.get('location',''),explanation,source_url,score,
            evidence={'catalog_course_code':(course or {}).get('code',''),
                      'catalog_academic_year':(course or {}).get('academic_year','')})
    if candidates:
        score, _, block, found_text = sorted(candidates, key=lambda row:(row[0], -row[1]), reverse=True)[0]
        if score >= .98:
            result = 'passed'
            explanation = 'The syllabus course title matches the selected catalog course title.'
        else:
            result = 'review'
            explanation = 'A similar course title was located, but the wording differs from the catalog. Confirm the title manually.'
        if result == 'passed' and course is not None and not course.get('last_verified_at'):
            result = 'review'
            explanation += ' The stored catalog reference has not been independently verified against its official source.'
        return _finding('catalog_title','Course title','catalog',result,'warning',
            value,found_text,block.get('location',''),explanation,source_url,score,
            evidence={'catalog_course_code':(course or {}).get('code',''), 'catalog_academic_year':(course or {}).get('academic_year','')})
    if mismatched:
        _, block, text = mismatched[0]
        return _finding('catalog_title','Course title','catalog','failed','warning',
            value,text,block.get('location',''),
            'An explicit title field was found, but its value differs from the selected catalog course title. Correct the mismatch or verify the source.',
            source_url,.6)
    return _finding('catalog_title','Course title','catalog','review','warning',
        value,'','','The catalog course title was not located in a recognizable title field near the beginning of the syllabus. No unrelated section was substituted.',source_url)


def audit_document(extracted,requirements,course=None,template=None,use_ai=True):
    blocks=extracted['blocks']; full=extracted['text']; findings=[]
    code=infer_course_code(full)
    if not full.strip():
        findings.append(_finding('extraction','Document text','document','review','critical',reason='No text could be extracted. OCR may be unavailable or scan unreadable.'))
        return code,findings
    if extracted.get('ocr_pages') and any(x<0 for x in extracted['ocr_pages']):
        findings.append(_finding('ocr','OCR coverage','document','review','warning',reason='OCR was not available for one or more image-based pages. Some text may be missing.'))
    # Section detection is independent of catalog title, and never changes the
    # stored course code. Expected sections are optional per audit upload.
    findings.extend(_section_findings(blocks, (course or {}).get('code') or code,
                                      extracted.get('expected_sections')))
    if course:
        # Validate identifier components individually, independent of title.
        findings.extend(_course_identifier_findings(course, blocks))
        for key,label in [('title','Course title'),('description','Course description'),('credits','Credit hours'),('prerequisites','Prerequisites')]:
            value=course.get(key,'')
            if not value: continue
            mode='exact' if key=='description' else 'semantic' if key in ('title','prerequisites') else 'exact'
            # Course title is data from the selected catalog record, not a heading keyword.
            # Other fields continue through the original rule engine.
            if key=='title':
                finding=_check_course_title(value,blocks,course.get('source_url',''),course)
            else:
                finding=_check_text(label,value,mode,blocks,'critical' if key=='description' else 'warning','catalog',keywords=','.join(HEADINGS.get(key,[])),source_url=course.get('source_url',''),use_ai=use_ai)
            finding['code']='catalog_'+key
            if key=='description' and not course.get('last_verified_at'):
                if finding['status']=='passed': finding['status']='review'
                finding['explanation']+=' The catalog reference has not been verified against its source.'
            findings.append(finding)
    elif code:
        findings.append(_finding('course_reference','Course catalog reference','catalog','review','warning',observed=code,reason='No matching institution/course/year reference is available. Official catalog validation could not be completed.'))
    for req in requirements:
        active_year=req.get('academic_year','')
        try: variants=json.loads(req.get('variants_json','[]'))
        except Exception: variants=[]
        finding=_check_text(req['name'],req.get('expected_text',''),req['mode'],blocks,req['severity'],req['category'],
            req['id'],variants,req.get('keywords',''),req.get('source_url',''),use_ai=use_ai)
        finding['code']='req_'+str(req['id'])
        findings.append(finding)
    if template:
        try: sections=json.loads(template.get('sections_json') or '[]')
        except Exception: sections=[]
        for section in sections:
            if not section.get('required'): continue
            # The official course description is already checked above using
            # the selected catalog reference. A second template heading check
            # for the same item creates duplicate/conflicting findings.
            # If no catalog description exists, keep the structural check.
            heading_name=letters(section.get('heading',''))
            if (course and str(course.get('description') or '').strip() and
                    heading_name in ('catalog description',
                                     'catalog description including prerequisites',
                                     'course description',
                                     'course description including prerequisites')):
                continue
            mode=section.get('mode','heading')
            if mode not in ('exact','semantic','heading','present'):mode='heading'
            expected=section.get('expected_text','') if mode in ('exact','semantic') else ''
            match=_check_text(section['heading'],expected,mode,blocks,'warning','template',
                              keywords=section['heading'],use_ai=use_ai,
                              heading_aliases=section.get('alternative_headings',[]))
            match['code']='template_'+section['heading'].lower().replace(' ','_')[:70]
            findings.append(match)
    return code,findings
