/* Syllabus Auditor: section-aware uploads, DOCX preview, wildcard guidance.
 * Loaded after app.js. Uses its public same-origin UI helpers and CSRF session.
 */
'use strict';
(() => {
  const sectionRegex = /^\d{3}$/;
  const normalizeList = text => String(text || '').split(/[\s,;/]+/).map(s => s.trim()).filter(Boolean);
  const validList = text => {
    const list = [...new Set(normalizeList(text))];
    if (list.length > 30 || list.some(s => !sectionRegex.test(s))) {
      throw Error('Each expected section must be exactly three digits, separated by commas (for example 301, 302).');
    }
    return list;
  };

  function guessedSection(filename) {
    // A file named ADS171-302.docx can declare its own expected section.
    const match = String(filename).match(/[A-Za-z]{2,5}\s*[-_ ]?\s*\d{3,4}\s*[-_ ]\s*(\d{3})(?!\d)/);
    return match?.[1] || '';
  }

  function showFileSections() {
    const zone = document.getElementById('sa-file-sections');
    if (!zone) return;
    const previous = new Map([...zone.querySelectorAll('input[data-filename]')]
      .map(field => [field.dataset.filename, field.value]));
    zone.innerHTML = S.files.filter(file => !file.name.toLowerCase().endsWith('.zip'))
      .map(file => `<label class="sa-section-file-row"><span>${esc(file.name)}</span>` +
        `<input type="text" data-filename="${attr(file.name)}" ` +
        `placeholder="Optional, e.g. 301, 302" value="${attr(previous.get(file.name) ?? guessedSection(file.name))}" ` +
        `aria-label="Expected sections for ${attr(file.name)}"></label>`).join('');
    if (S.files.some(file => file.name.toLowerCase().endsWith('.zip'))) {
      zone.insertAdjacentHTML('beforeend', '<p class="tiny muted">For ZIP uploads, use the batch default above. ' +
        'Individual file expectations can be set when uploading files separately.</p>');
    }
  }

  function insertSectionFields() {
    const form = document.getElementById('upload-form');
    if (!form || document.getElementById('sa-sections-config')) return;
    const panel = document.createElement('section');
    panel.id = 'sa-sections-config';
    panel.className = 'sa-sections-config';
    panel.innerHTML = `<div class="sa-section-help"><strong>Course sections (optional)</strong>` +
      `<p class="tiny muted">The auditor detects three-digit sections after a course number, such as ` +
      `<code>ADS171-301</code> and <code>ADS171-302</code>. If an expected section is absent, ` +
      `its result will say <strong>Missing</strong>. Leave the fields empty when no section is required.</p></div>` +
      `<label class="sa-section-default">Expected sections for every uploaded document (optional)` +
      `<input id="sa-batch-sections" type="text" placeholder="Example: 301, 302" autocomplete="off">` +
      `<small>Each uploaded syllabus is checked individually. Different documents can specify separate sections below.</small></label>` +
      `<div id="sa-file-sections" class="sa-file-sections"></div>`;
    const drop = form.querySelector('#dropzone');
    form.insertBefore(panel, drop || form.lastElementChild);
    showFileSections();
  }

  const originalRenderCheck = renderCheck;
  renderCheck = async (...args) => {
    const result = await originalRenderCheck(...args);
    insertSectionFields();
    return result;
  };
  const originalFilesDisplay = filesDisplay;
  filesDisplay = (...args) => {
    const result = originalFilesDisplay(...args);
    showFileSections();
    return result;
  };

  const originalApi = api;
  api = async (url, opt = {}) => {
    if (url !== '/api/audits/upload' || opt.method !== 'POST') {
      return originalApi(url, opt);
    }
    // Read expectations BEFORE the original upload view is replaced by its
    // progress dialog. Never alter the uploaded files or filenames.
    const defaults = validList(document.getElementById('sa-batch-sections')?.value || '');
    const byFilename = {};
    document.querySelectorAll('#sa-file-sections input[data-filename]').forEach(field => {
      const sections = validList(field.value);
      if (sections.length) byFilename[field.dataset.filename] = sections;
    });
    const result = await originalApi(url, opt);
    if (result?.job_id && (defaults.length || Object.keys(byFilename).length)) {
      try {
        await originalApi(`/api/jobs/${result.job_id}/expected-sections`, {
          method: 'POST', body: {sections: defaults, by_filename: byFilename}
        });
      } catch (error) {
        notify('Upload succeeded, but expected sections could not be saved: ' + error.message, 'error');
      }
    }
    return result;
  };

  async function showOriginalDocx(id) {
    const audit = S.detail?.audit;
    if (!audit || audit.id !== id || audit.filetype !== '.docx') return;
    // Fetch the authenticated same-origin preview as text. Never embed the
    // endpoint in an iframe: the application deliberately sends DENY headers.
    const response = await fetch(`/api/audits/${id}/original-docx`, {credentials:'same-origin'});
    if (!response.ok) throw Error('The original DOCX preview could not be loaded.');
    const markup = await response.text();
    const parsed = new DOMParser().parseFromString(markup, 'text/html');
    const source = parsed.querySelector('.page');
    if (!source) throw Error('The DOCX preview did not contain readable content.');
    $('modal').classList.add('sa-document-modal');
    modal(modalHead('Original DOCX preview') +
      `<div class="sa-docx-toolbar"><span class="muted tiny">Page layout is approximate. The original DOCX is unchanged.</span>` +
      `<button type="button" class="btn small" id="sa-docx-download">Download original</button></div>` +
      `<div class="sa-docx-viewport"><main class="sa-docx-page" id="sa-docx-page"></main></div>`);
    // The server outputs only escaped paragraph/run text, a small allowlist of
    // formatting tags, and safe inlined raster images. No scripts or links.
    document.getElementById('sa-docx-page').innerHTML = source.innerHTML;
    document.getElementById('sa-docx-download')?.addEventListener('click', () => {
      download(`/api/audits/${id}/document`, audit.filename).catch(error => notify(error.message,'error'));
    });
  }

  // Capture only DOCX click events. The existing PDF viewer remains unchanged.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-act="open-original"]');
    if (!button || S.detail?.audit?.filetype !== '.docx') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    showOriginalDocx(Number(button.dataset.id)).catch(error => notify(error.message, 'error'));
  }, true);

  const originalRenderAuditDetail = renderAuditDetail;
  renderAuditDetail = async (...args) => {
    const result = await originalRenderAuditDetail(...args);
    const audit = S.detail?.audit;
    const open = document.querySelector('[data-act="open-original"]');
    if (open && audit?.filetype === '.docx') open.textContent = 'View original DOCX';
    const identified = (S.detail?.findings || []).filter(f =>
      f.code === 'course_sections' || String(f.code).startsWith('section_'));
    if (identified.length) {
      const summary = document.createElement('div');
      summary.className = 'sa-section-summary';
      const missing = identified.filter(f => f.status === 'failed');
      const presentSummary = identified.find(f => f.code === 'course_sections');
      const present = presentSummary ? [presentSummary] : identified.filter(f => f.status === 'passed');
      summary.innerHTML = `<strong>Course sections</strong><div>` +
        present.map(f => `<span class="sa-section-present">${esc(f.observed)}</span>`).join('') +
        missing.map(f => `<span class="sa-section-missing">${esc(f.expected)}: Missing</span>`).join('') +
        '</div>';
      const detail = document.querySelector('.audit-detail');
      detail?.parentElement?.insertBefore(summary, detail);
    }
    return result;
  };

  // Explain the count-based heading wildcard syntax where users configure
  // templates. Leading bold markers such as **GRADING POLICY are not wildcards.
  const originalTemplateEdit = templateEdit;
  templateEdit = (...args) => {
    const result = originalTemplateEdit(...args);
    const list = document.querySelector('#template-section-list');
    if (list && !document.getElementById('sa-wildcard-help')) {
      const hint = document.createElement('p');
      hint.id = 'sa-wildcard-help';
      hint.className = 'tiny muted';
      hint.textContent = 'Heading wildcards: Grading * matches Grading Policy or Grading Rubric. ' +
        'Student ** matches Student Materials or Student Materials and Textbooks. ' +
        'Each * allows one meaningful word after the explicit heading words; linking words such as "and" are ignored.';
      list.parentElement.insertBefore(hint,list);
    }
    return result;
  };
})();
