(() => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profiles=[],exams=[],examById=new Map();
const message=$('#profile-message');
const msg=(t,ok=false)=>{message.textContent=t;message.classList.toggle('success',Boolean(ok));};
function setExamFields(){
 const exam=examById.get(Number($('#profile-exam').value));
 $('#profile-language').value=exam?.language||'';
 const keyboard=$('#profile-keyboard');
 const configured=Array.isArray(exam?.aiims_cre_config?.keyboard_options)?exam.aiims_cre_config.keyboard_options:[];
 const options=configured.length?configured:[exam?.keyboard].filter(Boolean);
 keyboard.replaceChildren(new Option('Select keyboard layout',''));
 options.forEach(option=>{
  const value=String(option).replace(/ \(branch-permitted only\)$/i,'');
  const label=/branch-permitted only/i.test(String(option))
   ? value+' (only where permitted by your AIIMS branch)'
   : value;
  keyboard.add(new Option(label,value));
 });
 if(options.length===1)keyboard.value=String(options[0]).replace(/ \(branch-permitted only\)$/i,'');
 const hasKruti=options.some(option=>/kruti dev 010/i.test(String(option)));
 $('#profile-keyboard-note').textContent=hasKruti?'Kruti Dev 010 may be used only if your AIIMS branch permits it.':'';
 $('#profile-kruti-confirm-wrap').hidden=true;
 $('#profile-kruti-confirm').checked=false;
 $('#profile-kruti-confirm').required=false;
 updateKrutiPermissionPrompt();
}
function updateKrutiPermissionPrompt(){
 const selected=$('#profile-keyboard').value.toLowerCase()==='kruti dev 010';
 const wrap=$('#profile-kruti-confirm-wrap');
 wrap.hidden=!selected;
 $('#profile-kruti-confirm').required=selected;
 if(!selected)$('#profile-kruti-confirm').checked=false;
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
})();