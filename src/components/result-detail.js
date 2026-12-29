import { renderTypingAnalysis } from './typing-analysis-view.js?v=tsz-results-20261228-authoritative-errors-r8';
import { classifyQualification } from './qualification-status.js?v=tsz-results-20261228-insufficient-attempt-r1';

(() => {
'use strict';
const $=selector=>document.querySelector(selector);
const token=(()=>{try{return localStorage.getItem('tsz_auth_token');}catch{return null;}})();
const api=async(url)=>{
 const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||'Unable to load this result report.');
 return data;
};
const dateLabel=value=>{
 if(value===null||value===undefined||value==='')return '—';
 const raw=String(value).trim();
 const normalized=/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$/.test(raw)?raw.replace(' ','T')+'Z':raw;
 const timestamp=new Date(normalized).getTime();
 return Number.isFinite(timestamp)?new Date(timestamp).toLocaleString('en-IN',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
};
function showNotice(message,kind='error'){
 const notice=$('#result-detail-notice');
 notice.hidden=false;notice.dataset.kind=kind;notice.textContent=message;
}
async function init(){
 if(!token){location.replace('/login?redirect='+encodeURIComponent(location.pathname));return;}
 const match=location.pathname.match(/\/results\/(\d+)/);
 const resultId=Number(match?.[1]);
 if(!Number.isSafeInteger(resultId)||resultId<=0)throw new Error('Invalid result report link.');

 const data=await api('/api/results/'+encodeURIComponent(resultId)+'/analysis');
 const result=data.result||{};
 const examName=result.exam_name||result.examination_code||'Typing examination';
 const passageTitle=result.passage_title||('Passage '+String(result.passage_number||'—'));
 $('#result-detail-title').textContent='Your Report';
 $('#result-detail-meta').textContent=[
  examName,passageTitle,dateLabel(result.created_at)
 ].join(' · ');

 const outcome=result.qualification||'Not available';
 const outcomeStatus=result.historical_integrity==='verified'
  ? classifyQualification(outcome)
  : 'unverified';
 const outcomeElement=$('#result-detail-outcome');
 outcomeElement.textContent=outcomeStatus==='qualified'
  ? 'Qualified'
  : outcomeStatus==='not-qualified'
   ? 'Not Qualified'
   : outcomeStatus==='practice-only'
    ? 'Practice Only'
    : outcomeStatus==='insufficient-attempt'
     ? 'Insufficient Attempt'
     : 'Historical · unverified';
 outcomeElement.classList.toggle('result-outcome-qualified',outcomeStatus==='qualified');
 outcomeElement.classList.toggle('result-outcome-failed',outcomeStatus==='not-qualified');
 outcomeElement.classList.toggle('result-outcome-unverified',outcomeStatus==='unverified'||outcomeStatus==='practice-only'||outcomeStatus==='insufficient-attempt');

 const passagesLink=$('#result-detail-passages');
 if(result.examination_code&&result.passage_id){passagesLink.href='/passages?examCode='+encodeURIComponent(result.examination_code)+'&passageId='+encodeURIComponent(result.passage_id)+'#passage-'+encodeURIComponent(result.passage_id);passagesLink.hidden=false;}
 const retake=$('#result-detail-retake');
 if(result.examination_profile_id&&result.passage_id){
  const profileId=Number(result.examination_profile_id);
  const passageId=Number(result.passage_id);
  retake.href='/test/'+profileId+'/'+passageId+'?mode=exam&profileId='+profileId+'&passageId='+passageId;
  retake.hidden=false;
 }
 const root=$('#result-detail-analysis');
 root.replaceChildren();
 if(outcomeStatus==='insufficient-attempt'){
  showNotice('Insufficient Attempt — the minimum gross input was not reached. Under the AIIMS CRE rule, mistakes are not checked below this threshold. The passage comparison is shown without error markings.','info');
  const informationalAnalysis={
   summary:{},
   wordStats:{typedWords:Number(result.typed_words)||0,unattemptedWords:Number(result.unattempted_words)||0},
   characterStats:{},
   rows:[]
  };
  renderTypingAnalysis(root,informationalAnalysis,data.referenceText,data.typedText,{
   ...(data.metrics||{}),errorCheckingPerformed:false,attemptStatus:'insufficient-attempt',qualification:'Insufficient Attempt'
  });
  return;
 }

 if(!data.analysis||data.typedText===null||data.typedText===undefined||data.referenceText===null||data.referenceText===undefined){
  const missing=[];
  if(data.typedText===null||data.typedText===undefined)missing.push('typed transcript');
  if(data.referenceText===null||data.referenceText===undefined)missing.push('reference passage');
  if(!missing.length)missing.push('reconstructable analysis data');
  const missingLabel=missing.join(' and ');
  showNotice('This historical attempt is missing '+missingLabel+'. Its stored result remains in your history, but a word-by-word report cannot be reconstructed.','info');
  const note=document.createElement('p');
  note.className='result-analysis-unavailable';
  note.textContent='Unavailable report data: '+missingLabel+'.';
  root.append(note);
  return;
 }
 renderTypingAnalysis(
  root,
  data.analysis,
  data.referenceText,
  data.typedText,
  data.inputMetrics||{}
 );
 showNotice('Report reconstructed from the saved attempt. Unattempted passage words are displayed separately; their scoring treatment follows the selected examination rules.','success');
}
init().catch(error=>{
 showNotice(error.message||'Unable to load this result report.');
 const root=$('#result-detail-analysis');
 root.replaceChildren();
 const note=document.createElement('p');
 note.className='result-analysis-unavailable';
 note.textContent=error.message||'Unable to load this result report.';
 root.append(note);
});
})();
