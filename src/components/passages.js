import { getPracticeInputPolicy } from '../practice-profile-policy.js?v=tsz-profile-policy-20261228-r2';
import { getDelhiPoliceHcmProfile } from '../delhi-police-hcm-config.js';
import { getAiimsCreProfile } from '../aiims-cre-config.js';
import { getAhcTypingProfile } from '../ahc-typing-config.js';
import { getUpPoliceTypingProfile } from '../up-police-typing-config.js';
import { getNativeExamProfile } from '../native-exam-profiles.js';

(() => {
'use strict';
const $=s=>document.querySelector(s);
const api=window.TSZStudent.api,show=window.TSZStudent.showNotice;
let profile=null,exam=null,passagesPayload=null;
const formatLabels={normal:'Normal English',continuous:'Continuous',paragraph:'Paragraph format',tabbed:'Tab & paragraph',linebreak:'Line breaks',custom:'Custom'};
function getModePolicy(){return getPracticeInputPolicy(exam);}
function renderPassages(payload){
 const grid=$('#student-passages');grid.replaceChildren();
 const items=payload.passages||[];
 $('#selected-exam-name').textContent=exam.name||exam.code;
 const ahc=exam.ahc_typing_config||null,aiims=exam.aiims_cre_config||null;
 const native=exam.native_exam_config||profile.native_exam_config||{},up=exam.up_police_typing_config||profile.up_police_typing_config||{},delhi=exam.delhi_police_hcm_config||profile.delhi_police_hcm_config||{};
 const durationSeconds=ahc?.duration_seconds??ahc?.durationSeconds??aiims?.duration_seconds??aiims?.durationSeconds??delhi.duration_seconds??delhi.durationSeconds??up.duration_seconds??up.durationSeconds??native.durationSeconds??(Number(profile.duration_minutes||exam.duration_minutes)*60);
 const duration=Number(durationSeconds)/60;
 const speed=ahc?.minimum_net_wpm??ahc?.minimumNetWpm??aiims?.minimum_net_wpm??aiims?.minimumNetWpm??delhi.minimum_net_wpm??delhi.minimumNetWpm??up.minimum_net_wpm??up.minimumNetWpm??native.minimumNetWpm??native.minimumWpm??profile.passing_wpm??exam.passing_wpm;
 const qualification=aiims?(speed==null?'Keystroke gate only':speed+' net WPM + keystroke gate'):ahc?speed+' net WPM + marks gate':Object.keys(delhi).length?speed+' net WPM + marks gate':Object.keys(up).length?speed+' net WPM + '+(up.accuracy_threshold??up.accuracyThreshold)+'% accuracy':native.minimumKeystrokesPerHour?native.minimumKeystrokesPerHour.toLocaleString('en-IN')+' correct KDPH':(speed==null||Number(speed)<=0?'Speed not configured':speed+' WPM qualifying speed');
 $('#selected-profile-summary').textContent=[profile.language||exam.language,profile.keyboard||exam.keyboard,Number.isFinite(duration)&&duration>0?duration+' minutes':'Duration not configured',qualification].filter(Boolean).join(' · ');
 $('#passage-results-count').textContent=items.length+' published passages';
 if(!items.length){
  const availability=payload.availability||{};
  const empty=document.createElement('div');empty.className='student-empty';
  const h=document.createElement('h3');h.textContent=availability.publishedPassages?'No published passage currently meets this exam’s timed-test requirements':'No published passages yet';
  const p=document.createElement('p'),reasons=[];
  if(availability.draftPassages)reasons.push(availability.draftPassages+' draft passage(s) need publication');
  if(availability.scheduledPassages)reasons.push(availability.scheduledPassages+' scheduled passage(s)');
  p.textContent=reasons.length?reasons.join('; ')+'. An administrator can review draft or scheduled passages in Passage Studio.':'Your administrator has not uploaded and published a passage for this examination yet. You can return after it is published.';
  empty.append(h,p);grid.append(empty);return;
 }
 items.forEach(passage=>{
  const card=document.createElement('article');card.className='student-card';card.id='passage-'+passage.id;
  const top=document.createElement('div');top.className='student-card-top';
  const title=document.createElement('h3');
  title.textContent=String(exam.name||exam.code||'Examination').trim()+' - Passage '+String(passage.passage_number).padStart(2,'0');
  const badge=document.createElement('span');badge.className='student-status';badge.textContent='Passage '+passage.passage_number;
  top.append(title,badge);
  const desc=document.createElement('p');desc.textContent=[passage.language,formatLabels[passage.format]||passage.format,passage.difficulty].filter(Boolean).join(' · ');
  const meta=document.createElement('div');meta.className='student-card-meta';
  const native=exam.native_exam_config||profile.native_exam_config||{},up=exam.up_police_typing_config||profile.up_police_typing_config||{},delhi=exam.delhi_police_hcm_config||profile.delhi_police_hcm_config||{};
  const durationSeconds=ahc?.duration_seconds??ahc?.durationSeconds??aiims?.duration_seconds??aiims?.durationSeconds??delhi.duration_seconds??delhi.durationSeconds??up.duration_seconds??up.durationSeconds??native.durationSeconds??(Number(profile.duration_minutes??exam.duration_minutes)*60);
  const durationFact=Number.isFinite(Number(durationSeconds))&&Number(durationSeconds)>0?(Number(durationSeconds)/60)+' min':'Duration not configured';
  const facts=aiims
   ? [durationFact,passage.keystroke_count+' / '+aiims.minimum_keystrokes+' minimum strokes',aiims.minimum_net_wpm==null?'No WPM threshold':aiims.minimum_net_wpm+' net WPM']
   : ahc
    ? [durationFact,passage.passage_word_count+' / '+ahc.target_words+' target words',ahc.minimum_net_wpm+' net WPM',ahc.maximum_marks+' maximum marks']
    :Object.keys( delhi).length
     ? [durationFact,delhi.minimum_words?delhi.minimum_words+' minimum words':delhi.minimum_keystrokes+' minimum strokes',delhi.minimum_net_wpm+' net WPM',delhi.maximum_marks+' maximum marks']
     :Object.keys( up).length
      ? [durationFact,passage.word_count+' / '+up.target_words+' target words',up.minimum_net_wpm+' net WPM',up.accuracy_threshold+'% accuracy']
      : native.minimumKeystrokesPerHour
       ? [durationFact,passage.word_count+' words',native.minimumKeystrokesPerHour.toLocaleString('en-IN')+' correct KDPH']
       : [passage.word_count+' words',durationFact,(()=>{const threshold=native.minimumWpm??native.minimumNetWpm??exam.passing_wpm;return Number.isFinite(Number(threshold))&&Number(threshold)>0?Number(threshold)+' WPM':'No WPM threshold';})()];
  facts.forEach(value=>{const span=document.createElement('span');span.textContent=value;meta.append(span);});
  const actions=document.createElement('div');actions.className='student-card-actions passage-card-actions';
  const policy=getModePolicy();
  const mode=policy.examMode;
  const route='/test/'+encodeURIComponent(profile.id)+'/'+encodeURIComponent(passage.id)+'?mode=exam&displayMode='+encodeURIComponent(mode);
  const start=document.createElement('a');start.className='btn btn-primary btn-sm';start.href=route;start.textContent='Start timed test';
  const download=document.createElement('button');download.className='btn btn-outline btn-sm';download.type='button';download.textContent='Download A4 PDF';
  download.addEventListener('click',async()=>{download.disabled=true;const label=download.textContent;download.textContent='Preparing PDF…';try{const detail=await api('/api/practice/passages/'+encodeURIComponent(passage.id)+'?profileId='+encodeURIComponent(profile.id));const pdf=await import('/src/components/passage-pdf.js?v=tsz-pdf-20261231-r8');const hcmPdfProfile=getDelhiPoliceHcmProfile(exam);const aiimsPdfProfile=getAiimsCreProfile(exam);const ahcPdfProfile=getAhcTypingProfile(exam);const upPdfProfile=getUpPoliceTypingProfile(exam);const nativePdfProfile=getNativeExamProfile(exam);await pdf.downloadPassageA4Pdf(detail.passage,{...exam,exam_name:exam.name,defaultFontFamily:hcmPdfProfile?.defaultFontFamily||nativePdfProfile?.defaultFontFamily||aiimsPdfProfile?.defaultFontFamily||(aiimsPdfProfile?.language==='Hindi'?'mangal':null)||((ahcPdfProfile?.language==='Hindi'||upPdfProfile?.language==='Hindi')?'mangal':null)});}catch(error){show('Could not download this passage PDF: '+error?.message,'error');}finally{download.disabled=false;download.textContent=label;}});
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
init().catch(error=>show(error?.message,'error'));
})();
