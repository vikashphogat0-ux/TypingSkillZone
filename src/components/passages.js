(() => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profile=null,exam=null,passagesPayload=null;
const formatLabels={normal:'Normal English',continuous:'Continuous',paragraph:'Paragraph format',tabbed:'Tab & paragraph',linebreak:'Line breaks',custom:'Custom'};
function getModePolicy(){const ahc=exam.ahc_typing_config||{},aiims=exam.aiims_cre_config||{};const configured=String(ahc.input_mode||ahc.inputMode||aiims.input_mode||aiims.inputMode||exam.input_mode||'screen-to-screen').toLowerCase();const examMode=configured==='paper-to-screen'?'paper-to-screen':'screen-to-screen';return {examMode,allowed:[examMode],choose:false};}
function renderAiimsKeyboardSetting(aiims){
 const container=$('#aiims-keyboard-setting');container.replaceChildren();container.hidden=true;
 const options=Array.isArray(aiims?.keyboard_options)?aiims.keyboard_options:[];
 if(!options.length)return;
 container.hidden=false;
 const label=document.createElement('label');label.className='student-muted';label.htmlFor='aiims-keyboard-select';label.textContent='Hindi typing keyboard layout';
 if(options.length===1){const value=document.createElement('p');value.className='student-muted';value.textContent='Permitted keyboard: '+options[0];container.append(label,value);return;}
 const select=document.createElement('select');select.id='aiims-keyboard-select';select.className='form-control';select.setAttribute('aria-label','AIIMS CRE Hindi keyboard layout');
 options.forEach(option=>{const item=document.createElement('option');item.value=option;item.textContent=option;select.append(item);});
 const current=options.find(option=>String(option).toLowerCase()===String(profile.keyboard||'').toLowerCase())||options[0];select.value=current;
 select.addEventListener('change',async()=>{
  const requested=select.value;select.disabled=true;
  try{const result=await api('/api/student/profiles/'+encodeURIComponent(profile.id)+'/keyboard',{method:'PATCH',body:JSON.stringify({keyboard:requested})});profile=result.profile;renderPassages(passagesPayload);show('Keyboard layout saved.','success');}
  catch(error){select.value=current;show('Could not update keyboard layout: '+error.message,'error');}
  finally{select.disabled=false;}
 });
 container.append(label,select);
}
function renderPassages(payload){
 const grid=$('#student-passages');grid.replaceChildren();
 const items=payload.passages||[];
 $('#selected-exam-name').textContent=exam.name||exam.code;
 const ahc=exam.ahc_typing_config||null,aiims=exam.aiims_cre_config||null;
 const duration=ahc?Number(ahc.duration_seconds)/60:aiims?Number(aiims.duration_seconds)/60:Number(profile.duration_minutes||exam.duration_minutes);
 const speed=ahc?ahc.minimum_net_wpm:aiims?aiims.minimum_net_wpm:(profile.passing_wpm??exam.passing_wpm);
 const qualification=aiims?(speed==null?'Keystroke gate only':speed+' net WPM + keystroke gate'):ahc?speed+' net WPM + marks gate':(speed==null||Number(speed)<=0?'Speed not configured':speed+' WPM qualifying speed');
 const keyboard=String(profile.keyboard||exam.keyboard||'Not specified');
 $('#selected-profile-summary').textContent=[exam.language,keyboard,Number.isFinite(duration)&&duration>0?duration+' minutes':'Duration not configured',qualification].filter(Boolean).join(' · ');
 renderAiimsKeyboardSetting(aiims);
 $('#passage-results-count').textContent=items.length+' published passages';
 if(!items.length){
  const availability=payload.availability||{};
  const empty=document.createElement('div');empty.className='student-empty';
  const h=document.createElement('h3');h.textContent=availability.publishedPassages?'No published passage currently meets this exam’s timed-test requirements':'No published passages yet';
  const p=document.createElement('p'),reasons=[];
  if(availability.draftPassages)reasons.push(availability.draftPassages+' draft passage(s) need publication');
  if(availability.scheduledPassages)reasons.push(availability.scheduledPassages+' scheduled passage(s)');
  if(availability.restrictedPassages)reasons.push(availability.restrictedPassages+' published passage(s) are restricted by assignment rules');
  if(availability.incompatiblePassages)reasons.push(availability.incompatiblePassages+' published passage(s) do not meet the configured requirements');
  const rejectionDetails=(availability.rejectionReasons||[]).map(item=>item.message+' ('+item.count+')');
  p.textContent=reasons.concat(rejectionDetails).length?reasons.concat(rejectionDetails).join('; ')+'. An administrator can review these in Passage Studio.':'Your administrator has not uploaded and published a passage for this examination yet. You can return after it is published.';
  empty.append(h,p);grid.append(empty);return;
 }
 items.forEach(passage=>{
  const card=document.createElement('article');card.className='student-card';card.id='passage-'+passage.id;
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');title.textContent=passage.title;
  const badge=document.createElement('span');badge.className='student-status';badge.textContent='Passage '+passage.passage_number;
  top.append(title,badge);
  const desc=document.createElement('p');desc.textContent=[passage.language,formatLabels[passage.format]||passage.format,passage.difficulty].filter(Boolean).join(' · ');
  const meta=document.createElement('div');meta.className='student-card-meta';
  const facts=exam.aiims_cre_config
   ? [exam.aiims_cre_config.duration_seconds/60+' min',passage.keystroke_count+' / '+exam.aiims_cre_config.minimum_keystrokes+' minimum strokes',exam.aiims_cre_config.minimum_net_wpm===null?'No WPM threshold':exam.aiims_cre_config.minimum_net_wpm+' net WPM']
   : exam.ahc_typing_config
    ? [exam.ahc_typing_config.duration_seconds/60+' min',passage.passage_word_count+' / '+exam.ahc_typing_config.target_words+' minimum words',exam.ahc_typing_config.minimum_net_wpm+' net WPM',exam.ahc_typing_config.maximum_marks+' maximum marks']
    : [passage.word_count+' words',(exam.duration_minutes||10)+' min test',(exam.passing_wpm||0)+' WPM'];
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions passage-card-actions';
  const policy=getModePolicy();
  const mode=policy.examMode;
  const route='/test/'+encodeURIComponent(profile.id)+'/'+encodeURIComponent(passage.id)+'?mode=exam&displayMode='+encodeURIComponent(mode);
  const start=document.createElement('a');start.className='btn btn-primary btn-sm';start.href=route;start.textContent='Start timed test';
  const practice=document.createElement('a');practice.className='btn btn-secondary btn-sm';practice.href=route.replace('mode=exam','mode=practice');practice.textContent='Free practice';
  const download=document.createElement('button');download.className='btn btn-outline btn-sm';download.type='button';download.textContent='Download A4 PDF';
  download.addEventListener('click',async()=>{download.disabled=true;const label=download.textContent;download.textContent='Preparing PDF…';try{const detail=await api('/api/practice/passages/'+encodeURIComponent(passage.id)+'?profileId='+encodeURIComponent(profile.id));const pdf=await import('/src/components/passage-pdf.js');await pdf.downloadPassageA4Pdf(detail.passage,profile);}catch(error){show('Could not download this passage PDF: '+error.message,'error');}finally{download.disabled=false;download.textContent=label;}});
  const isDelhiPoliceHcm=/^DELHI_POLICE_HCM(?:_|$)/i.test(String(exam.code||''));
  if(!exam.aiims_cre_config&&!exam.ahc_typing_config&&!isDelhiPoliceHcm)actions.append(practice);
  actions.prepend(start);actions.append(download);card.append(top,desc,meta,actions);grid.append(card);
 });
}
async function init(){
 const params=new URLSearchParams(location.search);
 let examCode=params.get('examCode')||params.get('code');
 // Backward compatibility: older dashboard and /test/:profileId/next links
 // carried a student profile ID, while this page is keyed by examination code.
 const legacyProfileId=params.get('profileId');
 if(!examCode&&legacyProfileId){
  const profileId=Number(legacyProfileId);
  if(!Number.isSafeInteger(profileId)||profileId<=0){location.replace('/exams');return;}
  const [profileData,examList]=await Promise.all([api('/api/student/profiles'),api('/api/exams')]);
  const legacyProfile=(profileData.profiles||[]).find(item=>Number(item.id)===profileId);
  const linkedExam=(examList.exams||[]).find(item=>Number(item.id)===Number(legacyProfile?.exam_id));
  if(!legacyProfile||!linkedExam){location.replace('/exams');return;}
  examCode=linkedExam.code;
  const canonicalUrl=new URL(location.href);
  canonicalUrl.searchParams.set('examCode',examCode);
  canonicalUrl.searchParams.delete('profileId');
  history.replaceState({},'',canonicalUrl.pathname+canonicalUrl.search+canonicalUrl.hash);
 }
 if(!examCode){location.replace('/exams');return;}
 show('Loading examination and preparing your practice workspace…');
 const examData=await api('/api/exams/'+encodeURIComponent(examCode));
 exam=examData.exam;
 if(!exam)throw new Error('Active examination not found.');
 const ensured=await api('/api/student/profiles/ensure',{method:'POST',body:JSON.stringify({examId:Number(exam.id)})});
 profile=ensured.profile;
 const payload=await api('/api/practice/passages?profileId='+encodeURIComponent(profile.id));
 passagesPayload=payload;
 const policy=getModePolicy();
 const policyNote=$('#practice-mode-policy');
 if(policyNote)policyNote.textContent='Timed tests automatically use the required '+(policy.examMode==='paper-to-screen'?'Paper-to-Screen':'Screen-to-Screen')+' pattern.';
 renderPassages(payload);show('');
 const requestedPassage=params.get('passageId');if(requestedPassage){const target=document.getElementById('passage-'+requestedPassage);if(target)target.scrollIntoView({behavior:'smooth',block:'center'});}

}
init().catch(error=>show(error.message,'error'));
})();