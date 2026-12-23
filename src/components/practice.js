import { getAiimsCreProfile } from '../aiims-cre-config.js';
import { getAhcTypingProfile } from '../ahc-typing-config.js';
import { getDelhiPoliceHcmProfile } from '../delhi-police-hcm-config.js';
import { getNativeExamProfile } from '../native-exam-profiles.js';
import { getUpPoliceTypingProfile } from '../up-police-typing-config.js';

const initializePractice = () => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profiles=[],exams=[],examById=new Map();
const message=$('#profile-message');
const msg=(t,ok=false)=>{message.textContent=t;message.classList.toggle('success',Boolean(ok));};
function getKeyboardOptions(exam){
 const configured=[
  getNativeExamProfile(exam),
  getAiimsCreProfile(exam),
  getAhcTypingProfile(exam),
  getDelhiPoliceHcmProfile(exam),
  getUpPoliceTypingProfile(exam)
 ].find(profile=>Array.isArray(profile?.keyboardOptions)&&profile.keyboardOptions.length);
 const raw=configured?configured.keyboardOptions:[exam?.keyboard].filter(Boolean);
 return raw.map(option=>{
  const source=String(option),branchPermittedOnly=/\\(branch-permitted only\\)/i.test(source);
  const value=source.replace(/ \\(branch-permitted only\\)$/i,'');
  return {value,label:branchPermittedOnly?value+' (only where permitted by the relevant branch/authority)':value,branchPermittedOnly};
 });
}
function setExamFields(){
 const exam=examById.get(Number($('#profile-exam').value));
 $('#profile-language').value=exam?.language||'';
 const keyboard=$('#profile-keyboard');
 const options=getKeyboardOptions(exam);
 keyboard.replaceChildren(new Option('Select keyboard layout',''));
 options.forEach(option=>keyboard.add(new Option(option.label,option.value)));
 const preferred=options.find(option=>option.value.toLowerCase()===String(exam?.keyboard||'').toLowerCase());
 if(preferred)keyboard.value=preferred.value;else if(options.length===1)keyboard.value=options[0].value;
 const hasRestrictedOption=options.some(option=>option.branchPermittedOnly);
 $('#profile-keyboard-note').textContent=hasRestrictedOption?'Some keyboard layouts require permission from the relevant exam branch or authority.':'';
 $('#profile-kruti-confirm-wrap').hidden=true;
 $('#profile-kruti-confirm').checked=false;
 $('#profile-kruti-confirm').required=false;
 updateKrutiPermissionPrompt();
}
function updateKrutiPermissionPrompt(){
 const exam=examById.get(Number($('#profile-exam').value));
 const selected=$('#profile-keyboard').value.toLowerCase();
 const restricted=getKeyboardOptions(exam).some(option=>option.value.toLowerCase()===selected&&option.branchPermittedOnly);
 const wrap=$('#profile-kruti-confirm-wrap');
 wrap.hidden=!restricted;
 $('#profile-kruti-confirm').required=restricted;
 if(!restricted)$('#profile-kruti-confirm').checked=false;
}
function renderProfiles(){
 const grid=$('#practice-profiles');grid.replaceChildren();
 if(!profiles.length){
  const empty=document.createElement('div');empty.className='student-empty';
  const h=document.createElement('h3');h.textContent='No examination profiles yet';
  const p=document.createElement('p');p.textContent='Choose an examination below to create your first practice profile.';
  empty.append(h,p);grid.append(empty);return;
 }
 for(const profile of profiles){
  const exam=examById.get(Number(profile.exam_id));
  const card=document.createElement('article');card.className='student-card';
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');title.textContent=exam?.name||'Examination profile';
  const status=document.createElement('span');status.className='student-status';status.textContent=profile.status||'active';
  top.append(title,status);
  const aiims=exam?.aiims_cre_config;
  const ahc=exam?.ahc_typing_config;
  const summary=document.createElement('p');summary.textContent=(profile.language||exam?.language||'')+' · '+(profile.keyboard||exam?.keyboard||'')+' · '+(aiims?'15-minute timed session':ahc?(Number(ahc.duration_seconds)/60)+'-minute AHC timed practice':(exam?.duration_minutes||10)+' minute test');
  const meta=document.createElement('div');meta.className='student-card-meta';
  const facts=aiims
   ? ['Minimum '+aiims.minimum_keystrokes+' keystrokes',aiims.minimum_net_wpm===null?'No WPM threshold':aiims.minimum_net_wpm+' net WPM','Backspace enabled','No live word/error highlighting','No automatic passage scrolling',Number(profile.progress||0)+'% stored progress']
   : ahc
    ? ['Minimum '+ahc.target_words+' words',ahc.minimum_net_wpm+' net WPM',ahc.maximum_marks+' maximum marks','Backspace enabled','No live highlighting or auto-scroll',Number(profile.progress||0)+'% stored progress']
    : [(exam?.passing_wpm??'—')+' WPM qualifying speed',(exam?.passing_accuracy??'—')+'% accuracy',Number(profile.progress||0)+'% stored progress'];
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions';
  const link=document.createElement('a');link.className='btn btn-primary btn-sm';link.href=exam?.code?'/passages?examCode='+encodeURIComponent(exam.code):'/exams';link.textContent='Open passage library';
  actions.append(link);card.append(top,summary,meta,actions);grid.append(card);
 }
}
async function load(){
 show('Loading your examination profiles…');
 const [profileData,examData]=await Promise.all([api('/api/student/profiles'),api('/api/exams')]);
 profiles=(profileData.profiles||[]).filter(x=>x.status==='active');
 exams=examData.exams||[];examById=new Map(exams.map(x=>[Number(x.id),x]));
 const select=$('#profile-exam');select.replaceChildren(new Option('Select examination',''));
 exams.forEach(exam=>select.add(new Option(exam.name+' · '+exam.language,exam.id)));
 const params=new URLSearchParams(location.search),requestedExamId=Number(params.get('examId'));
 const requestedExam=examById.get(requestedExamId);
 if(requestedExam)select.value=String(requestedExamId);else if(exams.length)select.value=String(exams[0].id);
 setExamFields();renderProfiles();
 if(requestedExam && params.get('activate')==='1'){
  const existing=profiles.find(profile=>Number(profile.exam_id)===requestedExamId);
  if(existing)show('This timed-practice profile is already active on your account. Open its passage library from the profile card.');
  else{$('#add-profile-panel').open=true;$('#profile-submit').textContent='Activate timed practice';msg('Confirm activation to add '+requestedExam.name+' to your student account.');}
 }else{$('#profile-submit').textContent='Add profile';show(profiles.length?'Select an examination profile to open its published passages.':'Create an examination profile below to begin practice.');}
}
$('#profile-exam').addEventListener('change',()=>{setExamFields();updateKrutiPermissionPrompt();});
$('#profile-keyboard').addEventListener('change',updateKrutiPermissionPrompt);
$('#add-profile-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=$('#profile-submit');button.disabled=true;msg('');
 const payload={examId:Number($('#profile-exam').value),language:$('#profile-language').value,keyboard:$('#profile-keyboard').value,krutiDevBranchPermitted:$('#profile-kruti-confirm').checked,priority:Number($('#profile-priority').value)};
 try{
  const result=await api('/api/student/profiles',{method:'POST',body:JSON.stringify(payload)});
  show('Timed-practice profile activated on your account.');profiles.unshift(result.profile);renderProfiles();$('#add-profile-panel').open=false;$('#profile-submit').textContent='Add profile';history.replaceState({},'',location.pathname);
 }catch(error){msg(error.message);}
 finally{button.disabled=false;}
});
load().catch(error=>show(error.message,'error'));
};
if(window.TSZStudent?.api) initializePractice();
else window.addEventListener('tsz-student-shell-ready', initializePractice, { once: true });