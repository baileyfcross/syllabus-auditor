/* Syllabus Auditor desktop quality updates: one current source row, bulk delete UI.
 * Loaded after app.js and audit_extensions.js; no source code installer required.
 */
'use strict';
(() => {
  // Keep saved history in the database; show one newest row per source target.
  // Other API calls, including the section expectations wrapper, are unchanged.
  const priorApi = api;
  api = (url, ...args) => {
    if (typeof url === 'string' && url.startsWith('/api/source-checks')) {
      url = url.replace('/api/source-checks', '/api/source-monitor/current');
    }
    return priorApi(url,...args);
  };

  // Use the exact requested label instead of the generic lowercase pill text.
  const priorRenderSources = renderSources;
  renderSources = async (...args) => {
    const result = await priorRenderSources(...args);
    document.querySelectorAll('.pill.most_recent').forEach(tag => {
      tag.textContent = 'Most Recent';
      tag.setAttribute('title', 'Stored reference text was found on the current official source page.');
    });
    return result;
  };

  // Add a guarded admin-only destructive action to the Audit Results page.
  const priorRenderAudits = renderAudits;
  renderAudits = async (...args) => {
    const result = await priorRenderAudits(...args);
    if (!isAdmin()) return result;
    const actions = document.querySelector('.page-intro .page-actions') ||
      document.querySelector('.page-intro .actions');
    if (actions && !actions.querySelector('[data-act="sa-delete-all"]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn small danger';
      button.dataset.act = 'sa-delete-all';
      button.textContent = 'Delete All Audit Results';
      actions.appendChild(button);
    }
    return result;
  };

  async function showDeleteConfirmation() {
    const institutionId = Number(S.inst) || null;
    const query = institutionId ? '?institution_id=' + institutionId : '';
    const stats = await api('/api/audit-maintenance/summary' + query);
    const inst = (S.institutions || []).find(item => item.id === institutionId);
    const label = inst?.name || 'All institutions';
    modal(modalHead('Delete All Audit Results') +
      `<div class="stack sa-delete-all-warning">` +
      `<p>This permanently deletes <strong>${stats.syllabi} syllabus records</strong> ` +
      `and <strong>${stats.audits} audit revisions</strong> in <strong>${esc(label)}</strong>, ` +
      `including stored findings, history, uploaded originals and approved copies.</p>` +
      `<p><strong>Course catalog entries, required policies, templates and source monitor records are not deleted.</strong></p>` +
      `<p>This action cannot be undone. Make a backup before continuing.</p>` +
      `<label for="sa-delete-all-confirm">Type <code>DELETE ALL AUDIT RESULTS</code> to confirm</label>` +
      `<input id="sa-delete-all-confirm" autocomplete="off" spellcheck="false" ` +
      `placeholder="DELETE ALL AUDIT RESULTS" />` +
      `<div class="form-footer">`+
      `${aButton('Cancel','modal-close')}` +
      `<button type="button" class="btn danger" data-act="sa-confirm-delete-all" ` +
      `data-institution="${institutionId ?? ''}" data-count="${Number(stats.audits)}" ` +
      `${stats.audits ? '' : 'disabled'}>Permanently delete ${Number(stats.audits)} audit results</button>`+
      `</div></div>`);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-act]');
    if (!button) return;
    const action = button.dataset.act;
    if (action !== 'sa-delete-all' && action !== 'sa-confirm-delete-all') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action === 'sa-delete-all') {
      showDeleteConfirmation().catch(error => notify(error.message,'error'));
      return;
    }
    const phrase = document.getElementById('sa-delete-all-confirm')?.value || '';
    if (phrase.trim() !== 'DELETE ALL AUDIT RESULTS') {
      notify('Type DELETE ALL AUDIT RESULTS exactly to confirm.','error');
      return;
    }
    if (button.disabled) return;
    button.disabled = true;
    const raw = button.dataset.institution;
    const institutionId = raw ? Number(raw) : null;
    api('/api/audit-maintenance/delete-all',{
      method:'POST',
      body:{institution_id:institutionId, expected_count:Number(button.dataset.count),
        confirmation:phrase.trim()}
    }).then(result => {
      closeModal();
      notify(`${result.deleted_audits} audit revisions permanently deleted.`, 'success');
      return renderAudits();
    }).catch(error => {
      notify(error.message,'error');
      button.disabled = false;
    });
  },true);
})();
