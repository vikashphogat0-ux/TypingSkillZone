import { formatPassageText, splitSourceParagraphs } from './passage-formatting.js';
import { fanOutPassageCandidates, PASSAGE_STUDIO_LIMITS } from './passage-studio-workflow.js';
import { extractPassageZip } from './passage-batch-archive.js';
import { savePassageImportDraft, loadPassageImportDraft, clearPassageImportDraft } from './passage-import-draft-store.js';
import { countKeystrokes } from '../typing-evaluator.js';
import { getAiimsCreProfile } from '../aiims-cre-config.js';
import { getAhcTypingProfile } from '../ahc-typing-config.js?v=ahc-20261228-scoring-r2';
import { getDelhiPoliceHcmProfile } from '../delhi-police-hcm-config.js';
import { getNativeExamProfile } from '../native-exam-profiles.js?v=native-ready-20261228-scoring-audit-r4';
import { getUpPoliceTypingProfile } from '../up-police-typing-config.js';
import { validateExamPassageRules } from '../passage-validation.js';

(() => {
'use strict';
const $=s=>document.querySelector(s);
const token=(()=>{try{return localStorage.getItem('tsz_admin_auth_token');}catch{return null;}})();
const draftOwnerId=(()=>{
 try{
  const part=String(token||'').split('.')[1];if(!part)return 'unknown';
  const base64=part.replace(/-/g,'+').replace(/_/g,'/');
  const payload=JSON.parse(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')));
  return String(payload.userId??payload.sub??'unknown');
 }catch{return 'unknown';}
})();
const months=['','January','February','March','April','May','June','July','August','September','October','November','December'];
const names={normal:'Normal English',continuous:'Continuous',paragraph:'Para format',tabbed:'Tab & Para',linebreak:'Enter / line break',custom:'Custom'};
const defaults={paragraphSpacing:16,paragraphSeparator:'double',lineSpacing:1.9,tabWidth:8,textAlign:'left',indentation:0,fontSize:16,fontFamily:'auto',containerWidth:1180};
const passageFontStacks={auto:'auto','times-new-roman':'"Times New Roman",Times,serif','ibm-plex-mono':'"IBM Plex Mono",monospace',arial:'Arial,sans-serif','courier-new':'"Courier New",monospace','noto-sans-devanagari':'"Noto Sans Devanagari",Mangal,sans-serif',mangal:'Mangal,"Noto Sans Devanagari",sans-serif'};
function resolvePassageFont(language,choice='auto'){
 if(choice&&choice!=='auto'&&passageFontStacks[choice])return passageFontStacks[choice];
 return /hindi|devanagari/i.test(String(language||''))?passageFontStacks['noto-sans-devanagari']:passageFontStacks['ibm-plex-mono'];
}
const MAX_SOURCE_FILES=PASSAGE_STUDIO_LIMITS.sourceFiles,MAX_PASSAGE_CANDIDATES=PASSAGE_STUDIO_LIMITS.sourcePassages,IMPORT_BATCH_SIZE=PASSAGE_STUDIO_LIMITS.passagesPerImportChunk;
let exams=[],passages=[],queue=[],activeIndex=-1,editing=null,sourceApproved=false,sourceReason='',selected=new Set(),assignPassageIds=[],targets=[],parser=null,nextNumberHint=1,importBatchId=null;
const selectedProfileIds=new Set(),nextNumberByExam=new Map();
const secureId=()=>{
 if(crypto.randomUUID)return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
 return hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
};
const ensureImportIdentity=items=>{
 if(!importBatchId)importBatchId=secureId();
 items.forEach(item=>{if(!item.clientFileId&&!item.error)item.clientFileId=secureId();});
};
const persistImportDraft=async()=>{
 if(!queue.length){importBatchId=null;await clearPassageImportDraft(draftOwnerId);return;}
 ensureImportIdentity(queue);
 await savePassageImportDraft(importBatchId,queue,draftOwnerId);
};
async function restoreImportDraft(){
 const draft=await loadPassageImportDraft(draftOwnerId);
 if(!draft?.queue?.length)return;
 queue=draft.queue;
 queue.filter(item=>item.targetExamId!=null&&!item.error).forEach(item=>selectedProfileIds.add(String(item.targetExamId)));
 if(!draft.batchId){importBatchId=null;updateQueue();return;}
 importBatchId=draft.batchId;
 try{
  const status=await api('/api/admin/passages/import-batches/'+encodeURIComponent(importBatchId));
  const checkpoints=new Map((status.files||[]).map(file=>[file.client_file_id,file]));
  queue=queue.filter(item=>{
   const saved=checkpoints.get(item.clientFileId);
   if(!saved)return true;
   if(['imported','skipped'].includes(saved.status))return false;
   if(saved.status==='failed'){item.serverError=saved.error_message||'Previous attempt failed; review and retry.';item.status='Needs review';}
   return true;
  });
  if(!queue.length){importBatchId=null;await clearPassageImportDraft(draftOwnerId);}
  else await persistImportDraft();
  updateQueue();renderDestinationProfiles();
  if(queue.length)msg('Recovered '+queue.filter(item=>!item.error).length+' pending passage candidate(s) from the previous session. Already-imported candidates were removed from the retry queue.','success');
 }catch(error){
  updateQueue();
  msg('Local import queue restored. Server checkpoint status could not be refreshed yet; retrying will remain protected by the batch ID. '+error?.message,'warning');
 }
}
const currentItem=()=>activeIndex>=0?queue[activeIndex]:null;
const currentExam=()=>exams.find(e=>String(e.id)===$('#passage-exam').value);
function profileCategory(exam){const code=String(exam.code||'').toUpperCase();if(code.startsWith('AIIMS_CRE_'))return 'AIIMS CRE';if(code.startsWith('AHC_'))return 'Allahabad High Court';if(code.startsWith('CAPF_'))return 'CAPF HCM';if(code.startsWith('DELHI_POLICE_HCM_'))return 'Delhi Police HCM';if(code.startsWith('SSC_'))return 'SSC';if(code.startsWith('RRB_'))return 'RRB NTPC';if(code.startsWith('UP_POLICE_'))return 'UP Police';return 'Other approved profiles';}
function renderDestinationProfiles(){
 const root=$('#passage-profile-categories');if(!root)return;const expandedCategories=new Set([...root.querySelectorAll('details[open]')].map(section=>section.dataset.category));const active=exams.filter(exam=>String(exam.status||'').toLowerCase()==='active');const categories=new Map();
 active.forEach(exam=>{const category=profileCategory(exam);if(!categories.has(category))categories.set(category,[]);categories.get(category).push(exam);});root.replaceChildren();
 for(const [category,items] of categories){const section=document.createElement('details');section.className='profile-category';section.dataset.category=category;section.open=expandedCategories.has(category);const summary=document.createElement('summary');summary.textContent=category+' · '+items.length+' profiles';section.append(summary);const list=document.createElement('div');list.className='profile-category-list';
  items.forEach(exam=>{const label=document.createElement('label');label.className='profile-option';const input=document.createElement('input');input.type='checkbox';input.value=String(exam.id);input.checked=selectedProfileIds.has(String(exam.id));input.disabled=queue.length>0;
   input.addEventListener('change',()=>{if(input.checked)selectedProfileIds.add(String(exam.id));else selectedProfileIds.delete(String(exam.id));const chosen=exams.filter(item=>selectedProfileIds.has(String(item.id)));const languages=new Set(chosen.map(item=>String(item.language||'').trim().toLowerCase()));if(chosen.length>PASSAGE_STUDIO_LIMITS.profiles||languages.size>1){selectedProfileIds.delete(String(exam.id));input.checked=false;msg(chosen.length>PASSAGE_STUDIO_LIMITS.profiles?'Select no more than '+PASSAGE_STUDIO_LIMITS.profiles+' profiles per import.':'Select profiles of one language per upload. English and Hindi passages must be imported separately.','error');}else msg(chosen.length+' destination profile(s) selected. One upload will be formatted independently for each profile.','info');renderDestinationProfiles();});
   const text=document.createElement('span');text.textContent=exam.name+' · '+exam.code+' · '+exam.language;label.append(input,text);list.append(label);});section.append(list);root.append(section);}
 const status=$('#passage-profile-selection-summary');if(status)status.textContent=selectedProfileIds.size?selectedProfileIds.size+' profile(s) selected':'Select one or more active profiles';
}
function applyProfileFontRule(){
 const exam=currentExam(),aiims=getAiimsCreProfile(exam),ahc=getAhcTypingProfile(exam),delhiHcm=getDelhiPoliceHcmProfile(exam),upPolice=getUpPoliceTypingProfile(exam),native=getNativeExamProfile(exam),select=$('#format-font-family');
 const allowedFormats=native?.passageFormats||aiims?.passageFormats||ahc?.passageFormats||delhiHcm?.passageFormats||upPolice?.passageFormats;
 const formatInputs=[...document.querySelectorAll('input[name="passage-format"]')];
 if(allowedFormats?.length){
  if(!allowedFormats.includes(format()))radio(allowedFormats[0]);
  formatInputs.forEach(input=>{input.disabled=!allowedFormats.includes(input.value);});
 }else formatInputs.forEach(input=>{input.disabled=false;});
 if(!select)return;
 let allowed=null,defaultFont='auto',locked=false;
 if(ahc){allowed=ahc.language==='Hindi'?['mangal']:['auto'];defaultFont=ahc.language==='Hindi'?'mangal':'auto';locked=ahc.language==='Hindi';}
 else if(aiims?.language==='Hindi'){allowed=['mangal'];defaultFont='mangal';locked=true;}
 else if(delhiHcm){allowed=delhiHcm.fontFamilyOptions||['auto'];defaultFont=delhiHcm.defaultFontFamily||allowed[0];locked=delhiHcm.fontFamilyLocked===true;}
 else if(native?.family==='CAPF'){allowed=native.fontFamilyOptions||['times-new-roman'];defaultFont=native.defaultFontFamily||allowed[0];locked=native.fontFamilyLocked===true;}
 else{select.disabled=false;if(['mangal','times-new-roman'].includes(select.value))select.value='auto';return;}
 const existing=currentItem()?.config?.fontFamily||select.value;
 const fontFamily=allowed.includes(existing)?existing:defaultFont;
 select.value=fontFamily;select.disabled=locked;
 if(currentItem()&&!currentItem().error){
  const current=currentItem().config?.fontFamily;
  currentItem().config={...(currentItem().config||defaults),fontFamily:allowed.includes(current)?current:fontFamily};
 }
}
const textSource=()=>$('#passage-source-content').value||'';
const examText=()=>$('#passage-content').value||'';
const format=()=>document.querySelector('input[name="passage-format"]:checked')?.value||'continuous';
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const metrics=t=>({words:(String(t||'').match(/\S+/gu)||[]).length,chars:Array.from(String(t||'')).length,paragraphs:String(t||'').split(/\n+/u).filter(x=>x.trim()).length,tabs:(String(t||'').match(/\t/g)||[]).length});
const msg=(text,kind='info')=>{const n=$('#passage-message');n.textContent=text;n.dataset.kind=kind;n.hidden=!text;};
const busy=v=>{$('#studio-save-state').textContent=v;};
const clearAdminSession=()=>{
 ['tsz_admin_authenticated','tsz_admin_auth_token','tsz_admin_user_name','tsz_admin_user_email'].forEach(key=>{try{localStorage.removeItem(key);}catch{}});
};
const redirectToAdminLogin=()=>{
 clearAdminSession();
 location.replace('/admin/login?redirect='+encodeURIComponent(location.pathname+location.search));
};
const api=async(url,options={})=>{
 const response=await fetch(url,{...options,cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(response.status===401||response.status===403){
  redirectToAdminLogin();
  const error=new Error('Administrator session is no longer valid.');error.status=response.status;throw error;
 }
 if(!response.ok){const error=new Error(data.error||'Request failed');error.status=response.status;throw error;}
 return data;
};
const getParser=async()=>parser||(parser=await import('/src/components/passage-parser/passage-extractors.js'));
const ext=n=>String(n||'').split('.').pop().toLowerCase();
const fileHash=async file=>{const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');};
const bytes=n=>n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';

function detectFormat(text){
 const raw=String(text||'').replace(/\r\n?/g,'\n').trim();
 const paragraphs=splitSourceParagraphs(raw);
 const tabs=(raw.match(/\t/g)||[]).length;
 const detected=tabs?'tabbed':paragraphs.length>=5?'paragraph':paragraphs.length>=2?'normal':raw.includes('\n')?'normal':'continuous';
 return {lines:raw?raw.split('\n').length:0,paragraphs:paragraphs.length,tabs,format:detected};
}
function nextPassageNumber(){
 const examId=Number($('#passage-exam').value||0),known=nextNumberByExam.get(examId);
 if(Number.isSafeInteger(known)&&known>0)return known;
 if(Number.isSafeInteger(nextNumberHint)&&nextNumberHint>0)return nextNumberHint;
 const existing=passages.filter(p=>Number(p.exam_id)===examId).map(p=>Number(p.passage_number)||0);
 return Math.max(0,...existing)+1;
}
async function refreshNextNumber(){
 const exam=currentExam();
 if(!exam){nextNumberHint=1;return;}
 try{
  const data=await api('/api/admin/passages/next-number?examId='+encodeURIComponent(exam.id));
  nextNumberHint=Number(data.nextNumber)||1;nextNumberByExam.set(Number(exam.id),nextNumberHint);
 }catch(error){
  const existing=passages.filter(p=>Number(p.exam_id)===Number(exam.id)).map(p=>Number(p.passage_number)||0);
  nextNumberHint=Math.max(0,...existing)+1;nextNumberByExam.set(Number(exam.id),nextNumberHint);
  refreshTitle();
  msg('Next passage number preview is based on the currently loaded library. Saving still uses the database sequence.','warning');
  return false;
 }
 refreshTitle();
 return true;
}
function previewPassageNumber(index=activeIndex){
 const item=index<0?null:queue[index],examId=Number(item?.targetExamId||currentExam()?.id||0);
 const manualFirst=currentItem()&&Number(currentItem().targetExamId)===examId?Number($('#passage-number').value):0;
 const first=manualFirst||nextNumberByExam.get(examId)||nextPassageNumber();
 const preceding=index<0?0:queue.slice(0,index).filter(candidate=>!candidate.error&&Number(candidate.targetExamId)===examId).length;
 return first+preceding;
}
function generatedPassageTitle(number){
 const exam=currentExam();
 return String(exam?.name||'Examination').trim()+' - Passage '+String(number).padStart(2,'0');
}
function refreshTitle(){
 const automatic=$('#passage-title-auto').checked;
 $('#passage-title').readOnly=automatic;
 if(automatic){
  $('#passage-title').value=generatedPassageTitle(previewPassageNumber());
  if(currentItem()){currentItem().titleMode='auto';currentItem().title=$('#passage-title').value;}
 }else if(currentItem()){
  currentItem().titleMode='manual';currentItem().title=$('#passage-title').value.trim();
 }
 renderPreview();validate();
}
function renderStructuredReview(item){
 const panel=$('#structured-review-panel'),list=$('#structured-block-list');
 list.replaceChildren();
 const blocks=Array.isArray(item?.structuredBlocks)?item.structuredBlocks:[];
 panel.hidden=!blocks.length;
 if(!blocks.length)return;
 const included=blocks.filter(block=>block.includeInPassage!==false).length;
 $('#structured-block-summary').textContent=blocks.length+' blocks detected · '+included+' included in typing text';
 blocks.forEach((block,index)=>{
  const row=document.createElement('div');row.className='structured-block-row';
  const control=document.createElement('label');control.className='structured-block-control';
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=block.includeInPassage!==false;
  checkbox.setAttribute('aria-label','Include '+block.type+' block '+(index+1)+' in passage');
  checkbox.addEventListener('change',()=>{
   block.includeInPassage=checkbox.checked;
   const next=parser?.composePassageBlocks?parser.composePassageBlocks(blocks):blocks.filter(x=>x.includeInPassage!==false).map(x=>x.text).join('\n\n');
   item.examContent=applyFormatToText(next,item.format||format());
   if(currentItem()===item){$('#passage-content').value=item.examContent;renderMetrics();renderPreview();}
   renderStructuredReview(item);
  });
  const type=document.createElement('span');type.className='structured-block-type';type.textContent=String(block.type||'paragraph').replace(/-/g,' ');
  const body=document.createElement('span');body.className='structured-block-text';body.textContent=block.text;
  const confidence=document.createElement('small');confidence.className='structured-block-confidence';
  confidence.textContent=(block.page?'Page '+block.page+' · ':'')+Math.round(Number(block.confidence||0.8)*100)+'% confidence';
  control.append(checkbox,type);row.append(control,body,confidence);list.append(row);
 });
}
function config(){
 return {
  paragraphSpacing:Math.min(48,Math.max(0,Number($('#format-paragraph-spacing').value||16))),
  paragraphSeparator:$('#format-paragraph-separator').value==='single'?'single':'double',
  lineSpacing:Math.min(3,Math.max(1,Number($('#format-line-spacing').value||1.7))),
  tabWidth:Math.min(16,Math.max(2,Number($('#format-tab-width').value||8))),
  textAlign:$('#format-alignment').value,
  indentation:Math.min(80,Math.max(0,Number($('#format-indentation').value||0))),
  fontSize:Math.min(24,Math.max(10,Number($('#format-font-size').value||16))),
  fontFamily:passageFontStacks[$('#format-font-family').value]?$('#format-font-family').value:'auto',
  containerWidth:Math.min(1200,Math.max(480,Number($('#format-container-width').value||920)))
 };
}
function setConfig(value={}){
 const c={...defaults,...value};
 $('#format-paragraph-spacing').value=c.paragraphSpacing;$('#format-paragraph-separator').value=c.paragraphSeparator||'double';$('#format-line-spacing').value=c.lineSpacing;
 $('#format-tab-width').value=c.tabWidth;$('#format-alignment').value=c.textAlign;
 $('#format-indentation').value=c.indentation;$('#format-font-size').value=c.fontSize;$('#format-font-family').value=passageFontStacks[c.fontFamily]?c.fontFamily:'auto';
 $('#format-container-width').value=c.containerWidth;
}
function applyFormatToText(source,selectedFormat,selectedConfig=config()){
 return formatPassageText(source,selectedFormat,selectedConfig);
}
function radio(v){const node=document.querySelector('input[name="passage-format"][value="'+v+'"]');if(node)node.checked=true;}
function applyExamFormatRules(){
 const aiims=getAiimsCreProfile(currentExam()),ahc=getAhcTypingProfile(currentExam());
 const allowed=aiims?.passageFormats||ahc?.passageFormats||null;
 document.querySelectorAll('input[name="passage-format"]').forEach(input=>{
  const choice=input.closest('.format-choice');
  const isAllowed=!allowed||allowed.includes(input.value);
  input.disabled=!isAllowed;
  if(choice){choice.hidden=!isAllowed;choice.style.display=isAllowed?'':'none';}
 });
 if(allowed&&!allowed.includes(format())){
  const preferred=allowed.includes('paragraph')?'paragraph':allowed[0];
  if(preferred){
   radio(preferred);
   if(textSource().trim())$('#passage-content').value=applyFormatToText(textSource(),preferred);
   if(currentItem()){currentItem().format=preferred;currentItem().examContent=$('#passage-content').value;}
  }
 }
}
function updateSourceLock(){
 $('#passage-source-content').readOnly=!sourceApproved;
 $('#source-lock-state').textContent=sourceApproved?'Editing approved':'Read-only';
 $('#source-lock-state').classList.toggle('state-chip--locked',!sourceApproved);
 $('#source-lock-state').classList.toggle('state-chip--editable',sourceApproved);
}
function setSourceMeta(item){
 const m=metrics(item?.sourceContent??textSource());
 $('#source-meta').textContent=item?[item.filename,item.sourceFormat?.toUpperCase(),bytes(item.size||0),m.paragraphs+' paragraphs',m.tabs+' tabs'].join(' · '):'Manual entry · Extracted source text';
}
function setStep(n){document.querySelectorAll('.workflow-step').forEach(x=>x.classList.toggle('is-current',Number(x.dataset.step)===n));}

function renderMetrics(){
 const m=metrics(examText());
 $('#passage-word-count').textContent=m.words+' words';
 $('#passage-char-count').textContent=m.chars+' characters';
 $('#passage-paragraph-count').textContent=m.paragraphs+' paragraphs';
 $('#passage-tab-count').textContent=m.tabs+' tabs';
 if(currentItem()){currentItem().sourceContent=textSource();currentItem().examContent=examText();currentItem().title=$('#passage-title').value.trim();currentItem().format=format();currentItem().config=config();}
 validate();
}
function renderPreview(){
 const c=config(),f=format(),source=examText(),body=$('#exam-paper-body');
 body.replaceChildren();
 body.dataset.format=f;
 const paragraphMode=['normal','paragraph','tabbed','custom'].includes(f);
 const segments=paragraphMode?source.split(/\n+/u).filter(segment=>segment.trim()):[source];
 segments.forEach((segment,index)=>{
  const p=document.createElement('p');
  p.className='exam-preview-paragraph';
  p.textContent=segment;
  p.style.margin='0 0 '+(['paragraph','tabbed','custom'].includes(f)?c.paragraphSpacing:0)+'px';
  p.style.textIndent=(['paragraph','custom'].includes(f)?c.indentation:0)+'px';
  body.append(p);
 });
 body.style.whiteSpace='pre-wrap';
 body.style.fontSize=c.fontSize+'px';
 body.style.lineHeight=String(c.lineSpacing);
 body.style.textAlign=c.textAlign;
 body.style.tabSize=String(c.tabWidth);
 body.style.maxWidth=c.containerWidth+'px';
 body.style.fontFamily=resolvePassageFont($('#passage-language').value,c.fontFamily);
 $('#exam-paper').style.maxWidth=c.containerWidth+'px';
 $('#exam-paper-title').textContent=$('#passage-title').value.trim()||'Passage title preview';
 $('#exam-paper-brand-exam').textContent=(currentExam()?.name||'Select an examination')+' · '+($('#passage-language').value||'Language not set').toUpperCase();
 const ahcProfile=getAhcTypingProfile(currentExam()),inputMode=ahcProfile?.inputMode||currentExam()?.input_mode||'paper-to-screen',modeLabel=String(inputMode).toLowerCase()==='screen-to-screen'?'SCREEN TO SCREEN':'PAPER TO SCREEN';
 $('#preview-input-mode').textContent=modeLabel.replaceAll(' ','-');$('#exam-paper-input-mode').textContent=modeLabel;
 $('#exam-paper-record-id').textContent=editing?'PASSAGE RECORD ID · '+editing.id:'PASSAGE NUMBER · '+String(previewPassageNumber()).padStart(2,'0')+' · ID ASSIGNED ON SAVE';
 const paperMetrics=metrics(source);$('#exam-paper-word-count').textContent=paperMetrics.words;$('#exam-paper-character-count').textContent=paperMetrics.chars;
 $('#preview-exam-name').textContent=currentExam()?.name||'Select an examination';
 $('#preview-format-label').textContent=(names[f]||'Custom')+' format';
 const m=metrics(source);$('#preview-metrics').textContent=m.words+' words · '+m.chars+' characters · '+m.paragraphs+' paragraphs';
}
function updateExamGuidance(){
 const node=$('#aiims-profile-guidance'),exam=currentExam(),aiims=getAiimsCreProfile(exam),ahc=getAhcTypingProfile(exam),delhiHcm=getDelhiPoliceHcmProfile(exam),upPolice=getUpPoliceTypingProfile(exam),native=getNativeExamProfile(exam);
 node.replaceChildren();
 if(!aiims&&!ahc&&!delhiHcm&&!upPolice&&!native){node.hidden=true;return;}
 let lines=[],headingText='',valid=false,progressText='';
 if(aiims){
  const strokes=countKeystrokes(examText());
  lines=['Duration: '+(aiims.durationSeconds/60)+' minutes','Minimum examination-text keystrokes: '+aiims.minimumKeystrokes.toLocaleString('en-IN'),aiims.minimumNetWpm===null?'Net WPM gate: Not specified for this profile':'Minimum net speed: '+aiims.minimumNetWpm+' WPM','Allowed passage formats: '+aiims.passageFormats.join(' / '),aiims.keyboardOptions.length?'Keyboard options: '+aiims.keyboardOptions.join('; '):'Language: '+aiims.language];
  headingText='AIIMS CRE timed-practice requirements';
  progressText='Current examination text: '+strokes.toLocaleString('en-IN')+' / '+aiims.minimumKeystrokes.toLocaleString('en-IN')+' keystrokes';
  valid=strokes>=aiims.minimumKeystrokes&&aiims.passageFormats.includes(format());
 } else if(ahc){
  const words=metrics(examText()).words;
  lines=['Duration: '+(ahc.durationSeconds/60)+' minutes','Target passage: at least '+ahc.targetWords+' words','Minimum net speed: '+ahc.minimumNetWpm+' WPM','Marks: '+ahc.maximumMarks+' total; minimum '+ahc.minimumMarks,'Allowed formats: '+ahc.passageFormats.join(' / '),'Word deduction: '+ahc.maximumMarks+' / actual passage words per wrong or omitted word','Interface: screen-to-screen; no highlighting; manual scroll; Backspace enabled',ahc.keyboardOptions.length?'Hindi keyboard: Mangal Inscript only; passage font: Mangal Unicode':'English keyboard: no AHC-specific layout configured'];
  if(ahc.shorthandComponent?.status==='pending')lines.push('Stenographer shorthand: separate 50-mark component pending its own rules');
  headingText='TypingSkillZone AHC timed-practice requirements';
  progressText='Current examination text: '+words.toLocaleString('en-IN')+' / '+ahc.targetWords.toLocaleString('en-IN')+' words';
  valid=words>=ahc.targetWords&&ahc.passageFormats.includes(format())&&(!ahc.keyboardOptions.length||String(exam?.keyboard||'').includes('Mangal Inscript'));
 } else if(delhiHcm){
  const words=metrics(examText()).words,strokes=countKeystrokes(examText());
  lines=['Duration: 10 minutes','Minimum passage: '+delhiHcm.minimumWords+' words and '+delhiHcm.minimumKeystrokes.toLocaleString('en-IN')+' text units','Minimum speed: '+delhiHcm.minimumNetWpm+' WPM','Marks: '+delhiHcm.maximumMarks+' total; minimum '+delhiHcm.minimumMarks,'Input mode: paper-to-screen','Backspace and early retyping: enabled','Keyboard options: '+(delhiHcm.keyboardOptions.length?delhiHcm.keyboardOptions.join(' / '):'English QWERTY'),'Passage font: '+delhiHcm.fontFamilyOptions.map(font=>passageFontLabels[font]||font).join(' / ')+'; default '+(passageFontLabels[delhiHcm.defaultFontFamily]||delhiHcm.defaultFontFamily)];
  headingText='Delhi Police HCM timed-practice requirements';
  progressText='Current examination text: '+words.toLocaleString('en-IN')+' words · '+strokes.toLocaleString('en-IN')+' text units';
  valid=!validateDelhiPoliceHcmPassage(exam,examText());
 } else if(upPolice){
  const words=metrics(examText()).words;
  lines=['Duration: '+(upPolice.durationSeconds/60)+' minutes','Approximate passage target: '+upPolice.targetWords+' words (not a hard gate)','Minimum net speed: '+upPolice.minimumNetWpm+' WPM','Accuracy threshold: '+upPolice.accuracyThreshold+'%','Allowed formats: '+upPolice.passageFormats.join(' / '),upPolice.keyboardOptions.length?'Keyboard options: '+upPolice.keyboardOptions.join('; '):'English keyboard: QWERTY','Interface: '+upPolice.inputModeStatus,'Backspace: '+upPolice.backspaceStatus];
  headingText='UP Police timed-practice requirements';
  progressText='Current examination text: '+words.toLocaleString('en-IN')+' words';
  valid=!validateUpPoliceTypingPassage(exam,examText(),format());
 } else {
  const words=metrics(examText()).words,duration=Number(native.durationSeconds||0),speed=native.minimumNetWpm??native.minimumWpm;
  lines.push(duration>0?'Duration: '+(duration/60)+' minutes':'Duration: not verified');
  if(native.passageWordTarget)lines.push('Approximate passage target: '+native.passageWordTarget+' words (not a hard gate)');
  if(speed!==null&&speed!==undefined)lines.push('Minimum speed: '+speed+' WPM');
  lines.push('Allowed formats: '+(native.passageFormats||[]).join(' / '));
  if(native.keyboardOptions?.length)lines.push('Keyboard options: '+native.keyboardOptions.join('; '));
  if(native.fontFamilyOptions?.length)lines.push('Passage font: '+native.fontFamilyOptions.map(font=>passageFontLabels[font]||font).join(' / ')+'; default '+(passageFontLabels[native.defaultFontFamily]||native.defaultFontFamily)+(native.fontFamilyLocked?' (locked)':''));
  if(native.inputModeOptions?.length)lines.push('Input modes: '+native.inputModeOptions.join(' / '));
  if(native.backspaceRule)lines.push('Backspace: '+native.backspaceRule);
  headingText=native.name+' passage requirements';
  progressText='Current examination text: '+words.toLocaleString('en-IN')+' words';
  valid=!validateNativeExamPassage(exam,examText(),format());
 }
 valid=Boolean(exam)&&!validateExamPassageRules(exam,examText(),format(),currentItem()?.formatterConfig||defaults);
 const heading=document.createElement('strong');heading.textContent=headingText;
 const detail=document.createElement('span');detail.textContent=lines.join(' · ');
 const progress=document.createElement('small');progress.textContent=progressText;
 node.append(heading,detail,progress);node.hidden=false;node.dataset.valid=String(valid);
}
function validate(){
 const errors=[],warnings=[],exam=currentExam(),source=textSource(),content=examText();
 if(!exam)errors.push('Select an examination profile.');
 if($('#passage-title').value.trim().length<2)errors.push('Enter a passage title.');
 if(source.trim().length<40)errors.push('Original Source must contain at least 40 characters.');
 if(content.trim().length<40)errors.push('Examination Text must contain at least 40 characters.');
 if(exam&&String($('#passage-language').value).toLowerCase()!==String(exam.language).toLowerCase())errors.push('Passage language must match the examination.');
 const profileError=exam?validateExamPassageRules(exam,content,format(),currentItem()?.formatterConfig||defaults):null;
 if(profileError)errors.push(profileError);
 if(format()==='tabbed'){
  const paragraphs=content.split(/\n+/u).filter(paragraph=>paragraph.trim());
  if(!paragraphs.length||!paragraphs.every(paragraph=>paragraph.startsWith('\t')))warnings.push('Tab & Para is selected, but every paragraph must begin with an actual Tab character. Apply the formatter.');
 }
 if(['normal','paragraph','tabbed'].includes(format())&&metrics(content).paragraphs<2)warnings.push('The selected paragraph format contains fewer than two paragraphs.');
 if(format()==='continuous'&&/[\t\n]/.test(content))warnings.push('Continuous format still contains tabs or line breaks. Apply the formatter to normalize them.');
 const list=$('#validation-list');list.replaceChildren();
 [...errors.map(x=>['!','is-error',x]),...warnings.map(x=>['△','is-warning',x])].forEach(([icon,kind,label])=>{
  const row=document.createElement('div');row.className='validation-item '+kind;
  const i=document.createElement('span');i.textContent=icon;const t=document.createElement('span');t.textContent=label;row.append(i,t);list.append(row);
 });
 if(!errors.length&&!warnings.length){const row=document.createElement('div');row.className='validation-item is-valid';row.innerHTML='<span>✓</span><span>Content, source, language and metadata validation passed.</span>';list.append(row);}
 updateExamGuidance();
 const state=$('#validation-state');state.textContent=errors.length?errors.length+' errors':warnings.length?warnings.length+' warnings':'Ready';
 state.className='state-chip '+(errors.length?'state-chip--pending':'state-chip--editable');
 return errors.length===0;
}
function formatNow(){
 const source=currentItem()?String(currentItem().examContent||examText()):textSource();
 if(!source.trim()){msg('Upload a file or enter source text before formatting.','error');return;}
 $('#passage-content').value=applyFormatToText(source,format());
 if(currentItem())currentItem().examContent=examText();
 renderMetrics();renderPreview();msg((names[format()]||'Custom')+' format applied to Examination Text. Original Source is unchanged.','success');setStep(3);
}
function updateQueue(){
 const root=$('#upload-queue');root.replaceChildren();
 const sourceFiles=new Set(queue.map(item=>item.sourceBatchId||item.filename).filter(Boolean)).size;
 $('#queue-count').textContent=queue.length+' passage candidates · '+sourceFiles+' files';
 $('#release-queue-summary').textContent=queue.length?queue.length+' passage candidate(s) from '+sourceFiles+' source file(s) ready to save':editing?'Editing passage #'+editing.passage_number:'No passage candidates queued';
 if(!queue.length){root.innerHTML='<div class="queue-empty"><span>▤</span><strong>No source files yet</strong><small>Choose one or more files to start.</small></div>';return;}
 queue.forEach((f,i)=>{
  const row=document.createElement('div');row.className='queue-file'+(i===activeIndex?' is-active':'');
  const icon=document.createElement('span');icon.className='queue-file-icon';icon.textContent=ext(f.filename).slice(0,4).toUpperCase();
  const main=document.createElement('div');main.className='queue-file-main';
  const name=document.createElement('strong');name.textContent=f.filename+(f.segmentCount>1?' · Candidate '+(f.segmentIndex+1)+'/'+f.segmentCount:'');
  const info=document.createElement('small');
  const number=previewPassageNumber(i);
  const title=f.titleMode==='manual'?(f.title||f.segmentLabel):generatedPassageTitle(number);
  const sourceMeta=f.csvMetadata||{};
  info.textContent=f.error||f.serverError||([f.profileMappingError||'', 'Assigned #'+number,title,sourceMeta.sourcePassageNumber?'CSV no. '+sourceMeta.sourcePassageNumber:'',sourceMeta.language||'',metrics(f.examContent||'').words+' words',f.status].filter(Boolean).join(' · '));
  const preview=document.createElement('span');preview.className='queue-file-preview';
  const excerpt=String(f.examContent||'').replace(/\s+/gu,' ').trim();
  preview.textContent=excerpt?(excerpt.length>190?excerpt.slice(0,190)+'…':excerpt):'No passage preview available';
  main.append(name,info,preview);
  const assignment=document.createElement('span');assignment.className='queue-profile-label';
  const assigned=exams.find(exam=>Number(exam.id)===Number(f.targetExamId));assignment.textContent=assigned?assigned.name+' · '+assigned.language:'Profile not assigned';
  const state=document.createElement('span');state.className='queue-file-status'+(f.error?' is-error':f.serverError?' is-warning':'');state.textContent=f.error?'Error':f.serverError?'Review':'Ready';
  const open=document.createElement('button');open.type='button';open.textContent='Open';open.addEventListener('click',()=>selectQueue(i));
  const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove file');
  remove.addEventListener('click',()=>{queue.splice(i,1);if(activeIndex>=queue.length)activeIndex=queue.length-1;if(activeIndex>=0)selectQueue(activeIndex);else clearEditor(false);updateQueue();renderDestinationProfiles();persistImportDraft().catch(error=>msg('Local recovery save failed: '+error?.message,'warning'));});
  row.append(icon,main,assignment,state,open,remove);root.append(row);
 });
}
async function queueFiles(fileList){
 let files=[...fileList];if(!files.length)return;
 if(queue.length)throw new Error('Finish or clear the current import before starting another source upload.');
 if(files.length!==1)throw new Error('Upload one source file or one ZIP archive per batch.');
 if(!selectedProfileIds.size)throw new Error('Select at least one active destination profile before uploading.');
 const selectedProfiles=exams.filter(exam=>selectedProfileIds.has(String(exam.id)));
 if(new Set(selectedProfiles.map(exam=>String(exam.language||'').trim().toLowerCase())).size!==1)throw new Error('Select destination profiles in one language per upload.');
 const zipFiles=files.filter(file=>/\.zip$/i.test(file.name));
 let expandedBytes=0,archiveBytes=0;
 for(const archive of zipFiles){
  archiveBytes+=archive.size;
  if(archiveBytes>PASSAGE_STUDIO_LIMITS.archiveBytes)throw new Error('ZIP archive exceeds the 50 MB limit.');
  const expanded=await extractPassageZip(archive);expandedBytes+=expanded.expandedBytes;
  if(expandedBytes>PASSAGE_STUDIO_LIMITS.expandedBytes)throw new Error('Expanded ZIP contents exceed 200 MB.');
  files.push(...expanded.files);
 }
 files=files.filter(file=>!/\.zip$/i.test(file.name));
 if(files.length>PASSAGE_STUDIO_LIMITS.sourceFiles)throw new Error('A ZIP may contain no more than '+PASSAGE_STUDIO_LIMITS.sourceFiles+' extracted source files.');
 if(expandedBytes>PASSAGE_STUDIO_LIMITS.expandedBytes)throw new Error('Expanded ZIP contents exceed 200 MB.');
 if(!files.length)throw new Error('No supported source files were found in the selected ZIP archive(s).');
 const existingSources=new Set(queue.map(item=>item.sourceBatchId||item.filename).filter(Boolean));
 if(existingSources.size+files.length>MAX_SOURCE_FILES){msg('Upload one source file or one ZIP archive per import batch.','error');return;}
 const extract=await getParser();
 for(const file of files){
  const sourceBatchId=crypto.randomUUID?.()||'batch-'+Date.now()+'-'+Math.random().toString(36).slice(2);
  if(file.size>PASSAGE_STUDIO_LIMITS.fileBytes){queue.push({filename:file.name,sourceBatchId,size:file.size,error:'Exceeds the 8 MB per-file limit',sourceContent:'',status:'Rejected'});continue;}
  busy('Extracting '+file.name);msg('Extracting '+file.name+' locally in the browser…');
  try{
   const parsed=await extract.extractPassageFile(file);
   const structuredBlocks=parsed.structuredBlocks||[];
   const segments=extract.splitPassageBlocks?extract.splitPassageBlocks(structuredBlocks):[{label:'',title:'',blocks:structuredBlocks}];
   if(queue.filter(item=>!item.error).length+segments.length>MAX_PASSAGE_CANDIDATES)throw new Error('This source exceeds '+MAX_PASSAGE_CANDIDATES+' extracted passage candidates. Split the source into smaller uploads.');
   const digest=await fileHash(file);
   for(let segmentIndex=0;segmentIndex<segments.length;segmentIndex+=1){
    const segment=segments[segmentIndex],blocks=segment.blocks||structuredBlocks;
    const composedSource=segments.length===1&&!segment.label
      ? parsed.sourceContent
      : (extract.composePassageBlocks?extract.composePassageBlocks(blocks,{includeExcluded:true}):blocks.map(block=>block.text).join('\n\n'));
    const composedBody=extract.composePassageBlocks
      ? extract.composePassageBlocks(blocks)
      : blocks.filter(block=>block.includeInPassage!==false).map(block=>block.text).join('\n\n');
    const itemText=composedBody.trim()||composedSource;
    if(itemText.trim().length<40){
     queue.push({filename:file.name,sourceBatchId,segmentIndex,segmentCount:segments.length,size:file.size,error:'Detected candidate has less than 40 characters of passage text. Review the source headings or remove this candidate.',sourceContent:composedSource,status:'Needs review'});
     continue;
    }
    const detected=detectFormat(itemText);
    const detectedTitle=String(segment.title||'').trim();
    const item={clientFileId:secureId(),filename:file.relativePath||file.name,sourceBatchId,segmentIndex,segmentCount:segments.length,size:file.size,targetExamId:null,mimeType:parsed.mimeType,sourceFormat:parsed.sourceFormat,sourceContent:composedSource,passageText:itemText,structuredBlocks:blocks,titleMode:detectedTitle?'manual':'auto',title:detectedTitle,segmentLabel:detectedTitle,format:detected.format,config:{...defaults,fontFamily:'auto'},examContent:applyFormatToText(itemText,detected.format,defaults),csvMetadata:parsed.sourceFormat==='csv'?{sourcePassageNumber:segment.passageNumber,language:segment.language,script:segment.script,sourceReference:segment.sourceReference,rowNumber:segment.sourceRowNumber}:null,difficulty:'standard',sha256:digest,status:parsed.warnings?.length?'Review extraction warnings':'Extracted · review required',extractionWarnings:parsed.warnings||[]};
    queue.push(item);
    if(activeIndex<0)selectQueue(queue.length-1);
   }
  }catch(error){queue.push({filename:file.name,sourceBatchId,size:file.size,error:error?.message,sourceContent:'',status:'Extraction failed'});}
 }
 const rawCandidates=queue.filter(item=>!item.error);
 if(rawCandidates.length){
  const fanOut=fanOutPassageCandidates(rawCandidates,exams,[...selectedProfileIds],{idFactory:secureId});
  queue=[...queue.filter(item=>item.error),...fanOut.groups.flatMap(group=>group.items)];
  for(const group of fanOut.groups){try{const next=await api('/api/admin/passages/next-number?examId='+encodeURIComponent(group.examId));nextNumberByExam.set(Number(group.examId),Number(next.nextNumber)||1);}catch{nextNumberByExam.set(Number(group.examId),1);}}
  activeIndex=-1;const firstCandidate=queue.findIndex(item=>!item.error);if(firstCandidate>=0)selectQueue(firstCandidate);
 }
 busy('Ready to review');ensureImportIdentity(queue);await persistImportDraft();updateQueue();renderDestinationProfiles();
 const candidates=queue.filter(item=>!item.error).length;
 const sourceCount=new Set(queue.map(item=>item.sourceBatchId||item.filename)).size;
 msg('Extraction finished: '+candidates+' passage candidate(s) from '+sourceCount+' source file(s). Review each title and passage separately before saving.','success');
}
function selectQueue(index){
 syncCurrent();
 const item=queue[index];if(!item||item.error)return;
 activeIndex=index;editing=null;sourceApproved=false;$('#passage-exam').disabled=false;
 if(item.targetExamId)$('#passage-exam').value=String(item.targetExamId);
 $('#passage-language').value=currentExam()?.language||'';
 $('#passage-exam').value=String(item.targetExamId||'');$('#passage-number').value='';
 $('#passage-source-content').value=item.sourceContent;$('#passage-content').value=item.examContent;
 $('#passage-title-auto').checked=item.titleMode!=='manual';$('#passage-title').value=item.titleMode==='manual'?item.title:generatedPassageTitle(previewPassageNumber(index));$('#passage-title').readOnly=$('#passage-title-auto').checked;
 $('#source-edit-approval').hidden=true;$('#source-change-reason').value='';
 $('#passage-language').value=currentExam()?.language||'';
 $('#passage-duration').value='';
 radio(item.format);setConfig(item.config||defaults);applyProfileFontRule();updateSourceLock();setSourceMeta(item);renderStructuredReview(item);renderMetrics();renderPreview();updateQueue();refreshNextNumber().catch(error=>msg('Passage number preview unavailable: '+error?.message,'warning'));setStep(1);
}
function syncCurrent(){
 if(!currentItem())return;
 Object.assign(currentItem(),{sourceContent:textSource(),examContent:examText(),title:$('#passage-title').value.trim(),titleMode:$('#passage-title-auto').checked?'auto':'manual',format:format(),config:config(),difficulty:$('#passage-difficulty').value});
}
function clearEditor(clearMetadata=true){
 activeIndex=-1;editing=null;sourceApproved=false;$('#passage-source-content').value='';$('#passage-content').value='';
 $('#passage-source-content').readOnly=true;$('#source-meta').textContent='Manual entry · Original source protected';
 $('#source-edit-approval').hidden=true;$('#source-change-reason').value='';$('#source-edit-toggle').disabled=false;
 $('#source-edit-toggle').textContent='Request source edit';$('#source-lock-state').textContent='Read-only';
 $('#source-lock-state').className='state-chip state-chip--locked';
 $('#passage-title-auto').checked=true;$('#passage-title').value='';$('#passage-title').readOnly=true;$('#passage-number').value='';$('#passage-duration').value='';$('#passage-schedule-at').value='';
 $('#structured-review-panel').hidden=true;$('#structured-block-list').replaceChildren();
 $('#passage-difficulty').value='standard';radio('continuous');setConfig(defaults);
 if(clearMetadata){$('#passage-month').value='';$('#passage-year').value='';}
 renderMetrics();renderPreview();
}
function newPassage(){
 queue=[];importBatchId=null;clearPassageImportDraft(draftOwnerId).catch(()=>{});selected.clear();$('#passage-exam').disabled=false;clearEditor();refreshTitle();
 updateQueue();renderDestinationProfiles();busy('New workspace');msg('New passage workspace ready. Use the protected Original Source panel for manual entry.');setStep(1);
}
function sourceToggle(){
 if(!textSource().trim()){
  sourceApproved=true;$('#passage-source-content').readOnly=false;updateSourceLock();$('#passage-source-content').focus();return;
 }
 $('#source-edit-approval').hidden=false;$('#source-change-reason').focus();
}
function approveSource(){
 const reason=$('#source-change-reason').value.trim();
 if(editing&&reason.length<5){msg('Provide a reason of at least five characters to replace the stored source.','error');return;}
 sourceApproved=true;$('#source-edit-approval').hidden=true;$('#passage-source-content').readOnly=false;updateSourceLock();
 msg(editing?'Source replacement approved. The previous snapshot will be retained on save.':'Manual source entry enabled.','info');
}
function sourceCancel(){
 sourceApproved=false;$('#source-edit-approval').hidden=true;$('#source-change-reason').value='';
 if(editing)$('#passage-source-content').value=editing.source_content??editing.content??'';
 $('#passage-source-content').readOnly=true;updateSourceLock();renderMetrics();renderPreview();
}
function metaPayload(){
 const exam=currentExam();
 return {examId:Number(exam?.id),language:$('#passage-language').value||exam?.language||'',
  month:$('#passage-month').value?Number($('#passage-month').value):undefined,
  year:$('#passage-year').value?Number($('#passage-year').value):undefined,
  passageNumber:$('#passage-number').value?Number($('#passage-number').value):undefined,
  format:format(),formatterConfig:config(),difficulty:$('#passage-difficulty').value||'standard',
  estimatedDurationSeconds:$('#passage-duration').value?Number($('#passage-duration').value):undefined};
}
function itemPayload(item){
 const titleMode=item.titleMode==='manual'?'manual':'auto';
 return {clientFileId:item.clientFileId,title:titleMode==='manual'?(item.title||$('#passage-title').value.trim()):undefined,titleMode,originalContent:item.sourceContent,
  content:item.examContent||applyFormatToText(item.sourceContent,item.format||format()),
  sourceFilename:item.filename||'manual-entry.txt',sourceMimeType:item.mimeType||'text/plain',
  sourceSha256:item.sha256||undefined,sourceFormat:item.sourceFormat||'manual',
  format:item.format||format(),formatterConfig:item.config||config(),difficulty:item.difficulty||$('#passage-difficulty').value||'standard'};
}
async function savePassages(action='draft'){
 if(action==='schedule'){
  const at=$('#passage-schedule-at').value;
  if(!at)throw new Error('Choose a publication date and time before saving.');
  if(new Date(at).getTime()<=Date.now())throw new Error('Choose a future publication date.');
 }
 if(!validate()){msg('Resolve the validation errors before saving.','error');return;}
 syncCurrent();
 if(queue.length){const invalid=queue.filter(item=>!item.error).map(item=>{const exam=exams.find(profile=>Number(profile.id)===Number(item.targetExamId));if(!exam)return item.filename+': destination profile is missing.';if(String(item.sourceContent||'').trim().length<40)return item.filename+': source text is shorter than 40 characters.';if(item.csvMetadata?.language&&String(item.csvMetadata.language).trim().toLowerCase()!==String(exam.language).trim().toLowerCase())return item.filename+': source language does not match '+exam.name+'.';const issue=validateExamPassageRules(exam,item.examContent,item.format,item.config||defaults);return issue?item.filename+' ('+exam.name+'): '+issue:null;}).filter(Boolean);if(invalid.length)throw new Error('Profile-specific validation failed: '+invalid.join(' | '));}
 const meta=metaPayload();let saved=[],importRejected=[],importSkipped=[];
 if(editing){
  const payload={title:$('#passage-title').value.trim(),content:examText(),language:meta.language,format:meta.format,formatterConfig:meta.formatterConfig,difficulty:meta.difficulty,month:meta.month??null,year:meta.year??null,estimatedDurationSeconds:meta.estimatedDurationSeconds??null};
  if(action==='draft')payload.status='draft';
  if($('#passage-number').value)payload.passageNumber=Number($('#passage-number').value);
  if(sourceApproved&&editing){
   if(!$('#source-change-reason').value.trim()||$('#source-change-reason').value.trim().length<5){msg('Add the source correction reason before saving.','error');return;}
   payload.originalContent=textSource();payload.replaceSource=true;payload.sourceChangeReason=$('#source-change-reason').value.trim();
  }
  await api('/api/admin/passages/'+encodeURIComponent(editing.id),{method:'PATCH',body:JSON.stringify(payload)});saved=[{id:editing.id}];
 }else{
  const queued=queue.slice();
  const candidates=queue.length
   ? queue.filter(item=>!item.error)
   : [{filename:'manual-entry.txt',mimeType:'text/plain',sourceFormat:'manual',sourceContent:textSource(),examContent:examText(),title:$('#passage-title').value.trim(),titleMode:$('#passage-title-auto').checked?'auto':'manual',format:format(),config:config(),difficulty:$('#passage-difficulty').value}];
  if(!candidates.length){msg('No valid passage candidates are ready. Resolve the extraction errors shown in the queue.','error');return;}
  const invalid=candidates.filter(item=>!item.sourceContent?.trim()||item.sourceContent.trim().length<40||(item.titleMode==='manual'&&!(item.title||$('#passage-title').value.trim())));
  if(invalid.length){msg('Resolve empty or invalid passage candidates. Each passage needs at least 40 source characters and its own title.','error');return;}
  ensureImportIdentity(candidates);
  await persistImportDraft();
  const groups=new Map();
  candidates.forEach((item,index)=>{
   const examId=Number(item.targetExamId||meta.examId);
   const exam=exams.find(entry=>Number(entry.id)===examId);
   if(!exam){importRejected.push({index,filename:item.filename,error:'Assign this file to a valid examination profile.'});return;}
   if(!groups.has(examId))groups.set(examId,{exam,items:[]});
   groups.get(examId).items.push({item,index});
  });
  const profilePlans=[...groups.entries()].map(([examId,group])=>({
   examId,group,chunks:Array.from({length:Math.ceil(group.items.length/IMPORT_BATCH_SIZE)},(_,index)=>group.items.slice(index*IMPORT_BATCH_SIZE,(index+1)*IMPORT_BATCH_SIZE))
  }));
  const rounds=Math.max(0,...profilePlans.map(plan=>plan.chunks.length));
  let processed=0,batchExpired=false;
  for(let round=0;round<rounds;round++){
   if(batchExpired)break;
   const roundGroups=profilePlans.filter(plan=>plan.chunks[round]).map(plan=>{
    const chunk=plan.chunks[round],first=chunk[0].item;
    return {examId:plan.examId,group:plan.group,chunk,payload:{
     examId:plan.examId,language:plan.group.exam.language,month:meta.month,year:meta.year,
     estimatedDurationSeconds:meta.estimatedDurationSeconds,format:first.format||format(),
     formatterConfig:first.config||config(),difficulty:first.difficulty||meta.difficulty,
     files:chunk.map(({item})=>itemPayload(item))
    }};
   });
   for(let offset=0;offset<roundGroups.length;offset+=25){
    if(batchExpired)break;
    const batch=roundGroups.slice(offset,offset+25);
    busy('Saving grouped passages · '+(++processed)+' of '+(rounds*Math.ceil(profilePlans.length/25))+' batch rounds');
    try{
     const result=await api('/api/admin/passages/import-batch-resumable',{method:'POST',body:JSON.stringify({batchId:importBatchId,groups:batch.map(entry=>entry.payload)})});
     const details=result.groups||[];
     batch.forEach((entry,index)=>{
      const detail=details[index]||{};
      saved.push(...(detail.passages||[]));
      for(const failure of detail.rejectedFiles||[]){
       const target=entry.chunk[Number(failure.index)];
       if(target)importRejected.push({index:target.index,filename:target.item.filename,error:failure.error||'Import failed'});
      }
      for(const skipped of detail.skippedFiles||[]){
       const target=entry.chunk[Number(skipped.index)];
       if(target)importSkipped.push({index:target.index,filename:target.item.filename,passageId:skipped.passageId,passageNumber:skipped.passageNumber,reason:skipped.reason||'Source already exists in this profile'});
      }
     });
    }catch(error){
     if(error.status===410){
      try{
       const checkpointState=await api('/api/admin/passages/import-batches/'+encodeURIComponent(importBatchId));
       const completedIds=new Set((checkpointState.files||[]).filter(file=>['imported','skipped'].includes(file.status)).map(file=>file.client_file_id));
       const pendingCandidates=candidates.filter(item=>!completedIds.has(item.clientFileId));
       candidates.forEach((item,index)=>{
        if(completedIds.has(item.clientFileId))importSkipped.push({index,filename:item.filename,reason:'Recovered as already saved after the previous batch expired.'});
        else importRejected.push({index,filename:item.filename,error:'Previous batch expired. Candidate retained for retry in a fresh batch.'});
       });
       if(pendingCandidates.length){
        importBatchId=secureId();
        pendingCandidates.forEach(item=>{item.clientFileId=secureId();item.status='Needs review';});
       }else importBatchId=null;
      }catch(reconcileError){
       candidates.forEach((item,index)=>importRejected.push({index,filename:item.filename,error:'Previous batch expired and server checkpoint reconciliation failed: '+reconcileError.message}));
      }
      batchExpired=true;
     }else{
      batch.forEach(entry=>entry.chunk.forEach(({item,index})=>importRejected.push({index,filename:item.filename,error:error?.message||'Profile batch failed'})));
     }
    }
   }
   if(batchExpired)break;
  }
  const failedIndexes=new Set(importRejected.map(item=>Number(item.index)));
  const failedCandidates=candidates.filter((item,index)=>failedIndexes.has(index)).map(item=>{
   const globalIndex=candidates.indexOf(item);
   const failure=importRejected.find(entry=>Number(entry.index)===globalIndex);
   item.serverError=failure?.error||'Import failed; review this passage and retry.';
   item.status='Needs review';
   return item;
  });
  queue=queue.length?[...queued.filter(item=>item.error),...failedCandidates]:failedCandidates;
  if(queue.length)await persistImportDraft();else{importBatchId=null;await clearPassageImportDraft(draftOwnerId);}
  activeIndex=-1;
  if(queue.length){
   const firstValid=queue.findIndex(item=>!item.error);
   if(firstValid>=0)selectQueue(firstValid);
   else clearEditor(false);
  }else{
   editing=null;sourceApproved=false;$('#passage-exam').disabled=false;clearEditor(false);
  }
 }
 if(action==='publish'){for(const p of saved)await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/publish',{method:'POST'});}
 if(action==='schedule'){
  const at=$('#passage-schedule-at').value;if(!at)throw new Error('Choose a publication date and time.');
  const iso=new Date(at).toISOString();if(new Date(iso).getTime()<=Date.now())throw new Error('Choose a future publication date.');
  for(const p of saved)await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/schedule',{method:'POST',body:JSON.stringify({scheduledAt:iso})});
 }
 if(!queue.length&&!importRejected.length){queue=[];activeIndex=-1;editing=null;sourceApproved=false;$('#passage-exam').disabled=false;clearEditor(false);}
 updateQueue();renderDestinationProfiles();
 busy(action==='publish'?'Published':action==='schedule'?'Scheduled':importRejected.length?'Review rejected files':'Saved as draft');
 const summary=saved.length+' passage(s) '+(action==='publish'?'saved and published':action==='schedule'?'scheduled':'saved as draft')+'.'+(importSkipped.length?' '+importSkipped.length+' already-imported passage(s) were recognized and not duplicated.':'')+(importRejected.length?' '+importRejected.length+' file(s) remain in the queue: '+importRejected.map(x=>x.filename+': '+x.error).join(' | '):'');
 msg(summary,importRejected.length?'warning':'success');
 await loadLibrary();try{await refreshNextNumber();}catch(error){msg('Passages saved, but the next-number preview could not refresh: '+error?.message,'warning');}setStep(importRejected.length?3:4);
}
function statusPill(status){const x=document.createElement('span');x.className='studio-status studio-status--'+status;x.textContent=status;return x;}
async function loadExams(){
 const data=await api('/api/admin/exams');exams=data.exams||[];renderDestinationProfiles();
 const main=$('#passage-exam'),filter=$('#passage-exam-filter');
 main.replaceChildren(new Option('Select examination',''));filter.replaceChildren(new Option('All examinations','0'));
 const ahcGroup=document.createElement('optgroup');ahcGroup.label='Allahabad High Court · TypingSkillZone practice';
 const aiimsGroup=document.createElement('optgroup');aiimsGroup.label='AIIMS CRE timed practice profiles';
 const otherGroup=document.createElement('optgroup');otherGroup.label='Other examination profiles';
 exams.forEach(e=>{const option=new Option(e.name+' · '+e.code,e.id);(getAhcTypingProfile(e)?ahcGroup:getAiimsCreProfile(e)?aiimsGroup:otherGroup).append(option);filter.add(new Option(e.name+' · '+e.code,e.id));});
 if(ahcGroup.children.length)main.add(ahcGroup);
 if(aiimsGroup.children.length)main.add(aiimsGroup);
 if(otherGroup.children.length)main.add(otherGroup);
 if(exams.length)main.value=String(exams[0].id);
 $('#passage-language').value=currentExam()?.language||'';
 applyProfileFontRule();
 applyExamFormatRules();
 updateExamGuidance();
 await refreshNextNumber();
}
async function loadLibrary(){
 $('#passage-refresh').disabled=true;
 try{const q=$('#passage-search').value.trim();const d=await api('/api/admin/passages?limit=500&status=all'+(q?'&q='+encodeURIComponent(q):''));passages=d.passages||[];renderLibrary();}
 catch(error){msg('Unable to load passage library: '+error?.message,'error');}
 finally{$('#passage-refresh').disabled=false;}
}
function renderLibrary(){
 const status=$('#passage-status-filter').value,examId=Number($('#passage-exam-filter').value||0),month=Number($('#passage-month-filter').value||0),q=$('#passage-search').value.trim().toLowerCase();
 const list=passages.filter(p=>(status==='all'||p.status===status)&&(!examId||Number(p.exam_id)===examId)&&(!month||Number(p.month)===month)&&(!q||[p.title,p.exam_name,p.exam_code,p.passage_number,p.language,p.year].some(x=>String(x??'').toLowerCase().includes(q))));
 $('#passage-count').textContent=list.length+' of '+passages.length+' passages';
 $('#passage-total').textContent=passages.length;$('#passage-published').textContent=passages.filter(p=>p.status==='published').length;
 $('#passage-draft').textContent=passages.filter(p=>p.status==='draft').length;$('#passage-scheduled').textContent=passages.filter(p=>p.status==='scheduled').length;$('#passage-archived').textContent=passages.filter(p=>p.status==='archived').length;
 const tbody=$('#passage-table');tbody.replaceChildren();
 if(!list.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=9;td.className='empty-row';td.textContent='No passages match the current filters.';tr.append(td);tbody.append(tr);return;}
 list.forEach(p=>{
  const tr=document.createElement('tr'),check=document.createElement('td'),box=document.createElement('input');box.type='checkbox';box.className='passage-select';box.value=p.id;box.checked=selected.has(Number(p.id));box.setAttribute('aria-label','Select '+p.title);box.addEventListener('change',updateBulk);check.append(box);
  const title=document.createElement('td'),wrap=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');wrap.className='passage-title-cell';strong.textContent=(p.exam_name||p.exam_code||'Examination')+' - Passage '+String(p.passage_number).padStart(2,'0');small.textContent='ID '+p.id+' · '+(p.source_filename||'Manual');wrap.append(strong,small);title.append(wrap);
  const exam=document.createElement('td');exam.textContent=(p.exam_name||'')+' ('+(p.exam_code||'')+')';
  const period=document.createElement('td');period.className='passage-period';period.textContent=(p.month?months[Number(p.month)]:'—')+' '+(p.year||'');
  const words=document.createElement('td');words.textContent=String(p.word_count||0);
  const fmt=document.createElement('td');fmt.textContent=names[p.format]||p.format;
  const diff=document.createElement('td');diff.textContent=p.difficulty||'standard';
  const state=document.createElement('td');state.append(statusPill(p.status));
  const actions=document.createElement('td'),area=document.createElement('div');area.className='passage-actions';
  const btn=(label,fn,cls='btn-outline')=>{const b=document.createElement('button');b.type='button';b.className='btn '+cls+' btn-sm';b.textContent=label;b.addEventListener('click',()=>{try{const result=fn();if(result&&typeof result.catch==='function')result.catch(error=>msg(error?.message||'Passage action could not be completed.','error'));}catch(error){msg(error?.message||'Passage action could not be completed.','error');}});return b;};
  area.append(btn('Edit',()=>edit(p)),btn('Copy',()=>duplicate(p)),btn('Assign',()=>openAssign([Number(p.id)]),'btn-secondary'),btn(p.status==='published'?'Unpublish':p.status==='scheduled'?'Cancel schedule':'Publish',()=>changeStatus(p,p.status==='published'||p.status==='scheduled'?'draft':'published'),'btn-secondary'),btn('Versions',()=>showVersions(p)),btn(p.status==='archived'?'Restore':'Archive',()=>changeStatus(p,p.status==='archived'?'draft':'archived')),btn('Delete',()=>deletePassage(p),'btn-danger'));actions.append(area);
  tr.append(check,title,exam,period,words,fmt,diff,state,actions);tbody.append(tr);
 });
 updateBulk();
}
function updateBulk(){
 selected=new Set([...document.querySelectorAll('.passage-select:checked')].map(x=>Number(x.value)));
 $('#bulk-toolbar').hidden=!selected.size;$('#bulk-selected-count').textContent=selected.size+' selected';
}
async function changeStatus(p,status){
 if(status==='published')await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/publish',{method:'POST'});
 else if(status==='draft')await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/unpublish',{method:'POST'});
 else await api('/api/admin/passages/'+encodeURIComponent(p.id),{method:'PATCH',body:JSON.stringify({status:'archived'})});
 msg('Passage status updated to '+status+'.','success');await loadLibrary();
}
async function duplicate(p){const d=await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/duplicate',{method:'POST'});msg('Draft copy created.','success');await loadLibrary();edit(d.passage);}
async function deletePassage(p){
 if(!confirm('Delete passage #'+p.passage_number+'? Historical attempts will cause it to be archived instead.'))return;
 const d=await api('/api/admin/passages/'+encodeURIComponent(p.id),{method:'DELETE',body:JSON.stringify({confirm:true,reason:'Removed from Passage Studio'})});
 msg(d.archived?'Passage archived to preserve result history.':'Passage deleted.','success');await loadLibrary();
}
function edit(p){
 queue=[];activeIndex=-1;editing=p;sourceApproved=false;$('#passage-exam').disabled=true;
 $('#passage-exam').value=String(p.exam_id);$('#passage-language').value=p.language;
 $('#passage-title-auto').checked=false;$('#passage-title').readOnly=false;$('#structured-review-panel').hidden=true;$('#structured-block-list').replaceChildren();
 $('#passage-title').value=p.title;$('#passage-number').value=p.passage_number;
 $('#passage-month').value=p.month||'';$('#passage-year').value=p.year||'';
 $('#passage-difficulty').value=p.difficulty||'standard';$('#passage-duration').value=p.estimated_duration_seconds||'';
 $('#passage-source-content').value=p.source_content??p.content??'';$('#passage-content').value=p.content||'';
 $('#source-meta').textContent=[p.source_filename||'Manual entry',p.source_format||'manual','Version '+(p.source_version||1),metrics(p.source_content??p.content).words+' source words'].join(' · ');
 $('#source-edit-approval').hidden=true;$('#source-change-reason').value='';$('#source-edit-toggle').disabled=false;
 $('#source-edit-toggle').textContent='Request source edit';$('#passage-files').value='';
 radio(p.format||'continuous');let cfg={...defaults};try{cfg={...cfg,...JSON.parse(p.formatter_config||'{}')};}catch{}setConfig(cfg);
 updateSourceLock();renderMetrics();renderPreview();updateQueue();validate();
 window.scrollTo({top:$('#studio-editor').getBoundingClientRect().top+window.scrollY-84,behavior:'smooth'});
 msg('Editing passage #'+p.passage_number+'. Original Source remains protected until you approve a replacement.');
}
function clearSourceEdit(){
 $('#source-edit-approval').hidden=true;$('#source-change-reason').value='';sourceApproved=false;
 if(editing)$('#passage-source-content').value=editing.source_content??editing.content??'';
 $('#passage-source-content').readOnly=true;updateSourceLock();renderMetrics();renderPreview();
}
async function showVersions(p){
 const d=await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/versions'),root=$('#versions-list');root.replaceChildren();
 if(!d.versions.length){root.textContent='No earlier source versions have been recorded.';}
 d.versions.forEach(v=>{
  const row=document.createElement('div');row.className='version-row';const main=document.createElement('div');
  const title=document.createElement('strong');title.textContent='Source version '+v.version_number;
  const details=document.createElement('small');details.textContent=(v.source_filename||'Source')+' · '+v.character_count+' characters · '+v.created_at+' · '+v.change_reason;main.append(title,details);
  const restore=document.createElement('button');restore.type='button';restore.className='btn btn-outline btn-sm';restore.textContent='Restore version';
  restore.addEventListener('click',async()=>{try{if(!confirm('Restore this source snapshot? The current source will also be retained as a version.'))return;restore.disabled=true;await api('/api/admin/passages/'+encodeURIComponent(p.id)+'/restore-source/'+encodeURIComponent(v.id),{method:'POST'});$('#versions-modal').hidden=true;msg('Source version restored. Reformat and save examination text separately if needed.','success');await loadLibrary();}catch(error){msg(error?.message||'Unable to restore this source version.','error');}finally{restore.disabled=false;}});
  row.append(main,restore);root.append(row);
 });
 $('#versions-modal').hidden=false;
}
async function loadExistingAssignments(){
 const root=$('#assignment-existing-list');root.replaceChildren();
 if(assignPassageIds.length!==1){root.textContent='Existing rule management is available when one passage is selected.';return;}
 const id=assignPassageIds[0],data=await api('/api/admin/passages/'+encodeURIComponent(id)+'/assignments');
 if(!data.assignments.length){root.textContent='No existing rules. This published passage is currently available to all eligible students in its exam.';return;}
 data.assignments.forEach(rule=>{
  const row=document.createElement('div');row.className='existing-assignment-row';
  const label=document.createElement('span');label.textContent=rule.target_type+': '+rule.target_id+' · '+rule.status+(rule.starts_at?' · from '+rule.starts_at:'')+(rule.ends_at?' · until '+rule.ends_at:'');
  row.append(label);
  if(rule.status==='active'){
   const revoke=document.createElement('button');revoke.type='button';revoke.className='btn btn-danger btn-sm';revoke.textContent='Deactivate';
   revoke.addEventListener('click',async()=>{try{await api('/api/admin/passages/'+encodeURIComponent(id)+'/assignments/'+encodeURIComponent(rule.id),{method:'DELETE'});await loadExistingAssignments();msg('Assignment rule deactivated. Access remains restricted to any other active rules.','success');}catch(e){$('#assignment-message').textContent=e?.message;}});
   row.append(revoke);
  }
  root.append(row);
 });
}
async function openAssign(ids){
 assignPassageIds=[...ids];targets=[];renderTargets();
 $('#assignment-message').textContent='';$('#assignment-target-id').value='';
 $('#assignment-start').value='';$('#assignment-end').value='';
 $('#assignment-modal').hidden=false;$('#assignment-modal-title').textContent='Assign '+ids.length+' passage(s)';
 try{await loadExistingAssignments();}catch(e){$('#assignment-existing-list').textContent='Existing rules could not be loaded: '+e?.message;}
}
function renderTargets(){
 const root=$('#assignment-target-list');root.replaceChildren();if(!targets.length){root.textContent='No target selected.';return;}
 targets.forEach((t,i)=>{const chip=document.createElement('span');chip.className='assignment-target-chip';const txt=document.createElement('span');txt.textContent=t.type+': '+t.id;const rm=document.createElement('button');rm.type='button';rm.textContent='×';rm.addEventListener('click',()=>{targets.splice(i,1);renderTargets();});chip.append(txt,rm);root.append(chip);});
}
async function saveAssignments(){
 if(!targets.length)throw new Error('Add at least one target.');
 const startsAt=$('#assignment-start').value?new Date($('#assignment-start').value).toISOString():undefined;
 const endsAt=$('#assignment-end').value?new Date($('#assignment-end').value).toISOString():undefined;
 const payload={targets,startsAt,endsAt};
 const result=assignPassageIds.length===1?
  await api('/api/admin/passages/'+encodeURIComponent(assignPassageIds[0])+'/assignments',{method:'POST',body:JSON.stringify(payload)}):
  await api('/api/admin/passages/bulk-assign',{method:'POST',body:JSON.stringify({passageIds:assignPassageIds,...payload})});
 if(result.invalid?.length){
  const detail=result.invalid.map(item=>typeof item==='string'?item:(item.passageId+': '+(item.invalidTargets||[]).join(', '))).join(' | ');
  throw new Error('Some assignment targets were not saved: '+detail);
 }
 $('#assignment-modal').hidden=true;msg('Assignment rules saved for '+assignPassageIds.length+' passage(s).','success');await loadLibrary();
}
async function bulkStatus(){
 const ids=[...selected];if(!ids.length)return;const status=$('#bulk-status').value;
 const result=await api('/api/admin/passages/bulk-status',{method:'POST',body:JSON.stringify({passageIds:ids,status})});
 if(Number(result.updated)!==ids.length)throw new Error('Only '+Number(result.updated||0)+' of '+ids.length+' selected passages were updated. Refresh the library and verify each passage.');
 selected.clear();msg(ids.length+' passages updated.','success');await loadLibrary();
}
async function loadGroups(){
 const data=await api('/api/admin/passages/groups');
 const root=$('#groups-list'),options=$('#assignment-target-options');root.replaceChildren();options.replaceChildren();
 if(!data.groups.length){root.textContent='No groups or batches created yet.';return;}
 data.groups.forEach(group=>{
  const option=document.createElement('option');option.value=String(group.id);option.label=group.name+' · '+group.group_type+' · '+group.member_count+' members';options.append(option);
  const row=document.createElement('div');row.className='group-list-row';
  const label=document.createElement('span');label.textContent='#'+group.id+' · '+group.name+' · '+group.group_type+' · '+group.member_count+' members'+(group.institute_name?' · '+group.institute_name:'');
  row.append(label);root.append(row);
 });
}
async function manageGroup(){
 const name=$('#group-name').value.trim();if(name.length<2)throw new Error('Enter a group or batch name.');
 const type=$('#group-type').value;const instituteId=$('#group-institute').value?Number($('#group-institute').value):null;
 const description=$('#group-description').value.trim();
 const d=await api('/api/admin/passages/groups',{method:'POST',body:JSON.stringify({name,groupType:type,instituteId,description})});
 const ids=$('#group-member-ids').value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isSafeInteger);
 let membership=null;
 if(ids.length)membership=await api('/api/admin/passages/groups/'+encodeURIComponent(d.group.id)+'/members',{method:'PUT',body:JSON.stringify({userIds:ids})});
 const invalid=membership?.invalid?.length?' · invalid user IDs: '+membership.invalid.join(', '):'';
 msg('Created '+type+' "'+name+'" as group ID '+d.group.id+(ids.length?' and added '+(membership?.added||0)+' valid members':'')+invalid+'.',invalid?'warning':'success');
 $('#group-name').value='';$('#group-description').value='';$('#group-member-ids').value='';
 await loadGroups();
}
async function manageInstituteBatch(){
 const instituteId=Number($('#membership-institute').value),batchName=$('#membership-batch').value.trim();
 const userIds=$('#membership-user-ids').value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isSafeInteger);
 if(!instituteId||!userIds.length)throw new Error('Enter an institute ID and at least one student user ID.');
 const result=await api('/api/admin/passages/memberships?instituteId='+encodeURIComponent(instituteId),{method:'POST',body:JSON.stringify({userIds,batchName:batchName||undefined})});
 const invalid=result.invalid?.length?' · invalid user IDs: '+result.invalid.join(', '):'';
 msg('Institute membership updated for '+(result.added||0)+' student(s).'+invalid,invalid?'warning':'success');
}
function manualSourceReady(){
 if(textSource().trim())return;
 sourceApproved=true;$('#passage-source-content').readOnly=false;updateSourceLock();$('#passage-source-content').focus();
}
function bind(){
 const input=$('#passage-files'),drop=$('#passage-dropzone');
 input.addEventListener('change',async()=>{try{await queueFiles(input.files);}catch(e){msg(e?.message,'error');}input.value='';});
 ['dragenter','dragover'].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();drop.classList.add('is-dragover');}));
 ['dragleave','drop'].forEach(type=>drop.addEventListener(type,e=>{e.preventDefault();drop.classList.remove('is-dragover');}));
 drop.addEventListener('drop',e=>queueFiles(e.dataTransfer.files));
 $('#studio-open-upload').addEventListener('click',()=>input.click());
 $('#studio-new').addEventListener('click',newPassage);
 $('#passage-exam').addEventListener('change',async()=>{
  $('#passage-language').value=currentExam()?.language||'';
 applyProfileFontRule();
  applyExamFormatRules();
  $('#passage-number').value='';
  if($('#format-font-family').value==='auto')renderPreview();
  renderMetrics();renderPreview();
  try{await refreshNextNumber();}catch(error){refreshTitle();msg('Could not refresh the next passage number: '+error?.message,'warning');}
 });
 $('#passage-title-auto').addEventListener('change',refreshTitle);
 $('#passage-number').addEventListener('input',()=>{if($('#passage-title-auto').checked)refreshTitle();});
 $('#passage-title').addEventListener('input',()=>{if(currentItem()){currentItem().title=$('#passage-title').value;currentItem().titleMode=$('#passage-title-auto').checked?'auto':'manual';}renderPreview();validate();});
 $('#passage-source-content').addEventListener('input',()=>{renderMetrics();renderPreview();});
 $('#passage-content').addEventListener('input',()=>{renderMetrics();renderPreview();});
 document.querySelectorAll('input[name="passage-format"]').forEach(x=>x.addEventListener('change',()=>{const formatter=$('#formatter-apply');formatter.textContent='Apply '+(names[format()]||'Custom')+' format';renderPreview();validate();setStep(2);}));
 document.querySelectorAll('#formatter-settings input,#formatter-settings select').forEach(x=>x.addEventListener('input',()=>{renderPreview();if(currentItem())currentItem().config=config();}));
 $('#format-font-family').addEventListener('change',()=>{renderPreview();if(currentItem())currentItem().config=config();});
 $('#formatter-apply').addEventListener('click',formatNow);
 $('#formatter-reset').addEventListener('click',()=>{setConfig(defaults);renderPreview();});
 $('#source-edit-toggle').addEventListener('click',()=>{if(!textSource().trim())manualSourceReady();else{$('#source-edit-approval').hidden=false;$('#source-change-reason').focus();}});
 $('#source-edit-approve').addEventListener('click',()=>{
  const reason=$('#source-change-reason').value.trim();if(editing&&reason.length<5){msg('Add a reason of at least five characters before replacing the original source.','error');return;}
  sourceApproved=true;$('#passage-source-content').readOnly=false;$('#source-edit-approval').hidden=true;updateSourceLock();
  msg(editing?'Source replacement approved. The previous snapshot will be retained.':'Manual original source entry enabled.');
 });
 $('#source-edit-cancel').addEventListener('click',clearSourceEdit);
 $('#passage-source-content').addEventListener('input',()=>{if(activeIndex>=0){syncCurrent();persistImportDraft().catch(error=>msg('Local recovery save failed: '+error?.message,'warning'));}});
 $('#passage-content').addEventListener('input',()=>{if(activeIndex>=0){syncCurrent();persistImportDraft().catch(error=>msg('Local recovery save failed: '+error?.message,'warning'));}});
 $('#passage-title').addEventListener('input',()=>{if(activeIndex>=0){syncCurrent();persistImportDraft().catch(error=>msg('Local recovery save failed: '+error?.message,'warning'));}});
 $('#passage-save-draft').addEventListener('click',async()=>{try{await savePassages('draft');}catch(e){msg(e?.message,'error');}});
 $('#passage-publish').addEventListener('click',async()=>{if(!confirm('Save and publish? The passage becomes visible only to matching distribution targets.'))return;try{await savePassages('publish');}catch(e){msg(e?.message,'error');}});
 $('#passage-schedule').addEventListener('click',async()=>{try{await savePassages('schedule');}catch(e){msg(e?.message,'error');}});
 $('#studio-refresh').addEventListener('click',loadLibrary);$('#passage-refresh').addEventListener('click',loadLibrary);
 $('#passage-search').addEventListener('input',renderLibrary);$('#passage-status-filter').addEventListener('change',renderLibrary);$('#passage-exam-filter').addEventListener('change',renderLibrary);$('#passage-month-filter').addEventListener('change',renderLibrary);
 $('#select-all-passages').addEventListener('change',e=>{document.querySelectorAll('.passage-select').forEach(x=>x.checked=e.target.checked);updateBulk();});
 $('#bulk-apply').addEventListener('click',async()=>{try{await bulkStatus();}catch(e){msg(e?.message,'error');}});
 $('#bulk-assign-open').addEventListener('click',()=>openAssign([...selected]));
 $('#assignment-close').addEventListener('click',()=>$('#assignment-modal').hidden=true);
 $('#assignment-modal').addEventListener('click',e=>{if(e.target===$('#assignment-modal'))$('#assignment-modal').hidden=true;});
 $('#assignment-add-target').addEventListener('click',()=>{
  const type=$('#assignment-target-type').value,id=$('#assignment-target-id').value.trim();if(!id){$('#assignment-message').textContent='Enter the target ID or value.';return;}
  if(!targets.some(x=>x.type===type&&x.id===id))targets.push({type,id});$('#assignment-target-id').value='';$('#assignment-message').textContent='';renderTargets();
 });
 $('#assignment-save').addEventListener('click',async()=>{try{await saveAssignments();}catch(e){$('#assignment-message').textContent=e?.message;}});
 $('#versions-close').addEventListener('click',()=>$('#versions-modal').hidden=true);
 $('#versions-modal').addEventListener('click',e=>{if(e.target===$('#versions-modal'))$('#versions-modal').hidden=true;});
 $('#group-create').addEventListener('click',async()=>{try{await manageGroup();}catch(e){msg(e?.message,'error');}});
 $('#assignment-target-type').addEventListener('change',()=>{if($('#assignment-target-type').value!=='group')$('#assignment-target-id').setAttribute('placeholder','Enter the selected target ID or value');else $('#assignment-target-id').setAttribute('placeholder','Choose a group ID from the list');});
 $('#membership-save').addEventListener('click',async()=>{try{await manageInstituteBatch();}catch(e){msg(e?.message,'error');}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('#assignment-modal').hidden=true;$('#versions-modal').hidden=true;}});
}
async function init(){
 if(!token){redirectToAdminLogin();return;}
 bind();
 try{await loadExams();await restoreImportDraft();await Promise.all([loadLibrary(),loadGroups()]);updateQueue();setConfig(defaults);radio('continuous');renderPreview();validate();}
 catch(e){msg('Passage Studio could not initialise: '+e?.message,'error');}
}
init();
})();
