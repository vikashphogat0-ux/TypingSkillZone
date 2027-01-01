import {api,readAdminToken,clearAdminSession} from "./api.js";
import {escapeHtml} from "./catalogue.js";
import {formatPassageText} from "../../src/components/passage-formatting.js";
import {fanOutPassageCandidates,PASSAGE_STUDIO_LIMITS,resolveProfilePassageFormatter} from "../../src/components/passage-studio-workflow.js";
import {savePassageImportDraft,loadPassageImportDraft,clearPassageImportDraft} from "../../src/components/passage-import-draft-store.js";
const esc=escapeHtml,currentPath=typeof location!=="undefined"?location.pathname:"/rebuild",ROOT=(currentPath.startsWith("/rebuild")?"/rebuild":"")+"/admin";
let profiles=[],passages=[],selectedFile=null,extracted=null,passageActionBound=false,profileConfigBound=false,importBatchId=null,preparedImportGroups=null,pendingChunkIndex=0,currentAdmin=null,profileFormatState={},passagesLoaded=false,selectedPassageIds=new Set(),visiblePassageIds=[],bulkActionBusy=false,activePassageTab="all";
const app=()=>document.getElementById("app");
const $=selector=>document.querySelector(selector);

const secureId=()=>crypto.randomUUID?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=crypto.getRandomValues(new Uint8Array(1))[0]&15;return(c==="x"?r:(r&3|8)).toString(16);});
async function hashFile(file){const bytes=await file.arrayBuffer(),digest=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");}
const draftOwnerId=(()=>{try{const part=String(readAdminToken()||"").split(".")[1];if(!part)return "unknown";const normalized=part.replace(/-/g,"+").replace(/_/g,"/");const payload=JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,"=")));return String(payload.userId??payload.sub??"unknown");}catch{return "unknown";}})();
function destinationProfileGroups(){
 const groups=new Map();
 profiles.forEach(profile=>{const name=family(profile.code)||"Other";if(!groups.has(name))groups.set(name,[]);groups.get(name).push(profile);});
 return [...groups.entries()].map(([name,items])=>'<details class="destination-group" data-profile-group><summary><span>'+esc(name)+'</span><small>'+items.length+' profiles</small></summary><div class="destination-group-items">'+items.map(profile=>'<label class="destination-option" data-profile-option data-search="'+esc((profile.name+" "+profile.code+" "+profile.language).toLowerCase())+'"><input type="checkbox" value="'+Number(profile.id)+'" data-language="'+esc(profile.language)+'"><span><strong>'+esc(profile.name)+'</strong><small>'+esc(profile.code)+' · '+esc(profile.language)+'</small></span></label>').join("")+'</div></details>').join("");
}
function profileFormatDefaults(profile){
 const resolved=resolveProfilePassageFormatter(profile),language=String(profile.language||"").toLowerCase();
 const formatterConfig={paragraphSpacing:16,paragraphSeparator:"double",lineSpacing:1.9,tabWidth:8,textAlign:"left",indentation:0,fontSize:16,fontFamily:language==="hindi"?"mangal":"auto",containerWidth:1180,...(resolved.formatterConfig||{})};
 const fallbackFonts=language==="hindi"?["mangal","noto-sans-devanagari","auto"]:["times-new-roman","ibm-plex-mono","arial","courier-new","auto"];
 const fontFamilyOptions=resolved.fontFamilyOptions?.length?resolved.fontFamilyOptions:fallbackFonts;
 if(!fontFamilyOptions.includes(formatterConfig.fontFamily))formatterConfig.fontFamily=fontFamilyOptions[0]||"auto";
 return {format:resolved.format||"continuous",formatterConfig,allowedFormats:resolved.allowedFormats?.length?resolved.allowedFormats:["continuous","paragraph","normal","tabbed"],fontFamilyOptions};
}
function profileFormatStateFor(profile){
 const id=String(profile.id),defaults=profileFormatDefaults(profile),saved=profileFormatState[id]||{};
 const format=defaults.allowedFormats.includes(saved.format)?saved.format:defaults.format;
 const formatterConfig={...defaults.formatterConfig,...(saved.formatterConfig||{})};
 if(!defaults.fontFamilyOptions.includes(formatterConfig.fontFamily))formatterConfig.fontFamily=defaults.fontFamilyOptions[0]||"auto";
 const state={format,formatterConfig};
 profileFormatState[id]=state;
 return state;
}
function lockPreparedImportControls(){
 document.querySelectorAll("#destination-profiles input").forEach(input=>input.disabled=true);
 const clear=$("#clear-profiles"),difficulty=$("#studio-difficulty");
 if(clear)clear.disabled=true;
 if(difficulty)difficulty.disabled=true;
 document.querySelectorAll("#profile-format-cards [data-profile-format]").forEach(control=>control.disabled=true);
}
function renderProfileFormatterCards(selectedProfiles){
 const root=$("#profile-format-cards");
 if(!root)return;
 if(!selectedProfiles.length){
  root.innerHTML='<p class="muted">Select one or more profiles to configure their independent passage formatting.</p>';
  return;
 }
 root.innerHTML=selectedProfiles.map(profile=>{
  const id=String(profile.id),defaults=profileFormatDefaults(profile),state=profileFormatStateFor(profile),cfg=state.formatterConfig;
  const formatOptions=defaults.allowedFormats.map(value=>'<option value="'+esc(value)+'" '+(value===state.format?'selected':'')+'>'+esc(value==="normal"?"Normal / line-separated":value[0].toUpperCase()+value.slice(1))+'</option>').join("");
  const fontOptions=defaults.fontFamilyOptions.map(value=>'<option value="'+esc(value)+'" '+(value===cfg.fontFamily?'selected':'')+'>'+esc(value.replace(/-/g," ").replace(/\b\w/g,ch=>ch.toUpperCase()))+'</option>').join("");
  const select=(key,label,options)=>'<label>'+label+'<select data-profile-format="'+key+'" data-profile-id="'+id+'">'+options+'</select></label>';
  return '<details class="profile-format-card" data-profile-format-id="'+id+'"><summary><span><strong>'+esc(profile.name)+'</strong><small>'+esc(profile.language)+' · independent formatting</small></span><em>'+esc(state.format)+'</em></summary><div class="profile-format-grid">'+
   select("format","Passage format",formatOptions)+
   select("fontFamily","Typeface",fontOptions)+
   select("fontSize","Font size",[[15,"11 pt"],[16,"12 pt"],[18,"13.5 pt"],[20,"15 pt"]].map(([v,l])=>'<option value="'+v+'" '+(Number(cfg.fontSize)===v?'selected':'')+'>'+l+'</option>').join(""))+
   select("lineSpacing","Line spacing",[1.5,1.75,1.9,2].map(v=>'<option value="'+v+'" '+(Number(cfg.lineSpacing)===v?'selected':'')+'>'+v+'</option>').join(""))+
   select("paragraphSpacing","Paragraph spacing",[8,12,16,24].map(v=>'<option value="'+v+'" '+(Number(cfg.paragraphSpacing)===v?'selected':'')+'>'+v+' px</option>').join(""))+
   select("textAlign","Text alignment",["left","justify"].map(v=>'<option value="'+v+'" '+(cfg.textAlign===v?'selected':'')+'>'+v[0].toUpperCase()+v.slice(1)+'</option>').join(""))+
   select("tabWidth","Tab width",[4,8,12].map(v=>'<option value="'+v+'" '+(Number(cfg.tabWidth)===v?'selected':'')+'>'+v+' spaces</option>').join(""))+
   select("paragraphSeparator","Paragraph spacing style",'<option value="single" '+(cfg.paragraphSeparator==="single"?'selected':'')+'>Single line</option><option value="double" '+(cfg.paragraphSeparator!=="single"?'selected':'')+'>Blank line</option>')+
   select("containerWidth","Screen layout width",[900,1000,1180].map(v=>'<option value="'+v+'" '+(Number(cfg.containerWidth)===v?'selected':'')+'>'+v+' px</option>').join(""))+
   '<div class="profile-format-note"><strong>Passage numbering</strong><span>Automatic sequence per exam profile: 01, 02, 03…</span><strong>Print layout</strong><span>A4 portrait · 12 pt default. The source remains unchanged.</span></div></div></details>';
 }).join("");
}
function refreshStudioPreviewOptions(){
 const profileSelect=$("#studio-preview-profile"),candidateSelect=$("#studio-preview-candidate");if(!profileSelect||!candidateSelect)return;
 const selectedProfiles=selectedStudioProfiles(),currentProfile=profileSelect.value,currentCandidate=candidateSelect.value;
 profileSelect.innerHTML=selectedProfiles.map(profile=>'<option value="'+Number(profile.id)+'">'+esc(profile.name)+'</option>').join("")||'<option value="">Select a destination profile</option>';
 if(selectedProfiles.some(profile=>String(profile.id)===currentProfile))profileSelect.value=currentProfile;
 candidateSelect.innerHTML=(extracted?.candidates||[]).map((candidate,index)=>'<option value="'+index+'">'+String(index+1).padStart(2,"0")+' · '+esc(candidate.title||"Passage "+(index+1))+'</option>').join("")||'<option value="">No extracted passages</option>';
 if(extracted?.candidates?.[Number(currentCandidate)])candidateSelect.value=currentCandidate;
 renderStudioPreview();
}
function selectedStudioProfiles(){const ids=[...document.querySelectorAll("#destination-profiles input:checked")].map(input=>String(input.value));return profiles.filter(profile=>ids.includes(String(profile.id)));}
function renderStudioPreview(){
 const root=$("#studio-preview-content");
 if(!root)return;
 const profileId=$("#studio-preview-profile")?.value,candidateIndex=Number($("#studio-preview-candidate")?.value||0),profile=profiles.find(item=>String(item.id)===String(profileId)),candidate=extracted?.candidates?.[candidateIndex];
 if(!profile||!candidate){
  root.innerHTML='<div class="studio-preview-empty">Select a destination profile and an extracted passage to preview the final profile-specific layout.</div>';
  return;
 }
 const state=profileFormatStateFor(profile),cfg=state.formatterConfig,text=formatPassageText(candidate.passageText,state.format,cfg);
 const fontStacks={auto:String(profile.language).toLowerCase()==="hindi"?"Mangal, 'Noto Sans Devanagari', sans-serif":"'IBM Plex Mono', monospace","times-new-roman":"'Times New Roman', Times, serif","ibm-plex-mono":"'IBM Plex Mono', monospace",arial:"Arial, sans-serif","courier-new":"'Courier New', monospace","noto-sans-devanagari":"'Noto Sans Devanagari', Mangal, sans-serif",mangal:"Mangal, 'Noto Sans Devanagari', sans-serif"};
 const font=fontStacks[cfg.fontFamily]||fontStacks.auto,size=Math.min(24,Math.max(10,Number(cfg.fontSize)||16)),line=Math.min(3,Math.max(1,Number(cfg.lineSpacing)||1.9)),width=Math.min(1200,Math.max(480,Number(cfg.containerWidth)||1180)),align=["left","right","center","justify"].includes(cfg.textAlign)?cfg.textAlign:"left",tabs=Math.min(16,Math.max(2,Number(cfg.tabWidth)||8));
 root.innerHTML='<div class="studio-preview-meta"><span>'+esc(profile.name)+'</span><span>'+esc(state.format)+'</span><span>'+size+' px · '+line+' line height</span></div><pre class="studio-preview-text" style="font-family:'+font+';font-size:'+size+'px;line-height:'+line+';max-width:'+width+'px;text-align:'+align+';tab-size:'+tabs+';--passage-paragraph-spacing:'+Number(cfg.paragraphSpacing||16)+'px">'+esc(text)+'</pre>';
}
function renderCandidatePreview(){
 const root=$("#candidate-preview");
 if(!root||!extracted?.candidates)return;
 root.hidden=false;
 root.innerHTML='<div class="candidate-preview-head"><div><strong>Source extraction preview</strong><span>'+extracted.candidates.length+' passage candidates · '+(extracted.warnings||[]).length+' warnings</span></div><span class="status-pill">'+esc(extracted.sourceFormat||"document")+'</span></div><div class="studio-preview-grid"><div class="source-candidate-list">'+extracted.candidates.map((candidate,index)=>'<article class="source-candidate-row"><span class="candidate-number">'+String(index+1).padStart(2,"0")+'</span><div><strong>'+esc(candidate.title)+'</strong><p>'+esc(candidate.passageText.slice(0,220))+(candidate.passageText.length>220?'…':'')+'</p><small>'+((candidate.passageText.match(/\S+/gu)||[]).length)+' words · '+candidate.passageText.length+' characters · '+esc(candidate.detectedFormat||"auto-detected")+'</small></div></article>').join("")+'</div><section class="studio-profile-preview"><div class="studio-preview-controls"><label>Preview destination<select id="studio-preview-profile"></select></label><label>Source passage<select id="studio-preview-candidate"></select></label></div><div id="studio-preview-content" class="studio-preview-content"></div></section></div>';
 const profileSelect=$("#studio-preview-profile"),candidateSelect=$("#studio-preview-candidate");
 profileSelect.addEventListener("change",renderStudioPreview);
 candidateSelect.addEventListener("change",renderStudioPreview);
 refreshStudioPreviewOptions();
}
async function restorePassageDraft(){
 try{
  const draft=await loadPassageImportDraft(draftOwnerId);
  if(!draft?.queue?.candidates?.length)return;
  importBatchId=draft.batchId||null;
  preparedImportGroups=draft.queue.preparedGroups||null;
  pendingChunkIndex=Number(draft.queue.nextChunk||0);
  profileFormatState=draft.queue.profileFormatState||{};
  extracted={filename:draft.queue.filename,mimeType:draft.queue.mimeType,sourceFormat:draft.queue.sourceFormat,warnings:draft.queue.warnings||[],candidates:draft.queue.candidates};
  $("#file-label").textContent="Recovered draft: "+(extracted.filename||"source upload");
  renderCandidatePreview();
  const chosen=new Set((draft.queue.profileIds||[]).map(String));
  document.querySelectorAll("#destination-profiles input").forEach(input=>{
   input.checked=chosen.has(input.value);
   input.dispatchEvent(new Event("change",{bubbles:true}));
  });
  if(draft.queue.difficulty)$("#studio-difficulty").value=draft.queue.difficulty;
  if(preparedImportGroups){
   lockPreparedImportControls();
   const button=$("#import-passages");
   button.disabled=!selectedStudioProfiles().length;
   button.textContent="Resume saved import →";
  }
  $("#extract-state").hidden=false;
  $("#extract-state").dataset.kind="success";
  $("#extract-state").textContent="Recovered an unfinished import. Reusing the saved batch ID prevents duplicate passages when you retry.";
 }catch(error){
  console.warn("Passage import draft could not be restored:",error);
 }
}
function shell(title,body,active){return '<div class="admin-workspace"><aside class="admin-rail"><a class="brand" href="'+ROOT+'"><span class="brand-symbol">TS</span><span class="brand-name">TypingSkill<span>Zone</span></span></a><div class="admin-label">ADMINISTRATION</div><nav class="admin-nav"><a class="'+(active==='overview'?'active':'')+'" href="'+ROOT+'">▦　Overview</a><a class="'+(active==='passages'?'active':'')+'" href="'+ROOT+'/passages">▤　Passage Studio</a><a class="'+(active==='profiles'?'active':'')+'" href="'+ROOT+'/profiles">◈　Exam profiles</a><a class="'+(active==='institutes'?'active':'')+'" href="'+ROOT+'/institutes">▤　Institutes</a><a class="'+(active==='students'?'active':'')+'" href="'+ROOT+'/students">♙　Students</a><a class="'+(active==='student-profiles'?'active':'')+'" href="'+ROOT+'/student-profiles">◉　Student profiles</a><a class="'+(active==='roles'?'active':'')+'" href="'+ROOT+'/roles">♧　Access & roles</a><a class="'+(active==='audit'?'active':'')+'" href="'+ROOT+'/audit">⌁　Audit log</a><a class="'+(active==='diagnostics'?'active':'')+'" href="'+ROOT+'/diagnostics">◌　System diagnostics</a></nav><div class="admin-rail-bottom"><a href="'+(ROOT.endsWith("/admin")?(ROOT.slice(0,-6)||"/"):"/")+'">← Public website</a><button type="button" data-admin-logout>Sign out</button></div></aside><main class="admin-main"><header class="admin-topbar"><div><span class="section-kicker">TYPINGSKILLZONE CONTROL CENTRE</span><h1>'+esc(title)+'</h1></div><span class="admin-session-label">Protected administrator session</span></header><section class="admin-content">'+body+'</section></main></div>';}
function bindLogout(){document.querySelector('[data-admin-logout]')?.addEventListener('click',async()=>{try{await Promise.race([api('/api/auth/logout',{method:'POST',admin:true,keepalive:true}),new Promise(resolve=>window.setTimeout(resolve,1200))]);}catch{}clearAdminSession();location.assign(ROOT+'/login');});}
function empty(title,detail){return '<div class="empty-state"><strong>'+esc(title)+'</strong><p>'+esc(detail)+'</p></div>';}
function message(text,kind='error'){return '<div class="notice" data-kind="'+esc(kind)+'" role="alert">'+esc(text||'Something went wrong. Please try again.')+'</div>';} function openConfirmModal({title,detail,confirmLabel='Confirm',danger=false}){return new Promise(resolve=>{const overlay=document.createElement('div');overlay.className='passage-editor-overlay';overlay.innerHTML='<div class="passage-editor-card" role="dialog" aria-modal="true"><h2>'+esc(title||'Confirm action')+'</h2><p>'+esc(detail||'')+'</p><div class="admin-toolbar"><button class="button button-small button-outline" type="button" data-confirm-cancel>Cancel</button><button class="button button-small'+(danger?' button-danger':'')+'" type="button" data-confirm-ok>'+esc(confirmLabel)+'</button></div></div>';const onKey=e=>{if(e.key==='Escape')close(false);};const close=val=>{document.removeEventListener('keydown',onKey);overlay.remove();resolve(val);};overlay.querySelector('[data-confirm-cancel]').addEventListener('click',()=>close(false));overlay.querySelector('[data-confirm-ok]').addEventListener('click',()=>close(true));overlay.addEventListener('click',e=>{if(e.target===overlay)close(false);});document.addEventListener('keydown',onKey);document.body.appendChild(overlay);});}
function csvCell(value){const raw=String(value??'');const safe=/^[\s\u0000-\u001f]*[=+\-@|]|^[\t\r]/u.test(raw)?"'"+raw:raw;return '"'+safe.replace(/"/g,'""')+'"';}
function downloadCsv(filename,headers,rows){const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);}
async function guard(){if(!readAdminToken()){location.assign(ROOT+'/login');return false;}try{const response=await api('/api/admin/me',{admin:true});currentAdmin=response.user||null;return true;}catch(e){if(e.status===401||e.status===403){clearAdminSession();location.assign(ROOT+'/login');return false;}throw e;}}
export async function renderAdmin(route){
 if(!await guard())return;
 if(route==='/admin/passages'){await renderPassageStudio();return;}
 if(route==='/admin/profiles'){await renderProfiles();return;}
 if(route==='/admin/institutes'){await renderInstitutes();return;}
 const profileMatch=route.match(/^\/admin\/profiles\/(\d+)$/);if(profileMatch){await renderProfileDetail(Number(profileMatch[1]));return;}
 if(route==='/admin/student-profiles'){await renderStudentProfiles();return;}
 if(route==='/admin/audit'){await renderAudit();return;}
 if(route==='/admin/students'){await renderStudents();return;}
 if(route==='/admin/roles'){await renderRoles();return;}
 if(route==='/admin/diagnostics'){await renderDiagnostics();return;}
 await renderOverview();
}
async function renderOverview(){
 try{const [e,p,s]=await Promise.all([api('/api/admin/exams',{admin:true}),api('/api/admin/passages?limit=500',{admin:true}),api('/api/admin/students?limit=100',{admin:true})]);profiles=e.exams||[];passages=p.passages||[];
 const body='<div class="admin-welcome"><div><p class="section-kicker">SYSTEM OPERATIONS</p><h2>Manage the practice platform.</h2><p>Review exam configuration, publish passage material and monitor student accounts from one isolated workspace.</p></div><a class="button button-primary" href="'+ROOT+'/passages">Open Passage Studio →</a></div><div class="admin-metrics"><article><span>Configured profiles</span><strong>'+profiles.length+'</strong><small>Approved exam catalogue</small></article><article><span>Passages in library</span><strong>'+passages.length+'</strong><small>Up to 500 latest records</small></article><article><span>Student accounts</span><strong>'+(s.students||[]).length+'</strong><small>Latest 100 records</small></article></div><div class="admin-panels"><section class="admin-panel"><div class="admin-panel-head"><h2>Examination profiles</h2><a href="'+ROOT+'/profiles">View all →</a></div>'+(profiles.slice(0,8).map(x=>'<div class="admin-list-row"><span><strong>'+esc(x.name)+'</strong><small>'+esc(x.code)+' · '+esc(x.language)+'</small></span><span class="status-pill">'+esc(x.status)+'</span></div>').join('')||empty('No profiles','No approved profiles were returned.'))+'</section><section class="admin-panel"><div class="admin-panel-head"><h2>Recent passage activity</h2><a href="'+ROOT+'/passages">Open Studio →</a></div>'+(passages.slice(0,8).map(x=>'<div class="admin-list-row"><span><strong>'+esc(x.title)+'</strong><small>'+esc(x.exam_name)+' · #'+esc(x.passage_number)+'</small></span><span class="status-pill status-'+esc(x.status)+'">'+esc(x.status)+'</span></div>').join('')||empty('No passages','Passage records will appear here.'))+'</section></div>';
 app().innerHTML=shell('Overview',body,'overview');bindLogout();
 }catch(e){app().innerHTML=shell('Overview',message(e.message,'error'),'overview');bindLogout();}
}
async function renderProfiles(){
 try{const d=await api('/api/admin/exams',{admin:true});profiles=d.exams||[];
 const groups=new Map();for(const p of profiles){const key=family(p.code);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
 const body='<div class="admin-page-intro"><div><p class="section-kicker">CANONICAL CONFIGURATION</p><h2>Approved exam profiles</h2><p>Profiles are sourced from the canonical server registry. Configure operational rules without changing profile identity, official provenance or scoring strategy.</p></div><span class="status-pill">'+profiles.length+' active / configured</span></div>'+[...groups].map(([name,items])=>'<section class="admin-panel"><div class="admin-panel-head"><h2>'+esc(name)+'</h2><span>'+items.length+' profiles</span></div>'+items.map(p=>'<article class="profile-admin-card"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+' · '+esc(p.language)+' · '+esc(p.duration_minutes)+' min</small><p>'+esc(configSummary(p))+'</p></div><div class="profile-card-actions"><span class="status-pill">'+esc(p.status)+'</span><button class="button button-small button-outline" type="button" data-configure-profile="'+Number(p.id)+'">Configure rules</button></div></article>').join('')+'</section>').join('')+'<div id="profile-config-editor" class="profile-config-editor" hidden></div>';
 app().innerHTML=shell('Exam profiles',body,'profiles');bindLogout();if(!profileConfigBound){document.addEventListener('click',profileConfigAction);profileConfigBound=true;}
 }catch(e){app().innerHTML=shell('Exam profiles',message(e.message,'error'),'profiles');bindLogout();}
}
function family(code){const c=String(code||'').toUpperCase();if(c.startsWith('AIIMS_'))return 'AIIMS CRE';if(c.startsWith('AHC_'))return 'Allahabad High Court';if(c.startsWith('CAPF_'))return 'CAPF HCM';if(c.startsWith('DELHI_POLICE_'))return 'Delhi Police HCM';if(c.startsWith('SSC_'))return 'SSC CHSL / CGL';if(c.startsWith('RRB_'))return 'RRB NTPC';if(c.startsWith('UP_POLICE_'))return 'UP Police';return 'Unclassified';}

function configKey(p){const code=String(p.code||'');if(code.startsWith('AIIMS_CRE_'))return 'aiims_cre_config';if(code.startsWith('AHC_'))return 'ahc_typing_config';if(code.startsWith('DELHI_POLICE_HCM_'))return 'delhi_police_hcm_config';if(code.startsWith('UP_POLICE_'))return 'up_police_typing_config';return 'native_exam_config';}
function profileConfigAction(event){const button=event.target.closest('[data-configure-profile]');if(!button)return;const profile=profiles.find(p=>Number(p.id)===Number(button.dataset.configureProfile));if(profile)openProfileEditor(profile);}
function openProfileEditor(profile){
 const key=configKey(profile),rule=profile.resolved_configuration?.[key]||{},fields=[
  ['durationSeconds','Test duration (seconds)','number'],['minimumNetWpm','Minimum net WPM','number'],['minimumWpm','Minimum WPM','number'],['minimumKeystrokes','Minimum keystrokes','number'],['minimumKeystrokesPerHour','Minimum KDPH','number'],['minimumNetKeystrokesPerHour','Minimum net KDPH','number'],['minimumWords','Minimum words','number'],['targetWords','Target passage words','number'],['minimumMarks','Minimum marks','number'],['maximumMarks','Maximum marks','number'],['penaltyStrokesPerMistake','Penalty strokes per mistake','number'],['errorPenaltyWpm','Error penalty WPM','number'],['accuracyThreshold','Minimum accuracy (%)','number'],['keyboardOptions','Keyboard options (comma separated)','array'],['branchRestrictedKeyboardOptions','Branch-restricted keyboards','array'],['branchPermittedKeyboardOptions','Branch-permitted keyboards','array'],['passageFormats','Allowed passage formats','array'],['inputMode','Input mode','mode'],['backspaceAllowed','Backspace allowed','boolean'],['retypeAllowed','Retyping allowed','boolean'],['deleteAllowed','Delete allowed','boolean'],['arrowKeysAllowed','Arrow keys allowed','boolean'],['pasteDisabled','Disable paste','boolean'],['wordHighlightingEnabled','Word highlighting','boolean'],['errorHighlightingEnabled','Live error highlighting','boolean'],['autoScrollEnabled','Automatic scrolling','boolean'],['allowEarlySubmission','Allow early submission','boolean'],['keyboardLockedAtStart','Lock keyboard at test start','boolean'],['languageChoiceLocked','Lock language choice','boolean'],['enterAllowed','Enter key allowed','boolean'],['tabAllowed','Tab key allowed','boolean'],['escapeAllowed','Escape key allowed','boolean'],['ctrlAllowed','Control shortcuts allowed','boolean']
 ];
 let available=fields.filter(([k])=>Object.prototype.hasOwnProperty.call(rule,k));if(String(profile.code).startsWith('UP_POLICE_'))available=available.filter(([k])=>['durationSeconds','minimumWpm','accuracyThreshold','keyboardOptions','backspaceAllowed'].includes(k));
 const control=([k,label,type])=>{const v=rule[k];if(type==='boolean')return '<label class="config-field config-check"><input type="checkbox" data-rule-field="'+k+'" '+(v===true?'checked':'')+'><span>'+esc(label)+'</span></label>';const value=type==='array'?(Array.isArray(v)?v.join(', '):''):v==null?'':String(v);if(type==='mode')return '<label class="config-field"><span>'+esc(label)+'</span><select data-rule-field="'+k+'"><option value="screen-to-screen" '+(v==='screen-to-screen'?'selected':'')+'>Screen-to-screen</option><option value="paper-to-screen" '+(v==='paper-to-screen'?'selected':'')+'>Paper-to-screen</option></select></label>';return '<label class="config-field"><span>'+esc(label)+'</span><input data-rule-field="'+k+'" type="'+(type==='number'?'number':'text')+'" value="'+esc(value)+'" '+(type==='number'?'step="any"':'')+'></label>';};
 const editor=document.getElementById('profile-config-editor'),current=profile.profile_configuration;let root={};try{root=typeof current==='string'?JSON.parse(current||'{}'):(current||{});}catch{root={};}
 editor.hidden=false;editor.innerHTML='<div class="profile-editor-head"><div><p class="section-kicker">RULE CONFIGURATION</p><h2>'+esc(profile.name)+'</h2><p>'+esc(profile.code)+' · '+esc(profile.language)+' · source and profile identity remain locked</p></div><button class="button button-quiet button-small" type="button" id="close-profile-editor">Close</button></div><div class="profile-editor-warning">Only operational fields supported by this profile are shown. The API validates protected AIIMS CRE, AHC and Delhi Police rules before saving. Changes apply to new attempts; existing attempts keep their saved rule snapshots.</div><form id="profile-rule-form"><div class="profile-config-grid">'+available.map(control).join('')+'</div><div class="profile-editor-actions"><span id="profile-rule-feedback" class="muted"></span><button class="button button-primary" type="submit">Validate and save configuration</button></div></form>';
 editor.scrollIntoView({behavior:'smooth',block:'start'});
 document.getElementById('close-profile-editor').addEventListener('click',()=>{editor.hidden=true;});
 document.getElementById('profile-rule-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type=submit]'),feedback=document.getElementById('profile-rule-feedback');button.disabled=true;feedback.textContent='Validating configuration…';const next={...rule};for(const input of form.querySelectorAll('[data-rule-field]')){const k=input.dataset.ruleField,field=fields.find(x=>x[0]===k);if(field[2]==='boolean')next[k]=input.checked;else if(field[2]==='array')next[k]=input.value.split(',').map(x=>x.trim()).filter(Boolean);else if(field[2]==='number')next[k]=input.value.trim()===''?null:Number(input.value);else next[k]=input.value;}
  const updated={...root,[key]:next};try{await api('/api/admin/exams/'+Number(profile.id),{method:'PATCH',admin:true,body:JSON.stringify({profileConfiguration:updated})});feedback.textContent='Configuration saved and validated. Refreshing profile registry…';await renderProfiles();}catch(error){feedback.textContent=error.message;button.disabled=false;}
 });
}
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
  app().innerHTML=shell("Student profiles",'<div class="admin-page-intro"><div><p class="section-kicker">STUDENT EXAM PROFILES</p><h2>'+items.length+' profile records</h2><p>Student profiles are created by the timed exam workflow, not manually here.</p></div></div><section class="admin-panel"><div class="admin-student-list">'+rows+'</div></section>',"student-profiles");bindLogout();
 }catch(error){app().innerHTML=shell("Student profiles",message(error.message,"error"),"student-profiles");bindLogout();}
}

async function renderInstitutes(){
 try{
  const data=await api('/api/institutes',{admin:true});
  let records=data.institutes||[];
  const body='<div class="admin-page-intro"><div><p class="section-kicker">INSTITUTE MANAGEMENT</p><h2>Institute records</h2><p>Manage institute contacts and status in the existing D1 registry. Plan labels are administrative metadata; billing and seat usage are not enabled.</p></div></div>'+
   '<div class="admin-metrics"><article><span>Total institutes</span><strong id="institute-total">'+records.length+'</strong></article><article><span>Active</span><strong id="institute-active">'+records.filter(x=>x.status==="active").length+'</strong></article><article><span>Pending</span><strong id="institute-pending">'+records.filter(x=>x.status==="pending").length+'</strong></article><article><span>Inactive / suspended</span><strong id="institute-disabled">'+records.filter(x=>["inactive","suspended"].includes(x.status)).length+'</strong></article></div>'+
   '<details class="admin-panel"><summary class="admin-panel-head"><strong>Register an institute</strong><span class="status-pill">Create D1 record</span></summary><form id="institute-create-form" class="profile-config-grid" style="padding:18px">'+
   '<label>Institute name<input name="name" required maxlength="160"></label><label>Unique code<input name="code" required maxlength="64" pattern="[A-Za-z0-9_-]+"></label>'+
   '<label>Admin contact name<input name="adminName" required maxlength="120"></label><label>Admin email<input name="adminEmail" type="email" required></label>'+
   '<label>Admin phone<input name="adminPhone" maxlength="30"></label><label>Institute email<input name="email" type="email"></label>'+
   '<label>Institute phone<input name="phone" maxlength="30"></label><label>Plan label<select name="plan"><option value="basic">Basic</option><option value="trial">Trial</option><option value="institute">Institute</option></select></label>'+
   '<label>Address<input name="address" maxlength="500"></label><label>City<input name="city" maxlength="100"></label><label>State<input name="state" maxlength="100"></label><label>PIN code<input name="pincode" maxlength="20"></label>'+
   '<div class="form-actions"><button class="button button-primary" type="submit" id="institute-create-submit">Create institute</button></div><p id="institute-feedback" class="notice" hidden role="status" aria-live="polite"></p></form></details>'+
   '<div class="admin-toolbar"><input id="institute-search" type="search" placeholder="Search name, code or admin email" aria-label="Search institutes"><span id="institute-count">'+records.length+' institutes</span><button class="button button-outline" id="institute-refresh" type="button">Refresh</button></div>'+
   '<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Institute</th><th>Admin contact</th><th>Institute contact</th><th>Plan</th><th>Status</th><th>Registered</th><th>Update status</th></tr></thead><tbody id="institute-rows"></tbody></table></div>';
  app().innerHTML=shell('Institutes',body,'institutes');bindLogout();
  const search=$('#institute-search'),tbody=$('#institute-rows'),count=$('#institute-count'),feedback=$('#institute-feedback');
  const setFeedback=(text,kind='success')=>{feedback.hidden=false;feedback.dataset.kind=kind;feedback.textContent=text;};
  const formatDate=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'—':date.toLocaleDateString('en-IN');};
  const render=()=>{
   const query=search.value.trim().toLowerCase();
   const visible=records.filter(item=>[item.name,item.code,item.admin_name,item.admin_email,item.email].some(value=>String(value||'').toLowerCase().includes(query)));
   count.textContent=visible.length+' of '+records.length+' institutes';
   $('#institute-total').textContent=records.length;
   $('#institute-active').textContent=records.filter(item=>item.status==='active').length;
   $('#institute-pending').textContent=records.filter(item=>item.status==='pending').length;
   $('#institute-disabled').textContent=records.filter(item=>['inactive','suspended'].includes(item.status)).length;
   tbody.innerHTML=visible.map(item=>'<tr><td><strong>'+esc(item.name)+'</strong><small>'+esc(item.code)+'</small></td><td><strong>'+esc(item.admin_name)+'</strong><small>'+esc(item.admin_email)+'</small></td><td>'+esc([item.email,item.phone].filter(Boolean).join(' · ')||'—')+'</td><td>'+esc(item.plan||'basic')+'</td><td><span class="status-pill">'+esc(item.status||'pending')+'</span></td><td>'+esc(formatDate(item.registered_at))+'</td><td><select aria-label="Update status for '+esc(item.name)+'" data-institute-status="'+Number(item.id)+'">'+['active','pending','suspended','inactive'].map(status=>'<option value="'+status+'"'+(status===(item.status||'pending')?' selected':'')+'>'+status[0].toUpperCase()+status.slice(1)+'</option>').join('')+'</select></td></tr>').join('')||'<tr><td colspan="7">'+empty('No institutes found','No institute records match this search.')+'</td></tr>';
  };
  search.addEventListener('input',render);
  $('#institute-refresh').addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;try{const refreshed=await api('/api/institutes',{admin:true});records=refreshed.institutes||[];render();setFeedback('Institute records refreshed.');}catch(error){setFeedback(error.message,'error');}finally{button.disabled=false;}});
  tbody.addEventListener('change',async event=>{
   const select=event.target.closest('[data-institute-status]');if(!select)return;
   const record=records.find(item=>String(item.id)===select.dataset.instituteStatus);if(!record)return;
   const previous=record.status;select.disabled=true;
   try{await api('/api/institutes/'+Number(record.id),{method:'PATCH',body:JSON.stringify({status:select.value}),admin:true});record.status=select.value;render();setFeedback('Institute status updated.');}
   catch(error){select.value=previous;select.disabled=false;setFeedback(error.message,'error');}
  });
  $('#institute-create-form').addEventListener('submit',async event=>{
   event.preventDefault();const form=event.currentTarget,button=$('#institute-create-submit');button.disabled=true;
   const payload=Object.fromEntries(new FormData(form).entries());
   for(const key of Object.keys(payload)){payload[key]=String(payload[key]).trim();if(!payload[key])delete payload[key];}
   try{await api('/api/institutes',{method:'POST',body:JSON.stringify(payload),admin:true});form.reset();const refreshed=await api('/api/institutes',{admin:true});records=refreshed.institutes||[];render();setFeedback('Institute record created.');}
   catch(error){setFeedback(error.message,'error');}
   finally{button.disabled=false;}
  });
  render();
 }catch(error){app().innerHTML=shell('Institutes',message(error.message,'error'),'institutes');bindLogout();}
}

async function renderAudit(){
 try{const data=await api("/api/admin/audit-logs?limit=150",{admin:true}),items=data.logs||[];
  const renderRows=list=>list.map(log=>'<article class="admin-student-row"><span><strong>'+esc(log.action)+'</strong><small>'+esc(log.actor_user_id||"System")+' · '+esc(log.created_at||"")+'</small></span><span>'+esc(log.resource_type||"")+' · '+esc(log.resource_id||"")+'</span><span>'+esc(log.correlation_id||"")+'</span><span>'+esc(log.ip_address||"")+'</span></article>').join("")||empty("No audit entries","Administrative actions will be recorded here.");
  const actions=[...new Set(items.map(log=>log.action).filter(Boolean))].sort();let currentLogs=items;app().innerHTML=shell("Audit log",'<div class="admin-page-intro"><div><p class="section-kicker">SECURITY & TRACEABILITY</p><h2>Administrative activity</h2><p>Recent privileged actions recorded by the Worker.</p></div></div><section class="admin-panel"><div class="admin-toolbar"><input id="audit-search" type="search" placeholder="Search audit logs"><select id="audit-action-filter"><option value="">All actions</option>'+actions.map(a=>'<option value="'+esc(a)+'">'+esc(a)+'</option>').join("")+'</select><span id="audit-count">'+items.length+' entries</span><button class="button button-small button-outline" type="button" id="refresh-audit">Refresh</button><button class="button button-small button-outline" type="button" id="export-audit-csv">Export CSV</button></div><div class="admin-student-list" id="audit-list">'+renderRows(items)+'</div></section>',"audit");bindLogout();const applyAuditFilters=()=>{const q=($("#audit-search")?.value||"").toLowerCase(),action=$("#audit-action-filter")?.value||"";currentLogs=items.filter(log=>(!action||log.action===action)&&(!q||[log.action,log.actor_user_id,log.resource_type,log.resource_id,log.correlation_id,log.ip_address].some(v=>String(v||"").toLowerCase().includes(q))));$("#audit-list").innerHTML=renderRows(currentLogs);$("#audit-count").textContent=currentLogs.length+" entries";};$("#audit-search").addEventListener("input",applyAuditFilters);$("#audit-action-filter").addEventListener("change",applyAuditFilters);$("#refresh-audit").addEventListener("click",async e=>{e.currentTarget.disabled=true;await renderAudit();});$("#export-audit-csv").addEventListener("click",()=>downloadCsv('audit-logs.csv',['Action','Actor','Resource Type','Resource ID','Correlation ID','IP Address','Created At'],currentLogs.map(log=>[log.action||'',log.actor_user_id||'System',log.resource_type||'',log.resource_id||'',log.correlation_id||'',log.ip_address||'',log.created_at||''])));
    }catch(error){app().innerHTML=shell("Audit log",message(error.message,"error"),"audit");bindLogout();}
}

async function renderStudents(){
 try{const [d,r]=await Promise.all([api('/api/admin/students?limit=250',{admin:true}),currentAdmin?.role==='SUPER_ADMIN'?api('/api/admin/roles',{admin:true}):Promise.resolve({roles:[]})]);const items=d.students||[],roles=r.roles||[],canManageRoles=currentAdmin?.role==='SUPER_ADMIN';
 const uniqueRoles=[...new Set(items.map(x=>x.role).filter(Boolean))].sort();let currentStudents=items;const body='<div class="admin-page-intro"><div><p class="section-kicker">ACCOUNT MANAGEMENT</p><h2>Student and staff accounts</h2><p>Review account status, assigned profiles and results. Role changes revoke the target user’s active sessions and require a fresh sign-in.</p></div></div><div class="admin-toolbar"><input id="student-search" type="search" placeholder="Search by name or email"><select id="student-role-filter"><option value="">All roles</option>'+uniqueRoles.map(role=>'<option value="'+esc(role)+'">'+esc(role)+'</option>').join('')+'</select><select id="student-status-filter"><option value="">All statuses</option><option value="active">active</option><option value="suspended">suspended</option></select><span id="student-count">'+items.length+' accounts</span><button class="button button-small button-outline" type="button" id="refresh-students">Refresh</button><button class="button button-small button-outline" type="button" id="export-students-csv">Export CSV</button></div><div id="student-feedback" class="notice" hidden></div><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Account</th><th>Role</th><th>Status</th><th>Profiles</th><th>Results</th><th>Actions</th></tr></thead><tbody id="student-rows">'+studentRows(items,roles,canManageRoles,currentAdmin?.id)+'</tbody></table></div>';
      app().innerHTML=shell('Students',body,'students');bindLogout();const tbody=$('#student-rows'),feedback=$('#student-feedback');const showFeedback=(msg,kind='error')=>{feedback.hidden=false;feedback.dataset.kind=kind;feedback.textContent=msg;};const applyStudentFilters=()=>{const q=($('#student-search')?.value||'').toLowerCase(),roleFilter=$('#student-role-filter')?.value||'',statusFilter=$('#student-status-filter')?.value||'';currentStudents=items.filter(x=>(!roleFilter||x.role===roleFilter)&&(!statusFilter||x.status===statusFilter)&&(!q||(x.name+' '+x.email+' '+x.role).toLowerCase().includes(q)));tbody.innerHTML=studentRows(currentStudents,roles,canManageRoles,currentAdmin?.id);$('#student-count').textContent=currentStudents.length+' accounts';};$('#student-search').addEventListener('input',applyStudentFilters);$('#student-role-filter').addEventListener('change',applyStudentFilters);$('#student-status-filter').addEventListener('change',applyStudentFilters);$('#refresh-students').addEventListener('click',async e=>{e.currentTarget.disabled=true;await renderStudents();});$('#export-students-csv').addEventListener('click',()=>downloadCsv('students.csv',['Name','Email','Role','Status','Profiles','Results'],currentStudents.map(x=>[x.name||'',x.email||'',x.role||'',x.status||'',x.profile_count??0,x.result_count??0])));
     tbody.addEventListener('click',async event=>{const b=event.target.closest('[data-status]');if(!b)return;const id=Number(b.dataset.id),status=b.dataset.status;b.disabled=true;try{await api('/api/admin/students/'+id,{method:'PATCH',admin:true,body:JSON.stringify({status})});await renderStudents();}catch(e){showFeedback(e.message||'Failed to update account status.','error');b.disabled=false;}});
 tbody.addEventListener('change',async event=>{const select=event.target.closest('[data-role-user]');if(!select)return;const id=Number(select.dataset.roleUser),role=select.value;if(!(await openConfirmModal({title:'Change account role?',detail:'Change this account role to '+role+'? All active sessions for this account will be revoked.',confirmLabel:'Change role',danger:true}))){select.value=select.dataset.currentRole;return;}select.disabled=true;try{await api('/api/admin/users/'+id+'/role',{method:'PATCH',admin:true,body:JSON.stringify({role})});await renderStudents();}catch(e){showFeedback(e.message||'Failed to update account role.','error');select.value=select.dataset.currentRole;select.disabled=false;}});
 }catch(e){app().innerHTML=shell('Students',message(e.message,'error'),'students');bindLogout();}
}
function studentRows(items,roles=[],canManageRoles=false,currentAdminId=null){return items.map(x=>{const isStudent=x.role==='USER',canChangeRole=canManageRoles&&Number(x.id)!==Number(currentAdminId);const roleCell=canChangeRole?'<select class="role-select" data-role-user="'+Number(x.id)+'" data-current-role="'+esc(x.role)+'">'+roles.map(role=>'<option value="'+esc(role.code)+'" '+(role.code===x.role?'selected':'')+'>'+esc(role.name||role.code)+'</option>').join('')+'</select>':'<span class="status-pill">'+esc(x.role)+'</span>';const statusCell='<span class="status-pill status-'+esc(x.status)+'">'+esc(x.status)+'</span>';const statusAction=isStudent?(x.status==='active'?'<button class="button button-small button-danger" data-id="'+Number(x.id)+'" data-status="suspended">Suspend</button>':'<button class="button button-small button-outline" data-id="'+Number(x.id)+'" data-status="active">Activate</button>'):'<span class="muted">Managed by role</span>';return '<tr><td><strong>'+esc(x.name)+'</strong><small>'+esc(x.email)+'</small></td><td>'+roleCell+'</td><td>'+statusCell+'</td><td>'+esc(x.profile_count)+'</td><td>'+esc(x.result_count)+'</td><td>'+statusAction+'</td></tr>';}).join('');}
async function renderRoles(){
 try{const d=await api('/api/admin/roles',{admin:true}),roles=d.roles||[];const body='<div class="admin-page-intro"><div><p class="section-kicker">AUTHORIZATION MODEL</p><h2>Access and roles</h2><p>Review system roles and their permission grants. Account role assignment is available to Super Admins from the Students workspace.</p></div><span class="status-pill">'+roles.length+' configured roles</span></div><div class="role-grid">'+roles.map(role=>'<article class="admin-panel role-card"><div class="role-card-head"><div><h2>'+esc(role.name)+'</h2><small>'+esc(role.code)+'</small></div><span class="status-pill">'+Number(role.user_count||0)+' users</span></div><p>'+esc(role.description||'No role description provided.')+'</p><div class="permission-list">'+(role.permissions||[]).map(permission=>'<span class="permission-chip" title="'+esc(permission.description)+'">'+esc(permission.code)+'</span>').join('')+'</div>'+(role.is_system?'<small class="muted">System role · permission grants are managed by the platform.</small>':'')+'</article>').join('')+'</div>';
 app().innerHTML=shell('Access and roles',body,'roles');bindLogout();
 }catch(e){app().innerHTML=shell('Access and roles',message(e.message,'error'),'roles');bindLogout();}
}
async function renderDiagnostics(){
 try{const d=await api('/api/admin/diagnostics',{admin:true}),checks=d.checks||[],summary=d.summary||{};const body='<div class="admin-page-intro"><div><p class="section-kicker">PLATFORM HEALTH</p><h2>System diagnostics</h2><p>Read-only checks of the D1 connection, required schema tables and published passage availability.</p></div><div class="admin-toolbar"><span class="status-pill status-'+esc(d.status||'unknown')+'">'+esc(d.status||'unknown')+'</span><button class="button button-small button-outline" type="button" id="refresh-diagnostics">Re-run diagnostics</button></div></div><div class="admin-metrics"><article><span>Checks passed</span><strong>'+Number(summary.passed||0)+'</strong><small>Healthy components</small></article><article><span>Warnings</span><strong>'+Number(summary.warnings||0)+'</strong><small>Attention required</small></article><article><span>Failures</span><strong>'+Number(summary.failed||0)+'</strong><small>Needs investigation</small></article></div><section class="admin-panel"><div class="admin-panel-head"><h2>Diagnostic checks</h2><span>Checked '+esc(d.checkedAt||'')+'</span></div>'+checks.map(check=>'<div class="diagnostic-row"><span class="diagnostic-state state-'+esc(check.status)+'">'+esc(check.status)+'</span><div><strong>'+esc(check.name)+'</strong><small>'+esc(check.detail)+'</small></div></div>').join('')+'</section><p class="muted">Diagnostics do not modify application data or database schema.</p>';
 app().innerHTML=shell('System diagnostics',body,'diagnostics');bindLogout();const refreshBtn=$('#refresh-diagnostics');if(refreshBtn)refreshBtn.addEventListener('click',async()=>{refreshBtn.disabled=true;refreshBtn.textContent='Checking…';await renderDiagnostics();});
 }catch(e){app().innerHTML=shell('System diagnostics',message(e.message,'error'),'diagnostics');bindLogout();}
}
async function renderPassageStudio(){
 try{
  const e=await api('/api/admin/exams',{admin:true});
  profiles=(e.exams||[]).filter(x=>x.status==='active'&&x.code);
  passages=[];passagesLoaded=false;selectedPassageIds.clear();visiblePassageIds=[];bulkActionBusy=false;
  const body='<div class="studio-heading"><div><p class="section-kicker">SOURCE → EXTRACT → FORMAT → DISTRIBUTE</p><h2>One source. Multiple exam profiles.</h2><p>Upload one document or one ZIP archive, review the detected passage boundaries, choose matching-language destinations and preview each profile’s own typography and layout. Every import is saved as a draft; publishing is always separate.</p></div><div class="studio-guard"><strong>Original source preserved</strong><span>Each profile receives its own numbering and formatter snapshot.</span></div></div>'+
   '<div class="studio-flow"><span class="is-current">01 · Source</span><span>02 · Destinations</span><span>03 · Preview</span><span>04 · Draft import</span></div>'+
   '<section class="admin-panel studio-panel"><div class="studio-step"><span>01</span><div><h3>Choose one source file</h3><p>One upload can be distributed to multiple selected profiles. No manifest or per-file destination mapping.</p></div></div><label class="file-drop" for="studio-file"><span class="file-drop-icon">↑</span><strong id="file-label">Choose one source document or ZIP</strong><small>Documents: 8 MB max each · ZIP: 50 MB max · expanded archive: 200 MB max</small><input id="studio-file" type="file" accept=".txt,.docx,.doc,.pdf,.html,.htm,.rtf,.md,.csv,.zip"></label><div class="studio-supported">TXT · DOCX · DOC · PDF · HTML · RTF · Markdown · CSV · ZIP</div><div id="extract-state" class="notice" hidden></div><div id="candidate-preview" class="candidate-preview" hidden></div></section>'+
   '<section class="admin-panel studio-panel"><div class="studio-step"><span>02</span><div><h3>Select destination exam profiles</h3><p>Search by exam or code, then expand a category. A single upload can target up to '+PASSAGE_STUDIO_LIMITS.profiles+' profiles in one language.</p></div></div><div class="profile-select-toolbar"><input id="profile-search" type="search" placeholder="Search exam, profile code or language"><span id="profile-select-count">0 profiles selected</span><button class="button button-quiet button-small" id="clear-profiles" type="button">Clear selection</button></div><div id="destination-profiles" class="destination-groups">'+destinationProfileGroups()+'</div>'+
   '<details class="studio-advanced" id="studio-advanced"><summary><span><strong>Advanced formatting and extraction rules</strong><small>Independent profile typography, paragraph layout, tabs and output width</small></span><span class="advanced-summary-label">Collapsed by default</span></summary><div class="studio-advanced-content"><div class="advanced-rule-note"><strong>Auto-detection</strong><span>Paragraph boundaries, tab-separated blocks and continuous text are detected from the source. Choose a profile-specific output format below when the exam requires a different layout.</span></div><div id="profile-format-cards" class="profile-format-cards"><p class="muted">Select destination profiles to configure their formatting.</p></div><div class="studio-global-controls"><label>Draft difficulty<select id="studio-difficulty"><option value="standard">Standard</option><option value="easy">Easy</option><option value="hard">Hard</option></select></label><div><strong>Passage numbering</strong><span>Automatic sequence per destination profile: 01, 02, 03…</span></div><div><strong>Print output</strong><span>A4 portrait · 12 pt default; profile typography is retained for the timed test.</span></div></div></div></details>'+
   '<div id="studio-feedback" class="notice" hidden></div><div id="studio-import-summary" class="studio-import-summary">Select a source and destination profiles to calculate the profile-specific draft count.</div><button class="button button-primary" id="import-passages" type="button" disabled>Import as drafts →</button></section>'+
   renderDailyGenPanel()+'<details class="admin-panel studio-library" id="passage-library"><summary><span><strong>Passage library</strong><small id="passage-library-count">Collapsed · load existing records when opened</small></span><span class="library-toggle-label">Open library</span></summary><div class="library-body"><div id="passage-quick-tabs" class="passage-quick-tabs" role="group" aria-label="Passage quick filters"><button type="button" class="passage-tab is-active" data-passage-tab="all" aria-pressed="true">All <span class="passage-tab-count">0</span></button><button type="button" class="passage-tab" data-passage-tab="today" aria-pressed="false">Today&#39;s Daily Set <span class="passage-tab-count">0</span></button><button type="button" class="passage-tab" data-passage-tab="scheduled" aria-pressed="false">Scheduled <span class="passage-tab-count">0</span></button><button type="button" class="passage-tab" data-passage-tab="published" aria-pressed="false">Published <span class="passage-tab-count">0</span></button><button type="button" class="passage-tab" data-passage-tab="draft" aria-pressed="false">Draft <span class="passage-tab-count">0</span></button><button type="button" class="passage-tab" data-passage-tab="hard" aria-pressed="false">Hard / Special <span class="passage-tab-count">0</span></button></div><div class="admin-toolbar"><label class="passage-select-all-wrap"><input id="passage-select-all" type="checkbox" aria-label="Select all visible passages"><span>Select all</span></label><input id="passage-search" type="search" placeholder="Search passage, exam or number"><select id="passage-status"><option value="all">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="scheduled">Scheduled</option><option value="archived">Archived</option></select><select id="passage-exam-filter" aria-label="Filter by exam profile"><option value="all">All exam profiles</option></select><select id="passage-month-filter" aria-label="Filter by month"><option value="all">All months</option></select><span id="passage-next-number" class="passage-next-badge" aria-live="polite">Next #: 1</span></div><div id="passage-bulk-bar" class="passage-bulk-bar" hidden><div class="passage-bulk-meta"><strong id="passage-bulk-count">0 selected</strong><span id="passage-bulk-hint" class="muted"></span></div><div class="passage-bulk-actions"><button class="button button-small button-primary" type="button" data-bulk-status="published">Publish selected</button><button class="button button-small button-outline" type="button" data-bulk-status="draft">Move to draft</button><button class="button button-small button-outline" type="button" data-bulk-status="archived">Archive selected</button><button class="button button-small button-danger" type="button" data-bulk-delete>Delete selected</button><button class="button button-small button-quiet" type="button" data-bulk-clear>Clear</button></div></div><div id="passage-bulk-feedback" class="notice" hidden></div><div id="passage-records" class="passage-record-list"><div class="muted">Open this section to load the passage library.</div></div></div></details>';
  app().innerHTML=shell('Passage Studio',body,'passages');bindLogout();bindStudio();bindDailyGenPanel();try{await restorePassageDraft();}catch(error){const feedback=$("#studio-feedback");if(feedback){feedback.hidden=false;feedback.dataset.kind="warning";feedback.textContent="Saved draft recovery is unavailable in this browser session. The workspace is ready; your source upload is unaffected.";}}
 }catch(e){app().innerHTML=shell('Passage Studio',message(e.message,'error'),'passages');bindLogout();}
}
const IST_ROLLOVER_OFFSET_MS=1.5*3600*1000;function parsePassageTimestamp(raw){if(!raw)return null;const s=String(raw).trim();if(!s)return null;const hasTz=/(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);const normalized=!hasTz&&/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(s)?s.replace(' ','T')+'Z':s;const d=new Date(normalized);return Number.isFinite(d.getTime())?d:null;}function getPassageRawTimestamp(p){return p?.scheduled_at||p?.scheduledAt||p?.published_at||p?.publishedAt||p?.created_at||p?.createdAt||p?.updated_at||p?.updatedAt||'';}function getActivePracticeDayIst(now=new Date()){const base=now instanceof Date?now:new Date(now);if(!Number.isFinite(base.getTime()))return '';const shifted=new Date(base.getTime()-IST_ROLLOVER_OFFSET_MS);return shifted.getUTCFullYear()+'-'+String(shifted.getUTCMonth()+1).padStart(2,'0')+'-'+String(shifted.getUTCDate()).padStart(2,'0');}function getPassagePracticeDayIst(p){const d=parsePassageTimestamp(getPassageRawTimestamp(p));if(!d)return '';const shifted=new Date(d.getTime()-IST_ROLLOVER_OFFSET_MS);return shifted.getUTCFullYear()+'-'+String(shifted.getUTCMonth()+1).padStart(2,'0')+'-'+String(shifted.getUTCDate()).padStart(2,'0');}function getPassageMonthKey(p){const day=getPassagePracticeDayIst(p);if(/^\d{4}-\d{2}-\d{2}$/.test(day))return day.slice(0,7);const d=parsePassageTimestamp(p?.updated_at||'');if(!d)return '';return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');}function formatMonthHeading(monthKey){if(!/^\d{4}-\d{2}$/.test(monthKey))return monthKey||'Unscheduled';const [y,m]=monthKey.split('-').map(Number);const d=new Date(Date.UTC(y,m-1,1));try{return d.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});}catch{return monthKey;}}function getPassageIstSlotLabel(p){const d=parsePassageTimestamp(p?.scheduled_at||p?.scheduledAt||p?.published_at||p?.publishedAt||p?.created_at||p?.createdAt||'');if(!d)return '';try{return d.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:true,timeZone:'Asia/Kolkata'}).toUpperCase().replace(/\s+/g,' ');}catch{return '';}}function isPassageHard(p){return String(p?.difficulty||'').toLowerCase()==='hard';}function isPassageInTodayDailySet(p,today=getActivePracticeDayIst()){return Boolean(today)&&getPassagePracticeDayIst(p)===today;}function getPassageTabItems(list,tab){const today=getActivePracticeDayIst();if(tab==='today')return list.filter(p=>isPassageInTodayDailySet(p,today));if(tab==='scheduled')return list.filter(p=>p.status==='scheduled');if(tab==='published')return list.filter(p=>p.status==='published');if(tab==='draft')return list.filter(p=>p.status==='draft');if(tab==='hard')return list.filter(isPassageHard);return list;}function populatePassageFilterDropdowns(){const examSel=$('#passage-exam-filter'),monthSel=$('#passage-month-filter');if(examSel){const prev=examSel.value||'all',examMap=new Map();(profiles||[]).forEach(pr=>{const name=String(pr.name||'').trim();if(name)examMap.set(name,name);});(passages||[]).forEach(p=>{const name=String(p.exam_name||'').trim();if(name)examMap.set(name,name);});const opts=[...examMap.values()].sort((a,b)=>a.localeCompare(b));examSel.innerHTML='<option value="all">All exam profiles</option>'+opts.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('');examSel.value=opts.includes(prev)?prev:'all';}if(monthSel){const prev=monthSel.value||'all',months=[...new Set((passages||[]).map(getPassageMonthKey).filter(Boolean))].sort((a,b)=>b.localeCompare(a));monthSel.innerHTML='<option value="all">All months</option>'+months.map(m=>'<option value="'+esc(m)+'">'+esc(formatMonthHeading(m))+'</option>').join('');monthSel.value=months.includes(prev)?prev:'all';}}function updatePassageTabCounts(){const tabs=$('#passage-quick-tabs');if(!tabs)return;const today=getActivePracticeDayIst();const counts={all:passages.length,today:passages.filter(p=>isPassageInTodayDailySet(p,today)).length,scheduled:passages.filter(p=>p.status==='scheduled').length,published:passages.filter(p=>p.status==='published').length,draft:passages.filter(p=>p.status==='draft').length,hard:passages.filter(isPassageHard).length};tabs.querySelectorAll('[data-passage-tab]').forEach(btn=>{const key=btn.dataset.passageTab,countEl=btn.querySelector('.passage-tab-count');if(countEl)countEl.textContent=String(counts[key]??0);const active=key===activePassageTab;btn.classList.toggle('is-active',active);btn.setAttribute('aria-pressed',active?'true':'false');});}function updateNextPassageNumberBadge(){const badge=$('#passage-next-number'),examSel=$('#passage-exam-filter');if(!badge)return;const examVal=examSel?.value||'all';const scoped=examVal==='all'?passages:passages.filter(p=>String(p.exam_name||'')===examVal);const maxNum=scoped.reduce((max,p)=>{const n=Number(p.passage_number);return Number.isFinite(n)&&n>max?n:max;},0);badge.textContent='Next #: '+(maxNum+1);badge.title=examVal==='all'?'Next continuous passage number across loaded passages':'Next continuous passage number for '+examVal;}function passageRows(items){const today=getActivePracticeDayIst();return items.map(p=>{const day=getPassagePracticeDayIst(p),slot=getPassageIstSlotLabel(p),monthKey=getPassageMonthKey(p),monthLabel=monthKey?formatMonthHeading(monthKey):'',isToday=Boolean(today)&&day===today,metaPills=[];if(isPassageHard(p))metaPills.push('<span class="passage-meta-pill is-hard">Hard</span>');if(isToday)metaPills.push('<span class="passage-meta-pill is-today">Today\'s Daily Set'+(slot?' · '+esc(slot)+' IST':'')+'</span>');else if(day)metaPills.push('<span class="passage-meta-pill">'+esc(day)+(slot?' · '+esc(slot)+' IST':'')+'</span>');if(monthLabel)metaPills.push('<span class="passage-meta-pill is-month">'+esc(monthLabel)+'</span>');const metaHtml=metaPills.length?'<div class="passage-meta-row">'+metaPills.join('')+'</div>':'';return '<article class="passage-admin-row'+(selectedPassageIds.has(Number(p.id))?' is-selected':'')+'"><label class="passage-check"><input type="checkbox" data-select-passage="'+Number(p.id)+'" aria-label="Select '+esc(p.title||'Passage '+p.passage_number)+'"'+(selectedPassageIds.has(Number(p.id))?' checked':'')+'></label><div><strong>'+esc(p.title||'Passage '+p.passage_number)+'</strong><small>'+esc(p.exam_name)+' · '+esc(p.language)+' · #'+esc(p.passage_number)+' · '+esc(p.word_count)+' words</small>'+metaHtml+'</div><span class="status-pill status-'+esc(p.status)+'">'+esc(p.status)+'</span><div class="passage-actions">'+(p.status==='published'?'<button class="button button-small button-outline" data-unpublish="'+Number(p.id)+'">Unpublish</button>':'<button class="button button-small button-primary" data-publish="'+Number(p.id)+'">Publish</button>')+'<button class="button button-small button-quiet" data-edit="'+Number(p.id)+'">Edit</button><button class="button button-small button-quiet" data-preview="'+Number(p.id)+'">Preview</button></div></article>';}).join('')||empty('No passages match','Adjust the quick-filter tabs, dropdowns, or search term.');}
function bindStudio(){
 const fileInput=$("#studio-file"),feedback=$("#studio-feedback"),extractState=$("#extract-state"),importButton=$("#import-passages"),clearProfiles=$("#clear-profiles"),formatRoot=$("#profile-format-cards"),profileSearch=$("#profile-search"),library=$("#passage-library");
 const selected=()=>[...document.querySelectorAll("#destination-profiles input:checked")];
 const update=()=>{
  const checks=selected(),languages=new Set(checks.map(input=>String(input.dataset.language||"").toLowerCase()));
  $("#profile-select-count").textContent=checks.length+" profiles selected"+(languages.size>1?" · mixed languages":"");
  const chosen=profiles.filter(profile=>checks.some(input=>Number(input.value)===Number(profile.id)));
  renderProfileFormatterCards(chosen);
  refreshStudioPreviewOptions();
  if(preparedImportGroups&&importBatchId){
   importButton.disabled=checks.length===0;
   importButton.textContent="Resume saved import →";
  }else{
   importButton.disabled=!extracted||!checks.length||languages.size>1;
   importButton.textContent="Import as drafts →";
  }
 };
 const filterProfileOptions=()=>{
  const query=String(profileSearch.value||"").trim().toLowerCase();
  document.querySelectorAll("[data-profile-group]").forEach(group=>{
   let visible=0;
   group.querySelectorAll("[data-profile-option]").forEach(option=>{
    const matches=!query||String(option.dataset.search||"").includes(query);
    option.hidden=!matches;
    if(matches)visible++;
   });
   group.hidden=visible===0;
   if(query&&visible)group.open=true;
  });
 };
 document.querySelectorAll("#destination-profiles input").forEach(input=>input.addEventListener("change",update));
 clearProfiles.addEventListener("click",()=>{
  if(preparedImportGroups)return;
  document.querySelectorAll("#destination-profiles input").forEach(input=>input.checked=false);
  update();
 });
 profileSearch.addEventListener("input",filterProfileOptions);
 formatRoot.addEventListener("change",event=>{
  const control=event.target.closest("[data-profile-format]");
  if(!control)return;
  const profileId=String(control.dataset.profileId||""),profile=profiles.find(item=>String(item.id)===profileId);
  if(!profile)return;
  const state=profileFormatStateFor(profile);
  const key=control.dataset.profileFormat;
  if(key==="format")state.format=control.value;
  else if(["fontSize","lineSpacing","paragraphSpacing","tabWidth","containerWidth"].includes(key))state.formatterConfig[key]=Number(control.value);
  else state.formatterConfig[key]=control.value;
  profileFormatState[profileId]=state;
  if(key==="format"){
   const label=control.closest("[data-profile-format-id]")?.querySelector("summary em");
   if(label)label.textContent=state.format;
  }
  renderStudioPreview();
 });
 fileInput.addEventListener("change",async()=>{
  const nextFile=fileInput.files?.[0]||null;
  if(importBatchId&&preparedImportGroups&&!(await openConfirmModal({title:'Discard current import batch?',detail:'This import batch has saved candidate IDs. Changing the source may leave already-created drafts in the library and discard local retry state.',confirmLabel:'Change source',danger:true}))){
   fileInput.value="";
   return;
  }
  if(importBatchId)await clearPassageImportDraft(draftOwnerId).catch(()=>{});
  selectedFile=nextFile;
  extracted=null;
  importBatchId=null;
  preparedImportGroups=null;
  pendingChunkIndex=0;
  profileFormatState={};
  document.querySelectorAll("#destination-profiles input").forEach(input=>input.disabled=false);
  clearProfiles.disabled=false;
  $("#studio-difficulty").disabled=false;
  $("#file-label").textContent=selectedFile?.name||"Choose one source document or ZIP";
  $("#candidate-preview").hidden=true;
  if(!selectedFile){
   extractState.hidden=true;
   update();
   return;
  }
  extractState.hidden=false;
  extractState.textContent="Extracting document structure…";
  extractState.dataset.kind="info";
  update();
  try{
   const {extractPassageFile,splitPassageBlocks,composePassageBlocks}=await import("../../src/components/passage-parser/passage-extractors.js");
   const parsed=await extractPassageFile(selectedFile);
   const segments=splitPassageBlocks(parsed.structuredBlocks);
   const sourceSha256=await hashFile(selectedFile);
   const candidates=segments.map((segment,index)=>{
    const sourceContent=composePassageBlocks(segment.blocks,{includeExcluded:true})||composePassageBlocks(segment.blocks);
    const passageText=composePassageBlocks(segment.blocks);
    return {title:segment.title||"Passage "+String(index+1).padStart(2,"0"),sourceContent,passageText,language:segment.language||"",sourceBlocks:segment.blocks,sha256:sourceSha256,filename:selectedFile.name,mimeType:parsed.mimeType,sourceFormat:parsed.sourceFormat};
   }).filter(candidate=>candidate.passageText.trim().length>=40&&candidate.sourceContent.trim().length>=40);
   if(!candidates.length)throw new Error("No usable passage candidates of at least 40 characters were detected. Review the source document and its passage markers.");
   extracted={filename:selectedFile.name,mimeType:parsed.mimeType,sourceFormat:parsed.sourceFormat,warnings:parsed.warnings||[],candidates};
   extractState.textContent="Extracted "+candidates.length+" passage candidate(s) from "+selectedFile.name+". Review the source split before importing.";
   extractState.dataset.kind="success";
   renderCandidatePreview();
   if(extracted.warnings.length)extractState.textContent+=" Warnings: "+extracted.warnings.join(" ");
   update();
  }catch(error){
   extractState.textContent=error.message;
   extractState.dataset.kind="error";
   extracted=null;
   update();
  }
 });
 importButton.addEventListener("click",async()=>{
  const checks=selected(),ids=checks.map(input=>Number(input.value));
  if(!extracted||!ids.length)return;
  const selectedProfiles=profiles.filter(profile=>ids.includes(Number(profile.id)));
  const languages=new Set(selectedProfiles.map(profile=>String(profile.language||"").trim().toLowerCase()));
  if(languages.size!==1){
   feedback.hidden=false;
   feedback.dataset.kind="error";
   feedback.textContent="Select destination profiles in one language per upload.";
   return;
  }
  importButton.disabled=true;
  importButton.textContent="Preparing profile-specific passages…";
  feedback.hidden=false;
  feedback.dataset.kind="info";
  feedback.textContent="Validating source candidates and destination rules…";
  try{
   const difficulty=$("#studio-difficulty").value;
   if(!preparedImportGroups){
    const profileEdits={};
    for(const profile of selectedProfiles){
     const id=String(profile.id),state=profileFormatStateFor(profile);
     profileFormatState[id]=state;
     profileEdits[id]=extracted.candidates.map(()=>({format:state.format,formatterConfig:{...state.formatterConfig}}));
    }
    const fanout=fanOutPassageCandidates(extracted.candidates,profiles,ids.map(String),{idFactory:secureId,profileEdits});
    preparedImportGroups=fanout.groups;
    importBatchId=importBatchId||secureId();
    pendingChunkIndex=0;
    lockPreparedImportControls();
   }
   const chunks=Math.ceil(extracted.candidates.length/10);
   const saveDraft=()=>savePassageImportDraft(importBatchId,{
    candidates:extracted.candidates,
    profileIds:ids,
    filename:extracted.filename,
    mimeType:extracted.mimeType,
    sourceFormat:extracted.sourceFormat,
    warnings:extracted.warnings,
    difficulty,
    profileFormatState,
    preparedGroups:preparedImportGroups,
    nextChunk:pendingChunkIndex
   },draftOwnerId);
   await saveDraft();
   let imported=0,skipped=0;
   for(let chunk=pendingChunkIndex;chunk<chunks;chunk++){
    const groups=preparedImportGroups.map(group=>({
     examId:Number(group.examId),
     language:group.language,
     format:group.items[0]?.format||"continuous",
     formatterConfig:group.items[0]?.formatterConfig||{},
     difficulty,
     files:group.items.slice(chunk*10,(chunk+1)*10).map(item=>({
      clientFileId:item.clientFileId,
      titleMode:"auto",
      originalContent:item.sourceContent,
      content:item.examContent,
      sourceFilename:item.filename||extracted.filename,
      sourceMimeType:item.mimeType||extracted.mimeType,
      sourceSha256:item.sha256||undefined,
      sourceFormat:item.sourceFormat||extracted.sourceFormat,
      format:item.format,
      formatterConfig:item.formatterConfig,
      difficulty
     }))
    })).filter(group=>group.files.length);
    feedback.textContent="Saving import batch "+(chunk+1)+" of "+chunks+"…";
    const response=await api("/api/admin/passages/import-batch-resumable",{method:"POST",admin:true,body:JSON.stringify({batchId:importBatchId,groups})});
    imported+=Number(response.imported||0);
    skipped+=Number(response.skipped||0);
    if(Number(response.rejected||0)>0){
     pendingChunkIndex=chunk;
     await saveDraft();
     feedback.dataset.kind="warning";
     feedback.textContent="Partial import: "+imported+" new draft(s), "+skipped+" already completed, "+response.rejected+" rejected candidate(s). Retry will reuse the same batch and candidate IDs; completed passages will not be duplicated.";
     importButton.disabled=false;
     importButton.textContent="Retry failed candidates →";
     return;
    }
    pendingChunkIndex=chunk+1;
    await saveDraft();
   }
   await clearPassageImportDraft(draftOwnerId);
   importBatchId=null;
   preparedImportGroups=null;
   pendingChunkIndex=0;
   profileFormatState={};
   feedback.dataset.kind="success";
   feedback.textContent="Import completed: "+imported+" new draft passage(s), "+skipped+" already-imported candidate(s), across "+ids.length+" selected profiles. Drafts are not published automatically.";
   importButton.textContent="Import complete";
   setTimeout(()=>renderPassageStudio(),1200);
  }catch(error){
   feedback.dataset.kind="error";
   feedback.textContent=error.message+" The saved batch and candidate IDs are retained; retry will be idempotent.";
   importButton.disabled=false;
   importButton.textContent="Retry import →";
  }
 });
 $("#passage-search").addEventListener("input",filterPassages);
 $("#passage-status").addEventListener("change",filterPassages);const examFilterEl=$("#passage-exam-filter");if(examFilterEl)examFilterEl.addEventListener("change",filterPassages);const monthFilterEl=$("#passage-month-filter");if(monthFilterEl)monthFilterEl.addEventListener("change",filterPassages);const quickTabsEl=$("#passage-quick-tabs");if(quickTabsEl)quickTabsEl.addEventListener("click",e=>{const btn=e.target.closest("[data-passage-tab]");if(!btn)return;activePassageTab=btn.dataset.passageTab||"all";filterPassages();});const selectAll=$("#passage-select-all");if(selectAll)selectAll.addEventListener("change",()=>{if(selectAll.checked)visiblePassageIds.forEach(id=>selectedPassageIds.add(id));else visiblePassageIds.forEach(id=>selectedPassageIds.delete(id));syncPassageSelectionUi();});const recordsEl=$("#passage-records");if(recordsEl)recordsEl.addEventListener("change",e=>{const cb=e.target.closest("[data-select-passage]");if(!cb)return;const id=Number(cb.dataset.selectPassage);if(cb.checked)selectedPassageIds.add(id);else selectedPassageIds.delete(id);syncPassageSelectionUi();});
 library.addEventListener("toggle",async()=>{
  if(!library.open||passagesLoaded)return;
  const records=$("#passage-records");
  records.innerHTML='<div class="muted">Loading passage library…</div>';
  try{
   const data=await api("/api/admin/passages?limit=500",{admin:true});
   passages=data.passages||[];
   passagesLoaded=true;
   $("#passage-library-count").textContent=passages.length+" passage record(s) loaded";populatePassageFilterDropdowns();
   filterPassages();syncPassageSelectionUi();
  }catch(error){
   records.innerHTML=message(error.message,"error");
  }
 });
 if(!passageActionBound){
  document.addEventListener("click",passageAction);
  passageActionBound=true;
 }
 update();
}
function filterPassages(){const q=($('#passage-search')?.value||'').toLowerCase(),status=$('#passage-status')?.value||'all',exam=$('#passage-exam-filter')?.value||'all',month=$('#passage-month-filter')?.value||'all';const items=getPassageTabItems(passages,activePassageTab).filter(p=>(status==='all'||p.status===status)&&(exam==='all'||String(p.exam_name||'')===exam)&&(month==='all'||getPassageMonthKey(p)===month)&&[p.title,p.exam_name,p.passage_number].join(' ').toLowerCase().includes(q));updatePassageTabCounts();updateNextPassageNumberBadge();visiblePassageIds=items.map(p=>Number(p.id));$('#passage-records').innerHTML=passageRows(items);syncPassageSelectionUi();}
function syncPassageSelectionUi(){const bar=$('#passage-bulk-bar'),countEl=$('#passage-bulk-count'),hintEl=$('#passage-bulk-hint'),selectAll=$('#passage-select-all'),records=$('#passage-records');const total=selectedPassageIds.size;if(bar)bar.hidden=total===0;if(countEl)countEl.textContent=total+' selected';if(hintEl)hintEl.textContent=total>100?'Max 100 per status batch':'';document.querySelectorAll('[data-bulk-status]').forEach(btn=>{btn.disabled=bulkActionBusy||total>100;});const delBtn=document.querySelector('[data-bulk-delete]'),clrBtn=document.querySelector('[data-bulk-clear]');if(delBtn)delBtn.disabled=bulkActionBusy;if(clrBtn)clrBtn.disabled=bulkActionBusy;if(selectAll){const vis=visiblePassageIds.length,visSelected=visiblePassageIds.filter(id=>selectedPassageIds.has(id)).length;selectAll.disabled=vis===0||bulkActionBusy;selectAll.checked=vis>0&&visSelected===vis;selectAll.indeterminate=visSelected>0&&visSelected<vis;}if(records)records.querySelectorAll('[data-select-passage]').forEach(cb=>{const id=Number(cb.dataset.selectPassage),sel=selectedPassageIds.has(id);cb.checked=sel;const row=cb.closest('.passage-admin-row');if(row)row.classList.toggle('is-selected',sel);});} function showBulkFeedback(text,kind='info'){const el=$('#passage-bulk-feedback');if(!el)return;el.hidden=false;el.dataset.kind=kind;el.textContent=text;} async function refreshPassageLibrary(){const data=await api('/api/admin/passages?limit=500',{admin:true});passages=data.passages||[];passagesLoaded=true;const valid=new Set(passages.map(p=>Number(p.id)));for(const id of [...selectedPassageIds]){if(!valid.has(id))selectedPassageIds.delete(id);}const countEl=$('#passage-library-count');if(countEl)countEl.textContent=passages.length+' passage record(s) loaded';populatePassageFilterDropdowns();const lib=$('#passage-library');if(lib)lib.open=true;filterPassages();} async function runBulkStatus(status){const ids=[...selectedPassageIds];if(ids.length<1||ids.length>100){showBulkFeedback('Select between 1 and 100 passages for a bulk status change.','warning');return;}bulkActionBusy=true;syncPassageSelectionUi();try{const res=await api('/api/admin/passages/bulk-status',{method:'POST',admin:true,body:JSON.stringify({passageIds:ids,status})});selectedPassageIds.clear();await refreshPassageLibrary();const updated=Number(res?.updated??res?.count??ids.length);showBulkFeedback('Updated '+updated+' passage(s) to '+status+'.','success');}catch(err){const parts=[err?.message||'Bulk status update failed.'];const rej=err?.rejected||err?.details?.rejected||err?.data?.rejected;const miss=err?.missing||err?.details?.missing||err?.data?.missing;if(Array.isArray(rej)&&rej.length)parts.push('Rejected: '+rej.map(r=>typeof r==='object'?('#'+(r.id??r.passageId??'')+' '+(r.reason||r.error||JSON.stringify(r))):String(r)).join('; '));if(Array.isArray(miss)&&miss.length)parts.push('Missing: '+miss.join(', '));showBulkFeedback(parts.join(' '),'error');}finally{bulkActionBusy=false;syncPassageSelectionUi();}} function openBulkDeleteConfirm(ids){if(!ids.length)return;const selected=ids.map(id=>passages.find(p=>Number(p.id)===id)).filter(Boolean);const names=selected.slice(0,5).map(p=>'<li>'+esc(p.title||'Passage '+p.passage_number)+'</li>').join('');const extra=ids.length>5?'<li>and '+(ids.length-5)+' more</li>':'';const overlay=document.createElement('div');overlay.className='passage-editor-overlay';overlay.innerHTML='<section class="passage-editor-card" role="dialog" aria-modal="true" aria-label="Confirm bulk delete"><div class="profile-editor-head"><div><p class="section-kicker">BULK DELETE</p><h2>Delete '+ids.length+' selected passage(s)?</h2></div><button class="button button-quiet button-small" type="button" data-close-bulk-delete>Close</button></div><ul class="bulk-delete-list">'+names+extra+'</ul><div class="profile-editor-warning">Passages with no historical attempts will be permanently deleted. Passages with historical attempts will be safely archived instead.</div><div class="profile-editor-actions"><button class="button button-outline" type="button" data-cancel-bulk-delete>Cancel</button><button class="button button-danger" type="button" data-confirm-bulk-delete>Confirm delete</button></div></section>';document.body.appendChild(overlay);const close=()=>overlay.remove();overlay.querySelector('[data-close-bulk-delete]').addEventListener('click',close);overlay.querySelector('[data-cancel-bulk-delete]').addEventListener('click',close);overlay.addEventListener('click',ev=>{if(ev.target===overlay&&!bulkActionBusy)close();});overlay.querySelector('[data-confirm-bulk-delete]').addEventListener('click',async()=>{bulkActionBusy=true;overlay.querySelectorAll('button').forEach(b=>{b.disabled=true;});syncPassageSelectionUi();let deleted=0,archived=0,failed=0;const reasons=[];for(const id of ids){try{const r=await api('/api/admin/passages/'+id,{method:'DELETE',admin:true,body:JSON.stringify({confirm:true})});selectedPassageIds.delete(id);if(r?.archived||r?.action==='archived'||r?.status==='archived')archived++;else deleted++;}catch(err){failed++;reasons.push('#'+id+': '+(err?.message||'failed'));}}overlay.remove();bulkActionBusy=false;await refreshPassageLibrary();const msg='Bulk delete complete: '+deleted+' deleted, '+archived+' archived, '+failed+' failed.'+(reasons.length?' Errors: '+reasons.join('; '):'');showBulkFeedback(msg,failed?'warning':'success');});} async function passageAction(e){const bulkStatus=e.target.closest('[data-bulk-status]');if(bulkStatus){await runBulkStatus(bulkStatus.dataset.bulkStatus);return;}if(e.target.closest('[data-bulk-delete]')){if(selectedPassageIds.size)openBulkDeleteConfirm([...selectedPassageIds]);return;}if(e.target.closest('[data-bulk-clear]')){selectedPassageIds.clear();syncPassageSelectionUi();return;}const b=e.target.closest('[data-publish],[data-unpublish],[data-preview],[data-edit]');if(!b)return;const id=Number(b.dataset.publish||b.dataset.unpublish||b.dataset.preview||b.dataset.edit),p=passages.find(x=>Number(x.id)===id);if(b.dataset.preview){const w=window.open('','_blank');if(w){w.opener=null;w.document.write('<pre style="white-space:pre-wrap;font:14px/1.7 monospace;padding:30px">'+esc(p?.content||'')+'</pre>');w.document.close();}return;}if(b.dataset.edit){openPassageEditor(p);return;}b.disabled=true;try{await api('/api/admin/passages/'+id+'/'+(b.dataset.publish?'publish':'unpublish'),{method:'POST',admin:true});await refreshPassageLibrary();}catch(err){showBulkFeedback(err.message||'Action failed.','error');b.disabled=false;}}
function openPassageEditor(p){
 if(!p)return;
 const profile=profiles.find(x=>String(x.code)===String(p.exam_code)),key=profile?configKey(profile):'native_exam_config',rule=profile?.resolved_configuration?.[key]||{};
 const formats=Array.isArray(rule.passageFormats)&&rule.passageFormats.length?rule.passageFormats:[p.format];
 let formatter={};try{formatter=typeof p.formatter_config==='string'?JSON.parse(p.formatter_config||'{}'):(p.formatter_config||{});}catch{formatter={};}
 const overlay=document.createElement('div');overlay.className='passage-editor-overlay';
 overlay.innerHTML='<section class="passage-editor-card" role="dialog" aria-modal="true" aria-label="Edit passage"><div class="profile-editor-head"><div><p class="section-kicker">PASSAGE EDITOR</p><h2>'+esc(p.title||'Passage '+p.passage_number)+'</h2><p>'+esc(p.exam_name)+' · Passage '+esc(p.passage_number)+' · original source is preserved</p></div><button class="button button-quiet button-small" type="button" data-close-editor>Close</button></div><form id="passage-edit-form"><label class="config-field">Passage title<input name="title" required minlength="2" maxlength="180" value="'+esc(p.title||'')+'"></label><label class="config-field">Passage content<textarea name="content" required minlength="40" maxlength="250000" rows="14">'+esc(p.content||'')+'</textarea></label><div class="passage-editor-fields"><label class="config-field">Format<select name="format">'+formats.map(x=>'<option value="'+esc(x)+'" '+(x===p.format?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label><label class="config-field">Difficulty<select name="difficulty">'+['easy','standard','hard'].map(x=>'<option value="'+x+'" '+(x===p.difficulty?'selected':'')+'>'+x+'</option>').join('')+'</select></label></div><div class="profile-editor-warning">Changes update the formatted passage only. The original uploaded source remains unchanged and available in version history.</div><div class="profile-editor-actions"><span id="passage-edit-feedback" class="muted"></span><button class="button button-primary" type="submit">Validate and save changes</button></div></form></section>';
 document.body.appendChild(overlay);overlay.querySelector('[data-close-editor]').addEventListener('click',()=>overlay.remove());overlay.addEventListener('click',event=>{if(event.target===overlay)overlay.remove();});
 overlay.querySelector('#passage-edit-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,data=new FormData(form),raw=String(data.get('content')||''),format=String(data.get('format')||p.format),content=formatPassageText(raw,format,formatter),feedback=overlay.querySelector('#passage-edit-feedback'),button=form.querySelector('button[type=submit]');if(content.length<40){feedback.textContent='Passage content must contain at least 40 characters.';return;}button.disabled=true;feedback.textContent='Validating profile rules and saving…';try{await api('/api/admin/passages/'+Number(p.id),{method:'PATCH',admin:true,body:JSON.stringify({title:String(data.get('title')||''),content,format,difficulty:String(data.get('difficulty')||'standard'),formatterConfig:formatter})});overlay.remove();await renderPassageStudio();}catch(error){feedback.textContent=error.message;button.disabled=false;}});
}
function dailyGenTodayIso(){const d=new Date(),y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return y+'-'+m+'-'+day;}function dailyGenProfileMeta(p){if(!p)return{language:'English',durationMinutes:10,passingWpm:35,minKeystrokes:0,displayMode:'paragraph',targetWords:403,label:'Default'};const lang=String(p.language||'English');const durSec=Number(p.duration_seconds||0),durMin=Number(p.duration_minutes||0)||(durSec>0?Math.round(durSec/60):10);const wpm=Number(p.passing_wpm||p.target_wpm||35)||35;const minKs=Number(p.minimum_keystrokes||p.min_keystrokes||0)||0;const disp=String(p.display_mode||p.passage_display_mode||'paragraph');const targetWords=Math.max(60,Math.round(minKs>0?Math.max(durMin*wpm*1.15,minKs/5):durMin*wpm*1.15));const ksText=minKs>0?minKs+' keystrokes':wpm+' WPM';return{language:lang,durationMinutes:durMin,passingWpm:wpm,minKeystrokes:minKs,displayMode:disp,targetWords,label:(p.name||p.code||'Exam')+' · '+lang+' · '+durMin+'m · '+ksText+' · '+disp};}const DAILY_GEN_SLOTS={morning:{key:'morning',label:'Morning',optionText:'07:00 AM IST — 5 Regular (Standard)',count:5,difficulty:'standard',istTime:'07:00',titleTag:'Morning Set'},afternoon:{key:'afternoon',label:'Afternoon',optionText:'01:00 PM IST — 5 Regular (Standard)',count:5,difficulty:'standard',istTime:'13:00',titleTag:'Afternoon Set'},evening:{key:'evening',label:'Special Hard',optionText:'07:00 PM IST — 2 Special Live (Hard)',count:2,difficulty:'hard',istTime:'19:00',titleTag:'Special Hard'}};function dailyGenIstToUtcIso(dateStr,istTime){const d=new Date((dateStr||dailyGenTodayIso())+'T'+(istTime||'07:00')+':00+05:30');return Number.isNaN(d.getTime())?new Date().toISOString():d.toISOString();}function dailyGenSlotList(slotKey){if(slotKey==='full')return[DAILY_GEN_SLOTS.morning,DAILY_GEN_SLOTS.afternoon,DAILY_GEN_SLOTS.evening];return[DAILY_GEN_SLOTS[slotKey]||DAILY_GEN_SLOTS.morning];}function dailyGenNextNumber(list,profile){const items=Array.isArray(list)?list:[];const pId=profile&&profile.id!=null?String(profile.id):'';const pCode=profile&&profile.code?String(profile.code).toLowerCase():'';const found=[];for(const row of items){if(!row)continue;if(profile){const rId=row.exam_id!=null?String(row.exam_id):(row.examId!=null?String(row.examId):'');const rCode=row.exam_code?String(row.exam_code).toLowerCase():(row.examCode?String(row.examCode).toLowerCase():'');if((pId&&rId&&rId!==pId)||(pCode&&rCode&&rCode!==pCode))continue;if(!rId&&!rCode)continue;}for(const k of ['passage_number','passageNumber','number']){const v=Number(row[k]);if(Number.isFinite(v)&&v>0)found.push(Math.floor(v));}const t=String(row.title||'').replace(/\b\d{4}-\d{2}-\d{2}\b/g,' ');const m=t.match(/(?:set|passage|no\.?|#)\s*0*(\d+)\b/ig)||[];for(const tok of m){const dm=tok.match(/\d+/);if(dm)found.push(Number(dm[0]));}const tm=t.match(/\b0*(\d+)\s*$/);if(tm)found.push(Number(tm[1]));}return Math.max(0,...found)+1;}function dailyGenTitle(p,dateStr,num){const name=(p&&(p.name||p.code))||'Exam';const seq=Number.isFinite(Number(num))&&Number(num)>0?Number(num):dailyGenNextNumber(passages,p);return name+' - Daily Set '+String(seq).padStart(2,'0')+' ('+(dateStr||dailyGenTodayIso())+')';}function dailyGenSlotTitle(p,dateStr,slot,num){const name=(p&&(p.name||p.code))||'Exam';return name+' - '+(dateStr||dailyGenTodayIso())+' - '+slot.titleTag+' '+String(num).padStart(2,'0');}function buildDailyPassageText(p,dateStr,variantOffset=0,difficulty='standard'){const meta=dailyGenProfileMeta(p);const isHindi=/hindi|hi\b|devanagari|krutidev|mangal/i.test(meta.language);const enBank=['Public administration depends on clear records, steady preparation, and timely communication across every department. When clerks verify figures carefully before entering them into official registers, the entire office saves valuable hours during audits and reviews.','Modern digital services allow citizens to submit applications from remote districts without traveling long distances. However, the reliability of any portal still relies on accurate typing, proper punctuation, and disciplined verification of names, dates, and reference numbers.','Education committees regularly emphasize reading comprehension alongside keyboard speed. Candidates who practice balanced posture, relaxed shoulders, and steady rhythm consistently achieve higher net accuracy than those who rush through unfamiliar sentences.','Sustainable growth in rural and urban regions requires reliable transport, clean drinking water, and transparent local planning. Detailed field reports help officers compare progress across quarters and allocate resources where families need immediate support.','Libraries and community training centers continue to play a vital role in skill development. By offering quiet desks, structured daily passages, and printed evaluation sheets, instructors help learners build confidence under realistic examination conditions.','Energy efficiency begins with practical habits such as natural daylighting, routine equipment maintenance, and thoughtful scheduling of heavy machinery. Organizations that monitor monthly consumption often discover simple steps that lower operating costs while protecting the environment.'];const hiBank=['लोक प्रशासन की सफलता स्पष्ट अभिलेखों, नियमित तैयारी और समय पर संवाद पर निर्भर करती है। जब कर्मचारी आंकड़ों को सावधानीपूर्वक जांचकर आधिकारिक पंजिकाओं में दर्ज करते हैं, तो समीक्षा और लेखा परीक्षण के समय पूरे कार्यालय का बहुमूल्य समय बचता है।','आधुनिक डिजिटल सेवाएं नागरिकों को दूरदराज के क्षेत्रों से आवेदन जमा करने की सुविधा प्रदान करती हैं। इसके बावजूद किसी भी पोर्टल की विश्वसनीयता सटीक टंकण, सही विराम चिह्नों और नाम, तिथि तथा संदर्भ संख्या के अनुशासित सत्यापन पर टिकी होती है।','शिक्षा समितियां गति के साथ-साथ पठन समझ और शुद्धता पर विशेष बल देती हैं। जो अभ्यर्थी संतुलित मुद्रा, शांत मन और स्थिर लय के साथ दैनिक अभ्यास करते हैं, वे कठिन गद्यांशों में भी बेहतर परिणाम और उच्च शुद्धता प्राप्त करते हैं।','ग्रामीण और शहरी क्षेत्रों के सतत विकास के लिए सुगम परिवहन, स्वच्छ पेयजल और पारदर्शी स्थानीय नियोजन आवश्यक है। विस्तृत क्षेत्रीय प्रतिवेदन अधिकारियों को तिमाही प्रगति की तुलना करने और सही स्थान पर संसाधन आवंटित करने में सहायता करते हैं।','पुस्तकालय और कौशल प्रशिक्षण केंद्र युवाओं के भविष्य निर्माण में महत्वपूर्ण भूमिका निभाते हैं। शांत वातावरण, संरचित दैनिक गद्यांश और मुद्रित मूल्यांकन पत्रक विद्यार्थियों को वास्तविक परीक्षा जैसी परिस्थितियों में आत्मविश्वास बढ़ाने का अवसर देते हैं।','ऊर्जा संरक्षण की शुरुआत प्राकृतिक प्रकाश के उपयोग, उपकरणों के नियमित रखरखाव और समझदारी भरे कार्य-समय निर्धारण जैसी सरल आदतों से होती है। मासिक खपत की निगरानी करने वाले संस्थान लागत घटाने के साथ पर्यावरण की भी प्रभावी रक्षा करते हैं।'];const bank=isHindi?hiBank:enBank;const target=meta.targetWords;const seed=String(dateStr||dailyGenTodayIso()).split('').reduce((a,c)=>a+c.charCodeAt(0),0);const paras=[];let words=0,idx=seed%bank.length;while(words<target&&paras.length<40){const para=bank[idx%bank.length];paras.push('\t'+para);words+=para.trim().split(/\s+/).length;idx++;}return paras.join('\n\n');}function renderDailyGenPanel(){const list=Array.isArray(profiles)?profiles:[];const first=list[0]||null;const today=dailyGenTodayIso();const meta=dailyGenProfileMeta(first);const opts=list.map((p,i)=>{const m=dailyGenProfileMeta(p);return'<option value="'+Number(p.id)+'"'+(i===0?' selected':'')+'>'+esc(m.label)+'</option>';}).join('');return'<section class="admin-panel daily-gen-panel" id="daily-gen-panel"><div class="daily-gen-head"><div><p class="section-kicker">DAILY PASSAGE GENERATOR</p><h3>Daily Passage Upload &amp; Auto-Generate</h3><p>Generate a clean, tab-indented multi-paragraph passage sized to any exam profile, preview it in exact print format, and save or publish directly to the library.</p></div></div><div class="daily-gen-grid"><label>Exam profile<select id="daily-gen-profile">'+(opts||'<option value="">No active profiles loaded</option>')+'</select></label><label>Daily date<input id="daily-gen-date" type="date" value="'+esc(today)+'"></label><label>Passage title<input id="daily-gen-title" type="text" value="'+esc(dailyGenTitle(first,today))+'"></label><label>Daily slot<select id="daily-gen-slot"><option value="morning">07:00 AM IST — 5 Regular (Standard)</option><option value="afternoon">01:00 PM IST — 5 Regular (Standard)</option><option value="evening">07:00 PM IST — 2 Special Live (Hard)</option><option value="full" selected>Full Day Schedule (12 Passages: 5 + 5 + 2 Hard)</option></select></label></div><div class="daily-gen-meta" id="daily-gen-meta">'+esc('Language: '+meta.language+' · Duration: '+meta.durationMinutes+' min · Target: ~'+meta.targetWords+' words · Mode: '+meta.displayMode)+'</div><div class="daily-gen-actions"><button class="button button-outline" id="daily-gen-auto" type="button">Auto-Generate Passage</button><button class="button button-quiet" id="daily-gen-print" type="button">Print preview</button><button class="button button-outline" id="daily-gen-draft" type="button">Save as Draft</button><button class="button button-primary" id="daily-gen-publish" type="button">Publish Daily Passage</button><button class="button button-primary" id="daily-gen-batch" type="button">Generate &amp; Schedule Daily Batch</button></div><label style="display:grid;gap:6px;font-size:11px;font-weight:600;color:var(--ink-700,#334155)">Live Preview (Times New Roman · Justified · 1.5 line spacing)<textarea id="daily-gen-preview" class="daily-gen-preview" rows="8" placeholder="Click Auto-Generate Passage or paste passage content here…"></textarea></label><div id="daily-gen-status" class="daily-gen-status" aria-live="polite"></div></section>';}function bindDailyGenPanel(){const panel=$('#daily-gen-panel');if(!panel)return;const sel=$('#daily-gen-profile'),dateEl=$('#daily-gen-date'),titleEl=$('#daily-gen-title'),metaEl=$('#daily-gen-meta'),previewEl=$('#daily-gen-preview'),statusEl=$('#daily-gen-status'),autoBtn=$('#daily-gen-auto'),printBtn=$('#daily-gen-print'),slotEl=$('#daily-gen-slot'),batchBtn=$('#daily-gen-batch'),draftBtn=$('#daily-gen-draft'),pubBtn=$('#daily-gen-publish');const setStatus=(msg,kind='')=>{if(!statusEl)return;statusEl.textContent=msg;statusEl.className='daily-gen-status'+(kind==='error'?' is-error':kind==='ok'?' is-ok':'');};const getProfile=()=>profiles.find(p=>Number(p.id)===Number(sel.value))||null;const syncMeta=(resetTitle=false)=>{const p=getProfile(),m=dailyGenProfileMeta(p);if(metaEl)metaEl.textContent='Language: '+m.language+' · Duration: '+m.durationMinutes+' min · Target: ~'+m.targetWords+' words · Mode: '+m.displayMode;if(resetTitle&&titleEl)titleEl.value=dailyGenTitle(p,dateEl.value||dailyGenTodayIso());};sel.addEventListener('change',()=>syncMeta(true));dateEl.addEventListener('change',()=>syncMeta(true));autoBtn.addEventListener('click',()=>{const p=getProfile();if(!p){setStatus('Select an exam profile first.','error');return;}const text=buildDailyPassageText(p,dateEl.value||dailyGenTodayIso());previewEl.value=text;const wc=text.trim().split(/\s+/).filter(Boolean).length;setStatus('Generated '+wc+' words ('+text.split(/\n\n/).length+' paragraphs, tab-indented) for '+(p.name||p.code)+'.','ok');});printBtn.addEventListener('click',()=>{const content=previewEl.value.trim();if(!content){setStatus('Generate or paste a passage before printing.','error');return;}const w=window.open('','_blank');if(!w){setStatus('Pop-up blocked. Allow pop-ups to open print preview.','error');return;}w.opener=null;const p=getProfile(),m=dailyGenProfileMeta(p);w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(titleEl.value||'Daily Passage')+'</title><style>body{margin:16mm;background:#fff;color:#0F172A;font-family:"Times New Roman",Times,Georgia,serif}h1{font-size:14pt;margin:0 0 6pt}p.meta{font-size:9.5pt;color:#334155;margin:0 0 14pt;padding-bottom:6pt;border-bottom:1px solid #CBD5E1}.passage-print-body{font-family:"Times New Roman",Times,Georgia,serif;text-align:justify;line-height:1.5;font-size:11.5pt;white-space:pre-wrap;tab-size:4;word-break:break-word}@media print{body{margin:12mm}}</style></head><body><h1>'+esc(titleEl.value||'Daily Passage')+'</h1><p class="meta">'+esc(m.label+' · Date: '+(dateEl.value||dailyGenTodayIso()))+'</p><div class="passage-print-body">'+esc(previewEl.value)+'</div><script>window.onload=function(){window.print();};<\/script></body></html>');w.document.close();});const submitDaily=async(status)=>{const p=getProfile();if(!p){setStatus('Select an exam profile first.','error');return;}const title=String(titleEl.value||'').trim(),content=String(previewEl.value||'');if(!title){setStatus('Enter a passage title.','error');return;}if(content.trim().length<40){setStatus('Passage content must contain at least 40 characters.','error');return;}const m=dailyGenProfileMeta(p);draftBtn.disabled=true;pubBtn.disabled=true;setStatus(status==='published'?'Publishing daily passage…':'Saving daily passage as draft…');try{await api('/api/admin/passages',{method:'POST',admin:true,body:JSON.stringify({examId:Number(p.id),exam_id:Number(p.id),examCode:p.code,title,content,language:m.language,format:'paragraph',difficulty:'standard',status})});setStatus((status==='published'?'Published':'Saved as draft')+': "'+title+'" for '+(p.name||p.code)+'.','ok');await refreshPassageLibrary();}catch(err){setStatus(err?.message||'Failed to save daily passage.','error');}finally{draftBtn.disabled=false;pubBtn.disabled=false;}};const runDailyBatch=async()=>{const p=getProfile();if(!p){setStatus('Select an exam profile first.','error');return;}const dateStr=dateEl.value||dailyGenTodayIso(),m=dailyGenProfileMeta(p),slots=dailyGenSlotList(slotEl?slotEl.value:'full');const jobs=[];let nextNum=dailyGenNextNumber(passages,p);slots.forEach(s=>{for(let i=0;i<s.count;i++){const seq=nextNum++;jobs.push({slot:s,num:seq,title:dailyGenSlotTitle(p,dateStr,s,seq),scheduledAt:dailyGenIstToUtcIso(dateStr,s.istTime),difficulty:s.difficulty});}});const total=jobs.length;let created=0,fallbackUsed=false,failed=0;if(batchBtn)batchBtn.disabled=true;draftBtn.disabled=true;pubBtn.disabled=true;autoBtn.disabled=true;setStatus('Creating 0/'+total+' passages…');try{for(let j=0;j<jobs.length;j++){const job=jobs[j];const content=buildDailyPassageText(p,dateStr,j+1,job.difficulty);if(j===0){previewEl.value=content;titleEl.value=job.title;}const basePayload={examId:Number(p.id),exam_id:Number(p.id),examCode:p.code,title:job.title,content,language:m.language,format:'paragraph',difficulty:job.difficulty};try{await api('/api/admin/passages',{method:'POST',admin:true,body:JSON.stringify({...basePayload,status:'scheduled',scheduled_at:job.scheduledAt,scheduledAt:job.scheduledAt})});created++;}catch(e1){try{await api('/api/admin/passages',{method:'POST',admin:true,body:JSON.stringify({...basePayload,status:'draft',scheduled_at:job.scheduledAt,scheduledAt:job.scheduledAt})});created++;fallbackUsed=true;}catch(e2){failed++;}}setStatus('Created '+created+'/'+total+' passages'+(failed?' ('+failed+' failed)':'')+'…');}const note=fallbackUsed?' (saved as draft where scheduled status was rejected)':'';setStatus('Created '+created+'/'+total+' passages for '+(p.name||p.code)+' on '+dateStr+note+(failed?' — '+failed+' failed.':'.'),failed&&!created?'error':'ok');await refreshPassageLibrary();}catch(err){setStatus(err?.message||'Failed to schedule daily batch.','error');}finally{if(batchBtn)batchBtn.disabled=false;draftBtn.disabled=false;pubBtn.disabled=false;autoBtn.disabled=false;}};draftBtn.addEventListener('click',()=>submitDaily('draft'));pubBtn.addEventListener('click',()=>submitDaily('published'));if(batchBtn)batchBtn.addEventListener('click',runDailyBatch);}
