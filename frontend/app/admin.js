import {api,readAdminToken,clearAdminSession} from "./api.js";
import {escapeHtml} from "./catalogue.js";
import {extractPassageFile,splitPassageBlocks,composePassageBlocks} from "../../src/components/passage-parser/passage-extractors.js";
import {formatPassageText} from "../../src/components/passage-formatting.js";
import {fanOutPassageCandidates} from "../../src/components/passage-studio-workflow.js";
import {savePassageImportDraft,loadPassageImportDraft,clearPassageImportDraft} from "../../src/components/passage-import-draft-store.js";
const esc=escapeHtml,ROOT="/rebuild/admin";
let profiles=[],passages=[],selectedFile=null,extracted=null,passageActionBound=false,importBatchId=null;
const app=()=>document.getElementById("app");

const secureId=()=>crypto.randomUUID?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==="x"?r:(r&3|8)).toString(16);});
async function hashFile(file){const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");}
const draftOwnerId=(()=>{try{const part=String(readAdminToken()||"").split(".")[1];if(!part)return "unknown";const normalized=part.replace(/-/g,"+").replace(/_/g,"/");const payload=JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,"=")));return String(payload.userId??payload.sub??"unknown");}catch{return "unknown";}})();
function renderCandidatePreview(){const root=$("#candidate-preview");if(!root||!extracted?.candidates)return;root.hidden=false;root.innerHTML='<div class="candidate-preview-head"><strong>Extraction preview</strong><span>'+extracted.candidates.length+' candidates · '+(extracted.warnings||[]).length+' parser warnings</span></div>'+extracted.candidates.map((x,i)=>'<article><span class="candidate-number">'+String(i+1).padStart(2,"0")+'</span><div><strong>'+esc(x.title)+'</strong><p>'+esc(x.passageText.slice(0,320))+(x.passageText.length>320?'…':'')+'</p><small>'+((x.passageText.match(/\S+/gu)||[]).length)+' words · '+x.passageText.length+' characters</small></div></article>').join("");}
async function restorePassageDraft(){try{const draft=await loadPassageImportDraft(draftOwnerId);if(!draft?.queue?.candidates?.length)return;importBatchId=draft.batchId||null;extracted={filename:draft.queue.filename,mimeType:draft.queue.mimeType,sourceFormat:draft.queue.sourceFormat,warnings:draft.queue.warnings||[],candidates:draft.queue.candidates};$("#file-label").textContent="Recovered draft: "+(extracted.filename||"source upload");renderCandidatePreview();const chosen=new Set((draft.queue.profileIds||[]).map(String));document.querySelectorAll("#destination-profiles input").forEach(input=>{input.checked=chosen.has(input.value);input.dispatchEvent(new Event("change"));});if(draft.queue.format)$("#studio-format").value=draft.queue.format;if(draft.queue.difficulty)$("#studio-difficulty").value=draft.queue.difficulty;$("#extract-state").hidden=false;$("#extract-state").dataset.kind="success";$("#extract-state").textContent="Recovered an unfinished import. Reusing the saved batch ID prevents duplicate passages when you retry.";}catch(error){console.warn("Passage import draft could not be restored:",error);}}
const message=(text,type="info")=>'<div class="notice" data-kind="'+type+'" role="status">'+esc(text)+'</div>';
function shell(title,body,active){return '<div class="admin-workspace"><aside class="admin-rail"><a class="brand" href="'+ROOT+'"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><div class="admin-label">ADMINISTRATION</div><nav class="admin-nav"><a class="'+(active==='overview'?'active':'')+'" href="'+ROOT+'">▦　Overview</a><a class="'+(active==='passages'?'active':'')+'" href="'+ROOT+'/passages">▤　Passage Studio</a><a class="'+(active==='profiles'?'active':'')+'" href="'+ROOT+'/profiles">◈　Exam profiles</a><a class="'+(active==='students'?'active':'')+'" href="'+ROOT+'/students">♙　Students</a><a class="'+(active==='students'?'active':'')+'" href="'+ROOT+'/student-profiles">◉　Student profiles</a><a class="'+(active==='audit'?'active':'')+'" href="'+ROOT+'/audit">⌁　Audit log</a></nav><div class="admin-rail-bottom"><a href="/rebuild">← Public website</a><button type="button" data-admin-logout>Sign out</button></div></aside><main class="admin-main"><header class="admin-topbar"><div><span class="section-kicker">TYPINGSKILLZONE CONTROL CENTRE</span><h1>'+esc(title)+'</h1></div><span class="admin-session-label">Protected administrator session</span></header><section class="admin-content">'+body+'</section></main></div>';}
function bindLogout(){document.querySelector('[data-admin-logout]')?.addEventListener('click',async()=>{try{await api('/api/auth/logout',{method:'POST',admin:true});}catch{}clearAdminSession();location.assign('/rebuild/admin/login');});}
function empty(title,detail){return '<div class="empty-state"><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div>';}
async function guard(){if(!readAdminToken()){location.assign('/rebuild/admin/login');return false;}try{await api('/api/admin/me',{admin:true});return true;}catch(e){if(e.status===401||e.status===403){clearAdminSession();location.assign('/rebuild/admin/login');return false;}throw e;}}
export async function renderAdmin(route){
 if(!await guard())return;
 if(route==='/admin/passages'){await renderPassageStudio();return;}
 if(route==='/admin/profiles'){await renderProfiles();return;}
 const profileMatch=route.match(/^\/admin\/profiles\/(\d+)$/);if(profileMatch){await renderProfileDetail(Number(profileMatch[1]));return;}
 if(route==='/admin/student-profiles'){await renderStudentProfiles();return;}
 if(route==='/admin/audit'){await renderAudit();return;}
 if(route==='/admin/students'){await renderStudents();return;}
 await renderOverview();
}
async function renderOverview(){
 try{const [e,p,s]=await Promise.all([api('/api/admin/exams',{admin:true}),api('/api/admin/passages?limit=100',{admin:true}),api('/api/admin/students?limit=100',{admin:true})]);profiles=e.exams||[];passages=p.passages||[];
 const body='<div class="admin-welcome"><div><p class="section-kicker">SYSTEM OPERATIONS</p><h2>Manage the practice platform.</h2><p>Review exam configuration, publish passage material and monitor student accounts from one isolated workspace.</p></div><a class="button button-primary" href="'+ROOT+'/passages">Open Passage Studio →</a></div><div class="admin-metrics"><article><span>Configured profiles</span><strong>'+profiles.length+'</strong><small>Approved exam catalogue</small></article><article><span>Passages in library</span><strong>'+passages.length+'</strong><small>Latest 100 records</small></article><article><span>Student accounts</span><strong>'+(s.students||[]).length+'</strong><small>Latest 100 records</small></article></div><div class="admin-panels"><section class="admin-panel"><div class="admin-panel-head"><h2>Examination profiles</h2><a href="'+ROOT+'/profiles">View all →</a></div>'+(profiles.slice(0,8).map(x=>'<div class="admin-list-row"><span><strong>'+esc(x.name)+'</strong><small>'+esc(x.code)+' · '+esc(x.language)+'</small></span><span class="status-pill">'+esc(x.status)+'</span></div>').join('')||empty('No profiles','No approved profiles were returned.'))+'</section><section class="admin-panel"><div class="admin-panel-head"><h2>Recent passage activity</h2><a href="'+ROOT+'/passages">Open Studio →</a></div>'+(passages.slice(0,8).map(x=>'<div class="admin-list-row"><span><strong>'+esc(x.title)+'</strong><small>'+esc(x.exam_name)+' · #'+esc(x.passage_number)+'</small></span><span class="status-pill status-'+esc(x.status)+'">'+esc(x.status)+'</span></div>').join('')||empty('No passages','Passage records will appear here.'))+'</section></div>';
 app().innerHTML=shell('Overview',body,'overview');bindLogout();
 }catch(e){app().innerHTML=shell('Overview',message(e.message,'error'),'overview');bindLogout();}
}
async function renderProfiles(){
 try{const d=await api('/api/admin/exams',{admin:true});profiles=d.exams||[];
 const groups=new Map();for(const p of profiles){const key=family(p.code);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
 const body='<div class="admin-page-intro"><div><p class="section-kicker">CANONICAL CONFIGURATION</p><h2>Approved exam profiles</h2><p>Profiles are sourced from the canonical server registry. This workspace does not create arbitrary or generic exam profiles.</p></div><span class="status-pill">'+profiles.length+' active / configured</span></div>'+[...groups].map(([name,items])=>'<section class="admin-panel"><div class="admin-panel-head"><h2>'+esc(name)+'</h2><span>'+items.length+' profiles</span></div>'+items.map(p=>'<article class="profile-admin-card"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · '+esc(p.language)+' · '+esc(p.duration_minutes)+' min</small><p>'+esc(configSummary(p))+'</p></div><span class="status-pill">'+esc(p.status)+'</span></article>').join('')+'</section>').join('');
 app().innerHTML=shell('Exam profiles',body,'profiles');bindLogout();
 }catch(e){app().innerHTML=shell('Exam profiles',message(e.message,'error'),'profiles');bindLogout();}
}
function family(code){const c=String(code||'').toUpperCase();if(c.startsWith('AIIMS_'))return 'AIIMS CRE';if(c.startsWith('AHC_'))return 'Allahabad High Court';if(c.startsWith('CAPF_'))return 'CAPF HCM';if(c.startsWith('DELHI_POLICE_'))return 'Delhi Police HCM';if(c.startsWith('SSC_'))return 'SSC CHSL / CGL';if(c.startsWith('RRB_'))return 'RRB NTPC';if(c.startsWith('UP_POLICE_'))return 'UP Police';return 'Unclassified';}
function configSummary(p){const c=p.resolved_configuration||{},n=c.native_exam_config||c.aiims_cre_config||c.ahc_typing_config||c.delhi_police_hcm_config||c.up_police_typing_config||{};return [n.durationSeconds||n.duration_seconds||p.duration_minutes+' min',n.minimumNetWpm||n.minimum_net_wpm||n.minimumWpm||p.passing_wpm?String(n.minimumNetWpm||n.minimum_net_wpm||n.minimumWpm||p.passing_wpm)+' WPM':'Speed configured by rule adapter',n.keyboardOptions?.join(', ')||n.keyboard_options?.join(', ')||p.keyboard].filter(Boolean).join(' · ');}

async function renderProfileDetail(id){
 try{
  const data=await api("/api/admin/exams",{admin:true}),exam=(data.exams||[]).find(x=>Number(x.id)===Number(id));
  if(!exam)throw new Error("Approved examination profile not found.");
  const resolved=exam.resolved_configuration||{},cfg=resolved.native_exam_config||resolved.aiims_cre_config||resolved.ahc_typing_config||resolved.delhi_police_hcm_config||resolved.up_police_typing_config||{};
  const raw=typeof exam.profile_configuration==="string"?exam.profile_configuration:JSON.stringify(exam.profile_configuration||{},null,2);
  const duration=cfg.durationSeconds??cfg.duration_seconds??(Number(exam.duration_minutes)||0)*60;
  const speed=cfg.minimumWpm??cfg.minimum_net_wpm??cfg.minimumNetWpm??exam.passing_wpm;
  const source=cfg.sourceStatus||cfg.source_status||"Check canonical registry provenance.";
  const rules=[["Duration",duration?Math.round(Number(duration)/60)+" minutes":"Not configured"],["Minimum speed",speed==null?"Not specified":speed+" WPM"],["Keyboard",cfg.keyboardOptions?.join(", ")||cfg.keyboard_options?.join(", ")||exam.keyboard||"Not configured"],["Input mode",cfg.inputMode||cfg.input_mode||exam.input_mode||"Not configured"],["Scoring strategy",cfg.scoringStrategy||cfg.scoring_strategy||"Canonical adapter"],["Source status",source]];
  const body='<div class="admin-detail-head"><div><p class="section-kicker">'+esc(family(exam.code))+'</p><h2>'+esc(exam.name)+'</h2><p>'+esc(exam.code)+' · '+esc(exam.language)+' · identity is immutable</p></div><span class="status-pill status-'+esc(exam.status)+'">'+esc(exam.status)+'</span></div><div class="admin-rule-grid">'+rules.map(x=>'<article><small>'+esc(x[0])+'</small><strong>'+esc(x[1])+'</strong></article>').join("")+'</div><form id="admin-profile-form" class="admin-config-form"><div><p class="section-kicker">SERVER-VALIDATED CONFIGURATION</p><h3>Profile rule document</h3><p>The Worker validates supported family-specific invariants before saving. Do not enter values that are not supported by the official exam notice.</p></div><label class="admin-field"><span>Profile configuration JSON</span><textarea id="admin-profile-json" rows="18" spellcheck="false">'+esc(raw)+'</textarea></label><label class="admin-field"><span>Availability</span><select id="admin-profile-status"><option value="active" '+(exam.status==="active"?"selected":"")+'>Active</option><option value="inactive" '+(exam.status==="inactive"?"selected":"")+'>Inactive</option></select></label><div id="admin-profile-feedback" class="notice" hidden role="status"></div><div class="admin-form-actions"><a class="button button-outline" href="'+ROOT+'/profiles">Back to profile registry</a><button class="button button-primary" type="submit">Validate and save</button></div></form>';
  app().innerHTML=shell("Profile configuration",body,"profiles");bindLogout();
  $("#admin-profile-form").addEventListener("submit",async event=>{event.preventDefault();const status=$("#admin-profile-feedback"),button=event.currentTarget.querySelector('button[type="submit"]');let profileConfiguration;try{profileConfiguration=JSON.parse($("#admin-profile-json").value||"{}");if(!profileConfiguration||typeof profileConfiguration!=="object"||Array.isArray(profileConfiguration))throw new Error("Configuration must be a JSON object.");}catch(error){status.hidden=false;status.dataset.kind="error";status.textContent=error.message;return;}button.disabled=true;status.hidden=true;try{await api("/api/admin/exams/"+Number(exam.id),{method:"PATCH",admin:true,body:JSON.stringify({profileConfiguration,status:$("#admin-profile-status").value})});status.hidden=false;status.dataset.kind="success";status.textContent="Saved. The Worker accepted the profile-specific validation rules.";}catch(error){status.hidden=false;status.dataset.kind="error";status.textContent=error.message;}finally{button.disabled=false;}});
 }catch(error){app().innerHTML=shell("Profile configuration",message(error.message,"error"),"profiles");bindLogout();}
}
async function renderStudentProfiles(){
 try{const data=await api("/api/admin/exam-profiles",{admin:true}),items=data.profiles||[];
  const rows=items.map(p=>'<article class="admin-student-row"><span><strong>'+esc(p.student_name||"Student")+'</strong><small>'+esc(p.student_email||"")+'</small></span><span><strong>'+esc(p.exam_name||p.exam_code)+'</strong><small>'+esc(p.exam_code)+'</small></span><span>'+esc(p.language||"")+' · '+esc(p.keyboard||"")+'</span><span class="status-pill status-'+esc(p.status)+'">'+esc(p.status)+'</span></article>').join("")||empty("No active student profiles","Student profiles appear after a student starts an approved exam.");
  app().innerHTML=shell("Student profiles",'<div class="admin-page-intro"><div><p class="section-kicker">STUDENT EXAM PROFILES</p><h2>'+items.length+' profile records</h2><p>Student profiles are created by the timed exam workflow, not manually here.</p></div></div><section class="admin-panel"><div class="admin-student-list">'+rows+'</div></section>',"students");bindLogout();
 }catch(error){app().innerHTML=shell("Student profiles",message(error.message,"error"),"students");bindLogout();}
}
async function renderAudit(){
 try{const data=await api("/api/admin/audit-logs?limit=150",{admin:true}),items=data.logs||[];
  const rows=items.map(log=>'<article class="admin-student-row"><span><strong>'+esc(log.action)+'</strong><small>'+esc(log.actor_user_id||"System")+' · '+esc(log.created_at||"")+'</small></span><span>'+esc(log.resource_type||"")+' · '+esc(log.resource_id||"")+'</span><span>'+esc(log.correlation_id||"")+'</span><span>'+esc(log.ip_address||"")+'</span></article>').join("")||empty("No audit entries","Administrative actions will be recorded here.");
  app().innerHTML=shell("Audit log",'<div class="admin-page-intro"><div><p class="section-kicker">SECURITY & TRACEABILITY</p><h2>Administrative activity</h2><p>Recent privileged actions recorded by the Worker.</p></div></div><section class="admin-panel"><div class="admin-student-list">'+rows+'</div></section>',"audit");bindLogout();
 }catch(error){app().innerHTML=shell("Audit log",message(error.message,"error"),"audit");bindLogout();}
}

async function renderStudents(){
 try{const d=await api('/api/admin/students?limit=250',{admin:true}),items=d.students||[];
 const body='<div class="admin-page-intro"><div><p class="section-kicker">ACCOUNT MANAGEMENT</p><h2>Student accounts</h2><p>Review account status, assigned profiles and saved results. Administrator roles are managed separately.</p></div></div><div class="admin-toolbar"><input id="student-search" type="search" placeholder="Search by name or email"><span id="student-count">'+items.length+' accounts</span></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Student</th><th>Status</th><th>Profiles</th><th>Results</th><th>Account action</th></tr></thead><tbody id="student-rows">'+studentRows(items)+'</tbody></table></div>';
 app().innerHTML=shell('Students',body,'students');bindLogout();$('#student-search').addEventListener('input',e=>{const q=e.target.value.toLowerCase();const filtered=items.filter(x=>(x.name+' '+x.email).toLowerCase().includes(q));$('#student-rows').innerHTML=studentRows(filtered);$('#student-count').textContent=filtered.length+' accounts';});
 $('#student-rows').addEventListener('click',async event=>{const b=event.target.closest('[data-status]');if(!b)return;const id=Number(b.dataset.id),status=b.dataset.status;b.disabled=true;try{await api('/api/admin/students/'+id,{method:'PATCH',admin:true,body:JSON.stringify({status})});await renderStudents();}catch(e){alert(e.message);b.disabled=false;}});
 }catch(e){app().innerHTML=shell('Students',message(e.message,'error'),'students');bindLogout();}
}
function studentRows(items){return items.map(x=>'<tr><td><strong>'+esc(x.name)+'</strong><small>'+esc(x.email)+'</small></td><td><span class="status-pill status-'+esc(x.status)+'">'+esc(x.status)+'</span></td><td>'+esc(x.profile_count)+'</td><td>'+esc(x.result_count)+'</td><td>'+(x.status==='active'?'<button class="button button-small button-danger" data-id="'+Number(x.id)+'" data-status="suspended">Suspend</button>':'<button class="button button-small button-outline" data-id="'+Number(x.id)+'" data-status="active">Activate</button>')+'</td></tr>').join('');}
async function renderPassageStudio(){
 try{const [e,p]=await Promise.all([api('/api/admin/exams',{admin:true}),api('/api/admin/passages?limit=250',{admin:true})]);profiles=(e.exams||[]).filter(x=>x.status==='active');passages=p.passages||[];
 const body='<div class="studio-heading"><div><p class="section-kicker">SOURCE → EXTRACT → FORMAT → DISTRIBUTE</p><h2>One upload. Multiple exam profiles.</h2><p>Upload a source document, inspect extracted passages, choose destination profiles of one language, preview the final text and import as drafts. Publishing remains a separate deliberate action.</p></div><div class="studio-guard">Source files remain preserved with each imported passage.</div></div><section class="admin-panel studio-panel"><div class="studio-step"><span>01</span><div><h3>Choose a source file</h3><p>Supported: TXT, DOCX, DOC, PDF, HTML, RTF, Markdown and CSV. Maximum 8 MB per file.</p></div></div><label class="file-drop" for="studio-file"><span class="file-drop-icon">↑</span><strong id="file-label">Choose one source document</strong><small>Original source is retained for review and version history.</small><input id="studio-file" type="file" accept=".txt,.docx,.doc,.pdf,.html,.htm,.rtf,.md,.csv"></label><div id="extract-state" class="notice" hidden></div><div id="candidate-preview" class="candidate-preview" hidden></div></section><section class="admin-panel studio-panel"><div class="studio-step"><span>02</span><div><h3>Select destination exam profiles</h3><p>Only active, approved profiles are listed. English and Hindi profiles must be imported separately.</p></div></div><div class="profile-select-toolbar"><span id="profile-select-count">0 profiles selected</span><button class="button button-quiet button-small" id="clear-profiles" type="button">Clear selection</button></div><div id="destination-profiles" class="destination-grid">'+profiles.map(p=>'<label class="destination-option"><input type="checkbox" value="'+Number(p.id)+'" data-language="'+esc(p.language)+'"><span><strong>'+esc(p.name)+'</strong><small>'+esc(family(p.code))+' · '+esc(p.language)+'</small></span></label>').join('')+'</div><div class="studio-format-row"><label>Passage format<select id="studio-format"><option value="paragraph">Paragraph</option><option value="continuous">Continuous</option><option value="normal">Normal / line-separated</option><option value="tabbed">Tabbed paragraphs</option></select></label><label>Difficulty<select id="studio-difficulty"><option value="standard">Standard</option><option value="easy">Easy</option><option value="hard">Hard</option></select></label></div><div id="studio-feedback" class="notice" hidden></div><button class="button button-primary" id="import-passages" type="button" disabled>Import as drafts →</button></section><section class="admin-panel"><div class="admin-panel-head"><h2>Passage library</h2><span>'+passages.length+' records loaded</span></div><div class="admin-toolbar"><input id="passage-search" type="search" placeholder="Search passage, exam or number"><select id="passage-status"><option value="all">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option><option value="archived">Archived</option></select></div><div id="passage-records" class="passage-record-list">'+passageRows(passages)+'</div></section>';
 app().innerHTML=shell('Passage Studio',body,'passages');bindLogout();bindStudio();await restorePassageDraft();
 }catch(e){app().innerHTML=shell('Passage Studio',message(e.message,'error'),'passages');bindLogout();}
}
function passageRows(items){return items.map(p=>'<article class="passage-admin-row"><div><strong>'+esc(p.title||'Passage '+p.passage_number)+'</strong><small>'+esc(p.exam_name)+' · '+esc(p.language)+' · #'+esc(p.passage_number)+' · '+esc(p.word_count)+' words</small></div><span class="status-pill status-'+esc(p.status)+'">'+esc(p.status)+'</span><div class="passage-actions">'+(p.status==='published'?'<button class="button button-small button-outline" data-unpublish="'+Number(p.id)+'">Unpublish</button>':'<button class="button button-small button-primary" data-publish="'+Number(p.id)+'">Publish</button>')+'<button class="button button-small button-quiet" data-preview="'+Number(p.id)+'">Preview</button></div></article>').join('')||empty('No passages yet','Upload a source document to create draft passages.');}
function bindStudio(){
 const fileInput=$("#studio-file"),feedback=$("#studio-feedback"),extractState=$("#extract-state"),importButton=$("#import-passages");
 const selected=()=>[...document.querySelectorAll("#destination-profiles input:checked")];
 const update=()=>{
  const checks=selected(),langs=new Set(checks.map(x=>x.dataset.language.toLowerCase()));
  $("#profile-select-count").textContent=checks.length+" profiles selected"+(langs.size>1?" · mixed languages":"");
  const chosen=profiles.filter(p=>checks.some(x=>Number(x.value)===Number(p.id)));
  const allowed=chosen.map(p=>{const c=p.resolved_configuration||{},n=c.native_exam_config||c.aiims_cre_config||c.ahc_typing_config||c.delhi_police_hcm_config||c.up_police_typing_config||{};return n.passageFormats||n.passage_formats||null;}).filter(Array.isArray);
  let formats=["continuous","paragraph","normal","tabbed"];
  if(allowed.length){formats=formats.filter(x=>allowed.every(a=>a.includes(x)));if(!formats.length)formats=allowed[0];}
  const select=$("#studio-format"),current=select.value;
  select.innerHTML=formats.map(x=>'<option value="'+esc(x)+'">'+esc(x==="normal"?"Normal / line-separated":x[0].toUpperCase()+x.slice(1))+"</option>").join("");
  select.value=formats.includes(current)?current:formats[0];
  importButton.disabled=!extracted||!checks.length||langs.size>1;
 };
 document.querySelectorAll("#destination-profiles input").forEach(x=>x.addEventListener("change",update));
 $("#clear-profiles").addEventListener("click",()=>{document.querySelectorAll("#destination-profiles input").forEach(x=>x.checked=false);update();});
 fileInput.addEventListener("change",async()=>{
  selectedFile=fileInput.files?.[0]||null;extracted=null;importBatchId=null;
  $("#file-label").textContent=selectedFile?.name||"Choose one source document";
  extractState.hidden=false;extractState.textContent="Extracting document structure…";extractState.dataset.kind="info";
  $("#candidate-preview").hidden=true;update();if(!selectedFile)return;
  try{
   const parsed=await extractPassageFile(selectedFile),segments=splitPassageBlocks(parsed.structuredBlocks),sourceSha256=await hashFile(selectedFile);
   const candidates=segments.map((segment,i)=>{
    const sourceContent=composePassageBlocks(segment.blocks,{includeExcluded:true})||composePassageBlocks(segment.blocks);
    const passageText=composePassageBlocks(segment.blocks);
    return {title:segment.title||"Passage "+String(i+1).padStart(2,"0"),sourceContent,passageText,language:segment.language||"",sourceBlocks:segment.blocks,sha256:sourceSha256,filename:selectedFile.name,mimeType:parsed.mimeType,sourceFormat:parsed.sourceFormat};
   }).filter(x=>x.passageText.trim().length>=40&&x.sourceContent.trim().length>=40);
   if(!candidates.length)throw new Error("No usable passage candidates of at least 40 characters were detected. Review the source document and its passage markers.");
   extracted={filename:selectedFile.name,mimeType:parsed.mimeType,sourceFormat:parsed.sourceFormat,warnings:parsed.warnings||[],candidates};
   extractState.textContent="Extracted "+candidates.length+" passage candidate(s) from "+selectedFile.name+". Review the source split before importing.";
   extractState.dataset.kind="success";renderCandidatePreview();
   if(extracted.warnings.length)extractState.textContent+=" Warnings: "+extracted.warnings.join(" ");
   update();
  }catch(error){extractState.textContent=error.message;extractState.dataset.kind="error";extracted=null;update();}
 });
 importButton.addEventListener("click",async()=>{
  const checks=selected(),ids=checks.map(x=>Number(x.value));
  if(!extracted||!ids.length)return;
  importButton.disabled=true;importButton.textContent="Preparing profile-specific passages…";
  feedback.hidden=false;feedback.dataset.kind="info";feedback.textContent="Validating source candidates and destination rules…";
  try{
   const fanout=fanOutPassageCandidates(extracted.candidates,profiles,ids.map(String),{idFactory:secureId});
   const format=$("#studio-format").value,difficulty=$("#studio-difficulty").value;
   const prepared=fanout.groups.map(group=>({...group,items:group.items.map(item=>({...item,format,formatterConfig:{...item.formatterConfig},examContent:formatPassageText(item.passageText,format,item.formatterConfig)}))}));
   importBatchId=importBatchId||secureId();
   await savePassageImportDraft(importBatchId,{candidates:extracted.candidates,profileIds:ids,filename:extracted.filename,mimeType:extracted.mimeType,sourceFormat:extracted.sourceFormat,warnings:extracted.warnings,format,difficulty},draftOwnerId);
   const chunks=Math.ceil(extracted.candidates.length/10);
   let imported=0,skipped=0,rejectedFiles=[];
   for(let chunk=0;chunk<chunks;chunk++){
    const groups=prepared.map(group=>({
     examId:Number(group.examId),language:group.language,format:group.items[0]?.format||format,
     formatterConfig:group.items[0]?.formatterConfig||{},difficulty,
     files:group.items.slice(chunk*10,(chunk+1)*10).map(item=>({
      clientFileId:item.clientFileId,titleMode:"auto",originalContent:item.sourceContent,content:item.examContent,
      sourceFilename:item.filename||extracted.filename,sourceMimeType:item.mimeType||extracted.mimeType,
      sourceSha256:item.sha256||undefined,sourceFormat:item.sourceFormat||extracted.sourceFormat,
      format:item.format,formatterConfig:item.formatterConfig,difficulty
     }))
    })).filter(group=>group.files.length);
    feedback.textContent="Saving import batch "+(chunk+1)+" of "+chunks+"…";
    const response=await api("/api/admin/passages/import-batch-resumable",{method:"POST",admin:true,body:JSON.stringify({batchId:importBatchId,groups})});
    for(const group of response.groups||[]){imported+=Number(group.imported||0);skipped+=Number(group.skipped||0);rejectedFiles.push(...(group.rejectedFiles||[]));}
   }
   if(!rejectedFiles.length){await clearPassageImportDraft(draftOwnerId);importBatchId=null;}
   else await savePassageImportDraft(importBatchId,{candidates:extracted.candidates,profileIds:ids,filename:extracted.filename,mimeType:extracted.mimeType,sourceFormat:extracted.sourceFormat,warnings:extracted.warnings,format,difficulty},draftOwnerId);
   feedback.dataset.kind=rejectedFiles.length?"warning":"success";
   feedback.textContent="Import completed: "+imported+" new draft passage(s), "+skipped+" already-imported candidate(s), "+rejectedFiles.length+" rejected candidate(s), across "+ids.length+" selected profiles. Drafts are not published automatically."+(rejectedFiles.length?" Review and retry the saved batch; completed candidates will not be duplicated.":"");
   importButton.textContent=rejectedFiles.length?"Retry rejected candidates →":"Import complete";
   if(!rejectedFiles.length)setTimeout(()=>renderPassageStudio(),1200);
   else importButton.disabled=false;
  }catch(error){feedback.dataset.kind="error";feedback.textContent=error.message;importButton.disabled=false;importButton.textContent="Retry import →";}
 });
 $("#passage-search").addEventListener("input",filterPassages);$("#passage-status").addEventListener("change",filterPassages);
 if(!passageActionBound){document.addEventListener("click",passageAction);passageActionBound=true;}
}
function filterPassages(){const q=$('#passage-search').value.toLowerCase(),status=$('#passage-status').value;const items=passages.filter(p=>(status==='all'||p.status===status)&&[p.title,p.exam_name,p.passage_number].join(' ').toLowerCase().includes(q));$('#passage-records').innerHTML=passageRows(items);}
async function passageAction(e){const b=e.target.closest('[data-publish],[data-unpublish],[data-preview]');if(!b)return;const id=Number(b.dataset.publish||b.dataset.unpublish||b.dataset.preview),p=passages.find(x=>Number(x.id)===id);if(b.dataset.preview){const w=window.open('','_blank');if(w){w.opener=null;w.document.write('<pre style="white-space:pre-wrap;font:14px/1.7 monospace;padding:30px">'+esc(p?.content||'')+'</pre>');w.document.close();}return;}b.disabled=true;try{await api('/api/admin/passages/'+id+'/'+(b.dataset.publish?'publish':'unpublish'),{method:'POST',admin:true});await renderPassageStudio();}catch(err){alert(err.message);b.disabled=false;}}
}
