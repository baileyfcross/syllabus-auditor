/* Syllabus Auditor SPA: dependency-free, same-origin and CSP-friendly. */
'use strict';
const S={user:null,route:'dashboard',inst:0,detail:null,selectedFinding:null,files:[],poll:null,activeJob:null,dataset:[],q:'',catalogSubject:'',catalogSearch:'',desktop:false,desktopPasswordRequired:false,missingCourses:[],missingPrompted:false,catalogSelections:new Map(),catalogImportView:null,pdfPreview:null};
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const attr=v=>esc(v);
const I={dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',scan:'<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/><path d="m9 12 2 2 4-4"/>',files:'<path d="M14 2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',book:'<path d="M3 19.5V4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v15.5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2A2 2 0 0 0 5 22h14"/>',shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.07-2 2-.07-.06a1.7 1.7 0 0 0-1.9-.33l-.1.04V21h-4v-2.4a1.7 1.7 0 0 0-1.9-.04l-.1.04-1.7 1.7-2.8-2.8 1.7-1.7A1.7 1.7 0 0 0 6.5 14H4v-4h2.4A1.7 1.7 0 0 0 6 8.1L4.3 6.4 7.1 3.6l1.7 1.7A1.7 1.7 0 0 0 10.5 5V2.7h4V5A1.7 1.7 0 0 0 16.4 5l1.7-1.7 2.8 2.8-1.7 1.7a1.7 1.7 0 0 0-.4 2.2H21v4h-1.6Z"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5"/><path d="M4 17v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',chart:'<path d="M3 3v18h18M7 17v-4M12 17V7M17 17v-8"/>',globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a17 17 0 0 1 0 20M12 2a17 17 0 0 0 0 20"/>',plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="M18 6 6 18M6 6l12 12"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',refresh:'<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>',right:'<path d="m9 18 6-6-6-6"/>',brain:'<path d="M12 18V5a3 3 0 0 0-6 0 4 4 0 0 0-2 7 4 4 0 0 0 2 7 3 3 0 0 0 6-1ZM12 18V5a3 3 0 0 1 6 0 4 4 0 0 1 2 7 4 4 0 0 1-2 7 3 3 0 0 1-6-1Z"/>',lock:'<rect x="4" y="11" width="16" height="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',alert:'<path d="m12 2 10 18H2L12 2Z"/><path d="M12 9v4m0 4h.01"/>',eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name]||I.files}</svg>`;
const pill=st=>`<span class="pill ${esc(st)}">${esc(String(st||'unknown').replaceAll('_',' '))}</span>`;
const compliance=a=>a.approved_at?'approved':a.status!=='complete'?a.status:a.failed?'failed':a.review?'review':a.warnings?'warning':'passed';
const aButton=(label,act,extra='',cls='small')=>`<button class="btn sa-button tw:inline-flex tw:items-center tw:justify-center tw:gap-2 ${cls}" data-act="${act}" ${extra}>${label}</button>`;
const prettyDate=s=>s?new Date(s).toLocaleString():'-';
const isAdmin=()=>S.user?.role==='admin';
async function api(url,opt={}){
 const method=opt.method||'GET', headers={...(opt.headers||{})};
 if(S.user && !['GET','HEAD'].includes(method))headers['X-CSRF-Token']=S.user.csrf;
 if(opt.body && !(opt.body instanceof FormData) && typeof opt.body==='object'){headers['Content-Type']='application/json';opt.body=JSON.stringify(opt.body)}
 let resp;
 try {resp=await fetch(url,{credentials:'same-origin',...opt,method,headers})}
 catch(err){throw Error(`Could not connect to the local Syllabus Auditor service: ${err?.message||'Network request failed'}`)}
 if(!resp.ok){let msg=`Request failed (HTTP ${resp.status}${resp.statusText?' '+resp.statusText:''})`;try{const j=await resp.json();if(j&&j.detail)msg=typeof j.detail==='string'?j.detail:JSON.stringify(j.detail)}catch{}
  if(resp.status===401 && S.user){S.user=null;if(S.desktop&&!S.desktopPasswordRequired)notify('Your local session ended. Restart the desktop application to sign in again.','error');else loginUI()}
  throw Error(msg)}
 if(resp.status===204)return null;
 return resp.headers.get('content-type')?.includes('application/json')?resp.json():resp.blob();
}
function notify(message,type=''){const elt=document.createElement('div');elt.className='toast '+type;elt.textContent=message;$('toast').appendChild(elt);setTimeout(()=>elt.remove(),4500)}
function modal(html){const dialog=$('modal');dialog.classList.remove('sa-import-confirm');$('modalContent').innerHTML=html;if(!dialog.open)dialog.showModal()}
function closeModal(){S.pdfPreview=null;$('modal').classList.remove('sa-document-modal','sa-import-confirm');$('modalContent').innerHTML='';$('modal').close()}
function modalHead(title){return `<div class="modal-title sa-toolbar tw:flex tw:items-center tw:justify-between tw:gap-3"><h2 id="modalTitle">${esc(title)}</h2>${aButton(icon('close'),'modal-close','','ghost small')}</div>`}
// Render original PDF pages securely inside the existing desktop window.
// Page images use the authenticated localhost API; no external browser,
// embedded PDF plugin, public URL, or third-party service is required.
async function openOriginalPdfViewer(id){
 const info=await api(`/api/audits/${id}/original-pdf`);
 if(!info.pages)throw Error('The original PDF has no readable pages.');
 S.pdfPreview={id,page:1,pages:info.pages,pageSizes:info.page_sizes||[],zoom:1,requestId:0};
 $('modal').classList.add('sa-document-modal');
 modal(modalHead('Original PDF')+
 `<div class="sa-pdf-toolbar" role="toolbar" aria-label="PDF page navigation">
  ${aButton('Previous page','pdf-previous')}<strong id="sa-pdf-count" aria-live="polite"></strong>
  ${aButton('Next page','pdf-next')}<span class="sa-pdf-toolbar-spacer"></span>
  ${aButton('−','pdf-zoom-out','','small')}<span id="sa-pdf-zoom" aria-live="polite"></span>
  ${aButton('+','pdf-zoom-in','','small')}
  ${aButton(icon('download')+' Download original','pdf-download')}
 </div>
 <div class="sa-pdf-viewport" id="sa-pdf-viewport"><div class="sa-pdf-loading" id="sa-pdf-loading">Loading original PDF page…</div><img id="sa-pdf-page" alt="Original PDF page" hidden></div>`);
 showOriginalPdfPage();
}
function showOriginalPdfPage(){
 const p=S.pdfPreview;
 if(!p)return;
 const previous=document.querySelector('[data-act="pdf-previous"]');
 const next=document.querySelector('[data-act="pdf-next"]');
 if(previous)previous.disabled=p.page<=1;
 if(next)next.disabled=p.page>=p.pages;
 $('sa-pdf-count').textContent=`Page ${p.page} of ${p.pages}`;
 $('sa-pdf-zoom').textContent=`${Math.round(p.zoom*100)}%`;
 const img=$('sa-pdf-page'),loading=$('sa-pdf-loading'),viewport=$('sa-pdf-viewport');
 const pageSize=p.pageSizes[p.page-1]||{width:612,height:792};
 const pdfWidth=Math.max(1,Number(pageSize.width)||612);
 const pdfHeight=Math.max(1,Number(pageSize.height)||792);
 // Display size and raster resolution are separate. A fixed low-resolution
 // bitmap enlarged with CSS is blurry, especially when users change zoom.
 // Rasterize at >=2 device pixels per displayed CSS pixel, within the
 // backend's bounded page allocation. This also remains crisp when zooming out.
 const availableWidth=Math.max(260,viewport.clientWidth-32);
 const baseWidth=Math.min(pdfWidth*1.35,availableWidth);
 const displayWidth=Math.round(baseWidth*p.zoom);
 const density=Math.max(2,Math.min(3,window.devicePixelRatio||1));
 const safeScale=Math.min(4.0,4800/pdfWidth,4800/pdfHeight,
   Math.sqrt(12000000/(pdfWidth*pdfHeight)));
 const renderScale=Math.max(.6,Math.min(safeScale,displayWidth*density/pdfWidth));
 const requestId=++p.requestId;
 img.hidden=true;loading.hidden=false;loading.textContent='Rendering original PDF page…';
 img.style.width=`${displayWidth}px`;
 const requested=`/api/audits/${p.id}/original-pdf/${p.page}?zoom=${renderScale.toFixed(3)}`;
 img.onload=()=>{if(!S.pdfPreview||S.pdfPreview!==p||p.requestId!==requestId)return;
   img.hidden=false;loading.hidden=true;};
 img.onerror=()=>{if(!S.pdfPreview||S.pdfPreview!==p||p.requestId!==requestId)return;
   loading.hidden=false;loading.textContent='Unable to render this PDF page. Try a lower zoom level or download the original.';};
 img.alt=`Original PDF page ${p.page} of ${p.pages}`;
 img.src=requested;
}

function input(name,label,value='',type='text',hint='',required=false){return `<div class="field sa-field tw:flex tw:flex-col tw:gap-2"><label for="f-${esc(name)}">${esc(label)}</label><input id="f-${esc(name)}" name="${esc(name)}" type="${type}" value="${attr(value)}" ${required?'required':''}/>${hint?`<span class="hint">${esc(hint)}</span>`:''}</div>`}
function textarea(name,label,value='',hint='',required=false){return `<div class="field sa-field tw:flex tw:flex-col tw:gap-2"><label for="f-${esc(name)}">${esc(label)}</label><textarea id="f-${esc(name)}" name="${esc(name)}" ${required?'required':''}>${esc(value)}</textarea>${hint?`<span class="hint">${esc(hint)}</span>`:''}</div>`}
function selectField(name,label,options,value=''){return `<div class="field sa-field tw:flex tw:flex-col tw:gap-2"><label for="f-${esc(name)}">${esc(label)}</label><select id="f-${esc(name)}" name="${esc(name)}">${options.map(o=>`<option value="${attr(o[0])}" ${String(o[0])===String(value)?'selected':''}>${esc(o[1])}</option>`).join('')}</select></div>`}
function checkField(name,label,value=false){return `<label class="checkbox-row"><input type="checkbox" name="${esc(name)}" ${value?'checked':''}><div><strong>${esc(label)}</strong></div></label>`}
function formDataObj(form){const data=Object.fromEntries(new FormData(form));for(const c of form.querySelectorAll('input[type=checkbox]'))data[c.name]=c.checked;return data}
function formFooter(label='Save changes'){return `<div class="form-footer">${aButton('Cancel','modal-close','','small')}<button class="btn primary" type="submit">${esc(label)}</button></div>`}
function sectionIntro(title,desc,buttons=''){return `<div class="page-intro"><div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div><div class="actions page-actions">${buttons}</div></div>`}
const empty=(message,button='')=>`<div class="empty">${icon('files')}<strong>${esc(message)}</strong>${button}</div>`;
const table=(headers,rows)=>`<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${headers.length}"><span class="muted">No records yet</span></td></tr>`}</tbody></table></div>`;
const stat=(label,number,ic,note)=>`<div class="panel stat"><div class="stat-label">${esc(label)}</div><div class="stat-number">${number}</div><div class="stat-icon">${icon(ic)}</div><div class="stat-note">${esc(note)}</div></div>`;
function loginUI(setup=false){
 $('app').innerHTML=`<main class="auth-screen"><div class="auth-card"><div class="auth-icon">${icon('shield')}</div><h1>${setup?'Set up Syllabus Auditor':S.desktop?'Unlock Syllabus Auditor':'Welcome back'}</h1><p>${setup?'Create the first administrator account. Your one-time setup token appears in the server startup logs and data/bootstrap-token.txt.':(S.desktop?'Enter your desktop password to unlock this computer.':'Sign in to securely review and verify course syllabi.')}</p><form id="${setup?'setup-form':'login-form'}" class="stack">${setup?input('token','First-run setup token','','password','From the server console or Docker logs',true):''}${input('username','Username',S.desktop?'desktop-local':'','text','',true)}${input('password',setup?'Administrator password':'Password','','password',setup?'12 characters minimum':'',true)}<button class="btn primary" type="submit">${setup?'Create administrator':'Sign in'}</button></form><div class="auth-caption">Private document validation · Self-hosted AI · No external AI APIs</div></div></main>`;
}
const navItems=[['dashboard','Overview','dashboard'],['check','Check Syllabi','scan'],['audits','Audit Results','files'],['templates','Templates','book'],['policies','Required Policies','shield'],['catalog','Course Catalog','book'],['sources','Source Monitor','globe'],['history','History & Reports','history'],['settings','Settings','settings']];
function shell(){
 const path=S.route.split('/')[0]; const instOptions=`<option value="0">All institutions</option>`+(S.institutions||[]).map(i=>`<option value="${i.id}" ${Number(S.inst)===i.id?'selected':''}>${esc(i.name)}</option>`).join('');
 $('app').innerHTML=`<div class="shell"><aside class="sidebar"><div class="brand"><span class="brand-mark">${icon('shield')}</span><div><div class="brand-name">Syllabus Auditor</div><div class="brand-sub">COMPLIANCE WORKSPACE</div></div></div><div class="side-section">Workspace</div>${navItems.slice(0,3).map(([r,label,ic])=>`<button class="nav-item ${path===r?'active':''}" data-route="${r}">${icon(ic)}<span class="nav-text">${label}</span></button>`).join('')}<div class="side-section">Manage</div>${navItems.slice(3,7).map(([r,label,ic])=>`<button class="nav-item ${path===r?'active':''}" data-route="${r}">${icon(ic)}<span class="nav-text">${label}</span></button>`).join('')}<div class="side-section">System</div>${navItems.slice(7).map(([r,label,ic])=>`<button class="nav-item ${path===r?'active':''}" data-route="${r}">${icon(ic)}<span class="nav-text">${label}</span></button>`).join('')}<div class="side-footer"><div>${S.desktop?'Local desktop user':'Signed in as'} <strong>${esc(S.desktop?'Desktop User':S.user.username)}</strong><div>${esc(S.user.role)}</div></div>${S.desktop?'':`<button data-act="logout">Sign out</button>`}</div></aside><div class="workspace"><div class="topbar"><div class="breadcrumbs">WORKSPACE / ${esc(navItems.find(x=>x[0]===path)?.[1]||'Audit detail')}</div><div class="topbar-right"><select id="institution-switch" class="select-inst" aria-label="Choose institution">${instOptions}</select><div class="avatar" title="${esc(S.user.username)}">${esc(S.user.username[0].toUpperCase())}</div></div></div><main id="content" class="content"><div class="loading-screen" style="height:260px"><div class="spinner"></div>Loading...</div></main></div></div>`;
}
function needInstitution(){return S.inst || S.institutions?.[0]?.id || 0}
function noInst(){return sectionIntro('Institution required','Create an institution to configure templates, catalog records and policies.')+empty('No institution configured',isAdmin()?aButton('Add institution','inst-add','','primary'):'Ask your administrator to add one')}
function aiBanner(ai){return ai?.available?'':`<div class="status-banner warn">${icon('alert')}<div><strong>Embedded AI unavailable:</strong> ${esc(ai?.description||'Runtime not detected')}. Rule-based checks still run. The offline GGUF model and embedded runtime are required for AI-assisted navigation.</div></div>`}
async function renderDashboard(){let d=await api('/api/overview');
 let rows=d.recent.map(a=>`<tr><td><a href="#syllabus/${a.series_id||a.id}" class="filename">${esc(a.filename)}</a><br/><small>${esc(a.course_code||'Course not detected')}</small></td><td>${pill(compliance(a))}</td><td>${a.passed}</td><td>${a.pending_failed??a.failed}</td><td><button class="btn small" data-route="syllabus/${a.series_id||a.id}">Open ${icon('right')}</button></td></tr>`);
 $('content').innerHTML=sectionIntro('Dashboard','A clear view of your institutional syllabus compliance.',aButton(icon('plus')+' New audit','go-check','','primary')+(isAdmin()?aButton('Add institution','inst-add') : ''))+
 `<div class="grid metrics">${stat('Total syllabi',d.audits,'files','Documents submitted')}${stat('Successful checks',d.counts.passed,'check','Passed requirements')}${stat('Items to review',d.counts.warning+d.counts.review,'alert','Warnings and uncertain matches')}${stat('Confirmed failures',d.counts.failed,'shield','Requirements requiring action')}</div>`+
 `<div class="section-bar"><h2>Operational status</h2>${aButton('View sources','go-sources')}</div><div class="grid two"><div class="panel panel-pad stack"><div class="flex justify-between"><strong>Institutional configuration</strong>${pill(d.institutions?'ready':'needs_review')}</div><p class="muted">${d.institutions} institution(s), ${d.templates} template(s) available.</p><p class="tiny muted">${d.source_alerts} source changes awaiting approval.</p></div><div class="panel panel-pad stack"><div class="flex justify-between"><strong>Local AI inference</strong>${pill(d.ai.available?'ready':'review')}</div><p class="muted">${esc(d.ai.description)}</p><p class="tiny muted">No remote model services or AI API credentials.</p></div></div>`+
 `<div class="section-bar"><h2>Recent audits</h2>${aButton('View all','go-audits')}</div><div class="panel">${table(['Document','Status','Passed','Failed',''],rows)}</div>`;
}
function bindDropzone(){const zone=$('dropzone'),choose=$('file-choose'),fileInput=$('file-upload');if(!zone)return;
 choose.addEventListener('click',e=>{e.stopPropagation();fileInput.click()});zone.addEventListener('click',()=>fileInput.click());
 zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('hover')});
 zone.addEventListener('dragleave',()=>zone.classList.remove('hover'));
 zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('hover');S.files=Array.from(e.dataTransfer.files);filesDisplay()});
 fileInput.addEventListener('change',()=>{S.files=Array.from(fileInput.files);filesDisplay()});
}
function filesDisplay(){const el=$('chosen-files');if(!el)return;
 el.innerHTML=S.files.length?`<strong>${S.files.length} selected file(s)</strong><div class="file-list">${S.files.map(f=>`<span class="file-pill">${icon('files')} ${esc(f.name)} · ${(f.size/1024).toFixed(0)} KB</span>`).join('')}</div>`:'No files selected';}
async function renderCheck(){
 const institutions=S.institutions||[],inst=needInstitution();if(!inst){$('content').innerHTML=noInst();return}
 const ts=await api('/api/templates?institution_id='+inst); const jobs=await api('/api/jobs');
 const defaultTemplate=ts.find(t=>t.active&&t.is_default)?.id||0;
 const missing=isAdmin()?await api('/api/audits/missing-courses?institution_id='+inst):[];
 if(isAdmin())S.missingCourses=missing;
 const notice=missing.length?`<div class="status-banner warn sa-missing-banner"><div><strong>${missing.length} course reference(s) missing.</strong><p class="tiny">Find the course prefix in the official catalog, then select the exact course number to add.</p></div>${aButton('Review missing courses','missing-courses-prompt','','primary')}</div>`:'';
 $('content').innerHTML=sectionIntro('Check Syllabi','Upload individual syllabi or ZIP archives of syllabus folders, then inspect compliance findings.')+aiBanner(S.user.ai)+notice+
 `<div class="panel panel-pad"><form id="upload-form" class="stack"><div class="form-row">${selectField('institution_id','Institution',institutions.map(i=>[i.id,i.name]),inst)}${selectField('template_id','Master template',[['0','Institution rules only'],...ts.filter(x=>x.active).map(t=>[t.id,`${t.name} (v${t.version})${t.is_default?' · Default':''}`])],defaultTemplate)}</div>${input('academic_year','Academic year',institutions.find(i=>i.id===inst)?.academic_year||'','text','e.g. 2026-2027; this selects the appropriate catalog reference')}
 <div class="dropzone" id="dropzone" tabindex="0" role="button" aria-label="Select document files"><span class="big-icon">${icon('upload')}</span><h3>Drop your course syllabi here</h3><p>DOCX, PDF, UTF-8 TXT, or ZIP of these files · 25 MB per document · 100 documents / 200 MB expanded per batch</p><button type="button" id="file-choose" class="btn primary">Browse files</button><input type="file" id="file-upload" multiple accept=".pdf,.docx,.txt,.zip" hidden></div><div class="flex justify-between" style="align-items:flex-start"><div id="chosen-files" class="muted tiny">No files selected</div><button class="btn primary" type="submit">${icon('scan')} Run syllabus checks</button></div></form></div>`+
 `<div class="section-bar"><h2>Recent batches</h2></div><div class="panel">${table(['Batch','Institution','Progress','Status',''],jobs.slice(0,25).map(j=>`<tr><td>#${j.id}<br/><small>${prettyDate(j.created_at)}</small></td><td>${esc(j.institution_name)}</td><td>${j.finished} / ${j.total}<div class="progress" style="margin-top:6px"><span style="width:${j.total?j.finished/j.total*100:0}%"></span></div></td><td>${pill(j.status)}</td><td>${aButton('Details','job-view',`data-id="${j.id}"`)}</td></tr>`))}</div>`;
 bindDropzone();
}
function canManageAudit(a){return Boolean(a&&S.user&&(S.user.role==='admin'||S.user.id===a.created_by))}
function reportActions(a){
 const series=a.series_id||a.id;
 return '<div class="table-actions">'+
 (a.status==='complete'?aButton('Inspect','open-audit',`data-id="${a.id}" data-series="${series}"`):aButton('View','open-audit',`data-id="${a.id}" data-series="${series}"`))+
 (a.approved_at?aButton('Download approved','download-approved',`data-id="${a.id}"`,'primary small'):'')+
 (canManageAudit(a)&&['complete','error','interrupted'].includes(a.status)?aButton('Rerun checks','rerun-audit',`data-id="${a.id}"`):'')+
 (canManageAudit(a)&&!['queued','running'].includes(a.status)?aButton('Delete','delete-syllabus',`data-series="${series}" data-id="${a.id}"`):'')+'</div>';
}
async function renderAudits(){let [d,missing]=await Promise.all([api('/api/audits'+(S.inst?'?institution_id='+S.inst:'')),api('/api/audits/missing-courses'+(S.inst?'?institution_id='+S.inst:''))]);S.dataset=d;S.missingCourses=missing;
 const rows=d.map(a=>`<tr><td><a href="#syllabus/${a.series_id||a.id}" class="filename">${esc(a.filename)}</a><br/><small>${esc(a.course_code||'Unidentified')}${a.revision_count>1?` · ${a.revision_count} checks in history`:''}</small></td><td>${esc(a.academic_year||'-')}</td><td>${pill(compliance(a))}</td><td><span class="pill passed">${a.passed} passed</span> <span class="pill failed">${a.failed} failed</span> <span class="pill review">${a.review} original review</span>${a.status==='complete'?`<br><small>${a.pending_findings} pending · ${a.reviewed_findings} reviewed${a.approved_at?' · Approved':''}</small>`:''}</td><td>${prettyDate(a.completed_at||a.created_at)}</td><td>${reportActions(a)}</td></tr>`);
 const eligible=d.some(a=>canManageAudit(a)&&['complete','error','interrupted'].includes(a.status));
 const missingBanner=isAdmin()&&missing.length?`<div class="status-banner warn sa-missing-banner"><div><strong>${missing.length} course reference${missing.length===1?' is':'s are'} missing from the local catalog.</strong><p class="tiny">Search the official catalog and review each course before adding it, then rerun checks to use the new references.</p></div>${aButton('Review missing courses','missing-courses-prompt','','primary')}</div>`:'';
 $('content').innerHTML=sectionIntro('Audit Results','One row per syllabus; reruns are kept in its revision history.',aButton(icon('download')+' Export CSV','download-csv')+(eligible?aButton(icon('refresh')+' Rerun all checks','rerun-all-audits','','primary'):'')+aButton(icon('plus')+' New audit','go-check'))+missingBanner+`<div class="panel">${table(['Document','Academic year','Status','Latest findings','Last checked',''],rows)}</div>`;
 if(isAdmin()&&missing.length&&!S.missingPrompted){S.missingPrompted=true;showMissingCoursePrompt();}
}
function renderRevisionHistory(history,selectedId){
 const items=history.revisions;
 const entries=items.map(r=>{
  const current=r.id===history.current_audit_id;
  const link=current?`#syllabus/${history.series_id}`:`#audit/${r.id}`;
  return `<tr><td><a href="${link}" class="filename">Check #${r.revision_number}</a>${r.id===selectedId?' <span class="pill ready">Viewing</span>':''}${current?' <span class="pill passed">Latest</span>':''}</td><td>${prettyDate(r.completed_at||r.created_at)}</td><td>${pill(r.approved_at?'approved':r.status)}</td><td><span class="tiny">${r.passed} passed · ${r.failed} failed · ${r.review} review${r.pending_findings?' · '+r.pending_findings+' pending':''}</span></td><td><a href="${link}">Inspect</a>${r.approved_at?` · <button class="btn small" data-act="download-approved" data-id="${r.id}">Approved copy</button>`:''}</td></tr>`;
 });
 return `<details class="panel audit-revision-history" style="margin-bottom:18px" ${items.length>1?'open':''}><summary class="audit-revision-toggle"><strong>Check history (${items.length})</strong><span class="muted tiny">Previous checks, decisions and approvals are preserved · Select a check to inspect</span></summary>${table(['Revision','Checked','Status','Findings',''],entries)}</details>`;
}
async function renderAuditDetail(id){let [data,history]=await Promise.all([api('/api/audits/'+id),api('/api/audits/'+id+'/history')]);S.detail=data;
 const a=data.audit,findings=data.findings,review=data.review_summary;
 let missingReference=null;
 if(isAdmin()&&a.course_code&&a.status==='complete'){
   const missing=await api('/api/audits/missing-courses?institution_id='+a.institution_id);
   missingReference=missing.find(c=>c.audit_ids.includes(a.id))||null;
   if(missingReference)S.missingCourses=missing;
 }
 const archived=history.current_audit_id!==a.id;S.detail.archived=archived;if(!S.selectedFinding || !findings.some(f=>f.id===S.selectedFinding))S.selectedFinding=findings[0]?.id||null;
 const chosen=findings.find(f=>f.id===S.selectedFinding);
 const outstanding=findings.filter(f=>f.status!=='passed'&&!f.accepted&&!f.dismissed);
 const issueButtons=findings.map(f=>`<button class="issue-button ${f.id===S.selectedFinding?'selected':''}" data-act="show-finding" data-id="${f.id}"><span class="flex justify-between"><strong>${esc(f.title)}</strong>${pill(f.status)}</span><span class="meta">${esc(f.category)} · ${esc(f.location||'Not located')} ${f.accepted?'· Correction accepted':f.dismissed?'· Dismissed / waived':''}</span></button>`).join('');
 let blocks=[];try{blocks=JSON.parse(a.extraction_json||'[]')}catch{}
 const docHTML=blocks.length?blocks.slice(0,2500).map((b,i)=>`<div class="docblock" id="doc-${i}" data-location="${attr(b.location)}"><small>${esc(b.location)}</small>${esc(b.text)}</div>`).join(''):empty('Text preview is not available');
 const focus=chosen?.location||'';
 $('content').innerHTML=sectionIntro('Review Syllabus',`${a.filename} · ${a.course_code||'Unknown course'} · ${a.academic_year||'Unspecified academic year'} · Check #${history.revisions.find(x=>x.id===a.id)?.revision_number||1} of ${history.revisions.length}`,aButton('Back to results','go-audits')+aButton(icon('download')+' PDF report','report-pdf',`data-id="${a.id}"`)+aButton('DOCX report','report-docx',`data-id="${a.id}"`)+(canManageAudit(a)&&!archived&&['complete','error','interrupted'].includes(a.status)?aButton('Rerun checks','rerun-audit',`data-id="${a.id}"`):'')+(canManageAudit(a)&&!['queued','running'].includes(a.status)&&!history.revisions.some(x=>['queued','running'].includes(x.status))?aButton('Delete syllabus','delete-syllabus',`data-id="${a.id}" data-series="${history.series_id}"`,'danger'): ''))+
 `${missingReference?`<div class="status-banner warn sa-missing-banner"><div><strong>${esc(missingReference.code)} is not in the local course catalog for ${esc(a.academic_year||'this year')}.</strong><p class="tiny">Search the official catalog and review its course details to improve future syllabus comparisons.</p></div>${aButton('Find or add course','missing-courses-prompt','','primary')}</div>`:''}
 ${archived?`<div class="status-banner warn" style="margin-bottom:16px"><strong>Viewing an earlier check.</strong> This is an archived snapshot. ${aButton('View latest check','open-syllabus',`data-series="${history.series_id}"`)}</div>`:''}
 ${renderRevisionHistory(history,a.id)}
 <div class="grid metrics" style="margin-bottom:18px">${stat('Passed checks',review.passed,'check','Original verified checks')}${stat('Pending warnings',review.pending_warnings,'alert','Not yet reviewed')}${stat('Pending failures',review.pending_failed,'shield','Not yet reviewed')}${stat('Pending review',review.pending_review,'eye','Not yet reviewed')}</div>
 <div class="panel panel-pad review-progress" style="margin-bottom:18px"><div class="split-header"><h2>Review progress</h2>${a.approved_at?pill('approved'):pill(review.remaining?'review':'ready')}</div>
 <div class="flex" style="flex-wrap:wrap;margin:10px 0"><strong>${review.reviewed} of ${review.actionable} findings reviewed</strong><span class="muted tiny">${review.accepted} accepted corrections · ${review.dismissed} dismissed / waived · ${review.remaining} remaining</span></div>
 <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${review.actionable}" aria-valuenow="${review.reviewed}" aria-label="Findings reviewed"><span style="width:${review.actionable?Math.round(review.reviewed/review.actionable*100):100}%"></span></div>
 ${a.approved_at?`<div class="status-banner" style="margin-top:12px">${icon('check')} <div><strong>Syllabus approved</strong><br><small>Approved ${prettyDate(a.approved_at)}. The approved file includes an approval record and any documented amendments or waivers.</small></div></div><div class="actions" style="margin-top:13px">${aButton(icon('download')+' Download approved syllabus','download-approved',`data-id="${a.id}"`,'primary')}</div>`:
 `<div class="actions review-action-buttons" style="margin-top:13px">${!archived?aButton(icon('right')+' Next unreviewed','next-unreviewed',`${outstanding.length?'':'disabled title="All findings reviewed"'}`,'small'):''}${canManageAudit(a)&&!archived&&a.status==='complete'?aButton('Approve syllabus','approve-audit',`data-id="${a.id}" ${review.remaining?'disabled title="Review all outstanding findings first"':''}`,'primary'):''}</div><p class="tiny muted" style="margin-top:8px">${review.remaining?'Review or dismiss each outstanding finding to enable approval.':'Review is complete. Approval saves a separate syllabus copy with a record of decisions.'} Accepted corrections are applied to DOCX text only when safely matched. Other accepted changes appear as documented amendments.</p>`}</div>`+
 `<div class="actions" style="margin-bottom:17px">${a.filetype==='.pdf'?aButton('View original PDF','open-original',`data-id="${a.id}"`):aButton('Download original','open-original',`data-id="${a.id}"`)} ${a.filetype==='.docx'?aButton('Download accepted corrections','corrected',`data-id="${a.id}"`):''} ${a.job_id?aButton('Batch ZIP','batch-zip',`data-id="${a.job_id}"`):''} ${a.course_code?aButton('Compare previous audit','compare-audit',`data-id="${a.id}"`):''}</div>`+
 `<div class="audit-detail"><div class="panel audit-issues"><div class="panel-head audit-findings-head"><h2>Validation findings</h2><span class="pill">${review.remaining} pending / ${findings.length} total</span></div><div class="issue-nav">${issueButtons||empty('No findings')}</div></div><div class="panel"><div class="panel-head"><h2>Document extraction</h2><span class="tag">Original locations preserved</span></div><div class="docviewer" id="docviewer">${docHTML}</div></div><div class="panel inspection" id="inspector">${inspector(chosen)}</div></div>`;
 if(focus)focusLocation(focus);
}
function inspector(f){if(!f)return empty('Select a finding to inspect');
 return `<div class="flex justify-between" style="align-items:flex-start"><h3>${esc(f.title)}</h3>${pill(f.status)}</div><p class="muted tiny" style="margin:8px 0 17px">${esc(f.category)} · ${esc(f.severity)} · ${esc(f.location||'No location')}</p><div class="callout">${esc(f.explanation||'No explanation')}</div><div class="line"></div><div class="quote-label">Expected / approved wording</div><div class="quote">${esc(f.expected||'(No reference text configured)')}</div><div class="line"></div><div class="quote-label">Text found in syllabus</div><div class="quote">${esc(f.observed||'(No matching text found)')}</div>${f.source_url?`<div class="line"></div><div class="tiny wrap"><b>Official source:</b> <a target="_blank" rel="noopener noreferrer" href="${attr(f.source_url)}">${esc(f.source_url)}</a></div>`:''}<div class="line"></div><small>Location confidence: ${(Number(f.confidence)*100).toFixed(0)}%</small><div class="actions" style="margin-top:17px">${f.status==='passed'?'<span class="pill passed">Requirement passed</span>':(S.detail?.audit?.approved_at||S.detail?.archived)?`<span class="pill ${f.accepted?'accepted':f.dismissed?'dismissed':'review'}">${f.accepted?'Correction accepted':f.dismissed?'Dismissed / waived':'Archived - read only'}</span>`:aButton(f.accepted?'Correction accepted ✓':'Accept correction','accept-finding',`data-id="${f.id}" data-value="${f.accepted?0:1}"`,f.accepted?'small':'primary small')+aButton(f.dismissed?'Reopen finding':'Dismiss finding','dismiss-finding',`data-id="${f.id}" data-value="${f.dismissed?0:1}"`)}</div><p class="tiny muted" style="margin-top:13px">Approval is recorded; it does not rewrite the original document. DOCX corrections are only applied when an unambiguous text replacement is possible.</p>`;
}
function nextUnreviewedFinding(findings,selectedId){
 const all=Array.isArray(findings)?findings:[];
 const current=all.findIndex(f=>f.id===selectedId);
 const needsDecision=f=>f.status!=='passed'&&!f.accepted&&!f.dismissed;
 return all.slice(current+1).find(needsDecision)||all.find(needsDecision)||null;
}
function focusLocation(location){if(!location)return;const blocks=[...document.querySelectorAll('.docblock')];for(const b of blocks)b.classList.remove('focus');let node=blocks.find(x=>x.dataset.location===location)||blocks.find(x=>x.dataset.location?.startsWith(location.split(',')[0]));if(node){node.classList.add('focus');const viewer=$('docviewer');if(viewer){const delta=node.getBoundingClientRect().top-viewer.getBoundingClientRect().top;viewer.scrollTo({top:Math.max(0,viewer.scrollTop+delta-viewer.clientHeight/2+node.clientHeight/2),behavior:'smooth'})}}}
async function renderTemplates(){let inst=needInstitution();if(!inst){$('content').innerHTML=noInst();return}let rows=await api('/api/templates?institution_id='+inst);S.dataset=rows;
 $('content').innerHTML=sectionIntro('Syllabus Templates','Manage institutional master syllabi and required document sections.',isAdmin()?aButton(icon('plus')+' Upload template','template-add','','primary'):'')+
 `<div class="status-banner" style="margin-bottom:18px">${icon('book')} Upload a master template, then mark the extracted headings that every syllabus must contain. Policy wording is managed separately.</div><div class="panel">${table(['Template','Academic year','Version','Headings','Status',''],rows.map(t=>`<tr><td><strong>${esc(t.name)}</strong> ${t.is_default?pill('default'):''}<br/><small>${esc(t.notes||'No notes')}</small></td><td>${esc(t.academic_year||'Any')}</td><td>v${t.version}</td><td>${JSON.parse(t.sections_json||'[]').length}</td><td>${pill(t.active?'ready':'interrupted')}</td><td><div class="table-actions">${aButton('Manage','template-edit',`data-id="${t.id}"`)} ${isAdmin()?aButton('Delete','template-delete',`data-id="${t.id}"`,'danger'):''}</div></td></tr>`))}</div>`;
}
function templateAdd(){modal(modalHead('Upload master syllabus template')+`<form id="template-create" class="stack">${input('name','Template name','','text','',true)}${input('academic_year','Academic year',S.institutions.find(x=>x.id===needInstitution())?.academic_year||'')}${textarea('notes','Notes')}${checkField('is_default','Make this the default template for this institution',false)}${input('file','DOCX or PDF file','','file','Headings will be extracted; all can be manually marked required',true)}${formFooter('Upload template')}</form>`)}
function templateEdit(id){const t=S.dataset.find(x=>x.id===id);if(!t)return;
 const sections=JSON.parse(t.sections_json||'[]');
 modal(modalHead('Template: '+t.name)+`<form id="template-update" data-id="${t.id}" class="stack">${input('name','Template name',t.name,'text','',true)}${input('academic_year','Academic year',t.academic_year)}${textarea('notes','Notes',t.notes)}${checkField('is_default','Use as default template for syllabus checks',Boolean(t.is_default))}<div><strong>Required sections and reference wording</strong><p class="muted tiny" style="margin:5px 0 12px">Disable optional sections and choose their matching rule. Add alternate section names to recognize different syllabus headings without bypassing required body wording.</p><div class="checklist modal-scroll" id="template-section-list">${sections.map((section,i)=>{const alternatives=Array.isArray(section.alternative_headings)?section.alternative_headings:[];return `<div class="checkbox-row template-section-row"><input type="checkbox" data-index="${i}" aria-label="Require ${attr(section.heading)}" ${section.required?'checked':''}><div class="template-section-content"><strong>${esc(section.heading)}</strong><span class="tiny muted">${esc((section.sample||'').slice(0,170))}</span><div class="template-section-controls"><label class="tiny muted" for="template-mode-${i}">Comparison rule</label><select id="template-mode-${i}" aria-label="Comparison for ${attr(section.heading)}" data-section-mode="${i}"><option value="heading" ${(section.mode||'heading')==='heading'?'selected':''}>Heading only</option><option value="exact" ${section.mode==='exact'?'selected':''}>Exact reference wording</option><option value="semantic" ${section.mode==='semantic'?'selected':''}>Similar wording</option><option value="present" ${section.mode==='present'?'selected':''}>Content presence</option></select><label class="tiny muted" for="template-alias-${i}">Alternative section wording (one heading per line)</label><textarea id="template-alias-${i}" data-section-aliases="${i}" rows="2" maxlength="4000" placeholder="e.g. Course Materials &amp; Support">${esc(alternatives.join('\n'))}</textarea><span class="hint">Approved heading alternatives only; exact reference text still must match.</span></div></div></div>`}).join('')||'<p class="muted">No headings detected; add them manually below.</p>'}</div></div>${input('new_heading','Add a required heading','','text','Optional; type the heading name')}<label class="checkbox-row"><input type="checkbox" name="active" ${t.active?'checked':''}> Template active</label>${formFooter('Save template')}</form>`);
}
const modeOptions=[['exact','Exact approved wording'],['semantic','Semantically equivalent wording'],['present','Section presence'],['heading','Heading recognition']];
const severityOptions=[['critical','Critical'],['warning','Warning'],['info','Informational']];
async function renderPolicies(){let inst=needInstitution();if(!inst){$('content').innerHTML=noInst();return}let req=await api('/api/requirements?institution_id='+inst);S.dataset=req;
 $('content').innerHTML=sectionIntro('Required Policies & Rules','Configure official language, acceptable variants, severity and validation behavior.',isAdmin()?aButton(icon('plus')+' Add requirement','policy-add','','primary'):'')+
 `<div class="panel">${table(['Requirement','Category','Matching rule','Severity','Version',''],req.map(r=>`<tr><td><strong>${esc(r.name)}</strong>${r.source_url?`<br/><small>${esc(r.source_url.slice(0,65))}</small>`:''}</td><td>${esc(r.category)}</td><td>${esc(r.mode)}</td><td>${pill(r.severity==='critical'?'failed':r.severity==='warning'?'warning':'review')}</td><td>v${r.version}</td><td><div class="table-actions">${aButton('Edit','policy-edit',`data-id="${r.id}"`)} ${isAdmin()?aButton('Delete','policy-delete',`data-id="${r.id}"`,'danger'):''}</div></td></tr>`))}</div>`;
}
function policyForm(existing){const r=existing||{};
 return modalHead(existing?'Edit requirement':'New requirement')+`<form id="${existing?'policy-update':'policy-create'}" ${existing?`data-id="${r.id}"`:''} class="stack">${input('name','Requirement name',r.name||'','text','e.g. Academic integrity statement',true)}<div class="form-row">${selectField('category','Category',[['policy','School policy'],['syllabus','Syllabus field'],['template','Template section']],r.category||'policy')}${selectField('mode','Matching rule',modeOptions,r.mode||'exact')}</div><div class="form-row">${selectField('severity','Severity',severityOptions,r.severity||'critical')}${input('department','Department limitation (optional)',r.department||'','text','Course prefix, e.g. CSC')}</div>${textarea('expected_text','Required official text',r.expected_text||'','Leave empty for presence-only rules')}${textarea('variants','Other approved versions',(()=>{try{return JSON.parse(r.variants_json||'[]').join('\n')}catch{return ''}})(),'One approved variant per line')}${input('keywords','Matching headings / keywords',r.keywords||'','text','Comma-separated section titles and synonyms')}${input('source_url','Official policy source URL',r.source_url||'','url','Must belong to an institution-approved domain')}
 <div class="form-row">${input('effective_from','Effective from',r.effective_from||'','text','YYYY-MM-DD; optional')}${input('effective_to','Effective until',r.effective_to||'','text','YYYY-MM-DD; optional')}</div>${checkField('active','Requirement active',existing?r.active:true)}${formFooter(existing?'Save requirement':'Create requirement')}</form>`;
}
function acalogSubjectUrl(raw, subject='') {
 const url=new URL(raw); const cat=url.searchParams.get('catoid')||url.searchParams.get('cur_cat_oid');
 const nav=url.searchParams.get('navoid');
 if(url.protocol!=='https:' || !/\/content\.php$/i.test(url.pathname) || !cat || !nav)throw Error('Enter an official Acalog Course Descriptions URL with a catalog ID and navoid.');
 const code=String(subject||'').trim().toUpperCase();
 if(code && !/^[A-Z][A-Z0-9 &/-]{1,11}$/.test(code))throw Error('Enter a valid subject code, such as CIS, CSC, or MATH.');
 if(!code)return url.href;
 const params=new URLSearchParams();
 for(const [k,v] of [['filter[27]',code],['filter[29]',''],['filter[course_type]','-1'],['filter[keyword]',''],['filter[32]','1'],['filter[cpage]','1'],['cur_cat_oid',cat],['expand',''],['navoid',nav],['search_database','Filter'],['filter[exact_match]','1']])params.set(k,v);
 url.search=params.toString();url.hash='acalog_template_course_filter';return url.href;
}
function catalogSubjectUrl(raw, subject='') {
 const url=new URL(raw);
 if(url.protocol==='https:' && /\/Student\/Courses(?:\/Search)?\/?$/i.test(url.pathname)) {
  const code=String(subject||'').trim().toUpperCase();
  if(code && !/^[A-Z]{2,6}$/.test(code))throw Error('Enter a subject code such as CIS or CSC.');
  if(code){url.pathname=url.pathname.replace(/\/Search\/?$/i,'').replace(/\/$/,'')+'/Search';url.searchParams.set('subjects',code)}
  url.hash='';return url.href;
 }
 return acalogSubjectUrl(raw,subject);
}
function isMyOCC(raw){try{return /\/Student\/Courses(?:\/Search)?\/?$/i.test(new URL(raw).pathname)}catch{return false}}
const MYOCC_URL='https://colss-prod.ec.sunyocc.edu/Student/Courses';
function isOCCProfile(cfg){try{const host=new URL(cfg.catalog_url||'').hostname.toLowerCase();return host==='sunyocc.edu'||host.endsWith('.sunyocc.edu')||String(cfg.short_name||'').trim().toUpperCase()==='OCC'}catch{return String(cfg.short_name||'').trim().toUpperCase()==='OCC'}}
function acalogFallbackUrl(cfg){return isMyOCC(cfg.catalog_url||'')?(isOCCProfile(cfg)?'https://catalog.sunyocc.edu/content.php?catoid=15&navoid=755':''):cfg.catalog_url||''}
async function renderCatalog(){let inst=needInstitution();if(!inst){$('content').innerHTML=noInst();return}let [rows,imports,missing]=await Promise.all([api('/api/courses?institution_id='+inst),api('/api/catalog-imports?institution_id='+inst),api('/api/audits/missing-courses?institution_id='+inst)]);S.dataset=rows;if(isAdmin())S.missingCourses=missing;const cfg=S.institutions.find(i=>i.id===inst);
 const subjects=[...new Set(rows.map(c=>String(c.code||'').split('-')[0].toUpperCase()).filter(Boolean))].sort();
 const subject=subjects.includes(S.catalogSubject)?S.catalogSubject:'';
 const query=S.catalogSearch.trim().toUpperCase();
 const missingNotice=isAdmin()&&missing.length?`<div class="status-banner warn sa-missing-banner"><div><strong>${missing.length} course reference(s) not yet stored locally.</strong><p class="tiny">Review the available courses under each subject prefix and choose the matching course number.</p></div>${aButton('Review missing courses','missing-courses-prompt','','primary')}</div>`:'';
 const malformedCatalog=String(cfg.catalog_url||'').includes('/Student/Student/Courses')?`<div class="status-banner warn"><div><strong>The saved MyOCC catalog URL appears incorrect.</strong><p>Change it in Institution settings to <code>${esc(MYOCC_URL)}</code>. Prefix-based searches use the corrected MyOCC address automatically.</p></div>${aButton('Edit institution','inst-edit',`data-id="${cfg.id}"`,'small')}</div>`:'';
 const filtered=rows.filter(c=>(!subject||c.code.toUpperCase().startsWith(subject+'-'))&&(!query||[c.code,c.title,c.description].some(v=>String(v||'').toUpperCase().includes(query))));
 $('content').innerHTML=sectionIntro('Course Catalog','Maintain approved course metadata by institution and catalog year.',isAdmin()?aButton(icon('plus')+' Add course','course-add','','primary')+aButton(icon('search')+' Discover course','course-discover')+aButton(icon('globe')+' Bulk Import Catalog','catalog-import-start','','primary')+aButton(icon('download')+' Browser Capture Import','catalog-browser-start'):'')+
 `<div class="status-banner" style="margin-bottom:18px">${icon('globe')} <div><strong>Official catalog:</strong> ${cfg.catalog_url?`<a target="_blank" rel="noopener" href="${attr(cfg.catalog_url)}">${esc(cfg.catalog_url)}</a>`:'Not configured. Open Settings to add an official catalog URL.'}<br/><small>Reference content remains unverified until it is confirmed against the official source.</small></div></div>`+
 `${malformedCatalog}${missingNotice}<div class="section-bar"><h2>Catalog imports</h2></div><div class="panel">${table(['Scan','Year','Found','Status',''],imports.map(j=>`<tr><td>#${j.id} · ${prettyDate(j.created_at)}</td><td>${esc(j.academic_year)}</td><td>${j.courses_found} / ${j.pages_scanned} pages</td><td>${pill(j.status)}</td><td>${aButton('View results','catalog-import-view',`data-id="${j.id}"`)}</td></tr>`))}</div>`+
 `<div class="section-bar"><h2>Course records</h2><div class="actions"><span class="muted tiny">${filtered.length} shown of ${rows.length} saved</span>${isAdmin()&&rows.length?aButton('Delete all course records','course-delete-all',`data-count="${rows.length}"`,'danger'):''}</div></div>`+
 `<form id="catalog-record-filter" class="catalog-filters"><div class="field sa-field tw:flex tw:flex-col tw:gap-2"><label for="catalog-subject-filter">Subject code</label><select id="catalog-subject-filter" name="subject"><option value="">All subjects</option>${subjects.map(code=>`<option value="${attr(code)}" ${code===subject?'selected':''}>${esc(code)}</option>`).join('')}</select></div>${input('query','Find courses',S.catalogSearch,'search','Search course code, title, or description')}<button class="btn small" type="submit">Filter courses</button>${(subject||query)?aButton('Clear filters','catalog-record-clear'):''}</form>`+
 `<div class="panel">${table(['Course' ,'Title','Academic year','Source status','Version',''],filtered.map(c=>`<tr><td><strong>${esc(c.code)}</strong><br/><small>${esc(c.credits||'Credits not specified')} credits</small></td><td>${esc(c.title)}</td><td>${esc(c.academic_year||'Any')}</td><td>${c.last_verified_at?pill('verified'):pill('needs_review')}</td><td>v${c.version}</td><td><div class="table-actions">${aButton('Edit','course-edit',`data-id="${c.id}"`)} ${isAdmin()?aButton('Delete','course-delete',`data-id="${c.id}"`,'danger'):''} ${c.source_url?aButton('Verify source','source-verify',`data-id="${c.id}" data-type="course"`):''}</div></td></tr>`))}</div>`;
} 
function catalogImportForm(){
 const cfg=S.institutions.find(i=>i.id===needInstitution())||{};
 // MyOCC is the default for OCC. Other institutions retain their configured
 // catalog until they explicitly select another provider.
 const myocc=isMyOCC(cfg.catalog_url||'')||isOCCProfile(cfg);
 const defaultSeed=myocc?MYOCC_URL:acalogFallbackUrl(cfg);
 return modalHead('Bulk import course catalog')+
 `<form id="catalog-import-start" class="stack">
 ${selectField('provider','Catalog source',[["myocc","MyOCC Self-Service (default for OCC)"],["acalog","Academic Catalog / Acalog (fallback)"]],myocc?'myocc':'acalog')}
 ${input('seed_url','Course catalog URL',defaultSeed,'url','MyOCC is the default for OCC. Select Acalog to use the academic catalog as a fallback.',true)}
 ${input('academic_year','Catalog academic year',cfg.academic_year||'','text','The selected year is stored on imported records. MyOCC itself does not guarantee historical year-specific data.',true)}
 ${input('subject_code','Subject codes (optional)','','text','MyOCC: CIS,CSC,MATH (comma-separated). Acalog fallback: one code. Leave blank for discovery.')}
 ${selectField('max_pages','Maximum result pages',[[50,'50 (quick check)'],[250,'250'],[1000,'1,000 (recommended)'],[3500,'3,500 (large import)']],250)}
 <div class="callout">MyOCC uses a local Chromium/Edge browser to scan its dynamic search results. Choose <strong>Academic Catalog / Acalog (fallback)</strong> to activate the existing Acalog importer. Results from either source are staged for approval; MyOCC data is not automatically verified as catalog-year authoritative.</div>
 ${formFooter('Scan courses')}</form>`;
}
function catalogBrowserCaptureForm(){
 const cfg=S.institutions.find(i=>i.id===needInstitution())||{};
 return modalHead('Import a catalog captured in your browser')+
 `<div class="stack"><div class="callout"><strong>Use when automatic catalog scans fail.</strong> Open the official course listing in Chrome or Edge. The browser capture script reads public catalog pages from that tab and downloads a JSON file. Nothing is uploaded until you select that file here.</div>
 <div class="catalog-subject-picker">${input('subject_code','Subject code (optional)','','text','Enter CIS, CSC, MATH, etc. Blank uses the entered catalog URL.').replace('id="f-subject_code"','id="catalog-capture-subject"')}${aButton('Open filtered course list','catalog-browser-open-subject','','small')+aButton('Use MyOCC Self-Service','catalog-browser-use-myocc','','small')}</div>
 <div class="callout">MyOCC Self-Service is a separate provider. For MyOCC, choose a subject (e.g. CIS) and use the MyOCC script. Captures may only include currently loaded results and are never automatically verified.</div><div class="stack tiny"><p><strong>1.</strong> Open <a target="_blank" rel="noopener noreferrer" href="${attr(cfg.catalog_url||'https://catalog.sunyocc.edu/content.php?catoid=15&navoid=755')}">the official Course Descriptions page</a>.</p>
 <p><strong>2.</strong> After opening the filtered catalog, click <b>Copy capture script</b> below. In the catalog tab, open Developer Tools (F12), switch to <b>Console</b>, paste the script, and press Enter. Chrome/Edge may require you to enable console pasting.</p>
 <p><strong>3.</strong> When the JSON download finishes, return here to upload it for review. Keep the browser tab open until the download completes. If the site blocks some pages, the results will be marked partial.</p></div>
 <div class="actions">${aButton('Copy capture script','catalog-browser-copy','','primary')}<a class="btn small" href="/assets/catalog_capture.js" download="catalog_capture.js">Acalog script</a><a class="btn small" href="/assets/ellucian_capture.js" download="ellucian_capture.js">MyOCC script</a></div>
 <form id="catalog-browser-upload" class="stack">
 ${input('seed_url','Official catalog URL',cfg.catalog_url||'https://catalog.sunyocc.edu/content.php?catoid=15&navoid=755','url','Can be the original catalog URL or the filtered URL you captured.',true)}
 ${input('academic_year','Catalog academic year',cfg.academic_year||'2026-2027','text','Full year, e.g. 2026-2027',true)}
 ${input('file','Browser capture JSON or saved HTML','','file','Use the downloaded JSON (recommended) or HTML saved from the catalog page.',true)}
 <div class="callout">Courses remain unverified until separately checked against their official source. You will see an import preview before accepting any changes.</div>
 ${formFooter('Preview captured courses')}</form></div>`;
}
function selectedCatalogIds(id){
 if(!S.catalogSelections.has(id))S.catalogSelections.set(id,new Set());
 return S.catalogSelections.get(id);
}
function updateCatalogSelectionCounter(){
 const view=S.catalogImportView;if(!view)return;
 const selected=selectedCatalogIds(view.id),count=$('catalog-selected-count');
 if(count)count.textContent=`${selected.size} course${selected.size===1?'':'s'} selected across all pages`;
 const boxes=[...document.querySelectorAll('input[data-catalog-select]')].filter(x=>!x.disabled);
 const page=$('catalog-select-page');
 if(page){page.checked=boxes.length>0&&boxes.every(x=>x.checked);page.indeterminate=boxes.some(x=>x.checked)&&!page.checked;}
}
function showMissingCoursePrompt(){
 if(!isAdmin()||!S.missingCourses.length){notify('No missing catalog references are pending','success');return;}
 const items=S.missingCourses;
 modal(modalHead('Courses missing from the local catalog')+`<div class="stack"><p>The following courses are missing for the selected academic year. Choose a course to search its <strong>subject prefix first</strong>, then select the matching number from the official catalog results.</p>
 <div class="callout">Nothing will be saved automatically. Available choices come from staged official catalog scans, and you will confirm the exact course before importing.</div>
 <div class="sa-missing-courses">${items.slice(0,100).map(c=>`<div class="sa-missing-course"><div><strong>${esc(c.code)}</strong><span class="muted tiny">${esc(c.academic_year||'Any year')} · ${c.audit_ids.length} syllabus${c.audit_ids.length===1?'':'es'}</span></div><div class="actions">${aButton('Find '+esc(c.code.split('-')[0])+' course','missing-course-search',`data-code="${attr(c.code)}" data-institution="${c.institution_id}" data-year="${attr(c.academic_year||'')}"`,'primary small')}</div></div>`).join('')}</div>
 ${items.length>100?`<p class="muted tiny">Showing the first 100 of ${items.length} missing references.</p>`:''}
 <div class="form-footer">${aButton('Not now','modal-close')}</div></div>`);
}
async function showMissingPrefixChoices(context,force=false){
 const {code,institution_id,year}=context;
 const prefix=code.split('-')[0];
 const response=await api(`/api/catalog-choices?institution_id=${institution_id}&prefix=${encodeURIComponent(prefix)}&academic_year=${encodeURIComponent(year)}`);
 const records=response.choices||[];
 // The reviewer explicitly requested a prefix lookup. If no staged results
 // exist, initiate a prefix-only scan automatically rather than dead-ending.
 if(!records.length&&!force)return scanMissingPrefix(context);
 S.missingChoiceContext={...context,choices:records};
 const exact=records.find(c=>c.code===code&&c.status!=='incomplete'&&c.description);
 const options=records.map(c=>`<option value="${c.id}" ${exact?.id===c.id?'selected':''}>${esc(c.code)} · ${esc(c.title||'No title')}${c.description?'':' (incomplete)'}</option>`).join('');
 const source=S.institutions.find(x=>x.id===institution_id)||{};
 const suggested=exact||records[0];
 const intro=`<p>Subject prefix: <strong>${esc(prefix)}</strong> · Required course: <strong>${esc(code)}</strong> · Academic year: <strong>${esc(year)}</strong></p>`;
 modal(modalHead(prefix+' course catalog')+`<div class="stack">${intro}
 <p class="tiny muted">${records.length} course(s) found under ${esc(prefix)} in saved catalog scans. Choose the exact course number from the list. Records are not verified until separately checked against their official source.</p>
 ${records.length?`<div class="field"><label for="missing-course-number-select">Course number from ${esc(prefix)} results</label><select id="missing-course-number-select"><option value="">Select a course...</option>${options}</select></div><div class="sa-course-preview" id="missing-course-preview"></div>`:`<div class="callout">No ${esc(prefix)} course records are available in saved scans for ${esc(year)}. Search the official catalog by prefix to retrieve a new list.</div>`}
 ${records.length&&!exact?`<div class="status-banner warn">${esc(code)} is not in this list. Run a fresh ${esc(prefix)} scan before choosing a different course number.</div>`:''}
 ${response.truncated?'<div class="callout">More than 500 results were found. Narrow the catalog scan to this department before choosing.</div>':''}
 <div class="form-footer">${aButton('Back','missing-courses-prompt')}${aButton('Scan '+esc(prefix)+' courses','missing-prefix-scan',`data-code="${attr(code)}" data-institution="${institution_id}" data-year="${attr(year)}"`)}${records.length?aButton('Review selected course','missing-choice-review','','primary'):''}</div></div>`);
 const select=$('missing-course-number-select');
 if(select){select.value=exact?String(exact.id):'';renderMissingCoursePreview();}
}
function renderMissingCoursePreview(){
 const context=S.missingChoiceContext,box=$('missing-course-preview');if(!context||!box)return;
 const value=Number($('missing-course-number-select')?.value);
 const item=context.choices.find(c=>c.id===value);
 box.innerHTML=item?`<div class="callout"><strong>${esc(item.code)} · ${esc(item.title)}</strong><p class="tiny muted">${esc(String(item.description||'No description available').slice(0,650))}</p>${item.source_url?`<a href="${attr(item.source_url)}" target="_blank" rel="noopener noreferrer">View official source</a>`:''}${!item.description?'<p class="tiny muted">This record is incomplete and cannot be imported until a description is found.</p>':''}</div>`:'';
}
function missingLookupSource(context){
 const profile=S.institutions.find(x=>x.id===context.institution_id)||{};
 const prefix=context.code.split('-')[0];
 const occ=isOCCProfile(profile);
 if(occ||isMyOCC(profile.catalog_url||''))return {seed_url:MYOCC_URL,subject_codes:prefix};
 if(!profile.catalog_url)throw Error('Configure an approved catalog URL in institution settings first.');
 return {seed_url:catalogSubjectUrl(profile.catalog_url,prefix),subject_codes:''};
}
async function scanMissingPrefix(context){
 const prefix=context.code.split('-')[0];
 const source=missingLookupSource(context);
 const scan=await api('/api/catalog-imports',{method:'POST',body:{institution_id:context.institution_id,academic_year:context.year,max_pages:250,...source}});
 modal(modalHead('Scanning '+prefix+' courses')+`<div class="stack"><p>Searching the approved catalog for the ${esc(prefix)} subject only. Course numbers will be selectable after the scan finishes.</p><div class="loading-screen sa-modal-loading"><div class="spinner"></div><span id="missing-scan-progress">Starting prefix-filtered scan...</span></div><div class="form-footer">${aButton('Close','modal-close')}</div></div>`);
 clearInterval(S.poll);S.poll=null;
 async function refresh(){
   if(!$('modal').open){clearInterval(S.poll);S.poll=null;return}
   try{
     const result=await api('/api/catalog-imports/'+scan.id);
     if(['ready','applied'].includes(result.status)){
       clearInterval(S.poll);S.poll=null;await showMissingPrefixChoices(context,true);
     }else if(['failed','interrupted'].includes(result.status)){
       clearInterval(S.poll);S.poll=null;
       modal(modalHead('Catalog lookup incomplete')+`<div class="stack"><p>Could not retrieve a ${esc(prefix)} course list.</p><div class="callout">${esc(result.error||'The official catalog did not return usable course descriptions.')}</div><p class="tiny muted">Use Browser Capture Import on the Course Catalog page if the institution blocks automated access.</p><div class="form-footer">${aButton('Back to missing courses','missing-courses-prompt')}${aButton('Close','modal-close')}</div></div>`);
     }else{const label=$('missing-scan-progress');if(label)label.textContent=`Scanned ${result.pages_scanned||0} page(s), found ${result.courses_found||0} course(s).`}
   }catch(error){clearInterval(S.poll);S.poll=null;notify(error.message,'error')}
 }
 await refresh();if(S.poll===null&&$('missing-scan-progress'))S.poll=setInterval(refresh,2500);
}
async function watchBulkRerun(jobs){
 modal(modalHead('Rerunning all syllabus checks')+`<div class="stack" id="bulk-rerun-progress"><p class="muted">Starting the selected syllabus checks...</p></div>`);
 clearInterval(S.poll);S.poll=null;
 let failed=false;
 async function refresh(){
  try{
   const statuses=await Promise.all(jobs.map(j=>api(`/api/jobs/${j.job_id}`)));
   const total=statuses.reduce((n,j)=>n+j.job.total,0);
   const finished=statuses.reduce((n,j)=>n+j.job.finished,0);
   const done=statuses.every(j=>['complete','complete_with_errors','interrupted'].includes(j.job.status));
   const errors=statuses.reduce((n,j)=>n+j.audits.filter(a=>a.status==='error').length,0);
   const box=$('bulk-rerun-progress');if(!box){clearInterval(S.poll);S.poll=null;return}
   box.innerHTML=`<p><strong>${finished} of ${total}</strong> syllabus checks processed</p><div class="progress"><span style="width:${total?Math.round(finished/total*100):100}%"></span></div><p class="muted tiny">${jobs.length} processing batch${jobs.length===1?'':'es'}${errors?` · ${errors} error${errors===1?'':'s'}`:''}</p>${done?`<div class="form-footer">${aButton('View updated results','go-audits','','primary')}</div>`:''}`;
   if(done){clearInterval(S.poll);S.poll=null;}
  }catch(err){failed=true;clearInterval(S.poll);S.poll=null;notify(err.message,'error');const box=$('bulk-rerun-progress');if(box)box.textContent='Could not retrieve batch progress. Open Audit Results to see the current status.';}
 }
 await refresh();if(!failed&&S.poll===null&&$('bulk-rerun-progress')&&!$('bulk-rerun-progress').querySelector('[data-act="go-audits"]'))S.poll=setInterval(refresh,1500);
}

async function showCatalogImport(id,offset=0,q=''){
 S.catalogImportView={id,offset,q};$('modal').classList.remove('sa-import-confirm');
 const report=await api(`/api/catalog-imports/${id}`);
 let rows={total:0,items:[],offset,limit:100};
 if(['ready','applied'].includes(report.status))rows=await api(`/api/catalog-imports/${id}/items?offset=${offset}&limit=100&q=${encodeURIComponent(q)}`);
 const counts=report.counts||{},done=['ready','applied','failed','interrupted'].includes(report.status);
 let html=modalHead('Catalog import #'+id)+`<div class="stack">
 <p><strong>${esc(report.academic_year)}</strong> · ${pill(report.status)} · ${report.pages_scanned} pages checked · <strong>${report.courses_found}</strong> unique course codes found</p>
 <p class="tiny muted wrap">Source: <a href="${attr(report.seed_url)}" target="_blank" rel="noopener noreferrer">${esc(report.seed_url)}</a></p>
 ${report.error?`<div class="callout">${esc(report.error)}<p style="margin-top:8px">If the catalog is visible in your browser, use Browser Capture Import from the Course Catalog page.</p></div>`:''}
 ${report.truncated?`<div class="callout">The scan reached its page or course limit. These results are not the complete catalog. Consider scanning a smaller department listing or increasing the page limit.</div>`:''}
 ${report.errors?.length?`<details><summary>${report.errors.length} access/retrieval issue(s)</summary><div class="quote tiny">${report.errors.map(esc).join('<hr>')}</div></details>`:''}
 ${!done?`<p class="muted">The scan is running in the background. This window will refresh automatically; you can close it and reopen from the Course Catalog page.</p>`:''}`;
 if(['ready','applied'].includes(report.status)){
  html+=`<div class="grid two"><div class="panel panel-pad"><strong>${counts.new||0}</strong><br><small>New complete records</small></div><div class="panel panel-pad"><strong>${counts.changed||0}</strong><br><small>Existing records with differences</small></div><div class="panel panel-pad"><strong>${counts.unchanged||0}</strong><br><small>Existing matches</small></div><div class="panel panel-pad"><strong>${counts.incomplete||0}</strong><br><small>Incomplete records, not imported</small></div></div>
 <div class="callout">Importing courses creates unverified reference records. The normal official-source verification remains required before a catalog description can receive a confirmed pass.</div>
 <form id="catalog-import-search" class="flex" data-id="${id}">${input('q','Filter by course or title',q,'text','CIS, CSC, Math...')}<button type="submit" class="btn small">Search results</button></form>
 <div class="sa-import-selection"><label class="sa-select-all"><input type="checkbox" id="catalog-select-page" ${rows.items.filter(c=>c.description&&c.status!=='incomplete').length&&rows.items.filter(c=>c.description&&c.status!=='incomplete').every(c=>selectedCatalogIds(id).has(c.id))?'checked':''}> Select eligible courses on this page</label><strong class="tiny" id="catalog-selected-count">${selectedCatalogIds(id).size} course(s) selected across all pages</strong>${aButton('Clear selection','catalog-import-clear',`data-id="${id}"`,'small')}</div>
 <div class="panel">${table(['Select','Course','Title','Description','Result'],rows.items.map(c=>`<tr><td class="sa-select-cell"><input type="checkbox" data-catalog-select="${c.id}" aria-label="Select ${attr(c.code)} for import" ${selectedCatalogIds(id).has(c.id)?'checked':''} ${(!c.description||c.status==='incomplete')?'disabled title="Complete description required"':''}></td><td><strong>${esc(c.code)}</strong></td><td>${esc(c.title)}<br><small>${esc(c.credits||'No credits')} credits</small></td><td class="tiny">${esc(c.description?c.description.slice(0,140)+(c.description.length>140?'…':''):'Not extracted')}</td><td>${pill(c.status)}</td></tr>`))}</div>
 <div class="flex justify-between"><span class="tiny muted">${rows.total?rows.offset+1:0}-${Math.min(rows.offset+rows.items.length,rows.total)} of ${rows.total} courses</span><div>${offset>0?aButton('Previous','catalog-import-page',`data-id="${id}" data-offset="${Math.max(0,offset-100)}" data-q="${attr(q)}"`):''}${offset+100<rows.total?aButton('Next','catalog-import-page',`data-id="${id}" data-offset="${offset+100}" data-q="${attr(q)}"`):''}</div></div>
 ${isAdmin()?`<p class="tiny muted">Only checked courses will be processed. Selection is retained when searching and paging. Incomplete records cannot be selected.</p><div class="form-footer">${aButton('Import new courses','catalog-import-apply',`data-id="${id}" data-update="false"`,'primary')}${aButton('Import and update existing','catalog-import-apply',`data-id="${id}" data-update="true"`)}</div>`:''}`;
 }
 html+='</div>';
 if($('modal').open)$('modalContent').innerHTML=html;else modal(html);
 clearInterval(S.poll);S.poll=null;
 if(!done)S.poll=setInterval(async()=>{if(!$('modal').open){clearInterval(S.poll);S.poll=null;return}try{await showCatalogImport(id,offset,q)}catch(err){notify(err.message,'error');clearInterval(S.poll);S.poll=null}},2100);
}

function courseForm(existing,defaults={}){let c=existing||defaults;
 const discovered=!existing&&Boolean(defaults.code);
 return modalHead(existing?'Edit catalog course':'Add catalog course')+(discovered?'<div class="callout" style="margin-bottom:14px">Review and correct the suggested course title and description using the official source before saving. Newly added records remain unverified until their source is checked.</div>':'')+`<form class="stack" id="${existing?'course-update':'course-create'}" ${existing?`data-id="${c.id}"`:(c.institution_id?`data-institution="${Number(c.institution_id)}"`:'')}>${input('code','Course code',c.code||'','text','e.g. CIS-125',true)}${input('title','Official course title',c.title||'','text','Use the official catalog title',discovered)}${textarea('description','Official course description',c.description||'','Use approved exact wording for catalog verification',discovered)}
 <div class="form-row">${input('credits','Credits',c.credits||'')}${input('academic_year','Catalog academic year',c.academic_year||S.institutions.find(i=>i.id===needInstitution())?.academic_year||'')}</div>${textarea('prerequisites','Prerequisites',c.prerequisites||'')}${input('source_url','Direct official course URL',c.source_url||'','url','This is required for live verification')}${formFooter(existing?'Save course':'Add course')}</form>`;
}
async function renderSources(){const inst=needInstitution();if(!inst){$('content').innerHTML=noInst();return}const data=await api('/api/source-checks?institution_id='+inst);S.dataset=data;
 $('content').innerHTML=sectionIntro('Source Monitor','Review changes from authorized institutional catalog and policy webpages.',isAdmin()?aButton(icon('refresh')+' Refresh all','refresh-sources','','primary'):'')+
 `<div class="panel panel-pad" style="margin-bottom:18px"><div class="split-header"><strong>Change approval is always manual</strong>${pill('review')}</div><p class="muted" style="margin-top:7px">A changed source creates a proposal, not an automatic rule update. Confirm effective wording before approving. Failed network checks are never considered verified.</p></div>`+
 `<div class="panel">${table(['Source','Target','Checked','Status',''],data.map(s=>`<tr><td><span class="mono tiny wrap">${esc(s.url.slice(0,100))}</span></td><td>${esc(s.target_type)} #${s.target_id}</td><td>${prettyDate(s.checked_at)}</td><td>${pill(s.approved_at?'verified':s.status)}</td><td>${aButton('Inspect','source-inspect',`data-id="${s.id}"`)}</td></tr>`))}</div>`;
}
function sourceInspect(id){let s=S.dataset.find(x=>x.id===id);if(!s)return;
 modal(modalHead('Official source check #'+s.id)+`<div class="stack"><div class="flex justify-between">${pill(s.status)} <small>${prettyDate(s.checked_at)}</small></div><p class="tiny wrap"><a target="_blank" rel="noopener noreferrer" href="${attr(s.url)}">${esc(s.url)}</a></p>${s.error?`<div class="callout">${esc(s.error)}</div>`:''}<div><div class="quote-label">Previously approved reference</div><div class="quote">${esc(s.old_text||'(none)')}</div></div><div><div class="quote-label">Newly retrieved candidate (verify manually)</div><div class="quote">${esc(s.new_text||'(none)')}</div></div>${['changed','needs_review'].includes(s.status)&&!s.approved_at&&isAdmin()?`<form id="source-approve" data-id="${s.id}">${textarea('approved_text','Confirmed exact text',s.new_text||'','Only approve the authoritative passage, not unrelated page content',true)}${formFooter('Approve new version')}</form>`:''}</div>`);
}
async function renderHistory(){const jobs=await api('/api/jobs');const audits=await api('/api/audits');
 $('content').innerHTML=sectionIntro('History & Reports','Track validation batches, source revisions and prior audits.',aButton('Export all summaries','download-csv'))+
 `<div class="section-bar"><h2>Audit batches</h2></div><div class="panel">${table(['Batch','Date','Institution','Progress','Status','Export'],jobs.map(j=>`<tr><td>#${j.id}</td><td>${prettyDate(j.created_at)}</td><td>${esc(j.institution_name)}</td><td>${j.finished}/${j.total}</td><td>${pill(j.status)}</td><td><div class="table-actions">${aButton('View','job-view',`data-id="${j.id}"`)} ${aButton('ZIP','batch-zip',`data-id="${j.id}"`)}</div></td></tr>`))}</div>`+
 `<div class="section-bar"><h2>Recent audit history</h2></div><div class="panel">${table(['Course','Document','Date','Status',''],audits.slice(0,70).map(a=>`<tr><td>${esc(a.course_code||'-')}</td><td><a href="#syllabus/${a.series_id||a.id}">${esc(a.filename)}</a>${a.revision_count>1?`<br/><small>${a.revision_count} checks in history</small>`:''}</td><td>${prettyDate(a.completed_at||a.created_at)}</td><td>${pill(compliance(a))}</td><td>${reportActions(a)}</td></tr>`))}</div>`;
}
async function renderSettings(){let runtime=await api('/api/runtime');const inst=S.institutions||[];
 let users=isAdmin()?await api('/api/users'):[],activity=isAdmin()?await api('/api/activity'):[];
 $('content').innerHTML=sectionIntro('Settings','Manage institution profiles, account security, and offline AI status.',isAdmin()?aButton(icon('plus')+' Add institution','inst-add','','primary'):'')+
 `<div class="panel panel-pad appearance-settings" style="margin-bottom:18px"><div class="split-header"><div><h2>Appearance</h2><p class="muted" style="margin-top:6px">Choose an appearance for this browser. System follows your computer's light or dark setting automatically.</p></div>${icon('settings')}</div><div class="field appearance-control"><label for="theme-preference">Theme</label><select id="theme-preference" aria-label="Appearance theme"><option value="system" ${window.SyllabusTheme.getPreference()==='system'?'selected':''}>System (automatic)</option><option value="light" ${window.SyllabusTheme.getPreference()==='light'?'selected':''}>Light</option><option value="dark" ${window.SyllabusTheme.getPreference()==='dark'?'selected':''}>Dark</option></select><span class="hint">The selection is saved in this browser and takes effect immediately.</span></div></div>`+
 `<div class="grid two"><div class="panel panel-pad stack"><div class="split-header"><h2>Embedded AI runtime</h2>${pill(runtime.ai.available?'ready':'review')}</div><p class="muted">${esc(runtime.ai.description)}</p><div class="quote tiny mono">Model: ${esc(runtime.ai.model)}<br/>External AI requests: Disabled<br/>AI API keys: None<br/>Source update interval: ${runtime.monitor_interval_hours} hours</div><p class="tiny muted">This software does not connect to Ollama or paid AI providers.</p></div>${runtime.desktop_mode?`<div class="panel panel-pad stack"><h2>Desktop security</h2><div class="flex">${icon('lock')} <strong>${runtime.desktop_password_required?'Password required on startup':'Automatic local sign-in'}</strong></div><p class="muted">Your syllabi are stored on this computer. ${runtime.desktop_password_required?'A password is required after restarting the desktop application.':'Anyone signed in to this Windows or macOS account can open this application without an additional password.'}</p><div class="actions">${runtime.desktop_password_required?aButton('Turn off startup password','desktop-lock-disable','','small'):aButton('Require password on startup','desktop-lock-enable','','primary')}</div>${runtime.desktop_password_required?`<form id="password-change" class="stack">${input('old_password','Current password','','password','',true)}${input('new_password','New password','','password','12 characters or more',true)}<button class="btn primary" type="submit">Change password</button></form>`:''}</div>`:`<div class="panel panel-pad stack"><h2>My account</h2><div class="flex">${icon('lock')} <strong>${esc(S.user.username)}</strong>${pill(S.user.role)}</div><form id="password-change" class="stack">${input('old_password','Current password','','password','',true)}${input('new_password','New password','','password','12 characters or more',true)}<div><button type="submit" class="btn primary">Update password</button></div></form></div>`}</div>`+
 `<div class="section-bar"><h2>Institution profiles</h2></div><div class="panel">${table(['Institution','Catalog address','Academic year',''],inst.map(i=>`<tr><td><strong>${esc(i.name)}</strong><br/><small>${esc(i.short_name)}</small></td><td class="wrap tiny">${esc(i.catalog_url||'(Not configured)')}</td><td>${esc(i.academic_year||'-')}</td><td>${isAdmin()?aButton('Edit','inst-edit',`data-id="${i.id}"`):''}</td></tr>`))}</div>`+
 (isAdmin()&&!runtime.desktop_mode?`<div class="section-bar"><h2>Accounts</h2>${aButton('Add account','user-add')}</div><div class="panel">${table(['Username','Role','Created'],users.map(u=>`<tr><td>${esc(u.username)}</td><td>${pill(u.role)}</td><td>${prettyDate(u.created_at)}</td></tr>`))}</div><div class="section-bar"><h2>Recent activity</h2></div><div class="panel">${table(['Action','User','Detail','Time'],activity.slice(0,25).map(a=>`<tr><td>${esc(a.verb)}</td><td>${esc(a.username||'System')}</td><td>${esc(a.detail||a.target)}</td><td>${prettyDate(a.created_at)}</td></tr>`))}</div>`:'');
}
function instForm(existing){let i=existing||{};
 return modalHead(existing?'Edit institution':'Add institution')+`<form class="stack" id="${existing?'inst-update':'inst-create'}" ${existing?`data-id="${i.id}"`:''}>${input('name','Institution name',i.name||'','text','',true)}${input('short_name','Short name',i.short_name||'')}${input('academic_year','Default academic year',i.academic_year||'','text','e.g. 2026-2027')}${input('catalog_url','Official catalog homepage',i.catalog_url||'','url','HTTPS URL, used as a discovery starting point')}${input('allowed_hosts','Other approved official domains',i.allowed_hosts||'','text','Paste a hostname or full HTTPS URL. The application saves only the domain; separate entries with commas.')}${input('catalog_url_pattern','Optional catalog URL pattern',i.catalog_url_pattern||'','text','Reserved for institution-specific source patterns')}${formFooter(existing?'Save institution':'Add institution')}</form>`;
}
function userAdd(){modal(modalHead('Create account')+`<form id="user-create" class="stack">${input('username','Username','','text','',true)}${input('password','Temporary password','','password','At least 12 characters',true)}${selectField('role','Permissions',[['reviewer','Reviewer'],['admin','Administrator']],'reviewer')}${formFooter('Create account')}</form>`)}
async function loadPage(){clearInterval(S.poll);S.poll=null;S.route=decodeURIComponent(location.hash.replace(/^#\/?/,'')||'dashboard');if(!S.user)return;
 shell();try{let [section,id]=S.route.split('/');
  if(section==='dashboard')await renderDashboard();else if(section==='check')await renderCheck();else if(section==='audits')await renderAudits();else if(section==='audit')await renderAuditDetail(Number(id));else if(section==='syllabus'){const live=await api('/api/audit-series/'+Number(id));await renderAuditDetail(live.audit_id);}else if(section==='templates')await renderTemplates();else if(section==='policies')await renderPolicies();else if(section==='catalog')await renderCatalog();else if(section==='sources')await renderSources();else if(section==='history')await renderHistory();else if(section==='settings')await renderSettings();else await renderDashboard();
 }catch(e){$('content').innerHTML=`<div class="panel panel-pad"><h2>Unable to load view</h2><p class="muted" style="margin:14px 0">${esc(e.message)}</p>${aButton('Retry','reload','','primary')}</div>`;notify(e.message,'error')}
}
async function refreshInstitutions(){S.institutions=await api('/api/institutions');if(!S.inst&&S.institutions.length)S.inst=S.institutions[0].id;}
function goto(route){location.hash=route; if(location.hash.replace('#','')===S.route)loadPage()}
async function init(){try{let boot=await api('/api/bootstrap');S.desktop=!!boot.desktop_mode;S.desktopPasswordRequired=!!boot.desktop_password_required;if(boot.needs_setup){loginUI(true);return}
 try{S.user=await api('/api/me')}catch{
  if(S.desktop&&!S.desktopPasswordRequired){$('app').innerHTML='<div class="loading-screen" style="height:100vh"><div class="spinner"></div>Opening local desktop workspace...</div>';return}
  loginUI();return}

 await refreshInstitutions();await loadPage();
 }catch(e){$('app').innerHTML=`<div class="auth-screen"><div class="auth-card"><h2>Server connection unavailable</h2><p>${esc(e.message)}</p><button class="btn" data-act="restart">Try again</button></div></div>`}}
// Delegated command handler keeps controls responsive across full re-renders.
document.addEventListener('click',async e=>{
 const target=e.target.closest('[data-route],[data-act]');if(!target)return;
 if(target.dataset.route){e.preventDefault();goto(target.dataset.route);return}
 const act=target.dataset.act,id=Number(target.dataset.id);if(!act)return;e.preventDefault();
 try{
  if(act==='modal-close'){closeModal();return}
  if(act==='logout'){if(S.desktop)return;await api('/api/logout',{method:'POST'});S.user=null;loginUI();return}
  if(act==='desktop-lock-enable')return modal(modalHead('Protect desktop startup')+`<p class="muted" style="margin-bottom:15px">Create a password for the local desktop account. You will need it whenever you reopen Syllabus Auditor.</p><form class="stack" id="desktop-lock-form">${input('new_password','Startup password','','password','At least 12 characters',true)}${input('confirm_password','Confirm password','','password','',true)}${formFooter('Enable startup password')}</form>`);
  if(act==='desktop-lock-disable')return modal(modalHead('Turn off desktop startup password?')+`<p>The desktop app will open without an additional password next time. Anyone using your computer account can access the local syllabi.</p><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Turn off password','desktop-lock-disable-confirm','','danger')}</div>`);
  if(act==='desktop-lock-disable-confirm'){await api('/api/desktop/security',{method:'POST',body:{require_password:false}});closeModal();notify('Startup password will be turned off after you restart Syllabus Auditor.');return loadPage();}

  if(act==='open-new-audit'){closeModal();return goto(target.dataset.series?'syllabus/'+Number(target.dataset.series):'audit/'+id)}
  if(act==='go-check')return goto('check');if(act==='go-sources')return goto('sources');if(act==='go-audits'){if($('modal')?.open)closeModal();return goto('audits')}
  if(act==='inst-add')return modal(instForm());if(act==='inst-edit')return modal(instForm(S.institutions.find(i=>i.id===id)));
  if(act==='template-add')return templateAdd();if(act==='template-edit')return templateEdit(id);
  if(act==='template-default-now'){
    await api(`/api/templates/${id}`,{method:'PUT',body:{is_default:true}});
    closeModal();notify('Default syllabus template updated','success');return loadPage();
  }
  if(act==='template-delete'){
    if(!isAdmin())throw Error('Administrator permission required');
    const item=S.dataset.find(r=>r.id===id);if(!item)throw Error('Template not found');
    return modal(modalHead('Delete syllabus template?')+`<p>Delete <strong>${esc(item.name)}</strong>?</p><div class="callout" style="margin-top:14px">The template file will be removed. Completed audit findings remain saved. Any policies linked only to this template will be disabled so they do not become institution-wide rules.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Delete template','confirm-template-delete',`data-id="${id}"`,'danger')}</div>`);
  }
  if(act==='confirm-template-delete'){
    const result=await api(`/api/templates/${id}`,{method:'DELETE'});closeModal();notify(`Template deleted${result.disabled_linked_policies?', '+result.disabled_linked_policies+' linked rule(s) disabled':''}`);return loadPage();
  }
  if(act==='policy-add')return modal(policyForm());if(act==='policy-edit')return modal(policyForm(S.dataset.find(r=>r.id===id)));
  if(act==='policy-delete'){
    if(!isAdmin())throw Error('Administrator permission required');
    const item=S.dataset.find(r=>r.id===id);if(!item)throw Error('Requirement not found');
    return modal(modalHead('Delete required policy?')+`<p>Delete <strong>${esc(item.name)}</strong>?</p><div class="callout" style="margin-top:14px">Future checks will no longer enforce this requirement. Findings from completed audit reports will stay available.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Delete policy','confirm-policy-delete',`data-id="${id}"`,'danger')}</div>`);
  }
  if(act==='confirm-policy-delete'){
    await api(`/api/requirements/${id}`,{method:'DELETE'});closeModal();notify('Required policy deleted');return loadPage();
  }
  if(act==='catalog-import-start')return modal(catalogImportForm());
  if(act==='catalog-browser-start')return modal(catalogBrowserCaptureForm());
  if(act==='catalog-browser-use-myocc'){document.querySelector('#catalog-browser-upload input[name=seed_url]').value='https://colss-prod.ec.sunyocc.edu/Student/Courses';notify('MyOCC selected. Choose a subject and open the filtered course list.');return}
  if(act==='catalog-browser-open-subject'){const cfg=S.institutions.find(i=>i.id===needInstitution())||{};const original=document.querySelector('#catalog-browser-upload input[name=seed_url]')?.value||cfg.catalog_url;const subject=document.querySelector('#catalog-capture-subject')?.value||'';const url=catalogSubjectUrl(original,subject);document.querySelector('#catalog-browser-upload input[name=seed_url]').value=url;window.open(url,'_blank','noopener');notify(subject?'Opened '+subject.toUpperCase()+' course catalog. Run the capture script on that page.':'Opened full course catalog.');return}
  if(act==='catalog-record-clear'){S.catalogSubject='';S.catalogSearch='';return renderCatalog()}
  if(act==='catalog-browser-copy'){const source=document.querySelector('#catalog-browser-upload input[name=seed_url]')?.value||'';const path=isMyOCC(source)?'/assets/ellucian_capture.js':'/assets/catalog_capture.js';const response=await fetch(path,{cache:'no-store'});if(!response.ok)throw new Error('Could not load the updated catalog capture script');const script=await response.text();await navigator.clipboard.writeText(script);notify('Updated capture script copied. Paste it into the official catalog tab Console.');return}
  if(act==='catalog-import-view')return showCatalogImport(id);
  if(act==='catalog-import-page')return showCatalogImport(id,Number(target.dataset.offset)||0,target.dataset.q||'');
  if(act==='catalog-import-clear'){selectedCatalogIds(id).clear();return showCatalogImport(id,S.catalogImportView?.offset||0,S.catalogImportView?.q||'')}
  if(act==='catalog-import-apply'){
    const selected=selectedCatalogIds(id);
    if(!selected.size)throw Error('Check one or more courses in the table before importing.');
    const update=target.dataset.update==='true';
    $('modal').classList.add('sa-import-confirm');
    $('modalContent').innerHTML=modalHead(update?'Confirm course import and updates':'Confirm course import')+`<div class="stack"><p>Import your <strong>${selected.size} checked course${selected.size===1?'':'s'}</strong>?</p><div class="callout">${update?'New selected courses will be added. Existing selected courses with changed details will be updated and versioned.':'Only selected courses that are not already saved will be added. Selected existing records will be skipped.'} Imported descriptions remain <strong>unverified</strong> until checked against their approved official source.</div><p class="muted tiny">Unchecked courses will not be imported or changed.</p><div class="form-footer">${aButton('Back to selection','catalog-import-cancel',`data-id="${id}"`)}${aButton(update?'Import selected and update existing':'Import selected new courses','catalog-import-confirm',`data-id="${id}" data-update="${update}"`,'primary')}</div></div>`;
    return;
  }
  if(act==='catalog-import-cancel')return showCatalogImport(id,S.catalogImportView?.offset||0,S.catalogImportView?.q||'');
  if(act==='catalog-import-confirm'){
    const selected=[...selectedCatalogIds(id)];if(!selected.length)throw Error('Select courses before importing.');
    const update=target.dataset.update==='true';
    const result=await api(`/api/catalog-imports/${id}/apply`,{method:'POST',body:{update_existing:update,selected_ids:selected}});
    S.catalogSelections.delete(id);closeModal();
    notify(`Processed ${result.selected_count} selected: ${result.created} added, ${result.updated} updated, ${result.skipped} skipped.`,'success');return loadPage();
  }
  if(act==='course-add')return modal(courseForm());if(act==='course-edit')return modal(courseForm(S.dataset.find(r=>r.id===id)));
  if(act==='course-delete'){
    if(!isAdmin())throw Error('Administrator permission required');
    const item=S.dataset.find(r=>r.id===id);if(!item)throw Error('Course record not found');
    return modal(modalHead('Delete course record?')+`<p>Delete <strong>${esc(item.code)} · ${esc(item.title)}</strong> (${esc(item.academic_year||'Any year')})?</p><div class="callout" style="margin-top:14px">The course reference will be removed. Existing audit reports remain unchanged, but future or rerun audits cannot compare to this course until it is imported again.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Delete course','confirm-course-delete',`data-id="${id}"`,'danger')}</div>`);
  }
  if(act==='confirm-course-delete'){
    await api(`/api/courses/${id}`,{method:'DELETE'});closeModal();notify('Course record deleted');return loadPage();
  }
  if(act==='course-delete-all'){
    if(!isAdmin())throw Error('Administrator permission required');
    const count=Number(target.dataset.count);
    const name=S.institutions.find(i=>i.id===needInstitution())?.name||'selected institution';
    return modal(modalHead('Delete all course records?')+`<p>You're about to delete <strong>${count} course record(s)</strong> belonging to <strong>${esc(name)}</strong>.</p><div class="callout" style="margin-top:14px">This removes ALL saved course catalog references for this institution, including records outside the current subject filter. Other institutions, policies, templates and previous audit reports remain intact. This cannot be undone.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Continue to final confirmation','course-delete-all-final',`data-count="${count}"`,'danger')}</div>`);
  }
  if(act==='course-delete-all-final'){
    const count=Number(target.dataset.count);
    return modal(modalHead('Final confirmation: delete all courses')+`<p>This is your second confirmation for deleting <strong>${count} course record(s)</strong>. Type <strong>DELETE ALL</strong> exactly to enable the final delete.</p><form id="course-delete-all-form" data-count="${count}" class="stack" style="margin-top:15px">${input('confirmation','Confirmation phrase','','text','Type DELETE ALL (uppercase)',true)}<div class="form-footer">${aButton('Cancel','modal-close')}<button class="btn danger" type="submit">Permanently delete all ${count} records</button></div></form>`);
  }
  if(act==='user-add')return userAdd();if(act==='source-inspect')return sourceInspect(id);
  if(act==='open-audit'||act==='open-syllabus')return goto('syllabus/'+Number(target.dataset.series||id));
  if(act==='rerun-all-audits'){
    const eligible=(S.dataset||[]).filter(a=>canManageAudit(a)&&['complete','error','interrupted'].includes(a.status));
    if(!eligible.length)throw Error('No finished syllabi are available to rerun.');
    const scope=S.inst?S.institutions.find(i=>i.id===S.inst)?.name||'selected institution':'all institutions';
    return modal(modalHead('Rerun all syllabus checks?')+`<div class="stack"><p>Rerun all eligible saved syllabi for <strong>${esc(scope)}</strong> using the latest templates, catalog references, and institutional policies?</p><div class="callout">Each syllabus receives a new check in its revision history. Previous findings, review decisions, and approved copies will be preserved. Processing may include more syllabi than are currently displayed in the results table.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Rerun all checks','confirm-rerun-all','','primary')}</div></div>`);
  }
  if(act==='confirm-rerun-all'){
    const result=await api('/api/audits/rerun-all',{method:'POST',body:{institution_id:S.inst||null}});
    notify(`${result.total} syllabus check${result.total===1?'':'s'} queued`,'success');return watchBulkRerun(result.jobs);
  }
  if(act==='missing-courses-prompt')return showMissingCoursePrompt();
  if(act==='missing-course-search'){
    const code=target.dataset.code,institution_id=Number(target.dataset.institution),year=target.dataset.year||'';
    const entry=S.missingCourses.find(x=>x.code===code&&x.institution_id===institution_id&&x.academic_year===year);
    if(!entry)throw Error('The missing course list has changed. Refresh Audit Results.');
    return showMissingPrefixChoices({code,institution_id,year});
  }
  if(act==='missing-prefix-scan')return scanMissingPrefix({code:target.dataset.code,institution_id:Number(target.dataset.institution),year:target.dataset.year||''});
  if(act==='missing-choice-review'){
    const context=S.missingChoiceContext;
    if(!context)throw Error('Select a missing course to review first.');
    const chosen=Number($('missing-course-number-select')?.value);
    const record=context.choices.find(c=>c.id===chosen);
    if(!record)throw Error('Select a course number from the subject list.');
    if(!record.description||record.status==='incomplete')throw Error('The selected course has no complete description and cannot be imported.');
    if(record.code!==context.code)throw Error(`Selected ${record.code}, but this syllabus requires ${context.code}. Select the matching number or run another ${context.code.split('-')[0]} scan.`);
    return modal(modalHead('Confirm course: '+record.code)+`<div class="stack"><p>Add the selected course to the local catalog for <strong>${esc(context.year)}</strong>?</p><div class="callout"><strong>${esc(record.code)} · ${esc(record.title)}</strong><p>${esc(record.description.slice(0,1200))}</p>${record.source_url?`<a href="${attr(record.source_url)}" target="_blank" rel="noopener noreferrer">View official course source</a>`:''}</div><p class="tiny muted">Only this selected course number will be imported. It will remain unverified until its official source is checked. Existing syllabus checks will not change until rerun.</p><div class="form-footer">${aButton('Back to list','missing-choice-back')}${aButton('Add selected course','missing-choice-add-confirm','','primary')}</div></div>`);
  }
  if(act==='missing-choice-back')return showMissingPrefixChoices(S.missingChoiceContext,true);
  if(act==='missing-choice-add-confirm'){
    const context=S.missingChoiceContext;
    const record=context?.choices.find(c=>c.code===context.code&&c.description&&c.status!=='incomplete');
    if(!record)throw Error('The selected course is unavailable. Choose it again.');
    const result=await api(`/api/catalog-imports/${record.import_id}/apply`,{method:'POST',body:{selected_ids:[record.id],update_existing:false}});
    if(result.created!==1)throw Error('No new course was added. The record may already be saved for this academic year. Refresh the catalog.');
    const entry=S.missingCourses.find(x=>x.code===context.code&&x.institution_id===context.institution_id&&x.academic_year===context.year);
    S.missingCourses=S.missingCourses.filter(x=>x!==entry);
    notify(`${record.code} added to the local catalog. Rerun its syllabus to compare official wording.`,'success');
    return modal(modalHead('Course added')+`<div class="stack"><p><strong>${esc(record.code)}</strong> is now saved locally as an unverified catalog reference.</p><p>Rerun the affected syllabus checks to use the new reference.</p><div class="form-footer">${aButton('Audit results','go-audits','','primary')}${entry?.audit_ids?.length===1?aButton('Rerun syllabus','rerun-audit',`data-id="${entry.audit_ids[0]}"`):''}</div></div>`);
  }
  if(act==='rerun-audit'){
    const result=await api(`/api/audits/${id}/rerun`,{method:'POST'});
    notify(`Syllabus check #${result.audit_id} queued; previous results remain in Check history.`);
    return watchJob(result.job_id,result.series_id);
  }
  if(act==='delete-syllabus'){
    const series=Number(target.dataset.series||S.detail?.audit?.series_id||id);
    const a=S.detail?.audit || S.dataset?.find(x=>(x.series_id||x.id)===series) || (await api(`/api/audits/${id}`)).audit;
    const info=await api(`/api/audits/${a.id}/history`);
    return modal(modalHead('Delete syllabus and its check history?')+
      `<p><strong>${esc(a.filename)}</strong></p><div class="callout">Deleting this syllabus permanently removes <strong>${info.revisions.length} check(s)</strong>, all saved findings, prior approvals, and stored copies. This cannot be undone.</div><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Delete syllabus and history','confirm-delete-syllabus',`data-series="${series}"`,'danger')}</div>`);
  }
  if(act==='confirm-delete-syllabus'){
    const series=Number(target.dataset.series);
    const result=await api(`/api/audit-series/${series}`,{method:'DELETE'});
    closeModal();S.detail=null;S.selectedFinding=null;
    notify(`Syllabus and ${result.revisions_deleted} check(s) deleted`,result.stored_files_removed?'success':'error');
    return goto('history');
  }
  if(act==='approve-audit'){
    const a=S.detail?.audit?.id===id?S.detail.audit:(await api(`/api/audits/${id}`)).audit;
    const info=S.detail?.audit?.id===id?S.detail.review_summary:(await api(`/api/audits/${id}`)).review_summary;
    if(info.remaining)throw Error(`There are ${info.remaining} outstanding findings to review.`);
    return modal(modalHead('Approve syllabus?')+`<div class="stack"><p>Approve <strong>${esc(a.filename)}</strong> after reviewing ${info.actionable} flagged finding(s)?</p><div class="callout">${info.accepted} correction(s) accepted, ${info.dismissed} finding(s) dismissed/waived. The approved download includes an approval record. DOCX edits are applied where unambiguous; other accepted corrections appear as amendments, and original content is not silently modified.</div><p class="tiny muted">The review will be locked. To change decisions afterward, rerun the syllabus audit to create a new report.</p><div class="form-footer">${aButton('Cancel','modal-close')}${aButton('Approve and save copy','confirm-approve-audit',`data-id="${id}"`,'primary')}</div></div>`);
  }
  if(act==='confirm-approve-audit'){
    await api(`/api/audits/${id}/approve`,{method:'POST'});
    closeModal();notify('Syllabus approved; the approved copy is ready','success');return renderAuditDetail(id);
  }
  if(act==='download-approved'){
    const a=S.detail?.audit?.id===id?S.detail.audit:(S.dataset?.find(x=>x.id===id&&x.filename)||null) || (await api(`/api/audits/${id}`)).audit;
    let filename=a.filename;
    let dot=filename.lastIndexOf('.');filename=(dot>=0?filename.slice(0,dot):filename)+'-approved'+(dot>=0?filename.slice(dot):'.docx');
    return download(`/api/audits/${id}/approved`,filename);
  }
  if(act==='show-finding'){S.selectedFinding=id;const f=S.detail.findings.find(x=>x.id===id);document.querySelectorAll('.issue-button').forEach(x=>x.classList.toggle('selected',Number(x.dataset.id)===id));$('inspector').innerHTML=inspector(f);focusLocation(f?.location);return}
  if(act==='next-unreviewed'){
    const next=nextUnreviewedFinding(S.detail?.findings,S.selectedFinding);
    if(!next){notify('All findings have been reviewed','success');return}
    S.selectedFinding=next.id;
    document.querySelectorAll('.issue-button').forEach(button=>button.classList.toggle('selected',Number(button.dataset.id)===next.id));
    $('inspector').innerHTML=inspector(next);
    const selectedButton=[...document.querySelectorAll('.issue-button')].find(button=>Number(button.dataset.id)===next.id);
    selectedButton?.scrollIntoView({behavior:'smooth',block:'nearest'});
    focusLocation(next.location);
    return;
  }
  if(act==='accept-finding'||act==='dismiss-finding'){
   const key=act==='accept-finding'?'accepted':'dismissed';
   await api('/api/findings/'+id,{method:'PUT',body:{[key]:Number(target.dataset.value)===1,...(key==='accepted'?{dismissed:false}:{accepted:false})}});
   notify('Finding review updated');return renderAuditDetail(S.detail.audit.id)}
  if(act==='source-verify'){
   notify('Checking official source. This depends on the college website.');const r=await api('/api/sources/check',{method:'POST',body:{institution_id:needInstitution(),target_type:target.dataset.type,target_id:id}});notify('Source status: '+r.status);return loadPage()}
  if(act==='refresh-sources'){
   notify('Checking approved institutional source URLs');const r=await api('/api/sources/refresh',{method:'POST',body:{institution_id:needInstitution()}});notify('Checked '+r.checks.length+' source(s)');return loadPage()}
  if(act==='course-discover')return modal(modalHead('Discover official course')+`<form id="course-search" class="stack">${input('code','Course code','','text','e.g. CIS-125',true)}${formFooter('Search approved catalog')}</form><div id="discovery-result"></div>`);
  if(act==='course-link'){
    let course=S.dataset.find(c=>c.code===target.dataset.code);if(!course){notify('Add this course record first, then set its official source URL','error');return}
    await api('/api/courses/'+course.id,{method:'PUT',body:{source_url:target.dataset.url}});closeModal();notify('Course URL saved; verify its official content');return loadPage()}
  if(act==='download-csv')return download('/api/audits/export.csv','syllabus-audits.csv');
  if(act==='report-pdf')return download(`/api/audits/${id}/report.pdf`,`audit-${id}.pdf`);
  if(act==='report-docx')return download(`/api/audits/${id}/report.docx`,`audit-${id}.docx`);
  if(act==='batch-zip')return download(`/api/jobs/${id}/export.zip`,`audit-batch-${id}.zip`);
  if(act==='corrected')return download(`/api/audits/${id}/corrected.docx`,`corrected-${id}.docx`);
  if(act==='open-original'){const a=S.detail.audit; if(a.filetype==='.pdf')return openOriginalPdfViewer(id);await download(`/api/audits/${id}/document`,a.filename);return}
  if(act==='pdf-previous'||act==='pdf-next'||act==='pdf-zoom-out'||act==='pdf-zoom-in'){
    const p=S.pdfPreview;if(!p)return;
    if(act==='pdf-previous')p.page=Math.max(1,p.page-1);
    if(act==='pdf-next')p.page=Math.min(p.pages,p.page+1);
    if(act==='pdf-zoom-out')p.zoom=Math.max(.6,Math.round((p.zoom-.2)*10)/10);
    if(act==='pdf-zoom-in')p.zoom=Math.min(1.6,Math.round((p.zoom+.2)*10)/10);
    showOriginalPdfPage();return;
  }
  if(act==='pdf-download'){
    const p=S.pdfPreview;if(!p)return;
    const a=S.detail?.audit;
    return download(`/api/audits/${p.id}/document`,a?.filename||'original.pdf');
  }
  if(act==='compare-audit'){const r=await api(`/api/audits/${id}/compare`);return modal(modalHead('Compared with previous audit')+`<p class="muted">${r.previous_audit_id?'Compared against audit #'+r.previous_audit_id:'No earlier audit of this course is available.'}</p><div class="stack" style="margin-top:15px">${r.changes.map(c=>`<div class="checkbox-row"><strong>${esc(c.title)}</strong><span class="muted">${esc(c.previous)} → ${esc(c.current)}</span></div>`).join('')||'<p>No classification changes detected.</p>'}</div>`)}
  if(act==='job-view'){let j=await api('/api/jobs/'+id);return modal(modalHead('Batch #'+id)+`<p class="muted">${j.job.finished} of ${j.job.total} completed · ${esc(j.job.status)}</p><div class="line"></div>${table(['File','Status','Results',''],j.audits.map(a=>`<tr><td>${esc(a.filename)}</td><td>${pill(compliance(a))}</td><td>${a.passed} passed / ${a.failed} failed</td><td>${a.status==='complete'?`<a href="#audit/${a.id}">Review</a>`:''}</td></tr>`))}<div class="form-footer">${aButton('Download batch ZIP','batch-zip',`data-id="${id}"`)}${['interrupted','complete_with_errors'].includes(j.job.status)?aButton('Retry interrupted files','job-retry',`data-id="${id}"`):''}</div>`)}
  if(act==='job-retry'){await api(`/api/jobs/${id}/retry`,{method:'POST'});closeModal();notify('Retry queued');return loadPage()}
  if(act==='reload')return loadPage();if(act==='restart')return location.reload();
 }catch(err){notify(err.message,'error')}
});
async function watchJob(jobID,seriesID){
 modal(modalHead('Rerunning syllabus checks')+`<div id="rerun-progress" class="stack"><p class="muted">Checking saved syllabus against current requirements...</p></div>`);
 async function refresh(){
  try{
   let j=await api(`/api/jobs/${jobID}`),a=j.audits[0],finished=['complete','complete_with_errors','interrupted'].includes(j.job.status);
   let box=$('rerun-progress');if(!box){clearInterval(S.poll);S.poll=null;return}
   box.innerHTML=`<p>${pill(j.job.status)} · ${j.job.finished} of ${j.job.total} processed</p><div class="progress"><span style="width:${j.job.total?Math.round(j.job.finished/j.job.total*100):0}%"></span></div>`+
   (finished?`<div class="form-footer">${a?aButton('Open updated syllabus','open-new-audit',`data-id="${a.id}" data-series="${seriesID||''}"`,'primary'):''}${aButton('All audit results','go-audits')}</div>`:'');
   if(finished){clearInterval(S.poll);S.poll=null}
  }catch(err){clearInterval(S.poll);S.poll=null;notify(err.message,'error')}
 }
 clearInterval(S.poll);S.poll=setInterval(refresh,900);await refresh();
}
async function download(url,filename){const response=await fetch(url,{credentials:'same-origin'});if(!response.ok){let msg='Download failed';try{msg=(await response.json()).detail||msg}catch{}throw Error(msg)}
 const blob=await response.blob(),a=document.createElement('a'),uri=URL.createObjectURL(blob);a.href=uri;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),2000)}

// Form submissions for all administrative and review workflows.
document.addEventListener('submit',async e=>{
 const form=e.target;if(!(form instanceof HTMLFormElement))return;e.preventDefault();const type=form.id;
 const data=formDataObj(form),id=Number(form.dataset.id);const btn=form.querySelector('[type=submit]');if(btn)btn.disabled=true;
 try{
  if(type==='setup-form'){await api('/api/setup',{method:'POST',body:data});loginUI();notify('Administrator created. Sign in to continue.');return}
  if(type==='login-form'){S.user=await api('/api/login',{method:'POST',body:data});await refreshInstitutions();await loadPage();return}
  if(type==='upload-form'){
   if(!S.files.length)throw Error('Select at least one syllabus');if(S.files.length>100)throw Error('Limit is 100 files per batch');
   const payload=new FormData();payload.set('institution_id',data.institution_id);payload.set('template_id',data.template_id);payload.set('academic_year',data.academic_year||'');
   for(const f of S.files)payload.append('files',f,f.name);
   let result=await api('/api/audits/upload',{method:'POST',body:payload});S.files=[];notify(`Batch #${result.job_id}: ${result.documents_queued} syllabus document(s) queued${result.skipped_count?`; ${result.skipped_count} non-document archive item(s) ignored`:''}`);
   // Preserve the job view as a live, visible modal until all its uploads finish.
   let jobID=result.job_id;
   modal(modalHead('Audit batch processing')+`${result.skipped_count?`<p class="muted tiny">${result.skipped_count} non-document item(s) in ZIP archives were ignored.${result.skipped_entries?.length?`<details><summary>Show ignored files</summary><ul>${result.skipped_entries.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</p>`:''}<div id="job-progress" class="stack"><p class="muted">Starting...</p></div>`);
   async function updateProgress(){try{let j=await api('/api/jobs/'+jobID),p=j.job.total?Math.floor(j.job.finished/j.job.total*100):0;
      let box=$('job-progress');if(!box){clearInterval(S.poll);return}
      const done=['complete','complete_with_errors'].includes(j.job.status);
      let missing=[];
      if(done&&isAdmin()){
        try{missing=await api('/api/audits/missing-courses?institution_id='+j.job.institution_id);S.missingCourses=missing}
        catch(error){notify('Could not refresh missing course references: '+error.message,'error')}
      }
      box.innerHTML=`<p>${j.job.finished} / ${j.job.total} processed · ${pill(j.job.status)}</p><div class="progress"><span style="width:${p}%"></span></div><div class="stack">${j.audits.map(a=>`<div class="flex justify-between"><span>${esc(a.filename)}</span>${pill(a.status)}</div>`).join('')}</div>${missing.length?`<div class="callout">${missing.length} course(s) are not stored locally. Search their subject prefixes and select the matching course numbers before rerunning the checks.</div>`:''}${done?`<div class="form-footer">${missing.length?aButton('Find missing courses','missing-courses-prompt','','primary'):''}${aButton('View audits','go-audits')}${aButton('Batch ZIP','batch-zip',`data-id="${jobID}"`)}</div>`:''}`;
      if(done){clearInterval(S.poll);S.poll=null}
   }catch(err){notify(err.message,'error')}}
   clearInterval(S.poll);S.poll=setInterval(updateProgress,950);await updateProgress();return;
  }
  if(type==='inst-create'||type==='inst-update'){
   const method=type==='inst-create'?'POST':'PUT',url=type==='inst-create'?'/api/institutions':'/api/institutions/'+id;
   await api(url,{method,body:data});closeModal();await refreshInstitutions();notify('Institution saved');return loadPage()}
  if(type==='template-create'){
   const f=form.querySelector('input[name=file]').files[0];if(!f)throw Error('Select template DOCX or PDF');
   const fd=new FormData();fd.set('institution_id',needInstitution());for(const [k,v] of Object.entries(data))if(k!=='file')fd.set(k,v);fd.set('file',f);
   const created=await api('/api/templates/upload',{method:'POST',body:fd});
   closeModal();notify('Template uploaded and sections extracted');await loadPage();
   if(!data.is_default){
     return modal(modalHead('Make this the default template?')+`<p><strong>${esc(data.name)}</strong> was created successfully. Would you like future syllabus checks to select this template by default for this institution?</p><p class="tiny muted" style="margin-top:9px">This changes only the preselected template. You can select another template for an individual audit.</p><div class="form-footer">${aButton('Not now','modal-close')}${aButton('Set as default','template-default-now',`data-id="${created.id}"`,'primary')}</div>`);
   }
   return}
  if(type==='template-update'){
   const t=S.dataset.find(t=>t.id===id),sections=JSON.parse(t.sections_json||'[]');
   form.querySelectorAll('#template-section-list input[data-index]').forEach(c=>sections[Number(c.dataset.index)].required=c.checked);
   form.querySelectorAll('#template-section-list select[data-section-mode]').forEach(c=>sections[Number(c.dataset.sectionMode)].mode=c.value);
   form.querySelectorAll('#template-section-list textarea[data-section-aliases]').forEach(c=>{
     const index=Number(c.dataset.sectionAliases);
     const heading=String(sections[index]?.heading||'').trim().toLocaleLowerCase();
     sections[index].alternative_headings=[...new Set(c.value.split(/\r?\n/).map(x=>x.trim()).filter(x=>x && x.toLocaleLowerCase()!==heading))];
   });
   if(data.new_heading?.trim())sections.push({heading:data.new_heading.trim(),required:true,mode:'heading',expected_text:'',location:'Added manually',sample:''});
   await api('/api/templates/'+id,{method:'PUT',body:{name:data.name,academic_year:data.academic_year,notes:data.notes,active:data.active,is_default:data.is_default,sections_json:sections}});
   closeModal();notify('Template updated');return loadPage()}
  if(type==='policy-create'||type==='policy-update'){
   const payload={...data,variants_json:(data.variants||'').split('\n').map(x=>x.trim()).filter(Boolean)};delete payload.variants;
   if(type==='policy-create')payload.institution_id=needInstitution();
   await api(type==='policy-create'?'/api/requirements':'/api/requirements/'+id,{method:type==='policy-create'?'POST':'PUT',body:payload});closeModal();notify('Requirement saved');return loadPage()}
  if(type==='catalog-import-start'){
    const myocc=data.provider==='myocc';
    const codes=String(data.subject_code||'').split(/[,;]/).map(x=>x.trim().toUpperCase()).filter(Boolean);
    if(!myocc&&codes.length>1)throw Error('Select one subject for an Acalog scan, or choose MyOCC for multiple subjects.');
    if(myocc&&!isMyOCC(data.seed_url))throw Error('Select a MyOCC /Student/Courses URL for this provider.');
    if(!myocc&&isMyOCC(data.seed_url))throw Error('Select MyOCC in Catalog source to scan Self-Service.');
    const url=myocc?data.seed_url:catalogSubjectUrl(data.seed_url,codes[0]||'');
    const result=await api('/api/catalog-imports',{method:'POST',body:{institution_id:needInstitution(),seed_url:url,subject_codes:myocc?codes.join(','):'',academic_year:data.academic_year,max_pages:Number(data.max_pages)}});
    notify('Catalog scan started');return showCatalogImport(result.id);
  }
  if(type==='catalog-browser-upload'){
    const file=form.querySelector('input[name=file]')?.files?.[0];
    if(!file)throw Error('Select the downloaded catalog JSON file or saved HTML');
    const fd=new FormData();fd.set('institution_id',needInstitution());
    fd.set('academic_year',data.academic_year);fd.set('seed_url',data.seed_url);fd.set('file',file);
    const result=await api('/api/catalog-imports/capture',{method:'POST',body:fd});
    notify(`Captured ${result.courses_found} course records for review.`);
    return showCatalogImport(result.id);
  }
  if(type==='catalog-import-search')return showCatalogImport(id,0,data.q||'');
  if(type==='catalog-record-filter'){S.catalogSubject=(data.subject||'').toUpperCase();S.catalogSearch=data.query||'';return renderCatalog()}
  if(type==='course-delete-all-form'){
    if(!isAdmin())throw Error('Administrator permission required');
    if(data.confirmation!=='DELETE ALL')throw Error('Type DELETE ALL exactly to confirm.');
    const count=Number(form.dataset.count);
    const result=await api('/api/courses/all',{method:'DELETE',body:{institution_id:needInstitution(),expected_count:count,confirmation:data.confirmation}});
    closeModal();S.catalogSubject='';S.catalogSearch='';notify(`${result.deleted} course record(s) permanently deleted`);return loadPage();
  }
  if(type==='course-create'||type==='course-update'){
   let payload={...data};if(type==='course-create')payload.institution_id=Number(form.dataset.institution)||needInstitution();
   if(type==='course-create'&&form.dataset.institution&&(!String(payload.title||'').trim()||!String(payload.description||'').trim()))throw Error('Provide the catalog title and description before adding a discovered course.');
   await api(type==='course-create'?'/api/courses':'/api/courses/'+id,{method:type==='course-create'?'POST':'PUT',body:payload});closeModal();notify('Course reference saved. Rerun affected syllabus checks to compare against the new reference.','success');return loadPage()}
  if(type==='source-approve'){
   await api('/api/sources/'+id+'/approve',{method:'POST',body:{approved_text:data.approved_text}});closeModal();notify('New official reference version approved');return loadPage()}
  if(type==='course-search'){
   const result=await api('/api/sources/discover',{method:'POST',body:{institution_id:needInstitution(),code:data.code}});
   $('discovery-result').innerHTML=`<div class="line"></div><p class="muted tiny">Checked ${result.checked_pages} linked official page(s). Results must be manually verified.</p><div class="stack" style="margin-top:12px">${result.candidates.map(c=>`<div class="panel panel-pad"><div class="tiny wrap"><a href="${attr(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.url)}</a></div><p class="muted tiny" style="margin:11px 0">${esc(c.text.slice(0,350))}</p>${aButton('Link to existing course','course-link',`data-code="${attr(data.code.toUpperCase())}" data-url="${attr(c.url)}"`)}</div>`).join('')||'<p class="muted">No matching official pages found. Add a direct course URL manually.</p>'}</div>`;return}
  if(type==='desktop-lock-form'){
   if(String(data.new_password||'').length<12)throw Error('Password must have at least 12 characters');
   if(data.new_password!==data.confirm_password)throw Error('Passwords do not match');
   await api('/api/desktop/security',{method:'POST',body:{require_password:true,new_password:data.new_password}});
   closeModal();notify('Startup password enabled. It will be required the next time you open Syllabus Auditor.');return loadPage();
  }
  if(type==='user-create'){await api('/api/users',{method:'POST',body:data});closeModal();notify('Account created');return loadPage()}
  if(type==='password-change'){await api('/api/users/password',{method:'POST',body:data});form.reset();notify('Password updated');return}
 }catch(err){notify(err.message,'error')}
 finally{if(btn)btn.disabled=false}
});
document.addEventListener('change',async e=>{
 if(e.target?.id==='missing-course-number-select'){renderMissingCoursePreview();return}
 const t=e.target;
 if(t?.matches?.('input[data-catalog-select]')){
   const view=S.catalogImportView;if(!view)return;
   const id=Number(t.dataset.catalogSelect);if(!Number.isInteger(id)||id<1)return;
   const selected=selectedCatalogIds(view.id);if(t.checked)selected.add(id);else selected.delete(id);
   updateCatalogSelectionCounter();return;
 }
 if(t?.id==='catalog-select-page'){
   const view=S.catalogImportView;if(!view)return;
   const selected=selectedCatalogIds(view.id);
   for(const box of document.querySelectorAll('input[data-catalog-select]:not(:disabled)')){
     box.checked=t.checked;
     if(t.checked)selected.add(Number(box.dataset.catalogSelect));else selected.delete(Number(box.dataset.catalogSelect));
   }
   updateCatalogSelectionCounter();return;
 }

 if(e.target?.id==='theme-preference'){window.SyllabusTheme.setPreference(e.target.value);notify('Appearance preference saved');return}
 if(e.target?.id==='f-provider' && e.target.closest('#catalog-import-start')){
   const cfg=S.institutions.find(i=>i.id===needInstitution())||{};
   const seed=document.querySelector('#catalog-import-start input[name=seed_url]');
   seed.value=e.target.value==='myocc'?MYOCC_URL:acalogFallbackUrl(cfg);
 }
 if(e.target?.id==='institution-switch'){S.inst=Number(e.target.value);S.catalogSubject='';S.catalogSearch='';await loadPage()}
 if(e.target?.id==='catalog-subject-filter'){S.catalogSubject=e.target.value;S.catalogSearch=document.querySelector('#catalog-record-filter input[name=query]')?.value||'';await renderCatalog()}
 if(e.target?.name==='institution_id'&&S.route==='check'){S.inst=Number(e.target.value);await loadPage()}
});
window.addEventListener('hashchange',()=>{if(S.user){closeModal();loadPage()}});
init();
