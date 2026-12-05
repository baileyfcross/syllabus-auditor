/* Syllabus Auditor: template export/import UI, backed by authenticated local endpoints.
 * Additive: no installers and no changes to existing template editing behavior.
 */
'use strict';
(() => {
  const baseTemplates = renderTemplates;
  renderTemplates = async (...args) => {
    const result = await baseTemplates(...args);
    const rows = [...document.querySelectorAll('.table-scroll tbody tr')];
    // The base table is populated from the same S.dataset in the same order.
    for (const [index, item] of (S.dataset || []).entries()) {
      const actions = rows[index]?.querySelector('.table-actions');
      if (!actions || actions.querySelector('[data-act="sa-template-export"]')) continue;
      const button = document.createElement('button');
      button.className = 'btn small';
      button.type = 'button';
      button.dataset.act = 'sa-template-export';
      button.dataset.id = item.id;
      button.textContent = 'Export shared ZIP';
      button.title = 'Download the original master and saved template configuration';
      actions.appendChild(button);
    }
    if (isAdmin()) {
      const actions = document.querySelector('.page-intro .page-actions') ||
        document.querySelector('.page-intro .actions');
      if (actions && !actions.querySelector('[data-act="sa-template-import"]')) {
        const button = document.createElement('button');
        button.className = 'btn small';
        button.type = 'button';
        button.dataset.act = 'sa-template-import';
        button.textContent = 'Import shared template';
        actions.appendChild(button);
      }
    }
    return result;
  };

  // Also make export available from the template editor. Edits need to be
  // saved before export, because the portable ZIP represents saved settings.
  const oldTemplateEdit = templateEdit;
  templateEdit = (id) => {
    const result = oldTemplateEdit(id);
    const footer = document.querySelector('#template-update .form-footer');
    if (footer && !footer.querySelector('[data-act="sa-template-export"]')) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn small';
      button.dataset.act = 'sa-template-export';
      button.dataset.id = id;
      button.textContent = 'Export saved template';
      button.title = 'Save changes before exporting; unsaved changes are not included';
      footer.prepend(button);
    }
    return result;
  };

  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-act]');
    if (!button) return;
    const action = button.dataset.act;
    if (action !== 'sa-template-export' && action !== 'sa-template-import') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action === 'sa-template-export') {
      const id = Number(button.dataset.id);
      const record = (S.dataset || []).find(item => Number(item.id) === id);
      if (!record || !Number.isInteger(id)) {
        notify('Template not found. Reopen Syllabus Templates.','error');
        return;
      }
      download(`/api/template-sharing/${id}/export`, `${record.name.replace(/[^a-zA-Z0-9._-]+/g,'-')}-shared-template.zip`)
        .then(() => notify('Saved template bundle exported.','success'))
        .catch(error => notify(error.message,'error'));
      return;
    }
    modal(modalHead('Import shared template') +
      '<div class="stack">' +
      '<p>Import a ZIP previously exported from Syllabus Auditor. This creates a new template and keeps its saved required headings and alternative wording.</p>' +
      '<p class="muted tiny">Attached policies are copied as inactive drafts for administrator review. Existing templates and policies will not be changed.</p>' +
      '<form class="stack" id="sa-shared-template-form">' +
      '<label for="sa-shared-template-file">Shared template ZIP</label>' +
      '<input type="file" id="sa-shared-template-file" accept=".zip,application/zip" required />' +
      '<div class="form-footer">' + aButton('Cancel','modal-close') +
      '<button type="submit" class="btn primary">Import template</button></div></form></div>');
  }, true);

  document.addEventListener('submit', event => {
    if (event.target?.id !== 'sa-shared-template-form') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const input = document.getElementById('sa-shared-template-file');
    const chosen = input?.files?.[0];
    if (!chosen) {
      notify('Choose a shared template ZIP.','error');
      return;
    }
    const button = event.target.querySelector('[type=submit]');
    if (button) button.disabled = true;
    const payload = new FormData();
    payload.set('institution_id', String(needInstitution()));
    payload.set('file',chosen,chosen.name);
    api('/api/template-sharing/import', {method:'POST',body:payload})
      .then(result => {
        closeModal();
        notify(`Imported ${result.name}; ${result.linked_policies_pending_review} attached policy draft(s) require review.`, 'success');
        return renderTemplates();
      }).catch(error => {
        notify(error.message,'error');
        if (button) button.disabled = false;
      });
  }, true);
})();
